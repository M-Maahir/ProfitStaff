"""Solve for one missing input with the same cost model used for reporting."""

import math

from app.domain.visa_rates import VisaPayrollRates
from app.schemas.request import HourlyCompensation, MarginCalculateRequest, SalariedCompensation
from app.services.compensation import calculate_compensation
from app.services.expenses import ExpenseResult, calculate_expenses


class UnachievableMarginError(ValueError):
    """The target leaves no viable billing rate or pay."""


class UnaffordablePayError(UnachievableMarginError):
    """The available budget leaves less than one cent for pay."""


def financing_factor_for(net_term_days: int, annual_interest_rate: float) -> float:
    """Simple-interest factor. Either input at zero produces no financing cost."""
    if net_term_days <= 0 or annual_interest_rate <= 0:
        return 0.0
    return (annual_interest_rate / 100.0) * (net_term_days / 365.0)


def _bill_rate_for_target_margin(
    *,
    non_commission_monthly: float,
    commission_rate_total: float,
    financing_factor: float,
    monthly_billable_hours: float,
    current_bill_rate: float,
    target_margin_percentage: float,
) -> float:
    """Solve the billing rate whose profit margin matches the target.

    Revenue R satisfies
    margin = 1 - (1 + financing factor) * (commission rate + non-commission / R).
    Pay and other expenses stay in the non-commission amount.
    """
    if monthly_billable_hours <= 0:
        raise UnachievableMarginError(
            "Enter monthly billable hours greater than zero to solve for a billing rate."
        )
    if not math.isfinite(target_margin_percentage):
        raise UnachievableMarginError("Enter a valid margin percentage.")

    margin = target_margin_percentage / 100.0
    financed_commission = (1.0 + financing_factor) * commission_rate_total
    denominator = 1.0 - margin - financed_commission
    if non_commission_monthly == 0:
        if abs(margin - (1.0 - financed_commission)) <= 1e-9 and current_bill_rate > 0:
            return current_bill_rate
        raise UnachievableMarginError(
            "That margin cannot be reached with the current pay, expenses, and commissions."
        )
    if denominator <= 0:
        raise UnachievableMarginError(
            "That margin cannot be reached with the current pay, expenses, and commissions."
        )

    revenue = (1.0 + financing_factor) * non_commission_monthly / denominator
    bill_rate = revenue / monthly_billable_hours
    if not math.isfinite(bill_rate) or bill_rate <= 0:
        raise UnachievableMarginError(
            "That margin cannot be reached with the current pay, expenses, and commissions."
        )
    return bill_rate


def expenses_for(
    request: MarginCalculateRequest, rates: VisaPayrollRates, gross: float, rate: float
) -> ExpenseResult:
    hours = request.billing.monthly_billable_hours
    return calculate_expenses(
        monthly_gross_pay=gross,
        effective_pay_cost_per_hour=gross / hours if hours else None,
        bill_rate=rate,
        monthly_billable_hours=hours,
        visa_type=request.employment.visa_type,
        payroll_rates=rates,
        expenses=request.expenses,
        retirement_plan=request.retirement,
        commission=request.commission,
        health=request.health,
        immigration=request.immigration,
        additional_expenses=request.additional_expenses,
    )


def resolve_solve(request: MarginCalculateRequest, rates: VisaPayrollRates) -> MarginCalculateRequest:
    if request.solve_for == "margin":
        return request

    billing = request.billing
    hours = billing.monthly_billable_hours
    target = request.target_margin_percentage
    assert target is not None
    factor = financing_factor_for(billing.net_term_days, billing.annual_interest_rate)
    if hours <= 0:
        raise UnachievableMarginError("Enter monthly billable hours greater than zero.")

    if request.solve_for == "bill_rate":
        gross = calculate_compensation(request).monthly_gross_pay
        costs = expenses_for(request, rates, gross, 0)
        rate = _bill_rate_for_target_margin(
            non_commission_monthly=costs.total_monthly_cost,
            commission_rate_total=costs.commission_rate_total,
            financing_factor=factor,
            monthly_billable_hours=hours,
            current_bill_rate=billing.bill_rate or 0,
            target_margin_percentage=target,
        )
        # Preserve nearest-cent rounding for the original two-input margin editor.
        # For a new quote, round up so the offer covers the requested margin.
        rate = round(rate, 2) if billing.bill_rate is not None else math.ceil(rate * 100 - 1e-8) / 100
        if rate <= 0:
            raise UnachievableMarginError("No positive billing rate meets that margin.")
        return request.model_copy(update={"billing": billing.model_copy(update={"bill_rate": rate})})

    assert billing.bill_rate is not None
    revenue = billing.bill_rate * hours
    # At zero gross the only remaining costs are fixed, hourly and revenue-based.
    fixed = expenses_for(request, rates, 0, billing.bill_rate).total_monthly_cost
    budget = revenue * (1 - target / 100) / (1 + factor)
    gross = (budget - fixed) / (1 + rates.fica_rate + request.retirement.employer_rate)
    hourly = isinstance(request.compensation, HourlyCompensation)
    if hourly or (request.compensation is None and request.pay_type == "hourly"):
        paid = request.compensation.monthly_paid_hours if hourly else request.monthly_paid_hours
        if paid is None:
            paid = hours
        if paid <= 0:
            raise UnachievableMarginError("Enter monthly paid hours greater than zero.")
        amount = gross / paid
    else:
        paid = None
        amount = gross * 12
    if not math.isfinite(amount) or amount < 0.01 - 1e-10:
        raise UnaffordablePayError(
            "The client rate cannot cover expenses and the target margin with positive pay. "
            "Raise the rate or reduce expenses or the target margin."
        )
    amount = math.floor(amount * 100 + 1e-8) / 100
    if paid is None:
        compensation = SalariedCompensation(annual_salary=amount)
    else:
        compensation = HourlyCompensation(hourly_pay_rate=amount, monthly_paid_hours=paid)
    return request.model_copy(update={"compensation": compensation})
