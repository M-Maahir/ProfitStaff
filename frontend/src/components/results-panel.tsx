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

function payerHasAmount(costs: PayerCostBreakdown): boolean {
  return costs.employer !== 0 || costs.employee !== 0 || costs.client !== 0;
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
            Submit the form to see profitability, margin, and break-even.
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

  return (
    <div className="space-y-4">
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
