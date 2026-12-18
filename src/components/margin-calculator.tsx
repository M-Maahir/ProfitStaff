"use client";

import { useCallback, useState } from "react";

import { CalculatorForm } from "@/components/calculator-form";
import { ResultsPanel } from "@/components/results-panel";
import { calculateMargin } from "@/lib/api";
import {
  toApiRequest,
  type CalculatorFormValues,
  type MarginCalculateResponse,
} from "@/lib/types";

export function MarginCalculator() {
  const [result, setResult] = useState<MarginCalculateResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = useCallback(async (values: CalculatorFormValues) => {
    setLoading(true);
    setError(null);
    try {
      const data = await calculateMargin(toApiRequest(values));
      setResult(data);
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : "Calculation failed");
    } finally {
      setLoading(false);
    }
  }, []);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <CalculatorForm onSubmit={handleSubmit} loading={loading} />
      <ResultsPanel result={result} error={error} loading={loading} />
    </div>
  );
}
