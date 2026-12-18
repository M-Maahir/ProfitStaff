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
    assert body["annual"]["profit"] == 50394.64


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
    assert body["monthly"]["total_cost"] == 13901.97
    assert body["monthly"]["profit"] == 3698.03
    supplemental = body["monthly"]["supplemental_expense_breakdown"]
    assert supplemental["health"] == {"employer": 590.0, "employee": 15.0, "client": 0.0}
    assert supplemental["immigration"] == {
        "employer": 344.86,
        "employee": 940.0,
        "client": 19.44,
    }
    assert supplemental["additional"]["employer"] == 266.67
    assert supplemental["employer_monthly_total"] == 1201.53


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


def test_shared_health_split_and_attorney_fee(client: TestClient) -> None:
    payload = {
        "compensation": {"pay_type": "salaried", "annual_salary": 140000},
        "billing": {"bill_rate": 110, "monthly_billable_hours": 160},
        "employment": {"visa_type": "H1B"},
        "expenses": {
            "monthly_insurance": 700,
            "workers_comp_per_hour": 0.35,
            "admin_per_hour": 0.5,
        },
        "health": {
            "general": {
                "monthly_amount": 500,
                "paid_by": "shared",
                "employer_share": 0.8,
                "employee_share": 0.2,
                "client_share": 0,
            }
        },
        "immigration": {
            "perm": {
                "amount": 4000,
                "attorney_fee": 3200,
                "frequency": "one_time",
                "amortize_over_months": 36,
                "paid_by": "employer",
            }
        },
    }
    response = client.post("/api/v1/calculate-margin", json=payload)
    assert response.status_code == 200, response.text
    body = response.json()
    supplemental = body["monthly"]["supplemental_expense_breakdown"]
    assert supplemental["health"] == {"employer": 400.0, "employee": 100.0, "client": 0.0}
    assert supplemental["immigration"]["employer"] == 200.0
    assert body["monthly"]["expense_breakdown"]["health"] == 400.0
    assert body["monthly"]["expense_breakdown"]["immigration"] == 200.0


def test_shared_shares_must_sum_to_one(client: TestClient) -> None:
    payload = {
        "compensation": {"pay_type": "salaried", "annual_salary": 140000},
        "billing": {"bill_rate": 110, "monthly_billable_hours": 160},
        "employment": {"visa_type": "H1B"},
        "health": {
            "general": {
                "monthly_amount": 500,
                "paid_by": "shared",
                "employer_share": 0.5,
                "employee_share": 0.2,
                "client_share": 0,
            }
        },
    }
    response = client.post("/api/v1/calculate-margin", json=payload)
    assert response.status_code == 422


def test_net_term_interest_and_desired_margin(client: TestClient) -> None:
    payload = {
        "compensation": {"pay_type": "salaried", "annual_salary": 140000},
        "billing": {"bill_rate": 110, "monthly_billable_hours": 160},
        "employment": {"visa_type": "H1B"},
        "expenses": {
            "monthly_insurance": 700,
            "workers_comp_per_hour": 0.35,
            "admin_per_hour": 0.5,
        },
        "net_term_days": 30,
        "interest_rate": 0.12,
        "desired_employer_margin": 0.20,
    }
    response = client.post("/api/v1/calculate-margin", json=payload)
    assert response.status_code == 200, response.text
    body = response.json()
    financing_rate = 0.12 * 30 / 365
    expected_financing = round(17600 * financing_rate, 2)
    assert body["financing"]["monthly_cost"] == expected_financing
    assert body["monthly"]["expense_breakdown"]["financing"] == expected_financing
    assert body["monthly"]["total_cost"] == round(13400.45 + 17600 * financing_rate, 2)
    # Non-commission cost/hr stays 83.75279...; financing is a percent of the bill rate.
    expected_break_even = round(83.75279166666667 / (1 - financing_rate), 2)
    assert body["break_even"]["hourly_billing_rate"] == expected_break_even
    expected_target = round(83.75279166666667 / (1 - financing_rate - 0.20), 2)
    assert body["target"]["hourly_billing_rate"] == expected_target
    assert body["target"]["desired_employer_margin"] == 0.20


def test_solve_required_bill_rate_from_salary(client: TestClient) -> None:
    payload = {
        "solve_for": "bill_rate",
        "compensation": {"pay_type": "salaried", "annual_salary": 140000},
        "billing": {"monthly_billable_hours": 160},
        "employment": {"visa_type": "H1B"},
        "expenses": {
            "monthly_insurance": 700,
            "workers_comp_per_hour": 0.35,
            "admin_per_hour": 0.5,
        },
        "desired_employer_margin": 0.20,
    }
    response = client.post("/api/v1/calculate-margin", json=payload)
    assert response.status_code == 200, response.text
    body = response.json()
    required_rate = body["solve"]["required_hourly_billing_rate"]
    expected_rate = round(83.75279166666667 / 0.80, 2)
    assert body["solve"]["solve_for"] == "bill_rate"
    assert body["solve"]["feasible"] is True
    assert required_rate == expected_rate
    assert body["target"]["hourly_billing_rate"] == expected_rate
    assert body["monthly"]["margin_percentage"] == pytest.approx(20.0, abs=0.05)


def test_solve_max_pay_from_bill_rate(client: TestClient) -> None:
    payload = {
        "solve_for": "pay",
        "pay_type": "hourly",
        "monthly_paid_hours": 160,
        "billing": {"bill_rate": 110, "monthly_billable_hours": 160},
        "employment": {"visa_type": "H1B"},
        "expenses": {
            "monthly_insurance": 700,
            "workers_comp_per_hour": 0.35,
            "admin_per_hour": 0.5,
        },
        "desired_employer_margin": 0.20,
    }
    response = client.post("/api/v1/calculate-margin", json=payload)
    assert response.status_code == 200, response.text
    body = response.json()
    burden = 0.006 + 0.027 + 0.35 + 0.50 + 700 / 160
    expected_effective = (110 * 0.80 - burden) / 1.0765
    expected_hourly = round(expected_effective, 2)
    expected_salary = round(expected_effective * 160 * 12, 2)
    assert body["solve"]["solve_for"] == "pay"
    assert body["solve"]["feasible"] is True
    assert body["solve"]["max_hourly_pay_rate"] == expected_hourly
    assert body["solve"]["max_annual_salary"] == expected_salary
    assert body["hourly"]["standard_pay_cost"] == expected_hourly
    assert body["monthly"]["margin_percentage"] == pytest.approx(20.0, abs=0.05)


def test_margin_mode_also_reports_max_pay(client: TestClient) -> None:
    payload = {
        "compensation": {"pay_type": "salaried", "annual_salary": 140000},
        "billing": {"bill_rate": 110, "monthly_billable_hours": 160},
        "employment": {"visa_type": "H1B"},
        "expenses": {
            "monthly_insurance": 700,
            "workers_comp_per_hour": 0.35,
            "admin_per_hour": 0.5,
        },
        "desired_employer_margin": 0.20,
    }
    response = client.post("/api/v1/calculate-margin", json=payload)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["solve"]["solve_for"] == "margin"
    assert body["solve"]["max_annual_salary"] > 140000
    assert body["solve"]["required_hourly_billing_rate"] == body["target"]["hourly_billing_rate"]


def test_solve_pay_requires_bill_rate(client: TestClient) -> None:
    payload = {
        "solve_for": "pay",
        "pay_type": "salaried",
        "billing": {"monthly_billable_hours": 160},
        "employment": {"visa_type": "H1B"},
    }
    response = client.post("/api/v1/calculate-margin", json=payload)
    assert response.status_code == 422
