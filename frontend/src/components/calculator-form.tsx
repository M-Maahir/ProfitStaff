"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useFieldArray, useForm, type UseFormRegister } from "react-hook-form";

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
  IMMIGRATION_PAYER_OPTIONS,
  PAID_BY_OPTIONS,
  SUPPORTED_CURRENCIES,
  VISA_OPTIONS,
  createDefaultFormValues,
  payerAllocationMessage,
  randomFormValues,
  type CalculatorFormValues,
  type Frequency,
  type PaidBy,
  type TimedExpenseForm,
} from "@/lib/types";
import { cn } from "@/lib/utils";

interface CalculatorFormProps {
  onSubmit: (
    values: CalculatorFormValues,
    options?: { ignoreTargetMargin?: boolean; fromApply?: boolean },
  ) => void;
  loading: boolean;
  solvedBillRate: { rate: number; nonce: number } | null;
  onRegisterApply?: (apply: () => void) => void;
  onRegisterRates?: (editor: {
    read: () => CalculatorFormValues;
    writeExpenses: (draft: {
      monthlyInsurance: number;
      workersCompPerHour: number;
      ptoPerHour: number;
      retirementPerHour: number;
      adminPerHour: number;
      visaExpensePerHour: number;
      recruiterPercent: number;
      salesPercent: number;
      vmsPercent: number;
    }) => CalculatorFormValues;
  }) => void;
  onVisaType?: (visaType: CalculatorFormValues["visa_type"]) => void;
  actionsContainer?: HTMLElement | null;
}

const selectClass =
  "select-chevron flex h-10 w-full appearance-none items-center rounded-md border border-line bg-surface pl-3 pr-10 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

function Field({
  label,
  children,
  hint,
  className,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label>{label}</Label>
      {children}
      {hint ? <p className="text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

function PaidByField({
  registration,
}: {
  registration: ReturnType<UseFormRegister<CalculatorFormValues>>;
}) {
  return (
    <select className={selectClass} {...registration}>
      {PAID_BY_OPTIONS.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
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
  expense: TimedExpenseForm | undefined;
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
  onPercentageChange,
}: {
  expense: TimedExpenseForm | undefined;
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
  const amount = Number.isFinite(expense?.amount) ? expense!.amount : 0;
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
        const dollars = amount > 0 && percentage > 0 ? (amount * percentage) / 100 : 0;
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
  solvedBillRate,
  onRegisterApply,
  onRegisterRates,
  onVisaType,
  actionsContainer,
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
      writeExpenses: (draft) => {
        setValue("monthly_insurance", draft.monthlyInsurance);
        setValue("workers_comp_per_hour", draft.workersCompPerHour);
        setValue("pto_per_hour", draft.ptoPerHour);
        setValue("retirement_per_hour", draft.retirementPerHour);
        setValue("admin_per_hour", draft.adminPerHour);
        setValue("visa_expense_per_hour", draft.visaExpensePerHour);
        setValue("recruiter_percentage", draft.recruiterPercent);
        setValue("sales_percentage", draft.salesPercent);
        setValue("vms_percentage", draft.vmsPercent);
        return getValues();
      },
    });
  }, [getValues, onRegisterRates, setValue]);

  useEffect(() => {
    onVisaType?.(visaType);
  }, [onVisaType, visaType]);
  const premiumEnabled = watch("h1_transfer_premium_enabled");
  const immigration = watch("immigration");
  const extraExpenses = watch("additional_expenses");
  const applicableImmigration = IMMIGRATION_FIELDS_BY_VISA[visaType];
  const dependentH4Key = applicableImmigration.additionalH4Key ?? "additional_h4s";
  const dependentH4s =
    dependentH4Key === "h1_transfer_additional_h4s" ? transferAdditionalH4s : additionalH4s;

  useEffect(() => {
    if (solvedBillRate) {
      setValue("bill_rate", solvedBillRate.rate);
    }
  }, [solvedBillRate, setValue]);

  const onSubmitRef = useRef(onSubmit);
  onSubmitRef.current = onSubmit;

  useEffect(() => {
    onRegisterApply?.(() => {
      void handleSubmit((values) =>
        onSubmitRef.current(values, { fromApply: true }),
      )();
    });
  }, [handleSubmit, onRegisterApply]);

  const fillRandomly = () => {
    const values = randomFormValues();
    reset(values);
    onSubmit(values, { ignoreTargetMargin: true });
  };

  const allocationFor = (
    field: keyof Omit<
      CalculatorFormValues["immigration"],
      "additional_h4s" | "h1_transfer_additional_h4s"
    >,
  ): ImmigrationAllocation => ({
    expense: immigration?.[field],
    onPayersChange: (payers) => {
      setValue(`immigration.${field}.payers`, payers);
      if (payers[0]) setValue(`immigration.${field}.paid_by`, payers[0]);
    },
    onPercentageChange: (payer, percentage) => {
      setValue(`immigration.${field}.payer_percentages.${payer}`, percentage);
    },
  });

  return (
    <form
      id="margin-form"
      onSubmit={handleSubmit((values) => onSubmit(values))}
      className="min-w-0 space-y-4"
    >
      <Card>
        <CardHeader>
          <CardTitle>Compensation & billing</CardTitle>
          <CardDescription>
            Choose pay type, then enter rate and client billing details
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
                ? "Enter employee pay. The required client billing rate is the rate that covers that pay."
                : calculationMode === "client_rate"
                  ? "Enter the client billing rate. Employee pay stays out of this calculation."
                  : "Enter employee pay and the client billing rate. Profit uses both amounts."}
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
                {type}
              </button>
            ))}
          </div>

          {calculationMode !== "client_rate" && payType === "salaried" ? (
            <Field label="Annual Salary ($)">
              <Input
                type="number"
                step="0.01"
                min="0"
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
                <Field label="Hourly Pay Rate ($/hr)">
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    {...register("hourly_pay_rate", { valueAsNumber: true })}
                  />
                </Field>
              ) : null}
              <Field
                label="Monthly Paid Hours"
                hint={
                  calculationMode === "client_rate"
                    ? "Kept with the hourly pay type for this scenario."
                    : undefined
                }
              >
                <Input
                  type="number"
                  step="0.01"
                  min="0"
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
                  step="0.01"
                  min="0"
                  {...register("bill_rate", { valueAsNumber: true })}
                />
              </Field>
            ) : null}
            <Field label="Monthly Billable Hours">
              <Input
                type="number"
                step="0.01"
                min="0"
                {...register("monthly_billable_hours", { valueAsNumber: true })}
              />
            </Field>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Net Term (Days)">
              <Input
                type="number"
                step="1"
                min="0"
                {...register("net_term_days", { valueAsNumber: true })}
              />
            </Field>
            <Field label="Annual Interest Rate (%)">
              <Input
                type="number"
                step="0.01"
                min="0"
                {...register("annual_interest_rate", { valueAsNumber: true })}
              />
            </Field>
          </div>

          <Field label="Visa / Employment Classification">
            <select className={selectClass} {...register("visa_type")}>
              {VISA_OPTIONS.map((visa) => (
                <option key={visa} value={visa}>
                  {visa}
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
            apply the full amount this month. Only the employer share hits margin.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {applicableImmigration.fields.map((key) => {
            const frequency = immigration?.[key]?.frequency;
            const premiumField = applicableImmigration.premiumField;
            return (
              <div key={key} className="space-y-2">
                <ImmigrationBlock
                  label={IMMIGRATION_FIELD_LABELS[key]}
                  frequency={frequency}
                  amountRegistration={register(`immigration.${key}.amount`, {
                    valueAsNumber: true,
                  })}
                  frequencyRegistration={register(`immigration.${key}.frequency`)}
                  amortizeRegistration={register(
                    `immigration.${key}.amortize_over_months`,
                    { valueAsNumber: true },
                  )}
                  allocation={allocationFor(key)}
                />
                {premiumField && key === "h1_transfer_attorney" ? (
                  <>
                    <Field label="Premium Processing">
                      <select
                        className={selectClass}
                        {...register("h1_transfer_premium_enabled")}
                      >
                        <option value="no">No</option>
                        <option value="yes">Yes</option>
                      </select>
                    </Field>
                    {premiumEnabled === "yes" ? (
                      <ImmigrationBlock
                        label={IMMIGRATION_FIELD_LABELS[premiumField]}
                        frequency={immigration?.[premiumField]?.frequency}
                        amountRegistration={register(
                          `immigration.${premiumField}.amount`,
                          { valueAsNumber: true },
                        )}
                        frequencyRegistration={register(
                          `immigration.${premiumField}.frequency`,
                        )}
                        amortizeRegistration={register(
                          `immigration.${premiumField}.amortize_over_months`,
                          { valueAsNumber: true },
                        )}
                        allocation={allocationFor(premiumField)}
                      />
                    ) : null}
                  </>
                ) : null}
              </div>
            );
          })}

          {applicableImmigration.fields.length === 0 ? (
            <p className="text-sm text-muted">
              No immigration expenses apply to this classification.
            </p>
          ) : null}

          {applicableImmigration.additionalH4s ? (
          <div className="space-y-3">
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
          </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Employment expenses</CardTitle>
          <CardDescription>
            Defaults match the Excel example (workers comp $0.35/hr, admin $0.50/hr)
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Monthly Insurance ($)">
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
            <Field label="401(k) ($/hr)">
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
                step="0.01"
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
            Monthly premiums. Only the employer share is included in margin.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {(
            [
              ["general", "Medical"],
              ["dental", "Dental"],
              ["eye", "Vision"],
            ] as const
          ).map(([key, label]) => (
            <div key={key} className="grid gap-3 sm:grid-cols-2">
              <Field label={`${label} ($/mo)`}>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  {...register(`health.${key}.monthly_amount`, {
                    valueAsNumber: true,
                  })}
                />
              </Field>
              <Field label="Paid By">
                <PaidByField registration={register(`health.${key}.paid_by`)} />
              </Field>
            </div>
          ))}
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
                  paidByRegistration={register(
                    `additional_expenses.${index}.paid_by`,
                  )}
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
      {actionsContainer
        ? createPortal(
            <>
              <Button
                type="button"
                variant="outline"
                className="h-10 w-[145px] shrink-0 border-primary bg-surface text-primary hover:bg-selected"
                disabled={loading}
                onClick={fillRandomly}
              >
                Fill Randomly
              </Button>
              <Button
                type="submit"
                form="margin-form"
                className="h-10 w-[180px] shrink-0"
                disabled={loading}
              >
                {loading ? "Calculating…" : "Calculate Margin"}
              </Button>
            </>,
            actionsContainer,
          )
        : null}
    </form>
  );
}

function ImmigrationBlock({
  label,
  frequency,
  amountRegistration,
  frequencyRegistration,
  amortizeRegistration,
  paidByRegistration,
  allocation,
}: {
  label: string;
  frequency: Frequency | undefined;
  amountRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  frequencyRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  amortizeRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  paidByRegistration?: ReturnType<UseFormRegister<CalculatorFormValues>>;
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
            paidByRegistration={paidByRegistration}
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
  frequency,
  amountRegistration,
  frequencyRegistration,
  amortizeRegistration,
  paidByRegistration,
  allocation,
}: {
  frequency: Frequency | undefined;
  amountRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  frequencyRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  amortizeRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  paidByRegistration?: ReturnType<UseFormRegister<CalculatorFormValues>>;
  allocation?: ImmigrationAllocation;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Amount ($)">
        <Input type="number" step="0.01" min="0" {...amountRegistration} />
      </Field>
      <Field label="Paid By">
        {allocation ? (
          <ImmigrationPayerField
            expense={allocation.expense}
            onPayersChange={allocation.onPayersChange}
          />
        ) : paidByRegistration ? (
          <PaidByField registration={paidByRegistration} />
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
