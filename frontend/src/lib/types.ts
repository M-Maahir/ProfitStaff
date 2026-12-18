export type PayType = "hourly" | "salaried";
export type SolveFor = "margin" | "bill_rate" | "pay";
export type PaidBy = "employer" | "employee" | "client" | "shared";
export type Frequency = "monthly" | "annual" | "one_time";

export type VisaType =
  | "US Citizen"
  | "Green Card"
  | "H1B"
  | "H4 EAD"
  | "OPT"
  | "STEM OPT"
  | "CPT"
  | "TN"
  | "1099"
  | "C2C";

export const VISA_OPTIONS: VisaType[] = [
  "US Citizen",
  "Green Card",
  "H1B",
  "H4 EAD",
  "OPT",
  "STEM OPT",
  "CPT",
  "TN",
  "1099",
  "C2C",
];

export const SUPPORTED_CURRENCIES = ["USD"] as const;

export const PAID_BY_OPTIONS: { value: PaidBy; label: string }[] = [
  { value: "employer", label: "Employer" },
  { value: "employee", label: "Employee" },
  { value: "client", label: "Client" },
  { value: "shared", label: "Shared" },
];

export const NET_TERM_OPTIONS = [0, 15, 30, 45, 60, 90] as const;

export interface PayerShares {
  employer_share: number;
  employee_share: number;
  client_share: number;
}

export const FREQUENCY_OPTIONS: { value: Frequency; label: string }[] = [
  { value: "monthly", label: "Monthly" },
  { value: "annual", label: "Annual" },
  { value: "one_time", label: "One-time" },
];

export interface HealthBenefitInput extends PayerShares {
  monthly_amount: number;
  paid_by: PaidBy;
}

export interface ImmigrationExpenseInput extends PayerShares {
  amount: number;
  attorney_fee: number;
  frequency: Frequency;
  amortize_over_months?: number;
  paid_by: PaidBy;
  label?: string;
}

export interface AdditionalExpenseInput extends PayerShares {
  category: string;
  name: string;
  amount: number;
  frequency: Frequency;
  amortize_over_months?: number;
  paid_by: PaidBy;
}

export interface MarginCalculateRequest {
  compensation?:
    | { pay_type: "salaried"; annual_salary: number }
    | {
        pay_type: "hourly";
        hourly_pay_rate: number;
        monthly_paid_hours: number;
      };
  billing: {
    bill_rate?: number;
    monthly_billable_hours: number;
  };
  employment: {
    visa_type: VisaType;
  };
  solve_for: SolveFor;
  pay_type?: PayType;
  monthly_paid_hours?: number;
  expenses: {
    monthly_insurance: number;
    workers_comp_per_hour: number;
    pto_per_hour: number;
    retirement_per_hour: number;
    admin_per_hour: number;
    visa_expense_per_hour: number;
  };
  commission: {
    recruiter_percentage: number;
    sales_percentage: number;
    vms_percentage: number;
  };
  employee_id: string | null;
  currency: string;
  health: {
    general: HealthBenefitInput | null;
    dental: HealthBenefitInput | null;
    eye: HealthBenefitInput | null;
  };
  immigration: {
    h1b_premium: ImmigrationExpenseInput | null;
    h4: ImmigrationExpenseInput | null;
    additional_h4s: ImmigrationExpenseInput[];
    perm: ImmigrationExpenseInput | null;
    i140: ImmigrationExpenseInput | null;
  };
  additional_expenses: AdditionalExpenseInput[];
  net_term_days: number;
  interest_rate: number;
  desired_employer_margin: number;
}

export interface ExpenseBreakdown {
  gross_pay: number;
  insurance: number;
  fica: number;
  futa: number;
  suta: number;
  workers_comp: number;
  pto: number;
  retirement: number;
  admin: number;
  visa: number;
  recruiter: number;
  sales: number;
  vms: number;
  health: number;
  immigration: number;
  other: number;
  financing: number;
}

export interface PayerCostBreakdown {
  employer: number;
  employee: number;
  client: number;
}

export interface SupplementalExpenseBreakdown {
  health: PayerCostBreakdown;
  immigration: PayerCostBreakdown;
  additional: PayerCostBreakdown;
  employer_monthly_total: number;
}

export interface MarginCalculateResponse {
  employee_id: string | null;
  currency: string;
  hourly: {
    standard_pay_cost: number | null;
    effective_pay_cost: number | null;
    total_cost: number | null;
    profit: number | null;
  };
  monthly: {
    revenue: number;
    gross_pay: number;
    additional_expenses: number;
    total_cost: number;
    profit: number;
    margin_percentage: number | null;
    expense_breakdown: ExpenseBreakdown;
    supplemental_expense_breakdown: SupplementalExpenseBreakdown;
  };
  annual: {
    revenue: number;
    gross_pay: number;
    total_cost: number;
    profit: number;
  };
  break_even: {
    hourly_billing_rate: number | null;
  };
  financing: {
    net_term_days: number;
    interest_rate: number;
    monthly_cost: number;
  };
  target: {
    desired_employer_margin: number;
    hourly_billing_rate: number | null;
    met: boolean | null;
  };
  solve: {
    solve_for: SolveFor;
    feasible: boolean;
    required_hourly_billing_rate: number | null;
    max_hourly_pay_rate: number | null;
    max_annual_salary: number | null;
    max_effective_pay_per_hour: number | null;
  };
  status: "profitable" | "break_even" | "loss";
}

export interface HealthBenefitForm extends PayerShares {
  monthly_amount: number;
  paid_by: PaidBy;
}

export interface TimedExpenseForm extends PayerShares {
  amount: number;
  attorney_fee: number;
  frequency: Frequency;
  amortize_over_months: number;
  paid_by: PaidBy;
}

export interface AdditionalH4Form extends TimedExpenseForm {
  label: string;
}

export interface AdditionalExpenseForm extends TimedExpenseForm {
  category: string;
  name: string;
}

export interface CalculatorFormValues {
  solve_for: SolveFor;
  pay_type: PayType;
  employee_id: string;
  currency: string;
  annual_salary: number;
  hourly_pay_rate: number;
  monthly_paid_hours: number;
  bill_rate: number;
  monthly_billable_hours: number;
  visa_type: VisaType;
  monthly_insurance: number;
  workers_comp_per_hour: number;
  pto_per_hour: number;
  retirement_per_hour: number;
  admin_per_hour: number;
  visa_expense_per_hour: number;
  recruiter_percentage: number;
  sales_percentage: number;
  vms_percentage: number;
  net_term_days: number;
  interest_rate: number;
  desired_employer_margin: number;
  health: {
    general: HealthBenefitForm;
    dental: HealthBenefitForm;
    eye: HealthBenefitForm;
  };
  immigration: {
    h1b_premium: TimedExpenseForm;
    h4: TimedExpenseForm;
    additional_h4s: AdditionalH4Form[];
    perm: TimedExpenseForm;
    i140: TimedExpenseForm;
  };
  additional_expenses: AdditionalExpenseForm[];
}

export function sharesForPayer(paidBy: PaidBy): PayerShares {
  if (paidBy === "employee") {
    return { employer_share: 0, employee_share: 100, client_share: 0 };
  }
  if (paidBy === "client") {
    return { employer_share: 0, employee_share: 0, client_share: 100 };
  }
  if (paidBy === "shared") {
    return { employer_share: 50, employee_share: 50, client_share: 0 };
  }
  return { employer_share: 100, employee_share: 0, client_share: 0 };
}

function emptyTimedExpense(
  partial: Partial<TimedExpenseForm> = {},
): TimedExpenseForm {
  const paid_by = partial.paid_by ?? "employer";
  return {
    amount: 0,
    attorney_fee: 0,
    frequency: "one_time",
    amortize_over_months: 0,
    paid_by,
    ...sharesForPayer(paid_by),
    ...partial,
  };
}

export function createDefaultFormValues(): CalculatorFormValues {
  return {
    solve_for: "bill_rate",
    pay_type: "salaried",
    employee_id: "",
    currency: "USD",
    annual_salary: 140000,
    hourly_pay_rate: 65,
    monthly_paid_hours: 160,
    bill_rate: 110,
    monthly_billable_hours: 160,
    visa_type: "H1B",
    monthly_insurance: 700,
    workers_comp_per_hour: 0.35,
    pto_per_hour: 0,
    retirement_per_hour: 0,
    admin_per_hour: 0.5,
    visa_expense_per_hour: 0,
    recruiter_percentage: 0,
    sales_percentage: 0,
    vms_percentage: 0,
    net_term_days: 0,
    interest_rate: 0,
    desired_employer_margin: 0,
    health: {
      general: { monthly_amount: 0, paid_by: "employer", ...sharesForPayer("employer") },
      dental: { monthly_amount: 0, paid_by: "employer", ...sharesForPayer("employer") },
      eye: { monthly_amount: 0, paid_by: "employer", ...sharesForPayer("employer") },
    },
    immigration: {
      h1b_premium: emptyTimedExpense({ amortize_over_months: 12 }),
      h4: emptyTimedExpense({ paid_by: "employee", ...sharesForPayer("employee") }),
      additional_h4s: [],
      perm: emptyTimedExpense({ amortize_over_months: 36 }),
      i140: emptyTimedExpense({
        amortize_over_months: 36,
        paid_by: "client",
        ...sharesForPayer("client"),
      }),
    },
    additional_expenses: [],
  };
}

function randomInRange(min: number, max: number, decimals = 2): number {
  const value = Math.random() * (max - min) + min;
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]!;
}

function randomTimedExpense(
  partial: Partial<TimedExpenseForm> = {},
): TimedExpenseForm {
  const paid_by = partial.paid_by ?? pickRandom(["employer", "employee", "client", "shared"] as const);
  return {
    amount: randomInRange(0, 3000, 0),
    attorney_fee: randomInRange(0, 2500, 0),
    frequency: pickRandom(["monthly", "annual", "one_time"]),
    amortize_over_months: pickRandom([0, 12, 24, 36]),
    paid_by,
    ...sharesForPayer(paid_by),
    ...partial,
  };
}

/** Populate the calculator with plausible random demo inputs. */
export function randomFormValues(): CalculatorFormValues {
  const pay_type = pickRandom(["salaried", "hourly"] as const);
  const monthly_billable_hours = pickRandom([120, 140, 152, 160, 168, 176]);
  const bill_rate = randomInRange(85, 185, 0);
  const extraH4Count = pickRandom([0, 0, 1]);
  const extraExpenseCount = pickRandom([0, 1, 2]);

  return {
    solve_for: pickRandom(["margin", "bill_rate", "pay"] as const),
    pay_type,
    employee_id: `EMP-${Math.floor(randomInRange(100, 999, 0))}`,
    currency: "USD",
    annual_salary: randomInRange(90000, 180000, 0),
    hourly_pay_rate: randomInRange(45, 95, 0),
    monthly_paid_hours: pickRandom([
      monthly_billable_hours,
      monthly_billable_hours,
      Math.max(80, monthly_billable_hours - 16),
      monthly_billable_hours + 8,
    ]),
    bill_rate,
    monthly_billable_hours,
    visa_type: pickRandom(VISA_OPTIONS),
    monthly_insurance: randomInRange(0, 1200, 0),
    workers_comp_per_hour: randomInRange(0, 0.8, 2),
    pto_per_hour: randomInRange(0, 2.5, 2),
    retirement_per_hour: randomInRange(0, 3, 2),
    admin_per_hour: randomInRange(0.25, 1.25, 2),
    visa_expense_per_hour: randomInRange(0, 1.5, 2),
    recruiter_percentage: randomInRange(0, 8, 1),
    sales_percentage: randomInRange(0, 8, 1),
    vms_percentage: randomInRange(0, 5, 1),
    net_term_days: pickRandom(NET_TERM_OPTIONS),
    interest_rate: randomInRange(0, 12, 2),
    desired_employer_margin: randomInRange(10, 30, 1),
    health: {
      general: {
        monthly_amount: randomInRange(200, 800, 0),
        paid_by: "shared",
        employer_share: 80,
        employee_share: 20,
        client_share: 0,
      },
      dental: (() => {
        const paid_by = pickRandom(["employer", "employee"] as const);
        return {
          monthly_amount: randomInRange(0, 80, 0),
          paid_by,
          ...sharesForPayer(paid_by),
        };
      })(),
      eye: (() => {
        const paid_by = pickRandom(["employer", "employee"] as const);
        return {
          monthly_amount: randomInRange(0, 40, 0),
          paid_by,
          ...sharesForPayer(paid_by),
        };
      })(),
    },
    immigration: {
      h1b_premium: randomTimedExpense({
        frequency: "one_time",
        amortize_over_months: 12,
        paid_by: "employer",
      }),
      h4: randomTimedExpense({
        amount: randomInRange(0, 800, 0),
        frequency: "one_time",
        paid_by: "employee",
      }),
      additional_h4s: Array.from({ length: extraH4Count }, (_, index) => ({
        ...randomTimedExpense({
          amount: 470,
          frequency: "one_time",
          paid_by: "employee",
        }),
        label: `Dependent ${index + 1}`,
      })),
      perm: randomTimedExpense({
        frequency: "one_time",
        amortize_over_months: 36,
        paid_by: "employer",
      }),
      i140: randomTimedExpense({
        amount: randomInRange(0, 1500, 0),
        frequency: "one_time",
        amortize_over_months: 36,
        paid_by: "client",
      }),
    },
    additional_expenses: Array.from({ length: extraExpenseCount }, (_, index) => ({
      ...randomTimedExpense({ frequency: index === 0 ? "monthly" : "annual" }),
      category: pickRandom(["technology", "travel", "training", "equipment"]),
      name: pickRandom([
        "Software subscriptions",
        "Client travel",
        "Laptop",
        "Training",
      ]),
    })),
  };
}

function finiteNumber(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

function toApiShares(item: PayerShares & { paid_by: PaidBy }): PayerShares {
  const shares = item.paid_by === "shared" ? item : sharesForPayer(item.paid_by);
  return {
    employer_share: finiteNumber(shares.employer_share) / 100,
    employee_share: finiteNumber(shares.employee_share) / 100,
    client_share: finiteNumber(shares.client_share) / 100,
  };
}

function toHealthBenefit(benefit: HealthBenefitForm): HealthBenefitInput | null {
  const monthlyAmount = finiteNumber(benefit.monthly_amount);
  if (monthlyAmount <= 0) return null;
  return {
    monthly_amount: monthlyAmount,
    paid_by: benefit.paid_by,
    ...toApiShares(benefit),
  };
}

function toImmigrationExpense(
  item: TimedExpenseForm,
  label?: string,
): ImmigrationExpenseInput | null {
  const amount = finiteNumber(item.amount);
  const attorneyFee = finiteNumber(item.attorney_fee);
  if (amount <= 0 && attorneyFee <= 0) return null;
  const months = Math.round(finiteNumber(item.amortize_over_months));
  return {
    amount,
    attorney_fee: attorneyFee,
    frequency: item.frequency,
    ...(item.frequency === "one_time" && months > 0
      ? { amortize_over_months: months }
      : {}),
    paid_by: item.paid_by,
    ...toApiShares(item),
    ...(label ? { label } : {}),
  };
}

export function toApiRequest(
  values: CalculatorFormValues,
): MarginCalculateRequest {
  const solvingPay = values.solve_for === "pay";
  const solvingBillRate = values.solve_for === "bill_rate";
  const compensation = solvingPay
    ? undefined
    : values.pay_type === "salaried"
      ? {
          pay_type: "salaried" as const,
          annual_salary: finiteNumber(values.annual_salary),
        }
      : {
          pay_type: "hourly" as const,
          hourly_pay_rate: finiteNumber(values.hourly_pay_rate),
          monthly_paid_hours: finiteNumber(values.monthly_paid_hours),
        };

  const employeeId = values.employee_id.trim();
  const billRate = finiteNumber(values.bill_rate);

  return {
    ...(compensation ? { compensation } : {}),
    billing: {
      ...(solvingBillRate ? {} : { bill_rate: billRate }),
      monthly_billable_hours: finiteNumber(values.monthly_billable_hours),
    },
    employment: { visa_type: values.visa_type },
    solve_for: values.solve_for,
    pay_type: values.pay_type,
    monthly_paid_hours: finiteNumber(values.monthly_paid_hours),
    expenses: {
      monthly_insurance: finiteNumber(values.monthly_insurance),
      workers_comp_per_hour: finiteNumber(values.workers_comp_per_hour),
      pto_per_hour: finiteNumber(values.pto_per_hour),
      retirement_per_hour: finiteNumber(values.retirement_per_hour),
      admin_per_hour: finiteNumber(values.admin_per_hour),
      visa_expense_per_hour: finiteNumber(values.visa_expense_per_hour),
    },
    commission: {
      recruiter_percentage: finiteNumber(values.recruiter_percentage) / 100,
      sales_percentage: finiteNumber(values.sales_percentage) / 100,
      vms_percentage: finiteNumber(values.vms_percentage) / 100,
    },
    employee_id: employeeId || null,
    currency: values.currency || "USD",
    health: {
      general: toHealthBenefit(values.health.general),
      dental: toHealthBenefit(values.health.dental),
      eye: toHealthBenefit(values.health.eye),
    },
    immigration: {
      h1b_premium: toImmigrationExpense(values.immigration.h1b_premium),
      h4: toImmigrationExpense(values.immigration.h4),
      additional_h4s: values.immigration.additional_h4s.flatMap((item) => {
        const mapped = toImmigrationExpense(item, item.label.trim() || undefined);
        return mapped ? [mapped] : [];
      }),
      perm: toImmigrationExpense(values.immigration.perm),
      i140: toImmigrationExpense(values.immigration.i140),
    },
    additional_expenses: values.additional_expenses.flatMap((item) => {
      const amount = finiteNumber(item.amount);
      const name = item.name.trim();
      const category = item.category.trim();
      if (amount <= 0 || (!name && !category)) return [];
      const months = Math.round(finiteNumber(item.amortize_over_months));
      return [
        {
          category: category || "general",
          name: name || category,
          amount,
          frequency: item.frequency,
          ...(item.frequency === "one_time" && months > 0
            ? { amortize_over_months: months }
            : {}),
          paid_by: item.paid_by,
          ...toApiShares(item),
        },
      ];
    }),
    net_term_days: Math.max(0, Math.round(finiteNumber(values.net_term_days))),
    interest_rate: finiteNumber(values.interest_rate) / 100,
    desired_employer_margin: finiteNumber(values.desired_employer_margin) / 100,
  };
}
