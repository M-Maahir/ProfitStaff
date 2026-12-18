"use client";

import { CostChart } from "@/components/cost-chart";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type {
  ExpenseBreakdown,
  MarginCalculateResponse,
  PayerCostBreakdown,
  SupplementalExpenseBreakdown,
} from "@/lib/types";
import { formatCurrency, formatPercent } from "@/lib/utils";

interface ResultsPanelProps {
  result: MarginCalculateResponse | null;
  error: string | null;
  loading: boolean;
}

const EXPENSE_LINES: { key: keyof ExpenseBreakdown; label: string }[] = [
  { key: "gross_pay", label: "Gross pay" },
  { key: "insurance", label: "Insurance" },
  { key: "fica", label: "FICA" },
  { key: "futa", label: "FUTA" },
  { key: "suta", label: "SUTA" },
  { key: "workers_comp", label: "Workers comp" },
  { key: "pto", label: "PTO" },
  { key: "retirement", label: "401(k)" },
  { key: "admin", label: "Administration" },
  { key: "visa", label: "Visa (hourly)" },
  { key: "recruiter", label: "Recruiter" },
  { key: "sales", label: "Sales" },
  { key: "vms", label: "VMS" },
  { key: "health", label: "Health (employer)" },
  { key: "immigration", label: "Immigration (employer)" },
  { key: "other", label: "Other (employer)" },
  { key: "financing", label: "Net-term financing" },
];

const PAYER_ROWS: {
  key: keyof Pick<SupplementalExpenseBreakdown, "health" | "immigration" | "additional">;
  label: string;
}[] = [
  { key: "health", label: "Health" },
  { key: "immigration", label: "Immigration" },
  { key: "additional", label: "Other expenses" },
];

function statusStyles(status: MarginCalculateResponse["status"]) {
  switch (status) {
    case "profitable":
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    case "break_even":
      return "bg-amber-100 text-amber-900 border-amber-200";
    case "loss":
      return "bg-rose-100 text-rose-800 border-rose-200";
  }
}

function Metric({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2">
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-base font-semibold text-slate-900">{value}</p>
    </div>
  );
}

function OfferHero({
  label,
  amount,
  unit,
  supporting,
  profitAmount,
  profitTag,
  tone,
}: {
  label: string;
  amount: string;
  unit?: string;
  supporting?: string;
  profitAmount: string;
  profitTag: string;
  tone: "profit" | "loss" | "even";
}) {
  const tagClass =
    tone === "loss"
      ? "bg-rose-100 text-rose-800"
      : tone === "even"
        ? "bg-amber-100 text-amber-900"
        : "bg-emerald-100 text-emerald-800";

  return (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-teal-950 via-teal-700 to-emerald-500 px-6 py-8 text-white shadow-xl shadow-teal-900/30 sm:px-8 sm:py-10">
      <div className="pointer-events-none absolute -right-10 -top-12 h-44 w-44 rounded-full bg-white/10" />
      <div className="pointer-events-none absolute -bottom-20 right-8 h-40 w-40 rounded-full bg-white/10" />
      <p className="relative text-xs font-semibold uppercase tracking-[0.22em] text-white/80">
        {label}
      </p>
      <p className="relative mt-3 flex flex-wrap items-end gap-x-2 gap-y-1">
        <span className="font-display text-6xl font-semibold leading-none tracking-tight sm:text-7xl">
          {amount}
        </span>
        {unit ? (
          <span className="mb-1 text-xl font-medium text-white/80 sm:text-2xl">
            {unit}
          </span>
        ) : null}
      </p>
      {supporting ? (
        <p className="relative mt-3 text-sm text-white/85">{supporting}</p>
      ) : null}
      <div className="relative mt-5 flex items-center gap-3">
        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide ${tagClass}`}
        >
          {profitTag}
        </span>
        <span className="font-display text-3xl font-semibold tracking-tight">
          {profitAmount}
        </span>
      </div>
    </div>
  );
}

function payerHasAmount(costs: PayerCostBreakdown): boolean {
  return costs.employer !== 0 || costs.employee !== 0 || costs.client !== 0;
}

function decisionOffer(
  result: MarginCalculateResponse,
  money: (value: number | null | undefined) => string,
) {
  const solve = result.solve;
  if (!solve) return null;

  const tone: "profit" | "loss" | "even" =
    result.status === "loss" ? "loss" : result.status === "break_even" ? "even" : "profit";
  const profitTag = tone === "loss" ? "Loss" : tone === "even" ? "Break-even" : "Profit";

  return {
    title: "Hourly pay you can give",
    description: "After your expenses and margin.",
    label: "Hourly pay you can give",
    amount: money(solve.max_hourly_pay_rate),
    unit: "/hour",
    supporting: `${money(solve.max_annual_salary)} a year`,
    profitAmount: money(Math.abs(result.monthly.profit)),
    profitTag,
    tone,
  };
}

export function ResultsPanel({ result, error, loading }: ResultsPanelProps) {
  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Results</CardTitle>
          <CardDescription>Calculating margin…</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="border-rose-200">
        <CardHeader>
          <CardTitle>Results</CardTitle>
          <CardDescription className="text-rose-700">{error}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (!result) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Results</CardTitle>
          <CardDescription>
            Enter the pay an employee asked for, or the rate a client offered.
            The result shows what you can pay or charge, and the profit or loss.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const currency = result.currency || "USD";
  const money = (value: number | null | undefined) => formatCurrency(value, currency);
  const statusLabel =
    result.status === "break_even"
      ? "Break-even"
      : result.status === "profitable"
        ? "Profitable"
        : "Loss";
  const breakdown = result.monthly.expense_breakdown;
  const supplemental = result.monthly.supplemental_expense_breakdown;
  const visibleLines = EXPENSE_LINES.filter(
    (line) => line.key === "gross_pay" || breakdown[line.key] !== 0,
  );
  const hasSupplemental = PAYER_ROWS.some((row) =>
    payerHasAmount(supplemental[row.key]),
  );

  const solve = result.solve;
  const offer = solve?.feasible ? decisionOffer(result, money) : null;
  const solveBody = !solve ? null : solve.feasible && offer ? (
    <div className="space-y-3">
      <OfferHero
        label={offer.label}
        amount={offer.amount}
        unit={offer.unit}
        supporting={offer.supporting}
        profitAmount={offer.profitAmount}
        profitTag={offer.profitTag}
        tone={offer.tone}
      />
      <div className="grid gap-2 sm:grid-cols-2">
        <Metric
          label="Client hourly rate"
          value={money(solve.required_hourly_billing_rate)}
        />
        <Metric
          label="Annual salary you can give"
          value={money(solve.max_annual_salary)}
        />
        <Metric
          label="Monthly profit or loss"
          value={money(result.monthly.profit)}
        />
      </div>
    </div>
  ) : (
    <p className="text-sm text-rose-700">
      This client rate and cost load cannot meet your margin, even at zero pay.
      Raise the client rate or lower expenses.
    </p>
  );

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>{offer?.title ?? "The deal"}</CardTitle>
          <CardDescription>
            {offer?.description ??
              "Rates include employment costs, commissions, net-term financing, and your margin."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">{solveBody}</CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-start justify-between gap-4 space-y-0">
          <div>
            <CardTitle>Profitability</CardTitle>
            <CardDescription>
              {result.employee_id ? `${result.employee_id} · ` : ""}
              {currency} · Monthly and annual projections
            </CardDescription>
          </div>
          <span
            className={`rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wide ${statusStyles(result.status)}`}
          >
            {statusLabel}
          </span>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <h4 className="mb-2 text-sm font-semibold text-slate-700">Monthly</h4>
            <div className="grid gap-2 sm:grid-cols-2">
              <Metric label="Revenue" value={money(result.monthly.revenue)} />
              <Metric label="Total cost" value={money(result.monthly.total_cost)} />
              <Metric label="Profit / loss" value={money(result.monthly.profit)} />
              <Metric
                label="Margin"
                value={formatPercent(result.monthly.margin_percentage)}
              />
            </div>
          </div>
          <div>
            <h4 className="mb-2 text-sm font-semibold text-slate-700">Annual</h4>
            <div className="grid gap-2 sm:grid-cols-2">
              <Metric label="Revenue" value={money(result.annual.revenue)} />
              <Metric label="Total cost" value={money(result.annual.total_cost)} />
              <Metric label="Gross pay" value={money(result.annual.gross_pay)} />
              <Metric label="Profit" value={money(result.annual.profit)} />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Per billable hour</CardTitle>
          <CardDescription>
            Effective cost, total cost, and break-even billing rate
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-2 sm:grid-cols-2">
            <Metric
              label="Standard pay cost"
              value={money(result.hourly.standard_pay_cost)}
            />
            <Metric
              label="Effective pay cost"
              value={money(result.hourly.effective_pay_cost)}
            />
            <Metric
              label="Total cost / hr"
              value={money(result.hourly.total_cost)}
            />
            <Metric label="Profit / hr" value={money(result.hourly.profit)} />
            <Metric
              label="Break-even bill rate"
              value={money(result.break_even.hourly_billing_rate)}
            />
            <Metric
              label="Target bill rate"
              value={money(result.target.hourly_billing_rate)}
            />
            <Metric
              label="Costs beyond pay"
              value={money(result.monthly.additional_expenses)}
            />
            <Metric
              label="Desired employer margin"
              value={formatPercent(result.target.desired_employer_margin * 100)}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Net term and target</CardTitle>
          <CardDescription>
            Financing is interest on monthly revenue for the client payment term.
            The target bill rate includes commissions, financing, and the desired
            employer margin.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-2 sm:grid-cols-2">
            <Metric
              label="Net term"
              value={`${result.financing.net_term_days} days`}
            />
            <Metric
              label="Interest rate"
              value={formatPercent(result.financing.interest_rate * 100)}
            />
            <Metric
              label="Monthly financing"
              value={money(result.financing.monthly_cost)}
            />
            <Metric
              label="Desired margin met"
              value={
                result.target.met === null
                  ? "—"
                  : result.target.met
                    ? "Yes"
                    : "No"
              }
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Who pays</CardTitle>
          <CardDescription>
            Monthly equivalent of health, immigration, and other expenses.
            Employer amounts are included in total cost.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {hasSupplemental ? (
            <div className="space-y-3">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                    <th className="pb-2 font-medium">Category</th>
                    <th className="pb-2 text-right font-medium">Employer</th>
                    <th className="pb-2 text-right font-medium">Employee</th>
                    <th className="pb-2 text-right font-medium">Client</th>
                  </tr>
                </thead>
                <tbody>
                  {PAYER_ROWS.map((row) => {
                    const costs = supplemental[row.key];
                    return (
                      <tr key={row.key} className="border-t border-slate-100">
                        <td className="py-2 text-slate-700">{row.label}</td>
                        <td className="py-2 text-right font-medium text-slate-900">
                          {money(costs.employer)}
                        </td>
                        <td className="py-2 text-right text-slate-700">
                          {money(costs.employee)}
                        </td>
                        <td className="py-2 text-right text-slate-700">
                          {money(costs.client)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="rounded-lg bg-slate-50 px-3 py-2">
                <p className="text-xs uppercase tracking-wide text-slate-500">
                  Employer total in margin
                </p>
                <p className="mt-1 text-base font-semibold text-slate-900">
                  {money(supplemental.employer_monthly_total)}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500">
              No health, immigration, or other expenses in this calculation.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Cost composition</CardTitle>
          <CardDescription>Salary, expenses, and profit for the month</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <CostChart result={result} currency={currency} />
          <ul className="divide-y divide-slate-100 text-sm">
            {visibleLines.map((line) => (
              <li key={line.key} className="flex items-center justify-between py-1.5">
                <span className="text-slate-600">{line.label}</span>
                <span className="font-medium text-slate-900">
                  {money(breakdown[line.key])}
                </span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
