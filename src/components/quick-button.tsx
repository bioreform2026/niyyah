"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import clsx from "clsx";
import { CircleDot, MessageSquareMore, Plus, Sun, X, Focus } from "lucide-react";
import { AskMark, compose } from "./ui";
import { askNiyyah } from "./assistant";
import { buzz } from "@/lib/native";

/**
 * The phone's one Create button, in the middle of the tab bar.
 * Tap: add a task. Press and hold: ask Niyyah, ask for an update, focus, today.
 */
export function CreateTab() {
  const router = useRouter();
  const path = usePathname();
  const [menu, setMenu] = useState(false);
  const hold = useRef<number | undefined>(undefined);
  const held = useRef(false);
  useEffect(() => setMenu(false), [path]);

  const actions = [
    { label: "Ask Niyyah", icon: AskMark, run: () => askNiyyah() },
    { label: "Ask for an update", icon: MessageSquareMore, run: () => compose({ kind: "request", defaults: { reqType: "update" } }) },
    { label: "Focus mode", icon: Focus, run: () => router.push("/focus") },
    { label: "Today", icon: Sun, run: () => router.push("/") },
    { label: "New task", icon: CircleDot, run: () => compose({ kind: "task" }) },
  ];

  return (
    <div className="relative flex flex-1 justify-center">
      {menu && <div className="fixed inset-0 z-[45] bg-scrim" onClick={() => setMenu(false)} aria-hidden />}
      {menu && (
        <ul className="absolute bottom-16 z-[46] flex flex-col items-center gap-2" role="menu" aria-label="Create">
          {actions.map((a, i) => (
            <li key={a.label} className="toast-in" style={{ animationDelay: `${(actions.length - i) * 25}ms` }}>
              <button role="menuitem" onClick={() => { setMenu(false); a.run(); }}
                className="flex h-11 items-center gap-2.5 whitespace-nowrap rounded-full bg-surface px-4 font-medium text-ink shadow-[var(--shadow-overlay)]">
                <a.icon size={18} />{a.label}
              </button>
            </li>
          ))}
        </ul>
      )}
      <button aria-label="New task. Press and hold for more" aria-haspopup="menu" aria-expanded={menu}
        onPointerDown={() => { held.current = false; hold.current = window.setTimeout(() => { held.current = true; buzz(); setMenu(true); }, 420); }}
        onPointerUp={() => { clearTimeout(hold.current); if (held.current) return; if (menu) setMenu(false); else compose({ kind: "task" }); }}
        onPointerLeave={() => clearTimeout(hold.current)}
        onContextMenu={(e) => { e.preventDefault(); setMenu(true); }}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); compose({ kind: "task" }); } }}
        className={clsx("z-[46] my-1.5 grid h-12 w-12 touch-none select-none place-items-center rounded-full bg-ink text-paper transition-transform active:scale-95", menu && "rotate-45")}>
        {menu ? <X size={24} className="-rotate-45" /> : <Plus size={26} strokeWidth={2.4} />}
      </button>
    </div>
  );
}
