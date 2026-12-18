"""Visa / employment classification payroll lookup (Excel Sheet2)."""

from dataclasses import dataclass

from app.config.loader import get_calculation_config


@dataclass(frozen=True, slots=True)
class VisaPayrollRates:
    """Payroll rates for a visa / employment classification."""

    fica_rate: float
    futa_per_hour: float
    suta_per_hour: float


def get_visa_rates(visa_type: str) -> VisaPayrollRates:
    """Return payroll rates for a visa type.

    Args:
        visa_type: Employment classification key from Sheet2.

    Returns:
        Matching VisaPayrollRates.

    Raises:
        KeyError: If visa_type is not in the reference table.
    """
    configured = get_calculation_config().visa_payroll_rates[visa_type]
    return VisaPayrollRates(**configured.model_dump())


def get_visa_types() -> tuple[str, ...]:
    return tuple(get_calculation_config().visa_payroll_rates)
