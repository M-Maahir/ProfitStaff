"""Load and validate business-adjustable calculation configuration."""

import json
from functools import lru_cache
from pathlib import Path

from pydantic import BaseModel, Field, model_validator


CONFIG_PATH = Path(__file__).with_name("calculation_defaults.json")


class VisaRateConfig(BaseModel):
    fica_rate: float = Field(ge=0, le=1)
    futa_per_hour: float = Field(ge=0)
    suta_per_hour: float = Field(ge=0)


class CompanySizeProfile(BaseModel):
    employee_range: str = Field(min_length=1)
    admin_per_hour: float = Field(ge=0)
    workers_comp_per_hour: float = Field(ge=0)
    medical_monthly: float = Field(ge=0)
    match_limit_percentage: float = Field(ge=0, le=100)


class CompanySizeProfiles(BaseModel):
    small: CompanySizeProfile
    medium: CompanySizeProfile
    large: CompanySizeProfile


class CalculationConfig(BaseModel):
    default_currency: str
    supported_currencies: list[str]
    standard_annual_hours: float = Field(gt=0)
    visa_payroll_rates: dict[str, VisaRateConfig]
    company_size_profiles: CompanySizeProfiles

    @model_validator(mode="after")
    def validate_defaults(self) -> "CalculationConfig":
        if self.default_currency not in self.supported_currencies:
            raise ValueError("default_currency must be included in supported_currencies")
        if not self.visa_payroll_rates:
            raise ValueError("visa_payroll_rates must contain at least one entry")
        return self


@lru_cache(maxsize=1)
def get_calculation_config() -> CalculationConfig:
    """Read configuration once per application process."""
    with CONFIG_PATH.open(encoding="utf-8") as config_file:
        return CalculationConfig.model_validate(json.load(config_file))
