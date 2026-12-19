import type {
  CalculationMode,
  CalculatorFormValues,
  CostLine,
  HealthBenefitForm,
  PayerSplitForm,
  MarginCalculateResponse,
  MarginMetrics,
  PaidBy,
  PayType,
  PayrollRateOverride,
  TimedExpenseForm,
} from "@/lib/types";
import { formatCurrency, formatPercent } from "@/lib/utils";

export interface FormulaDetail {
  title: string;
  expression: string;
  steps?: string[];
  result: string;
  note?: string;
}

export interface FormulaContext {
  result: MarginMetrics;
  quote: MarginCalculateResponse;
  form: CalculatorFormValues | null;
  payroll: PayrollRateOverride | null;
  payType: PayType;
  mode: CalculationMode;
  currency: string;
}

const STANDARD_ANNUAL_HOURS = 2080;

function money(value: number | null | undefined, currency: string): string {
  return formatCurrency(value, currency);
}

function precise(value: number, digits = 4): string {
  if (!Number.isFinite(value)) return "—";
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  });
}

function rateMoney(value: number, currency: string, digits?: number): string {
  const resolvedDigits =
    digits ?? (Math.abs(value) > 0 && Math.abs(value) < 0.01 ? 4 : 2);
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: resolvedDigits,
      maximumFractionDigits: resolvedDigits,
    }).format(value);
  } catch {
    return money(value, "USD");
  }
}

function hoursLabel(hours: number): string {
  return precise(hours, 2);
}

function percentLabel(value: number): string {
  return `${precise(value, 4)}%`;
}

function financingFactor(result: MarginMetrics): number {
  const days = result.financing.net_term_days;
  const rate = result.financing.annual_interest_rate;
  if (days <= 0 || rate <= 0) return 0;
  return (rate / 100) * (days / 365);
}

function commissionRate(form: CalculatorFormValues | null): number {
  if (!form) return 0;
  return (
    (form.recruiter_percentage + form.sales_percentage + form.vms_percentage) / 100
  );
}

function employeeRate(form: CalculatorFormValues | null): number {
  if (!form?.retirement.contribution_enabled) return 0;
  return form.retirement.contribution_percentage / 100;
}

function employerMatchRate(form: CalculatorFormValues | null): number {
  if (!form?.retirement.contribution_enabled || !form.retirement.matching_enabled) {
    return 0;
  }
  const eligible = Math.min(
    employeeRate(form),
    form.retirement.match_limit_percentage / 100,
  );
  return eligible * (form.retirement.match_percentage / 100);
}

function monthlyFromFrequency(
  amount: number,
  frequency: string,
  amortizeOverMonths: number,
): number {
  if (frequency === "monthly") return amount;
  if (frequency === "annual") return amount / 12;
  return amount / (amortizeOverMonths || 1);
}

function healthTotal(
  benefit: HealthBenefitForm,
  dependentCount: number,
): number {
  return benefit.monthly_amount + dependentCount * benefit.per_dependent_monthly;
}

function immigrationItem(
  form: CalculatorFormValues,
  key: string,
): TimedExpenseForm | null {
  const immigration = form.immigration;
  if (key in immigration) {
    const value = immigration[key as keyof typeof immigration];
    if (value && !Array.isArray(value) && typeof value === "object") {
      return value as TimedExpenseForm;
    }
  }
  const additional = /^additional_h4_(\d+)$/.exec(key);
  if (additional) return immigration.additional_h4s[Number(additional[1])] ?? null;
  const transfer = /^h1_transfer_additional_h4_(\d+)$/.exec(key);
  if (transfer) {
    return immigration.h1_transfer_additional_h4s[Number(transfer[1])] ?? null;
  }
  return null;
}

function payerShare(
  monthly: number,
  item: PayerSplitForm,
  payer: PaidBy,
): { amount: number; expression: string } {
  const payers = item.payers?.length ? item.payers : [item.paid_by];
  if (payers.length > 1) {
    const percentage = item.payer_percentages?.[payer] ?? 0;
    return {
      amount: monthly * percentage / 100,
      expression: `${precise(monthly, 2)} × ${percentLabel(percentage)}`,
    };
  }
  return {
    amount: monthly,
    expression: precise(monthly, 2),
  };
}

export function revenueFormula(ctx: FormulaContext): FormulaDetail {
  const { result, currency } = ctx;
  const hours = result.monthly_billable_hours;
  return {
    title: "Revenue",
    expression: "Bill rate × monthly billable hours",
    steps: [
      `${money(result.bill_rate, currency)} × ${hoursLabel(hours)} = ${money(result.monthly.revenue, currency)}`,
      `Annual = monthly × 12 = ${money(result.annual.revenue, currency)}`,
    ],
    result: money(result.monthly.revenue, currency),
  };
}

export function totalCostFormula(ctx: FormulaContext): FormulaDetail {
  const { result, currency } = ctx;
  return {
    title: "Total cost",
    expression: "Gross pay + employer expenses + financing",
    steps: [
      `${money(result.monthly.gross_pay, currency)} + ${money(result.monthly.additional_expenses, currency)} = ${money(result.monthly.total_cost, currency)}`,
      `Annual = monthly × 12 = ${money(result.annual.total_cost, currency)}`,
    ],
    result: money(result.monthly.total_cost, currency),
  };
}

export function profitFormula(ctx: FormulaContext): FormulaDetail {
  const { result, currency } = ctx;
  return {
    title: result.monthly.profit < 0 ? "Loss" : "Profit",
    expression: "Revenue − total cost",
    steps: [
      `${money(result.monthly.revenue, currency)} − ${money(result.monthly.total_cost, currency)} = ${money(result.monthly.profit, currency)}`,
      `Annual = monthly × 12 = ${money(result.annual.profit, currency)}`,
    ],
    result: money(result.monthly.profit, currency),
  };
}

export function marginFormula(ctx: FormulaContext): FormulaDetail {
  const { result, currency } = ctx;
  const margin = result.monthly.margin_percentage;
  return {
    title: "Margin",
    expression: "Profit ÷ revenue × 100",
    steps: [
      `${money(result.monthly.profit, currency)} ÷ ${money(result.monthly.revenue, currency)} × 100 = ${formatPercent(margin)}`,
    ],
    result: formatPercent(margin),
    note: "Margin is the share of client revenue left after company cost.",
  };
}

export function hourlyEquivalentFormula(ctx: FormulaContext): FormulaDetail {
  const { result, currency, payType } = ctx;
  if (payType === "hourly") {
    const paid = result.monthly_paid_hours ?? 0;
    return {
      title: "Annual salary",
      expression: "Hourly pay × monthly paid hours × 12",
      steps: [
        `${money(result.hourly.standard_pay_cost, currency)} × ${hoursLabel(paid)} × 12 = ${money(result.annual.gross_pay, currency)}`,
      ],
      result: money(result.annual.gross_pay, currency),
    };
  }
  return {
    title: "Hourly equivalent",
    expression: `Annual salary ÷ ${STANDARD_ANNUAL_HOURS}`,
    steps: [
      `${money(result.annual.gross_pay, currency)} ÷ ${STANDARD_ANNUAL_HOURS} = ${money(result.hourly.standard_pay_cost, currency)}`,
    ],
    result: money(result.hourly.standard_pay_cost, currency),
  };
}

export function payFormula(ctx: FormulaContext): FormulaDetail {
  const { result, currency, payType, mode, form } = ctx;
  if (mode === "client_rate") {
    const target = form?.target_margin_percentage ?? result.monthly.margin_percentage ?? 0;
    const factor = financingFactor(result);
    return {
      title: payType === "hourly" ? "Maximum hourly pay" : "Maximum annual salary",
      expression:
        "Solve pay so profit ÷ revenue equals the target margin",
      steps: [
        `Revenue = ${money(result.bill_rate, currency)} × ${hoursLabel(result.monthly_billable_hours)} = ${money(result.monthly.revenue, currency)}`,
        `Target margin = ${percentLabel(target)}`,
        factor > 0
          ? `Financing factor = ${percentLabel(result.financing.annual_interest_rate)} × ${result.financing.net_term_days} ÷ 365 = ${precise(factor, 6)}`
          : "Financing factor = 0",
        `The calculator then picks the nearest cent whose reported margin is closest to the target.`,
      ],
      result:
        payType === "hourly"
          ? money(result.hourly.standard_pay_cost, currency)
          : money(result.annual.gross_pay, currency),
      note: "Pay is reduced until employer cost, financing, and the target profit fit inside client revenue.",
    };
  }
  if (payType === "hourly") {
    const paid = result.monthly_paid_hours ?? 0;
    return {
      title: "Hourly pay",
      expression: "Entered hourly rate",
      steps: [
        `Monthly gross = ${money(result.hourly.standard_pay_cost, currency)} × ${hoursLabel(paid)} = ${money(result.monthly.gross_pay, currency)}`,
      ],
      result: money(result.hourly.standard_pay_cost, currency),
    };
  }
  return {
    title: "Annual salary",
    expression: "Entered annual salary",
    steps: [
      `Monthly gross = ${money(result.annual.gross_pay, currency)} ÷ 12 = ${money(result.monthly.gross_pay, currency)}`,
    ],
    result: money(result.annual.gross_pay, currency),
  };
}

export function clientRateFormula(ctx: FormulaContext): FormulaDetail {
  const { result, currency, mode, form } = ctx;
  if (mode === "both" && form && form.calculation_mode === "both") {
    return {
      title: "Client hourly rate",
      expression: "Entered rate, or the rate that meets the target margin",
      steps: [
        `Revenue = ${money(result.bill_rate, currency)} × ${hoursLabel(result.monthly_billable_hours)} = ${money(result.monthly.revenue, currency)}`,
        "If the target margin is edited, the rate is solved so profit ÷ revenue equals that target.",
      ],
      result: money(result.bill_rate, currency),
    };
  }
  if (mode === "employee_pay" || mode === "both") {
    const target = form?.target_margin_percentage ?? result.monthly.margin_percentage ?? 0;
    const factor = financingFactor(result);
    const commissions = commissionRate(form);
    return {
      title: "Client hourly rate",
      expression:
        "Revenue = (1 + financing factor) × non-commission cost ÷ (1 − target margin − financed commission rate)",
      steps: [
        `Target margin = ${percentLabel(target)}`,
        `Commission rate = ${percentLabel(commissions * 100)}`,
        factor > 0
          ? `Financing factor = ${precise(factor, 6)}`
          : "Financing factor = 0",
        `Bill rate = revenue ÷ ${hoursLabel(result.monthly_billable_hours)} = ${money(result.bill_rate, currency)}`,
        "The nearest cent whose reported margin is closest to the target is used.",
      ],
      result: money(result.bill_rate, currency),
    };
  }
  return {
    title: "Client hourly rate",
    expression: "Entered client billing rate",
    steps: [
      `Revenue = ${money(result.bill_rate, currency)} × ${hoursLabel(result.monthly_billable_hours)} = ${money(result.monthly.revenue, currency)}`,
    ],
    result: money(result.bill_rate, currency),
  };
}

export function breakEvenFormula(ctx: FormulaContext): FormulaDetail {
  const { result, currency, form } = ctx;
  const hours = result.monthly_billable_hours;
  const factor = financingFactor(result);
  const commissions = commissionRate(form);
  const commissionMonthly =
    result.monthly.expense_breakdown.recruiter +
    result.monthly.expense_breakdown.sales +
    result.monthly.expense_breakdown.vms;
  const costBeforeFinancing = result.monthly.total_cost - result.monthly.expense_breakdown.financing;
  const nonCommissionMonthly = costBeforeFinancing - commissionMonthly;
  const nonCommissionPerHour = hours > 0 ? nonCommissionMonthly / hours : 0;
  return {
    title: "Break-even rate",
    expression:
      "Non-commission cost/hr × (1 + financing factor) ÷ (1 − commission rate × (1 + financing factor))",
    steps: [
      `Non-commission cost = ${money(costBeforeFinancing, currency)} − ${money(commissionMonthly, currency)} = ${money(nonCommissionMonthly, currency)}`,
      `Non-commission cost/hr = ${money(nonCommissionMonthly, currency)} ÷ ${hoursLabel(hours)} = ${rateMoney(nonCommissionPerHour, currency)}`,
      `Commission rate = ${percentLabel(commissions * 100)}`,
      factor > 0
        ? `Financing factor = ${precise(factor, 6)}`
        : "Financing factor = 0",
    ],
    result: money(result.break_even.hourly_billing_rate, currency),
    note: "This is the billing rate that covers cost with no profit.",
  };
}

export function grossPayFormula(ctx: FormulaContext): FormulaDetail {
  const { result, currency, payType } = ctx;
  if (payType === "hourly") {
    const paid = result.monthly_paid_hours ?? 0;
    return {
      title: "Gross pay",
      expression: "Hourly pay × monthly paid hours",
      steps: [
        `${money(result.hourly.standard_pay_cost, currency)} × ${hoursLabel(paid)} = ${money(result.monthly.gross_pay, currency)}`,
        `Effective pay/hr = monthly gross ÷ billable hours = ${money(result.hourly.effective_pay_cost, currency)}`,
        `Annual = monthly × 12 = ${money(result.annual.gross_pay, currency)}`,
      ],
      result: money(result.monthly.gross_pay, currency),
    };
  }
  return {
    title: "Gross pay",
    expression: "Annual salary ÷ 12",
    steps: [
      `${money(result.annual.gross_pay, currency)} ÷ 12 = ${money(result.monthly.gross_pay, currency)}`,
      `Effective pay/hr = monthly gross ÷ billable hours = ${money(result.hourly.effective_pay_cost, currency)}`,
      `Annual = monthly × 12 = ${money(result.annual.gross_pay, currency)}`,
    ],
    result: money(result.monthly.gross_pay, currency),
  };
}

export function financingFormula(ctx: FormulaContext): FormulaDetail {
  const { result, currency } = ctx;
  const factor = financingFactor(result);
  const before = result.monthly.total_cost - result.financing.monthly_cost;
  return {
    title: "Financing cost",
    expression: "Cost before financing × annual interest × net term days ÷ 365",
    steps: [
      `Financing factor = ${percentLabel(result.financing.annual_interest_rate)} × ${result.financing.net_term_days} ÷ 365 = ${precise(factor, 6)}`,
      `${money(before, currency)} × ${precise(factor, 6)} = ${money(result.financing.monthly_cost, currency)}`,
      `Annual = monthly × 12 = ${money(result.financing.annual_cost, currency)}`,
    ],
    result: money(result.financing.monthly_cost, currency),
    note: "Financing is zero when net term or interest is zero.",
  };
}

export function employerCostsFormula(
  ctx: FormulaContext,
  monthly: number,
): FormulaDetail {
  const { result, currency } = ctx;
  const hours = result.monthly_billable_hours;
  return {
    title: "Employer costs",
    expression: "Sum of employer cost lines, excluding gross pay",
    steps: [
      `Monthly = ${money(monthly, currency)}`,
      hours > 0
        ? `Hourly = monthly ÷ billable hours = ${money(monthly / hours, currency)}`
        : "Hourly is blank when billable hours are zero.",
      `Annual = monthly × 12 = ${money(monthly * 12, currency)}`,
    ],
    result: money(monthly, currency),
  };
}

export function groupTotalFormula(
  ctx: FormulaContext,
  label: string,
  monthly: number,
): FormulaDetail {
  const { result, currency } = ctx;
  const hours = result.monthly_billable_hours;
  return {
    title: `${label} total`,
    expression: "Sum of the lines in this group",
    steps: [
      `Monthly = ${money(monthly, currency)}`,
      hours > 0
        ? `Hourly = monthly ÷ ${hoursLabel(hours)} = ${money(monthly / hours, currency)}`
        : "Hourly is blank when billable hours are zero.",
      `Annual = monthly × 12 = ${money(monthly * 12, currency)}`,
    ],
    result: money(monthly, currency),
  };
}

export function whoPaysFormula(
  ctx: FormulaContext,
  label: string,
  employer: number,
  employee: number,
  client: number,
): FormulaDetail {
  const { currency } = ctx;
  return {
    title: label,
    expression: "Monthly amounts grouped by who pays them",
    steps: [
      `Employer ${money(employer, currency)} + employee ${money(employee, currency)} + client ${money(client, currency)}`,
    ],
    result: money(employer, currency),
    note: "Only the employer share increases company cost.",
  };
}

export function employerTotalFormula(ctx: FormulaContext): FormulaDetail {
  const supplemental = ctx.result.monthly.supplemental_expense_breakdown;
  const { currency } = ctx;
  return {
    title: "Employer total",
    expression: "Health + immigration + 401(k) + other employer amounts",
    steps: [
      `${money(supplemental.health.employer, currency)} + ${money(supplemental.immigration.employer, currency)} + ${money(supplemental.retirement.employer, currency)} + ${money(supplemental.additional.employer, currency)} = ${money(supplemental.employer_monthly_total, currency)}`,
    ],
    result: money(supplemental.employer_monthly_total, currency),
  };
}

export function budgetOfferFormula(ctx: FormulaContext): FormulaDetail {
  const offer = ctx.quote.budget_offer;
  const { currency, payType, quote } = ctx;
  const requested =
    payType === "hourly" ? quote.hourly.standard_pay_cost : quote.annual.gross_pay;
  if (!offer) {
    return {
      title: "Budget offer",
      expression: "Requested pay is treated as the total budget",
      result: "No positive offer",
      note: "Expenses and target profit leave no room for pay.",
    };
  }
  const expenses = offer.annual.total_cost - offer.annual.gross_pay;
  return {
    title: payType === "hourly" ? "Hourly pay you can offer" : "Annual salary you can offer",
    expression: "Budget − employer expenses − company profit",
    steps: [
      `Requested budget = ${money(requested, currency)}${payType === "hourly" ? "/hour" : "/year"}`,
      `Annual budget ${money(offer.annual.revenue, currency)} − expenses ${money(expenses, currency)} − profit ${money(offer.annual.profit, currency)} = ${money(offer.annual.gross_pay, currency)}`,
    ],
    result:
      payType === "hourly"
        ? money(offer.hourly.standard_pay_cost, currency)
        : money(offer.annual.gross_pay, currency),
  };
}

export function fullRequestRateFormula(ctx: FormulaContext): FormulaDetail {
  return {
    ...clientRateFormula({ ...ctx, result: ctx.quote, mode: "employee_pay" }),
    title: "Client rate to pay the full request",
  };
}

function periodSteps(
  monthly: number,
  hours: number,
  currency: string,
): string[] {
  return [
    hours > 0
      ? `Hourly = ${money(monthly, currency)} ÷ ${hoursLabel(hours)} = ${money(monthly / hours, currency)}`
      : "Hourly is blank when billable hours are zero.",
    `Annual = ${money(monthly, currency)} × 12 = ${money(monthly * 12, currency)}`,
  ];
}

export function costLineFormula(
  ctx: FormulaContext,
  line: CostLine,
): FormulaDetail {
  const { result, form, payroll, currency } = ctx;
  const hours = result.monthly_billable_hours;
  const effective = hours > 0 ? result.monthly.gross_pay / hours : 0;
  const ficaRate = payroll?.fica_rate;
  const steps: string[] = [];
  let expression = "Monthly amount from the placement inputs";

  switch (line.key) {
    case "fica":
      expression = "Effective pay/hr × FICA rate × billable hours";
      steps.push(
        `Effective pay/hr = ${money(result.monthly.gross_pay, currency)} ÷ ${hoursLabel(hours)} = ${rateMoney(effective, currency, 4)}`,
      );
      if (ficaRate != null) {
        steps.push(
          `${rateMoney(effective, currency, 4)} × ${percentLabel(ficaRate * 100)} × ${hoursLabel(hours)} = ${money(line.monthly, currency)}`,
        );
      }
      break;
    case "futa":
      expression = "FUTA rate × billable hours";
      if (payroll) {
        steps.push(
          `${rateMoney(payroll.futa_per_hour, currency)} × ${hoursLabel(hours)} = ${money(line.monthly, currency)}`,
        );
      }
      break;
    case "suta":
      expression = "SUTA rate × billable hours";
      if (payroll) {
        steps.push(
          `${rateMoney(payroll.suta_per_hour, currency)} × ${hoursLabel(hours)} = ${money(line.monthly, currency)}`,
        );
      }
      break;
    case "workers_comp":
      expression = "Workers comp rate × billable hours";
      if (form) {
        steps.push(
          `${rateMoney(form.workers_comp_per_hour, currency)} × ${hoursLabel(hours)} = ${money(line.monthly, currency)}`,
        );
      }
      break;
    case "pto":
      expression = "PTO rate × billable hours";
      if (form) {
        steps.push(
          `${rateMoney(form.pto_per_hour, currency)} × ${hoursLabel(hours)} = ${money(line.monthly, currency)}`,
        );
      }
      break;
    case "admin":
      expression = "Administration rate × billable hours";
      if (form) {
        steps.push(
          `${rateMoney(form.admin_per_hour, currency)} × ${hoursLabel(hours)} = ${money(line.monthly, currency)}`,
        );
      }
      break;
    case "visa":
      expression = "Visa expense rate × billable hours";
      if (form) {
        steps.push(
          `${rateMoney(form.visa_expense_per_hour, currency)} × ${hoursLabel(hours)} = ${money(line.monthly, currency)}`,
        );
      }
      break;
    case "insurance":
      expression = "Other insurance monthly amount";
      steps.push(`Monthly = ${money(line.monthly, currency)}`);
      break;
    case "retirement":
      expression = "Fixed retirement rate × billable hours";
      if (form) {
        steps.push(
          `${rateMoney(form.retirement_per_hour, currency)} × ${hoursLabel(hours)} = ${money(line.monthly, currency)}`,
        );
      }
      break;
    case "employer_match":
      expression = "Monthly gross pay × employer match rate";
      steps.push(
        `${money(result.monthly.gross_pay, currency)} × ${percentLabel(employerMatchRate(form) * 100)} = ${money(line.monthly, currency)}`,
      );
      break;
    case "employee_401k":
      expression = "Monthly gross pay × employee contribution rate";
      steps.push(
        `${money(result.monthly.gross_pay, currency)} × ${percentLabel(employeeRate(form) * 100)} = ${money(line.monthly, currency)}`,
      );
      break;
    case "recruiter":
      expression = "Bill rate × recruiter % × billable hours";
      if (form) {
        steps.push(
          `${money(result.bill_rate, currency)} × ${percentLabel(form.recruiter_percentage)} × ${hoursLabel(hours)} = ${money(line.monthly, currency)}`,
        );
      }
      break;
    case "sales":
      expression = "Bill rate × sales % × billable hours";
      if (form) {
        steps.push(
          `${money(result.bill_rate, currency)} × ${percentLabel(form.sales_percentage)} × ${hoursLabel(hours)} = ${money(line.monthly, currency)}`,
        );
      }
      break;
    case "vms":
      expression = "Bill rate × VMS % × billable hours";
      if (form) {
        steps.push(
          `${money(result.bill_rate, currency)} × ${percentLabel(form.vms_percentage)} × ${hoursLabel(hours)} = ${money(line.monthly, currency)}`,
        );
      }
      break;
    case "financing":
      return financingFormula(ctx);
    default:
      if (line.key.startsWith("health_") || line.key.startsWith("dental_") || line.key.startsWith("vision_")) {
        const plan = line.key.startsWith("dental_")
          ? "dental"
          : line.key.startsWith("vision_")
            ? "eye"
            : "general";
        const payer = line.payer;
        const benefit = form?.health[plan];
        expression = "(Base premium + dependents × per-dependent premium) × payer share";
        if (benefit && form) {
          const total = healthTotal(benefit, form.dependent_count);
          steps.push(
            `${money(benefit.monthly_amount, currency)} + ${form.dependent_count} × ${money(benefit.per_dependent_monthly, currency)} = ${money(total, currency)}`,
          );
          const share = payerShare(total, benefit, payer);
          if ((benefit.payers?.length ?? 1) > 1) {
            steps.push(
              `${share.expression} = ${money(line.monthly, currency)}`,
            );
          } else {
            steps.push(`${payer} pays the full ${money(total, currency)}`);
          }
        }
      } else if (line.group === "immigration" && form) {
        const rawKey = line.key.replace(/_(employer|employee|client)$/, "");
        const item = immigrationItem(form, rawKey);
        expression = "Fee converted to a monthly amount, then split by payer";
        if (rawKey === "h4_per_child") {
          const fee = form.immigration.h4_per_child;
          const monthly = monthlyFromFrequency(
            fee.amount * form.h4_children,
            fee.frequency,
            fee.amortize_over_months,
          );
          steps.push(
            `${form.h4_children} × ${money(fee.amount, currency)} converted to ${money(monthly, currency)} / month`,
          );
        } else if (rawKey === "green_card_attorney") {
          const schedule = form.attorney_fees_by_state[form.attorney_state];
          if (schedule) {
            const total = schedule.perm + schedule.i140;
            const monthly = monthlyFromFrequency(total, "one_time", schedule.amortize_over_months);
            steps.push(
              `(${money(schedule.perm, currency)} + ${money(schedule.i140, currency)}) ÷ ${schedule.amortize_over_months} = ${money(monthly, currency)}`,
            );
          }
        } else if (item) {
          const monthly = monthlyFromFrequency(
            item.amount,
            item.frequency,
            item.amortize_over_months,
          );
          if (item.frequency === "monthly") {
            steps.push(`Monthly fee = ${money(item.amount, currency)}`);
          } else if (item.frequency === "annual") {
            steps.push(`${money(item.amount, currency)} ÷ 12 = ${money(monthly, currency)}`);
          } else {
            steps.push(
              `${money(item.amount, currency)} ÷ ${item.amortize_over_months || 1} = ${money(monthly, currency)}`,
            );
          }
          const share = payerShare(monthly, item, line.payer);
          steps.push(`${share.expression} = ${money(line.monthly, currency)}`);
        }
      } else if (line.group === "other" && form) {
        const match = /^other_(\d+)_/.exec(line.key);
        const item = match ? form.additional_expenses[Number(match[1])] : undefined;
        expression = "Expense converted to a monthly amount";
        if (item) {
          const monthly = monthlyFromFrequency(
            item.amount,
            item.frequency,
            item.amortize_over_months,
          );
          if (item.frequency === "monthly") {
            steps.push(`Monthly = ${money(item.amount, currency)}`);
          } else if (item.frequency === "annual") {
            steps.push(`${money(item.amount, currency)} ÷ 12 = ${money(monthly, currency)}`);
          } else {
            steps.push(
              `${money(item.amount, currency)} ÷ ${item.amortize_over_months || 1} = ${money(monthly, currency)}`,
            );
          }
          const share = payerShare(monthly, item, line.payer);
          if ((item.payers?.length ?? 1) > 1) {
            steps.push(`${share.expression} = ${money(line.monthly, currency)}`);
          }
        }
      } else {
        steps.push(`Monthly = ${money(line.monthly, currency)}`);
      }
  }

  if (steps.length === 0) {
    steps.push(`Monthly = ${money(line.monthly, currency)}`);
  }
  steps.push(...periodSteps(line.monthly, hours, currency));

  return {
    title: line.label,
    expression,
    steps,
    result: money(line.monthly, currency),
    note:
      line.payer === "employer"
        ? undefined
        : "This amount is paid by the employee or client and does not increase company cost.",
  };
}

export function billingLineFormula(ctx: FormulaContext): FormulaDetail {
  const detail = revenueFormula(ctx);
  return {
    ...detail,
    title: "Client billing",
    steps: [
      `Hourly = bill rate = ${money(ctx.result.bill_rate, ctx.currency)}`,
      ...(detail.steps ?? []),
    ],
  };
}

export function targetMarginFormula(): FormulaDetail {
  return {
    title: "Target profit margin",
    expression: "Profit ÷ revenue × 100",
    steps: [
      "This is the share of client revenue kept as profit.",
      "In Client Rate and Employee Pay, pay or the billing rate is solved to meet this target.",
      "In Both Known, editing this target updates the client billing rate.",
    ],
    result: "Percent of client revenue",
  };
}
