"""Excel parity and edge-case tests for margin calculation."""

import pytest
from fastapi.testclient import TestClient

from app.config.loader import get_calculation_config
from app.schemas.request import MarginCalculateRequest
from app.services.calculator import calculate_margin


def test_excel_golden_case_via_service(
    excel_request: MarginCalculateRequest,
    excel_example: dict,
) -> None:
    result = calculate_margin(excel_request)
    expected = excel_example["expected"]

    assert result.status == expected["status"]
    assert result.monthly.revenue == expected["monthly"]["revenue"]
    assert result.monthly.gross_pay == expected["monthly"]["gross_pay"]
    assert result.monthly.total_cost == expected["monthly"]["total_cost"]
    assert result.monthly.profit == expected["monthly"]["profit"]
    assert result.monthly.margin_percentage == expected["monthly"]["margin_percentage"]

    assert result.hourly.standard_pay_cost == expected["hourly"]["standard_pay_cost"]
    assert result.hourly.effective_pay_cost == expected["hourly"]["effective_pay_cost"]
    assert result.hourly.total_cost == expected["hourly"]["total_cost"]
    assert result.hourly.profit == expected["hourly"]["profit"]

    assert result.annual.revenue == expected["annual"]["revenue"]
    assert result.annual.gross_pay == expected["annual"]["gross_pay"]
    assert result.annual.total_cost == expected["annual"]["total_cost"]
    assert result.annual.profit == expected["annual"]["profit"]
    assert result.break_even.hourly_billing_rate == expected["break_even"]["hourly_billing_rate"]

    # Expense breakdown pieces from the written example
    breakdown = result.monthly.expense_breakdown
    assert breakdown.gross_pay == 11666.67
    assert breakdown.insurance == 700.0
    assert breakdown.fica == 892.5
    assert breakdown.futa == 0.96
    assert breakdown.suta == 4.32
    assert breakdown.workers_comp == 56.0
    assert breakdown.admin == 80.0


def test_excel_golden_case_via_api(client: TestClient, excel_example: dict) -> None:
    response = client.post("/api/v1/calculate-margin", json=excel_example["request"])
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "profitable"
    assert body["monthly"]["total_cost"] == 13400.45
    assert body["monthly"]["margin_percentage"] == 23.86
    assert body["annual"]["profit"] == 50394.6


def test_hourly_compensation(client: TestClient) -> None:
    payload = {
        "compensation": {
            "pay_type": "hourly",
            "hourly_pay_rate": 65,
            "monthly_paid_hours": 160,
        },
        "billing": {"bill_rate": 110, "monthly_billable_hours": 160},
        "employment": {"visa_type": "H1B"},
        "expenses": {
            "monthly_insurance": 700,
            "workers_comp_per_hour": 0.35,
            "admin_per_hour": 0.5,
        },
    }
    response = client.post("/api/v1/calculate-margin", json=payload)
    assert response.status_code == 200
    body = response.json()
    assert body["monthly"]["gross_pay"] == 10400.0
    assert body["hourly"]["standard_pay_cost"] == 65.0
    assert body["hourly"]["effective_pay_cost"] == 65.0
    assert body["status"] == "profitable"


def test_zero_billable_hours(client: TestClient) -> None:
    payload = {
        "compensation": {"pay_type": "salaried", "annual_salary": 140000},
        "billing": {"bill_rate": 110, "monthly_billable_hours": 0},
        "employment": {"visa_type": "H1B"},
        "expenses": {"monthly_insurance": 700},
    }
    response = client.post("/api/v1/calculate-margin", json=payload)
    assert response.status_code == 200
    body = response.json()
    assert body["monthly"]["revenue"] == 0.0
    # Fixed costs only: gross + FICA on gross + insurance
    expected_cost = round(140000 / 12 + (140000 / 12) * 0.0765 + 700, 2)
    assert body["monthly"]["total_cost"] == expected_cost
    assert body["hourly"]["effective_pay_cost"] is None
    assert body["hourly"]["total_cost"] is None
    assert body["hourly"]["profit"] is None
    assert body["break_even"]["hourly_billing_rate"] is None
    assert body["monthly"]["margin_percentage"] is None
    assert body["status"] == "loss"


def test_opt_zero_fica(client: TestClient) -> None:
    payload = {
        "compensation": {"pay_type": "salaried", "annual_salary": 140000},
        "billing": {"bill_rate": 110, "monthly_billable_hours": 160},
        "employment": {"visa_type": "OPT"},
        "expenses": {
            "monthly_insurance": 700,
            "workers_comp_per_hour": 0.35,
            "admin_per_hour": 0.5,
        },
    }
    response = client.post("/api/v1/calculate-margin", json=payload)
    assert response.status_code == 200
    body = response.json()
    assert body["monthly"]["expense_breakdown"]["fica"] == 0.0
    # Still has FUTA/SUTA
    assert body["monthly"]["expense_breakdown"]["futa"] == 0.96
    assert body["monthly"]["expense_breakdown"]["suta"] == 4.32


def test_1099_and_c2c_zero_payroll(client: TestClient) -> None:
    for visa in ("1099", "C2C"):
        payload = {
            "compensation": {"pay_type": "salaried", "annual_salary": 140000},
            "billing": {"bill_rate": 110, "monthly_billable_hours": 160},
            "employment": {"visa_type": visa},
            "expenses": {"monthly_insurance": 700},
        }
        response = client.post("/api/v1/calculate-margin", json=payload)
        assert response.status_code == 200
        breakdown = response.json()["monthly"]["expense_breakdown"]
        assert breakdown["fica"] == 0.0
        assert breakdown["futa"] == 0.0
        assert breakdown["suta"] == 0.0


def test_break_even_with_commissions(client: TestClient) -> None:
    payload = {
        "compensation": {"pay_type": "salaried", "annual_salary": 140000},
        "billing": {"bill_rate": 110, "monthly_billable_hours": 160},
        "employment": {"visa_type": "H1B"},
        "expenses": {
            "monthly_insurance": 700,
            "workers_comp_per_hour": 0.35,
            "admin_per_hour": 0.5,
        },
        "commission": {
            "recruiter_percentage": 0.05,
            "sales_percentage": 0.05,
            "vms_percentage": 0.0,
        },
    }
    response = client.post("/api/v1/calculate-margin", json=payload)
    assert response.status_code == 200
    body = response.json()
    # Non-commission cost/hr from golden case without commissions = 83.75
    # Break-even = 83.75 / (1 - 0.10) = 93.055... → 93.06
    assert body["break_even"]["hourly_billing_rate"] == 93.06
    # Total cost/hr includes commissions on bill rate
    assert body["hourly"]["total_cost"] == round(83.75279166666667 + 110 * 0.10, 2)


def test_invalid_pay_type_payload(client: TestClient) -> None:
    payload = {
        "compensation": {"pay_type": "hourly", "annual_salary": 140000},
        "billing": {"bill_rate": 110, "monthly_billable_hours": 160},
        "employment": {"visa_type": "H1B"},
    }
    response = client.post("/api/v1/calculate-margin", json=payload)
    assert response.status_code == 422


def test_invalid_visa_type(client: TestClient) -> None:
    payload = {
        "compensation": {"pay_type": "salaried", "annual_salary": 140000},
        "billing": {"bill_rate": 110, "monthly_billable_hours": 160},
        "employment": {"visa_type": "INVALID"},
    }
    response = client.post("/api/v1/calculate-margin", json=payload)
    assert response.status_code == 422


def test_health(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_business_defaults_are_loaded_from_config() -> None:
    config = get_calculation_config()
    request = MarginCalculateRequest.model_validate(
        {
            "compensation": {"pay_type": "salaried", "annual_salary": 140000},
            "billing": {"bill_rate": 110, "monthly_billable_hours": 160},
            "employment": {"visa_type": "H1B"},
        }
    )
    assert request.currency == config.default_currency
    assert request.compensation.standard_annual_hours == config.standard_annual_hours


def test_full_flat_payload_with_health_immigration_and_additional_expenses(
    client: TestClient,
) -> None:
    payload = {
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
            {"category": "technology", "name": "Software subscriptions", "amount": 100, "frequency": "monthly"},
            {"category": "travel", "name": "Client travel", "amount": 2000, "frequency": "annual"},
        ],
    }
    response = client.post("/api/v1/calculate-margin", json=payload)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["employee_id"] == "EMP-001"
    assert body["hourly"]["standard_pay_cost"] == 67.31
    assert body["monthly"]["total_cost"] == 13901.98
    assert body["monthly"]["profit"] == 3698.02
    supplemental = body["monthly"]["supplemental_expense_breakdown"]
    assert supplemental["health"] == {"employer": 590.0, "employee": 15.0, "client": 0.0}
    assert supplemental["immigration"] == {
        "employer": 344.86,
        "employee": 940.0,
        "client": 19.44,
    }
    assert supplemental["additional"]["employer"] == 266.67
    assert supplemental["employer_monthly_total"] == 1201.53


def test_immigration_expenses_follow_selected_visa(client: TestClient) -> None:
    shared = {
        "compensation": {"pay_type": "salaried", "annual_salary": 140000},
        "billing": {"bill_rate": 110, "monthly_billable_hours": 160},
        "expenses": {
            "monthly_insurance": 700,
            "workers_comp_per_hour": 0.35,
            "admin_per_hour": 0.5,
        },
        "immigration": {
            "h1b_filing": {
                "amount": 1710,
                "frequency": "one_time",
                "amortize_over_months": 12,
                "paid_by": "employer",
            },
            "h1b_premium": {
                "amount": 1200,
                "frequency": "one_time",
                "amortize_over_months": 12,
                "paid_by": "employer",
            },
            "opt": {"amount": 410, "frequency": "one_time", "paid_by": "employer"},
            "stem_opt": {"amount": 410, "frequency": "one_time", "paid_by": "employer"},
            "tn": {"amount": 500, "frequency": "one_time", "paid_by": "employer"},
            "ead": {"amount": 410, "frequency": "one_time", "paid_by": "employer"},
            "perm": {
                "amount": 3600,
                "frequency": "one_time",
                "amortize_over_months": 36,
                "paid_by": "employer",
            },
        },
    }

    def immigration_employer(visa: str) -> float:
        response = client.post(
            "/api/v1/calculate-margin",
            json={**shared, "employment": {"visa_type": visa}},
        )
        assert response.status_code == 200, response.text
        return response.json()["monthly"]["supplemental_expense_breakdown"]["immigration"][
            "employer"
        ]

    # 1710/12 + 1200/12 + 3600/36
    assert immigration_employer("H1B") == 342.5
    # Unamortized one-time OPT amount only. H-1B and PERM amounts are ignored.
    assert immigration_employer("OPT") == 410.0
    assert immigration_employer("STEM OPT") == 410.0
    assert immigration_employer("TN") == 500.0
    assert immigration_employer("H4 EAD") == 410.0
    assert immigration_employer("CPT") == 0.0
    assert immigration_employer("US Citizen") == 0.0
    assert immigration_employer("Green Card") == 0.0
    assert immigration_employer("1099") == 0.0
    assert immigration_employer("C2C") == 0.0


def test_h1_transfer_uses_h1b_payroll_and_only_transfer_expenses(
    client: TestClient,
) -> None:
    immigration = {
        "h1b_filing": {
            "amount": 1200,
            "frequency": "one_time",
            "amortize_over_months": 12,
            "paid_by": "employer",
        },
        "h1_transfer_filing": {
            "amount": 1200,
            "frequency": "one_time",
            "amortize_over_months": 12,
            "paid_by": "employer",
        },
        "h1_transfer_attorney": {
            "amount": 600,
            "frequency": "one_time",
            "paid_by": "employer",
        },
        "h1_transfer_premium": {
            "amount": 2805,
            "frequency": "one_time",
            "amortize_over_months": 12,
            "paid_by": "employer",
        },
        "h1_transfer_h4": {"amount": 470, "frequency": "one_time", "paid_by": "employee"},
        "h1_transfer_ead": {"amount": 410, "frequency": "one_time", "paid_by": "employer"},
    }
    base = {
        "compensation": {"pay_type": "salaried", "annual_salary": 140000},
        "billing": {"bill_rate": 110, "monthly_billable_hours": 160},
        "expenses": {
            "monthly_insurance": 700,
            "workers_comp_per_hour": 0.35,
            "admin_per_hour": 0.5,
        },
        "immigration": immigration,
    }

    transfer = client.post(
        "/api/v1/calculate-margin",
        json={**base, "employment": {"visa_type": "H1 Transfer"}},
    )
    assert transfer.status_code == 200, transfer.text
    transfer_body = transfer.json()
    assert transfer_body["monthly"]["expense_breakdown"]["fica"] == 892.5
    supplemental = transfer_body["monthly"]["supplemental_expense_breakdown"]["immigration"]
    # 1200/12 + 600 + 2805/12 + 410. H-1B filing is ignored. H-4 is employee-paid.
    assert supplemental == {"employer": 1343.75, "employee": 470.0, "client": 0.0}

    without_premium = {
        **base,
        "immigration": {key: value for key, value in immigration.items() if key != "h1_transfer_premium"},
        "employment": {"visa_type": "H1 Transfer"},
    }
    no_premium = client.post("/api/v1/calculate-margin", json=without_premium)
    assert no_premium.status_code == 200, no_premium.text
    assert no_premium.json()["monthly"]["supplemental_expense_breakdown"]["immigration"][
        "employer"
    ] == 1110.0

    h1b = client.post(
        "/api/v1/calculate-margin",
        json={**base, "employment": {"visa_type": "H1B"}},
    )
    assert h1b.status_code == 200, h1b.text
    assert h1b.json()["monthly"]["supplemental_expense_breakdown"]["immigration"] == {
        "employer": 100.0,
        "employee": 0.0,
        "client": 0.0,
    }


def test_attorney_fees_follow_their_visa(client: TestClient) -> None:
    immigration = {
        "h1b_attorney": {
            "amount": 1200,
            "frequency": "one_time",
            "amortize_over_months": 12,
            "paid_by": "employer",
        },
        "h4_attorney": {"amount": 500, "frequency": "one_time", "paid_by": "employee"},
        "ead_attorney": {"amount": 410, "frequency": "one_time", "paid_by": "employer"},
        "h1_transfer_attorney": {
            "amount": 900,
            "frequency": "one_time",
            "paid_by": "employer",
        },
        "h1_transfer_h4_attorney": {
            "amount": 300,
            "frequency": "one_time",
            "paid_by": "employee",
        },
        "h1_transfer_ead_attorney": {
            "amount": 200,
            "frequency": "one_time",
            "paid_by": "employer",
        },
    }
    base = {
        "compensation": {"pay_type": "salaried", "annual_salary": 140000},
        "billing": {"bill_rate": 110, "monthly_billable_hours": 160},
        "employment": {"visa_type": "H1B"},
        "immigration": immigration,
    }

    def immigration_costs(visa: str) -> dict:
        response = client.post(
            "/api/v1/calculate-margin",
            json={**base, "employment": {"visa_type": visa}},
        )
        assert response.status_code == 200, response.text
        return response.json()["monthly"]["supplemental_expense_breakdown"]["immigration"]

    assert immigration_costs("H1B") == {"employer": 100.0, "employee": 500.0, "client": 0.0}
    assert immigration_costs("H4 EAD") == {"employer": 410.0, "employee": 500.0, "client": 0.0}
    assert immigration_costs("H1 Transfer") == {"employer": 1100.0, "employee": 300.0, "client": 0.0}
    assert immigration_costs("OPT") == {"employer": 0.0, "employee": 0.0, "client": 0.0}


def test_h1_transfer_additional_h4s_are_separate_from_h1b(client: TestClient) -> None:
    base = {
        "compensation": {"pay_type": "salaried", "annual_salary": 140000},
        "billing": {"bill_rate": 110, "monthly_billable_hours": 160},
        "immigration": {
            "additional_h4s": [
                {"label": "H1B child", "amount": 470, "frequency": "one_time", "paid_by": "employer"}
            ],
            "h1_transfer_additional_h4s": [
                {"label": "Transfer child", "amount": 250, "frequency": "one_time", "paid_by": "employer"},
                {"label": "Transfer spouse fee", "amount": 300, "frequency": "one_time", "paid_by": "employee"},
            ],
            "h1_transfer_ead": {"amount": 410, "frequency": "one_time", "paid_by": "employer"},
        },
    }

    def employer_immigration(visa: str) -> float:
        response = client.post(
            "/api/v1/calculate-margin",
            json={**base, "employment": {"visa_type": visa}},
        )
        assert response.status_code == 200, response.text
        costs = response.json()["monthly"]["supplemental_expense_breakdown"]["immigration"]
        return costs["employer"]

    assert employer_immigration("H1B") == 470.0
    assert employer_immigration("H1 Transfer") == 660.0
    assert employer_immigration("OPT") == 0.0


def _employer_cost_before_financing_payload(pay_type: str) -> dict:
    compensation = (
        {"pay_type": "salaried", "annual_salary": 120000}
        if pay_type == "salaried"
        else {
            "pay_type": "hourly",
            "hourly_pay_rate": 62.5,
            "monthly_paid_hours": 160,
        }
    )
    return {
        "compensation": compensation,
        "billing": {
            "bill_rate": 100,
            "monthly_billable_hours": 160,
            "net_term_days": 60,
            "annual_interest_rate": 7.6,
        },
        "employment": {"visa_type": "1099"},
    }


@pytest.mark.parametrize("pay_type", ["salaried", "hourly"])
def test_financing_cost_example(client: TestClient, pay_type: str) -> None:
    response = client.post(
        "/api/v1/calculate-margin",
        json=_employer_cost_before_financing_payload(pay_type),
    )
    assert response.status_code == 200, response.text
    body = response.json()
    breakdown = body["monthly"]["expense_breakdown"]
    pre_financing = round(
        sum(amount for name, amount in breakdown.items() if name != "financing"),
        2,
    )
    assert pre_financing == 10000.0
    assert body["financing"]["net_term_days"] == 60
    assert body["financing"]["annual_interest_rate"] == 7.6
    assert body["financing"]["monthly_cost"] == 124.93
    assert body["financing"]["annual_cost"] == 1499.16
    assert breakdown["financing"] == 124.93
    assert body["monthly"]["total_cost"] == 10124.93
    assert body["annual"]["total_cost"] == 121499.16
    assert body["monthly"]["profit"] == 5875.07
    assert body["hourly"]["total_cost"] == 63.28
    assert body["status"] == "profitable"


def test_zero_financing_preserves_existing_cost(client: TestClient, excel_example: dict) -> None:
    baseline = client.post("/api/v1/calculate-margin", json=excel_example["request"])
    assert baseline.status_code == 200
    for billing_override in (
        {"net_term_days": 0, "annual_interest_rate": 7.6},
        {"net_term_days": 60, "annual_interest_rate": 0},
    ):
        payload = {
            "compensation": {"pay_type": "salaried", "annual_salary": 140000},
            "billing": {
                "bill_rate": 110,
                "monthly_billable_hours": 160,
                **billing_override,
            },
            "employment": {"visa_type": "H1B"},
            "expenses": excel_example["request"].get("expenses", {}),
        }
        response = client.post("/api/v1/calculate-margin", json=payload)
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["monthly"]["total_cost"] == baseline.json()["monthly"]["total_cost"]
        assert body["financing"]["monthly_cost"] == 0.0
        assert body["financing"]["annual_cost"] == 0.0
        assert body["monthly"]["expense_breakdown"]["financing"] == 0.0
        assert body["break_even"]["hourly_billing_rate"] == baseline.json()["break_even"]["hourly_billing_rate"]


def test_omitted_financing_fields_stay_backward_compatible(
    client: TestClient, excel_example: dict
) -> None:
    response = client.post("/api/v1/calculate-margin", json=excel_example["request"])
    assert response.status_code == 200
    body = response.json()
    assert body["financing"]["net_term_days"] == 0
    assert body["financing"]["monthly_cost"] == 0.0
    assert body["monthly"]["total_cost"] == excel_example["expected"]["monthly"]["total_cost"]


def test_break_even_applies_financing_to_commissions(client: TestClient) -> None:
    payload = {
        "compensation": {"pay_type": "salaried", "annual_salary": 140000},
        "billing": {
            "bill_rate": 110,
            "monthly_billable_hours": 160,
            "net_term_days": 60,
            "annual_interest_rate": 7.6,
        },
        "employment": {"visa_type": "H1B"},
        "expenses": {
            "monthly_insurance": 700,
            "workers_comp_per_hour": 0.35,
            "admin_per_hour": 0.5,
        },
        "commission": {
            "recruiter_percentage": 0.05,
            "sales_percentage": 0.05,
            "vms_percentage": 0.0,
        },
    }
    response = client.post("/api/v1/calculate-margin", json=payload)
    assert response.status_code == 200, response.text
    body = response.json()

    base_monthly = (
        (140000 / 12) * (1 + 0.0765)
        + 700
        + 0.006 * 160
        + 0.027 * 160
        + 0.35 * 160
        + 0.5 * 160
    )
    factor = 0.076 * 60 / 365
    non_commission_per_hour = base_monthly / 160
    expected = non_commission_per_hour * (1 + factor) / (1 - 0.10 * (1 + factor))
    assert body["break_even"]["hourly_billing_rate"] == round(expected, 2)
    # The previous formula, which finances only non-commission cost, is lower.
    previous_formula = non_commission_per_hour * (1 + factor) / 0.90
    assert body["break_even"]["hourly_billing_rate"] != round(previous_formula, 2)

    exact = dict(payload)
    exact["billing"] = {**payload["billing"], "bill_rate": expected}
    settled = client.post("/api/v1/calculate-margin", json=exact)
    assert settled.status_code == 200
    assert abs(settled.json()["monthly"]["profit"]) < 0.02


def test_break_even_is_absent_when_financed_commissions_cannot_be_covered(
    client: TestClient,
) -> None:
    payload = {
        "compensation": {"pay_type": "hourly", "hourly_pay_rate": 50, "monthly_paid_hours": 160},
        "billing": {
            "bill_rate": 80,
            "monthly_billable_hours": 160,
            "net_term_days": 90,
            "annual_interest_rate": 7.6,
        },
        "employment": {"visa_type": "C2C"},
        "commission": {"recruiter_percentage": 0.99},
    }
    response = client.post("/api/v1/calculate-margin", json=payload)
    assert response.status_code == 200, response.text
    assert response.json()["break_even"]["hourly_billing_rate"] is None


@pytest.mark.parametrize(
    "billing",
    [
        {"bill_rate": 110, "monthly_billable_hours": 160, "net_term_days": -1},
        {"bill_rate": 110, "monthly_billable_hours": 160, "net_term_days": 15.5},
        {"bill_rate": 110, "monthly_billable_hours": 160, "annual_interest_rate": -1},
    ],
)
def test_financing_inputs_are_rejected(client: TestClient, billing: dict) -> None:
    response = client.post(
        "/api/v1/calculate-margin",
        json={
            "compensation": {"pay_type": "salaried", "annual_salary": 140000},
            "billing": billing,
            "employment": {"visa_type": "H1B"},
        },
    )
    assert response.status_code == 422


@pytest.mark.parametrize("pay_type", ["salaried", "hourly"])
def test_target_margin_solves_billing_rate(client: TestClient, pay_type: str) -> None:
    payload = _employer_cost_before_financing_payload(pay_type)
    payload["billing"]["net_term_days"] = 0
    payload["billing"]["bill_rate"] = 50
    payload["target_margin_percentage"] = 25

    response = client.post("/api/v1/calculate-margin", json=payload)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["bill_rate"] == round(10000 / 0.75 / 160, 2)
    assert body["monthly"]["revenue"] == round(body["bill_rate"] * 160, 2)
    assert body["monthly"]["margin_percentage"] == 25.0
    assert body["monthly"]["gross_pay"] == 10000.0


def test_target_margin_includes_commissions_and_financing(client: TestClient) -> None:
    payload = _employer_cost_before_financing_payload("salaried")
    payload["billing"]["bill_rate"] = 40
    payload["commission"] = {
        "recruiter_percentage": 0.05,
        "sales_percentage": 0.05,
        "vms_percentage": 0.0,
    }
    payload["target_margin_percentage"] = 20

    response = client.post("/api/v1/calculate-margin", json=payload)
    assert response.status_code == 200, response.text
    body = response.json()
    factor = 0.076 * 60 / 365
    revenue = (1 + factor) * 10000 / (1 - 0.20 - (1 + factor) * 0.10)
    assert body["monthly"]["margin_percentage"] == 20.0
    assert body["monthly"]["expense_breakdown"]["recruiter"] > 0
    assert body["financing"]["monthly_cost"] > 0


def test_unchanged_request_still_uses_submitted_billing_rate(
    client: TestClient, excel_example: dict
) -> None:
    response = client.post("/api/v1/calculate-margin", json=excel_example["request"])
    assert response.status_code == 200
    body = response.json()
    assert body["bill_rate"] == 110
    assert body["monthly"]["margin_percentage"] == excel_example["expected"]["monthly"]["margin_percentage"]


def test_unachievable_target_margin_is_rejected(client: TestClient) -> None:
    payload = _employer_cost_before_financing_payload("hourly")
    payload["target_margin_percentage"] = 100
    response = client.post("/api/v1/calculate-margin", json=payload)
    assert response.status_code == 422
    assert "cannot be reached" in response.json()["detail"]

    payload["billing"]["monthly_billable_hours"] = 0
    payload["target_margin_percentage"] = 10
    response = client.post("/api/v1/calculate-margin", json=payload)
    assert response.status_code == 422


@pytest.mark.parametrize(
    "missing_field_payload",
    [
        {
            "compensation": {"pay_type": "salaried"},
            "billing": {"bill_rate": 110, "monthly_billable_hours": 160},
            "employment": {"visa_type": "H1B"},
        },
        {
            "compensation": {"pay_type": "hourly", "hourly_pay_rate": 65},
            "billing": {"bill_rate": 110, "monthly_billable_hours": 160},
            "employment": {"visa_type": "H1B"},
        },
    ],
)
def test_missing_required_compensation_fields(
    client: TestClient,
    missing_field_payload: dict,
) -> None:
    response = client.post("/api/v1/calculate-margin", json=missing_field_payload)
    assert response.status_code == 422


def _split_payload(pay_type: str, immigration: dict, visa_type: str = "H1B") -> dict:
    compensation = (
        {"pay_type": "hourly", "hourly_pay_rate": 62.5, "monthly_paid_hours": 160}
        if pay_type == "hourly"
        else {"pay_type": "salaried", "annual_salary": 120000}
    )
    return {
        "compensation": compensation,
        "billing": {
            "bill_rate": 100,
            "monthly_billable_hours": 160,
            "net_term_days": 0,
            "annual_interest_rate": 7.6,
        },
        "employment": {"visa_type": visa_type},
        "expenses": {
            "monthly_insurance": 0,
            "workers_comp_per_hour": 0,
            "pto_per_hour": 0,
            "retirement_per_hour": 0,
            "admin_per_hour": 0,
            "visa_expense_per_hour": 0,
        },
        "commission": {
            "recruiter_percentage": 0,
            "sales_percentage": 0,
            "vms_percentage": 0,
        },
        "immigration": immigration,
    }


def _post(client: TestClient, payload: dict) -> dict:
    response = client.post("/api/v1/calculate-margin", json=payload)
    assert response.status_code == 200, response.text
    return response.json()


@pytest.mark.parametrize("pay_type", ["hourly", "salaried"])
def test_immigration_allocation_uses_only_employer_share(client: TestClient, pay_type: str) -> None:
    employer_only = _post(
        client,
        _split_payload(
            pay_type,
            {"h1b_filing": {"amount": 1400, "frequency": "monthly", "paid_by": "employer"}},
        ),
    )
    split = _post(
        client,
        _split_payload(
            pay_type,
            {
                "h1b_filing": {
                    "amount": 2000,
                    "frequency": "monthly",
                    "paid_by": "employer",
                    "allocations": [
                        {"payer": "employee", "percentage": 30},
                        {"payer": "employer", "percentage": 70},
                    ],
                }
            },
        ),
    )
    shares = split["monthly"]["supplemental_expense_breakdown"]["immigration"]
    assert shares["employee"] == 600
    assert shares["employer"] == 1400
    assert shares["client"] == 0
    assert split["monthly"]["expense_breakdown"]["immigration"] == 1400
    assert split["monthly"]["total_cost"] == employer_only["monthly"]["total_cost"]
    assert split["monthly"]["revenue"] == 16000
    assert split["monthly"]["revenue"] == employer_only["monthly"]["revenue"]


def test_immigration_allocation_employer_client_and_three_way(client: TestClient) -> None:
    employer_client = _post(
        client,
        _split_payload(
            "salaried",
            {
                "h1b_attorney": {
                    "amount": 1000,
                    "frequency": "monthly",
                    "paid_by": "employer",
                    "allocations": [
                        {"payer": "employer", "percentage": 60},
                        {"payer": "client", "percentage": 40},
                    ],
                }
            },
        ),
    )
    shares = employer_client["monthly"]["supplemental_expense_breakdown"]["immigration"]
    assert shares == {"employer": 600, "employee": 0, "client": 400}
    assert employer_client["monthly"]["revenue"] == 16000

    employer_only = _post(
        client,
        _split_payload(
            "salaried",
            {"h1b_attorney": {"amount": 500, "frequency": "monthly", "paid_by": "employer"}},
        ),
    )
    three_way = _post(
        client,
        _split_payload(
            "salaried",
            {
                "perm": {
                    "amount": 1000,
                    "frequency": "monthly",
                    "paid_by": "employer",
                    "allocations": [
                        {"payer": "employee", "percentage": 20},
                        {"payer": "employer", "percentage": 50},
                        {"payer": "client", "percentage": 30},
                    ],
                }
            },
        ),
    )
    shares = three_way["monthly"]["supplemental_expense_breakdown"]["immigration"]
    assert shares == {"employer": 500, "employee": 200, "client": 300}
    assert three_way["monthly"]["total_cost"] == employer_only["monthly"]["total_cost"]
    assert three_way["monthly"]["revenue"] == employer_only["monthly"]["revenue"]


def test_single_payer_and_amortized_allocation(client: TestClient) -> None:
    for payer, amount in (("employee", 470), ("employer", 780), ("client", 2500)):
        body = _post(
            client,
            _split_payload(
                "hourly",
                {"h4": {"amount": amount, "frequency": "monthly", "paid_by": payer}},
            ),
        )
        shares = body["monthly"]["supplemental_expense_breakdown"]["immigration"]
        assert shares[payer] == amount
        assert body["monthly"]["expense_breakdown"]["immigration"] == (amount if payer == "employer" else 0)

    amortized = _post(
        client,
        _split_payload(
            "hourly",
            {
                "h1b_filing": {
                    "amount": 1200,
                    "frequency": "one_time",
                    "amortize_over_months": 12,
                    "paid_by": "employer",
                    "allocations": [
                        {"payer": "employer", "percentage": 50},
                        {"payer": "employee", "percentage": 50},
                    ],
                }
            },
        ),
    )
    shares = amortized["monthly"]["supplemental_expense_breakdown"]["immigration"]
    assert shares["employer"] == 50
    assert shares["employee"] == 50
    assert amortized["monthly"]["expense_breakdown"]["immigration"] == 50


def test_hidden_visa_expenses_and_invalid_allocations_are_excluded(client: TestClient) -> None:
    hidden = _post(
        client,
        _split_payload(
            "salaried",
            {
                "h1b_filing": {
                    "amount": 2000,
                    "frequency": "monthly",
                    "paid_by": "employer",
                    "allocations": [
                        {"payer": "employer", "percentage": 70},
                        {"payer": "employee", "percentage": 30},
                    ],
                },
                "opt": {"amount": 410, "frequency": "monthly", "paid_by": "employer"},
            },
            visa_type="OPT",
        ),
    )
    shares = hidden["monthly"]["supplemental_expense_breakdown"]["immigration"]
    assert shares == {"employer": 410, "employee": 0, "client": 0}

    for allocations in (
        [
            {"payer": "employee", "percentage": 40},
            {"payer": "employer", "percentage": 40},
        ],
        [
            {"payer": "employer", "percentage": 70},
            {"payer": "client", "percentage": 50},
        ],
        [{"payer": "employer", "percentage": 0}],
        [
            {"payer": "employer", "percentage": 110},
            {"payer": "employee", "percentage": -10},
        ],
        [],
        [
            {"payer": "employer", "percentage": 50},
            {"payer": "employer", "percentage": 50},
        ],
    ):
        response = client.post(
            "/api/v1/calculate-margin",
            json=_split_payload(
                "hourly",
                {
                    "tn": {
                        "amount": 500,
                        "frequency": "monthly",
                        "paid_by": "employer",
                        "allocations": allocations,
                    }
                },
                visa_type="TN",
            ),
        )
        assert response.status_code == 422, allocations


def test_omitted_payroll_rates_match_the_visa_table(client: TestClient, excel_example: dict) -> None:
    baseline = client.post("/api/v1/calculate-margin", json=excel_example["request"])
    explicit = client.post(
        "/api/v1/calculate-margin",
        json={**excel_example["request"], "payroll_rates": {}},
    )
    assert baseline.status_code == 200
    assert explicit.json() == baseline.json()


def test_payroll_rate_override_replaces_only_the_supplied_rate(
    client: TestClient, excel_example: dict
) -> None:
    baseline = client.post("/api/v1/calculate-margin", json=excel_example["request"]).json()
    payload = {
        **excel_example["request"],
        "payroll_rates": {"fica_rate": 0.1},
    }
    response = client.post("/api/v1/calculate-margin", json=payload)
    assert response.status_code == 200
    body = response.json()
    expected_fica = baseline["monthly"]["expense_breakdown"]["fica"] * (0.1 / 0.0765)
    assert body["monthly"]["expense_breakdown"]["fica"] == pytest.approx(expected_fica, abs=0.01)
    assert body["monthly"]["expense_breakdown"]["futa"] == baseline["monthly"]["expense_breakdown"]["futa"]
    assert body["monthly"]["expense_breakdown"]["suta"] == baseline["monthly"]["expense_breakdown"]["suta"]
    assert body["monthly"]["revenue"] == baseline["monthly"]["revenue"]


def test_opt_fica_exemption_remains_without_an_override(client: TestClient) -> None:
    payload = {
        "compensation": {"pay_type": "salaried", "annual_salary": 140000},
        "billing": {"bill_rate": 110, "monthly_billable_hours": 160},
        "employment": {"visa_type": "OPT"},
        "expenses": {"monthly_insurance": 700},
    }
    response = client.post("/api/v1/calculate-margin", json=payload)
    assert response.status_code == 200
    assert response.json()["monthly"]["expense_breakdown"]["fica"] == 0.0


def test_negative_payroll_rate_is_rejected(client: TestClient, excel_example: dict) -> None:
    payload = {**excel_example["request"], "payroll_rates": {"futa_per_hour": -0.01}}
    response = client.post("/api/v1/calculate-margin", json=payload)
    assert response.status_code == 422


def test_reported_money_reconciles_and_target_margin_is_exact(client: TestClient) -> None:
    quote = client.post(
        "/api/v1/calculate-margin",
        json={
            "solve_for": "bill_rate",
            "compensation": {
                "pay_type": "hourly",
                "hourly_pay_rate": 50,
                "monthly_paid_hours": 160,
            },
            "billing": {"monthly_billable_hours": 160},
            "employment": {"visa_type": "H1B"},
            "expenses": {
                "monthly_insurance": 700,
                "workers_comp_per_hour": 0.35,
                "admin_per_hour": 0.5,
            },
            "target_margin_percentage": 20,
        },
    )
    assert quote.status_code == 200, quote.text
    body = quote.json()
    monthly = body["monthly"]
    assert monthly["profit"] == round(monthly["revenue"] - monthly["total_cost"], 2)
    assert body["annual"]["total_cost"] == round(monthly["total_cost"] * 12, 2)
    assert monthly["margin_percentage"] == 20.0
    employer_lines = sum(
        line["monthly"] for line in body["cost_lines"] if line["payer"] == "employer"
    )
    assert round(monthly["gross_pay"] + employer_lines, 2) == monthly["total_cost"]


def test_additional_expense_allocation_uses_only_employer_share(client: TestClient) -> None:
    employer_only = _post(
        client,
        {
            **_split_payload("salaried", {}),
            "additional_expenses": [
                {
                    "category": "technology",
                    "name": "Laptop",
                    "amount": 200,
                    "frequency": "monthly",
                    "paid_by": "employer",
                }
            ],
        },
    )
    split = _post(
        client,
        {
            **_split_payload("salaried", {}),
            "additional_expenses": [
                {
                    "category": "technology",
                    "name": "Laptop",
                    "amount": 200,
                    "frequency": "monthly",
                    "paid_by": "employer",
                    "allocations": [
                        {"payer": "employer", "percentage": 70},
                        {"payer": "employee", "percentage": 30},
                    ],
                }
            ],
        },
    )
    shares = split["monthly"]["supplemental_expense_breakdown"]["additional"]
    assert shares["employer"] == 140
    assert shares["employee"] == 60
    assert shares["client"] == 0
    assert split["monthly"]["expense_breakdown"]["other"] == 140
    assert employer_only["monthly"]["expense_breakdown"]["other"] == 200
    assert split["monthly"]["total_cost"] == employer_only["monthly"]["total_cost"] - 60
    payers = {
        (line["payer"], line["monthly"])
        for line in split["cost_lines"]
        if line["group"] == "other"
    }
    assert payers == {("employer", 140.0), ("employee", 60.0)}

    invalid = client.post(
        "/api/v1/calculate-margin",
        json={
            **_split_payload("salaried", {}),
            "additional_expenses": [
                {
                    "category": "technology",
                    "name": "Laptop",
                    "amount": 200,
                    "frequency": "monthly",
                    "allocations": [
                        {"payer": "employer", "percentage": 40},
                        {"payer": "employee", "percentage": 40},
                    ],
                }
            ],
        },
    )
    assert invalid.status_code == 422


def test_health_allocation_uses_only_employer_share(client: TestClient) -> None:
    employer_only = _post(
        client,
        {
            **_split_payload("salaried", {}),
            "health": {
                "general": {"monthly_amount": 200, "paid_by": "employer"},
            },
        },
    )
    split = _post(
        client,
        {
            **_split_payload("salaried", {}),
            "health": {
                "general": {
                    "monthly_amount": 200,
                    "paid_by": "employer",
                    "allocations": [
                        {"payer": "employer", "percentage": 50},
                        {"payer": "employee", "percentage": 30},
                        {"payer": "client", "percentage": 20},
                    ],
                },
            },
        },
    )
    shares = split["monthly"]["supplemental_expense_breakdown"]["health"]
    assert shares["employer"] == 100
    assert shares["employee"] == 60
    assert shares["client"] == 40
    assert split["monthly"]["expense_breakdown"]["health"] == 100
    assert employer_only["monthly"]["expense_breakdown"]["health"] == 200
    assert split["monthly"]["total_cost"] == employer_only["monthly"]["total_cost"] - 100
    payers = {
        (line["payer"], line["monthly"])
        for line in split["cost_lines"]
        if line["group"] == "benefits" and line["key"].startswith("health_")
    }
    assert payers == {("employer", 100.0), ("employee", 60.0), ("client", 40.0)}

    invalid = client.post(
        "/api/v1/calculate-margin",
        json={
            **_split_payload("salaried", {}),
            "health": {
                "general": {
                    "monthly_amount": 200,
                    "allocations": [
                        {"payer": "employer", "percentage": 40},
                        {"payer": "employee", "percentage": 40},
                    ],
                }
            },
        },
    )
    assert invalid.status_code == 422


def test_calculation_defaults_come_from_configuration(client: TestClient) -> None:
    response = client.get("/api/v1/calculation-defaults")
    assert response.status_code == 200
    profiles = response.json()["company_size_profiles"]
    assert profiles == get_calculation_config().company_size_profiles.model_dump()
    assert set(profiles) == {"small", "medium", "large"}
    rates = response.json()["visa_payroll_rates"]
    assert rates["H1B"] == {"fica_rate": 0.0765, "futa_per_hour": 0.006, "suta_per_hour": 0.027}
    assert rates["H1 Transfer"] == rates["H1B"]
    assert rates["OPT"]["fica_rate"] == 0.0
    assert rates["OPT"]["futa_per_hour"] == 0.006
    assert rates["1099"] == {"fica_rate": 0.0, "futa_per_hour": 0.0, "suta_per_hour": 0.0}


@pytest.mark.parametrize("size", ["small", "medium", "large"])
def test_company_profile_uses_existing_expenses_and_benefits(client: TestClient, size: str) -> None:
    profile = client.get("/api/v1/calculation-defaults").json()["company_size_profiles"][size]
    response = client.post("/api/v1/calculate-margin", json={
        "compensation": {"pay_type": "salaried", "annual_salary": 120000},
        "billing": {"bill_rate": 100, "monthly_billable_hours": 160},
        "employment": {"visa_type": "H1B"},
        "expenses": {
            "admin_per_hour": profile["admin_per_hour"],
            "workers_comp_per_hour": profile["workers_comp_per_hour"],
        },
        "health": {"general": {"monthly_amount": profile["medical_monthly"]}},
        "retirement": {
            "contribution_enabled": True, "contribution_percentage": 10,
            "matching_enabled": True, "match_percentage": 50,
            "match_limit_percentage": profile["match_limit_percentage"],
        },
    })
    assert response.status_code == 200
    costs = response.json()["monthly"]["expense_breakdown"]
    assert costs["admin"] == pytest.approx(profile["admin_per_hour"] * 160)
    assert costs["workers_comp"] == pytest.approx(profile["workers_comp_per_hour"] * 160)
    assert costs["health"] == profile["medical_monthly"]
    assert costs["employer_match"] == 50 * min(10, profile["match_limit_percentage"])
