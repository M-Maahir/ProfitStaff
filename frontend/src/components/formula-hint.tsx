"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type { FormulaDetail } from "@/lib/formulas";
import { cn } from "@/lib/utils";

const OPEN_EVENT = "salaryeval-formula-open";
const CLOSE_DELAY_MS = 120;

interface FormulaHintProps {
  label: string;
  formula: FormulaDetail | null | undefined;
  tone?: "default" | "onPrimary";
}

export function FormulaHint({
  label,
  formula,
  tone = "default",
}: FormulaHintProps) {
  const id = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });

  function clearCloseTimer() {
    if (closeTimerRef.current != null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }

  function show() {
    clearCloseTimer();
    window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: id }));
    setOpen(true);
  }

  function hideSoon() {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
      closeTimerRef.current = null;
    }, CLOSE_DELAY_MS);
  }

  useEffect(() => {
    function closeOthers(event: Event) {
      const detail = (event as CustomEvent<string>).detail;
      if (detail !== id) setOpen(false);
    }
    window.addEventListener(OPEN_EVENT, closeOthers);
    return () => {
      window.removeEventListener(OPEN_EVENT, closeOthers);
      clearCloseTimer();
    };
  }, [id]);

  useEffect(() => {
    if (!open) return;

    function place() {
      const button = buttonRef.current;
      if (!button) return;
      const rect = button.getBoundingClientRect();
      const width = 320;
      const left = Math.min(
        Math.max(12, rect.left),
        window.innerWidth - width - 12,
      );
      const below = rect.bottom + 8;
      const estimatedHeight = 220;
      const top =
        below + estimatedHeight > window.innerHeight - 12
          ? Math.max(12, rect.top - estimatedHeight - 8)
          : below;
      setPosition({ top, left });
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!formula) return null;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={`Formula for ${label}`}
        aria-expanded={open}
        aria-controls={open ? `${id}-panel` : undefined}
        onMouseEnter={show}
        onMouseLeave={hideSoon}
        onFocus={(event) => {
          if (event.currentTarget.matches(":focus-visible")) show();
        }}
        onBlur={hideSoon}
        className={cn(
          "inline-flex h-4 min-w-4 items-center justify-center rounded px-0.5 align-middle text-[10px] font-semibold italic leading-none tracking-tight",
          tone === "onPrimary"
            ? "text-white/80 hover:bg-white/15 hover:text-white"
            : "text-muted hover:bg-selected hover:text-primary",
        )}
      >
        fx
      </button>
      {open
        ? createPortal(
            <div
              ref={panelRef}
              id={`${id}-panel`}
              role="tooltip"
              aria-label={`${formula.title} formula`}
              onMouseEnter={show}
              onMouseLeave={hideSoon}
              className="fixed z-50 w-[min(20rem,calc(100vw-1.5rem))] rounded-md border border-line bg-surface p-3 shadow-lg"
              style={{ top: position.top, left: position.left }}
            >
              <p className="text-[12px] font-semibold text-foreground">{formula.title}</p>
              <p className="mt-1 font-mono text-[12px] leading-5 text-foreground">
                {formula.expression}
              </p>
              {formula.steps?.length ? (
                <ul className="mt-2 space-y-1 text-[12px] leading-5 text-muted">
                  {formula.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ul>
              ) : null}
              <p className="mt-2 text-[12px] font-semibold tabular-nums text-foreground">
                Result: {formula.result}
              </p>
              {formula.note ? (
                <p className="mt-1 text-[12px] leading-5 text-muted">{formula.note}</p>
              ) : null}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

export function FormulaLabel({
  label,
  formula,
  className,
  tone,
}: {
  label: string;
  formula: FormulaDetail | null | undefined;
  className?: string;
  tone?: "default" | "onPrimary";
}) {
  return (
    <span className={cn("inline-flex items-center gap-1", className)}>
      <span>{label}</span>
      <FormulaHint label={label} formula={formula} tone={tone} />
    </span>
  );
}
