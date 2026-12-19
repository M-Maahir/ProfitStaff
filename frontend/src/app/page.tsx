import { MarginCalculator } from "@/components/margin-calculator";

export default function HomePage() {
  return (
    <main className="flex h-dvh mx-auto max-w-7xl flex-col px-4 py-4 sm:px-6 lg:px-8">
      <header className="mb-4 shrink-0">
        <h1 className="text-[1.75rem] font-semibold leading-8 tracking-[0.04em] text-foreground">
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
