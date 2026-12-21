"use client";

import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  companyRates, loadRates, profileRates, saveRates, sizes, type Profiles,
} from "@/lib/company-profiles";
import { cn } from "@/lib/utils";
import {
  createDefaultFormValues,
  type CalculatorFormValues,
  type CompanyRates,
  type CompanyTab,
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
    medicalMonthly: values.health.general.monthly_amount,
    matchLimitPercent: values.retirement.match_limit_percentage,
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

type RateField = {
  key: keyof CostRateDraft;
  label: string;
  step: string;
  max?: number;
};

const PROFILE_FIELDS: RateField[] = [
  { key: "adminPerHour", label: "Administration ($/hr)", step: "0.001" },
  { key: "workersCompPerHour", label: "Workers Comp ($/hr)", step: "0.01" },
  { key: "medicalMonthly", label: "Medical base premium ($/mo)", step: "0.01" },
  { key: "matchLimitPercent", label: "401(k) match limit (% of pay)", step: "0.01", max: 100 },
];

const SHARED_FIELDS: RateField[] = [
  { key: "ficaPercent", label: "FICA (%)", step: "0.01", max: 100 },
  { key: "futaPerHour", label: "FUTA ($/hr)", step: "0.001" },
  { key: "sutaPerHour", label: "SUTA ($/hr)", step: "0.001" },
  { key: "monthlyInsurance", label: "Other Insurance ($/mo)", step: "0.01" },
  { key: "ptoPerHour", label: "PTO ($/hr)", step: "0.01" },
  { key: "retirementPerHour", label: "Fixed retirement cost ($/hr)", step: "0.01" },
  { key: "visaExpensePerHour", label: "Visa Expense ($/hr)", step: "0.01" },
  { key: "recruiterPercent", label: "Recruiter (%)", step: "0.01", max: 100 },
  { key: "salesPercent", label: "Sales (%)", step: "0.01", max: 100 },
  { key: "vmsPercent", label: "VMS (%)", step: "0.01", max: 100 },
];

function draftError(draft: CostRateDraft): string | null {
  for (const field of [...PROFILE_FIELDS, ...SHARED_FIELDS]) {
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
  initialTab,
  custom,
  profiles,
  applying,
  onApply,
  onApplied,
  onClose,
}: {
  initial: CostRateDraft;
  defaults: CostRateDraft | null;
  initialTab: CompanyTab;
  custom: CompanyRates;
  profiles?: Profiles;
  applying: boolean;
  onApply: (draft: CostRateDraft) => Promise<string | null>;
  onApplied: (tab: CompanyTab, rates: CompanyRates, stored: boolean) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [tab, setTab] = useState(initialTab);
  const tabs: CompanyTab[] = profiles ? ["custom", ...sizes] : ["custom"];
  const drafts = useRef<Partial<Record<CompanyTab, CompanyRates>>>({ custom });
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

  function selectTab(next: CompanyTab) {
    if (tab === next || !profiles) return;
    drafts.current[tab] = companyRates(draft);
    const nextRates = drafts.current[next] ?? (
      next === "custom" ? custom : loadRates(next, profileRates(profiles[next]))
    );
    setDraft({ ...draft, ...nextRates });
    setTab(next);
    setError(null);
  }

  function resetTab() {
    if (!defaults) return;
    setDraft(tab === "custom" || !profiles
      ? defaults
      : { ...draft, ...profileRates(profiles[tab]) });
    setError(null);
  }

  const commit = async (next: CostRateDraft) => {
    const invalid = draftError(next);
    if (invalid) {
      setError(invalid);
      return;
    }
    setError(null);
    const message = await onApply(next);
    if (message) {
      setError(message);
      return;
    }
    const stored = tab === "custom" || !profiles || saveRates(tab, next, profileRates(profiles[tab]));
    onApplied(tab, next, stored);
    onClose();
  };

  function renderField(field: RateField) {
    const id = `cost-rate-${field.key}`;
    return (
      <div key={field.key} className="space-y-1">
        <Label htmlFor={id} className="dark:text-white">{field.label}</Label>
        <Input
          id={id}
          type="number"
          inputMode="decimal"
          min={0}
          max={field.max}
          step={field.step}
          disabled={applying || !defaults}
          className="dark:border-white/15 dark:bg-[#1c2740] dark:text-white"
          value={Number.isFinite(draft[field.key]) ? draft[field.key] : ""}
          onChange={(event) => {
            const value = event.currentTarget.valueAsNumber;
            setDraft((current) => ({ ...current, [field.key]: value }));
            setError(null);
          }}
        />
      </div>
    );
  }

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
          <h3 className="text-sm font-semibold dark:text-white">Company size</h3>
          <div role="tablist" aria-label="Company size" className="mt-2 flex gap-1 rounded-lg border border-line bg-surface p-1 dark:border-white/15 dark:bg-[#1c2740]">
            {tabs.map((size, index) => (
              <button
                type="button"
                key={size}
                id={`company-tab-${size}`}
                role="tab"
                aria-controls="company-rates"
                aria-selected={tab === size}
                tabIndex={tab === size ? 0 : -1}
                autoFocus={initialTab === size}
                disabled={applying || !defaults}
                onClick={() => selectTab(size)}
                onKeyDown={(event) => {
                  const next = {
                    ArrowLeft: (index + tabs.length - 1) % tabs.length,
                    ArrowRight: (index + 1) % tabs.length,
                    Home: 0,
                    End: tabs.length - 1,
                  }[event.key];
                  if (next == null) return;
                  event.preventDefault();
                  selectTab(tabs[next]);
                  document.getElementById(`company-tab-${tabs[next]}`)?.focus();
                }}
                className={cn(
                  "min-w-0 flex-1 rounded-md py-2 text-xs font-semibold capitalize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:text-sm",
                  tab === size ? "bg-primary text-white" : "hover:bg-selected dark:text-white dark:hover:bg-white/10",
                )}
              >
                {size}
                <span className="block text-[11px] font-normal normal-case opacity-85 sm:text-xs">
                  {size === "custom" ? "Manual" : profiles?.[size].employee_range}
                </span>
              </button>
            ))}
          </div>
          <div role="tabpanel" id="company-rates" aria-labelledby={`company-tab-${tab}`}>
            <p className="mt-3 text-[13px] leading-5 text-muted dark:text-white/70">
              {tab === "custom"
                ? "Use your own rates for this estimate."
                : "Employee ranges use example rates. Apply saves edits for this size in this browser."}
            </p>
            <div className="mt-2 grid gap-x-3 gap-y-2 sm:grid-cols-2">
              {PROFILE_FIELDS.map(renderField)}
            </div>
            <p className="mt-2 text-xs text-muted dark:text-white/70">
              The limit only applies when 401(k) matching is enabled.
            </p>
          </div>
          <h3 className="mt-4 border-t border-line pt-4 text-sm font-semibold dark:border-white/15 dark:text-white">
            Shared across sizes
          </h3>
          <p className="mt-1 text-[13px] text-muted dark:text-white/70">
            Payroll rates start from the selected visa.
          </p>
          <div className="mt-2 grid gap-x-3 gap-y-2 sm:grid-cols-2">
            {SHARED_FIELDS.map(renderField)}
          </div>
        </div>
        {error && <p role="alert" className="px-4 py-2 text-xs text-negative">{error}</p>}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 dark:border-white/10">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={applying || defaults == null}
            onClick={resetTab}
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
