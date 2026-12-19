"""Solve for one missing input with the same cost model used for reporting."""

import math
from collections.abc import Callable

from app.domain.visa_rates import VisaPayrollRates
from app.schemas.request import HourlyCompensation, MarginCalculateRequest, SalariedCompensation
from app.services.compensation import calculate_compensation
from app.services.expenses import ExpenseResult, calculate_expenses
from app.services.money import CENT, money, round_money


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
        rate = _select_cent(
            rate,
            target=target,
            report=lambda candidate: _reported_monthly(
                request.model_copy(
                    update={"billing": billing.model_copy(update={"bill_rate": candidate})}
                )
            ),
            prefer="lowest",
        )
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

    def compensation_for(candidate: float) -> HourlyCompensation | SalariedCompensation:
        if paid is None:
            return SalariedCompensation(annual_salary=candidate)
        return HourlyCompensation(hourly_pay_rate=candidate, monthly_paid_hours=paid)

    amount = _select_cent(
        amount,
        target=target,
        report=lambda candidate: _reported_monthly(
            request.model_copy(update={"compensation": compensation_for(candidate)})
        ),
        prefer="highest",
    )
    if amount < 0.01:
        raise UnaffordablePayError(
            "The client rate cannot cover expenses and the target margin with positive pay. "
            "Raise the rate or reduce expenses or the target margin."
        )
    return request.model_copy(update={"compensation": compensation_for(amount)})


def _reported_monthly(request: MarginCalculateRequest):
    """Price a fully specified request with the same rounding used in results."""
    from app.services.calculator import calculate_margin

    priced = request.model_copy(
        update={
            "solve_for": "margin",
            "target_margin_percentage": None,
            "desired_employer_margin": None,
            "include_budget_offer": False,
        }
    )
    return calculate_margin(priced).monthly


def _select_cent(
    exact: float,
    *,
    target: float,
    report: Callable[[float], object],
    prefer: str,
) -> float:
    """Pick the cent whose reported margin is closest to the target.

    When several cents display the target, pay keeps the highest amount and a
    billing rate keeps the lowest.
    """
    center = money(exact)
    candidates = [
        float(center + CENT * offset)
        for offset in range(-20, 21)
        if center + CENT * offset > 0
    ]
    scored: list[tuple[float, float, float | None]] = []
    for candidate in candidates:
        monthly = report(candidate)
        revenue = monthly.revenue
        true_margin = (monthly.profit / revenue * 100.0) if revenue > 0 else 0.0
        scored.append((candidate, true_margin, monthly.margin_percentage))
    if not scored:
        raise UnachievableMarginError(
            "That margin cannot be reached with the current pay, expenses, and commissions."
        )
    displayed_target = round_money(target)
    matching = [
        item
        for item in scored
        if item[2] is not None and round_money(item[2]) == displayed_target
    ]
    pool = matching or scored
    best_distance = min(abs(item[1] - target) for item in pool)
    tied = [item for item in pool if abs(abs(item[1] - target) - best_distance) <= 1e-9]
    chosen = min(tied, key=lambda item: item[0]) if prefer == "lowest" else max(tied, key=lambda item: item[0])
    return chosen[0]
