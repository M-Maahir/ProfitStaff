"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Search, Sigma, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { estimateFormulas } from "@/lib/estimate-formulas";
import type { FormulaContext } from "@/lib/formulas";
import { cn } from "@/lib/utils";

export function FormulasButton({ formulas }: { formulas: FormulaContext }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" size="sm" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Sigma className="h-4 w-4" aria-hidden="true" />
        Formulas
      </Button>
      {open && <FormulasDialog formulas={formulas} onClose={() => setOpen(false)} />}
    </>
  );
}

function FormulasDialog({ formulas, onClose }: { formulas: FormulaContext; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [showSteps, setShowSteps] = useState(false);
  const [fullRequest, setFullRequest] = useState(false);
  const sections = useMemo(() => estimateFormulas(formulas, fullRequest), [formulas, fullRequest]);
  const term = query.trim().toLowerCase();
  const filtered = sections.map(({ title, items }) => ({
    title,
    items: items.filter((item) =>
      [title, item.title, item.expression].some((text) => text.toLowerCase().includes(term)),
    ),
  })).filter((section) => section.items.length);
  const count = filtered.reduce((total, section) => total + section.items.length, 0);

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  useEffect(() => {
    list.current?.scrollTo(0, 0);
  }, [query, fullRequest]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="formulas-title"
      onCancel={onClose}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      className="m-auto w-[calc(100%-1.5rem)] max-w-2xl overflow-hidden rounded-lg bg-surface p-0 text-foreground shadow-2xl backdrop:bg-[#172B4D]/55 backdrop:backdrop-blur-sm"
    >
      <div className="flex h-[min(88dvh,52rem)] flex-col">
        <header className="flex shrink-0 items-center justify-between gap-2 bg-primary px-4 py-3 text-white">
          <h2 id="formulas-title" className="flex items-center gap-2 text-lg font-semibold">
            <Sigma aria-hidden="true" className="h-5 w-5" />
            Estimate formulas
          </h2>
          <button type="button" aria-label="Close formulas" onClick={onClose}
            className="rounded-md p-1.5 hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>
        <div className="shrink-0 space-y-3 border-b border-line px-4 py-3">
          {formulas.quote.budget_offer && (
            <div role="group" aria-label="Calculation" className="flex rounded-md border border-line p-1">
              {[false, true].map((full) => (
                <button key={String(full)} type="button" aria-pressed={fullRequest === full}
                  onClick={() => setFullRequest(full)}
                  className={cn("flex-1 rounded px-2 py-1.5 text-sm font-semibold",
                    fullRequest === full ? "bg-primary text-white" : "hover:bg-selected")}>
                  {full ? "Full request" : "Affordable offer"}
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <label className="relative min-w-[10rem] flex-1">
              <Search aria-hidden="true" className="absolute left-3 top-2.5 h-4 w-4 text-muted" />
              <input type="search" aria-label="Search formulas" placeholder="Search formulas"
                value={query} onChange={(event) => setQuery(event.target.value)}
                className="h-9 w-full rounded-md border border-line bg-surface pl-9 pr-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" />
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
              <input type="checkbox" className="h-4 w-4 accent-primary" checked={showSteps}
                onChange={(event) => setShowSteps(event.target.checked)} />
              Show steps
            </label>
          </div>
          <p className="text-xs text-muted" role="status">
            {count} {count === 1 ? "formula" : "formulas"} · Amounts are monthly unless labeled otherwise.
          </p>
        </div>
        <div ref={list} tabIndex={0} aria-label="Formula list" role="region"
          className="flex-1 overflow-y-auto overscroll-contain [overflow-wrap:anywhere] focus-visible:outline-primary">
          {filtered.map((section) => (
            <section key={section.title}>
              <h3 className="sticky top-0 bg-selected px-4 py-2 text-xs font-semibold uppercase tracking-wide text-primary">
                {section.title}
              </h3>
              <dl className="divide-y divide-line px-4">
                {section.items.map((item, index) => (
                  <div key={index} className="grid grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-1 py-3">
                    <dt className="text-sm font-semibold">{item.title}</dt>
                    <dd className="text-right text-sm font-semibold tabular-nums text-primary">{item.result}</dd>
                    <dd className="col-span-2 text-[13px] leading-5">{item.expression}</dd>
                    {showSteps && (
                      <dd className="col-span-2 mt-1 space-y-1 border-l-2 border-line pl-3 text-[13px] leading-5 tabular-nums text-muted">
                        {item.steps?.map((step, i) => <p key={i}>{step}</p>)}
                        {item.note && <p>{item.note}</p>}
                      </dd>
                    )}
                  </div>
                ))}
              </dl>
            </section>
          ))}
          {!count && <p className="px-4 py-8 text-center text-sm text-muted">No matching formulas. Try another term.</p>}
        </div>
      </div>
    </dialog>
  );
}
