import { useEffect, useRef, useState, type ReactNode, type Ref, type TextareaHTMLAttributes } from "react";
import type { Step } from "@/lib/math/types";

export function classifyError(message: string): "typing" | "hard" {
  if (/incomplete|parenthes|finish the function|value expected|unexpected end|too long/i.test(message)) {
    return "typing";
  }
  return "hard";
}

export function stripTrailingEquals(input: string): string {
  return input.replace(/\s*=\s*$/, "");
}

export function useExpressionField(initial: string) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [value, setValue] = useState(initial);
  const caret = useRef<number | null>(null);

  useEffect(() => {
    if (caret.current === null || !ref.current) return;
    const pos = caret.current;
    ref.current.setSelectionRange(pos, pos);
    caret.current = null;
  }, [value]);

  function insert(token: string) {
    const el = ref.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    caret.current = start + token.length;
    setValue(value.slice(0, start) + token + value.slice(end));
    el?.focus();
  }

  function backspace() {
    const el = ref.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    if (start !== end) {
      caret.current = start;
      setValue(value.slice(0, start) + value.slice(end));
    } else if (start > 0) {
      caret.current = start - 1;
      setValue(value.slice(0, start - 1) + value.slice(end));
    }
    el?.focus();
  }

  function replace(next: string) {
    caret.current = next.length;
    setValue(next);
  }

  return { ref, value, setValue, insert, backspace, replace };
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm text-muted">{label}</span>
      {children}
    </label>
  );
}

export const inputClass =
  "h-11 w-full rounded-xl border border-line bg-paper px-3 text-base text-ink outline-none";

export function ExprArea({
  label,
  areaRef,
  ...props
}: {
  label: string;
  areaRef: Ref<HTMLTextAreaElement>;
} & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm text-muted">{label}</span>
      <textarea
        ref={areaRef}
        rows={2}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        className="w-full resize-none bg-transparent font-display text-2xl leading-tight text-ink outline-none placeholder:text-muted/50 sm:text-3xl"
        {...props}
      />
    </label>
  );
}

export function Examples({ items, onPick }: { items: string[]; onPick: (value: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => (
        <button
          key={item}
          type="button"
          onClick={() => onPick(item)}
          className="rounded-full border border-line bg-paper px-3 py-2 text-sm text-muted hover:text-ink"
        >
          {item}
        </button>
      ))}
    </div>
  );
}

export function Work({
  kicker,
  answers,
  steps,
  error,
  note,
  hint,
}: {
  kicker: string;
  answers: string[] | null;
  steps: Step[];
  error: string | null;
  note?: string;
  hint?: string;
}) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5 lg:sticky lg:top-4 lg:max-h-screen lg:overflow-y-auto">
      <p className="text-sm text-muted">{kicker}</p>
      {error ? (
        <p className="mt-3 font-display text-2xl leading-tight text-primary text-balance" role="alert">
          {error}
        </p>
      ) : answers && answers.length > 0 ? (
        <div className="mt-2 flex flex-col gap-1" aria-live="polite">
          {answers.map((answer, index) => {
            const multiline = answer.includes("\n") || answer.length > 42;
            return (
              <p
                key={`${index}-${answer.slice(0, 24)}`}
                className={
                  multiline
                    ? "overflow-x-auto font-display text-xl leading-snug whitespace-pre text-primary"
                    : "font-display text-3xl leading-tight text-primary sm:text-4xl"
                }
              >
                {answer}
              </p>
            );
          })}
        </div>
      ) : (
        <p className="mt-3 font-display text-2xl leading-tight text-muted text-balance">
          {hint ?? "The result will show up here."}
        </p>
      )}
      {note && !error ? <p className="mt-3 text-sm text-pretty text-muted">{note}</p> : null}
      {steps.length > 0 && !error ? (
        <ol className="mt-5 flex flex-col gap-4 border-t border-line pt-4">
          {steps.map((step, index) => (
            <li key={`${step.title}-${index}`} className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-3">
              <span className="mt-0.5 flex size-7 items-center justify-center rounded-full bg-primary/10 text-xs font-medium text-primary tabular-nums">
                {index + 1}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium">{step.title}</p>
                <p className="text-sm text-pretty text-muted">{step.body}</p>
                {step.expr ? (
                  <p className="mt-1 overflow-x-auto font-display text-lg whitespace-pre text-ink">{step.expr}</p>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}

export function HowTo() {
  return (
    <details className="mt-6 text-sm text-muted">
      <summary className="font-medium text-ink">How to type</summary>
      <ul className="mt-2 flex max-w-3xl flex-col gap-1 text-pretty">
        <li>Multiplication can be implicit: 2x, 3(x+1), 2π.</li>
        <li>Powers use ^ or ². Roots use √ or sqrt. Absolute value uses bars, like |x|.</li>
        <li>ln is natural log, log is base 10. Sine, cosine, and tangent follow the Deg / Rad switch.</li>
        <li>{"Systems of equations have their own screen. Use one equation per row."}</li>
        <li>Calculate uses the keys on the screen, so the phone keyboard stays closed.</li>
      </ul>
    </details>
  );
}
