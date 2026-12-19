"""Decimal helpers for cent-accurate money rounding."""

from decimal import Decimal, ROUND_HALF_UP


CENT = Decimal("0.01")
HUNDRED = Decimal("100")


def as_decimal(value: float | int | str | Decimal) -> Decimal:
    """Convert a numeric value to Decimal without binary float artifacts."""
    if isinstance(value, Decimal):
        return value
    return Decimal(str(value))


def round_money(value: float | int | str | Decimal | None, digits: int = 2) -> float | None:
    """Round half away from zero to the requested number of decimal places."""
    if value is None:
        return None
    quantum = Decimal("1").scaleb(-digits)
    return float(as_decimal(value).quantize(quantum, rounding=ROUND_HALF_UP))


def money(value: float | int | str | Decimal) -> Decimal:
    """Round a money amount to cents."""
    return as_decimal(value).quantize(CENT, rounding=ROUND_HALF_UP)


def as_float(value: Decimal | None) -> float | None:
    if value is None:
        return None
    return float(value)
