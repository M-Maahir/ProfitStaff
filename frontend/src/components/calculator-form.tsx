"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useFieldArray, useForm, type UseFormRegister } from "react-hook-form";

import { FormulaHint } from "@/components/formula-hint";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  FREQUENCY_OPTIONS,
  IMMIGRATION_FIELD_LABELS,
  IMMIGRATION_FIELDS_BY_VISA,
  feeFormKey,
  IMMIGRATION_PAYER_OPTIONS,
  SUPPORTED_CURRENCIES,
  VISA_OPTIONS,
  SPONSORSHIP_STATUSES,
  US_STATES,
  type ImmigrationFieldKey,
  createDefaultFormValues,
  payerAllocationMessage,
  randomFormValues,
  type CalculatorFormValues,
  type Frequency,
  type PaidBy,
  type PayerSplitForm,
  type RateEditor,
  type TimedExpenseForm,
} from "@/lib/types";
import { targetMarginFormula, type FormulaDetail } from "@/lib/formulas";
import { cn } from "@/lib/utils";

interface CalculatorFormProps {
  onSubmit: (
    values: CalculatorFormValues,
    options?: { ignoreTargetMargin?: boolean; live?: boolean },
  ) => void;
  loading: boolean;
  solvedValues: {
    rate?: number;
    salary?: number;
    hourly?: number;
    target?: number;
    margin?: number;
    nonce: number;
  } | null;
  onRegisterRates?: (editor: RateEditor) => void;
  onVisaType?: (visaType: CalculatorFormValues["visa_type"]) => void;
  actionsContainer?: HTMLElement | null;
  copyLedgerAction: React.ReactNode;
}

const selectClass =
  "select-chevron flex h-10 w-full appearance-none items-center rounded-md border border-line bg-surface pl-3 pr-10 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

function Field({
  label,
  children,
  hint,
  className,
  formula,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
  className?: string;
  formula?: FormulaDetail;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-center gap-1">
        <Label>{label}</Label>
        <FormulaHint label={label} formula={formula} />
      </div>
      {children}
      {hint ? <p className="text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

function YesNo({ label, value, onChange }: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <Field label={label}>
      <select className={selectClass} aria-label={label} value={value ? "yes" : "no"}
        onChange={(event) => onChange(event.target.value === "yes")}>
        <option value="no">No</option>
        <option value="yes">Yes</option>
      </select>
    </Field>
  );
}

function payerLabel(payer: PaidBy): string {
  return IMMIGRATION_PAYER_OPTIONS.find((option) => option.value === payer)?.label ?? payer;
}

function formatMoney(value: number): string {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

function formatPercent(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

function percentCents(value: number): number {
  return Math.round(value * 100);
}

/** Accept an in-progress percentage. Empty and a trailing dot are allowed. */
function allocationTextAllowed(next: string, maxPercent: number): boolean {
  if (next === "" || next === ".") return true;
  if (!/^\d*\.?\d{0,2}$/.test(next)) return false;
  if (/^0\d/.test(next)) return false;
  const parsed = Number(next);
  if (!Number.isFinite(parsed) || parsed < 0) return false;
  const cents = percentCents(parsed);
  return cents <= 10000 && cents <= percentCents(maxPercent);
}

function canonicalPercent(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  if (!Number.isFinite(rounded) || rounded <= 0) return "";
  return String(rounded);
}

function AllocationPercentInput({
  label,
  value,
  maxPercent,
  onChange,
}: {
  label: string;
  value: number;
  maxPercent: number;
  onChange: (value: number) => void;
}) {
  const [text, setText] = useState(() => canonicalPercent(value));
  const focused = useRef(false);
  const maxRef = useRef(maxPercent);
  maxRef.current = maxPercent;

  useEffect(() => {
    if (focused.current) return;
    setText(canonicalPercent(value));
  }, [value]);

  function commit(next: string) {
    setText(next);
    if (next === "" || next === ".") {
      onChange(0);
      return;
    }
    onChange(Number(next));
  }

  function editedText(
    input: HTMLInputElement,
    insert: string,
    inputType: string,
  ): string {
    const start = input.selectionStart ?? text.length;
    const end = input.selectionEnd ?? text.length;
    if (inputType.startsWith("delete")) {
      if (start !== end) return text.slice(0, start) + text.slice(end);
      if (inputType === "deleteContentForward") {
        return text.slice(0, start) + text.slice(Math.min(text.length, end + 1));
      }
      return text.slice(0, Math.max(0, start - 1)) + text.slice(end);
    }
    return text.slice(0, start) + insert + text.slice(end);
  }

  return (
    <div className="relative">
      <Input
        type="text"
        inputMode="decimal"
        aria-label={`${label} percentage`}
              className="h-10 pr-6 text-right tabular-nums"
        value={text}
        onFocus={() => {
          focused.current = true;
        }}
        onBlur={() => {
          focused.current = false;
          if (!allocationTextAllowed(text, maxRef.current) || text === "" || text === ".") {
            onChange(0);
            setText("");
            return;
          }
          const parsed = Number(text);
          onChange(parsed);
          setText(canonicalPercent(parsed));
        }}
        onBeforeInput={(event) => {
          const inputType = event.nativeEvent.inputType ?? "";
          if (inputType === "historyUndo" || inputType === "historyRedo") return;
          const data = event.data ?? event.nativeEvent.data;
          if (!inputType.startsWith("delete") && data == null) return;
          const insert = inputType.startsWith("delete") ? "" : (data ?? "");
          const next = editedText(event.currentTarget, insert, inputType);
          if (!allocationTextAllowed(next, maxRef.current)) event.preventDefault();
        }}
        onPaste={(event) => {
          const input = event.currentTarget;
          const start = input.selectionStart ?? text.length;
          const end = input.selectionEnd ?? text.length;
          const next =
            text.slice(0, start) +
            event.clipboardData.getData("text") +
            text.slice(end);
          if (!allocationTextAllowed(next, maxRef.current)) event.preventDefault();
        }}
        onChange={(event) => {
          const next = event.target.value;
          if (!allocationTextAllowed(next, maxRef.current)) {
            const input = event.currentTarget;
            const end = input.selectionEnd ?? text.length;
            const added = next.length - text.length;
            const pos = Math.max(0, Math.min(text.length, end - Math.max(added, 0)));
            input.value = text;
            input.setSelectionRange(pos, pos);
            return;
          }
          commit(next);
        }}
      />
      <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-xs text-muted">
        %
      </span>
    </div>
  );
}

function ImmigrationPayerField({
  expense,
  onPayersChange,
}: {
  expense: PayerSplitForm | undefined;
  onPayersChange: (payers: PaidBy[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const payers = expense?.payers?.length
    ? IMMIGRATION_PAYER_OPTIONS.map((option) => option.value).filter((payer) =>
        expense.payers.includes(payer),
      )
    : expense?.paid_by
      ? [expense.paid_by]
      : [];
  useEffect(() => {
    if (!open) return;
    function closeOnOutside(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", closeOnOutside);
    return () => document.removeEventListener("mousedown", closeOnOutside);
  }, [open]);

  function toggle(payer: PaidBy) {
    const next = IMMIGRATION_PAYER_OPTIONS.map((option) => option.value).filter(
      (option) =>
        option === payer ? !payers.includes(option) : payers.includes(option),
    );
    onPayersChange(next);
  }

  return (
    <div className="space-y-2">
      <div ref={rootRef} className="relative">
        <button
          type="button"
          className={cn(selectClass, "text-left")}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpen((current) => !current)}
        >
          <span className="truncate">
            {payers.length > 0 ? payers.map(payerLabel).join(", ") : "Select Payers"}
          </span>
        </button>
        {open ? (
          <div
            id={listId}
            role="listbox"
            aria-multiselectable="true"
            className="absolute z-20 mt-1 w-full rounded-md border border-line bg-surface p-1 shadow-sm"
          >
            {IMMIGRATION_PAYER_OPTIONS.map((option) => {
              const checked = payers.includes(option.value);
              return (
                <label
                  key={option.value}
                  className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm text-foreground hover:bg-selected"
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-primary"
                    checked={checked}
                    onChange={() => toggle(option.value)}
                  />
                  {option.label}
                </label>
              );
            })}
          </div>
        ) : null}
      </div>
      {payers.length === 0 ? (
        <p className="text-xs text-negative">Select at least one payer.</p>
      ) : null}
    </div>
  );
}

function PaymentDistribution({
  expense,
  amount,
  onPercentageChange,
}: {
  expense: (PayerSplitForm & { amount?: number }) | undefined;
  amount?: number;
  onPercentageChange: (payer: PaidBy, percentage: number) => void;
}) {
  const payers = expense?.payers?.length
    ? IMMIGRATION_PAYER_OPTIONS.map((option) => option.value).filter((payer) =>
        expense.payers.includes(payer),
      )
    : [];
  if (payers.length < 2) return null;
  const percentages = expense?.payer_percentages ?? {
    employer: 0,
    employee: 0,
    client: 0,
  };
  const splitAmount = Number.isFinite(amount)
    ? amount!
    : Number.isFinite(expense?.amount)
      ? expense!.amount!
      : 0;
  const message = payerAllocationMessage({ payers, payer_percentages: percentages });
  const total = payers.reduce(
    (sum, payer) => sum + (Number.isFinite(percentages[payer]) ? percentages[payer] : 0),
    0,
  );

  return (
    <div className="space-y-2 rounded-md border border-line px-3 py-2 sm:col-span-2">
      <p className="text-xs font-medium text-muted">Payment Distribution</p>
      {payers.map((payer) => {
        const percentage = percentages[payer] ?? 0;
        const dollars = splitAmount > 0 && percentage > 0 ? (splitAmount * percentage) / 100 : 0;
        return (
          <div
            key={payer}
            className="grid grid-cols-[minmax(0,1fr)_5.5rem_5.75rem] items-center gap-2"
          >
            <span className="truncate text-sm text-foreground">{payerLabel(payer)}</span>
            <AllocationPercentInput
              label={payerLabel(payer)}
              value={percentage}
              maxPercent={Math.max(0, 100 - (total - percentage))}
              onChange={(value) => onPercentageChange(payer, value)}
            />
            <span className="text-right text-sm tabular-nums text-foreground">
              {formatMoney(dollars)}
            </span>
          </div>
        );
      })}
      <p className={cn("text-xs", message ? "text-negative" : "text-muted")}>
        Total Allocation: {formatPercent(total)}%
      </p>
      {message ? <p className="text-xs text-negative">{message}</p> : null}
    </div>
  );
}

function FrequencyField({
  registration,
}: {
  registration: ReturnType<UseFormRegister<CalculatorFormValues>>;
}) {
  return (
    <select className={selectClass} {...registration}>
      {FREQUENCY_OPTIONS.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

export function CalculatorForm({
  onSubmit,
  loading,
  solvedValues,
  onRegisterRates,
  onVisaType,
  actionsContainer,
  copyLedgerAction,
}: CalculatorFormProps) {
  const { register, handleSubmit, watch, setValue, reset, control, getValues } =
    useForm<CalculatorFormValues>({
      defaultValues: createDefaultFormValues(),
    });

  const additionalH4s = useFieldArray({
    control,
    name: "immigration.additional_h4s",
  });
  const transferAdditionalH4s = useFieldArray({
    control,
    name: "immigration.h1_transfer_additional_h4s",
  });
  const eadAdditionalH4s = useFieldArray({
    control,
    name: "immigration.h4_ead_additional_h4s",
  });
  const additionalExpenses = useFieldArray({
    control,
    name: "additional_expenses",
  });

  const payType = watch("pay_type");
  const calculationMode = watch("calculation_mode");
  const visaType = watch("visa_type");

  useEffect(() => {
    onRegisterRates?.({
      read: () => getValues(),
      stage: (draft) => {
        const current = getValues();
        const expenses = {
          monthly_insurance: draft.monthlyInsurance,
          workers_comp_per_hour: draft.workersCompPerHour,
          pto_per_hour: draft.ptoPerHour,
          retirement_per_hour: draft.retirementPerHour,
          admin_per_hour: draft.adminPerHour,
          visa_expense_per_hour: draft.visaExpensePerHour,
          recruiter_percentage: draft.recruiterPercent,
          sales_percentage: draft.salesPercent,
          vms_percentage: draft.vmsPercent,
        };
        const values = {
          ...current,
          ...expenses,
          health: {
            ...current.health,
            general: { ...current.health.general, monthly_amount: draft.medicalMonthly },
          },
          retirement: { ...current.retirement, match_limit_percentage: draft.matchLimitPercent },
        };
        return {
          values,
          commit: () => {
            for (const key of Object.keys(expenses) as (keyof typeof expenses)[]) {
              setValue(key, expenses[key]);
            }
            setValue("health.general.monthly_amount", draft.medicalMonthly);
            setValue("retirement.match_limit_percentage", draft.matchLimitPercent);
            // The server has already calculated these values.
            lastLiveValuesRef.current = getValues();
            lastLiveKeyRef.current = JSON.stringify(lastLiveValuesRef.current);
          },
        };
      },
    });
  }, [getValues, onRegisterRates, setValue]);

  useEffect(() => {
    onVisaType?.(visaType);
  }, [onVisaType, visaType]);
  const premiumKey = visaType === "H1B" ? "h1b_premium_enabled" : "h1_transfer_premium_enabled";
  const premiumEnabled = watch(premiumKey);
  const applicableImmigration = IMMIGRATION_FIELDS_BY_VISA[visaType];
  const h4 = applicableImmigration.h4;
  const h4Enabled = watch(h4?.enabled ?? "h1b_h4_enabled");
  const children = watch(h4?.children ?? "h4_children");
  const sponsorship = watch("green_card_enabled");
  const attorneyState = watch("attorney_state");
  const health = watch("health");
  const dependents = watch("dependent_count");
  const retirement = watch("retirement");
  const [scheduleMessage, setScheduleMessage] = useState("");

  function selectState(state: string) {
    setScheduleMessage("");
    setValue("attorney_state", state);
    if (!state || getValues("attorney_fees_by_state")[state]) return;
    const path = `attorney_fees_by_state.${state}` as const;
    setValue(path, { perm: 0, i140: 0, amortize_over_months: 36 });
    try {
      const stored = localStorage.getItem(`salaryEval.attorney.${state}`);
      if (!stored) return;
      const fees = JSON.parse(stored);
      if (![fees.perm, fees.i140].every((n) => Number.isFinite(n) && n >= 0) ||
          !Number.isInteger(fees.amortize_over_months) || fees.amortize_over_months < 1) {
        throw new Error();
      }
      setValue(path, fees);
      setScheduleMessage(`Loaded saved fees for ${state}.`);
    } catch {
      setScheduleMessage("Saved fees unavailable. Enter this state’s fees below.");
    }
  }

  function saveSchedule() {
    const fees = getValues("attorney_fees_by_state")[attorneyState];
    if (![fees.perm, fees.i140].every((n) => Number.isFinite(n) && n >= 0) ||
        !Number.isInteger(fees.amortize_over_months) || fees.amortize_over_months < 1) {
      setScheduleMessage("Enter nonnegative fees and a positive whole number of months.");
      return;
    }
    try {
      localStorage.setItem(`salaryEval.attorney.${attorneyState}`, JSON.stringify(fees));
      setScheduleMessage(`Saved fees for ${attorneyState} in this browser.`);
    } catch {
      setScheduleMessage("Browser storage unavailable. Fees still apply to this estimate.");
    }
  }
  const immigration = watch("immigration");
  const extraExpenses = watch("additional_expenses");
  const dependentH4Key = h4?.additional ?? "additional_h4s";
  const dependentH4s = {
    additional_h4s: additionalH4s,
    h1_transfer_additional_h4s: transferAdditionalH4s,
    h4_ead_additional_h4s: eadAdditionalH4s,
  }[dependentH4Key];

  const skipLiveRef = useRef(false);
  const lastLiveKeyRef = useRef<string | null>(null);
  const lastLiveValuesRef = useRef<CalculatorFormValues | null>(null);
  const onSubmitRef = useRef(onSubmit);
  onSubmitRef.current = onSubmit;
  const liveValues = watch();
  const liveKey = JSON.stringify(liveValues);

  useEffect(() => {
    if (!solvedValues) return;
    skipLiveRef.current = true;
    const { rate, salary, hourly, target, margin } = solvedValues;
    if (rate != null) setValue("bill_rate", rate);
    if (salary != null) setValue("annual_salary", salary);
    if (hourly != null) setValue("hourly_pay_rate", hourly);
    if (target != null) setValue("target_margin_percentage", target);
    if (margin != null) setValue("target_margin_percentage", margin);
    const nextValues = getValues();
    lastLiveKeyRef.current = JSON.stringify(nextValues);
    lastLiveValuesRef.current = nextValues;
    const timer = window.setTimeout(() => {
      skipLiveRef.current = false;
    }, 0);
    return () => window.clearTimeout(timer);
  }, [getValues, solvedValues, setValue]);

  useEffect(() => {
    if (skipLiveRef.current) return;
    if (liveKey === lastLiveKeyRef.current) return;
    const timer = window.setTimeout(() => {
      if (skipLiveRef.current || liveKey === lastLiveKeyRef.current) return;
      void handleSubmit((values) => {
        const previous = lastLiveValuesRef.current;
        const targetChanged =
          previous != null &&
          previous.calculation_mode === "both" &&
          values.calculation_mode === "both" &&
          previous.target_margin_percentage !== values.target_margin_percentage;
        lastLiveKeyRef.current = JSON.stringify(values);
        lastLiveValuesRef.current = values;
        onSubmitRef.current(values, {
          live: true,
          ignoreTargetMargin: values.calculation_mode === "both" && !targetChanged,
        });
      })();
    }, 300);
    return () => window.clearTimeout(timer);
  }, [handleSubmit, liveKey]);

  const fillRandomly = () => {
    const values = randomFormValues(getValues());
    reset(values);
    onSubmit(values, { ignoreTargetMargin: true });
  };

  const allocationFor = (field: ReturnType<typeof feeFormKey>): ImmigrationAllocation => ({
    expense: immigration?.[field],
    onPayersChange: (payers) => {
      setValue(`immigration.${field}.payers`, payers);
      if (payers[0]) setValue(`immigration.${field}.paid_by`, payers[0]);
    },
    onPercentageChange: (payer, percentage) => {
      setValue(`immigration.${field}.payer_percentages.${payer}`, percentage);
    },
  });

  const feeFields = (fee: ImmigrationFieldKey) => {
    const key = feeFormKey(visaType, fee);
    return {
      frequency: immigration[key].frequency,
      amountRegistration: register(`immigration.${key}.amount`, { valueAsNumber: true }),
      frequencyRegistration: register(`immigration.${key}.frequency`),
      amortizeRegistration: register(`immigration.${key}.amortize_over_months`, { valueAsNumber: true }),
      allocation: allocationFor(key),
    };
  };
  const feeBlock = (key: ImmigrationFieldKey) => (
    <ImmigrationBlock key={key} label={IMMIGRATION_FIELD_LABELS[key]} {...feeFields(key)} />
  );

  return (
    <form
      id="margin-form"
      onSubmit={handleSubmit((values) => {
        const previous = lastLiveValuesRef.current;
        const targetChanged =
          previous != null &&
          previous.calculation_mode === "both" &&
          values.calculation_mode === "both" &&
          previous.target_margin_percentage !== values.target_margin_percentage;
        onSubmit(values, {
          ignoreTargetMargin: values.calculation_mode === "both" && !targetChanged,
        });
      })}
      className="min-w-0 space-y-4"
    >
      <Card>
        <CardHeader>
          <CardTitle>Compensation & billing</CardTitle>
          <CardDescription>
            Choose the amount you know and how the employee is paid.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <div
              className="grid grid-cols-3 overflow-hidden rounded-md border border-line bg-surface"
              role="group"
              aria-label="Calculation Mode"
            >
              {(
                [
                  ["employee_pay", "Employee Pay"],
                  ["client_rate", "Client Rate"],
                  ["both", "Both Known"],
                ] as const
              ).map(([mode, label], index) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={calculationMode === mode}
                  onClick={() => setValue("calculation_mode", mode)}
                  className={cn(
                    "min-h-10 px-2 py-2 text-center text-[13px] font-medium leading-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary",
                    index > 0 && "border-l border-[#D1D5DB]",
                    calculationMode === mode
                      ? "bg-primary text-white"
                      : "bg-surface text-foreground hover:bg-background",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="text-xs leading-5 text-muted">
              {calculationMode === "employee_pay"
                ? "Use the requested pay as your total budget. See what you can offer after costs and profit, then the client rate needed to pay the full request."
                : calculationMode === "client_rate"
                  ? "Find the maximum pay that fits the client rate after expenses and target profit."
                  : "Enter employee pay and the client billing rate. Change the target margin to update the billing rate."}
            </p>
          </div>

          <div
            className="grid h-10 grid-cols-2 overflow-hidden rounded-md border border-line bg-surface"
            role="group"
            aria-label="Pay Type"
          >
            {(["hourly", "salaried"] as const).map((type) => (
              <button
                key={type}
                type="button"
                aria-pressed={payType === type}
                onClick={() => setValue("pay_type", type)}
                className={cn(
                  "h-10 px-3 text-sm font-medium capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary",
                  payType === type
                    ? "bg-primary text-white"
                    : "bg-surface text-foreground hover:bg-background",
                )}
              >
                {type === "hourly" ? "Hourly" : "Salaried"}
              </button>
            ))}
          </div>

          {calculationMode !== "client_rate" && payType === "salaried" ? (
            <Field label={calculationMode === "employee_pay" ? "Requested annual pay / total budget ($)" : "Annual Salary ($)"} hint="Enter the full amount in dollars, e.g. 120000 for $120k.">
              <Input
                type="number"
                required
                step="0.01"
                min="0.01"
                defaultValue={140000}
                {...register("annual_salary", { valueAsNumber: true })}
              />
            </Field>
          ) : null}

          {payType === "hourly" ? (
            <div
              className={
                calculationMode === "client_rate"
                  ? undefined
                  : "grid gap-3 sm:grid-cols-2"
              }
            >
              {calculationMode !== "client_rate" ? (
                <Field
                  label={calculationMode === "employee_pay" ? "Requested pay / budget per paid hour ($)" : "Hourly Pay Rate ($/hr)"}
                  hint={calculationMode === "employee_pay" ? "Monthly budget equals this amount times paid hours." : undefined}
                >
                  <Input
                    type="number"
                    required
                    step="0.01"
                    min="0.01"
                    defaultValue={65}
                    {...register("hourly_pay_rate", { valueAsNumber: true })}
                  />
                </Field>
              ) : null}
              <Field
                label="Monthly Paid Hours"
                hint={
                  calculationMode === "client_rate"
                    ? "Hourly pay is based on these paid hours."
                    : undefined
                }
              >
                <Input
                  type="number"
                  step="0.01"
                  min={calculationMode === "employee_pay" ? "0.01" : "0"}
                  required={calculationMode === "employee_pay"}
                  defaultValue={160}
                  {...register("monthly_paid_hours", { valueAsNumber: true })}
                />
              </Field>
            </div>
          ) : null}

          <div
            className={
              calculationMode === "employee_pay"
                ? undefined
                : "grid gap-3 sm:grid-cols-2"
            }
          >
            {calculationMode !== "employee_pay" ? (
              <Field label="Client Billing Rate ($/hr)">
                <Input
                  type="number"
                  required
                  step="0.01"
                  min="0.01"
                  defaultValue={110}
                  {...register("bill_rate", { valueAsNumber: true })}
                />
              </Field>
            ) : null}
            <Field label="Monthly Billable Hours">
              <Input
                type="number"
                step="0.01"
                min="0"
                defaultValue={160}
                {...register("monthly_billable_hours", { valueAsNumber: true })}
              />
            </Field>
          </div>

          <Field
            label="Target profit margin (%)"
            formula={targetMarginFormula()}
            hint={
              calculationMode === "both"
                ? "Percent of client revenue. Changing this updates the client billing rate."
                : "Percent of client revenue. Enter 0 for break-even."
            }
          >
            <Input type="number" min="0" max="99.99" step="0.01" required
              defaultValue={0}
              {...register("target_margin_percentage", { valueAsNumber: true })} />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Net Term (Days)">
              <Input
                type="number"
                step="1"
                min="0"
                defaultValue={0}
                {...register("net_term_days", { valueAsNumber: true })}
              />
            </Field>
            <Field label="Annual Interest Rate (%)">
              <Input
                type="number"
                step="0.01"
                min="0"
                defaultValue={7.6}
                {...register("annual_interest_rate", { valueAsNumber: true })}
              />
            </Field>
          </div>

          <Field label="Visa / Employment Classification">
            <select className={selectClass} defaultValue="H1B" {...register("visa_type")}>
              {VISA_OPTIONS.map((visa) => (
                <option key={visa} value={visa}>
                  {visa === "Green Card" ? "Green Card (GC / GX)" : visa === "H1B" ? "H1B (H1)" : visa}
                </option>
              ))}
            </select>
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Employee ID" hint="Optional. Echoed on the result.">
              <Input placeholder="EMP-001" {...register("employee_id")} />
            </Field>
            <Field label="Currency">
              <select className={selectClass} {...register("currency")}>
                {SUPPORTED_CURRENCIES.map((currency) => (
                  <option key={currency} value={currency}>
                    {currency}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Immigration</CardTitle>
          <CardDescription>
            One-time amounts spread across the amortization months. Use 0 to
            apply the full amount this month. Only the employer share affects margin.
            Enter your own fees. Rows left at $0 add no cost.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {applicableImmigration.fields.map(feeBlock)}
          {applicableImmigration.premiumField && (
            <>
              <Field label="Premium Processing">
                <select key={premiumKey} className={selectClass} {...register(premiumKey)}>
                  <option value="no">No</option>
                  <option value="yes">Yes</option>
                </select>
              </Field>
              {premiumEnabled === "yes" && (
                <>
                  {feeBlock(applicableImmigration.premiumField)}
                  {!immigration[applicableImmigration.premiumField].amount && (
                    <p className="text-xs text-negative">Premium processing is selected with no fee entered.</p>
                  )}
                </>
              )}
            </>
          )}

          {applicableImmigration.fields.length === 0 && !SPONSORSHIP_STATUSES.includes(visaType) ? (
            <p className="text-sm text-muted">
              No immigration expenses apply to this classification.
            </p>
          ) : null}

          {h4 && (
            <YesNo label={h4.label} value={h4Enabled}
              onChange={(value) => setValue(h4.enabled, value)} />
          )}
          {h4 && h4Enabled ? (
          <div key={visaType} className="space-y-3">
            {feeBlock(h4.filing)}
            <fieldset className="min-w-0 space-y-2 rounded-md border border-line p-3">
              <legend className="px-1 text-sm font-semibold">H-4 dependents</legend>
              <ImmigrationFields {...feeFields(h4.attorney)} amountLabel="H-4 Attorney Fees ($)">
                <Field label="Number of children on H-4">
                  <Input type="number" aria-label="Number of children on H-4" min="0" step="1"
                    {...register(h4.children, { valueAsNumber: true })} />
                </Field>
              </ImmigrationFields>
              <p className="text-xs text-muted">
                Enter the total attorney fee for all H-4 dependents. Only the per-child fee is multiplied by the child count.
              </p>
            </fieldset>
            {children > 0 && feeBlock("h4_per_child")}
            {children > 0 && (
              <p className="text-xs text-muted">Add individual filings below only for costs not already included.</p>
            )}
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-medium text-foreground">
                Additional H-4 Dependents
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  dependentH4s.append({
                    label: "",
                    amount: 0,
                    frequency: "one_time",
                    amortize_over_months: 0,
                    paid_by: "employee",
                    payers: ["employee"],
                    payer_percentages: { employer: 0, employee: 0, client: 0 },
                  })
                }
              >
                Add H-4
              </Button>
            </div>
            {dependentH4s.fields.length === 0 ? (
              <p className="text-xs text-muted">No extra H-4 filings.</p>
            ) : null}
            {dependentH4s.fields.map((field, index) => {
              const frequency = immigration?.[dependentH4Key]?.[index]?.frequency;
              return (
                <div
                  key={field.id}
                  className="space-y-3 rounded-lg border border-line p-3"
                >
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-medium text-foreground">
                      Dependent {index + 1}
                    </p>
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      onClick={() => dependentH4s.remove(index)}
                    >
                      Remove
                    </Button>
                  </div>
                  <Field label="Label">
                    <Input
                      placeholder="Child 1"
                      {...register(`immigration.${dependentH4Key}.${index}.label`)}
                    />
                  </Field>
                  <ImmigrationFields
                    frequency={frequency}
                    amountRegistration={register(
                      `immigration.${dependentH4Key}.${index}.amount`,
                      { valueAsNumber: true },
                    )}
                    frequencyRegistration={register(
                      `immigration.${dependentH4Key}.${index}.frequency`,
                    )}
                    amortizeRegistration={register(
                      `immigration.${dependentH4Key}.${index}.amortize_over_months`,
                      { valueAsNumber: true },
                    )}
                    allocation={{
                      expense: immigration?.[dependentH4Key]?.[index],
                      onPayersChange: (payers) => {
                        setValue(
                          `immigration.${dependentH4Key}.${index}.payers`,
                          payers,
                        );
                        if (payers[0]) {
                          setValue(
                            `immigration.${dependentH4Key}.${index}.paid_by`,
                            payers[0],
                          );
                        }
                      },
                      onPercentageChange: (payer, percentage) => {
                        setValue(
                          `immigration.${dependentH4Key}.${index}.payer_percentages.${payer}`,
                          percentage,
                        );
                      },
                    }}
                  />
                </div>
              );
            })}
            {h4.ead.map(feeBlock)}
          </div>
          ) : null}
          {SPONSORSHIP_STATUSES.includes(visaType) && (
            <div className="space-y-3 border-t border-line pt-3">
              <YesNo label="Green card sponsorship" value={sponsorship}
                onChange={(value) => setValue("green_card_enabled", value)} />
              {sponsorship && (
                <>
                  {feeBlock("perm")}
                  {feeBlock("i140")}
                  <Field label="State for attorney fees" hint="Choose a state to include its employer-paid attorney fees.">
                    <select className={selectClass} aria-label="State for attorney fees"
                      value={attorneyState} onChange={(event) => selectState(event.target.value)}>
                      <option value="">No attorney fees</option>
                      {US_STATES.map((state) => <option key={state}>{state}</option>)}
                    </select>
                  </Field>
                  {attorneyState && (
                    <div key={attorneyState} className="space-y-3 rounded-md border border-line p-3"
                      onChange={() => setScheduleMessage("")}>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {(["perm", "i140"] as const).map((stage) => (
                          <Field key={stage} label={`${stage === "perm" ? "PERM" : "I-140"} attorney fee ($)`}>
                            <Input type="number" min="0" step="0.01" required
                              {...register(`attorney_fees_by_state.${attorneyState}.${stage}`, { valueAsNumber: true })} />
                          </Field>
                        ))}
                        <Field label="Spread fees over (months)">
                          <Input type="number" min="1" step="1" required
                            {...register(`attorney_fees_by_state.${attorneyState}.amortize_over_months`, { valueAsNumber: true })} />
                        </Field>
                      </div>
                      <Button type="button" variant="outline" size="sm" onClick={saveSchedule}>
                        Save {attorneyState} fees in this browser
                      </Button>
                      <p role="status" className="text-xs text-muted">
                        {scheduleMessage || "The estimate uses the current amounts. Save to reuse them on this device."}
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Employment expenses</CardTitle>
          <CardDescription>
            Use Configure in the results to switch company sizes or edit rates here.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Other insurance ($/mo)" hint="Enter medical, dental and vision below.">
              <Input
                type="number"
                step="0.01"
                min="0"
                {...register("monthly_insurance", { valueAsNumber: true })}
              />
            </Field>
            <Field label="Workers Comp ($/hr)">
              <Input
                type="number"
                step="0.01"
                min="0"
                {...register("workers_comp_per_hour", { valueAsNumber: true })}
              />
            </Field>
            <Field label="PTO ($/hr)">
              <Input
                type="number"
                step="0.01"
                min="0"
                {...register("pto_per_hour", { valueAsNumber: true })}
              />
            </Field>
            <Field label="Fixed retirement cost ($/hr)" hint="Additional employer cost beyond the match.">
              <Input
                type="number"
                step="0.01"
                min="0"
                {...register("retirement_per_hour", { valueAsNumber: true })}
              />
            </Field>
            <Field label="Administration ($/hr)">
              <Input
                type="number"
                step="0.001"
                min="0"
                {...register("admin_per_hour", { valueAsNumber: true })}
              />
            </Field>
            <Field label="Visa Expense ($/hr)">
              <Input
                type="number"
                step="0.01"
                min="0"
                {...register("visa_expense_per_hour", { valueAsNumber: true })}
              />
            </Field>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Health benefits</CardTitle>
          <CardDescription>
            Each monthly premium includes the base price plus the cost of each covered dependent.
            Only the employer share increases expenses.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Field label="Covered dependents" hint="Exclude the employee. This count is independent of H-4 filings.">
            <Input type="number" min="0" step="1" {...register("dependent_count", { valueAsNumber: true })} />
          </Field>
          {([["general", "Medical"], ["dental", "Dental"], ["eye", "Vision"]] as const).map(([key, label]) => {
            const benefit = health[key];
            const total = (benefit.monthly_amount || 0) + (dependents || 0) * (benefit.per_dependent_monthly || 0);
            return (
              <div key={key} className="space-y-3 border-t border-line pt-3">
                <div className="flex items-center justify-between text-sm font-semibold">
                  <span>{label}</span>
                  <span>{formatMoney(total)}/mo</span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Base premium ($/mo)">
                    <Input type="number" step="0.01" min="0" aria-label={`${label} base premium`}
                      {...register(`health.${key}.monthly_amount`, { valueAsNumber: true })} />
                  </Field>
                  <Field label="Per dependent ($/mo)">
                    <Input type="number" step="0.01" min="0" aria-label={`${label} per dependent`}
                      {...register(`health.${key}.per_dependent_monthly`, { valueAsNumber: true })} />
                  </Field>
                  <Field label="Paid By">
                    <ImmigrationPayerField
                      expense={benefit}
                      onPayersChange={(payers) => {
                        setValue(`health.${key}.payers`, payers);
                        if (payers[0]) {
                          setValue(`health.${key}.paid_by`, payers[0]);
                        }
                      }}
                    />
                  </Field>
                  <PaymentDistribution
                    expense={benefit}
                    amount={total}
                    onPercentageChange={(payer, percentage) => {
                      setValue(`health.${key}.payer_percentages.${payer}`, percentage);
                    }}
                  />
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>401(k)</CardTitle>
          <CardDescription>
            The employee contributes from gross pay. The employer matches a portion of those contributions up to a pay limit.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <YesNo label="Employee contributes" value={retirement.contribution_enabled}
            onChange={(value) => setValue("retirement.contribution_enabled", value)} />
          {retirement.contribution_enabled && (
            <>
              <Field label="Contribution (% of gross pay)">
                <Input type="number" step="0.01" min="0" max="100" required
                  {...register("retirement.contribution_percentage", { valueAsNumber: true })} />
              </Field>
              <YesNo label="Employer matches" value={retirement.matching_enabled}
                onChange={(value) => setValue("retirement.matching_enabled", value)} />
              {retirement.matching_enabled && (
                <>
                  <Field label="Match (% of contribution)">
                    <Input type="number" step="0.01" min="0" max="100" required
                      {...register("retirement.match_percentage", { valueAsNumber: true })} />
                  </Field>
                  <Field label="Match up to (% of gross pay)" hint="A 50% match on the first 6% of pay costs at most 3% of pay.">
                    <Input type="number" step="0.01" min="0" max="100" required
                      {...register("retirement.match_limit_percentage", { valueAsNumber: true })} />
                  </Field>
                </>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Other expenses</CardTitle>
          <CardDescription>
            Technology, travel, and similar costs. Annual amounts are divided
            by 12. Only the employer share is included in margin.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {additionalExpenses.fields.length === 0 ? (
            <p className="text-sm text-muted">No extra expenses.</p>
          ) : null}
          {additionalExpenses.fields.map((field, index) => {
            const frequency = extraExpenses?.[index]?.frequency;
            return (
              <div
                key={field.id}
                className="space-y-3 rounded-lg border border-line p-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-medium text-foreground">
                    Expense {index + 1}
                  </p>
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={() => additionalExpenses.remove(index)}
                  >
                    Remove
                  </Button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Category">
                    <Input
                      placeholder="technology"
                      {...register(`additional_expenses.${index}.category`)}
                    />
                  </Field>
                  <Field label="Name">
                    <Input
                      placeholder="Software subscriptions"
                      {...register(`additional_expenses.${index}.name`)}
                    />
                  </Field>
                </div>
                <ImmigrationFields
                  frequency={frequency}
                  amountRegistration={register(
                    `additional_expenses.${index}.amount`,
                    { valueAsNumber: true },
                  )}
                  frequencyRegistration={register(
                    `additional_expenses.${index}.frequency`,
                  )}
                  amortizeRegistration={register(
                    `additional_expenses.${index}.amortize_over_months`,
                    { valueAsNumber: true },
                  )}
                  allocation={{
                    expense: extraExpenses?.[index],
                    onPayersChange: (payers) => {
                      setValue(`additional_expenses.${index}.payers`, payers);
                      if (payers[0]) {
                        setValue(`additional_expenses.${index}.paid_by`, payers[0]);
                      }
                    },
                    onPercentageChange: (payer, percentage) => {
                      setValue(
                        `additional_expenses.${index}.payer_percentages.${payer}`,
                        percentage,
                      );
                    },
                  }}
                />
              </div>
            );
          })}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              additionalExpenses.append({
                category: "",
                name: "",
                amount: 0,
                frequency: "monthly",
                amortize_over_months: 0,
                paid_by: "employer",
                payers: ["employer"],
                payer_percentages: { employer: 0, employee: 0, client: 0 },
              })
            }
          >
            Add Expense
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Commissions</CardTitle>
          <CardDescription>Percent of client billing rate</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Recruiter (%)">
              <Input
                type="number"
                step="0.01"
                min="0"
                max="100"
                {...register("recruiter_percentage", { valueAsNumber: true })}
              />
            </Field>
            <Field label="Sales (%)">
              <Input
                type="number"
                step="0.01"
                min="0"
                max="100"
                {...register("sales_percentage", { valueAsNumber: true })}
              />
            </Field>
            <Field label="VMS (%)">
              <Input
                type="number"
                step="0.01"
                min="0"
                max="100"
                {...register("vms_percentage", { valueAsNumber: true })}
              />
            </Field>
          </div>
        </CardContent>
      </Card>
      {(() => {
        const actionButtons = (
          <>
            <Button
              type="button"
              variant="outline"
              className="h-10 min-w-0 flex-1 border-primary bg-surface px-2 text-primary hover:bg-selected sm:w-[145px] sm:flex-none"
              disabled={loading}
              onClick={fillRandomly}
            >
              Fill Randomly
            </Button>
            {copyLedgerAction}
            <Button
              type="submit"
              form="margin-form"
              className="h-10 min-w-0 basis-full sm:w-[180px] sm:basis-auto"
              disabled={loading}
            >
              {loading ? "Calculating…" : calculationMode === "employee_pay"
                ? "Calculate Offer" : calculationMode === "client_rate"
                  ? payType === "salaried" ? "Find Salary" : "Find Hourly Pay"
                  : "Calculate Margin"}
            </Button>
          </>
        );
        if (actionsContainer) return createPortal(actionButtons, actionsContainer);
        return (
          <div className="flex flex-wrap justify-stretch gap-3 sm:justify-end">
            {actionButtons}
          </div>
        );
      })()}
    </form>
  );
}

function ImmigrationBlock({
  label,
  frequency,
  amountRegistration,
  frequencyRegistration,
  amortizeRegistration,
  allocation,
}: {
  label: string;
  frequency: Frequency | undefined;
  amountRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  frequencyRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  amortizeRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  allocation?: ImmigrationAllocation;
}) {
  const amount = Number.isFinite(allocation?.expense?.amount)
    ? allocation!.expense!.amount
    : 0;
  const allocationMessage = allocation?.expense
    ? payerAllocationMessage(allocation.expense)
    : null;
  const [open, setOpen] = useState(amount > 0);
  const previousAmount = useRef(amount);

  useEffect(() => {
    if (allocationMessage) setOpen(true);
    else if (previousAmount.current <= 0 && amount > 0) setOpen(true);
    previousAmount.current = amount;
  }, [allocationMessage, amount]);

  const frequencyLabel = FREQUENCY_OPTIONS.find(
    (option) => option.value === frequency,
  )?.label;

  return (
    <div
      className={cn(
        "rounded-md border bg-surface",
        allocationMessage ? "border-negative" : "border-line",
      )}
    >
      <button
        type="button"
        className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="text-sm font-semibold text-foreground">{label}</span>
        <span className="shrink-0 text-xs tabular-nums text-muted">
          {formatMoney(amount)}
          {frequencyLabel ? ` · ${frequencyLabel}` : ""}
          <span className="ml-2 inline-block w-3 text-center" aria-hidden>
            {open ? "–" : "+"}
          </span>
        </span>
      </button>
      {open ? (
        <div className="border-t border-line px-3 py-3">
          <ImmigrationFields
            frequency={frequency}
            amountRegistration={amountRegistration}
            frequencyRegistration={frequencyRegistration}
            amortizeRegistration={amortizeRegistration}
            allocation={allocation}
          />
        </div>
      ) : null}
    </div>
  );
}

interface ImmigrationAllocation {
  expense: TimedExpenseForm | undefined;
  onPayersChange: (payers: PaidBy[]) => void;
  onPercentageChange: (payer: PaidBy, percentage: number) => void;
}

function ImmigrationFields({
  children,
  amountLabel = "Amount ($)",
  frequency,
  amountRegistration,
  frequencyRegistration,
  amortizeRegistration,
  allocation,
}: {
  children?: React.ReactNode;
  amountLabel?: string;
  frequency: Frequency | undefined;
  amountRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  frequencyRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  amortizeRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  allocation?: ImmigrationAllocation;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {children}
      <Field label={amountLabel}>
        <Input type="number" aria-label={amountLabel} step="0.01" min="0" {...amountRegistration} />
      </Field>
      <Field label="Paid By">
        {allocation ? (
          <ImmigrationPayerField
            expense={allocation.expense}
            onPayersChange={allocation.onPayersChange}
          />
        ) : null}
      </Field>
      {allocation ? (
        <PaymentDistribution
          expense={allocation.expense}
          onPercentageChange={allocation.onPercentageChange}
        />
      ) : null}
      <Field label="Frequency">
        <FrequencyField registration={frequencyRegistration} />
      </Field>
      {frequency === "one_time" ? (
        <Field label="Amortize Over (Months)" hint="0 applies the full amount now">
          <Input type="number" step="1" min="0" {...amortizeRegistration} />
        </Field>
      ) : null}
    </div>
  );
}
