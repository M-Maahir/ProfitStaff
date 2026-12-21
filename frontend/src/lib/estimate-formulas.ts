import * as formulas from "@/lib/formulas";
import { COST_GROUPS, ledgerLines, PAYER_ROWS } from "@/lib/ledger";
import { formatPercent } from "@/lib/utils";

export interface FormulaSection {
  title: string;
  items: formulas.FormulaDetail[];
}

export function estimateFormulas(ctx: formulas.FormulaContext, fullRequest: boolean): FormulaSection[] {
  const { quote, mode, form } = ctx;
  const offer = mode === "employee_pay" && quote.budget_offer && !fullRequest;
  const result = offer ? ctx.result : quote;
  const current = { ...ctx, result };
  const sections: FormulaSection[] = [];
  const lines = ledgerLines(result);
  const employer = lines.filter((line) => line.payer === "employer");
  const other = lines.filter((line) => line.payer !== "employer");

  if (offer) {
    sections.push({
      title: "Offer comparison",
      items: [
        formulas.budgetOfferFormula(current),
        formulas.budgetRateFormula(current),
        formulas.fullRequestRateFormula(current),
      ],
    }, { title: "Annual budget", items: formulas.annualBudgetFormulas(current) });
  }

  const pay = [formulas.grossPayFormula(current), formulas.hourlyEquivalentFormula(current)];
  if (!offer) {
    pay.unshift(formulas.payFormula(current), mode === "employee_pay"
      ? formulas.fullRequestRateFormula(current)
      : formulas.clientRateFormula(current));
    if (mode === "employee_pay" && !quote.budget_offer) pay.unshift(formulas.budgetOfferFormula(current));
  }
  if (form && (mode !== "both" || ctx.solvedRate)) {
    pay.push({ ...formulas.targetMarginFormula(), result: formatPercent(form.target_margin_percentage) });
  }
  sections.push({ title: "Pay and billing", items: [...pay, formulas.revenueFormula(current)] });

  for (const group of COST_GROUPS) {
    const costs = employer.filter((line) => line.group === group.key);
    if (!costs.length) continue;
    const items = costs.map((line) => formulas.costLineFormula(current, line));
    if (costs.length > 1) {
      const total = costs.reduce((sum, line) => sum + line.monthly, 0);
      items.push(formulas.groupTotalFormula(current, group.label, total));
    }
    sections.push({ title: group.label, items });
  }
  if (other.length) {
    sections.push({
      title: "Paid by the employee or client",
      items: other.map((line) => ({
        ...formulas.costLineFormula(current, line),
        title: `${line.label} · ${line.payer === "employee" ? "Employee" : "Client"}`,
      })),
    });
  }

  const supplemental = result.monthly.supplemental_expense_breakdown;
  const payers = PAYER_ROWS.flatMap(({ key, label }) => {
    const costs = supplemental[key];
    if (!costs.employer && !costs.employee && !costs.client) return [];
    return [formulas.whoPaysFormula(current, label, costs.employer, costs.employee, costs.client)];
  });
  if (payers.length) {
    sections.push({ title: "Who pays", items: [...payers, formulas.employerTotalFormula(current)] });
  }

  sections.push({
    title: "Cost and profitability",
    items: [
      formulas.employerCostsFormula(current, employer.reduce((sum, line) => sum + line.monthly, 0)),
      formulas.totalCostFormula(current),
      formulas.profitFormula(current),
      formulas.marginFormula(current),
      formulas.breakEvenFormula(current),
    ],
  });
  return sections;
}
