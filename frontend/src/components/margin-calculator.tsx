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
    <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto lg:grid-cols-2 lg:overflow-hidden">
      <div className="min-w-0 lg:overflow-y-auto lg:pr-1">
        <CalculatorForm onSubmit={handleSubmit} loading={loading} />
      </div>
      <div ref={resultsRef} className="min-w-0 scroll-mt-6 lg:overflow-y-auto lg:pl-1">
        <ResultsPanel result={result} error={error} loading={loading} />
      </div>
    </div>
  );
}
