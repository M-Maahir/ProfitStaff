"""Visa / employment classification payroll lookup (Excel Sheet2)."""

from dataclasses import dataclass

from app.config.loader import get_calculation_config


@dataclass(frozen=True, slots=True)
class VisaPayrollRates:
    """Payroll rates for a visa / employment classification."""

    fica_rate: float
    futa_per_hour: float
    suta_per_hour: float


# H-1B transfer uses the H-1B payroll table; it is not a separate tax classification.
_PAYROLL_RATE_ALIASES = {"H1 Transfer": "H1B"}


def get_visa_rates(visa_type: str) -> VisaPayrollRates:
    """Return payroll rates for a visa type.

    Args:
        visa_type: Employment classification key from Sheet2.

    Returns:
        Matching VisaPayrollRates.

    Raises:
        KeyError: If visa_type is not in the reference table.
    """
    key = _PAYROLL_RATE_ALIASES.get(visa_type, visa_type)
    configured = get_calculation_config().visa_payroll_rates[key]
    return VisaPayrollRates(**configured.model_dump())


def get_visa_types() -> tuple[str, ...]:
    types = list(get_calculation_config().visa_payroll_rates)
    for alias, source in _PAYROLL_RATE_ALIASES.items():
        if alias not in types and source in types:
            types.insert(types.index(source) + 1, alias)
    return tuple(types)
