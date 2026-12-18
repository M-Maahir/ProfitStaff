"use client";

import { CostChart } from "@/components/cost-chart";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  marginDraft: string | null;
  onMarginDraftChange: (value: string) => void;
  canApply: boolean;
  applying: boolean;
  onApply: () => void;
  marginNotice: { target: number; achieved: number | null } | null;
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
  { key: "financing", label: "Financing cost" },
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

function MarginInput({
  margin,
  draft,
  error,
  onDraftChange,
  canApply,
  applying,
  onApply,
  notice,
}: {
  margin: number | null;
  draft: string | null;
  error: string | null;
  onDraftChange: (value: string) => void;
  canApply: boolean;
  applying: boolean;
  onApply: () => void;
  notice: { target: number; achieved: number | null } | null;
}) {
  const shown = draft ?? (margin == null ? "" : margin.toFixed(2));
  const achievedText =
    notice?.achieved == null ? "—" : `${notice.achieved.toFixed(2)}%`;
  const differs =
    notice?.achieved != null && Math.abs(notice.achieved - notice.target) >= 0.005;

  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2">
      <p className="text-xs uppercase tracking-wide text-slate-500">Margin</p>
      <div className="mt-1 flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Input
            type="text"
            inputMode="decimal"
            aria-label="Margin"
            value={shown}
            onChange={(event) => onDraftChange(event.target.value)}
            className="pr-8"
          />
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-slate-900">
            %
          </span>
        </div>
        <Button
          type="button"
          size="sm"
          disabled={!canApply || applying}
          onClick={onApply}
        >
          {applying ? "Applying…" : "Apply"}
        </Button>
      </div>
      {error ? <p className="mt-1 text-xs text-rose-700">{error}</p> : null}
      {!error && notice ? (
        <div className="mt-1 text-xs text-emerald-800">
          <p>Margin updated successfully.</p>
          {differs ? (
            <p>
              Achieved margin: {achievedText}. The {notice.target}% target differs
              because the billing rate is rounded to cents.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function payerHasAmount(costs: PayerCostBreakdown): boolean {
  return costs.employer !== 0 || costs.employee !== 0 || costs.client !== 0;
}

export function ResultsPanel({
  result,
  error,
  loading,
  marginDraft,
  onMarginDraftChange,
  canApply,
  applying,
  onApply,
  marginNotice,
}: ResultsPanelProps) {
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

  if (error && !result) {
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
              label="Costs beyond pay"
              value={money(result.monthly.additional_expenses)}
            />
          </div>
        </CardContent>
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
              <MarginInput
                margin={result.monthly.margin_percentage}
                draft={marginDraft}
                error={error}
                onDraftChange={onMarginDraftChange}
                canApply={canApply}
                applying={applying}
                onApply={onApply}
                notice={marginNotice}
              />
            </div>
          </div>
          <div>
            <h4 className="mb-2 text-sm font-semibold text-slate-700">Financing</h4>
            <div className="grid gap-2 sm:grid-cols-2">
              <Metric
                label="Net term (days)"
                value={String(result.financing.net_term_days)}
              />
              <Metric
                label="Annual interest rate"
                value={formatPercent(result.financing.annual_interest_rate)}
              />
              <Metric
                label="Monthly financing cost"
                value={money(result.financing.monthly_cost)}
              />
              <Metric
                label="Estimated annual financing cost"
                value={money(result.financing.annual_cost)}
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
