"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  createDefaultFormValues,
  type CalculatorFormValues,
  type CostRateDraft,
  type PayrollRateOverride,
} from "@/lib/types";

export function rateToPercent(rate: number) {
  return Math.round(rate * 1_000_000) / 10_000;
}

export function percentToRate(percent: number) {
  return Math.round(percent * 1_000_000) / 100_000_000;
}

export function currentCostDraft(
  values: CalculatorFormValues,
  rates: PayrollRateOverride,
): CostRateDraft {
  return {
    ficaPercent: rateToPercent(rates.fica_rate),
    futaPerHour: rates.futa_per_hour,
    sutaPerHour: rates.suta_per_hour,
    monthlyInsurance: values.monthly_insurance,
    workersCompPerHour: values.workers_comp_per_hour,
    ptoPerHour: values.pto_per_hour,
    retirementPerHour: values.retirement_per_hour,
    adminPerHour: values.admin_per_hour,
    visaExpensePerHour: values.visa_expense_per_hour,
    recruiterPercent: values.recruiter_percentage,
    salesPercent: values.sales_percentage,
    vmsPercent: values.vms_percentage,
  };
}

export function defaultCostDraft(rates: PayrollRateOverride): CostRateDraft {
  return currentCostDraft(createDefaultFormValues(), rates);
}

export function payrollOverrideFor(
  draft: CostRateDraft,
  table: PayrollRateOverride,
): PayrollRateOverride | null {
  const next = {
    fica_rate: percentToRate(draft.ficaPercent),
    futa_per_hour: draft.futaPerHour,
    suta_per_hour: draft.sutaPerHour,
  };
  const unchanged =
    Math.abs(next.fica_rate - table.fica_rate) < 1e-9 &&
    Math.abs(next.futa_per_hour - table.futa_per_hour) < 1e-9 &&
    Math.abs(next.suta_per_hour - table.suta_per_hour) < 1e-9;
  return unchanged ? null : next;
}

const FIELDS: {
  key: keyof CostRateDraft;
  label: string;
  step: string;
  max?: number;
}[] = [
  { key: "ficaPercent", label: "FICA (%)", step: "0.01", max: 100 },
  { key: "futaPerHour", label: "FUTA ($/hr)", step: "0.001" },
  { key: "sutaPerHour", label: "SUTA ($/hr)", step: "0.001" },
  { key: "monthlyInsurance", label: "Other Insurance ($/mo)", step: "0.01" },
  { key: "workersCompPerHour", label: "Workers Comp ($/hr)", step: "0.01" },
  { key: "ptoPerHour", label: "PTO ($/hr)", step: "0.01" },
  { key: "retirementPerHour", label: "Fixed retirement cost ($/hr)", step: "0.01" },
  { key: "adminPerHour", label: "Administration ($/hr)", step: "0.01" },
  { key: "visaExpensePerHour", label: "Visa Expense ($/hr)", step: "0.01" },
  { key: "recruiterPercent", label: "Recruiter (%)", step: "0.01", max: 100 },
  { key: "salesPercent", label: "Sales (%)", step: "0.01", max: 100 },
  { key: "vmsPercent", label: "VMS (%)", step: "0.01", max: 100 },
];

function draftError(draft: CostRateDraft): string | null {
  for (const field of FIELDS) {
    const value = draft[field.key];
    if (!Number.isFinite(value)) return `Enter a valid ${field.label}.`;
    if (value < 0) return `${field.label} cannot be negative.`;
    if (field.max != null && value > field.max) {
      return `${field.label} cannot be greater than ${field.max}.`;
    }
  }
  return null;
}

export function CostRatesDialog({
  initial,
  defaults,
  applying,
  onApply,
  onClose,
}: {
  initial: CostRateDraft;
  defaults: CostRateDraft | null;
  applying: boolean;
  onApply: (draft: CostRateDraft) => Promise<string | null>;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState<string | null>(
    defaults ? null : "Payroll rates could not be loaded.",
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !applying) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [applying, onClose]);

  const commit = async (next: CostRateDraft) => {
    const invalid = draftError(next);
    if (invalid) {
      setError(invalid);
      return;
    }
    setError(null);
    const message = await onApply(next);
    if (message) setError(message);
    else onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#172B4D]/55 p-4 backdrop-blur-sm dark:bg-black/65"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !applying) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cost-rates-title"
        className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-lg border border-line bg-background shadow-[0_18px_50px_-12px_rgba(23,43,77,0.45)] dark:border-white/10 dark:bg-[#121a2b] dark:shadow-[0_18px_50px_-12px_rgba(0,0,0,0.65)]"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 bg-primary px-4 py-3">
          <h2
            id="cost-rates-title"
            className="text-[1.125rem] font-semibold uppercase leading-6 text-white"
          >
            Configure Cost Rates
          </h2>
          <button
            type="button"
            aria-label="Close"
            disabled={applying}
            onClick={onClose}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-white hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-50"
          >
            <svg viewBox="0 0 16 16" aria-hidden="true" className="h-4 w-4" fill="none">
              <path
                d="M4 4l8 8M12 4l-8 8"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>
        <div className="overflow-y-auto px-4 py-4">
        <p className="text-[13px] leading-5 text-muted dark:text-white/70">
          Payroll rates start from the selected visa. Expense and commission
          fields match the inputs on the form.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {FIELDS.map((field) => (
            <div key={field.key} className="space-y-1.5">
              <Label htmlFor={`cost-rate-${field.key}`} className="dark:text-white">
                {field.label}
              </Label>
              <Input
                id={`cost-rate-${field.key}`}
                type="number"
                inputMode="decimal"
                min={0}
                max={field.max}
                step={field.step}
                className="dark:border-white/15 dark:bg-[#1c2740] dark:text-white"
                value={Number.isFinite(draft[field.key]) ? draft[field.key] : ""}
                onChange={(event) => {
                  const raw = event.target.value;
                  setDraft((current) => ({
                    ...current,
                    [field.key]: raw === "" ? Number.NaN : Number(raw),
                  }));
                }}
              />
            </div>
          ))}
        </div>
        {error ? <p className="mt-3 text-xs text-negative">{error}</p> : null}
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 dark:border-white/10">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={applying || defaults == null}
            onClick={() => {
              if (!defaults) return;
              setDraft(defaults);
              void commit(defaults);
            }}
          >
            Reset to Defaults
          </Button>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={applying}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={applying || defaults == null}
              onClick={() => void commit(draft)}
            >
              {applying ? "Applying…" : "Apply"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
