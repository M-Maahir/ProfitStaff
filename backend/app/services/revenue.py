"""Revenue calculations."""

from dataclasses import dataclass

from app.schemas.request import BillingInput


@dataclass(frozen=True, slots=True)
class RevenueResult:
    """Monthly and annual revenue."""

    monthly_revenue: float
    annual_revenue: float


def calculate_revenue(billing: BillingInput) -> RevenueResult:
    """Compute client revenue from bill rate and billable hours.

    Args:
        billing: Client billing inputs.

    Returns:
        Monthly and annual revenue (annual = monthly × 12).
    """
    if billing.bill_rate is None:
        raise ValueError("bill_rate is required to calculate revenue")
    monthly = billing.bill_rate * billing.monthly_billable_hours
    return RevenueResult(monthly_revenue=monthly, annual_revenue=monthly * 12.0)
