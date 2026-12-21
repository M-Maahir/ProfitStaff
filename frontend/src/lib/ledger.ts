import type { CostLine, MarginMetrics, PayType, SupplementalExpenseBreakdown } from "@/lib/types";
import { formatCurrency, formatPercent } from "@/lib/utils";

export const COST_GROUPS: { key: string; label: string }[] = [
  { key: "immigration", label: "Immigration" },
  { key: "benefits", label: "Benefits and insurance" },
  { key: "payroll", label: "Payroll taxes" },
  { key: "employment", label: "Employment costs" },
  { key: "retirement", label: "Retirement" },
  { key: "commission", label: "Commissions" },
  { key: "other", label: "Other expenses" },
  { key: "financing", label: "Financing" },
];

export const PAYER_ROWS: {
  key: keyof Pick<SupplementalExpenseBreakdown, "health" | "immigration" | "retirement" | "additional">;
  label: string;
}[] = [
  { key: "health", label: "Health" },
  { key: "immigration", label: "Immigration" },
  { key: "retirement", label: "401(k)" },
  { key: "additional", label: "Other Expenses" },
];

export function ledgerLines(result: MarginMetrics): CostLine[] {
  if (result.cost_lines?.length) return result.cost_lines;
  const breakdown = result.monthly.expense_breakdown;
  const hours = result.monthly_billable_hours;
  const entries: [string, string, string, number][] = [
    ["fica", "FICA", "payroll", breakdown.fica],
    ["futa", "FUTA", "payroll", breakdown.futa],
    ["suta", "SUTA", "payroll", breakdown.suta],
    ["workers_comp", "Workers Comp", "employment", breakdown.workers_comp],
    ["pto", "PTO", "employment", breakdown.pto],
    ["admin", "Administration", "employment", breakdown.admin],
    ["visa", "Visa (Hourly)", "employment", breakdown.visa],
    ["insurance", "Other Insurance", "benefits", breakdown.insurance],
    ["health", "Health", "benefits", breakdown.health],
    ["immigration", "Immigration", "immigration", breakdown.immigration],
    ["retirement", "Fixed retirement cost", "retirement", breakdown.retirement],
    ["employer_match", "401(k) Match", "retirement", breakdown.employer_match],
    ["recruiter", "Recruiter", "commission", breakdown.recruiter],
    ["sales", "Sales", "commission", breakdown.sales],
    ["vms", "VMS", "commission", breakdown.vms],
    ["other", "Other", "other", breakdown.other],
    ["financing", "Financing Cost", "financing", breakdown.financing],
  ];
  return entries.flatMap(([key, label, group, monthly]) => {
    if (!monthly) return [];
    return [{
      key,
      label,
      group,
      payer: "employer" as const,
      monthly,
      annual: monthly * 12,
      hourly: hours > 0 ? monthly / hours : null,
    }];
  });
}

export function ledgerBreakdown(result: MarginMetrics, payType: PayType) {
  const lines = ledgerLines(result);
  const employer = lines.filter((line) => line.payer === "employer");
  const groups = COST_GROUPS.flatMap(({ key, label }) => {
    const items = employer.filter((line) => line.group === key);
    if (!items.length) return [];
    return [{ key, label, lines: items, monthly: items.reduce((sum, line) => sum + line.monthly, 0) }];
  });
  const outsideLines = lines.filter((line) => line.payer !== "employer").map((line) => ({
    ...line,
    label: `${line.label} · ${line.payer === "employee" ? "Employee" : "Client"}`,
  }));
  return {
    groups,
    outsideLines,
    hours: result.monthly_billable_hours,
    employerMonthly: employer.reduce((sum, line) => sum + line.monthly, 0),
    payLabel: payType === "hourly" ? "Hourly pay" : "Standard hourly equivalent",
    profitLabel: result.monthly.profit < 0 ? "Loss" : "Profit",
  };
}

export function ledgerText(result: MarginMetrics, payType: PayType): string {
  const { groups, outsideLines, hours, employerMonthly, payLabel, profitLabel } = ledgerBreakdown(result, payType);
  const { hourly, monthly, annual } = result;
  const money = (value: number | null) => formatCurrency(value, result.currency || "USD");
  const headings = ["Item", "Hourly", "Monthly", "Annual"];
  const rows = [
    ["Money ledger"],
    ["Break-even rate", `${money(result.break_even.hourly_billing_rate)}/hr`],
    [],
    headings,
    ["Income"],
    ["Client billing", money(result.bill_rate), money(monthly.revenue), money(annual.revenue)],
  ];
  function addLine(line: CostLine) {
    // Keep user-entered labels in one text cell when pasted into a spreadsheet.
    const label = line.label.replace(/[\t\r\n]+/g, " ").trim().replace(/^[=+@\-"]/, "'$&");
    rows.push([label, money(line.hourly), money(line.monthly), money(line.annual)]);
  }
  function addTotal(label: string, amount: number) {
    rows.push([label, money(hours > 0 ? amount / hours : null), money(amount), money(amount * 12)]);
  }
  for (const group of groups) {
    rows.push([group.label]);
    group.lines.forEach(addLine);
    if (group.lines.length > 1) addTotal(`${group.label} total`, group.monthly);
  }
  addTotal("Employer costs", employerMonthly);
  rows.push(
    ["Pay"],
    ["Gross pay", money(hourly.effective_pay_cost), money(monthly.gross_pay), money(annual.gross_pay)],
    [payLabel, money(hourly.standard_pay_cost), money(monthly.gross_pay), money(annual.gross_pay)],
    ["Result"],
    ["Total company cost", money(hourly.total_cost), money(monthly.total_cost), money(annual.total_cost)],
    [profitLabel, money(hourly.profit), money(monthly.profit), money(annual.profit)],
    ["Margin", "", formatPercent(monthly.margin_percentage)],
  );
  if (outsideLines.length) {
    rows.push([], ["Paid by the employee or client"], headings);
    outsideLines.forEach(addLine);
  }
  return rows.map((row) => row.join("\t")).join("\n");
}
