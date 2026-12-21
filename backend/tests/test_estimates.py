"""HR estimates through the public calculation API."""

import pytest


URL = "/api/v1/calculate-margin"


@pytest.fixture
def estimate():
    return {
        "billing": {
            "monthly_billable_hours": 160,
            "net_term_days": 45,
            "annual_interest_rate": 8,
        },
        "employment": {"visa_type": "H1"},
        "target_margin_percentage": 20,
        "commission": {"sales_percentage": 0.04, "vms_percentage": 0.01},
        "payroll_rates": {"fica_rate": 0.08, "futa_per_hour": 0.05, "suta_per_hour": 0.1},
        "expenses": {"admin_per_hour": 0.5, "retirement_per_hour": 0.25},
        "health": {
            "dependent_count": 2,
            "general": {
                "monthly_amount": 500, "per_dependent_monthly": 150,
                "paid_by": "shared", "employer_percentage": 75,
            },
            "dental": {"monthly_amount": 45, "paid_by": "employee"},
            "eye": {"per_dependent_monthly": 10},
        },
        "immigration": {
            "h1b_filing": {"amount": 1200, "amortize_over_months": 12},
            "h1b_attorney": {"amount": 600, "amortize_over_months": 12},
            "premium_enabled": True,
            "h1b_premium": {"amount": 2400, "amortize_over_months": 12},
            "h4": {"amount": 360, "amortize_over_months": 12},
            "h4_children": 2,
            "h4_per_child": {"amount": 240, "amortize_over_months": 12},
            "green_card_enabled": True,
            "perm": {"amount": 3600, "amortize_over_months": 36},
            "i140": {"amount": 720, "amortize_over_months": 36},
            "attorney_state": "TX",
            "attorney_fees_by_state": {
                "TX": {"perm": 900, "i140": 900},
                "CA": {"perm": 1800, "i140": 1800},
            },
        },
        "retirement": {
            "contribution_enabled": True, "contribution_percentage": 8,
            "matching_enabled": True, "match_percentage": 50, "match_limit_percentage": 6,
        },
        "additional_expenses": [{"name": "Laptop", "category": "IT", "frequency": "annual", "amount": 1200}],
    }


def calculate(client, payload):
    response = client.post(URL, json=payload)
    assert response.status_code == 200, response.text
    return response.json()


@pytest.mark.parametrize("visa", ["H1B", "H1 Transfer", "H4 EAD"])
def test_h4_filing_counts_children_and_charges_attorney_once(client, visa):
    transfer = visa == "H1 Transfer"
    attorney = "h1_transfer_h4_attorney" if transfer else "h4_attorney"
    extra = "h1_transfer_additional_h4s" if transfer else "additional_h4s"
    quote = calculate(client, {
        "employment": {"visa_type": visa},
        "billing": {"bill_rate": 100, "monthly_billable_hours": 160},
        "compensation": {"pay_type": "salaried", "annual_salary": 120000},
        "immigration": {
            "h4_children": 3,
            "h4_per_child": {"amount": 120, "amortize_over_months": 12},
            attorney: {"amount": 600, "amortize_over_months": 12},
            extra: [{"amount": 45, "paid_by": "employee"}],
        },
    })
    costs = quote["monthly"]["supplemental_expense_breakdown"]["immigration"]
    assert costs == {"employer": 80, "employee": 45, "client": 0}
    lines = {line["key"]: line["monthly"] for line in quote["cost_lines"]}
    assert lines["h4_per_child_employer"] == 30
    assert lines[f"{attorney}_employer"] == 50


def test_cost_lines_itemize_placement_money(client, estimate):
    estimate["billing"]["bill_rate"] = 120
    estimate["compensation"] = {"pay_type": "salaried", "annual_salary": 120000}
    quote = calculate(client, estimate)
    lines = {(line["key"], line["payer"]): line for line in quote["cost_lines"]}
    assert lines[("h1b_filing_employer", "employer")]["label"] == "H-1B Filing"
    assert lines[("h1b_filing_employer", "employer")]["monthly"] == 100
    assert lines[("h4_per_child_employer", "employer")]["label"] == "H-4 Fee per Child (2)"
    assert lines[("green_card_attorney_employer", "employer")]["monthly"] == 50
    assert lines[("health_employer", "employer")]["monthly"] == 600
    assert lines[("vision_employer", "employer")]["monthly"] == 20
    assert ("dental_employer", "employer") not in lines
    assert lines[("dental_employee", "employee")]["monthly"] == 45
    assert lines[("employer_match", "employer")]["monthly"] == 300
    assert lines[("employee_401k", "employee")]["monthly"] == 800
    assert lines[("other_0_employer", "employer")]["label"] == "Laptop"
    assert lines[("financing", "employer")]["monthly"] == quote["financing"]["monthly_cost"]
    employer_monthly = sum(
        line["monthly"] for line in quote["cost_lines"] if line["payer"] == "employer"
    )
    assert employer_monthly == pytest.approx(quote["monthly"]["additional_expenses"], abs=0.05)
    assert quote["monthly_billable_hours"] == 160
    assert lines[("h1b_filing_employer", "employer")]["hourly"] == pytest.approx(100 / 160, abs=0.01)
    assert lines[("h1b_filing_employer", "employer")]["annual"] == 1200


def test_salary_to_rate_and_back_with_all_costs(client, estimate):
    quote = calculate(client, {
        **estimate, "compensation": {"pay_type": "salaried", "annual_salary": 120000},
    })
    monthly = quote["monthly"]
    shares = monthly["supplemental_expense_breakdown"]
    assert shares["health"] == {"employer": 620, "employee": 245, "client": 0}
    assert shares["immigration"]["employer"] == 590
    assert shares["retirement"] == {"employer": 300, "employee": 800, "client": 0}
    assert shares["employer_monthly_total"] == 1610
    assert monthly["margin_percentage"] == 20
    estimate["billing"]["bill_rate"] = quote["bill_rate"]
    offer = calculate(client, estimate)
    assert offer["annual"]["gross_pay"] >= 120000
    assert offer["monthly"]["margin_percentage"] == 20


def test_hourly_uses_paid_hours_and_fractional_target(client):
    payload = {
        "solve_for": "pay", "pay_type": "hourly", "monthly_paid_hours": 150,
        "billing": {"monthly_billable_hours": 160, "bill_rate": 100},
        "employment": {"visa_type": "1099"}, "desired_employer_margin": 0.2,
    }
    offer = calculate(client, payload)
    assert offer["hourly"]["standard_pay_cost"] == 85.33
    assert offer["monthly"]["gross_pay"] == 12799.5
    assert offer["monthly"]["profit"] == 3200.5


def test_budget_offer_reprices_payroll_match_and_commissions(client, estimate):
    estimate["compensation"] = {"pay_type": "salaried", "annual_salary": 120000}
    original = calculate(client, estimate)
    quote = calculate(client, {**estimate, "include_budget_offer": True})
    offer = quote.pop("budget_offer")
    assert original["budget_offer"] is None
    assert quote == {k: v for k, v in original.items() if k != "budget_offer"}
    assert quote["annual"]["gross_pay"] == 120000
    assert offer["annual"]["revenue"] == 120000
    assert offer["annual"]["profit"] == pytest.approx(24000, abs=0.02)
    assert offer["monthly"]["margin_percentage"] == 20
    expenses = offer["monthly"]["expense_breakdown"]
    monthly_gross = offer["monthly"]["gross_pay"]
    assert expenses["employer_match"] == round(monthly_gross * 0.03, 2)
    assert expenses["sales"] == 400
    assert expenses["fica"] == round(monthly_gross * 0.08, 2)


def test_hourly_budget_uses_paid_hours_and_prices_request_by_billable_hours(client):
    quote = calculate(client, {
        "include_budget_offer": True,
        "compensation": {"pay_type": "hourly", "hourly_pay_rate": 80, "monthly_paid_hours": 150},
        "billing": {"monthly_billable_hours": 160},
        "employment": {"visa_type": "1099"},
        "expenses": {"monthly_insurance": 600},
        "target_margin_percentage": 20,
    })
    offer = quote["budget_offer"]
    assert offer["monthly"]["revenue"] == 12000
    assert offer["monthly"]["profit"] == 2400
    assert offer["hourly"]["standard_pay_cost"] == 60
    assert offer["bill_rate"] == 75
    assert quote["hourly"]["standard_pay_cost"] == 80
    assert quote["bill_rate"] == 98.44


def test_budget_preserves_exact_amount_before_rounding(client):
    quote = calculate(client, {
        "include_budget_offer": True,
        "compensation": {"pay_type": "salaried", "annual_salary": 120001},
        "billing": {"monthly_billable_hours": 157},
        "employment": {"visa_type": "1099"},
        "target_margin_percentage": 20,
    })
    assert quote["budget_offer"]["monthly"]["margin_percentage"] == 20
    assert quote["budget_offer"]["annual"]["revenue"] == 120001


def test_insufficient_budget_keeps_full_request_quote(client):
    quote = calculate(client, {
        "include_budget_offer": True,
        "compensation": {"pay_type": "salaried", "annual_salary": 12000},
        "billing": {"monthly_billable_hours": 160},
        "employment": {"visa_type": "1099"},
        "expenses": {"monthly_insurance": 800},
        "target_margin_percentage": 20,
    })
    assert quote["budget_offer"] is None
    assert quote["bill_rate"] == 14.06
    assert quote["monthly"]["margin_percentage"] == 19.99


@pytest.mark.parametrize("state,expected", [("TX", 170), ("CA", 220), (None, 120)])
def test_sponsorship_uses_only_selected_state(client, estimate, state, expected):
    estimate["billing"]["bill_rate"] = 120
    estimate["employment"]["visa_type"] = "OPT"
    estimate["immigration"]["attorney_state"] = state
    assert calculate(client, estimate)["monthly"]["expense_breakdown"]["immigration"] == expected
    estimate["immigration"]["green_card_enabled"] = False
    assert calculate(client, estimate)["monthly"]["expense_breakdown"]["immigration"] == 0


def test_disabled_options_and_employee_only_costs(client, estimate):
    estimate["billing"]["bill_rate"] = 120
    estimate["immigration"].update(premium_enabled=False, green_card_enabled=False, h4_children=0)
    estimate["retirement"]["matching_enabled"] = False
    estimate["health"]["general"]["paid_by"] = "employee"
    monthly = calculate(client, estimate)["monthly"]
    assert monthly["expense_breakdown"]["immigration"] == 180
    assert monthly["expense_breakdown"]["health"] == 20
    assert monthly["expense_breakdown"]["employer_match"] == 0
    assert monthly["supplemental_expense_breakdown"]["retirement"]["employee"] > 0
    estimate["retirement"].update(contribution_enabled=False, matching_enabled=True)
    updated = calculate(client, estimate)["monthly"]
    assert updated["supplemental_expense_breakdown"]["retirement"]["employee"] == 0
    assert updated["total_cost"] == monthly["total_cost"]


@pytest.mark.parametrize("alias,canonical", [
    ("GX", "Green Card"), ("GC", "Green Card"), ("Citizen", "US Citizen"),
    ("H1", "H1B"), ("H4EAD", "H4 EAD"),
])
def test_status_aliases(client, estimate, alias, canonical):
    estimate["billing"]["bill_rate"] = 100
    del estimate["payroll_rates"]
    estimate["employment"]["visa_type"] = alias
    result = calculate(client, estimate)
    estimate["employment"]["visa_type"] = canonical
    assert result == calculate(client, estimate)


@pytest.mark.parametrize("changes", [
    {"billing": {"bill_rate": 1, "monthly_billable_hours": 160}},
    {"billing": {"bill_rate": 100, "monthly_billable_hours": 0}},
    {"pay_type": "hourly", "monthly_paid_hours": 0},
    {"target_margin_percentage": 100},
    {"health": {"dependent_count": -1}},
    {"health": {"general": {"employer_percentage": 101}}},
    {"immigration": {"h4_children": 1.5}},
    {"immigration": {"attorney_state": "NY", "attorney_fees_by_state": {"CA": {"perm": 500}}}},
    {"immigration": {"attorney_state": "ZZ"}},
    {"retirement": {"match_limit_percentage": -2}},
])
def test_invalid_or_unaffordable_estimates(client, estimate, changes):
    estimate["billing"]["bill_rate"] = 100
    assert client.post(URL, json={**estimate, **changes}).status_code == 422
