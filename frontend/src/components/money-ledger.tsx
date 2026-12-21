"use client";

import type { ReactNode } from "react";

import { FormulaLabel } from "@/components/formula-hint";
import { COST_GROUPS, ledgerLines } from "@/lib/ledger";
import {
  billingLineFormula,
  breakEvenFormula,
  costLineFormula,
  employerCostsFormula,
  grossPayFormula,
  groupTotalFormula,
  hourlyEquivalentFormula,
  marginFormula,
  profitFormula,
  totalCostFormula,
  type FormulaContext,
  type FormulaDetail,
} from "@/lib/formulas";
import type { CostLine, MarginCalculateResponse, PayType } from "@/lib/types";
import { cn, formatCurrency, formatPercent } from "@/lib/utils";

interface MoneyLedgerProps {
  result: MarginCalculateResponse;
  payType: PayType;
  currency: string;
  formulas: FormulaContext;
  actions?: ReactNode;
}

function perHour(monthly: number, hours: number): number | null {
  if (hours <= 0) return null;
  return monthly / hours;
}

function LedgerRow({
  label,
  hourly,
  monthly,
  annual,
  currency,
  emphasis,
  muted,
  tone,
  formula,
}: {
  label: string;
  hourly: number | null;
  monthly: number | null;
  annual: number | null;
  currency: string;
  emphasis?: boolean;
  muted?: boolean;
  tone?: "positive" | "negative";
  formula?: FormulaDetail;
}) {
  const valueClass = cn(
    "py-2 text-right tabular-nums",
    emphasis ? "font-semibold" : "font-medium",
    tone === "positive" && "text-positive",
    tone === "negative" && "text-negative",
    muted && !tone && "text-muted",
  );
  return (
    <tr className="border-b border-line last:border-b-0">
      <td className={cn("py-2 pr-2 sm:pr-3", emphasis ? "font-semibold" : muted ? "text-muted" : "text-foreground")}>
        <FormulaLabel label={label} formula={formula} />
      </td>
      <td className={valueClass}>{formatCurrency(hourly, currency)}</td>
      <td className={cn(valueClass, "pl-2 sm:pl-3")}>{formatCurrency(monthly, currency)}</td>
      <td className={cn(valueClass, "pl-2 sm:pl-3")}>{formatCurrency(annual, currency)}</td>
    </tr>
  );
}

function SectionHeader({ label }: { label: string }) {
  return (
    <tr className="bg-selected">
      <td colSpan={4} className="px-2 py-1.5 text-[12px] font-semibold uppercase tracking-[0.04em] text-foreground">
        {label}
      </td>
    </tr>
  );
}

export function MoneyLedger({
  result,
  payType,
  currency,
  formulas,
  actions,
}: MoneyLedgerProps) {
  const hours = result.monthly_billable_hours || (
    result.bill_rate > 0 ? result.monthly.revenue / result.bill_rate : 0
  );
  const lines = ledgerLines(result);
  const employerLines = lines.filter((line) => line.payer === "employer");
  const outsideLines = lines.filter((line) => line.payer !== "employer");
  const employerMonthly = employerLines.reduce((sum, line) => sum + line.monthly, 0);
  const payLabel = payType === "hourly" ? "Hourly pay" : "Annual salary";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-[12rem] flex-1">
          <h3 className="text-[1.125rem] font-semibold uppercase leading-6 text-foreground">
            Money ledger
          </h3>
          <p className="text-[13px] leading-5 text-muted">
            Every billed, paid, and withheld amount for this placement
          </p>
        </div>
        {actions}
      </div>

      <div className="grid grid-cols-3 gap-3 rounded-md border border-line bg-background px-3 py-3">
        <div>
          <p className="text-[12px] text-muted">
            <FormulaLabel label="Client billing" formula={billingLineFormula(formulas)} />
          </p>
          <p className="mt-0.5 text-sm font-semibold tabular-nums">
            {formatCurrency(result.bill_rate, currency)}/hr
          </p>
        </div>
        <div>
          <p className="text-[12px] text-muted">
            <FormulaLabel label="Company cost" formula={totalCostFormula(formulas)} />
          </p>
          <p className="mt-0.5 text-sm font-semibold tabular-nums">
            {formatCurrency(result.monthly.total_cost, currency)}/mo
          </p>
        </div>
        <div>
          <p className="text-[12px] text-muted">
            <FormulaLabel label="Break-even rate" formula={breakEvenFormula(formulas)} />
          </p>
          <p className="mt-0.5 text-sm font-semibold tabular-nums">
            {formatCurrency(result.break_even.hourly_billing_rate, currency)}/hr
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-[12px] sm:text-sm">
          <thead>
            <tr className="border-b border-line text-left text-[11px] font-semibold text-muted sm:text-[12px]">
              <th className="pb-2 pr-2 font-semibold sm:pr-3">Item</th>
              <th className="pb-2 text-right font-semibold">Hourly</th>
              <th className="pb-2 pl-2 text-right font-semibold sm:pl-3">Monthly</th>
              <th className="pb-2 pl-2 text-right font-semibold sm:pl-3">Annual</th>
            </tr>
          </thead>
          <tbody>
            <SectionHeader label="Income" />
            <LedgerRow
              label="Client billing"
              hourly={result.bill_rate}
              monthly={result.monthly.revenue}
              annual={result.annual.revenue}
              currency={currency}
              emphasis
              formula={billingLineFormula(formulas)}
            />

            {COST_GROUPS.map((group) => {
              const groupLines = employerLines.filter((line) => line.group === group.key);
              if (groupLines.length === 0) return null;
              const monthly = groupLines.reduce((sum, line) => sum + line.monthly, 0);
              return (
                <GroupBlock
                  key={group.key}
                  label={group.label}
                  lines={groupLines}
                  monthly={monthly}
                  hours={hours}
                  currency={currency}
                  formulas={formulas}
                />
              );
            })}

            <LedgerRow
              label="Employer costs"
              hourly={perHour(employerMonthly, hours)}
              monthly={employerMonthly}
              annual={employerMonthly * 12}
              currency={currency}
              emphasis
              formula={employerCostsFormula(formulas, employerMonthly)}
            />

            <SectionHeader label="Pay" />
            <LedgerRow
              label="Gross pay"
              hourly={result.hourly.effective_pay_cost}
              monthly={result.monthly.gross_pay}
              annual={result.annual.gross_pay}
              currency={currency}
              formula={grossPayFormula(formulas)}
            />
            {payType === "hourly" ? (
              <LedgerRow
                label={payLabel}
                hourly={result.hourly.standard_pay_cost}
                monthly={result.monthly.gross_pay}
                annual={result.annual.gross_pay}
                currency={currency}
                muted
                formula={grossPayFormula(formulas)}
              />
            ) : (
              <LedgerRow
                label="Standard hourly equivalent"
                hourly={result.hourly.standard_pay_cost}
                monthly={result.monthly.gross_pay}
                annual={result.annual.gross_pay}
                currency={currency}
                muted
                formula={hourlyEquivalentFormula(formulas)}
              />
            )}

            <SectionHeader label="Result" />
            <LedgerRow
              label="Total company cost"
              hourly={result.hourly.total_cost}
              monthly={result.monthly.total_cost}
              annual={result.annual.total_cost}
              currency={currency}
              emphasis
              formula={totalCostFormula(formulas)}
            />
            <LedgerRow
              label={result.monthly.profit < 0 ? "Loss" : "Profit"}
              hourly={result.hourly.profit}
              monthly={result.monthly.profit}
              annual={result.annual.profit}
              currency={currency}
              emphasis
              tone={
                result.monthly.profit > 0
                  ? "positive"
                  : result.monthly.profit < 0
                    ? "negative"
                    : undefined
              }
              formula={profitFormula(formulas)}
            />
            <tr>
              <td className="py-2 pr-3 font-semibold">
                <FormulaLabel label="Margin" formula={marginFormula(formulas)} />
              </td>
              <td className="py-2 text-right font-semibold tabular-nums" colSpan={3}>
                {formatPercent(result.monthly.margin_percentage)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {outsideLines.length > 0 ? (
        <div className="overflow-x-auto border-t border-line pt-3">
          <p className="mb-2 text-[13px] font-semibold text-foreground">
            Paid by the employee or client
          </p>
          <p className="mb-2 text-[12px] leading-5 text-muted">
            These amounts are part of the placement, and they do not increase company cost.
          </p>
          <table className="w-full text-[12px] sm:text-sm">
            <thead>
              <tr className="border-b border-line text-left text-[11px] font-semibold text-muted sm:text-[12px]">
                <th className="pb-2 pr-2 font-semibold sm:pr-3">Item</th>
                <th className="pb-2 text-right font-semibold">Hourly</th>
                <th className="pb-2 pl-2 text-right font-semibold sm:pl-3">Monthly</th>
                <th className="pb-2 pl-2 text-right font-semibold sm:pl-3">Annual</th>
              </tr>
            </thead>
            <tbody>
              {outsideLines.map((line) => (
                <LedgerRow
                  key={`${line.key}-${line.payer}`}
                  label={`${line.label} · ${line.payer === "employee" ? "Employee" : "Client"}`}
                  hourly={line.hourly}
                  monthly={line.monthly}
                  annual={line.annual}
                  currency={currency}
                  muted
                  formula={costLineFormula(formulas, line)}
                />
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}

function GroupBlock({
  label,
  lines,
  monthly,
  hours,
  currency,
  formulas,
}: {
  label: string;
  lines: CostLine[];
  monthly: number;
  hours: number;
  currency: string;
  formulas: FormulaContext;
}) {
  return (
    <>
      <SectionHeader label={label} />
      {lines.map((line) => (
        <LedgerRow
          key={line.key}
          label={line.label}
          hourly={line.hourly}
          monthly={line.monthly}
          annual={line.annual}
          currency={currency}
          formula={costLineFormula(formulas, line)}
        />
      ))}
      {lines.length > 1 ? (
        <LedgerRow
          label={`${label} total`}
          hourly={perHour(monthly, hours)}
          monthly={monthly}
          annual={monthly * 12}
          currency={currency}
          emphasis
          formula={groupTotalFormula(formulas, label, monthly)}
        />
      ) : null}
    </>
  );
}
