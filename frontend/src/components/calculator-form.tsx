"use client";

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
  PAID_BY_OPTIONS,
  SUPPORTED_CURRENCIES,
  VISA_OPTIONS,
  createDefaultFormValues,
  randomFormValues,
  type CalculatorFormValues,
  type Frequency,
} from "@/lib/types";
import { cn } from "@/lib/utils";

interface CalculatorFormProps {
  onSubmit: (values: CalculatorFormValues) => void;
  loading: boolean;
}

const selectClass =
  "flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600";

function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
      {hint ? <p className="text-xs text-slate-500">{hint}</p> : null}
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

const IMMIGRATION_ITEMS = [
  {
    key: "h1b_premium",
    label: "H-1B premium processing",
  },
  { key: "h4", label: "H-4" },
  { key: "perm", label: "PERM" },
  { key: "i140", label: "I-140" },
] as const;

export function CalculatorForm({ onSubmit, loading }: CalculatorFormProps) {
  const { register, handleSubmit, watch, setValue, reset, control } =
    useForm<CalculatorFormValues>({
      defaultValues: createDefaultFormValues(),
    });

  const additionalH4s = useFieldArray({
    control,
    name: "immigration.additional_h4s",
  });
  const additionalExpenses = useFieldArray({
    control,
    name: "additional_expenses",
  });

  const payType = watch("pay_type");
  const immigration = watch("immigration");
  const extraExpenses = watch("additional_expenses");

  const fillRandomly = () => {
    const values = randomFormValues();
    reset(values);
    onSubmit(values);
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Compensation & billing</CardTitle>
          <CardDescription>
            Choose pay type, then enter rate and client billing details
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            {(["salaried", "hourly"] as const).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setValue("pay_type", type)}
                className={cn(
                  "flex-1 rounded-md border px-3 py-2 text-sm font-medium capitalize transition-colors",
                  payType === type
                    ? "border-teal-700 bg-teal-700 text-white"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
                )}
              >
                {type}
              </button>
            ))}
          </div>

          {payType === "salaried" ? (
            <Field label="Annual salary ($)">
              <Input
                type="number"
                step="0.01"
                min="0"
                {...register("annual_salary", { valueAsNumber: true })}
              />
            </Field>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Hourly pay rate ($/hr)">
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  {...register("hourly_pay_rate", { valueAsNumber: true })}
                />
              </Field>
              <Field label="Monthly paid hours">
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  {...register("monthly_paid_hours", { valueAsNumber: true })}
                />
              </Field>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Client billing rate ($/hr)">
              <Input
                type="number"
                step="0.01"
                min="0"
                {...register("bill_rate", { valueAsNumber: true })}
              />
            </Field>
            <Field label="Monthly billable hours">
              <Input
                type="number"
                step="0.01"
                min="0"
                {...register("monthly_billable_hours", { valueAsNumber: true })}
              />
            </Field>
          </div>

          <Field label="Visa / employment classification">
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
          <CardTitle>Employment expenses</CardTitle>
          <CardDescription>
            Defaults match the Excel example (workers comp $0.35/hr, admin $0.50/hr)
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Monthly insurance ($)">
              <Input
                type="number"
                step="0.01"
                min="0"
                {...register("monthly_insurance", { valueAsNumber: true })}
              />
            </Field>
            <Field label="Workers comp ($/hr)">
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
            <Field label="Visa expense ($/hr)">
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
              <Field label="Paid by">
                <PaidByField registration={register(`health.${key}.paid_by`)} />
              </Field>
            </div>
          ))}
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
        <CardContent className="space-y-4">
          {IMMIGRATION_ITEMS.map((item) => {
            const frequency = immigration?.[item.key]?.frequency;
            return (
              <ImmigrationBlock
                key={item.key}
                label={item.label}
                frequency={frequency}
                amountRegistration={register(
                  `immigration.${item.key}.amount`,
                  { valueAsNumber: true },
                )}
                frequencyRegistration={register(
                  `immigration.${item.key}.frequency`,
                )}
                amortizeRegistration={register(
                  `immigration.${item.key}.amortize_over_months`,
                  { valueAsNumber: true },
                )}
                paidByRegistration={register(`immigration.${item.key}.paid_by`)}
              />
            );
          })}

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-medium text-slate-800">
                Additional H-4 dependents
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  additionalH4s.append({
                    label: "",
                    amount: 0,
                    frequency: "one_time",
                    amortize_over_months: 0,
                    paid_by: "employee",
                  })
                }
              >
                Add H-4
              </Button>
            </div>
            {additionalH4s.fields.length === 0 ? (
              <p className="text-xs text-slate-500">No extra H-4 filings.</p>
            ) : null}
            {additionalH4s.fields.map((field, index) => {
              const frequency = immigration?.additional_h4s?.[index]?.frequency;
              return (
                <div
                  key={field.id}
                  className="space-y-3 rounded-lg border border-slate-200 p-3"
                >
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-medium text-slate-800">
                      Dependent {index + 1}
                    </p>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => additionalH4s.remove(index)}
                    >
                      Remove
                    </Button>
                  </div>
                  <Field label="Label">
                    <Input
                      placeholder="Child 1"
                      {...register(`immigration.additional_h4s.${index}.label`)}
                    />
                  </Field>
                  <ImmigrationFields
                    frequency={frequency}
                    amountRegistration={register(
                      `immigration.additional_h4s.${index}.amount`,
                      { valueAsNumber: true },
                    )}
                    frequencyRegistration={register(
                      `immigration.additional_h4s.${index}.frequency`,
                    )}
                    amortizeRegistration={register(
                      `immigration.additional_h4s.${index}.amortize_over_months`,
                      { valueAsNumber: true },
                    )}
                    paidByRegistration={register(
                      `immigration.additional_h4s.${index}.paid_by`,
                    )}
                  />
                </div>
              );
            })}
          </div>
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
            <p className="text-sm text-slate-500">No extra expenses.</p>
          ) : null}
          {additionalExpenses.fields.map((field, index) => {
            const frequency = extraExpenses?.[index]?.frequency;
            return (
              <div
                key={field.id}
                className="space-y-3 rounded-lg border border-slate-200 p-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-medium text-slate-800">
                    Expense {index + 1}
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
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
              })
            }
          >
            Add expense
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

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          type="button"
          variant="outline"
          className="w-full sm:w-auto"
          size="lg"
          disabled={loading}
          onClick={fillRandomly}
        >
          Fill randomly
        </Button>
        <Button type="submit" className="w-full flex-1" size="lg" disabled={loading}>
          {loading ? "Calculating…" : "Calculate margin"}
        </Button>
      </div>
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
}: {
  label: string;
  frequency: Frequency | undefined;
  amountRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  frequencyRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  amortizeRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  paidByRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
}) {
  return (
    <div className="space-y-3 rounded-lg border border-slate-200 p-3">
      <p className="text-sm font-medium text-slate-800">{label}</p>
      <ImmigrationFields
        frequency={frequency}
        amountRegistration={amountRegistration}
        frequencyRegistration={frequencyRegistration}
        amortizeRegistration={amortizeRegistration}
        paidByRegistration={paidByRegistration}
      />
    </div>
  );
}

function ImmigrationFields({
  frequency,
  amountRegistration,
  frequencyRegistration,
  amortizeRegistration,
  paidByRegistration,
}: {
  frequency: Frequency | undefined;
  amountRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  frequencyRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  amortizeRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  paidByRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Amount ($)">
        <Input type="number" step="0.01" min="0" {...amountRegistration} />
      </Field>
      <Field label="Paid by">
        <PaidByField registration={paidByRegistration} />
      </Field>
      <Field label="Frequency">
        <FrequencyField registration={frequencyRegistration} />
      </Field>
      {frequency === "one_time" ? (
        <Field label="Amortize over (months)" hint="0 applies the full amount now">
          <Input type="number" step="1" min="0" {...amortizeRegistration} />
        </Field>
      ) : null}
    </div>
  );
}
