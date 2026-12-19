"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { CalculatorForm } from "@/components/calculator-form";
import { ResultsPanel } from "@/components/results-panel";
import { payrollOverrideFor } from "@/components/cost-rates-dialog";
import { calculateMargin, fetchCalculationDefaults } from "@/lib/api";
import {
  immigrationAllocationError,
  toApiRequest,
  type CalculationMode,
  type CalculatorFormValues,
  type CostRateDraft,
  type MarginCalculateResponse,
  type PayType,
  type PayrollRateOverride,
  type VisaType,
} from "@/lib/types";

type RateEditor = {
  read: () => CalculatorFormValues;
  writeExpenses: (draft: {
    monthlyInsurance: number;
    workersCompPerHour: number;
    ptoPerHour: number;
    retirementPerHour: number;
    adminPerHour: number;
    visaExpensePerHour: number;
    recruiterPercent: number;
    salesPercent: number;
    vmsPercent: number;
  }) => CalculatorFormValues;
};

type SubmitOptions = {
  ignoreTargetMargin?: boolean;
  fromApply?: boolean;
  keepVisible?: boolean;
  payrollRates?: PayrollRateOverride | null;
};

function displayedMargin(result: MarginCalculateResponse | null) {
  return (result?.budget_offer ?? result)?.monthly.margin_percentage;
}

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
  const [solvedValues, setSolvedValues] = useState<{
    rate?: number;
    salary?: number;
    hourly?: number;
    target?: number;
    nonce: number;
  } | null>(null);
  const [marginDraft, setMarginDraft] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [marginNotice, setMarginNotice] = useState<{
    target: number;
    achieved: number | null;
  } | null>(null);
  const [scenario, setScenario] = useState<{
    mode: CalculationMode;
    payType: PayType;
  }>({ mode: "both", payType: "hourly" });
  const [visaRates, setVisaRates] = useState<Record<string, PayrollRateOverride> | null>(null);
  const targetMarginRef = useRef<number | "invalid" | null>(null);
  const applyFormRef = useRef<(() => void) | null>(null);
  const rateEditorRef = useRef<RateEditor | null>(null);
  const payrollRef = useRef<PayrollRateOverride | null>(null);
  const visaRef = useRef<VisaType | null>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const [actionsNode, setActionsNode] = useState<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    setActionsNode(actionsRef.current);
  }, []);

  useEffect(() => {
    let active = true;
    fetchCalculationDefaults()
      .then((defaults) => {
        if (active) setVisaRates(defaults.visa_payroll_rates);
      })
      .catch(() => {
        if (active) setVisaRates(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleVisaType = useCallback((visa: VisaType) => {
    if (visaRef.current !== null && visaRef.current !== visa) {
      payrollRef.current = null;
    }
    visaRef.current = visa;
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
        displayedMargin(result),
      );
    },
    [result],
  );

  const registerApply = useCallback((apply: () => void) => {
    applyFormRef.current = apply;
  }, []);

  const handleSubmit = useCallback(
    async (values: CalculatorFormValues, options?: SubmitOptions): Promise<string | null> => {
      const allocationError = immigrationAllocationError(values);
      if (allocationError) {
        setMarginNotice(null);
        if (!options?.fromApply && !options?.keepVisible) setResult(null);
        setError(allocationError);
        return allocationError;
      }
      // The form target wins unless HR explicitly applies the result editor.
      const useDraft = options?.fromApply || values.calculation_mode === "both";
      let target = useDraft && !options?.ignoreTargetMargin ? targetMarginRef.current : null;
      if (target === "invalid") {
        setMarginNotice(null);
        setError("Enter a valid margin percentage.");
        return "Enter a valid margin percentage.";
      }
      if (values.calculation_mode !== "both") {
        target ??= values.target_margin_percentage;
        if (!Number.isFinite(target) || target < 0 || target >= 100) {
          const message = "Enter a target margin from 0% to less than 100%.";
          setError(message);
          setResult(null);
          return message;
        }
      }
      if (options?.fromApply || options?.keepVisible) setApplying(true);
      else setLoading(true);
      setError(null);
      setMarginNotice(null);
      const payrollRates = Object.prototype.hasOwnProperty.call(options ?? {}, "payrollRates")
        ? options?.payrollRates ?? null
        : payrollRef.current;
      payrollRef.current = payrollRates;
      try {
        const data = await calculateMargin(toApiRequest(values, target, payrollRates));
        setScenario({ mode: values.calculation_mode, payType: values.pay_type });
        setResult(data);
        if (typeof target === "number") {
          setSolvedValues((current) => ({
            ...(values.calculation_mode === "client_rate"
              ? values.pay_type === "salaried"
                ? { salary: data.annual.gross_pay }
                : { hourly: data.hourly.standard_pay_cost ?? undefined }
              : { rate: data.bill_rate }),
            target: values.calculation_mode === "both" ? undefined : target,
            nonce: (current?.nonce ?? 0) + 1,
          }));
          if (options?.fromApply) {
            setMarginNotice({
              target,
              achieved: displayedMargin(data) ?? null,
            });
          }
        }
      } catch (err) {
        if (!options?.fromApply && !options?.keepVisible) setResult(null);
        const message = err instanceof Error ? err.message : "Calculation failed";
        setError(message);
        return message;
      } finally {
        setLoading(false);
        setApplying(false);
      }
      return null;
    },
    [],
  );

  const applyCostRates = useCallback(
    async (draft: CostRateDraft) => {
      const editor = rateEditorRef.current;
      const visa = editor?.read().visa_type;
      const table = visa && visaRates ? visaRates[visa] : undefined;
      if (!editor || !table) return "Payroll rates could not be loaded.";
      const values = editor.writeExpenses({
        monthlyInsurance: draft.monthlyInsurance,
        workersCompPerHour: draft.workersCompPerHour,
        ptoPerHour: draft.ptoPerHour,
        retirementPerHour: draft.retirementPerHour,
        adminPerHour: draft.adminPerHour,
        visaExpensePerHour: draft.visaExpensePerHour,
        recruiterPercent: draft.recruiterPercent,
        salesPercent: draft.salesPercent,
        vmsPercent: draft.vmsPercent,
      });
      return handleSubmit(values, {
        keepVisible: true,
        ignoreTargetMargin: true,
        payrollRates: payrollOverrideFor(draft, table),
      });
    },
    [handleSubmit, visaRates],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 overflow-y-auto overflow-x-hidden lg:grid-cols-2 lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden">
        <div className="min-w-0 pb-4 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
          <CalculatorForm
            onSubmit={handleSubmit}
            loading={loading || applying}
            solvedValues={solvedValues}
            onRegisterApply={registerApply}
            onRegisterRates={(editor) => {
              rateEditorRef.current = editor;
            }}
            onVisaType={handleVisaType}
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
                displayedMargin(result),
              ) === "number"
            }
            applying={applying}
            onApply={() => applyFormRef.current?.()}
            marginNotice={marginNotice}
            calculationMode={scenario.mode}
            payType={scenario.payType}
            visaRates={visaRates}
            readForm={() => rateEditorRef.current?.read() ?? null}
            readPayroll={() => payrollRef.current}
            onApplyCostRates={applyCostRates}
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
