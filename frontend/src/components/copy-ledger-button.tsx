"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ledgerText } from "@/lib/ledger";
import type { MarginMetrics, PayType } from "@/lib/types";

export function CopyLedgerButton({ result, payType, disabled }: {
  result: MarginMetrics | null;
  payType?: PayType;
  disabled: boolean;
}) {
  const [copied, setCopied] = useState<MarginMetrics | null>(null);
  const [manualText, setManualText] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const textArea = useRef<HTMLTextAreaElement>(null);
  const success = !!result && result === copied;

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(null), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  useEffect(() => {
    if (!manualText) return;
    dialog.current?.showModal();
    textArea.current?.select();
  }, [manualText]);

  async function copyLedger() {
    if (!result || !payType) return;
    const text = ledgerText(result, payType);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(result);
    } catch {
      setCopied(null);
      setManualText(text);
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="h-10 min-w-0 flex-[1.25] gap-1.5 border-primary bg-surface px-1 text-[13px] text-primary hover:bg-selected sm:w-[180px] sm:flex-none sm:text-sm"
        disabled={disabled || !result || !payType}
        onClick={copyLedger}
      >
        {success ? <Check aria-hidden="true" className="h-4 w-4" /> : (
          <Copy aria-hidden="true" className="hidden h-4 w-4 min-[360px]:block" />
        )}
        <span aria-live="polite">{success ? "Ledger copied" : "Copy Money Ledger"}</span>
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby="copy-ledger-title"
        onClose={() => setManualText("")}
        className="m-auto w-[calc(100%-2rem)] max-w-xl rounded-lg bg-surface p-4 text-foreground shadow-xl backdrop:bg-[#172B4D]/55"
      >
        <h2 id="copy-ledger-title" className="text-lg font-semibold">Copy Money Ledger</h2>
        <p className="my-2 text-sm text-muted">
          Automatic copying is unavailable. Use your device’s Copy command on the selected text.
        </p>
        <textarea ref={textArea} aria-label="Money ledger text" readOnly wrap="off" value={manualText}
          className="h-[45dvh] w-full rounded-md border border-line bg-background p-3 font-mono text-xs" />
        <div className="mt-3 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => textArea.current?.select()}>Select all</Button>
          <Button type="button" onClick={() => dialog.current?.close()}>Close</Button>
        </div>
      </dialog>
    </>
  );
}
