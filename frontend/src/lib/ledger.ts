import type { CostLine, MarginMetrics, SupplementalExpenseBreakdown } from "@/lib/types";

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
