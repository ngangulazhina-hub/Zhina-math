export type AngleMode = "deg" | "rad";

export type Step = {
  title: string;
  body: string;
  expr?: string;
};

export type Outcome = {
  ok: true;
  headline: string;
  answers: string[];
  steps: Step[];
  note?: string;
} | {
  ok: false;
  error: string;
};

export function ok(headline: string, steps: Step[], answers?: string[], note?: string): Outcome {
  return {
    ok: true,
    headline,
    answers: answers && answers.length > 0 ? answers : [headline],
    steps,
    note,
  };
}

export function fail(error: string): Outcome {
  return { ok: false, error };
}
