"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import clsx from "clsx";
import { CircleDot, MessageSquareMore, Plus, Sparkles, Sun, X } from "lucide-react";
import { compose } from "./ui";
import { askNiyyah } from "./assistant";
import { buzz } from "@/lib/native";

/**
 * The floating button on every screen. Tap: add a task. Hold (or tap the small arrow): more actions.
 * Drag it to either side; it remembers where you left it.
 */
export function QuickButton() {
  const router = useRouter();
  const path = usePathname();
  const [menu, setMenu] = useState(false);
  const [pos, setPos] = useState<{ side: "left" | "right"; y: number }>({ side: "right", y: 96 });
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const start = useRef<{ x: number; y: number; t: number; moved: boolean } | null>(null);
  const hold = useRef<number | undefined>(undefined);

  useEffect(() => { try { const s = JSON.parse(localStorage.getItem("niyyah.qb") ?? "null"); if (s?.side) setPos(s); } catch { /* fresh */ } }, []);
  useEffect(() => setMenu(false), [path]);

  const down = (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    start.current = { x: e.clientX, y: e.clientY, t: Date.now(), moved: false };
    hold.current = window.setTimeout(() => { if (!start.current?.moved) { buzz(); setMenu(true); start.current = null; } }, 450);
  };
  const move = (e: React.PointerEvent) => {
    const s = start.current; if (!s) return;
    if (!s.moved && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 8) { s.moved = true; clearTimeout(hold.current); }
    if (s.moved) setDrag({ x: e.clientX, y: e.clientY });
  };
  const up = (e: React.PointerEvent) => {
    clearTimeout(hold.current);
    const s = start.current; start.current = null;
    if (!s) return;
    if (s.moved) {
      const next = { side: e.clientX < window.innerWidth / 2 ? "left" as const : "right" as const, y: Math.max(80, Math.min(window.innerHeight - 140, window.innerHeight - e.clientY - 28)) };
      setPos(next); setDrag(null);
      try { localStorage.setItem("niyyah.qb", JSON.stringify(next)); } catch { /* private mode */ }
      return;
    }
    if (menu) { setMenu(false); return; }
    compose({ kind: "task" });
  };

  const actions = [
    { label: "Ask Niyyah", icon: Sparkles, run: () => askNiyyah(), tone: "bg-gradient-to-br from-[#0B7A5E] to-[#4B4FB8] text-white" },
    { label: "New task", icon: CircleDot, run: () => compose({ kind: "task" }) },
    { label: "Ask for an update", icon: MessageSquareMore, run: () => compose({ kind: "request", defaults: { reqType: "update" } }) },
    { label: "Today", icon: Sun, run: () => router.push("/") },
  ];

  const style: React.CSSProperties = drag
    ? { left: drag.x - 28, top: drag.y - 28, transition: "none" }
    : { [pos.side]: 16, bottom: `calc(${pos.y}px + env(safe-area-inset-bottom))` };

  return (
    <>
      {menu && <div className="fixed inset-0 z-[45] bg-[#050C1F40]" onClick={() => setMenu(false)} aria-hidden />}
      <div className="fixed z-[46] md:!bottom-6" style={style}>
        {menu && (
          <ul className={clsx("absolute bottom-16 flex flex-col gap-2", pos.side === "right" ? "right-0 items-end" : "left-0 items-start")} role="menu" aria-label="Quick actions">
            {actions.map((a, i) => (
              <li key={a.label} className="toast-in" style={{ animationDelay: `${(actions.length - i) * 25}ms` }}>
                <button role="menuitem" onClick={() => { setMenu(false); a.run(); }}
                  className={clsx("flex h-11 items-center gap-2.5 whitespace-nowrap rounded-full px-4 font-medium shadow-[var(--shadow-overlay)]", a.tone ?? "bg-surface text-ink hover:bg-paper")}>
                  <a.icon size={17} />{a.label}
                </button>
              </li>
            ))}
          </ul>
        )}
        <button aria-label="Add a task. Hold for more" aria-haspopup="menu" aria-expanded={menu}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { clearTimeout(hold.current); start.current = null; setDrag(null); }}
          onContextMenu={(e) => { e.preventDefault(); setMenu(true); }}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); compose({ kind: "task" }); } }}
          className={clsx("grid h-14 w-14 touch-none select-none place-items-center rounded-full bg-forest text-white shadow-[0_6px_20px_#0B7A5E55,0_2px_6px_#0000002a] transition-transform active:scale-95", menu && "rotate-45")}>
          {menu ? <X size={24} className="-rotate-45" /> : <Plus size={26} strokeWidth={2.4} />}
        </button>
        <button onClick={() => setMenu((m) => !m)} className="absolute -right-1 -top-1 grid h-6 w-6 place-items-center rounded-full border-2 border-surface bg-gradient-to-br from-[#0B7A5E] to-[#4B4FB8] text-white" aria-label="More quick actions">
          <Sparkles size={11} />
        </button>
      </div>
    </>
  );
}
