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

    bill_rate: Annotated[
        float | None,
        Field(gt=0, description="Client billing rate per hour"),
    ] = None
    monthly_billable_hours: Annotated[
        float, Field(ge=0, description="Hours billed to the client this month")
    ]


class EmploymentInput(BaseModel):
    """Employment / visa classification."""

    visa_type: Annotated[
        str,
        Field(description="Visa or employment classification"),
    ]

    @model_validator(mode="after")
    def validate_visa_type(self) -> "EmploymentInput":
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


PaidBy = Literal["employer", "employee", "client", "shared"]
Frequency = Literal["monthly", "annual", "one_time"]
SHARE_TOLERANCE = 0.001


class PayerSplitInput(BaseModel):
    """Who pays a cost. Shares are fractions and are used only when paid_by is shared."""

    paid_by: PaidBy = "employer"
    employer_share: Annotated[float, Field(ge=0, le=1)] = 1.0
    employee_share: Annotated[float, Field(ge=0, le=1)] = 0.0
    client_share: Annotated[float, Field(ge=0, le=1)] = 0.0

    @model_validator(mode="after")
    def validate_shared_ratio(self) -> "PayerSplitInput":
        if self.paid_by != "shared":
            return self
        total = self.employer_share + self.employee_share + self.client_share
        if abs(total - 1.0) > SHARE_TOLERANCE:
            raise ValueError("shared payer shares must sum to 1")
        return self


class HealthBenefitInput(PayerSplitInput):
    monthly_amount: Annotated[float, Field(ge=0)] = 0.0


class HealthInput(BaseModel):
    general: HealthBenefitInput | None = None
    dental: HealthBenefitInput | None = None
    eye: HealthBenefitInput | None = None


class ImmigrationExpenseInput(PayerSplitInput):
    amount: Annotated[float, Field(ge=0)] = 0.0
    attorney_fee: Annotated[float, Field(ge=0)] = 0.0
    frequency: Frequency = "one_time"
    amortize_over_months: Annotated[int | None, Field(gt=0)] = None
    label: str | None = None


class ImmigrationInput(BaseModel):
    h1b_premium: ImmigrationExpenseInput | None = None
    h4: ImmigrationExpenseInput | None = None
    additional_h4s: list[ImmigrationExpenseInput] = Field(default_factory=list)
    perm: ImmigrationExpenseInput | None = None
    i140: ImmigrationExpenseInput | None = None


class AdditionalExpenseInput(PayerSplitInput):
    category: str
    name: str
    amount: Annotated[float, Field(ge=0)]
    frequency: Frequency
    amortize_over_months: Annotated[int | None, Field(gt=0)] = None


SolveFor = Literal["margin", "bill_rate", "pay"]


class MarginCalculateRequest(BaseModel):
    """POST /api/v1/calculate-margin request body."""

    compensation: Compensation | None = None
    billing: BillingInput
    employment: EmploymentInput
    solve_for: SolveFor = "margin"
    pay_type: Literal["salaried", "hourly"] | None = None
    monthly_paid_hours: Annotated[float | None, Field(ge=0)] = None
    expenses: ExpensesInput = Field(default_factory=ExpensesInput)
    commission: CommissionInput = Field(default_factory=CommissionInput)
    employee_id: str | None = None
    currency: str = Field(default_factory=lambda: get_calculation_config().default_currency)
    health: HealthInput = Field(default_factory=HealthInput)
    immigration: ImmigrationInput = Field(default_factory=ImmigrationInput)
    additional_expenses: list[AdditionalExpenseInput] = Field(default_factory=list)
    net_term_days: Annotated[int, Field(ge=0, description="Client payment term in days")] = 0
    interest_rate: Annotated[
        float, Field(ge=0, le=1, description="Annual interest rate as a fraction")
    ] = 0.0
    desired_employer_margin: Annotated[
        float,
        Field(ge=0, le=1, description="Target employer margin as a fraction of revenue"),
    ] = 0.0

    @model_validator(mode="after")
    def validate_currency(self) -> "MarginCalculateRequest":
        supported = get_calculation_config().supported_currencies
        if self.currency not in supported:
            raise ValueError(f"currency must be one of: {', '.join(supported)}")
        return self

    @model_validator(mode="after")
    def validate_solve_inputs(self) -> "MarginCalculateRequest":
        if self.solve_for in ("margin", "bill_rate") and self.compensation is None:
            raise ValueError("compensation is required unless solve_for is pay")
        if self.solve_for in ("margin", "pay") and self.billing.bill_rate is None:
            raise ValueError("bill_rate is required unless solve_for is bill_rate")
        if self.solve_for == "pay":
            pay_type = (
                self.compensation.pay_type
                if self.compensation is not None
                else self.pay_type or "salaried"
            )
            paid_hours = (
                self.compensation.monthly_paid_hours
                if isinstance(self.compensation, HourlyCompensation)
                else self.monthly_paid_hours
            )
            if pay_type == "hourly" and (paid_hours is None or paid_hours <= 0):
                raise ValueError(
                    "monthly_paid_hours must be greater than 0 when solving hourly pay"
                )
        return self

    @model_validator(mode="before")
    @classmethod
    def accept_flat_payload(cls, value: object) -> object:
        """Normalize the convenient flat payload while retaining the original API."""
        if not isinstance(value, dict) or "compensation" in value or "billing" in value:
            return value
        data = dict(value)
        pay_type = data.get("pay_type")
        solve_for = data.get("solve_for", "margin")
        solving_pay = solve_for == "pay"
        if pay_type == "salaried" and (
            not solving_pay or data.get("annual_salary") is not None
        ):
            data["compensation"] = {
                "pay_type": pay_type,
                "annual_salary": data.get("annual_salary"),
                "standard_annual_hours": data.get(
                    "standard_annual_hours", get_calculation_config().standard_annual_hours
                ),
            }
        elif pay_type == "hourly" and (
            not solving_pay or data.get("hourly_pay_rate") is not None
        ):
            data["compensation"] = {
                "pay_type": pay_type,
                "hourly_pay_rate": data.get("hourly_pay_rate"),
                "monthly_paid_hours": data.get("monthly_paid_hours"),
            }
        data["billing"] = {
            "bill_rate": data.get("bill_rate"),
            "monthly_billable_hours": data.get("monthly_billable_hours"),
        }
        data["employment"] = {"visa_type": data.get("visa_type")}
        raw_expenses = dict(data.get("expenses") or {})
        data["commission"] = {
            name: raw_expenses.pop(name, 0)
            for name in ("recruiter_percentage", "sales_percentage", "vms_percentage")
        }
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
