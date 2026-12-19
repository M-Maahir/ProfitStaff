"""Employment expense and payroll cost calculations."""

from dataclasses import dataclass

from app.domain.visa_rates import VisaPayrollRates, get_visa_rates
from app.schemas.request import (
    AdditionalExpenseInput,
    CommissionInput,
    ExpensesInput,
    HealthInput,
    ImmigrationExpenseInput,
    ImmigrationInput,
    RetirementInput,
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


def _payer_breakdown(items: list[tuple[float, str]]) -> PayerCostBreakdown:
    totals = {"employer": 0.0, "employee": 0.0, "client": 0.0}
    for amount, payer in items:
        totals[payer] += amount
    return PayerCostBreakdown(**totals)


def _allocated_items(monthly: float, item: ImmigrationExpenseInput) -> list[tuple[float, str]]:
    """Split an already monthly amount. A missing allocation is 100% paid_by."""
    if item.allocations:
        return [
            (monthly * share.percentage / 100.0, share.payer) for share in item.allocations
        ]
    return [(monthly, item.paid_by)]


# Fields kept for a visa. Other classifications have no immigration expenses.
_IMMIGRATION_FIELDS_BY_VISA: dict[str, frozenset[str]] = {
    "H1B": frozenset(
        {"h1b_filing", "h1b_attorney", "h1b_premium", "h4", "h4_attorney", "additional_h4s", "perm", "i140"}
    ),
    "OPT": frozenset({"opt"}),
    "STEM OPT": frozenset({"stem_opt"}),
    "H4 EAD": frozenset({"h4", "h4_attorney", "ead", "ead_attorney"}),
    "TN": frozenset({"tn"}),
    "H1 Transfer": frozenset(
        {
            "h1_transfer_filing",
            "h1_transfer_attorney",
            "h1_transfer_premium",
            "h1_transfer_h4",
            "h1_transfer_h4_attorney",
            "h1_transfer_ead",
            "h1_transfer_ead_attorney",
            "h1_transfer_additional_h4s",
        }
    ),
}
_SINGLE_IMMIGRATION_FIELDS = (
    "h1b_filing",
    "h1b_attorney",
    "h1b_premium",
    "h4",
    "h4_attorney",
    "ead",
    "ead_attorney",
    "opt",
    "stem_opt",
    "tn",
    "perm",
    "i140",
    "h1_transfer_filing",
    "h1_transfer_attorney",
    "h1_transfer_premium",
    "h1_transfer_h4",
    "h1_transfer_h4_attorney",
    "h1_transfer_ead",
    "h1_transfer_ead_attorney",
)


def applicable_immigration_entries(
    visa_type: str,
    immigration: ImmigrationInput,
) -> list[ImmigrationExpenseInput]:
    """Return only immigration expenses that apply to the selected visa."""
    allowed = _IMMIGRATION_FIELDS_BY_VISA.get(visa_type, frozenset())
    if immigration.premium_enabled is False:
        allowed = allowed.difference({"h1b_premium", "h1_transfer_premium"})
    # Legacy payloads included PERM and I-140 only for H1B.
    sponsorship = immigration.green_card_enabled
    if sponsorship is None:
        sponsorship = visa_type == "H1B"
    if sponsorship and visa_type in {"H1B", "H1 Transfer", "H4 EAD", "OPT", "STEM OPT", "CPT", "TN"}:
        allowed = allowed.union({"perm", "i140"})
    else:
        allowed = allowed.difference({"perm", "i140"})
    entries = [
        entry
        for name in _SINGLE_IMMIGRATION_FIELDS
        if name in allowed and (entry := getattr(immigration, name)) is not None
    ]
    if "additional_h4s" in allowed:
        entries.extend(immigration.additional_h4s)
    if "h1_transfer_additional_h4s" in allowed:
        entries.extend(immigration.h1_transfer_additional_h4s)
    if visa_type in {"H1B", "H1 Transfer"} and immigration.h4_children and immigration.h4_per_child:
        fee = immigration.h4_per_child
        entries.append(fee.model_copy(update={"amount": fee.amount * immigration.h4_children}))
    if "perm" in allowed and immigration.attorney_state:
        schedule = immigration.attorney_fees_by_state.get(immigration.attorney_state)
        if schedule:
            entries.append(ImmigrationExpenseInput(
                amount=schedule.perm + schedule.i140,
                amortize_over_months=schedule.amortize_over_months,
            ))
    return entries


def calculate_supplemental_expenses(
    health: HealthInput,
    immigration: ImmigrationInput,
    additional_expenses: list[AdditionalExpenseInput],
    visa_type: str,
) -> SupplementalExpenseBreakdown:
    health_items = []
    for benefit in (health.general, health.dental, health.eye):
        if benefit is None:
            continue
        total = benefit.monthly_amount + health.dependent_count * benefit.per_dependent_monthly
        if benefit.paid_by == "shared":
            employer = total * benefit.employer_percentage / 100
            health_items.extend([(employer, "employer"), (total - employer, "employee")])
        else:
            health_items.append((total, benefit.paid_by))
    immigration_entries = applicable_immigration_entries(visa_type, immigration)
    immigration_items = [
        share
        for item in immigration_entries
        for share in _allocated_items(
            _monthly_amount(item.amount, item.frequency, item.amortize_over_months),
            item,
        )
    ]
    additional_items = [
        (_monthly_amount(item.amount, item.frequency, item.amortize_over_months), item.paid_by)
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
    payroll_rates: VisaPayrollRates | None = None,
    expenses: ExpensesInput,
    retirement_plan: RetirementInput,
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
    rates = payroll_rates or get_visa_rates(visa_type)
    supplemental = calculate_supplemental_expenses(
        health, immigration, additional_expenses, visa_type
    )
    match = monthly_gross_pay * retirement_plan.employer_rate
    supplemental.retirement = PayerCostBreakdown(
        employer=match, employee=monthly_gross_pay * retirement_plan.employee_rate
    )
    supplemental.employer_monthly_total += match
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
            employer_match=match,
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
            + match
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
            employer_match=match,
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
        additional = insurance + fica + match + health_cost + immigration_cost + other_cost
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
