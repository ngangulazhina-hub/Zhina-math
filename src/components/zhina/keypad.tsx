type Key =
  | { label: string; insert: string; tone: "num" | "fn" | "op" }
  | { label: string; action: "clear" | "back" | "ans" | "eq"; tone: "util" | "op" };

const ROWS: Key[][] = [
  [
    { label: "sin", insert: "sin(", tone: "fn" },
    { label: "cos", insert: "cos(", tone: "fn" },
    { label: "tan", insert: "tan(", tone: "fn" },
    { label: "ln", insert: "ln(", tone: "fn" },
    { label: "log", insert: "log(", tone: "fn" },
  ],
  [
    { label: "sin⁻¹", insert: "asin(", tone: "fn" },
    { label: "cos⁻¹", insert: "acos(", tone: "fn" },
    { label: "tan⁻¹", insert: "atan(", tone: "fn" },
    { label: "√", insert: "sqrt(", tone: "fn" },
    { label: "xʸ", insert: "^", tone: "fn" },
  ],
  [
    { label: "π", insert: "π", tone: "fn" },
    { label: "e", insert: "e", tone: "fn" },
    { label: "i", insert: "i", tone: "fn" },
    { label: "(", insert: "(", tone: "fn" },
    { label: ")", insert: ")", tone: "fn" },
  ],
  [
    { label: "7", insert: "7", tone: "num" },
    { label: "8", insert: "8", tone: "num" },
    { label: "9", insert: "9", tone: "num" },
    { label: "÷", insert: "/", tone: "op" },
    { label: "|x|", insert: "abs(", tone: "fn" },
  ],
  [
    { label: "4", insert: "4", tone: "num" },
    { label: "5", insert: "5", tone: "num" },
    { label: "6", insert: "6", tone: "num" },
    { label: "×", insert: "*", tone: "op" },
    { label: "n!", insert: "!", tone: "fn" },
  ],
  [
    { label: "1", insert: "1", tone: "num" },
    { label: "2", insert: "2", tone: "num" },
    { label: "3", insert: "3", tone: "num" },
    { label: "−", insert: "-", tone: "op" },
    { label: "%", insert: "%", tone: "fn" },
  ],
  [
    { label: "0", insert: "0", tone: "num" },
    { label: ".", insert: ".", tone: "num" },
    { label: "C", action: "clear", tone: "util" },
    { label: "+", insert: "+", tone: "op" },
    { label: "⌫", action: "back", tone: "util" },
  ],
  [
    { label: "Ans", action: "ans", tone: "util" },
    { label: "=", action: "eq", tone: "op" },
  ],
];

const DIGIT_ROWS: Key[][] = [
  [
    { label: "7", insert: "7", tone: "num" },
    { label: "8", insert: "8", tone: "num" },
    { label: "9", insert: "9", tone: "num" },
    { label: "⌫", action: "back", tone: "util" },
  ],
  [
    { label: "4", insert: "4", tone: "num" },
    { label: "5", insert: "5", tone: "num" },
    { label: "6", insert: "6", tone: "num" },
    { label: "C", action: "clear", tone: "util" },
  ],
  [
    { label: "1", insert: "1", tone: "num" },
    { label: "2", insert: "2", tone: "num" },
    { label: "3", insert: "3", tone: "num" },
    { label: "−", insert: "-", tone: "op" },
  ],
  [
    { label: "0", insert: "0", tone: "num" },
    { label: ".", insert: ".", tone: "num" },
  ],
];

const TONE: Record<Key["tone"], string> = {
  num: "bg-surface text-ink border border-line",
  fn: "bg-paper text-ink border border-line",
  op: "bg-primary text-surface",
  util: "bg-transparent text-muted border border-line",
};

export function Keypad({
  onInsert,
  onClear,
  onBackspace,
  onEquals,
  onAns,
  digitsOnly = false,
}: {
  onInsert: (token: string) => void;
  onClear: () => void;
  onBackspace: () => void;
  onEquals: () => void;
  onAns: () => void;
  digitsOnly?: boolean;
}) {
  const rows = digitsOnly ? DIGIT_ROWS : ROWS;
  return (
    <div className={`grid gap-2 ${digitsOnly ? "grid-cols-4" : "grid-cols-5"}`} aria-label="Keypad">
      {rows.flatMap((row, rowIndex) =>
        row.map((key) => {
          const wide = !digitsOnly && key.label === "=";
          const span = digitsOnly && key.label === "0" ? "col-span-2" : "";
          return (
            <button
              key={`${rowIndex}-${key.label}`}
              type="button"
              tabIndex={-1}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                if ("insert" in key) onInsert(key.insert);
                else if (key.action === "clear") onClear();
                else if (key.action === "back") onBackspace();
                else if (key.action === "ans") onAns();
                else onEquals();
              }}
              className={`h-11 rounded-xl px-1 text-xs font-medium sm:text-sm ${TONE[key.tone]} ${wide ? "col-span-4" : ""} ${span}`}
            >
              {key.label}
            </button>
          );
        }),
      )}
    </div>
  );
}
