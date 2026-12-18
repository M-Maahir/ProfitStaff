import { MarginCalculator } from "@/components/margin-calculator";

export default function HomePage() {
  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <header className="mb-8 max-w-7xl">
        <p className="text-sm font-semibold uppercase tracking-[0.14em] text-teal-800">
          Staffing Margin Calculator
        </p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
          Is this hire profitable?
        </h1>
        <p className="mt-4 text-base text-slate-600">
          Compare client billing against pay, payroll, health, immigration, and
          other employment costs for hourly or salaried staff. Calculations
          match the ARS Excel margin workbook.
        </p>
      </header>
      <MarginCalculator />
    </main>
  );
}
