"use client";

import { useState } from "react";

import {
  CostRatesDialog,
  currentCostDraft,
  defaultCostDraft,
} from "@/components/cost-rates-dialog";
import { MoneyLedger } from "@/components/money-ledger";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type {
  CalculationMode,
  CalculatorFormValues,
  CostRateDraft,
  MarginCalculateResponse,
  PayType,
  PayerCostBreakdown,
  PayrollRateOverride,
  SupplementalExpenseBreakdown,
} from "@/lib/types";
import { cn, formatCurrency, formatPercent } from "@/lib/utils";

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
  calculationMode: CalculationMode;
  payType: PayType;
  visaRates: Record<string, PayrollRateOverride> | null;
  readForm: () => CalculatorFormValues | null;
  readPayroll: () => PayrollRateOverride | null;
  onApplyCostRates: (draft: CostRateDraft) => Promise<string | null>;
}

const PAYER_ROWS: {
  key: keyof Pick<SupplementalExpenseBreakdown, "health" | "immigration" | "retirement" | "additional">;
  label: string;
}[] = [
  { key: "health", label: "Health" },
  { key: "immigration", label: "Immigration" },
  { key: "retirement", label: "401(k)" },
  { key: "additional", label: "Other Expenses" },
];

function statusStyles(status: MarginCalculateResponse["status"]) {
  switch (status) {
    case "profitable":
      return "border-line bg-surface text-positive";
    case "break_even":
      return "border-line bg-surface text-foreground";
    case "loss":
      return "border-line bg-surface text-negative";
  }
}

function profitTone(value: number | null | undefined): "positive" | "negative" | undefined {
  if (value == null || value === 0) return undefined;
  return value > 0 ? "positive" : "negative";
}

function toneClass(tone?: "positive" | "negative") {
  if (tone === "positive") return "text-positive";
  if (tone === "negative") return "text-negative";
  return "text-foreground";
}

function Metric({
  label,
  value,
  tone,
  emphasis,
}: {
  label: string;
  value: string;
  tone?: "positive" | "negative";
  emphasis?: boolean;
}) {
  return (
    <div className="min-w-0">
      <p className="text-[13px] text-muted">{label}</p>
      <p
        className={cn(
          "mt-0.5 tabular-nums font-semibold",
          emphasis ? "text-base" : "text-sm",
          toneClass(tone),
        )}
      >
        {value}
      </p>
    </div>
  );
}

function MetricGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 gap-x-4 gap-y-3">{children}</div>;
}

function ProfitabilityBlock({
  result,
  money,
  marginDraft,
  error,
  onMarginDraftChange,
  canApply,
  applying,
  onApply,
  marginNotice,
}: {
  result: MarginCalculateResponse;
  money: (value: number | null | undefined) => string;
  marginDraft: string | null;
  error: string | null;
  onMarginDraftChange: (value: string) => void;
  canApply: boolean;
  applying: boolean;
  onApply: () => void;
  marginNotice: { target: number; achieved: number | null } | null;
}) {
  return (
    <MetricGrid>
      <Metric label="Revenue" value={money(result.monthly.revenue)} />
      <Metric label="Total Cost" value={money(result.monthly.total_cost)} emphasis />
      <Metric
        label="Monthly Profit"
        value={money(result.monthly.profit)}
        tone={profitTone(result.monthly.profit)}
        emphasis
      />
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
    </MetricGrid>
  );
}

function BudgetOfferCard({
  quote,
  payType,
  money,
  result,
  marginDraft,
  error,
  onMarginDraftChange,
  canApply,
  applying,
  onApply,
  marginNotice,
}: {
  quote: MarginCalculateResponse;
  payType: PayType;
  money: (value: number | null | undefined) => string;
  result: MarginCalculateResponse;
  marginDraft: string | null;
  error: string | null;
  onMarginDraftChange: (value: string) => void;
  canApply: boolean;
  applying: boolean;
  onApply: () => void;
  marginNotice: { target: number; achieved: number | null } | null;
}) {
  const offer = quote.budget_offer;
  const hourly = payType === "hourly";
  const unit = hourly ? "/hour" : "/year";
  const requested = hourly ? quote.hourly.standard_pay_cost : quote.annual.gross_pay;
  const offered = hourly ? offer?.hourly.standard_pay_cost : offer?.annual.gross_pay;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{hourly ? "Hourly pay you can offer" : "Annual salary you can offer"}</CardTitle>
        <CardDescription>
          The requested {money(requested)}{unit} is the total budget for pay, expenses and profit.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {offer ? (
          <>
            <div className="rounded-md bg-primary px-4 py-4 text-white">
              <p className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-[2.375rem] font-bold leading-none tracking-tight tabular-nums">
                  {money(offered)}
                </span>
                <span className="text-base text-white/80">{unit}</span>
              </p>
              <p className="mt-2 text-sm text-white/90">
                {money(offer.monthly.gross_pay)} gross per month · {formatPercent(offer.monthly.margin_percentage)} profit margin
              </p>
            </div>
            <dl className="space-y-2 text-sm tabular-nums">
              <div className="flex justify-between gap-3">
                <dt>Annual budget</dt><dd>{money(offer.annual.revenue)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>Employer expenses</dt><dd>− {money(offer.annual.total_cost - offer.annual.gross_pay)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>Company profit</dt><dd>− {money(offer.annual.profit)}</dd>
              </div>
              <div className="flex justify-between gap-3 border-t border-line pt-2 font-semibold">
                <dt>Annual gross pay</dt><dd>{money(offer.annual.gross_pay)}</dd>
              </div>
            </dl>
          </>
        ) : (
          <p role="alert" className="text-sm text-negative">
            This budget leaves no room for a positive offer after expenses and target profit.
          </p>
        )}
        <div className="rounded-md border border-line bg-selected px-3 py-3">
          <p className="text-sm font-semibold">Client rate to pay the full request</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">{money(quote.bill_rate)}/hour</p>
          <p className="mt-1 text-xs leading-5 text-muted">
            At this rate you can pay {money(requested)}{unit}, cover employer expenses
            and meet the target margin.
          </p>
        </div>
        <ProfitabilityBlock
          result={result}
          money={money}
          marginDraft={marginDraft}
          error={error}
          onMarginDraftChange={onMarginDraftChange}
          canApply={canApply}
          applying={applying}
          onApply={onApply}
          marginNotice={marginNotice}
        />
      </CardContent>
    </Card>
  );
}

function OfferCard({
  result,
  mode,
  payType,
  money,
  statusLabel,
  marginDraft,
  error,
  onMarginDraftChange,
  canApply,
  applying,
  onApply,
  marginNotice,
}: {
  result: MarginCalculateResponse;
  mode: CalculationMode;
  payType: PayType;
  money: (value: number | null | undefined) => string;
  statusLabel: string;
  marginDraft: string | null;
  error: string | null;
  onMarginDraftChange: (value: string) => void;
  canApply: boolean;
  applying: boolean;
  onApply: () => void;
  marginNotice: { target: number; achieved: number | null } | null;
}) {
  const hourlyPay = result.hourly.standard_pay_cost;
  const annualPay = result.annual.gross_pay;
  const profit = result.monthly.profit;
  const clientRate = result.bill_rate;
  const profitLabel =
    profit > 0 ? "Profit" : profit < 0 ? "Loss" : "Break-Even";

  const headline = payType === "hourly"
    ? mode === "client_rate" ? "Maximum Hourly Pay" : "Hourly Pay"
    : mode === "client_rate" ? "Maximum Annual Salary" : "Annual Salary";
  const amount = payType === "hourly" ? hourlyPay : annualPay;
  const unit = payType === "hourly" ? "/hour" : "/year";
  const supporting = payType === "hourly"
    ? `${money(annualPay)} a year`
    : `${money(hourlyPay)} an hour`;

  const profitPill =
    profit > 0
      ? "bg-white text-positive"
      : profit < 0
        ? "bg-white text-negative"
        : "bg-white/20 text-white";

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-4">
        <div>
          <CardTitle>{headline}</CardTitle>
          <CardDescription>
            {result.employee_id ? `${result.employee_id} · ` : ""}
            After expenses and margin.
          </CardDescription>
        </div>
        <span
          className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${statusStyles(result.status)}`}
        >
          {statusLabel}
        </span>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="rounded-md bg-primary px-4 py-4 text-white">
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-[2.375rem] font-bold leading-none tracking-tight">
              {money(amount)}
            </span>
            <span className="text-base font-medium text-white/80">{unit}</span>
          </p>
          <p className="mt-2 text-sm text-white/85">{supporting}</p>
          <div className="mt-3 flex items-center gap-2.5">
            <span
              className={cn(
                "rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase",
                profitPill,
              )}
            >
              {profitLabel}
            </span>
            <span className="text-xl font-semibold tabular-nums leading-none">
              {money(Math.abs(profit))}
            </span>
          </div>
        </div>
        <MetricGrid>
          <Metric label="Client Hourly Rate" value={money(clientRate)} />
          <Metric
            label={payType === "hourly" ? "Annual Salary" : "Hourly Equivalent"}
            value={money(payType === "hourly" ? annualPay : hourlyPay)}
          />
        </MetricGrid>
        <ProfitabilityBlock
          result={result}
          money={money}
          marginDraft={marginDraft}
          error={error}
          onMarginDraftChange={onMarginDraftChange}
          canApply={canApply}
          applying={applying}
          onApply={onApply}
          marginNotice={marginNotice}
        />
      </CardContent>
    </Card>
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
    <div className="col-span-2">
      <p className="text-[13px] text-muted">Margin</p>
      <div className="mt-1 flex items-center gap-2">
        <div className="relative w-28">
          <Input
            type="text"
            inputMode="decimal"
            aria-label="Margin"
            value={shown}
            onChange={(event) => onDraftChange(event.target.value)}
            className="pr-7 text-right tabular-nums"
          />
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-foreground">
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
      {error ? <p className="mt-1 text-xs text-negative">{error}</p> : null}
      {!error && notice ? (
        <div className="mt-1 text-xs text-positive">
          <p>Margin updated successfully.</p>
          {differs ? (
            <p>
              Achieved margin: {achievedText}. The {notice.target}% target differs
              because the calculated amount is rounded to cents.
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
  result: quote,
  error,
  loading,
  marginDraft,
  onMarginDraftChange,
  canApply,
  applying,
  onApply,
  marginNotice,
  calculationMode,
  payType,
  visaRates,
  readForm,
  readPayroll,
  onApplyCostRates,
}: ResultsPanelProps) {
  const [rateEditor, setRateEditor] = useState<{
    initial: CostRateDraft;
    defaults: CostRateDraft | null;
  } | null>(null);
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

  if (!quote) {
    return (
      <Card className={error ? "border-negative" : undefined}>
        <CardHeader>
          <CardTitle>Results</CardTitle>
          <CardDescription className={error ? "text-negative" : undefined}>
            {error ?? "Calculate to see profit, margin, cost, and break-even."}
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const employeePay = calculationMode === "employee_pay";
  const result = employeePay ? quote.budget_offer ?? quote : quote;
  const currency = result.currency || "USD";
  const money = (value: number | null | undefined) => formatCurrency(value, currency);
  const statusLabel =
    result.status === "break_even"
      ? "Break-Even"
      : result.status === "profitable"
        ? "Profitable"
        : "Loss";
  const supplemental = result.monthly.supplemental_expense_breakdown;
  const hasSupplemental = PAYER_ROWS.some((row) =>
    payerHasAmount(supplemental[row.key]),
  );

  function openRateEditor() {
    const values = readForm();
    const table = values ? visaRates?.[values.visa_type] : undefined;
    if (!values || !table) {
      setRateEditor({
        initial: defaultCostDraft({
          fica_rate: Number.NaN,
          futa_per_hour: Number.NaN,
          suta_per_hour: Number.NaN,
        }),
        defaults: null,
      });
      return;
    }
    setRateEditor({
      initial: currentCostDraft(values, readPayroll() ?? table),
      defaults: defaultCostDraft(table),
    });
  }

  return (
    <div className="space-y-4">
      {employeePay ? (
        <>
          <BudgetOfferCard
            quote={quote}
            payType={payType}
            money={money}
            result={result}
            marginDraft={marginDraft}
            error={error}
            onMarginDraftChange={onMarginDraftChange}
            canApply={canApply}
            applying={applying}
            onApply={onApply}
            marginNotice={marginNotice}
          />
          <h2 className="text-base font-semibold">
            {quote.budget_offer ? "Offer breakdown" : "Full request breakdown"}
          </h2>
        </>
      ) : (
        <OfferCard
          result={result}
          mode={calculationMode}
          payType={payType}
          money={money}
          statusLabel={statusLabel}
          marginDraft={marginDraft}
          error={error}
          onMarginDraftChange={onMarginDraftChange}
          canApply={canApply}
          applying={applying}
          onApply={onApply}
          marginNotice={marginNotice}
        />
      )}

      <Card>
        <CardContent className="p-4">
          <MoneyLedger
            result={result}
            payType={payType}
            currency={currency}
            configureButton={(
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0"
                onClick={openRateEditor}
              >
                <SettingsIcon />
                Configure
              </Button>
            )}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Who pays</CardTitle>
          <CardDescription>
            Monthly costs by payer. Employee 401(k) contributions come from gross pay.
            Only employer amounts increase total cost.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {hasSupplemental ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[22rem] text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-[12px] font-semibold text-muted">
                    <th className="pb-2 pr-3 font-semibold">Category</th>
                    <th className="pb-2 text-right font-semibold text-foreground">Employer</th>
                    <th className="pb-2 pl-3 text-right font-semibold">Employee</th>
                    <th className="pb-2 pl-3 text-right font-semibold">Client</th>
                  </tr>
                </thead>
                <tbody>
                  {PAYER_ROWS.map((row) => {
                    const costs = supplemental[row.key];
                    return (
                      <tr key={row.key} className="border-b border-line">
                        <td className="py-2.5 pr-3 text-foreground">{row.label}</td>
                        <td className="py-2.5 text-right font-semibold tabular-nums text-foreground">
                          {money(costs.employer)}
                        </td>
                        <td className="py-2.5 pl-3 text-right tabular-nums text-muted">
                          {money(costs.employee)}
                        </td>
                        <td className="py-2.5 pl-3 text-right tabular-nums text-muted">
                          {money(costs.client)}
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="bg-selected">
                    <td className="px-2 py-2.5 font-semibold text-foreground">
                      Employer Total
                    </td>
                    <td className="py-2.5 pr-0 text-right text-base font-semibold tabular-nums text-foreground">
                      {money(supplemental.employer_monthly_total)}
                    </td>
                    <td />
                    <td />
                  </tr>
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-muted">
              No health, immigration, 401(k), or other expenses in this calculation.
            </p>
          )}
        </CardContent>
      </Card>
      {rateEditor ? (
        <CostRatesDialog
          initial={rateEditor.initial}
          defaults={rateEditor.defaults}
          applying={applying}
          onApply={onApplyCostRates}
          onClose={() => setRateEditor(null)}
        />
      ) : null}
    </div>
  );
}

function SettingsIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="h-3.5 w-3.5" fill="none">
      <circle cx="8" cy="8" r="2.2" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M8 1.6v1.5M8 12.9v1.5M1.6 8h1.5M12.9 8h1.5M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}
