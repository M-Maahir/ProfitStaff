"""Orchestrates staffing margin calculation."""

from app.schemas.request import MarginCalculateRequest
from app.schemas.response import (
    AnnualMetrics,
    BreakEvenMetrics,
    FinancingMetrics,
    HourlyMetrics,
    MarginCalculateResponse,
    MonthlyMetrics,
    PayerCostBreakdown,
    SolveMetrics,
    SupplementalExpenseBreakdown,
    TargetMetrics,
)
from app.services.compensation import calculate_compensation
from app.services.expenses import calculate_expenses
from app.services.profitability import calculate_profitability
from app.services.revenue import calculate_revenue
from app.services.solver import resolve_solve


def _round_money(value: float | None, digits: int = 2) -> float | None:
    if value is None:
        return None
    return round(value, digits)


def calculate_margin(request: MarginCalculateRequest) -> MarginCalculateResponse:
    """Run the full margin calculation and round final outputs.

    Intermediate math uses full precision; only response fields are rounded.
    """
    solved = resolve_solve(request)
    request = solved.request
    if request.compensation is None or request.billing.bill_rate is None:
        raise ValueError("compensation and bill_rate are required after solving")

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
    hours = request.billing.monthly_billable_hours
    financing_rate = request.interest_rate * request.net_term_days / 365.0
    monthly_financing = revenue.monthly_revenue * financing_rate
    total_monthly_cost = expenses.total_monthly_cost + monthly_financing
    additional_expenses = expenses.additional_expenses + monthly_financing
    total_cost_per_hour = total_monthly_cost / hours if hours > 0 else None

    profitability = calculate_profitability(
        monthly_revenue=revenue.monthly_revenue,
        total_monthly_cost=total_monthly_cost,
        monthly_billable_hours=hours,
        bill_rate=request.billing.bill_rate,
        non_commission_cost_per_hour=expenses.non_commission_cost_per_hour,
        commission_rate_total=expenses.commission_rate_total,
        total_cost_per_hour=total_cost_per_hour,
        financing_rate=financing_rate,
        desired_employer_margin=request.desired_employer_margin,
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
        financing=_round_money(monthly_financing) or 0.0,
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
    annual_gross = compensation.monthly_gross_pay * 12.0
    margin_percentage = profitability.margin_percentage
    desired_margin_percentage = request.desired_employer_margin * 100.0
    meets_target: bool | None
    if margin_percentage is None or profitability.target_hourly_rate is None:
        meets_target = None
    else:
        meets_target = margin_percentage + 0.005 >= desired_margin_percentage

    return MarginCalculateResponse(
        employee_id=request.employee_id,
        currency=request.currency,
        hourly=HourlyMetrics(
            standard_pay_cost=_round_money(compensation.standard_pay_cost_per_hour),
            effective_pay_cost=_round_money(compensation.effective_pay_cost_per_hour),
            total_cost=_round_money(total_cost_per_hour),
            profit=_round_money(profitability.profit_per_hour),
        ),
        monthly=MonthlyMetrics(
            revenue=_round_money(revenue.monthly_revenue) or 0.0,
            gross_pay=_round_money(compensation.monthly_gross_pay) or 0.0,
            additional_expenses=_round_money(additional_expenses) or 0.0,
            total_cost=_round_money(total_monthly_cost) or 0.0,
            profit=_round_money(profitability.monthly_profit) or 0.0,
            margin_percentage=_round_money(margin_percentage),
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
        financing=FinancingMetrics(
            net_term_days=request.net_term_days,
            interest_rate=request.interest_rate,
            monthly_cost=_round_money(monthly_financing) or 0.0,
        ),
        target=TargetMetrics(
            desired_employer_margin=request.desired_employer_margin,
            hourly_billing_rate=_round_money(profitability.target_hourly_rate),
            met=meets_target,
        ),
        solve=SolveMetrics(
            solve_for=solved.solve_for,
            feasible=solved.feasible,
            required_hourly_billing_rate=_round_money(
                solved.required_hourly_billing_rate
            ),
            max_hourly_pay_rate=_round_money(
                solved.max_pay.max_hourly_pay_rate if solved.max_pay else None
            ),
            max_annual_salary=_round_money(
                solved.max_pay.max_annual_salary if solved.max_pay else None
            ),
            max_effective_pay_per_hour=_round_money(
                solved.max_pay.max_effective_pay_per_hour if solved.max_pay else None
            ),
        ),
        status=profitability.status,
    )
