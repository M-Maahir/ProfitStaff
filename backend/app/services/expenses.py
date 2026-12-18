"""Employment expense and payroll cost calculations."""

from dataclasses import dataclass

from app.domain.visa_rates import get_visa_rates
from app.schemas.request import (
    AdditionalExpenseInput,
    CommissionInput,
    ExpensesInput,
    HealthBenefitInput,
    HealthInput,
    ImmigrationExpenseInput,
    ImmigrationInput,
    PayerSplitInput,
)
from app.schemas.response import ExpenseBreakdown, PayerCostBreakdown, SupplementalExpenseBreakdown


@dataclass(frozen=True, slots=True)
class ExpenseResult:
    """Detailed monthly employment expenses."""

    breakdown: ExpenseBreakdown
    additional_expenses: float
    total_monthly_cost: float
    non_commission_cost_per_hour: float | None
    commission_rate_total: float
    total_cost_per_hour: float | None
    supplemental_breakdown: SupplementalExpenseBreakdown


def _monthly_amount(amount: float, frequency: str, amortize_over_months: int | None) -> float:
    if frequency == "monthly":
        return amount
    if frequency == "annual":
        return amount / 12.0
    return amount / (amortize_over_months or 1)


def _payer_shares(split: PayerSplitInput) -> dict[str, float]:
    if split.paid_by == "employer":
        return {"employer": 1.0, "employee": 0.0, "client": 0.0}
    if split.paid_by == "employee":
        return {"employer": 0.0, "employee": 1.0, "client": 0.0}
    if split.paid_by == "client":
        return {"employer": 0.0, "employee": 0.0, "client": 1.0}
    return {
        "employer": split.employer_share,
        "employee": split.employee_share,
        "client": split.client_share,
    }


def _payer_breakdown(items: list[tuple[float, PayerSplitInput]]) -> PayerCostBreakdown:
    totals = {"employer": 0.0, "employee": 0.0, "client": 0.0}
    for amount, split in items:
        for payer, share in _payer_shares(split).items():
            totals[payer] += amount * share
    return PayerCostBreakdown(**totals)


def _immigration_monthly(item: ImmigrationExpenseInput) -> float:
    filing = _monthly_amount(item.amount, item.frequency, item.amortize_over_months)
    attorney = _monthly_amount(item.attorney_fee, item.frequency, item.amortize_over_months)
    return filing + attorney


def calculate_supplemental_expenses(
    health: HealthInput,
    immigration: ImmigrationInput,
    additional_expenses: list[AdditionalExpenseInput],
) -> SupplementalExpenseBreakdown:
    health_items: list[tuple[float, HealthBenefitInput]] = [
        (benefit.monthly_amount, benefit)
        for benefit in (health.general, health.dental, health.eye)
        if benefit is not None
    ]
    immigration_entries: list[ImmigrationExpenseInput] = [
        entry
        for entry in (immigration.h1b_premium, immigration.h4, immigration.perm, immigration.i140)
        if entry is not None
    ] + immigration.additional_h4s
    immigration_items = [(_immigration_monthly(item), item) for item in immigration_entries]
    additional_items = [
        (_monthly_amount(item.amount, item.frequency, item.amortize_over_months), item)
        for item in additional_expenses
    ]
    health_costs = _payer_breakdown(health_items)
    immigration_costs = _payer_breakdown(immigration_items)
    additional_costs = _payer_breakdown(additional_items)
    return SupplementalExpenseBreakdown(
        health=health_costs,
        immigration=immigration_costs,
        additional=additional_costs,
        employer_monthly_total=(
            health_costs.employer + immigration_costs.employer + additional_costs.employer
        ),
    )


def calculate_expenses(
    *,
    monthly_gross_pay: float,
    effective_pay_cost_per_hour: float | None,
    bill_rate: float,
    monthly_billable_hours: float,
    visa_type: str,
    expenses: ExpensesInput,
    commission: CommissionInput,
    health: HealthInput,
    immigration: ImmigrationInput,
    additional_expenses: list[AdditionalExpenseInput],
) -> ExpenseResult:
    """Compute employment expenses matching Excel Calculator formulas.

    When billable hours are zero, only fixed costs remain: gross pay,
    FICA on gross pay, and monthly insurance. Per-hour costs (FUTA, SUTA,
    workers comp, admin, etc.) are dropped, matching Excel B30 fallback.
    """
    rates = get_visa_rates(visa_type)
    supplemental = calculate_supplemental_expenses(health, immigration, additional_expenses)
    health_cost = supplemental.health.employer
    immigration_cost = supplemental.immigration.employer
    other_cost = supplemental.additional.employer
    hours = monthly_billable_hours
    commission_rate_total = (
        commission.recruiter_percentage
        + commission.sales_percentage
        + commission.vms_percentage
    )

    if hours > 0:
        assert effective_pay_cost_per_hour is not None
        insurance = expenses.monthly_insurance
        fica = effective_pay_cost_per_hour * rates.fica_rate * hours
        futa = rates.futa_per_hour * hours
        suta = rates.suta_per_hour * hours
        workers_comp = expenses.workers_comp_per_hour * hours
        pto = expenses.pto_per_hour * hours
        retirement = expenses.retirement_per_hour * hours
        admin = expenses.admin_per_hour * hours
        visa = expenses.visa_expense_per_hour * hours
        recruiter = bill_rate * commission.recruiter_percentage * hours
        sales = bill_rate * commission.sales_percentage * hours
        vms = bill_rate * commission.vms_percentage * hours

        breakdown = ExpenseBreakdown(
            gross_pay=monthly_gross_pay,
            insurance=insurance,
            fica=fica,
            futa=futa,
            suta=suta,
            workers_comp=workers_comp,
            pto=pto,
            retirement=retirement,
            admin=admin,
            visa=visa,
            recruiter=recruiter,
            sales=sales,
            vms=vms,
            health=health_cost,
            immigration=immigration_cost,
            other=other_cost,
        )
        additional = (
            insurance
            + fica
            + futa
            + suta
            + workers_comp
            + pto
            + retirement
            + admin
            + visa
            + recruiter
            + sales
            + vms
            + health_cost
            + immigration_cost
            + other_cost
        )
        total_cost = monthly_gross_pay + additional
        total_cost_per_hour = total_cost / hours
        non_commission_monthly = total_cost - recruiter - sales - vms
        non_commission_per_hour = non_commission_monthly / hours
    else:
        # Excel B30 fallback when B5=0: -(insurance + gross*(1+FICA))
        insurance = expenses.monthly_insurance
        fica = monthly_gross_pay * rates.fica_rate
        breakdown = ExpenseBreakdown(
            gross_pay=monthly_gross_pay,
            insurance=insurance,
            fica=fica,
            futa=0.0,
            suta=0.0,
            workers_comp=0.0,
            pto=0.0,
            retirement=0.0,
            admin=0.0,
            visa=0.0,
            recruiter=0.0,
            sales=0.0,
            vms=0.0,
            health=health_cost,
            immigration=immigration_cost,
            other=other_cost,
        )
        additional = insurance + fica + health_cost + immigration_cost + other_cost
        total_cost = monthly_gross_pay + additional
        total_cost_per_hour = None
        non_commission_per_hour = None

    return ExpenseResult(
        breakdown=breakdown,
        additional_expenses=additional,
        total_monthly_cost=total_cost,
        non_commission_cost_per_hour=non_commission_per_hour,
        commission_rate_total=commission_rate_total,
        total_cost_per_hour=total_cost_per_hour,
        supplemental_breakdown=supplemental,
    )
