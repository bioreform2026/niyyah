export const STATUS_STYLE: Record<string, string> = {
  open: "bg-dawn-soft text-[#7A5518]", answered: "bg-[#E3ECF5] text-sky", closed: "bg-line-2 text-ink-3",
};
export const STATUS_LABEL: Record<string, string> = { open: "Waiting", answered: "Replied", closed: "Closed" };

export const PRIORITY: Record<string, { label: string; cls: string }> = {
  urgent: { label: "Urgent", cls: "text-urgent" },
  high: { label: "High", cls: "text-high" },
  normal: { label: "Normal", cls: "text-ink-3" },
  low: { label: "Low", cls: "text-ink-3/70" },
};
