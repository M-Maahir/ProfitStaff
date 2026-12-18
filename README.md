
# ProfitStaff

# Staffing Margin Calculator

Deterministic calculator that compares client billing revenue against compensation and employment costs for **hourly** and **salaried** staff. Business rules match the Excel baseline:

`ARS_Hourly_and_Salaried_Margin_Calculator.xlsx`

## Stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js, TypeScript, Tailwind CSS, Recharts |
| Backend | Python, FastAPI, Pydantic |
| Tests | Pytest (Excel parity) |
| Runtime | Docker Compose (optional) |

No database or AI in the MVP — calculation is request/response only.

## Quick start (local)

### Backend

```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

- API docs: http://localhost:8000/docs
- Health: http://localhost:8000/health

### Frontend

```bash
cd frontend
cp .env.local.example .env.local
npm install
npm run dev
```

Open http://localhost:3000

### Docker Compose

```bash
docker compose up --build
```

- UI: http://localhost:3000
- API: http://localhost:8000

## Excel parity

The golden test case mirrors the saved workbook example:

| Input | Value |
| --- | --- |
| Pay type | Salaried |
| Annual salary | $140,000 |
| Monthly billable hours | 160 |
| Bill rate | $110/hr |
| Insurance | $700/mo |
| Visa | H1B |
| Workers comp | $0.35/hr |
| Admin | $0.50/hr |

Expected results:

- Monthly revenue: **$17,600.00**
- Monthly total cost: **$13,400.45**
- Monthly profit: **$4,199.55**
- Margin: **23.86%**
- Annual profit: **$50,394.64**

Important workbook rules preserved in code:

- FUTA / SUTA are **$/billable hour** estimates from Sheet2 (not statutory wage percents)
- FICA is a percent of effective pay from the visa lookup
- Effective pay/hr = monthly gross ÷ billable hours
- Standard hourly (display) = annual salary ÷ 2,080
- Annual figures = monthly × 12
- Break-even bill rate accounts for recruiter / sales / VMS:  
  `non_commission_cost_per_hour / (1 − commission%)`
- `solve_for` can be `margin` (both pay and bill rate known), `bill_rate` (pay known), or `pay` (customer hourly rate known). The solver uses the desired employer margin, commissions, and net-term financing.

Run parity tests:

```bash
cd backend
pytest -q
```

## API

`POST /api/v1/calculate-margin`

Salaried example:

```json
{
  "compensation": { "pay_type": "salaried", "annual_salary": 140000 },
  "billing": { "bill_rate": 110, "monthly_billable_hours": 160 },
  "employment": { "visa_type": "H1B" },
  "expenses": {
    "monthly_insurance": 700,
    "workers_comp_per_hour": 0.35,
    "admin_per_hour": 0.5
  },
  "commission": {
    "recruiter_percentage": 0,
    "sales_percentage": 0,
    "vms_percentage": 0
  }
}
```

Hourly compensation object:

```json
{
  "pay_type": "hourly",
  "hourly_pay_rate": 65,
  "monthly_paid_hours": 160
}
```

Solve the customer hourly rate from salary:

```json
{
  "solve_for": "bill_rate",
  "compensation": { "pay_type": "salaried", "annual_salary": 140000 },
  "billing": { "monthly_billable_hours": 160 },
  "employment": { "visa_type": "H1B" },
  "desired_employer_margin": 0.2
}
```

Solve the maximum hourly pay from the customer rate:

```json
{
  "solve_for": "pay",
  "pay_type": "hourly",
  "monthly_paid_hours": 160,
  "billing": { "bill_rate": 110, "monthly_billable_hours": 160 },
  "employment": { "visa_type": "H1B" },
  "desired_employer_margin": 0.2
}
```

## Project layout

```
SalaryEval/
  backend/     FastAPI calculation engine
  frontend/    Next.js calculator UI
  docker-compose.yml
  ARS_Hourly_and_Salaried_Margin_Calculator.xlsx
```

## Out of scope (later phases)

PostgreSQL persistence, multi-employee tracking, statutory tax caps, custom expense engines, auth/RBAC, PDF/Excel export, scenario comparison.
