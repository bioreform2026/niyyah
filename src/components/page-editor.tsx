"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TaskList } from "@tiptap/extension-task-list";
import { TaskItem } from "@tiptap/extension-task-item";
import { Placeholder } from "@tiptap/extension-placeholder";
import { Table, TableRow, TableCell, TableHeader } from "@tiptap/extension-table";
import clsx from "clsx";
import {
  Bold, Italic, Strikethrough, Code, List, ListOrdered, ListChecks, Quote, Heading1, Heading2, Heading3, Link2, Minus, Table2, Undo2, Redo2, SquareCode,
} from "lucide-react";
import { savePage } from "@/lib/actions";

/** Links may only point to the web, email or inside the app. */
const safeHref = (href: string) => /^(https?:\/\/|mailto:|\/(?!\/))/i.test(href.trim());

export function extensions(editable: boolean) {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      link: { openOnClick: !editable, autolink: true, protocols: ["http", "https", "mailto"], isAllowedUri: (url: string) => safeHref(url), HTMLAttributes: { rel: "noopener noreferrer nofollow", target: "_blank" } },
    }),
    TaskList, TaskItem.configure({ nested: true }),
    Table.configure({ resizable: false }), TableRow, TableHeader, TableCell,
    Placeholder.configure({ placeholder: "Type here. Use the toolbar for headings, lists, tables and links." }),
  ];
}

/** Read-only rendering of a page's content. */
export function PageView({ content }: { content: unknown }) {
  const editor = useEditor({ extensions: extensions(false), content: (content as object) ?? "", editable: false, immediatelyRender: false });
  useEffect(() => { if (editor && content) editor.commands.setContent(content as object); }, [editor, content]);
  return <EditorContent editor={editor} className="doc" />;
}

export function PageEditor({ id, title: initialTitle, content, onDone }: { id: string; title: string; content: unknown; onDone: () => void }) {
  const [title, setTitle] = useState(initialTitle);
  const [dirty, setDirty] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const editor = useEditor({
    extensions: extensions(true), content: (content as object) ?? "", immediatelyRender: false, autofocus: "end",
    onUpdate: () => setDirty(true),
  });

  const save = useCallback(() => {
    if (!editor) return;
    setErr(null);
    start(async () => {
      try {
        await savePage(id, { title, content: editor.getJSON(), text: editor.getText().slice(0, 200_000) });
        setDirty(false);
        onDone();
      } catch { setErr("This page didn't save. Check your connection and try again."); }
    });
  }, [editor, id, title, onDone]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); } };
    const onLeave = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); } };
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onLeave);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("beforeunload", onLeave); };
  }, [save, dirty]);

  return (
    <div>
      <div className="sticky top-12 z-20 -mx-2 mb-4 flex flex-wrap items-center gap-1 border-b border-line bg-surface px-2 py-1.5">
        {editor && <Toolbar editor={editor} />}
        <span className="flex-1" />
        {err && <span className="text-[13px] text-urgent" role="alert">{err}</span>}
        <span className="hidden text-[13px] text-ink-3 sm:inline">{dirty ? "Unsaved changes" : "No changes"}</span>
        <button className="btn btn-quiet" onClick={() => (!dirty || confirm("Discard your changes?")) && onDone()}>Close</button>
        <button className="btn btn-primary" onClick={save} disabled={pending}>{pending ? "Saving…" : "Update"}</button>
      </div>
      <textarea value={title} rows={1} onChange={(e) => { setTitle(e.target.value); setDirty(true); }} placeholder="Give this page a title"
        className="mb-4 w-full resize-none bg-transparent text-[28px] font-semibold leading-8 outline-none [field-sizing:content] focus-visible:outline-none" aria-label="Page title" />
      <EditorContent editor={editor} className="doc min-h-[50vh]" />
    </div>
  );
}

function Toolbar({ editor }: { editor: Editor }) {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((n) => n + 1);
    editor.on("transaction", f);
    return () => { editor.off("transaction", f); };
  }, [editor]);
  const B = ({ on, label, active, children, disabled }: { on: () => void; label: string; active?: boolean; children: React.ReactNode; disabled?: boolean }) => (
    <button type="button" aria-label={label} title={label} aria-pressed={active} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={on}
      className={clsx("grid h-8 w-8 place-items-center rounded-sm disabled:opacity-40", active ? "bg-sage text-forest" : "text-ink-2 hover:bg-line-2")}>{children}</button>
  );
  const c = () => editor.chain().focus();
  const link = () => {
    const prev = editor.getAttributes("link").href as string | undefined;
    const url = prompt("Link address (https://…)", prev ?? "https://");
    if (url === null) return;
    if (!url.trim()) { c().unsetLink().run(); return; }
    if (!safeHref(url)) { alert("Links must start with https://, http://, mailto: or /"); return; }
    c().extendMarkRange("link").setLink({ href: url.trim() }).run();
  };
  const sep = <span className="mx-1 h-5 w-px bg-line" aria-hidden />;
  return (
    <div className="flex flex-wrap items-center gap-0.5" role="toolbar" aria-label="Formatting">
      <B label="Undo" on={() => c().undo().run()} disabled={!editor.can().undo()}><Undo2 size={16} /></B>
      <B label="Redo" on={() => c().redo().run()} disabled={!editor.can().redo()}><Redo2 size={16} /></B>
      {sep}
      <B label="Heading 1" active={editor.isActive("heading", { level: 1 })} on={() => c().toggleHeading({ level: 1 }).run()}><Heading1 size={16} /></B>
      <B label="Heading 2" active={editor.isActive("heading", { level: 2 })} on={() => c().toggleHeading({ level: 2 }).run()}><Heading2 size={16} /></B>
      <B label="Heading 3" active={editor.isActive("heading", { level: 3 })} on={() => c().toggleHeading({ level: 3 }).run()}><Heading3 size={16} /></B>
      {sep}
      <B label="Bold" active={editor.isActive("bold")} on={() => c().toggleBold().run()}><Bold size={16} /></B>
      <B label="Italic" active={editor.isActive("italic")} on={() => c().toggleItalic().run()}><Italic size={16} /></B>
      <B label="Strikethrough" active={editor.isActive("strike")} on={() => c().toggleStrike().run()}><Strikethrough size={16} /></B>
      <B label="Inline code" active={editor.isActive("code")} on={() => c().toggleCode().run()}><Code size={16} /></B>
      <B label="Link" active={editor.isActive("link")} on={link}><Link2 size={16} /></B>
      {sep}
      <B label="Bulleted list" active={editor.isActive("bulletList")} on={() => c().toggleBulletList().run()}><List size={16} /></B>
      <B label="Numbered list" active={editor.isActive("orderedList")} on={() => c().toggleOrderedList().run()}><ListOrdered size={16} /></B>
      <B label="Action items" active={editor.isActive("taskList")} on={() => c().toggleTaskList().run()}><ListChecks size={16} /></B>
      {sep}
      <B label="Quote" active={editor.isActive("blockquote")} on={() => c().toggleBlockquote().run()}><Quote size={16} /></B>
      <B label="Code block" active={editor.isActive("codeBlock")} on={() => c().toggleCodeBlock().run()}><SquareCode size={16} /></B>
      <B label="Table" active={editor.isActive("table")} on={() => (editor.isActive("table") ? c().addRowAfter().run() : c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run())}><Table2 size={16} /></B>
      <B label="Divider" on={() => c().setHorizontalRule().run()}><Minus size={16} /></B>
    </div>
  );
}
