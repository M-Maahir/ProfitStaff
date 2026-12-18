"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { CalculatorForm } from "@/components/calculator-form";
import { ResultsPanel } from "@/components/results-panel";
import { calculateMargin } from "@/lib/api";
import {
  immigrationAllocationError,
  toApiRequest,
  type CalculatorFormValues,
  type MarginCalculateResponse,
} from "@/lib/types";

type SubmitOptions = { ignoreTargetMargin?: boolean; fromApply?: boolean };

function targetFromDraft(
  draft: string | null,
  current: number | null | undefined,
): number | "invalid" | null {
  if (draft == null) return null;
  const parsed = Number(draft);
  if (draft.trim() === "" || !Number.isFinite(parsed)) return "invalid";
  if (current != null && Math.abs(parsed - current) < 0.005) return null;
  return parsed;
}

export function MarginCalculator() {
  const [result, setResult] = useState<MarginCalculateResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [solvedBillRate, setSolvedBillRate] = useState<{
    rate: number;
    nonce: number;
  } | null>(null);
  const [marginDraft, setMarginDraft] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [marginNotice, setMarginNotice] = useState<{
    target: number;
    achieved: number | null;
  } | null>(null);
  const targetMarginRef = useRef<number | "invalid" | null>(null);
  const applyFormRef = useRef<(() => void) | null>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const [actionsNode, setActionsNode] = useState<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    setActionsNode(actionsRef.current);
  }, []);

  useEffect(() => {
    setMarginDraft(null);
    targetMarginRef.current = null;
  }, [result]);

  const handleMarginDraft = useCallback(
    (text: string) => {
      setMarginDraft(text);
      targetMarginRef.current = targetFromDraft(
        text,
        result?.monthly.margin_percentage,
      );
    },
    [result],
  );

  const registerApply = useCallback((apply: () => void) => {
    applyFormRef.current = apply;
  }, []);

  const handleSubmit = useCallback(
    async (values: CalculatorFormValues, options?: SubmitOptions) => {
      const allocationError = immigrationAllocationError(values);
      if (allocationError) {
        setMarginNotice(null);
        setError(allocationError);
        return;
      }
      const target = options?.ignoreTargetMargin ? null : targetMarginRef.current;
      if (target === "invalid") {
        setMarginNotice(null);
        setError("Enter a valid margin percentage.");
        return;
      }
      if (options?.fromApply) setApplying(true);
      else setLoading(true);
      setError(null);
      setMarginNotice(null);
      try {
        const data = await calculateMargin(toApiRequest(values, target));
        setResult(data);
        if (typeof target === "number") {
          setSolvedBillRate((current) => ({
            rate: data.bill_rate,
            nonce: (current?.nonce ?? 0) + 1,
          }));
          if (options?.fromApply) {
            setMarginNotice({
              target,
              achieved: data.monthly.margin_percentage,
            });
          }
        }
      } catch (err) {
        if (typeof target !== "number") {
          setResult(null);
        }
        setError(err instanceof Error ? err.message : "Calculation failed");
      } finally {
        setLoading(false);
        setApplying(false);
      }
    },
    [],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 overflow-y-auto overflow-x-hidden lg:grid-cols-2 lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden">
        <div className="min-w-0 pb-4 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
          <CalculatorForm
            onSubmit={handleSubmit}
            loading={loading}
            solvedBillRate={solvedBillRate}
            onRegisterApply={registerApply}
            actionsContainer={actionsNode}
          />
        </div>
        <div className="min-w-0 pb-4 lg:min-h-0 lg:overflow-y-auto lg:pl-1">
          <ResultsPanel
            result={result}
            error={error}
            loading={loading}
            marginDraft={marginDraft}
            onMarginDraftChange={handleMarginDraft}
            canApply={
              typeof targetFromDraft(
                marginDraft,
                result?.monthly.margin_percentage,
              ) === "number"
            }
            applying={applying}
            onApply={() => applyFormRef.current?.()}
            marginNotice={marginNotice}
          />
        </div>
      </div>
      <div
        ref={actionsRef}
        className="flex shrink-0 flex-wrap justify-end gap-3 border-t border-line bg-background py-3"
      />
    </div>
  );
}
