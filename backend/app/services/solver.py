"""Solve for the missing bill rate or employee pay at a target margin."""

from dataclasses import dataclass
from typing import Literal

from app.domain.visa_rates import get_visa_rates
from app.schemas.request import (
    BillingInput,
    HourlyCompensation,
    MarginCalculateRequest,
    SalariedCompensation,
)
from app.services.compensation import calculate_compensation
from app.services.expenses import calculate_expenses, calculate_supplemental_expenses

SolveFor = Literal["margin", "bill_rate", "pay"]
MIN_POSITIVE_PAY = 0.01


@dataclass(frozen=True, slots=True)
class MaxPayResult:
    """Maximum compensation that still meets the target employer margin."""

    feasible: bool
    max_effective_pay_per_hour: float | None
    max_hourly_pay_rate: float | None
    max_annual_salary: float | None
    monthly_paid_hours: float | None


@dataclass(frozen=True, slots=True)
class ResolvedSolve:
    """Fully specified request plus the rates that were solved."""

    request: MarginCalculateRequest
    solve_for: SolveFor
    feasible: bool
    required_hourly_billing_rate: float | None
    max_pay: MaxPayResult | None


def _revenue_keep_rate(request: MarginCalculateRequest) -> float:
    financing_rate = request.interest_rate * request.net_term_days / 365.0
    commission_rate = (
        request.commission.recruiter_percentage
        + request.commission.sales_percentage
        + request.commission.vms_percentage
    )
    return 1.0 - commission_rate - financing_rate - request.desired_employer_margin


def _paid_hours_for_hourly(request: MarginCalculateRequest) -> float:
    if isinstance(request.compensation, HourlyCompensation):
        return request.compensation.monthly_paid_hours
    if request.monthly_paid_hours is not None:
        return request.monthly_paid_hours
    return request.billing.monthly_billable_hours


def _pay_type(request: MarginCalculateRequest) -> Literal["salaried", "hourly"]:
    if request.compensation is not None:
        return request.compensation.pay_type
    if request.pay_type is not None:
        return request.pay_type
    return "salaried"


def _employer_fixed_monthly(request: MarginCalculateRequest) -> float:
    supplemental = calculate_supplemental_expenses(
        request.health,
        request.immigration,
        request.additional_expenses,
    )
    return request.expenses.monthly_insurance + supplemental.employer_monthly_total


def required_bill_rate_from_pay(request: MarginCalculateRequest) -> float | None:
    """Return the bill rate that hits the desired margin for the given pay."""
    if request.compensation is None:
        return None
    hours = request.billing.monthly_billable_hours
    keep_rate = _revenue_keep_rate(request)
    if hours <= 0 or keep_rate <= 0:
        return None

    compensation = calculate_compensation(request)
    expenses = calculate_expenses(
        monthly_gross_pay=compensation.monthly_gross_pay,
        effective_pay_cost_per_hour=compensation.effective_pay_cost_per_hour,
        bill_rate=1.0,
        monthly_billable_hours=hours,
        visa_type=request.employment.visa_type,
        expenses=request.expenses,
        commission=request.commission,
        health=request.health,
        immigration=request.immigration,
        additional_expenses=request.additional_expenses,
    )
    if expenses.non_commission_cost_per_hour is None:
        return None
    return expenses.non_commission_cost_per_hour / keep_rate


def max_pay_from_bill_rate(request: MarginCalculateRequest) -> MaxPayResult:
    """Return the highest pay that still meets the desired margin at this bill rate."""
    hours = request.billing.monthly_billable_hours
    bill_rate = request.billing.bill_rate
    paid_hours = _paid_hours_for_hourly(request)
    empty = MaxPayResult(
        feasible=False,
        max_effective_pay_per_hour=None,
        max_hourly_pay_rate=None,
        max_annual_salary=None,
        monthly_paid_hours=paid_hours if paid_hours > 0 else None,
    )
    if bill_rate is None or hours <= 0:
        return empty

    keep_rate = _revenue_keep_rate(request)
    if keep_rate <= 0:
        return empty

    rates = get_visa_rates(request.employment.visa_type)
    burden_per_hour = (
        rates.futa_per_hour
        + rates.suta_per_hour
        + request.expenses.workers_comp_per_hour
        + request.expenses.pto_per_hour
        + request.expenses.retirement_per_hour
        + request.expenses.admin_per_hour
        + request.expenses.visa_expense_per_hour
        + _employer_fixed_monthly(request) / hours
    )
    remaining_for_pay_and_fica = bill_rate * keep_rate - burden_per_hour
    if remaining_for_pay_and_fica <= 0:
        return empty

    max_effective_pay = remaining_for_pay_and_fica / (1.0 + rates.fica_rate)
    max_monthly_gross = max_effective_pay * hours
    max_annual_salary = max_monthly_gross * 12.0
    max_hourly_pay = max_monthly_gross / paid_hours if paid_hours > 0 else None
    feasible = max_annual_salary > 0 and (
        max_hourly_pay is None or max_hourly_pay > 0
    )
    return MaxPayResult(
        feasible=feasible,
        max_effective_pay_per_hour=max_effective_pay,
        max_hourly_pay_rate=max_hourly_pay,
        max_annual_salary=max_annual_salary,
        monthly_paid_hours=paid_hours if paid_hours > 0 else None,
    )


def _with_billing(
    request: MarginCalculateRequest,
    bill_rate: float,
) -> MarginCalculateRequest:
    return request.model_copy(
        update={
            "billing": BillingInput(
                bill_rate=bill_rate,
                monthly_billable_hours=request.billing.monthly_billable_hours,
            )
        }
    )


def _with_compensation(
    request: MarginCalculateRequest,
    max_pay: MaxPayResult,
) -> MarginCalculateRequest:
    pay_type = _pay_type(request)
    if pay_type == "hourly":
        paid_hours = max_pay.monthly_paid_hours or request.billing.monthly_billable_hours
        hourly_rate = max_pay.max_hourly_pay_rate or MIN_POSITIVE_PAY
        compensation: SalariedCompensation | HourlyCompensation = HourlyCompensation(
            hourly_pay_rate=max(hourly_rate, MIN_POSITIVE_PAY),
            monthly_paid_hours=paid_hours,
        )
    else:
        annual_salary = max_pay.max_annual_salary or MIN_POSITIVE_PAY
        compensation = SalariedCompensation(
            annual_salary=max(annual_salary, MIN_POSITIVE_PAY),
        )
    return request.model_copy(update={"compensation": compensation})


def resolve_solve(request: MarginCalculateRequest) -> ResolvedSolve:
    """Fill the missing pay or bill rate, then return a complete request."""
    solve_for = request.solve_for
    max_pay: MaxPayResult | None = None
    required_rate: float | None = None
    feasible = True
    resolved = request

    if solve_for == "bill_rate":
        required_rate = required_bill_rate_from_pay(request)
        if required_rate is None or required_rate <= 0:
            feasible = False
            required_rate = request.billing.bill_rate or MIN_POSITIVE_PAY
        resolved = _with_billing(request, required_rate)
        max_pay = max_pay_from_bill_rate(resolved)
    elif solve_for == "pay":
        max_pay = max_pay_from_bill_rate(request)
        feasible = max_pay.feasible
        resolved = _with_compensation(request, max_pay)
        required_rate = required_bill_rate_from_pay(resolved)
    else:
        if request.billing.bill_rate is not None:
            max_pay = max_pay_from_bill_rate(request)
            feasible = max_pay.feasible
        required_rate = required_bill_rate_from_pay(request)

    return ResolvedSolve(
        request=resolved,
        solve_for=solve_for,
        feasible=feasible,
        required_hourly_billing_rate=required_rate,
        max_pay=max_pay,
    )
