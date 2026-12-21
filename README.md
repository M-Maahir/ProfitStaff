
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

## Estimating an offer

| What HR knows | Select | Result |
| --- | --- | --- |
| Requested salary or hourly pay | Employee Pay | Affordable offer first, then the client rate required for the full request |
| Client hourly rate | Client Rate | Maximum annual salary or hourly pay |
| Both amounts | Both Known | Profit, margin and break-even |

Choose **Salaried** and enter annual dollars (120000 for $120k), or **Hourly** and enter paid hours. In either single-input mode, enter the desired profit as a percentage of revenue. The default of 0% covers costs. New quotes round up to cents and pay offers round down.

**Employee Pay** treats the requested amount as the total budget. For hourly pay, the monthly budget is the requested hourly amount times paid hours. The first result shows the gross offer after employer expenses and profit, with the detailed costs calculated on that offer. The second result uses billable hours to price the full requested pay, including the higher pay-based costs. If the budget cannot support positive pay, the calculator shows a warning and the full-request quote with its own breakdown.

- **Health** uses a base monthly premium plus the number of covered dependents times the per-dependent premium for each plan. Choose a payer or split the premium by employer percentage. The $700 workbook example appears under Medical. Other insurance is an additional employer cost.
- **Immigration** gives H-1B, H-1 Transfer and H-4 EAD separate H-4 choices, each set to **No** initially. Choose **Yes** to enter the child count and total H-4 attorney fee together, plus any applicable filing, EAD or extra dependent fees. Only the per-child fee is multiplied by the child count. **No** excludes all fees in that section while keeping the entries available if you switch back. Premium processing, sponsorship and health dependents are independent.
- **Green card sponsorship** includes PERM and I-140 expenses plus the selected state's employer-paid attorney fees. Select a state, enter both legal fees and the number of months to spread them over, then save to reuse that schedule in the same browser. Only saved schedules persist. Fees start at zero.
- **401(k)** shows employee deferrals separately from the employer match. For a 50% match on the first 6% of gross pay, an 8% deferral costs the employer 3% of pay. The fixed hourly retirement expense is separate.
- **Who pays** shows monthly equivalents by payer. Only employer shares increase employment costs. Annual figures project the modeled month across 12 months, so use 12 months of amortization to include a one-time fee once in a one-year estimate.

## Reset and copy

**Reset** at the top restores the starting estimate and recalculates it. Saved company profiles and attorney schedules remain available in the browser.

**Copy Money Ledger** beside **Fill Randomly** copies the displayed ledger in tab-separated columns for pasting into a spreadsheet. It includes the break-even rate, group totals, margin and any separate employee or client costs. If the browser blocks clipboard access, the calculator selects the text for manual copying.

## Formulas

Open **Formulas** beside **Configure** in the Money ledger to see the formulas and results for the last successful calculation. Search by name, category or expression. Select **Show steps** to see how the numbers were calculated. In Employee Pay mode, switch between **Affordable offer** and **Full request** when both are available.

## Company size profiles

Open **Configure** in the Money ledger. **Custom** starts with the current estimate. **Small**, **Medium**, and **Large** preview editable examples for administration, workers' compensation, the medical base premium and the 401(k) match limit. The match limit only affects costs when contributions and employer matching are enabled. Payroll and the other shared fields stay the same when switching sizes.

Choose **Apply** to recalculate and save the selected size's four rates in this browser. **Reset to Defaults** followed by **Apply** removes that size's saved override. Resetting **Custom** restores all fields in the dialog to the calculator defaults for the selected visa. **Cancel** discards pending changes. A new page starts in **Custom**.

The example rates and employee ranges live in `company_size_profiles` in `backend/app/config/calculation_defaults.json`. Replace them with your own figures and restart the API to reload the configuration. The UI reads them from `GET /api/v1/calculation-defaults` and submits the selected amounts through the existing expense, health and retirement inputs.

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

Omit either `compensation` or `billing.bill_rate` to infer the missing input. The solved amount is returned in `annual.gross_pay`, `hourly.standard_pay_cost` or `bill_rate`. Use either `target_margin_percentage: 20` or `desired_employer_margin: 0.2` for a 20% margin. The employment aliases Citizen, GX/GC, H1 and H4EAD use the existing US Citizen, Green Card, H1B and H4 EAD classifications.

Example with a known client rate and configurable benefits (illustrative fees only)

```json
{
  "solve_for": "pay",
  "pay_type": "salaried",
  "billing": { "bill_rate": 110, "monthly_billable_hours": 160 },
  "employment": { "visa_type": "H1B" },
  "target_margin_percentage": 20,
  "health": {
    "dependent_count": 2,
    "general": {
      "monthly_amount": 700, "per_dependent_monthly": 150,
      "paid_by": "shared", "employer_percentage": 75
    }
  },
  "immigration": {
    "h1b_filing": { "amount": 1200, "amortize_over_months": 12 },
    "premium_enabled": true,
    "h1b_premium": { "amount": 2400, "amortize_over_months": 12 },
    "h4_children": 2,
    "h4_per_child": { "amount": 240, "amortize_over_months": 12 },
    "green_card_enabled": true,
    "perm": { "amount": 3600, "amortize_over_months": 36 },
    "i140": { "amount": 720, "amortize_over_months": 36 },
    "attorney_state": "TX",
    "attorney_fees_by_state": {
      "TX": { "perm": 900, "i140": 900, "amortize_over_months": 36 }
    }
  },
  "retirement": {
    "contribution_enabled": true, "contribution_percentage": 5,
    "matching_enabled": true, "match_percentage": 50, "match_limit_percentage": 4
  }
}
```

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

To get both Employee Pay results, request the budget comparison as shown below. The top-level `bill_rate` covers the full requested salary. The affordable offer is in `budget_offer.annual.gross_pay` or `budget_offer.hourly.standard_pay_cost`. The `budget_offer` field is null when the comparison is omitted or the budget cannot fund a positive offer.

```json
{
  "solve_for": "bill_rate",
  "include_budget_offer": true,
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
