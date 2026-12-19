"""Orchestrates staffing margin calculation."""

from app.domain.visa_rates import VisaPayrollRates, get_visa_rates
from app.schemas.request import HourlyCompensation, MarginCalculateRequest
from app.schemas.response import (
    AnnualMetrics,
    BreakEvenMetrics,
    CostLine,
    FinancingMetrics,
    HourlyMetrics,
    MarginCalculateResponse,
    MonthlyMetrics,
    PayerCostBreakdown,
    SupplementalExpenseBreakdown,
)
from app.services.compensation import calculate_compensation
from app.services.money import as_decimal, money, round_money
from app.services.profitability import _status_from_profit, calculate_profitability
from app.services.revenue import calculate_revenue
from app.services.solver import (
    UnachievableMarginError as UnachievableMarginError,
    UnaffordablePayError,
    expenses_for,
    financing_factor_for,
    resolve_solve,
)


def _round_money(value: float | None, digits: int = 2) -> float | None:
    return round_money(value, digits)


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
    """Price the full request and optionally compare it with an all-in budget."""
    rates = _payroll_rates(request)
    quote = _calculate_scenario(request, rates)
    if request.include_budget_offer:
        # Keep the exact budget, even when its per-billable-hour equivalent
        # has more than two decimals. Only round the final employee offer.
        budget = calculate_compensation(request).monthly_gross_pay
        hours = request.billing.monthly_billable_hours
        if budget <= 0:
            raise UnachievableMarginError("Enter monthly paid hours greater than zero.")
        billing = request.billing.model_copy(update={"bill_rate": budget / hours})
        offer_request = request.model_copy(update={
            "solve_for": "pay", "billing": billing, "include_budget_offer": False,
        })
        try:
            offer = _calculate_scenario(offer_request, rates)
        except UnaffordablePayError:
            # A full-request quote is still useful when the budget is insufficient.
            return quote
        quote.budget_offer = offer
    return quote


def _calculate_scenario(
    request: MarginCalculateRequest, payroll_rates: VisaPayrollRates
) -> MarginCalculateResponse:
    request = resolve_solve(request, payroll_rates)
    compensation = calculate_compensation(request)
    billing = request.billing
    assert billing.bill_rate is not None
    revenue = calculate_revenue(billing)
    expenses = expenses_for(request, payroll_rates, compensation.monthly_gross_pay, billing.bill_rate)
    financing_factor = financing_factor_for(billing.net_term_days, billing.annual_interest_rate)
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
        employer_match=_round_money(breakdown.employer_match) or 0.0,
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
        retirement=PayerCostBreakdown(
            employer=_round_money(supplemental.retirement.employer) or 0.0,
            employee=_round_money(supplemental.retirement.employee) or 0.0,
        ),
        additional=PayerCostBreakdown(**{
            payer: _round_money(getattr(supplemental.additional, payer)) or 0.0
            for payer in ("employer", "employee", "client")
        }),
        employer_monthly_total=_round_money(supplemental.employer_monthly_total) or 0.0,
    )

    monthly_revenue = money(revenue.monthly_revenue)
    monthly_gross = money(rounded_breakdown.gross_pay)
    monthly_financing = money(rounded_breakdown.financing)
    additional_expenses = _sum_rounded_expenses(rounded_breakdown)
    total_monthly_cost = monthly_gross + additional_expenses
    monthly_profit = monthly_revenue - total_monthly_cost
    margin_percentage = None
    if monthly_revenue > 0:
        true_margin = monthly_profit / monthly_revenue * 100
        margin_percentage = _round_money(true_margin)
        # Keep a non-zero result visible when two-decimal rounding would show 0.00%.
        if margin_percentage == 0 and monthly_profit != 0:
            margin_percentage = float(true_margin)
        elif margin_percentage == 0:
            margin_percentage = 0.0
    annual_revenue = money(revenue.annual_revenue)
    annual_gross = money(as_decimal(compensation.monthly_gross_pay) * 12)
    annual_total_cost = total_monthly_cost * 12
    annual_financing_cost = monthly_financing * 12
    annual_profit = annual_revenue - annual_total_cost
    rounded_supplemental.employer_monthly_total = float(
        money(rounded_supplemental.health.employer)
        + money(rounded_supplemental.immigration.employer)
        + money(rounded_supplemental.retirement.employer)
        + money(rounded_supplemental.additional.employer)
    )
    paid_hours = (
        request.compensation.monthly_paid_hours
        if isinstance(request.compensation, HourlyCompensation)
        else None
    )
    cost_lines = [
        CostLine(
            key=line.key,
            label=line.label,
            group=line.group,
            payer=line.payer,
            monthly=(line_monthly := _round_money(line.monthly) or 0.0),
            annual=float(money(line_monthly) * 12),
            hourly=_round_money(as_decimal(line_monthly) / as_decimal(hours)) if hours > 0 else None,
        )
        for line in expenses.cost_lines
        if _round_money(line.monthly)
    ]
    if monthly_financing:
        cost_lines.append(CostLine(
            key="financing",
            label="Financing Cost",
            group="financing",
            monthly=float(monthly_financing),
            annual=float(annual_financing_cost),
            hourly=_round_money(monthly_financing / as_decimal(hours)) if hours > 0 else None,
        ))
    hourly_total_cost = _round_money(total_monthly_cost / as_decimal(hours)) if hours > 0 else None
    hourly_profit = _round_money(monthly_profit / as_decimal(hours)) if hours > 0 else None

    return MarginCalculateResponse(
        employee_id=request.employee_id,
        currency=request.currency,
        bill_rate=billing.bill_rate,
        monthly_billable_hours=hours,
        monthly_paid_hours=paid_hours,
        hourly=HourlyMetrics(
            standard_pay_cost=_round_money(compensation.standard_pay_cost_per_hour),
            effective_pay_cost=_round_money(monthly_gross / as_decimal(hours)) if hours > 0 else None,
            total_cost=hourly_total_cost,
            profit=hourly_profit,
        ),
        monthly=MonthlyMetrics(
            revenue=float(monthly_revenue),
            gross_pay=float(monthly_gross),
            additional_expenses=float(additional_expenses),
            total_cost=float(total_monthly_cost),
            profit=float(monthly_profit),
            margin_percentage=margin_percentage,
            expense_breakdown=rounded_breakdown,
            supplemental_expense_breakdown=rounded_supplemental,
        ),
        annual=AnnualMetrics(
            revenue=float(annual_revenue),
            gross_pay=float(annual_gross),
            total_cost=float(annual_total_cost),
            profit=float(annual_profit),
        ),
        financing=FinancingMetrics(
            net_term_days=billing.net_term_days,
            annual_interest_rate=billing.annual_interest_rate,
            monthly_cost=float(monthly_financing),
            annual_cost=float(annual_financing_cost),
        ),
        break_even=BreakEvenMetrics(
            hourly_billing_rate=_round_money(profitability.break_even_hourly_rate),
        ),
        status=_status_from_profit(float(monthly_profit)),
        cost_lines=cost_lines,
    )


def _sum_rounded_expenses(breakdown: object):
    """Sum employer costs after each component has been rounded to cents."""
    names = (
        "insurance",
        "fica",
        "futa",
        "suta",
        "workers_comp",
        "pto",
        "retirement",
        "employer_match",
        "admin",
        "visa",
        "recruiter",
        "sales",
        "vms",
        "health",
        "immigration",
        "other",
        "financing",
    )
    return sum((money(getattr(breakdown, name)) for name in names), start=money(0))
