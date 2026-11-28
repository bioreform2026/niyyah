export const STATUS_STYLE: Record<string, string> = {
  open: "lozenge lz-moved", answered: "lozenge lz-inprogress", closed: "lozenge lz-success",
};
export const STATUS_LABEL: Record<string, string> = { open: "Waiting", answered: "Replied", closed: "Closed" };

export const PRIORITY: Record<string, { label: string; cls: string }> = {
  urgent: { label: "Urgent", cls: "text-urgent" },
  high: { label: "High", cls: "text-high" },
  normal: { label: "Normal", cls: "text-ink-3" },
  low: { label: "Low", cls: "text-ink-3/70" },
};
