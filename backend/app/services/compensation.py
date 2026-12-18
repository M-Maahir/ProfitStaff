"""Compensation calculations for hourly and salaried employees."""

from dataclasses import dataclass

from app.schemas.request import HourlyCompensation, MarginCalculateRequest, SalariedCompensation

@dataclass(frozen=True, slots=True)
class CompensationResult:
    """Monthly gross pay and hourly pay cost metrics."""

    monthly_gross_pay: float
    effective_pay_cost_per_hour: float | None
    standard_pay_cost_per_hour: float | None


def calculate_compensation(request: MarginCalculateRequest) -> CompensationResult:
    """Compute gross pay and effective/standard hourly costs.

    Args:
        request: Full margin calculation request.

    Returns:
        CompensationResult with monthly gross and per-hour pay costs.
    """
    billable_hours = request.billing.monthly_billable_hours
    compensation = request.compensation
    if compensation is None:
        raise ValueError("compensation is required to calculate pay")

    if isinstance(compensation, SalariedCompensation):
        monthly_gross = compensation.annual_salary / 12.0
        standard_hourly = compensation.annual_salary / compensation.standard_annual_hours
    elif isinstance(compensation, HourlyCompensation):
        monthly_gross = compensation.hourly_pay_rate * compensation.monthly_paid_hours
        standard_hourly = compensation.hourly_pay_rate
    else:
        raise TypeError(f"Unsupported compensation type: {type(compensation)}")

    if billable_hours > 0:
        effective_hourly = monthly_gross / billable_hours
    else:
        effective_hourly = None

    return CompensationResult(
        monthly_gross_pay=monthly_gross,
        effective_pay_cost_per_hour=effective_hourly,
        standard_pay_cost_per_hour=standard_hourly,
    )
