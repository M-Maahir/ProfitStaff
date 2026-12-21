"""Response models for margin calculation."""

from typing import Literal

from pydantic import BaseModel, Field

from app.config.loader import CompanySizeProfiles


class HourlyMetrics(BaseModel):
    """Per-billable-hour metrics. Null when billable hours are zero."""

    standard_pay_cost: float | None = Field(
        description="Annual salary / configured standard annual hours for salaried; hourly pay rate for hourly"
    )
    effective_pay_cost: float | None
    total_cost: float | None
    profit: float | None


class CostLine(BaseModel):
    """One money amount in the placement ledger."""

    key: str
    label: str
    group: str
    payer: Literal["employer", "employee", "client"] = "employer"
    monthly: float
    annual: float = 0.0
    hourly: float | None = None


class ExpenseBreakdown(BaseModel):
    """Monthly expense components for auditability and charts."""

    gross_pay: float
    insurance: float
    fica: float
    futa: float
    suta: float
    workers_comp: float
    pto: float
    retirement: float
    employer_match: float = 0.0
    admin: float
    visa: float
    recruiter: float
    sales: float
    vms: float
    health: float = 0.0
    immigration: float = 0.0
    other: float = 0.0
    financing: float = 0.0


class PayerCostBreakdown(BaseModel):
    """Monthly-equivalent cost grouped by who pays it."""

    employer: float = 0.0
    employee: float = 0.0
    client: float = 0.0


class SupplementalExpenseBreakdown(BaseModel):
    health: PayerCostBreakdown
    immigration: PayerCostBreakdown
    retirement: PayerCostBreakdown = Field(default_factory=PayerCostBreakdown)
    additional: PayerCostBreakdown
    employer_monthly_total: float


class MonthlyMetrics(BaseModel):
    """Monthly profitability metrics."""

    revenue: float
    gross_pay: float
    additional_expenses: float
    total_cost: float
    profit: float
    margin_percentage: float | None
    expense_breakdown: ExpenseBreakdown
    supplemental_expense_breakdown: SupplementalExpenseBreakdown


class AnnualMetrics(BaseModel):
    """Annual projections (monthly × 12)."""

    revenue: float
    gross_pay: float
    total_cost: float
    profit: float


class FinancingMetrics(BaseModel):
    """Simple-interest financing on employer cost before financing."""

    net_term_days: int
    annual_interest_rate: float
    monthly_cost: float
    annual_cost: float


class BreakEvenMetrics(BaseModel):
    """Break-even billing rate accounting for revenue commissions."""

    hourly_billing_rate: float | None


class MarginMetrics(BaseModel):
    """One fully costed pay and billing scenario."""

    employee_id: str | None = None
    currency: str
    bill_rate: float
    monthly_billable_hours: float = 0.0
    monthly_paid_hours: float | None = None
    hourly: HourlyMetrics
    monthly: MonthlyMetrics
    annual: AnnualMetrics
    financing: FinancingMetrics
    break_even: BreakEvenMetrics
    status: Literal["profitable", "break_even", "loss"]
    cost_lines: list[CostLine] = Field(default_factory=list)


class MarginCalculateResponse(MarginMetrics):
    """The original quote and, when requested and affordable, a budget-based offer."""

    budget_offer: MarginMetrics | None = None

    model_config = {
        "json_schema_extra": {
            "examples": [
                {
                    "employee_id": "EMP-001",
                    "currency": "USD",
                    "hourly": {
                        "standard_pay_cost": 67.31,
                        "effective_pay_cost": 72.92,
                        "total_cost": 86.89,
                        "profit": 23.11,
                    },
                    "monthly": {
                        "revenue": 17600.0,
                        "gross_pay": 11666.67,
                        "additional_expenses": 2235.31,
                        "total_cost": 13901.97,
                        "profit": 3698.03,
                        "margin_percentage": 21.01,
                        "expense_breakdown": {
                            "gross_pay": 11666.67,
                            "insurance": 0.0,
                            "fica": 892.5,
                            "futa": 0.96,
                            "suta": 4.32,
                            "workers_comp": 56.0,
                            "pto": 0.0,
                            "retirement": 0.0,
                            "admin": 80.0,
                            "visa": 0.0,
                            "recruiter": 0.0,
                            "sales": 0.0,
                            "vms": 0.0,
                            "health": 590.0,
                            "immigration": 344.86,
                            "other": 266.67,
                        },
                        "supplemental_expense_breakdown": {
                            "health": {"employer": 590.0, "employee": 15.0, "client": 0.0},
                            "immigration": {"employer": 344.86, "employee": 940.0, "client": 19.44},
                            "additional": {"employer": 266.67, "employee": 0.0, "client": 0.0},
                            "employer_monthly_total": 1201.53,
                        },
                    },
                    "annual": {
                        "revenue": 211200.0,
                        "gross_pay": 140000.0,
                        "total_cost": 166823.67,
                        "profit": 44376.33,
                    },
                    "break_even": {"hourly_billing_rate": 86.89},
                    "status": "profitable",
                }
            ]
        }
    }


class VisaPayrollRateResponse(BaseModel):
    """Configured payroll rates for one visa classification."""

    fica_rate: float
    futa_per_hour: float
    suta_per_hour: float


class CalculationDefaultsResponse(BaseModel):
    """Configured payroll rates and optional company expense presets for the UI."""

    visa_payroll_rates: dict[str, VisaPayrollRateResponse]
    company_size_profiles: CompanySizeProfiles
