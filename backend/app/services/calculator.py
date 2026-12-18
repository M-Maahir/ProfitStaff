"""Orchestrates staffing margin calculation."""

import math

from app.domain.visa_rates import VisaPayrollRates, get_visa_rates
from app.schemas.request import MarginCalculateRequest
from app.schemas.response import (
    AnnualMetrics,
    BreakEvenMetrics,
    FinancingMetrics,
    HourlyMetrics,
    MarginCalculateResponse,
    MonthlyMetrics,
    PayerCostBreakdown,
    SupplementalExpenseBreakdown,
)
from app.services.compensation import calculate_compensation
from app.services.expenses import calculate_expenses
from app.services.profitability import calculate_profitability
from app.services.revenue import calculate_revenue


def _round_money(value: float | None, digits: int = 2) -> float | None:
    if value is None:
        return None
    return round(value, digits)


class UnachievableMarginError(ValueError):
    """The requested profit margin cannot be produced by any positive billing rate."""


def _financing_factor(net_term_days: int, annual_interest_rate: float) -> float:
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


def _payroll_rates(request: MarginCalculateRequest) -> VisaPayrollRates:
    """Use the visa table unless the request replaces one or more rates."""
    base = get_visa_rates(request.employment.visa_type)
    override = request.payroll_rates
    if override is None:
        return base
    return VisaPayrollRates(
        fica_rate=base.fica_rate if override.fica_rate is None else override.fica_rate,
        futa_per_hour=base.futa_per_hour if override.futa_per_hour is None else override.futa_per_hour,
        suta_per_hour=base.suta_per_hour if override.suta_per_hour is None else override.suta_per_hour,
    )


def calculate_margin(request: MarginCalculateRequest) -> MarginCalculateResponse:
    """Run the full margin calculation and round final outputs.

    Intermediate math uses full precision; only response fields are rounded.
    """
    compensation = calculate_compensation(request)
    billing = request.billing
    payroll_rates = _payroll_rates(request)
    if request.target_margin_percentage is not None:
        probed = calculate_expenses(
            monthly_gross_pay=compensation.monthly_gross_pay,
            effective_pay_cost_per_hour=compensation.effective_pay_cost_per_hour,
            bill_rate=billing.bill_rate,
            monthly_billable_hours=billing.monthly_billable_hours,
            visa_type=request.employment.visa_type,
            payroll_rates=payroll_rates,
            expenses=request.expenses,
            commission=request.commission,
            health=request.health,
            immigration=request.immigration,
            additional_expenses=request.additional_expenses,
        )
        non_commission_monthly = (
            0.0
            if probed.non_commission_cost_per_hour is None
            else probed.non_commission_cost_per_hour * billing.monthly_billable_hours
        )
        solved_bill_rate = _bill_rate_for_target_margin(
            non_commission_monthly=non_commission_monthly,
            commission_rate_total=probed.commission_rate_total,
            financing_factor=_financing_factor(
                billing.net_term_days,
                billing.annual_interest_rate,
            ),
            monthly_billable_hours=billing.monthly_billable_hours,
            current_bill_rate=billing.bill_rate,
            target_margin_percentage=request.target_margin_percentage,
        )
        solved_bill_rate = round(solved_bill_rate, 2)
        if solved_bill_rate <= 0:
            raise UnachievableMarginError(
                "That margin cannot be reached with the current pay, expenses, and commissions."
            )
        billing = billing.model_copy(update={"bill_rate": solved_bill_rate})

    revenue = calculate_revenue(billing)
    expenses = calculate_expenses(
        monthly_gross_pay=compensation.monthly_gross_pay,
        effective_pay_cost_per_hour=compensation.effective_pay_cost_per_hour,
        bill_rate=billing.bill_rate,
        monthly_billable_hours=billing.monthly_billable_hours,
        visa_type=request.employment.visa_type,
        payroll_rates=payroll_rates,
        expenses=request.expenses,
        commission=request.commission,
        health=request.health,
        immigration=request.immigration,
        additional_expenses=request.additional_expenses,
    )
    financing_factor = _financing_factor(
        billing.net_term_days,
        billing.annual_interest_rate,
    )
    monthly_financing_cost = expenses.total_monthly_cost * financing_factor
    total_monthly_cost = expenses.total_monthly_cost + monthly_financing_cost
    hours = billing.monthly_billable_hours
    if expenses.total_cost_per_hour is None or hours <= 0:
        total_cost_per_hour = None
    else:
        total_cost_per_hour = total_monthly_cost / hours

    profitability = calculate_profitability(
        monthly_revenue=revenue.monthly_revenue,
        total_monthly_cost=total_monthly_cost,
        monthly_billable_hours=hours,
        bill_rate=billing.bill_rate,
        non_commission_cost_per_hour=expenses.non_commission_cost_per_hour,
        commission_rate_total=expenses.commission_rate_total,
        total_cost_per_hour=total_cost_per_hour,
        financing_factor=financing_factor,
    )

    breakdown = expenses.breakdown
    rounded_breakdown = type(breakdown)(
        gross_pay=_round_money(breakdown.gross_pay) or 0.0,
        insurance=_round_money(breakdown.insurance) or 0.0,
        fica=_round_money(breakdown.fica) or 0.0,
        futa=_round_money(breakdown.futa) or 0.0,
        suta=_round_money(breakdown.suta) or 0.0,
        workers_comp=_round_money(breakdown.workers_comp) or 0.0,
        pto=_round_money(breakdown.pto) or 0.0,
        retirement=_round_money(breakdown.retirement) or 0.0,
        admin=_round_money(breakdown.admin) or 0.0,
        visa=_round_money(breakdown.visa) or 0.0,
        recruiter=_round_money(breakdown.recruiter) or 0.0,
        sales=_round_money(breakdown.sales) or 0.0,
        vms=_round_money(breakdown.vms) or 0.0,
        health=_round_money(breakdown.health) or 0.0,
        immigration=_round_money(breakdown.immigration) or 0.0,
        other=_round_money(breakdown.other) or 0.0,
        financing=_round_money(monthly_financing_cost) or 0.0,
    )

    supplemental = expenses.supplemental_breakdown
    rounded_supplemental = SupplementalExpenseBreakdown(
        health=PayerCostBreakdown(**{
            payer: _round_money(getattr(supplemental.health, payer)) or 0.0
            for payer in ("employer", "employee", "client")
        }),
        immigration=PayerCostBreakdown(**{
            payer: _round_money(getattr(supplemental.immigration, payer)) or 0.0
            for payer in ("employer", "employee", "client")
        }),
        additional=PayerCostBreakdown(**{
            payer: _round_money(getattr(supplemental.additional, payer)) or 0.0
            for payer in ("employer", "employee", "client")
        }),
        employer_monthly_total=_round_money(supplemental.employer_monthly_total) or 0.0,
    )

    annual_total_cost = total_monthly_cost * 12.0
    annual_financing_cost = monthly_financing_cost * 12.0
    annual_gross = compensation.monthly_gross_pay * 12.0

    return MarginCalculateResponse(
        employee_id=request.employee_id,
        currency=request.currency,
        bill_rate=billing.bill_rate,
        hourly=HourlyMetrics(
            standard_pay_cost=_round_money(compensation.standard_pay_cost_per_hour),
            effective_pay_cost=_round_money(compensation.effective_pay_cost_per_hour),
            total_cost=_round_money(total_cost_per_hour),
            profit=_round_money(profitability.profit_per_hour),
        ),
        monthly=MonthlyMetrics(
            revenue=_round_money(revenue.monthly_revenue) or 0.0,
            gross_pay=_round_money(compensation.monthly_gross_pay) or 0.0,
            additional_expenses=_round_money(
                expenses.additional_expenses + monthly_financing_cost
            )
            or 0.0,
            total_cost=_round_money(total_monthly_cost) or 0.0,
            profit=_round_money(profitability.monthly_profit) or 0.0,
            margin_percentage=_round_money(profitability.margin_percentage),
            expense_breakdown=rounded_breakdown,
            supplemental_expense_breakdown=rounded_supplemental,
        ),
        annual=AnnualMetrics(
            revenue=_round_money(revenue.annual_revenue) or 0.0,
            gross_pay=_round_money(annual_gross) or 0.0,
            total_cost=_round_money(annual_total_cost) or 0.0,
            profit=_round_money(profitability.annual_profit) or 0.0,
        ),
        financing=FinancingMetrics(
            net_term_days=billing.net_term_days,
            annual_interest_rate=billing.annual_interest_rate,
            monthly_cost=_round_money(monthly_financing_cost) or 0.0,
            annual_cost=_round_money(annual_financing_cost) or 0.0,
        ),
        break_even=BreakEvenMetrics(
            hourly_billing_rate=_round_money(profitability.break_even_hourly_rate),
        ),
        status=profitability.status,
    )
