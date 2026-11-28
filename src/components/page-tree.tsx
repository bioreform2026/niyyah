"use client";
import Link from "next/link";
import { useState } from "react";
import { ChevronRight, FileText } from "lucide-react";
import clsx from "clsx";

export type TreeNode = { id: string; number: number; title: string; children: TreeNode[] };

export function PageTree({ nodes, current, depth = 0 }: { nodes: TreeNode[]; current?: string; depth?: number }) {
  return <ul role={depth ? "group" : "tree"} aria-label={depth ? undefined : "Page tree"}>{nodes.map((n) => <Branch key={n.id} n={n} current={current} depth={depth} />)}</ul>;
}

function Branch({ n, current, depth }: { n: TreeNode; current?: string; depth: number }) {
  const contains = (x: TreeNode): boolean => x.id === current || x.children.some(contains);
  const [open, setOpen] = useState(depth < 1 || contains(n));
  return (
    <li role="treeitem" aria-expanded={n.children.length ? open : undefined} aria-selected={n.id === current}>
      <div className={clsx("flex h-8 items-center gap-1 rounded-sm pr-2", n.id === current ? "bg-sage text-forest" : "hover:bg-line-2")} style={{ paddingLeft: depth * 16 + 4 }}>
        {n.children.length ? (
          <button aria-label={open ? "Collapse" : "Expand"} onClick={() => setOpen(!open)} className="grid h-6 w-6 place-items-center rounded-sm text-ink-3 hover:bg-line-2">
            <ChevronRight size={14} className={clsx("transition-transform", open && "rotate-90")} />
          </button>
        ) : <span className="w-6" />}
        <FileText size={15} className="flex-none text-ink-3" />
        <Link href={`/pages/${n.number}`} className={clsx("min-w-0 flex-1 truncate pl-1", n.id === current && "font-medium")}>{n.title}</Link>
      </div>
      {open && n.children.length > 0 && <PageTree nodes={n.children} current={current} depth={depth + 1} />}
    </li>
  );
}
