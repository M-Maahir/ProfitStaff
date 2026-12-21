export type PayType = "hourly" | "salaried";
export type PaidBy = "employer" | "employee" | "client";
export type Frequency = "monthly" | "annual" | "one_time";

export type VisaType =
  | "US Citizen"
  | "Green Card"
  | "H1B"
  | "H1 Transfer"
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
  "H1 Transfer",
  "H4 EAD",
  "OPT",
  "STEM OPT",
  "CPT",
  "TN",
  "1099",
  "C2C",
];

export type ImmigrationFieldKey =
  | "h1b_filing"
  | "h1b_attorney"
  | "h1b_premium"
  | "h4"
  | "h4_per_child"
  | "h4_attorney"
  | "ead"
  | "ead_attorney"
  | "opt"
  | "stem_opt"
  | "tn"
  | "perm"
  | "i140"
  | "h1_transfer_filing"
  | "h1_transfer_attorney"
  | "h1_transfer_premium"
  | "h1_transfer_h4"
  | "h1_transfer_h4_attorney"
  | "h1_transfer_ead"
  | "h1_transfer_ead_attorney";

export const IMMIGRATION_FIELD_LABELS: Record<ImmigrationFieldKey, string> = {
  h1b_filing: "H-1B Filing",
  h1b_attorney: "H-1B Attorney Fees",
  h1b_premium: "H-1B Premium Processing",
  h4: "H-4 Filing",
  h4_per_child: "H-4 Fee per Child",
  h4_attorney: "H-4 Attorney Fees",
  ead: "EAD",
  ead_attorney: "H-4 EAD Attorney Fees",
  opt: "OPT",
  stem_opt: "STEM OPT",
  tn: "TN",
  perm: "PERM Expenses",
  i140: "I-140 Filing",
  h1_transfer_filing: "H-1B Transfer Filing Fees",
  h1_transfer_attorney: "Attorney / Legal Fees",
  h1_transfer_premium: "Premium Processing Fee",
  h1_transfer_h4: "H-4 Dependent Filing Expenses",
  h1_transfer_h4_attorney: "H-4 Attorney Fees",
  h1_transfer_ead: "H-4 EAD Expenses",
  h1_transfer_ead_attorney: "H-4 EAD Attorney Fees",
};

interface H4Filing {
  label: string;
  enabled: "h1b_h4_enabled" | "h1_transfer_h4_enabled" | "h4_ead_enabled";
  children: "h4_children" | "h1_transfer_h4_children" | "h4_ead_children";
  additional: "additional_h4s" | "h1_transfer_additional_h4s" | "h4_ead_additional_h4s";
  filing: "h4" | "h1_transfer_h4";
  attorney: "h4_attorney" | "h1_transfer_h4_attorney";
  ead: ImmigrationFieldKey[];
}

export const IMMIGRATION_FIELDS_BY_VISA: Record<VisaType, {
  fields: ImmigrationFieldKey[];
  premiumField?: ImmigrationFieldKey;
  h4?: H4Filing;
}> = {
  H1B: {
    fields: ["h1b_filing", "h1b_attorney"],
    premiumField: "h1b_premium",
    h4: {
      label: "Include H-4 with H-1B filing?",
      enabled: "h1b_h4_enabled", children: "h4_children", additional: "additional_h4s",
      filing: "h4", attorney: "h4_attorney", ead: [],
    },
  },
  "H1 Transfer": {
    fields: ["h1_transfer_filing", "h1_transfer_attorney"],
    premiumField: "h1_transfer_premium",
    h4: {
      label: "Include H-4 with H-1B transfer?",
      enabled: "h1_transfer_h4_enabled", children: "h1_transfer_h4_children",
      additional: "h1_transfer_additional_h4s",
      filing: "h1_transfer_h4", attorney: "h1_transfer_h4_attorney",
      ead: ["h1_transfer_ead", "h1_transfer_ead_attorney"],
    },
  },
  "H4 EAD": {
    fields: [],
    h4: {
      label: "Include H-4 filing and EAD fees?",
      enabled: "h4_ead_enabled", children: "h4_ead_children", additional: "h4_ead_additional_h4s",
      filing: "h4", attorney: "h4_attorney", ead: ["ead", "ead_attorney"],
    },
  },
  OPT: { fields: ["opt"] },
  "STEM OPT": { fields: ["stem_opt"] },
  CPT: { fields: [] },
  TN: { fields: ["tn"] },
  "US Citizen": { fields: [] },
  "Green Card": { fields: [] },
  "1099": { fields: [] },
  C2C: { fields: [] },
};

// Each filing keeps its own draft even when the API uses the same fee key.
export function feeFormKey(visa: VisaType, key: ImmigrationFieldKey) {
  if (visa === "H4 EAD") {
    if (key === "h4") return "h4_ead_filing";
    if (key === "h4_attorney") return "h4_ead_attorney";
    if (key === "h4_per_child") return "h4_ead_per_child";
  }
  if (visa === "H1 Transfer" && key === "h4_per_child") return "h1_transfer_h4_per_child";
  return key;
}

export const SUPPORTED_CURRENCIES = ["USD"] as const;

export const PAID_BY_OPTIONS: { value: PaidBy; label: string }[] = [
  { value: "employer", label: "Employer" },
  { value: "employee", label: "Employee" },
  { value: "client", label: "Client" },
];

export const IMMIGRATION_PAYER_OPTIONS: { value: PaidBy; label: string }[] = [
  { value: "employee", label: "Employee" },
  { value: "employer", label: "Employer" },
  { value: "client", label: "Client" },
];

export const FREQUENCY_OPTIONS: { value: Frequency; label: string }[] = [
  { value: "monthly", label: "Monthly" },
  { value: "annual", label: "Annual" },
  { value: "one_time", label: "One-time" },
];

export interface HealthBenefitInput {
  monthly_amount: number;
  per_dependent_monthly: number;
  paid_by: PaidBy | "shared";
  employer_percentage: number;
  allocations?: PayerAllocation[];
}

export interface PayerSplitForm {
  paid_by: PaidBy;
  payers: PaidBy[];
  payer_percentages: Record<PaidBy, number>;
}

export interface HealthBenefitForm extends PayerSplitForm {
  monthly_amount: number;
  per_dependent_monthly: number;
}

export interface AttorneySchedule {
  perm: number;
  i140: number;
  amortize_over_months: number;
}

export const US_STATES = (
  "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT " +
  "NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY"
).split(" ");

export const SPONSORSHIP_STATUSES: VisaType[] = [
  "H1B", "H1 Transfer", "H4 EAD", "OPT", "STEM OPT", "CPT", "TN",
];

interface RetirementPlan {
  contribution_enabled: boolean;
  contribution_percentage: number;
  matching_enabled: boolean;
  match_percentage: number;
  match_limit_percentage: number;
}

export interface PayerAllocation {
  payer: PaidBy;
  percentage: number;
}

export interface ImmigrationExpenseInput {
  amount: number;
  frequency: Frequency;
  amortize_over_months?: number;
  paid_by: PaidBy;
  allocations?: PayerAllocation[];
  label?: string;
}

export interface AdditionalExpenseInput {
  category: string;
  name: string;
  amount: number;
  frequency: Frequency;
  amortize_over_months?: number;
  paid_by: PaidBy;
  allocations?: PayerAllocation[];
}

export interface PayrollRateOverride {
  fica_rate: number;
  futa_per_hour: number;
  suta_per_hour: number;
}

export type CompanySize = "small" | "medium" | "large";
export type CompanyTab = CompanySize | "custom";

export interface CalculationDefaults {
  visa_payroll_rates: Record<string, PayrollRateOverride>;
  company_size_profiles: Record<CompanySize, {
    employee_range: string;
    admin_per_hour: number;
    workers_comp_per_hour: number;
    medical_monthly: number;
    match_limit_percentage: number;
  }>;
}

export interface CompanyRates {
  adminPerHour: number;
  workersCompPerHour: number;
  medicalMonthly: number;
  matchLimitPercent: number;
}

export interface CostRateDraft extends CompanyRates {
  ficaPercent: number;
  futaPerHour: number;
  sutaPerHour: number;
  monthlyInsurance: number;
  ptoPerHour: number;
  retirementPerHour: number;
  visaExpensePerHour: number;
  recruiterPercent: number;
  salesPercent: number;
  vmsPercent: number;
}

export interface RateEditor {
  read: () => CalculatorFormValues;
  stage: (draft: CostRateDraft) => { values: CalculatorFormValues; commit: () => void };
}

export interface MarginCalculateRequest {
  solve_for?: "bill_rate" | "pay";
  include_budget_offer?: boolean;
  pay_type?: PayType;
  monthly_paid_hours?: number;
  retirement: RetirementPlan;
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
    net_term_days: number;
    annual_interest_rate: number;
  };
  employment: {
    visa_type: VisaType;
  };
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
    dependent_count: number;
    general: HealthBenefitInput | null;
    dental: HealthBenefitInput | null;
    eye: HealthBenefitInput | null;
  };
  immigration: {
    premium_enabled?: boolean;
    h4_children?: number;
    h4_per_child?: ImmigrationExpenseInput | null;
    green_card_enabled: boolean;
    attorney_state?: string;
    attorney_fees_by_state?: Record<string, AttorneySchedule>;
    h1b_filing?: ImmigrationExpenseInput | null;
    h1b_attorney?: ImmigrationExpenseInput | null;
    h1b_premium?: ImmigrationExpenseInput | null;
    h4?: ImmigrationExpenseInput | null;
    h4_attorney?: ImmigrationExpenseInput | null;
    additional_h4s: ImmigrationExpenseInput[];
    h1_transfer_additional_h4s?: ImmigrationExpenseInput[];
    ead?: ImmigrationExpenseInput | null;
    ead_attorney?: ImmigrationExpenseInput | null;
    opt?: ImmigrationExpenseInput | null;
    stem_opt?: ImmigrationExpenseInput | null;
    tn?: ImmigrationExpenseInput | null;
    perm?: ImmigrationExpenseInput | null;
    i140?: ImmigrationExpenseInput | null;
    h1_transfer_filing?: ImmigrationExpenseInput | null;
    h1_transfer_attorney?: ImmigrationExpenseInput | null;
    h1_transfer_premium?: ImmigrationExpenseInput | null;
    h1_transfer_h4?: ImmigrationExpenseInput | null;
    h1_transfer_h4_attorney?: ImmigrationExpenseInput | null;
    h1_transfer_ead?: ImmigrationExpenseInput | null;
    h1_transfer_ead_attorney?: ImmigrationExpenseInput | null;
  };
  additional_expenses: AdditionalExpenseInput[];
  target_margin_percentage?: number;
  payroll_rates?: PayrollRateOverride;
}

export interface CostLine {
  key: string;
  label: string;
  group: string;
  payer: PaidBy;
  monthly: number;
  annual: number;
  hourly: number | null;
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
  employer_match: number;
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
  retirement: PayerCostBreakdown;
  additional: PayerCostBreakdown;
  employer_monthly_total: number;
}

export interface MarginCalculateResponse extends MarginMetrics {
  budget_offer?: MarginMetrics | null;
}

export interface MarginMetrics {
  employee_id: string | null;
  currency: string;
  bill_rate: number;
  monthly_billable_hours: number;
  monthly_paid_hours: number | null;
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
  financing: {
    net_term_days: number;
    annual_interest_rate: number;
    monthly_cost: number;
    annual_cost: number;
  };
  break_even: {
    hourly_billing_rate: number | null;
  };
  status: "profitable" | "break_even" | "loss";
  cost_lines: CostLine[];
}

export interface TimedExpenseForm extends PayerSplitForm {
  amount: number;
  frequency: Frequency;
  amortize_over_months: number;
}

export interface AdditionalH4Form extends TimedExpenseForm {
  label: string;
}

export interface AdditionalExpenseForm extends TimedExpenseForm {
  category: string;
  name: string;
}

export type CalculationMode = "employee_pay" | "client_rate" | "both";

export interface CalculatorFormValues {
  calculation_mode: CalculationMode;
  pay_type: PayType;
  employee_id: string;
  currency: string;
  annual_salary: number;
  hourly_pay_rate: number;
  monthly_paid_hours: number;
  bill_rate: number;
  monthly_billable_hours: number;
  net_term_days: number;
  annual_interest_rate: number;
  visa_type: VisaType;
  target_margin_percentage: number;
  h1b_premium_enabled: "yes" | "no";
  h1_transfer_premium_enabled: "yes" | "no";
  h1b_h4_enabled: boolean;
  h1_transfer_h4_enabled: boolean;
  h4_ead_enabled: boolean;
  h4_children: number;
  h1_transfer_h4_children: number;
  h4_ead_children: number;
  green_card_enabled: boolean;
  attorney_state: string;
  attorney_fees_by_state: Record<string, AttorneySchedule>;
  dependent_count: number;
  retirement: RetirementPlan;
  monthly_insurance: number;
  workers_comp_per_hour: number;
  pto_per_hour: number;
  retirement_per_hour: number;
  admin_per_hour: number;
  visa_expense_per_hour: number;
  recruiter_percentage: number;
  sales_percentage: number;
  vms_percentage: number;
  health: {
    general: HealthBenefitForm;
    dental: HealthBenefitForm;
    eye: HealthBenefitForm;
  };
  immigration: {
    h1b_filing: TimedExpenseForm;
    h1b_attorney: TimedExpenseForm;
    h1b_premium: TimedExpenseForm;
    h4: TimedExpenseForm;
    h4_per_child: TimedExpenseForm;
    h4_attorney: TimedExpenseForm;
    h4_ead_filing: TimedExpenseForm;
    h4_ead_attorney: TimedExpenseForm;
    h4_ead_per_child: TimedExpenseForm;
    h1_transfer_h4_per_child: TimedExpenseForm;
    additional_h4s: AdditionalH4Form[];
    h4_ead_additional_h4s: AdditionalH4Form[];
    h1_transfer_additional_h4s: AdditionalH4Form[];
    ead: TimedExpenseForm;
    ead_attorney: TimedExpenseForm;
    opt: TimedExpenseForm;
    stem_opt: TimedExpenseForm;
    tn: TimedExpenseForm;
    perm: TimedExpenseForm;
    i140: TimedExpenseForm;
    h1_transfer_filing: TimedExpenseForm;
    h1_transfer_attorney: TimedExpenseForm;
    h1_transfer_premium: TimedExpenseForm;
    h1_transfer_h4: TimedExpenseForm;
    h1_transfer_h4_attorney: TimedExpenseForm;
    h1_transfer_ead: TimedExpenseForm;
    h1_transfer_ead_attorney: TimedExpenseForm;
  };
  additional_expenses: AdditionalExpenseForm[];
}

const EMPTY_PAYER_PERCENTAGES: Record<PaidBy, number> = {
  employer: 0,
  employee: 0,
  client: 0,
};

function emptyHealthBenefit(
  partial: Partial<HealthBenefitForm> = {},
): HealthBenefitForm {
  const paidBy = partial.paid_by ?? "employer";
  return {
    monthly_amount: 0,
    per_dependent_monthly: 0,
    payer_percentages: { ...EMPTY_PAYER_PERCENTAGES },
    ...partial,
    paid_by: paidBy,
    payers: partial.payers?.length ? partial.payers : [paidBy],
  };
}

function emptyTimedExpense(
  partial: Partial<TimedExpenseForm> = {},
): TimedExpenseForm {
  const paidBy = partial.paid_by ?? "employer";
  return {
    amount: 0,
    frequency: "one_time",
    amortize_over_months: 0,
    payer_percentages: { ...EMPTY_PAYER_PERCENTAGES },
    ...partial,
    paid_by: paidBy,
    payers: partial.payers?.length ? partial.payers : [paidBy],
  };
}

function emptyImmigrationForm(): CalculatorFormValues["immigration"] {
  return {
    h1b_filing: emptyTimedExpense({ amortize_over_months: 12 }),
    h1b_attorney: emptyTimedExpense({ amortize_over_months: 12 }),
    h1b_premium: emptyTimedExpense({ amortize_over_months: 12 }),
    h4: emptyTimedExpense({ amortize_over_months: 12 }),
    h4_per_child: emptyTimedExpense({ amortize_over_months: 12 }),
    h4_attorney: emptyTimedExpense({ amortize_over_months: 12 }),
    h4_ead_filing: emptyTimedExpense({ amortize_over_months: 12 }),
    h4_ead_attorney: emptyTimedExpense({ amortize_over_months: 12 }),
    h4_ead_per_child: emptyTimedExpense({ amortize_over_months: 12 }),
    h1_transfer_h4_per_child: emptyTimedExpense({ amortize_over_months: 12 }),
    additional_h4s: [],
    h4_ead_additional_h4s: [],
    h1_transfer_additional_h4s: [],
    ead: emptyTimedExpense({ amortize_over_months: 12 }),
    ead_attorney: emptyTimedExpense({ amortize_over_months: 12, paid_by: "employee" }),
    opt: emptyTimedExpense({ amortize_over_months: 12 }),
    stem_opt: emptyTimedExpense({ amortize_over_months: 12 }),
    tn: emptyTimedExpense({ amortize_over_months: 12 }),
    perm: emptyTimedExpense({ amortize_over_months: 36 }),
    i140: emptyTimedExpense({ amortize_over_months: 36 }),
    h1_transfer_filing: emptyTimedExpense({ amortize_over_months: 12 }),
    h1_transfer_attorney: emptyTimedExpense({ amortize_over_months: 12 }),
    h1_transfer_premium: emptyTimedExpense({ amortize_over_months: 12 }),
    h1_transfer_h4: emptyTimedExpense({ amortize_over_months: 12 }),
    h1_transfer_h4_attorney: emptyTimedExpense({
      amortize_over_months: 12,
      paid_by: "employee",
    }),
    h1_transfer_ead: emptyTimedExpense({ amortize_over_months: 12 }),
    h1_transfer_ead_attorney: emptyTimedExpense({
      amortize_over_months: 12,
      paid_by: "employee",
    }),
  };
}

export function createDefaultFormValues(): CalculatorFormValues {
  return {
    calculation_mode: "both",
    pay_type: "salaried",
    employee_id: "",
    currency: "USD",
    annual_salary: 140000,
    hourly_pay_rate: 65,
    monthly_paid_hours: 160,
    bill_rate: 110,
    monthly_billable_hours: 160,
    net_term_days: 0,
    annual_interest_rate: 7.6,
    visa_type: "H1B",
    target_margin_percentage: 0,
    h1b_premium_enabled: "no",
    h1_transfer_premium_enabled: "no",
    h1b_h4_enabled: false,
    h1_transfer_h4_enabled: false,
    h4_ead_enabled: false,
    h4_children: 0,
    h1_transfer_h4_children: 0,
    h4_ead_children: 0,
    green_card_enabled: false,
    attorney_state: "",
    attorney_fees_by_state: {},
    dependent_count: 0,
    retirement: {
      contribution_enabled: false,
      contribution_percentage: 5,
      matching_enabled: false,
      match_percentage: 100,
      match_limit_percentage: 4,
    },
    monthly_insurance: 0,
    workers_comp_per_hour: 0.35,
    pto_per_hour: 0,
    retirement_per_hour: 0,
    admin_per_hour: 0.5,
    visa_expense_per_hour: 0,
    recruiter_percentage: 0,
    sales_percentage: 0,
    vms_percentage: 0,
    health: {
      general: emptyHealthBenefit({ monthly_amount: 700 }),
      dental: emptyHealthBenefit(),
      eye: emptyHealthBenefit(),
    },
    immigration: emptyImmigrationForm(),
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
  const paidBy =
    partial.paid_by ?? pickRandom(["employer", "employee", "client"] as const);
  return emptyTimedExpense({
    amount: randomInRange(0, 3000, 0),
    frequency: pickRandom(["monthly", "annual", "one_time"]),
    amortize_over_months: pickRandom([0, 12, 24, 36]),
    ...partial,
    paid_by: paidBy,
    payers: partial.payers?.length ? partial.payers : [paidBy],
  });
}

/** Populate the calculator with plausible random demo inputs for the current selection. */
export function randomFormValues(
  current: Pick<
    CalculatorFormValues,
    | "calculation_mode"
    | "pay_type"
    | "annual_salary"
    | "hourly_pay_rate"
    | "monthly_paid_hours"
    | "bill_rate"
  >,
): CalculatorFormValues {
  const pay_type = current.pay_type;
  const calculation_mode = current.calculation_mode;
  const visa_type = pickRandom(VISA_OPTIONS);
  const applicableImmigration = IMMIGRATION_FIELDS_BY_VISA[visa_type];
  const h4 = Math.random() < 0.5 ? applicableImmigration.h4 : undefined;
  const monthly_billable_hours = pickRandom([120, 140, 152, 160, 168, 176]);
  const bill_rate = randomInRange(85, 185, 0);
  const extraExpenseCount = pickRandom([0, 1, 2]);
  const immigration = emptyImmigrationForm();
  const fields = [...applicableImmigration.fields];
  if (h4) fields.push(h4.filing, h4.attorney, ...h4.ead);
  for (const key of fields) {
    immigration[feeFormKey(visa_type, key)] = randomTimedExpense({
      frequency: "one_time",
      amortize_over_months: key === "perm" || key === "i140" ? 36 : 12,
      paid_by:
        key === "h4" ? "employee" : key === "i140" ? "client" : "employer",
    });
  }
  const h1TransferPremiumEnabled =
    applicableImmigration.premiumField && Math.random() < 0.5 ? "yes" : "no";
  if (applicableImmigration.premiumField && h1TransferPremiumEnabled === "yes") {
    immigration[applicableImmigration.premiumField] = randomTimedExpense({
      frequency: "one_time",
      amortize_over_months: 12,
      paid_by: "employer",
    });
  }
  if (h4) {
    immigration[h4.additional] = Array.from({ length: pickRandom([0, 0, 1]) }, (_, index) => ({
      ...randomTimedExpense({
        amount: 470,
        frequency: "one_time",
        paid_by: "employee",
      }),
      label: `Dependent ${index + 1}`,
    }));
  }

  const defaults = createDefaultFormValues();
  if (h4) defaults[h4.enabled] = true;
  return {
    ...defaults,
    calculation_mode,
    pay_type,
    employee_id: `EMP-${Math.floor(randomInRange(100, 999, 0))}`,
    currency: "USD",
    annual_salary:
      pay_type === "salaried" && calculation_mode !== "client_rate"
        ? randomInRange(90000, 180000, 0)
        : current.annual_salary,
    hourly_pay_rate:
      pay_type === "hourly" && calculation_mode !== "client_rate"
        ? randomInRange(45, 95, 0)
        : current.hourly_pay_rate,
    monthly_paid_hours:
      pay_type === "hourly"
        ? pickRandom([
            monthly_billable_hours,
            monthly_billable_hours,
            Math.max(80, monthly_billable_hours - 16),
            monthly_billable_hours + 8,
          ])
        : current.monthly_paid_hours,
    bill_rate: calculation_mode === "employee_pay" ? current.bill_rate : bill_rate,
    monthly_billable_hours,
    net_term_days: 0,
    annual_interest_rate: 7.6,
    visa_type,
    h1b_premium_enabled: h1TransferPremiumEnabled,
    h1_transfer_premium_enabled: h1TransferPremiumEnabled,
    monthly_insurance: randomInRange(0, 1200, 0),
    workers_comp_per_hour: randomInRange(0, 0.8, 2),
    pto_per_hour: randomInRange(0, 2.5, 2),
    retirement_per_hour: randomInRange(0, 3, 2),
    admin_per_hour: randomInRange(0.25, 1.25, 2),
    visa_expense_per_hour: randomInRange(0, 1.5, 2),
    recruiter_percentage: randomInRange(0, 8, 1),
    sales_percentage: randomInRange(0, 8, 1),
    vms_percentage: randomInRange(0, 5, 1),
    health: {
      general: {
        ...defaults.health.general,
        monthly_amount: randomInRange(200, 800, 0),
        paid_by: "employer",
        payers: ["employer"],
      },
      dental: emptyHealthBenefit({
        monthly_amount: randomInRange(0, 80, 0),
        paid_by: pickRandom(["employer", "employee"] as const),
      }),
      eye: emptyHealthBenefit({
        monthly_amount: randomInRange(0, 40, 0),
        paid_by: pickRandom(["employer", "employee"] as const),
      }),
    },
    immigration,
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

function toHealthBenefit(benefit: HealthBenefitForm): HealthBenefitInput | null {
  const monthlyAmount = finiteNumber(benefit.monthly_amount);
  const perDependent = finiteNumber(benefit.per_dependent_monthly);
  if (!monthlyAmount && !perDependent) return null;
  const payers = benefit.payers?.length ? benefit.payers : [benefit.paid_by];
  return {
    monthly_amount: monthlyAmount,
    per_dependent_monthly: perDependent,
    paid_by: payers[0] ?? benefit.paid_by,
    employer_percentage: 100,
    ...(payers.length > 1
      ? {
          allocations: payers.map((payer) => ({
            payer,
            percentage: finiteNumber(benefit.payer_percentages?.[payer]),
          })),
        }
      : {}),
  };
}

function activeImmigrationFields(values: CalculatorFormValues) {
  const applicable = IMMIGRATION_FIELDS_BY_VISA[values.visa_type];
  const h4 = applicable.h4 && values[applicable.h4.enabled] ? applicable.h4 : undefined;
  const fields = [...applicable.fields];
  const premium = values.visa_type === "H1B"
    ? values.h1b_premium_enabled : values.h1_transfer_premium_enabled;
  if (applicable.premiumField && premium === "yes") fields.push(applicable.premiumField);
  if (h4) {
    fields.push(h4.filing, h4.attorney, ...h4.ead);
    if (values[h4.children] > 0) fields.push("h4_per_child");
  }
  if (values.green_card_enabled && SPONSORSHIP_STATUSES.includes(values.visa_type)) {
    fields.push("perm", "i140");
  }
  return { fields, h4, premiumField: applicable.premiumField };
}

function toImmigrationPayload(
  values: CalculatorFormValues,
): MarginCalculateRequest["immigration"] {
  const applicable = activeImmigrationFields(values);
  const { fields } = applicable;
  const immigration: MarginCalculateRequest["immigration"] = {
    additional_h4s: [],
    green_card_enabled: fields.includes("perm"),
  };
  if (immigration.green_card_enabled && values.attorney_state) {
    const state = values.attorney_state;
    immigration.attorney_state = state;
    immigration.attorney_fees_by_state = { [state]: values.attorney_fees_by_state[state] };
  }
  for (const key of fields) {
    immigration[key] = toImmigrationExpense(values.immigration[feeFormKey(values.visa_type, key)]);
  }
  if (applicable.premiumField) {
    immigration.premium_enabled = fields.includes(applicable.premiumField);
  }
  if (applicable.h4) {
    immigration.h4_children = finiteNumber(values[applicable.h4.children]);
    const listKey = values.visa_type === "H1 Transfer" ? "h1_transfer_additional_h4s" : "additional_h4s";
    immigration[listKey] = values.immigration[applicable.h4.additional].flatMap((item) => {
      const mapped = toImmigrationExpense(item, item.label.trim() || undefined);
      return mapped ? [mapped] : [];
    });
  }
  return immigration;
}

export function payerAllocationMessage(
  item: Pick<PayerSplitForm, "payers" | "payer_percentages">,
): string | null {
  const payers = item.payers ?? [];
  if (payers.length === 0) return "Select at least one payer.";
  if (payers.length === 1) return null;
  const percentages = payers.map((payer) =>
    finiteNumber(item.payer_percentages?.[payer]),
  );
  if (percentages.some((value) => value <= 0 || value > 100)) {
    return "Enter a percentage greater than 0 and no more than 100 for each selected payer.";
  }
  const total = percentages.reduce((sum, value) => sum + value, 0);
  if (Math.abs(total - 100) > 0.01) {
    return "Payment allocation must total 100%.";
  }
  return null;
}

export function immigrationAllocationError(
  values: CalculatorFormValues,
): string | null {
  const applicable = activeImmigrationFields(values);
  const items = applicable.fields.map((key) => values.immigration[feeFormKey(values.visa_type, key)]);
  if (applicable.h4) {
    items.push(...values.immigration[applicable.h4.additional]);
  }
  for (const item of items) {
    if (item.amount < 0 || (item.frequency === "one_time" && item.amortize_over_months < 0)) {
      return "Immigration amounts and amortization months cannot be negative.";
    }
    if (finiteNumber(item.amount) <= 0) continue;
    const message = payerAllocationMessage(item);
    if (message) return message;
  }
  for (const item of values.additional_expenses) {
    if (finiteNumber(item.amount) <= 0) continue;
    const message = payerAllocationMessage(item);
    if (message) return message;
  }
  for (const benefit of [values.health.general, values.health.dental, values.health.eye]) {
    const total =
      finiteNumber(benefit.monthly_amount) +
      finiteNumber(values.dependent_count) * finiteNumber(benefit.per_dependent_monthly);
    if (total <= 0) continue;
    const message = payerAllocationMessage(benefit);
    if (message) return message;
  }
  return null;
}

function toImmigrationExpense(
  item: TimedExpenseForm,
  label?: string,
): ImmigrationExpenseInput | null {
  const amount = finiteNumber(item.amount);
  if (amount <= 0) return null;
  const months = Math.round(finiteNumber(item.amortize_over_months));
  const payers = item.payers?.length ? item.payers : [item.paid_by];
  return {
    amount,
    frequency: item.frequency,
    ...(item.frequency === "one_time" && months > 0
      ? { amortize_over_months: months }
      : {}),
    paid_by: payers[0] ?? item.paid_by,
    ...(payers.length > 1
      ? {
          allocations: payers.map((payer) => ({
            payer,
            percentage: finiteNumber(item.payer_percentages?.[payer]),
          })),
        }
      : {}),
    ...(label ? { label } : {}),
  };
}

export function toApiRequest(
  values: CalculatorFormValues,
  targetMarginPercentage?: number | null,
  payrollRates?: PayrollRateOverride | null,
): MarginCalculateRequest {
  const compensation =
    values.pay_type === "salaried"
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

  const solvePay = values.calculation_mode === "client_rate";
  const solveRate = values.calculation_mode === "employee_pay";
  const target =
    targetMarginPercentage === null
      ? undefined
      : targetMarginPercentage ??
        (solvePay || solveRate || values.calculation_mode === "both"
          ? values.target_margin_percentage
          : undefined);
  const plan = values.retirement;
  return {
    ...(solvePay
      ? {
          solve_for: "pay" as const,
          pay_type: values.pay_type,
          ...(values.pay_type === "hourly" ? { monthly_paid_hours: finiteNumber(values.monthly_paid_hours) } : {}),
        }
      : { compensation }),
    ...(solveRate ? { solve_for: "bill_rate" as const, include_budget_offer: true } : {}),
    retirement: {
      ...plan,
      matching_enabled: plan.contribution_enabled && plan.matching_enabled,
      contribution_percentage: finiteNumber(plan.contribution_percentage),
      match_percentage: finiteNumber(plan.match_percentage),
      match_limit_percentage: finiteNumber(plan.match_limit_percentage),
    },
    billing: {
      ...(!solveRate ? { bill_rate: finiteNumber(values.bill_rate) } : {}),
      monthly_billable_hours: finiteNumber(values.monthly_billable_hours),
      net_term_days: Math.max(
        0,
        Math.round(finiteNumber(values.net_term_days)),
      ),
      annual_interest_rate: Math.max(
        0,
        finiteNumber(values.annual_interest_rate),
      ),
    },
    employment: { visa_type: values.visa_type },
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
      dependent_count: finiteNumber(values.dependent_count),
      general: toHealthBenefit(values.health.general),
      dental: toHealthBenefit(values.health.dental),
      eye: toHealthBenefit(values.health.eye),
    },
    ...(typeof target === "number"
      ? { target_margin_percentage: target }
      : {}),
    ...(payrollRates ? { payroll_rates: payrollRates } : {}),
    immigration: toImmigrationPayload(values),
    additional_expenses: values.additional_expenses.flatMap((item) => {
      const amount = finiteNumber(item.amount);
      const name = item.name.trim();
      const category = item.category.trim();
      if (amount <= 0 || (!name && !category)) return [];
      const months = Math.round(finiteNumber(item.amortize_over_months));
      const payers = item.payers?.length ? item.payers : [item.paid_by];
      return [
        {
          category: category || "general",
          name: name || category,
          amount,
          frequency: item.frequency,
          ...(item.frequency === "one_time" && months > 0
            ? { amortize_over_months: months }
            : {}),
          paid_by: payers[0] ?? item.paid_by,
          ...(payers.length > 1
            ? {
                allocations: payers.map((payer) => ({
                  payer,
                  percentage: finiteNumber(item.payer_percentages?.[payer]),
                })),
              }
            : {}),
        },
      ];
    }),
  };
}
