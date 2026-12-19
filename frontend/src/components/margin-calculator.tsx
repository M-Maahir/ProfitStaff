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
  live?: boolean;
  keepVisible?: boolean;
  payrollRates?: PayrollRateOverride | null;
};

function targetMarginFor(values: CalculatorFormValues): number | null {
  const target = values.target_margin_percentage;
  if (!Number.isFinite(target) || target < 0 || target >= 100) return null;
  return target;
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
    margin?: number;
    nonce: number;
  } | null>(null);
  const [applying, setApplying] = useState(false);
  const [scenario, setScenario] = useState<{
    mode: CalculationMode;
    payType: PayType;
  }>({ mode: "both", payType: "hourly" });
  const [visaRates, setVisaRates] = useState<Record<string, PayrollRateOverride> | null>(null);
  const rateEditorRef = useRef<RateEditor | null>(null);
  const payrollRef = useRef<PayrollRateOverride | null>(null);
  const visaRef = useRef<VisaType | null>(null);
  const requestIdRef = useRef(0);
  const hasResultRef = useRef(false);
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

  const handleSubmit = useCallback(
    async (values: CalculatorFormValues, options?: SubmitOptions): Promise<string | null> => {
      const keepVisible = Boolean(options?.live || options?.keepVisible || hasResultRef.current);
      const allocationError = immigrationAllocationError(values);
      if (allocationError) {
        if (!keepVisible) setResult(null);
        setError(allocationError);
        return allocationError;
      }
      let target = options?.ignoreTargetMargin ? null : targetMarginFor(values);
      if (!options?.ignoreTargetMargin) {
        target ??= values.target_margin_percentage;
        if (!Number.isFinite(target) || target < 0 || target >= 100) {
          const message = "Enter a target margin from 0% to less than 100%.";
          setError(message);
          if (!keepVisible) setResult(null);
          return message;
        }
      }
      const requestId = ++requestIdRef.current;
      if (options?.keepVisible) setApplying(true);
      else if (!keepVisible) setLoading(true);
      setError(null);
      const payrollRates = Object.prototype.hasOwnProperty.call(options ?? {}, "payrollRates")
        ? options?.payrollRates ?? null
        : payrollRef.current;
      payrollRef.current = payrollRates;
      try {
        const data = await calculateMargin(toApiRequest(values, target, payrollRates));
        if (requestId !== requestIdRef.current) return null;
        setScenario({ mode: values.calculation_mode, payType: values.pay_type });
        setResult(data);
        hasResultRef.current = true;
        if (values.calculation_mode === "both" && target == null) {
          const margin = data.monthly.margin_percentage;
          if (margin != null) {
            setSolvedValues((current) => ({
              margin,
              nonce: (current?.nonce ?? 0) + 1,
            }));
          }
        } else if (typeof target === "number") {
          setSolvedValues((current) => ({
            ...(values.calculation_mode === "client_rate"
              ? values.pay_type === "salaried"
                ? { salary: data.annual.gross_pay }
                : { hourly: data.hourly.standard_pay_cost ?? undefined }
              : { rate: data.bill_rate }),
            target,
            nonce: (current?.nonce ?? 0) + 1,
          }));
        }
      } catch (err) {
        if (requestId !== requestIdRef.current) return null;
        if (!keepVisible) {
          setResult(null);
          hasResultRef.current = false;
        }
        const message = err instanceof Error ? err.message : "Calculation failed";
        setError(message);
        return message;
      } finally {
        if (requestId === requestIdRef.current) {
          setLoading(false);
          setApplying(false);
        }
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
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 overflow-x-hidden lg:grid-cols-2 lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden">
        <div className="min-w-0 pb-4 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
          <CalculatorForm
            onSubmit={handleSubmit}
            loading={loading || applying}
            solvedValues={solvedValues}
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
            applying={applying}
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
        className="sticky bottom-0 z-20 flex shrink-0 flex-wrap justify-stretch gap-3 border-t border-line bg-background py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:justify-end"
      />
    </div>
  );
}
