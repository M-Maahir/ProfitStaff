"use client";

import { useState } from "react";
import { RotateCcw } from "lucide-react";

import { MarginCalculator } from "@/components/margin-calculator";
import { Button } from "@/components/ui/button";

export default function HomePage() {
  const [estimate, setEstimate] = useState(0);
  return (
    <main className="mx-auto flex min-h-dvh max-w-7xl flex-col px-4 py-4 sm:px-6 lg:h-dvh lg:px-8">
      <header className="mb-4 shrink-0">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-[1.5rem] font-semibold leading-7 tracking-[0.04em] text-foreground sm:text-[1.75rem] sm:leading-8">
            STAFFING MARGIN CALCULATOR
          </h1>
          <Button type="button" variant="outline" size="sm" className="shrink-0"
            title="Restore the starting estimate. Saved profiles and fee schedules are kept."
            onClick={() => setEstimate((current) => current + 1)}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reset
          </Button>
        </div>
        <p className="mt-1 text-[13px] leading-5 text-muted">
          Estimate employee costs, client billing rates, and company profitability.
        </p>
      </header>
      <MarginCalculator key={estimate} />
    </main>
  );
}
