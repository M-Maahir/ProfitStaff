"""Profit, margin, status, and break-even calculations."""

from dataclasses import dataclass
from typing import Literal

STATUS_TOLERANCE = 0.005


@dataclass(frozen=True, slots=True)
class ProfitabilityResult:
    """Profitability and break-even outputs."""

    monthly_profit: float
    margin_percentage: float | None
    profit_per_hour: float | None
    annual_profit: float
    break_even_hourly_rate: float | None
    target_hourly_rate: float | None
    status: Literal["profitable", "break_even", "loss"]


def _status_from_profit(monthly_profit: float) -> Literal["profitable", "break_even", "loss"]:
    if abs(monthly_profit) <= STATUS_TOLERANCE:
        return "break_even"
    if monthly_profit > 0:
        return "profitable"
    return "loss"


def calculate_profitability(
    *,
    monthly_revenue: float,
    total_monthly_cost: float,
    monthly_billable_hours: float,
    bill_rate: float,
    non_commission_cost_per_hour: float | None,
    commission_rate_total: float,
    total_cost_per_hour: float | None,
    financing_rate: float = 0.0,
    desired_employer_margin: float = 0.0,
) -> ProfitabilityResult:
    """Compute profit, margin, break-even rate, target rate, and status.

    Break-even accounts for revenue-based commissions and net-term financing:
    non_commission_cost_per_hour / (1 - commission_rate_total - financing_rate).
    The target rate also reserves the desired employer margin.
    """
    monthly_profit = monthly_revenue - total_monthly_cost
    annual_profit = monthly_profit * 12.0

    if monthly_revenue > 0:
        margin_percentage = (monthly_profit / monthly_revenue) * 100.0
    else:
        margin_percentage = None

    if monthly_billable_hours > 0 and total_cost_per_hour is not None:
        profit_per_hour = bill_rate - total_cost_per_hour
    else:
        profit_per_hour = None

    revenue_rate_total = commission_rate_total + financing_rate
    break_even = _rate_for_margin(
        monthly_billable_hours,
        non_commission_cost_per_hour,
        revenue_rate_total,
        0.0,
    )
    target_rate = _rate_for_margin(
        monthly_billable_hours,
        non_commission_cost_per_hour,
        revenue_rate_total,
        desired_employer_margin,
    )

    return ProfitabilityResult(
        monthly_profit=monthly_profit,
        margin_percentage=margin_percentage,
        profit_per_hour=profit_per_hour,
        annual_profit=annual_profit,
        break_even_hourly_rate=break_even,
        target_hourly_rate=target_rate,
        status=_status_from_profit(monthly_profit),
    )


def _rate_for_margin(
    monthly_billable_hours: float,
    non_commission_cost_per_hour: float | None,
    revenue_rate_total: float,
    margin: float,
) -> float | None:
    if monthly_billable_hours <= 0 or non_commission_cost_per_hour is None:
        return None
    denominator = 1.0 - revenue_rate_total - margin
    if denominator <= 0:
        return None
    return non_commission_cost_per_hour / denominator
