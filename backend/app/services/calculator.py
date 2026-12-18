"""Orchestrates staffing margin calculation."""

from app.schemas.request import MarginCalculateRequest
from app.schemas.response import (
    AnnualMetrics,
    BreakEvenMetrics,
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


def calculate_margin(request: MarginCalculateRequest) -> MarginCalculateResponse:
    """Run the full margin calculation and round final outputs.

    Intermediate math uses full precision; only response fields are rounded.
    """
    compensation = calculate_compensation(request)
    revenue = calculate_revenue(request.billing)
    expenses = calculate_expenses(
        monthly_gross_pay=compensation.monthly_gross_pay,
        effective_pay_cost_per_hour=compensation.effective_pay_cost_per_hour,
        bill_rate=request.billing.bill_rate,
        monthly_billable_hours=request.billing.monthly_billable_hours,
        visa_type=request.employment.visa_type,
        expenses=request.expenses,
        commission=request.commission,
        health=request.health,
        immigration=request.immigration,
        additional_expenses=request.additional_expenses,
    )
    profitability = calculate_profitability(
        monthly_revenue=revenue.monthly_revenue,
        total_monthly_cost=expenses.total_monthly_cost,
        monthly_billable_hours=request.billing.monthly_billable_hours,
        bill_rate=request.billing.bill_rate,
        non_commission_cost_per_hour=expenses.non_commission_cost_per_hour,
        commission_rate_total=expenses.commission_rate_total,
        total_cost_per_hour=expenses.total_cost_per_hour,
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

    annual_total_cost = expenses.total_monthly_cost * 12.0
    annual_gross = compensation.monthly_gross_pay * 12.0

    return MarginCalculateResponse(
        employee_id=request.employee_id,
        currency=request.currency,
        hourly=HourlyMetrics(
            standard_pay_cost=_round_money(compensation.standard_pay_cost_per_hour),
            effective_pay_cost=_round_money(compensation.effective_pay_cost_per_hour),
            total_cost=_round_money(expenses.total_cost_per_hour),
            profit=_round_money(profitability.profit_per_hour),
        ),
        monthly=MonthlyMetrics(
            revenue=_round_money(revenue.monthly_revenue) or 0.0,
            gross_pay=_round_money(compensation.monthly_gross_pay) or 0.0,
            additional_expenses=_round_money(expenses.additional_expenses) or 0.0,
            total_cost=_round_money(expenses.total_monthly_cost) or 0.0,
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
        break_even=BreakEvenMetrics(
            hourly_billing_rate=_round_money(profitability.break_even_hourly_rate),
        ),
        status=profitability.status,
    )
