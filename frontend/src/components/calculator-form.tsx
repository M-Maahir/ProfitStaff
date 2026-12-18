"use client";

import {
  useFieldArray,
  useForm,
  type UseFormRegister,
  type UseFormSetValue,
} from "react-hook-form";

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
  sharesForPayer,
  type CalculatorFormValues,
  type Frequency,
  type PaidBy,
  type PayerShares,
  type SolveFor,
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
  nowrap = false,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
  nowrap?: boolean;
}) {
  return (
    <div className="grid min-w-0 grid-rows-[2.5rem_auto_1fr] gap-1.5">
      <Label
        className={cn(
          "flex items-end leading-5",
          nowrap && "whitespace-nowrap",
        )}
      >
        {label}
      </Label>
      {children}
      {hint ? <p className="text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

function PaidByField({
  registration,
  onPaidByChange,
}: {
  registration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  onPaidByChange: (paidBy: PaidBy) => void;
}) {
  return (
    <select
      className={selectClass}
      {...registration}
      onChange={(event) => {
        void registration.onChange(event);
        onPaidByChange(event.target.value as PaidBy);
      }}
    >
      {PAID_BY_OPTIONS.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

function applyPayerShares(
  setValue: UseFormSetValue<CalculatorFormValues>,
  prefix:
    | `health.${"general" | "dental" | "eye"}`
    | `immigration.${"h1b_premium" | "h4" | "perm" | "i140"}`
    | `immigration.additional_h4s.${number}`
    | `additional_expenses.${number}`,
  paidBy: PaidBy,
) {
  const shares = sharesForPayer(paidBy);
  setValue(`${prefix}.employer_share`, shares.employer_share);
  setValue(`${prefix}.employee_share`, shares.employee_share);
  setValue(`${prefix}.client_share`, shares.client_share);
}

function ShareRatioFields({
  paidBy,
  shares,
  employerRegistration,
  employeeRegistration,
  clientRegistration,
}: {
  paidBy: PaidBy | undefined;
  shares: PayerShares | undefined;
  employerRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  employeeRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  clientRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
}) {
  const shared = paidBy === "shared";
  const displayed = shared
    ? shares ?? sharesForPayer("shared")
    : sharesForPayer(paidBy ?? "employer");
  const total =
    (displayed.employer_share || 0) +
    (displayed.employee_share || 0) +
    (displayed.client_share || 0);

  return (
    <div className="space-y-2">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Employer share (%)">
          <Input
            type="number"
            step="0.01"
            min="0"
            max="100"
            disabled={!shared}
            {...employerRegistration}
          />
        </Field>
        <Field label="Employee share (%)">
          <Input
            type="number"
            step="0.01"
            min="0"
            max="100"
            disabled={!shared}
            {...employeeRegistration}
          />
        </Field>
        <Field label="Client share (%)">
          <Input
            type="number"
            step="0.01"
            min="0"
            max="100"
            disabled={!shared}
            {...clientRegistration}
          />
        </Field>
      </div>
      {shared && Math.abs(total - 100) > 0.1 ? (
        <p className="text-xs text-rose-700">
          Shared ratios must add up to 100%. Current total: {total.toFixed(2)}%.
        </p>
      ) : (
        <p className="text-xs text-slate-500">
          {shared
            ? "Enter the split you want. The three shares must total 100%."
            : "Ratios follow the selected payer and stay locked unless Shared is chosen."}
        </p>
      )}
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

const IMMIGRATION_ITEMS = [
  {
    key: "h1b_premium",
    label: "H-1B premium processing",
  },
  { key: "h4", label: "H-4" },
  { key: "perm", label: "PERM" },
  { key: "i140", label: "I-140" },
] as const;

const SOLVE_OPTIONS: { value: SolveFor; label: string; hint: string }[] = [
  {
    value: "bill_rate",
    label: "Employee named the pay",
    hint: "They asked for a salary or hourly pay. Your expenses and profit target set the client rate, and the profit or loss on that pay.",
  },
  {
    value: "pay",
    label: "Client named the pay",
    hint: "The client named a rate. Your margin and expenses set how much you can pay the employee, and the profit or loss on that pay.",
  },
  {
    value: "margin",
    label: "Both amounts are known",
    hint: "Enter the pay they want and the client rate. See whether that deal is a profit or a loss, and the most you could pay.",
  },
];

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
  const solveFor = watch("solve_for");
  const immigration = watch("immigration");
  const extraExpenses = watch("additional_expenses");
  const health = watch("health");
  const solvingPay = solveFor === "pay";
  const solvingBillRate = solveFor === "bill_rate";

  const fillRandomly = () => {
    const values = { ...randomFormValues(), solve_for: solveFor };
    reset(values);
    onSubmit(values);
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Compensation & billing</CardTitle>
          <CardDescription>
            Start from the pay an employee asked for, the rate a client offered,
            or both. Expenses and your margin fill in the rest.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-2 sm:grid-cols-3">
            {SOLVE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setValue("solve_for", option.value)}
                className={cn(
                  "rounded-md border px-3 py-2 text-left text-sm font-medium transition-colors",
                  solveFor === option.value
                    ? "border-teal-700 bg-teal-700 text-white"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
          <p className="text-xs text-slate-500">
            {SOLVE_OPTIONS.find((option) => option.value === solveFor)?.hint}
          </p>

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

          {solvingPay ? (
            payType === "hourly" ? (
              <Field
                label="Monthly paid hours"
                hint="Used to convert the solved monthly pay into an hourly rate."
              >
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  {...register("monthly_paid_hours", { valueAsNumber: true })}
                />
              </Field>
            ) : (
              <p className="text-sm text-slate-600">
                The client rate decides how much salary you can pay. The result
                shows that salary as hourly pay, and the profit or loss.
              </p>
            )
          ) : payType === "salaried" ? (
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
            {solvingBillRate ? (
              <p className="text-sm text-slate-600 sm:col-span-2">
                Their requested pay is the given amount. We solve the client
                rate that still leaves your profit after expenses.
              </p>
            ) : (
              <Field label="Client billing rate ($/hr)">
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  {...register("bill_rate", { valueAsNumber: true })}
                />
              </Field>
            )}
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

          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(11.25rem,1.15fr)]">
            <Field
              label="Net term (days)"
              hint="Days until the client pays. Used with the interest rate."
            >
              <Input
                type="number"
                step="1"
                min="0"
                className="min-w-0"
                {...register("net_term_days", { valueAsNumber: true })}
              />
            </Field>
            <Field
              label="Interest rate (%)"
              hint="Annual rate charged on receivables for the net term."
            >
              <Input
                type="number"
                step="0.01"
                min="0"
                max="100"
                className="min-w-0"
                {...register("interest_rate", { valueAsNumber: true })}
              />
            </Field>
            <Field
              label="Desired employer margin (%)"
              hint="Target margin used to solve pay or the customer hourly rate."
              nowrap
            >
              <Input
                type="number"
                step="0.01"
                min="0"
                max="100"
                className="min-w-0"
                {...register("desired_employer_margin", { valueAsNumber: true })}
              />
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
            <div key={key} className="space-y-3 rounded-lg border border-slate-200 p-3">
              <div className="grid gap-3 sm:grid-cols-2">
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
                  <PaidByField
                    registration={register(`health.${key}.paid_by`)}
                    onPaidByChange={(paidBy) =>
                      applyPayerShares(setValue, `health.${key}`, paidBy)
                    }
                  />
                </Field>
              </div>
              <ShareRatioFields
                paidBy={health?.[key]?.paid_by}
                shares={health?.[key]}
                employerRegistration={register(`health.${key}.employer_share`, {
                  valueAsNumber: true,
                })}
                employeeRegistration={register(`health.${key}.employee_share`, {
                  valueAsNumber: true,
                })}
                clientRegistration={register(`health.${key}.client_share`, {
                  valueAsNumber: true,
                })}
              />
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Immigration</CardTitle>
          <CardDescription>
            Filing amounts and attorney fees use the same frequency and
            amortization. One-time amounts spread across the amortization months.
            Use 0 to apply the full amount this month. Only the employer share
            hits margin.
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
                attorneyFeeRegistration={register(
                  `immigration.${item.key}.attorney_fee`,
                  { valueAsNumber: true },
                )}
                paidBy={immigration?.[item.key]?.paid_by}
                shares={immigration?.[item.key]}
                employerShareRegistration={register(
                  `immigration.${item.key}.employer_share`,
                  { valueAsNumber: true },
                )}
                employeeShareRegistration={register(
                  `immigration.${item.key}.employee_share`,
                  { valueAsNumber: true },
                )}
                clientShareRegistration={register(
                  `immigration.${item.key}.client_share`,
                  { valueAsNumber: true },
                )}
                onPaidByChange={(paidBy) =>
                  applyPayerShares(setValue, `immigration.${item.key}`, paidBy)
                }
                showAttorneyFee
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
                    attorney_fee: 0,
                    ...sharesForPayer("employee"),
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
                    attorneyFeeRegistration={register(
                      `immigration.additional_h4s.${index}.attorney_fee`,
                      { valueAsNumber: true },
                    )}
                    paidBy={immigration?.additional_h4s?.[index]?.paid_by}
                    shares={immigration?.additional_h4s?.[index]}
                    employerShareRegistration={register(
                      `immigration.additional_h4s.${index}.employer_share`,
                      { valueAsNumber: true },
                    )}
                    employeeShareRegistration={register(
                      `immigration.additional_h4s.${index}.employee_share`,
                      { valueAsNumber: true },
                    )}
                    clientShareRegistration={register(
                      `immigration.additional_h4s.${index}.client_share`,
                      { valueAsNumber: true },
                    )}
                    onPaidByChange={(paidBy) =>
                      applyPayerShares(
                        setValue,
                        `immigration.additional_h4s.${index}`,
                        paidBy,
                      )
                    }
                    showAttorneyFee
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
                  paidBy={extraExpenses?.[index]?.paid_by}
                  shares={extraExpenses?.[index]}
                  employerShareRegistration={register(
                    `additional_expenses.${index}.employer_share`,
                    { valueAsNumber: true },
                  )}
                  employeeShareRegistration={register(
                    `additional_expenses.${index}.employee_share`,
                    { valueAsNumber: true },
                  )}
                  clientShareRegistration={register(
                    `additional_expenses.${index}.client_share`,
                    { valueAsNumber: true },
                  )}
                  onPaidByChange={(paidBy) =>
                    applyPayerShares(
                      setValue,
                      `additional_expenses.${index}`,
                      paidBy,
                    )
                  }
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
                attorney_fee: 0,
                ...sharesForPayer("employer"),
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
          {loading ? "Calculating…" : "Calculate"}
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
  attorneyFeeRegistration,
  paidBy,
  shares,
  employerShareRegistration,
  employeeShareRegistration,
  clientShareRegistration,
  onPaidByChange,
  showAttorneyFee,
}: {
  label: string;
  frequency: Frequency | undefined;
  amountRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  frequencyRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  amortizeRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  paidByRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  attorneyFeeRegistration?: ReturnType<UseFormRegister<CalculatorFormValues>>;
  paidBy: PaidBy | undefined;
  shares: PayerShares | undefined;
  employerShareRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  employeeShareRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  clientShareRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  onPaidByChange: (paidBy: PaidBy) => void;
  showAttorneyFee?: boolean;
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
        attorneyFeeRegistration={attorneyFeeRegistration}
        paidBy={paidBy}
        shares={shares}
        employerShareRegistration={employerShareRegistration}
        employeeShareRegistration={employeeShareRegistration}
        clientShareRegistration={clientShareRegistration}
        onPaidByChange={onPaidByChange}
        showAttorneyFee={showAttorneyFee}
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
  attorneyFeeRegistration,
  paidBy,
  shares,
  employerShareRegistration,
  employeeShareRegistration,
  clientShareRegistration,
  onPaidByChange,
  showAttorneyFee,
}: {
  frequency: Frequency | undefined;
  amountRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  frequencyRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  amortizeRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  paidByRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  attorneyFeeRegistration?: ReturnType<UseFormRegister<CalculatorFormValues>>;
  paidBy: PaidBy | undefined;
  shares: PayerShares | undefined;
  employerShareRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  employeeShareRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  clientShareRegistration: ReturnType<UseFormRegister<CalculatorFormValues>>;
  onPaidByChange: (paidBy: PaidBy) => void;
  showAttorneyFee?: boolean;
}) {
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Amount ($)">
          <Input type="number" step="0.01" min="0" {...amountRegistration} />
        </Field>
        {showAttorneyFee && attorneyFeeRegistration ? (
          <Field
            label="Attorney fee ($)"
            hint="Required for this filing. Uses the same payer and amortization."
          >
            <Input
              type="number"
              step="0.01"
              min="0"
              {...attorneyFeeRegistration}
            />
          </Field>
        ) : null}
        <Field label="Paid by">
          <PaidByField
            registration={paidByRegistration}
            onPaidByChange={onPaidByChange}
          />
        </Field>
        <Field label="Frequency">
          <FrequencyField registration={frequencyRegistration} />
        </Field>
        {frequency === "one_time" ? (
          <Field
            label="Amortize over (months)"
            hint="0 applies the full amount now"
          >
            <Input type="number" step="1" min="0" {...amortizeRegistration} />
          </Field>
        ) : null}
      </div>
      <ShareRatioFields
        paidBy={paidBy}
        shares={shares}
        employerRegistration={employerShareRegistration}
        employeeRegistration={employeeShareRegistration}
        clientRegistration={clientShareRegistration}
      />
    </div>
  );
}
