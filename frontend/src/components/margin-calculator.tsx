"use client";

import { useCallback, useEffect, useRef, useState } from "react";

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
  const resultsRef = useRef<HTMLDivElement>(null);

  const revealResults = useCallback(() => {
    const node = resultsRef.current;
    if (!node) return;
    const top = node.getBoundingClientRect().top;
    if (top < 0 || top > window.innerHeight * 0.35) {
      node.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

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

  useEffect(() => {
    if (loading || (!result && !error)) return;
    revealResults();
  }, [error, loading, result, revealResults]);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <CalculatorForm onSubmit={handleSubmit} loading={loading} />
      <div ref={resultsRef} className="scroll-mt-6">
        <ResultsPanel result={result} error={error} loading={loading} />
      </div>
    </div>
  );
}
