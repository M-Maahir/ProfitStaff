"""Request models for margin calculation."""

from typing import Annotated, Literal
from pydantic import BaseModel, Field, model_validator
from app.config.loader import get_calculation_config
from app.domain.visa_rates import get_visa_types


class SalariedCompensation(BaseModel):
    """Fixed annual salary compensation."""

    pay_type: Literal["salaried"] = "salaried"
    annual_salary: Annotated[float, Field(gt=0, description="Annual salary")]
    standard_annual_hours: Annotated[float, Field(gt=0)] = Field(
        default_factory=lambda: get_calculation_config().standard_annual_hours
    )


class HourlyCompensation(BaseModel):
    """Hourly pay compensation."""

    pay_type: Literal["hourly"] = "hourly"
    hourly_pay_rate: Annotated[float, Field(gt=0, description="Hourly pay rate")]
    monthly_paid_hours: Annotated[float, Field(ge=0, description="Hours paid this month")]


Compensation = Annotated[
    SalariedCompensation | HourlyCompensation,
    Field(discriminator="pay_type"),
]


class BillingInput(BaseModel):
    """Client billing inputs shared by both pay types."""

    bill_rate: Annotated[float | None, Field(gt=0, description="Client billing rate per hour")] = None
    monthly_billable_hours: Annotated[
        float, Field(ge=0, description="Hours billed to the client this month")
    ]
    net_term_days: Annotated[
        int,
        Field(ge=0, description="Payment net term in whole days. 0 means no financing cost."),
    ] = 0
    annual_interest_rate: Annotated[
        float,
        Field(
            ge=0,
            description="Annual financing-rate assumption as a percent, e.g. 7.6 for 7.6%.",
        ),
    ] = 7.6


class EmploymentInput(BaseModel):
    """Employment / visa classification."""

    visa_type: Annotated[
        str,
        Field(description="Visa or employment classification"),
    ]

    @model_validator(mode="after")
    def validate_visa_type(self) -> "EmploymentInput":
        aliases = {
            "Citizen": "US Citizen", "H1": "H1B", "H4EAD": "H4 EAD",
            "GC": "Green Card", "GX": "Green Card",
        }
        self.visa_type = aliases.get(self.visa_type, self.visa_type)
        visa_types = get_visa_types()
        if self.visa_type not in visa_types:
            allowed = ", ".join(visa_types)
            raise ValueError(f"visa_type must be one of: {allowed}")
        return self


class ExpensesInput(BaseModel):
    """Employment expense inputs.

    Defaults of 0 match empty Excel cells. The Excel example that produces
    $13,400.45 uses workers_comp_per_hour=0.35 and admin_per_hour=0.50.
    """

    monthly_insurance: Annotated[float, Field(ge=0)] = 0.0
    workers_comp_per_hour: Annotated[float, Field(ge=0)] = 0.0
    pto_per_hour: Annotated[float, Field(ge=0)] = 0.0
    retirement_per_hour: Annotated[float, Field(ge=0)] = 0.0
    admin_per_hour: Annotated[float, Field(ge=0)] = 0.0
    visa_expense_per_hour: Annotated[float, Field(ge=0)] = 0.0


class CommissionInput(BaseModel):
    """Revenue-based commission percentages (as fractions, e.g. 0.05 = 5%)."""

    recruiter_percentage: Annotated[float, Field(ge=0, le=1)] = 0.0
    sales_percentage: Annotated[float, Field(ge=0, le=1)] = 0.0
    vms_percentage: Annotated[float, Field(ge=0, le=1)] = 0.0


PaidBy = Literal["employer", "employee", "client"]
Frequency = Literal["monthly", "annual", "one_time"]


class PayerAllocation(BaseModel):
    """One party's share of a split expense. Percentage is 0–100."""

    payer: PaidBy
    percentage: Annotated[float, Field(gt=0, le=100)]


def _allocation_error(shares: list[PayerAllocation] | None) -> None:
    """Single-payer requests omit allocations and keep paid_by at 100%."""
    if shares is None:
        return
    if not shares:
        raise ValueError("At least one payer is required.")
    payers = [share.payer for share in shares]
    if len(payers) != len(set(payers)):
        raise ValueError("Each payer can only be selected once.")
    total = sum(share.percentage for share in shares)
    if abs(total - 100) > 0.01:
        raise ValueError("Payment allocation must total 100%.")


class HealthBenefitInput(BaseModel):
    monthly_amount: Annotated[float, Field(ge=0)] = 0.0
    per_dependent_monthly: Annotated[float, Field(ge=0)] = 0.0
    paid_by: Literal["employer", "employee", "client", "shared"] = "employer"
    employer_percentage: Annotated[float, Field(ge=0, le=100)] = 50.0
    allocations: list[PayerAllocation] | None = None

    @model_validator(mode="after")
    def validate_allocations(self) -> "HealthBenefitInput":
        _allocation_error(self.allocations)
        return self


class HealthInput(BaseModel):
    dependent_count: Annotated[int, Field(ge=0)] = 0
    general: HealthBenefitInput | None = None
    dental: HealthBenefitInput | None = None
    eye: HealthBenefitInput | None = None


class RetirementInput(BaseModel):
    """Employee deferrals and employer match, expressed as percentages."""

    contribution_enabled: bool = False
    contribution_percentage: Annotated[float, Field(ge=0, le=100)] = 0
    matching_enabled: bool = False
    match_percentage: Annotated[float, Field(ge=0, le=100)] = 100
    match_limit_percentage: Annotated[float, Field(ge=0, le=100)] = 100

    @property
    def employee_rate(self) -> float:
        return self.contribution_percentage / 100 if self.contribution_enabled else 0

    @property
    def employer_rate(self) -> float:
        if not self.matching_enabled:
            return 0
        eligible = min(self.employee_rate, self.match_limit_percentage / 100)
        return eligible * self.match_percentage / 100


class ImmigrationExpenseInput(BaseModel):
    amount: Annotated[float, Field(ge=0)] = 0.0
    frequency: Frequency = "one_time"
    amortize_over_months: Annotated[int | None, Field(gt=0)] = None
    paid_by: PaidBy = "employer"
    allocations: list[PayerAllocation] | None = None
    label: str | None = None

    @model_validator(mode="after")
    def validate_allocations(self) -> "ImmigrationExpenseInput":
        _allocation_error(self.allocations)
        return self


StateCode = Literal[
    "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "DC", "FL", "GA", "HI", "ID",
    "IL", "IN", "IA", "KS", "KY", "LA", "ME", "MD", "MA", "MI", "MN", "MS", "MO",
    "MT", "NE", "NV", "NH", "NJ", "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA",
    "RI", "SC", "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY",
]


class AttorneySchedule(BaseModel):
    """Employer attorney fees for a single US state, by green card filing stage."""

    perm: Annotated[float, Field(ge=0)] = 0
    i140: Annotated[float, Field(ge=0)] = 0
    amortize_over_months: Annotated[int, Field(gt=0)] = 36


class ImmigrationInput(BaseModel):
    premium_enabled: bool | None = None
    h4_children: Annotated[int, Field(ge=0)] = 0
    h4_per_child: ImmigrationExpenseInput | None = None
    green_card_enabled: bool | None = None
    attorney_state: StateCode | None = None
    attorney_fees_by_state: dict[StateCode, AttorneySchedule] = Field(default_factory=dict)

    h1b_filing: ImmigrationExpenseInput | None = None
    h1b_attorney: ImmigrationExpenseInput | None = None
    h1b_premium: ImmigrationExpenseInput | None = None
    h4: ImmigrationExpenseInput | None = None
    h4_attorney: ImmigrationExpenseInput | None = None
    additional_h4s: list[ImmigrationExpenseInput] = Field(default_factory=list)
    ead: ImmigrationExpenseInput | None = None
    ead_attorney: ImmigrationExpenseInput | None = None
    opt: ImmigrationExpenseInput | None = None
    stem_opt: ImmigrationExpenseInput | None = None
    tn: ImmigrationExpenseInput | None = None
    perm: ImmigrationExpenseInput | None = None
    i140: ImmigrationExpenseInput | None = None
    h1_transfer_filing: ImmigrationExpenseInput | None = None
    h1_transfer_attorney: ImmigrationExpenseInput | None = None
    h1_transfer_premium: ImmigrationExpenseInput | None = None
    h1_transfer_h4: ImmigrationExpenseInput | None = None
    h1_transfer_h4_attorney: ImmigrationExpenseInput | None = None
    h1_transfer_ead: ImmigrationExpenseInput | None = None
    h1_transfer_ead_attorney: ImmigrationExpenseInput | None = None
    h1_transfer_additional_h4s: list[ImmigrationExpenseInput] = Field(default_factory=list)

    @model_validator(mode="after")
    def check_selected_schedule(self) -> "ImmigrationInput":
        if self.attorney_state and self.attorney_state not in self.attorney_fees_by_state:
            raise ValueError("Provide the attorney fee schedule for the selected state.")
        return self


class AdditionalExpenseInput(BaseModel):
    category: str
    name: str
    amount: Annotated[float, Field(ge=0)]
    frequency: Frequency
    amortize_over_months: Annotated[int | None, Field(gt=0)] = None
    paid_by: PaidBy = "employer"
    allocations: list[PayerAllocation] | None = None

    @model_validator(mode="after")
    def validate_allocations(self) -> "AdditionalExpenseInput":
        _allocation_error(self.allocations)
        return self


class PayrollRateInput(BaseModel):
    """Optional replacements for the visa payroll table.

    Omitted fields keep the configured rate for the selected visa, including
    exemptions stored as zero. These rates do not add wage bases or other rules.
    """

    fica_rate: Annotated[float, Field(ge=0, le=1)] | None = None
    futa_per_hour: Annotated[float, Field(ge=0)] | None = None
    suta_per_hour: Annotated[float, Field(ge=0)] | None = None


class MarginCalculateRequest(BaseModel):
    """POST /api/v1/calculate-margin request body."""

    solve_for: Literal["margin", "bill_rate", "pay"] | None = None
    include_budget_offer: bool = Field(
        default=False,
        description="Also calculate affordable pay using the requested gross amount as total revenue.",
    )
    compensation: Compensation | None = None
    pay_type: Literal["salaried", "hourly"] = "salaried"
    monthly_paid_hours: Annotated[float | None, Field(ge=0)] = None
    desired_employer_margin: Annotated[float | None, Field(ge=0, lt=1)] = None
    retirement: RetirementInput = Field(default_factory=RetirementInput)
    billing: BillingInput
    employment: EmploymentInput
    expenses: ExpensesInput = Field(default_factory=ExpensesInput)
    commission: CommissionInput = Field(default_factory=CommissionInput)
    employee_id: str | None = None
    currency: str = Field(default_factory=lambda: get_calculation_config().default_currency)
    target_margin_percentage: Annotated[
        float | None,
        Field(
            description=(
                "Target profit as a percentage of revenue, e.g. 20 for 20%. "
                "Applies to the missing input. With both inputs, adjusts the billing rate."
            )
        ),
    ] = None
    health: HealthInput = Field(default_factory=HealthInput)
    immigration: ImmigrationInput = Field(default_factory=ImmigrationInput)
    additional_expenses: list[AdditionalExpenseInput] = Field(default_factory=list)
    payroll_rates: PayrollRateInput | None = None

    @model_validator(mode="after")
    def validate_scenario(self) -> "MarginCalculateRequest":
        if self.desired_employer_margin is not None:
            if self.target_margin_percentage is not None:
                raise ValueError("Provide only one margin target.")
            self.target_margin_percentage = self.desired_employer_margin * 100
        if self.solve_for is None:
            if self.compensation is None:
                self.solve_for = "pay"
            elif self.billing.bill_rate is None or self.target_margin_percentage is not None:
                self.solve_for = "bill_rate"
            else:
                self.solve_for = "margin"
        if self.include_budget_offer and (
            self.solve_for != "bill_rate" or self.billing.bill_rate is not None
        ):
            raise ValueError("A budget offer requires employee pay without a client rate.")
        if self.solve_for != "pay" and self.compensation is None:
            raise ValueError("Enter employee pay.")
        if self.solve_for != "bill_rate" and self.billing.bill_rate is None:
            raise ValueError("Enter a client billing rate.")
        if self.solve_for == "margin" and self.target_margin_percentage is not None:
            raise ValueError("Select pay or bill_rate to apply a target margin.")
        if self.solve_for != "margin":
            if self.target_margin_percentage is None:
                self.target_margin_percentage = 0
            if self.target_margin_percentage < 0 and (self.solve_for == "pay" or self.billing.bill_rate is None):
                raise ValueError("Target margin must be at least 0%.")
        return self

    @model_validator(mode="after")
    def validate_currency(self) -> "MarginCalculateRequest":
        supported = get_calculation_config().supported_currencies
        if self.currency not in supported:
            raise ValueError(f"currency must be one of: {', '.join(supported)}")
        return self

    @model_validator(mode="before")
    @classmethod
    def accept_flat_payload(cls, value: object) -> object:
        """Normalize the convenient flat payload while retaining the original API."""
        if not isinstance(value, dict) or "compensation" in value or "billing" in value:
            return value
        data = dict(value)
        pay_type = data.get("pay_type", "salaried")
        if pay_type == "salaried" and data.get("annual_salary") is not None:
            data["compensation"] = {
                "pay_type": pay_type,
                "annual_salary": data.get("annual_salary"),
                "standard_annual_hours": data.get(
                    "standard_annual_hours", get_calculation_config().standard_annual_hours
                ),
            }
        elif pay_type == "hourly" and data.get("hourly_pay_rate") is not None:
            data["compensation"] = {
                "pay_type": pay_type,
                "hourly_pay_rate": data.get("hourly_pay_rate"),
                "monthly_paid_hours": data.get("monthly_paid_hours"),
            }
        billing = {
            "bill_rate": data.get("bill_rate"),
            "monthly_billable_hours": data.get("monthly_billable_hours"),
        }
        if "net_term_days" in data:
            billing["net_term_days"] = data["net_term_days"]
        if "annual_interest_rate" in data:
            billing["annual_interest_rate"] = data["annual_interest_rate"]
        data["billing"] = billing
        data["employment"] = {"visa_type": data.get("visa_type")}
        raw_expenses = dict(data.get("expenses") or {})
        data.setdefault("commission", {
            name: raw_expenses.pop(name, 0)
            for name in ("recruiter_percentage", "sales_percentage", "vms_percentage")
        })
        data["expenses"] = raw_expenses
        return data

    model_config = {
        "json_schema_extra": {
            "examples": [
                {
                    "pay_type": "salaried",
                    "employee_id": "EMP-001",
                    "currency": "USD",
                    "bill_rate": 110,
                    "monthly_billable_hours": 160,
                    "annual_salary": 140000,
                    "standard_annual_hours": 2080,
                    "visa_type": "H1B",
                    "expenses": {
                        "monthly_insurance": 0,
                        "workers_comp_per_hour": 0.35,
                        "pto_per_hour": 0,
                        "retirement_per_hour": 0,
                        "recruiter_percentage": 0,
                        "sales_percentage": 0,
                        "admin_per_hour": 0.5,
                        "vms_percentage": 0,
                        "visa_expense_per_hour": 0,
                    },
                    "health": {
                        "general": {"monthly_amount": 550, "paid_by": "employer"},
                        "dental": {"monthly_amount": 40, "paid_by": "employer"},
                        "eye": {"monthly_amount": 15, "paid_by": "employee"},
                    },
                    "immigration": {
                        "h1b_premium": {
                            "amount": 2805,
                            "frequency": "one_time",
                            "amortize_over_months": 12,
                            "paid_by": "employer",
                        },
                        "h4": {"amount": 470, "frequency": "one_time", "paid_by": "employee"},
                        "additional_h4s": [
                            {
                                "label": "child 1",
                                "amount": 470,
                                "frequency": "one_time",
                                "paid_by": "employee",
                            }
                        ],
                        "perm": {
                            "amount": 4000,
                            "frequency": "one_time",
                            "amortize_over_months": 36,
                            "paid_by": "employer",
                        },
                        "i140": {
                            "amount": 700,
                            "frequency": "one_time",
                            "amortize_over_months": 36,
                            "paid_by": "client",
                        },
                    },
                    "additional_expenses": [
                        {
                            "category": "technology",
                            "name": "Software subscriptions",
                            "amount": 100,
                            "frequency": "monthly",
                            "paid_by": "employer",
                        },
                        {
                            "category": "travel",
                            "name": "Client travel",
                            "amount": 2000,
                            "frequency": "annual",
                            "paid_by": "employer",
                        },
                    ],
                }
            ]
        }
    }
