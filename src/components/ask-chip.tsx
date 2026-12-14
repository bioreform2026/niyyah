"use client";

import { askNiyyah } from "./assistant";

/** A button that opens Ask Niyyah with a question already asked. */
export function AskChip({ prompt, children }: { prompt: string; children: React.ReactNode }) {
  return <button className="btn btn-line" onClick={() => askNiyyah(prompt)}>{children}</button>;
}
