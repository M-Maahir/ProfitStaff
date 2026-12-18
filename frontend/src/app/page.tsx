import { MarginCalculator } from "@/components/margin-calculator";

export default function HomePage() {
  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <header className="mb-8 max-w-7xl">
        <p className="text-sm font-semibold uppercase tracking-[0.14em] text-teal-800">
          Staffing Margin Calculator
        </p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
          What can you pay, and does it profit?
        </h1>
        <p className="mt-4 text-base text-slate-600">
          An employee names a pay, or a client names a rate. Your expenses and
          margin decide the missing number, and the profit or loss on that
          amount.
        </p>
      </header>
      <MarginCalculator />
    </main>
  );
}
