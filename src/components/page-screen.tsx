"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Archive, History, MoreHorizontal, Pencil, Settings2 } from "lucide-react";
import { PageEditor, PageView } from "./page-editor";
import { Menu, MenuItem, Modal, ModalHead } from "./ui";
import { archivePage, restorePageVersion, updatePageMeta } from "@/lib/actions";

type P = { id: string; number: number; title: string; content: unknown; parentId: string | null; projectId: string | null; objectiveId: string | null };
type V = { id: string; title: string; at: string; by: string };
type Opt = { id: string; title?: string; name?: string };

export function PageScreen({ page, startEditing, canArchive, versions, parents, projects, objectives, byline }: {
  page: P; startEditing: boolean; canArchive: boolean; versions: V[]; parents: Opt[]; projects: Opt[]; objectives: Opt[]; byline: React.ReactNode;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(startEditing);
  const [history, setHistory] = useState(false);
  const [settings, setSettings] = useState(false);
  const [meta, setMeta] = useState({ parentId: page.parentId ?? "", projectId: page.projectId ?? "", objectiveId: page.objectiveId ?? "" });
  const [pending, start] = useTransition();

  if (editing) return <PageEditor id={page.id} title={page.title} content={page.content} onDone={() => { setEditing(false); router.replace(`/pages/${page.number}`); router.refresh(); }} />;

  return (
    <>
      <div className="mb-1 flex items-start gap-3">
        <h1 className="flex-1 text-[28px] leading-8">{page.title}</h1>
        <button className="btn btn-line" onClick={() => setEditing(true)}><Pencil size={15} /> Edit</button>
        <Menu label="Page actions" trigger={({ toggle, open }) => <button className="btn btn-quiet h-8 w-8 px-0" aria-label="More page actions" aria-expanded={open} onClick={toggle}><MoreHorizontal size={18} /></button>}>
          {(close) => <>
            <MenuItem onClick={() => { close(); setHistory(true); }}><History size={15} className="text-ink-3" /> Page history</MenuItem>
            <MenuItem onClick={() => { close(); setSettings(true); }}><Settings2 size={15} className="text-ink-3" /> Move and link</MenuItem>
            <MenuItem href={`/pages/new?parent=${page.id}`}><Pencil size={15} className="text-ink-3" /> Create child page</MenuItem>
            {canArchive && <MenuItem danger onClick={() => { close(); if (confirm("Archive this page? Its child pages move up a level.")) start(() => archivePage(page.id)); }}><Archive size={15} /> Archive</MenuItem>}
          </>}
        </Menu>
      </div>
      <div className="mb-6">{byline}</div>
      <div onDoubleClick={() => setEditing(true)}><PageView content={page.content} /></div>

      <Modal open={history} onClose={() => setHistory(false)} label="Page history" width={560}>
        <ModalHead title="Page history" onClose={() => setHistory(false)} />
        <div className="px-6 py-3">
          {versions.length ? (
            <ol className="divide-y divide-line">
              {versions.map((v, i) => (
                <li key={v.id} className="flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{v.title}</p>
                    <p className="text-[13px] text-ink-3">v{versions.length - i}, {v.by}, {new Date(v.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</p>
                  </div>
                  <button className="btn btn-line h-7 text-[13px]" disabled={pending} onClick={() => confirm("Restore this version? The current version is kept in history.") && start(async () => { await restorePageVersion(v.id); setHistory(false); })}>Restore</button>
                </li>
              ))}
            </ol>
          ) : <p className="py-4 text-ink-3">No earlier versions yet. Each update keeps the previous version here.</p>}
        </div>
        <div className="px-6 pb-5" />
      </Modal>

      <Modal open={settings} onClose={() => setSettings(false)} label="Move and link" width={520}>
        <ModalHead title="Move and link" onClose={() => setSettings(false)} />
        <div className="space-y-3 px-6 py-3">
          <label className="block"><span className="mb-1 block font-medium">Parent page</span>
            <select className="field" value={meta.parentId} onChange={(e) => setMeta({ ...meta, parentId: e.target.value })}>
              <option value="">None, top level</option>{parents.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select></label>
          <label className="block"><span className="mb-1 block font-medium">Project</span>
            <select className="field" value={meta.projectId} onChange={(e) => setMeta({ ...meta, projectId: e.target.value })}>
              <option value="">None</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select></label>
          <label className="block"><span className="mb-1 block font-medium">Objective</span>
            <select className="field" value={meta.objectiveId} onChange={(e) => setMeta({ ...meta, objectiveId: e.target.value })}>
              <option value="">None</option>{objectives.map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}
            </select></label>
        </div>
        <div className="flex justify-end gap-2 px-6 pb-5 pt-3">
          <button className="btn btn-quiet" onClick={() => setSettings(false)}>Cancel</button>
          <button className="btn btn-primary" disabled={pending} onClick={() => start(async () => {
            await updatePageMeta(page.id, { parentId: meta.parentId || null, projectId: meta.projectId || null, objectiveId: meta.objectiveId || null });
            setSettings(false);
          })}>{pending ? "Saving…" : "Save"}</button>
        </div>
      </Modal>
    </>
  );
}
