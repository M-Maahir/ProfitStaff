import { MarginCalculator } from "@/components/margin-calculator";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-7xl flex-col px-4 py-4 sm:px-6 lg:h-dvh lg:px-8">
      <header className="mb-4 shrink-0">
        <h1 className="text-[1.5rem] font-semibold leading-7 tracking-[0.04em] text-foreground sm:text-[1.75rem] sm:leading-8">
          STAFFING MARGIN CALCULATOR
        </h1>
        <p className="mt-1 text-[13px] leading-5 text-muted">
          Estimate employee costs, client billing rates, and company profitability.
        </p>
      </header>
      <MarginCalculator />
    </main>
  );
}
