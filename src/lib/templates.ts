/** Starting content for new pages, in TipTap's JSON format. */
type Node = { type: string; attrs?: Record<string, unknown>; content?: Node[]; text?: string; marks?: { type: string }[] };

const p = (text = ""): Node => (text ? { type: "paragraph", content: [{ type: "text", text }] } : { type: "paragraph" });
const h = (level: number, text: string): Node => ({ type: "heading", attrs: { level }, content: [{ type: "text", text }] });
const bullets = (...items: string[]): Node => ({ type: "bulletList", content: items.map((t) => ({ type: "listItem", content: [p(t)] })) });
const todos = (...items: string[]): Node => ({ type: "taskList", content: items.map((t) => ({ type: "taskItem", attrs: { checked: false }, content: [p(t)] })) });
const table = (head: string[], rows = 2): Node => ({
  type: "table",
  content: [
    { type: "tableRow", content: head.map((c) => ({ type: "tableHeader", content: [p(c)] })) },
    ...Array.from({ length: rows }, () => ({ type: "tableRow", content: head.map(() => ({ type: "tableCell", content: [p()] })) })),
  ],
});
const doc = (...content: Node[]) => ({ type: "doc", content });

export const TEMPLATES = {
  blank: { title: "Untitled", label: "Blank page", hint: "Start from nothing", content: doc(p()) },
  meeting: {
    title: "Meeting notes", label: "Meeting notes", hint: "Agenda, decisions and action items",
    content: doc(h(2, "Attendees"), bullets(""), h(2, "Agenda"), bullets(""), h(2, "Discussion"), p(), h(2, "Decisions"), bullets(""), h(2, "Action items"), todos("")),
  },
  decision: {
    title: "Decision: ", label: "Decision record", hint: "What was decided, why, and the options weighed",
    content: doc(table(["Status", "Owner", "Due date"], 1), h(2, "Background"), p(), h(2, "Options considered"), table(["Option", "Pros", "Cons"], 2), h(2, "Decision"), p("This is what we saw. If it is right, it is from Allah; if it is wrong, it is from us."), p(), h(2, "Consequences"), bullets("")),
  },
  weekly: {
    title: "Weekly report", label: "Weekly report", hint: "Wins, numbers, problems, next week",
    content: doc(h(2, "Wins"), bullets(""), h(2, "Numbers"), table(["Metric", "This week", "Last week"], 3), h(2, "Problems and risks"), bullets(""), h(2, "Next week"), todos("")),
  },
  sop: {
    title: "SOP: ", label: "Standard operating procedure", hint: "Purpose, steps and checks for a repeatable process",
    content: doc(h(2, "Purpose"), p(), h(2, "Who does this"), p(), h(2, "Steps"), { type: "orderedList", content: [{ type: "listItem", content: [p()] }] }, h(2, "Quality checks"), todos(""), h(2, "If something goes wrong"), p()),
  },
  project: {
    title: "Project plan: ", label: "Project plan", hint: "Goal, scope, milestones and risks",
    content: doc(h(2, "Goal"), p(), h(2, "Scope"), h(3, "In scope"), bullets(""), h(3, "Out of scope"), bullets(""), h(2, "Milestones"), table(["Milestone", "Owner", "Date"], 3), h(2, "Risks"), bullets("")),
  },
} as const;

export type TemplateKey = keyof typeof TEMPLATES;
