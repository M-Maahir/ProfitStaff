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
    assert billing.bill_rate is not None
    monthly = billing.bill_rate * billing.monthly_billable_hours
    return RevenueResult(monthly_revenue=monthly, annual_revenue=monthly * 12.0)
