"use client";

import { useRef, useState, useTransition } from "react";
import { upload } from "@vercel/blob/client";
import { FileText, Image as ImageIcon, Paperclip, Trash2, Upload } from "lucide-react";
import { addAttachment, deleteAttachment } from "@/lib/actions";

type A = { id: string; url: string; name: string; contentType: string | null; size: number; canDelete: boolean; by?: string };

const size = (b: number) => (b < 1024 ? `${b} B` : b < 1048576 ? `${Math.round(b / 1024)} KB` : `${(b / 1048576).toFixed(1)} MB`);

export function Attachments({ parentType, parentId, items, canUpload = true }: { parentType: "task" | "request" | "page"; parentId: string; items: A[]; canUpload?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [, start] = useTransition();

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setErr(null);
    for (const f of Array.from(files)) {
      if (f.size > 25 * 1024 * 1024) { setErr(`${f.name} is over 25 MB.`); continue; }
      setBusy(f.name);
      try {
        const safe = f.name.replace(/[^\w.\- ()]+/g, "_").slice(0, 150) || "file";
        const blob = await upload(`niyyah/${parentType}/${parentId}/${safe}`, f, { access: "private", handleUploadUrl: "/api/upload", contentType: f.type || undefined });
        await addAttachment({ parentType, parentId, url: blob.url, pathname: blob.pathname, name: f.name, contentType: f.type, size: f.size });
      } catch (e) {
        setErr(`${f.name} didn't upload. ${e instanceof Error && /type|allowed/i.test(e.message) ? "That file type isn't allowed." : "Check the file and try again."}`);
      }
    }
    setBusy(null);
    if (input.current) input.current.value = "";
  };

  return (
    <section aria-labelledby={`att-${parentId}`} className="mt-6">
      <div className="mb-2 flex items-center gap-2">
        <h2 id={`att-${parentId}`} className="text-[19px] font-semibold tracking-[-0.02em]">Files</h2>
        {items.length > 0 && <span className="text-ink-3">{items.length}</span>}
        {canUpload && (
          <button className="btn btn-quiet ml-auto h-7 px-2 text-[13px]" onClick={() => input.current?.click()} disabled={!!busy}>
            <Upload size={14} /> {busy ? `Uploading ${busy.slice(0, 24)}…` : "Add file"}
          </button>
        )}
        <input ref={input} type="file" multiple hidden onChange={(e) => onFiles(e.target.files)}
          accept="image/*,.pdf,.txt,.csv,.doc,.docx,.xls,.xlsx,.pptx,.zip" />
      </div>
      {err && <p className="mb-2 text-urgent" role="alert">{err}</p>}
      {items.length ? (
        <ul className="grid gap-2 sm:grid-cols-2">
          {items.map((a) => (
            <li key={a.id} className="group flex items-center gap-3 rounded-md border border-line p-2">
              {a.contentType?.startsWith("image/")
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={`/api/files/${a.id}`} alt="" className="h-10 w-10 flex-none rounded-sm object-cover" />
                : <span className="grid h-10 w-10 flex-none place-items-center rounded-sm bg-line-2 text-ink-2">{a.contentType === "application/pdf" ? <FileText size={18} /> : a.contentType?.startsWith("image/") ? <ImageIcon size={18} /> : <Paperclip size={18} />}</span>}
              <a href={`/api/files/${a.id}`} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1">
                <span className="block truncate font-medium text-forest hover:underline">{a.name}</span>
                <span className="block text-[13px] text-ink-3">{size(a.size)}{a.by && `, ${a.by}`}</span>
              </a>
              {a.canDelete && <button aria-label={`Remove ${a.name}`} className="btn btn-quiet h-7 px-1.5 can-hover:opacity-0 group-hover:opacity-100 focus:opacity-100"
                onClick={() => confirm(`Remove ${a.name}?`) && start(() => deleteAttachment(a.id))}><Trash2 size={14} /></button>}
            </li>
          ))}
        </ul>
      ) : canUpload ? (
        <button onClick={() => input.current?.click()} className="w-full rounded-md border border-dashed border-input px-4 py-5 text-ink-3 hover:bg-paper"
          onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); onFiles(e.dataTransfer.files); }}>
          Drop files here or click to upload. Images, PDFs and Office files up to 25 MB.
        </button>
      ) : <p className="text-ink-3">No files.</p>}
    </section>
  );
}
