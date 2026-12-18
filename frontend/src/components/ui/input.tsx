import * as React from "react";

import { cn } from "@/lib/utils";

function isNumericField(
  type: string | undefined,
  inputMode: React.HTMLAttributes<HTMLInputElement>["inputMode"],
) {
  return type === "number" || inputMode === "decimal" || inputMode === "numeric";
}

function insertedText(event: React.FormEvent<HTMLInputElement>): string {
  const native = event.nativeEvent;
  if (!(native instanceof InputEvent)) return "";
  if (native.inputType.startsWith("delete")) return "";
  if (native.inputType === "historyUndo" || native.inputType === "historyRedo") return "";
  const data = "data" in event ? (event as { data?: string | null }).data : null;
  return data ?? native.data ?? "";
}

function rememberValue(input: HTMLInputElement) {
  input.dataset.numericPrevious = input.value;
}

/**
 * A lone 0 plus a new digit, such as 05, 012, or 050. Decimals like 0.5 stay intact.
 * Number fields have no caret, so any leftover leading zero is removed. Text fields
 * only do this when the value was exactly 0, so editing 0.5 keeps its decimal.
 */
function replacingLoneZero(input: HTMLInputElement): string | null {
  const next = input.value;
  if (!/^0\d/.test(next)) return null;
  if (input.type === "number") return next.replace(/^0+(?=\d)/, "");
  if (input.dataset.numericPrevious === "0") return next.slice(1);
  return null;
}

function writeValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setter?.call(input, value);
}

function wheelPixels(delta: number, mode: number, size: number) {
  if (mode === WheelEvent.DOM_DELTA_LINE) return delta * 16;
  if (mode === WheelEvent.DOM_DELTA_PAGE) return delta * size;
  return delta;
}

function canScroll(element: HTMLElement, deltaX: number, deltaY: number) {
  const style = getComputedStyle(element);
  const scrollsY =
    (style.overflowY === "auto" || style.overflowY === "scroll") &&
    element.scrollHeight > element.clientHeight + 1;
  const scrollsX =
    (style.overflowX === "auto" || style.overflowX === "scroll") &&
    element.scrollWidth > element.clientWidth + 1;
  if (scrollsY && deltaY !== 0) {
    const max = element.scrollHeight - element.clientHeight;
    if ((deltaY < 0 && element.scrollTop > 0) || (deltaY > 0 && element.scrollTop < max - 0.5)) {
      return true;
    }
  }
  if (scrollsX && deltaX !== 0) {
    const max = element.scrollWidth - element.clientWidth;
    if ((deltaX < 0 && element.scrollLeft > 0) || (deltaX > 0 && element.scrollLeft < max - 0.5)) {
      return true;
    }
  }
  return false;
}

/** Keep a focused number field from stepping, and scroll the page instead. */
function scrollPastNumberInput(input: HTMLInputElement, event: WheelEvent) {
  const deltaY = wheelPixels(event.deltaY, event.deltaMode, input.clientHeight || 16);
  const deltaX = wheelPixels(event.deltaX, event.deltaMode, input.clientWidth || 16);
  let parent = input.parentElement;
  while (parent) {
    if (canScroll(parent, deltaX, deltaY)) {
      parent.scrollBy({ top: deltaY, left: deltaX });
      return;
    }
    parent = parent.parentElement;
  }
  window.scrollBy({ top: deltaY, left: deltaX });
}

/**
 * Select a lone 0 so the browser replaces it. Number inputs do not support a
 * caret, so this only applies to text fields.
 */
function selectLoneZero(input: HTMLInputElement, insert: string): boolean {
  if (input.type === "number" || input.value !== "0" || !/^\d/.test(insert)) return false;
  const start = input.selectionStart;
  const end = input.selectionEnd;
  if (start == null || end == null || start !== end || start !== input.value.length) return false;
  try {
    input.setSelectionRange(0, input.value.length);
    return input.selectionStart === 0 && input.selectionEnd === input.value.length;
  } catch {
    return false;
  }
}

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(
  (
    { className, type, inputMode, onBeforeInput, onChange, onFocus, ...props },
    ref,
  ) => {
    const numeric = isNumericField(type, inputMode);
    const localRef = React.useRef<HTMLInputElement>(null);

    React.useLayoutEffect(() => {
      const node = localRef.current;
      if (!node || !numeric || document.activeElement === node) return;
      rememberValue(node);
    });

    React.useEffect(() => {
      const node = localRef.current;
      if (!node || type !== "number") return;
      const onWheel = (event: WheelEvent) => {
        if (document.activeElement !== node) return;
        event.preventDefault();
        scrollPastNumberInput(node, event);
      };
      node.addEventListener("wheel", onWheel, { passive: false });
      return () => node.removeEventListener("wheel", onWheel);
    }, [type]);

    const setRefs = React.useCallback(
      (node: HTMLInputElement | null) => {
        localRef.current = node;
        if (node && numeric) rememberValue(node);
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      },
      [numeric, ref],
    );

    return (
      <input
        type={type}
        inputMode={inputMode}
        className={cn(
          "flex h-10 w-full rounded-md border border-line bg-surface px-3 text-sm text-foreground placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:bg-background disabled:opacity-60",
          className,
        )}
        ref={setRefs}
        {...props}
        onFocus={(event) => {
          if (numeric) rememberValue(event.currentTarget);
          onFocus?.(event);
        }}
        onBeforeInput={(event) => {
          if (!numeric) {
            onBeforeInput?.(event);
            return;
          }
          const input = event.currentTarget;
          const replaced = selectLoneZero(input, insertedText(event));
          onBeforeInput?.(event);
          if (replaced && event.defaultPrevented) {
            try {
              const end = input.value.length;
              input.setSelectionRange(end, end);
            } catch {
              /* Number inputs do not expose a caret. */
            }
          }
        }}
        onChange={(event) => {
          const input = event.currentTarget;
          if (numeric) {
            const stripped = replacingLoneZero(input);
            if (stripped != null) writeValue(input, stripped);
            rememberValue(input);
          }
          onChange?.(event);
        }}
      />
    );
  },
);
Input.displayName = "Input";
