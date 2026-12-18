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
    financing_factor: float = 0.0,
) -> ProfitabilityResult:
    """Compute profit, margin, break-even rate, and status.

    Financing is already included in total_monthly_cost. Break-even applies the
    same factor to non-commission cost and to revenue-based commissions:
    non_commission_per_hour * (1 + factor) / (1 - commission_rate * (1 + factor)).
    With a zero factor this is non_commission_cost_per_hour / (1 - commission_rate).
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

    break_even: float | None
    financed_commission_rate = commission_rate_total * (1.0 + financing_factor)
    if monthly_billable_hours <= 0 or non_commission_cost_per_hour is None:
        break_even = None
    elif financed_commission_rate >= 1.0:
        break_even = None
    else:
        break_even = (
            non_commission_cost_per_hour
            * (1.0 + financing_factor)
            / (1.0 - financed_commission_rate)
        )

    return ProfitabilityResult(
        monthly_profit=monthly_profit,
        margin_percentage=margin_percentage,
        profit_per_hour=profit_per_hour,
        annual_profit=annual_profit,
        break_even_hourly_rate=break_even,
        status=_status_from_profit(monthly_profit),
    )
