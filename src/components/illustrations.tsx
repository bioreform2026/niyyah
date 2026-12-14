/**
 * Niyyah's spot illustrations: one visual language (the day's arc, rings that fill,
 * a sprout for things that grow), drawn in the app's own palette. Used only where a
 * screen is empty or being explained, never as decoration on busy screens.
 */

export type Scene = "day" | "inbox" | "goals" | "pages" | "requests" | "projects" | "done" | "welcome" | "tasks" | "team" | "review" | "calendar";

const G = "#0B7A5E", G2 = "#8FD1B7", GS = "#E1F3EC", A = "#E8A33D", AS = "#FCF0DC", I = "#4B4FB8", IS = "#ECEDFB", N = "#C9D4CF", W = "#FFFFFF";

export function Illustration({ scene, size = 160, className }: { scene: Scene; size?: number; className?: string }) {
  return (
    <svg width={size} height={size * 0.75} viewBox="0 0 160 120" className={className} aria-hidden fill="none">
      <ellipse cx="80" cy="108" rx="58" ry="6" fill="#17231E" opacity=".06" />
      {BODY[scene]}
    </svg>
  );
}

const sprout = (x: number, y: number, s = 1) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M0 0v-16" stroke={G} strokeWidth="2.5" strokeLinecap="round" />
    <path d="M0-10c-8 0-12-5-12-11 7 0 12 4 12 11Z" fill={G2} />
    <path d="M0-14c7-1 12-6 12-12-8 0-12 5-12 12Z" fill={G} />
  </g>
);

const BODY: Record<Scene, React.ReactNode> = {
  welcome: (
    <g>
      <path d="M20 96a60 60 0 0 1 120 0" stroke={N} strokeWidth="3" strokeDasharray="2 7" strokeLinecap="round" />
      <circle cx="38" cy="62" r="5" fill={AS} stroke={A} strokeWidth="2" />
      <circle cx="80" cy="36" r="9" fill={A} />
      <circle cx="80" cy="36" r="15" stroke={A} strokeWidth="2" opacity=".35" />
      <circle cx="122" cy="62" r="5" fill={IS} stroke={I} strokeWidth="2" />
      <rect x="54" y="74" width="52" height="30" rx="7" fill={W} stroke={N} strokeWidth="2" />
      <circle cx="66" cy="84" r="4" fill={G} /><path d="M64.5 84l1.2 1.2 2.4-2.5" stroke={W} strokeWidth="1.4" strokeLinecap="round" />
      <rect x="74" y="82" width="24" height="4" rx="2" fill={N} />
      <circle cx="66" cy="96" r="4" stroke={N} strokeWidth="2" /><rect x="74" y="94" width="18" height="4" rx="2" fill={N} />
      {sprout(118, 104, 0.9)}
    </g>
  ),
  day: (
    <g>
      <path d="M22 92a58 58 0 0 1 116 0" stroke={GS} strokeWidth="14" strokeLinecap="round" />
      <path d="M22 92a58 58 0 0 1 58-58" stroke={G2} strokeWidth="14" strokeLinecap="round" />
      <circle cx="80" cy="34" r="10" fill={A} />
      <rect x="44" y="70" width="72" height="34" rx="8" fill={W} stroke={N} strokeWidth="2" />
      <rect x="54" y="80" width="40" height="5" rx="2.5" fill={G} /><rect x="54" y="91" width="28" height="5" rx="2.5" fill={N} />
      <circle cx="104" cy="88" r="7" stroke={G} strokeWidth="2.5" />
    </g>
  ),
  tasks: (
    <g>
      <rect x="40" y="22" width="80" height="84" rx="10" fill={W} stroke={N} strokeWidth="2" />
      {[38, 58, 78].map((y, i) => (
        <g key={y}>
          <circle cx="56" cy={y + 4} r="6" fill={i < 2 ? G : W} stroke={i < 2 ? G : N} strokeWidth="2" />
          {i < 2 && <path d={`M53 ${y + 4}l2 2 4-4`} stroke={W} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />}
          <rect x="68" y={y + 1} width={i === 1 ? 32 : 40} height="6" rx="3" fill={i < 2 ? GS : N} />
        </g>
      ))}
      {sprout(128, 104)}
    </g>
  ),
  done: (
    <g>
      <circle cx="80" cy="58" r="34" stroke={GS} strokeWidth="10" />
      <circle cx="80" cy="58" r="34" stroke={G} strokeWidth="10" strokeLinecap="round" strokeDasharray="214" strokeDashoffset="0" transform="rotate(-90 80 58)" />
      <path d="M66 58l9 9 18-19" stroke={G} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      {sprout(30, 106)}{sprout(132, 106, 0.8)}
      <circle cx="124" cy="22" r="4" fill={A} /><circle cx="36" cy="30" r="3" fill={A} opacity=".6" />
    </g>
  ),
  inbox: (
    <g>
      <path d="M36 52l44-26 44 26v44a8 8 0 0 1-8 8H44a8 8 0 0 1-8-8V52Z" fill={W} stroke={N} strokeWidth="2" />
      <path d="M36 52l44 30 44-30" stroke={N} strokeWidth="2" />
      <circle cx="116" cy="30" r="13" fill={G} /><path d="M110 30l4 4 8-8" stroke={W} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  ),
  goals: (
    <g>
      <circle cx="80" cy="60" r="40" fill={W} stroke={N} strokeWidth="2" />
      <circle cx="80" cy="60" r="40" stroke={G} strokeWidth="6" strokeLinecap="round" strokeDasharray="251" strokeDashoffset="90" transform="rotate(-90 80 60)" />
      <circle cx="80" cy="60" r="26" stroke={IS} strokeWidth="6" />
      <circle cx="80" cy="60" r="26" stroke={I} strokeWidth="6" strokeLinecap="round" strokeDasharray="163" strokeDashoffset="60" transform="rotate(-90 80 60)" />
      <circle cx="80" cy="60" r="12" fill={AS} /><circle cx="80" cy="60" r="5" fill={A} />
    </g>
  ),
  pages: (
    <g>
      <rect x="52" y="20" width="64" height="80" rx="8" fill={GS} transform="rotate(8 84 60)" />
      <rect x="44" y="22" width="64" height="80" rx="8" fill={W} stroke={N} strokeWidth="2" />
      <rect x="54" y="34" width="34" height="6" rx="3" fill={G} />
      {[48, 58, 68, 78].map((y, i) => <rect key={y} x="54" y={y} width={i === 3 ? 26 : 44} height="4" rx="2" fill={N} />)}
      <circle cx="112" cy="94" r="11" fill={A} /><path d="M108 94h8M112 90v8" stroke={W} strokeWidth="2.4" strokeLinecap="round" />
    </g>
  ),
  requests: (
    <g>
      <rect x="30" y="26" width="66" height="40" rx="12" fill={W} stroke={N} strokeWidth="2" />
      <path d="M44 66l-6 12 16-12" fill={W} stroke={N} strokeWidth="2" strokeLinejoin="round" />
      <rect x="42" y="40" width="40" height="5" rx="2.5" fill={N} /><rect x="42" y="50" width="26" height="5" rx="2.5" fill={N} />
      <rect x="66" y="58" width="64" height="38" rx="12" fill={G} />
      <path d="M116 96l6 10-16-10" fill={G} />
      <rect x="78" y="70" width="38" height="5" rx="2.5" fill={W} opacity=".8" /><rect x="78" y="80" width="24" height="5" rx="2.5" fill={W} opacity=".55" />
    </g>
  ),
  projects: (
    <g>
      <rect x="28" y="34" width="46" height="62" rx="8" fill={W} stroke={N} strokeWidth="2" />
      <rect x="86" y="34" width="46" height="62" rx="8" fill={W} stroke={N} strokeWidth="2" />
      <rect x="36" y="44" width="30" height="14" rx="4" fill={GS} /><rect x="36" y="64" width="30" height="14" rx="4" fill={AS} />
      <rect x="94" y="44" width="30" height="14" rx="4" fill={G} />
      <path d="M66 51h20" stroke={G} strokeWidth="2" strokeDasharray="3 3" />
    </g>
  ),
  team: (
    <g>
      {[[52, AS, A], [80, GS, G], [108, IS, I]].map(([x, bg, fg]) => (
        <g key={x as number}>
          <circle cx={x as number} cy="54" r="16" fill={bg as string} />
          <circle cx={x as number} cy="49" r="6" fill={fg as string} />
          <path d={`M${(x as number) - 10} 66a10 10 0 0 1 20 0`} fill={fg as string} />
        </g>
      ))}
      <path d="M40 92h80" stroke={N} strokeWidth="3" strokeLinecap="round" />
    </g>
  ),
  review: (
    <g>
      <rect x="34" y="28" width="92" height="70" rx="10" fill={W} stroke={N} strokeWidth="2" />
      {[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={46 + i * 12} y={84 - [18, 26, 22, 34, 30, 42][i]} width="8" height={[18, 26, 22, 34, 30, 42][i]} rx="3" fill={i === 5 ? G : G2} />)}
      <circle cx="124" cy="30" r="10" fill={A} /><path d="M120 30l3 3 5-6" stroke={W} strokeWidth="2.2" strokeLinecap="round" />
    </g>
  ),
  calendar: (
    <g>
      <rect x="36" y="28" width="88" height="74" rx="10" fill={W} stroke={N} strokeWidth="2" />
      <path d="M36 46h88" stroke={N} strokeWidth="2" /><rect x="36" y="28" width="88" height="18" rx="10" fill={GS} />
      {[0, 1, 2, 3].map((r) => [0, 1, 2, 3, 4].map((c) => <rect key={`${r}${c}`} x={46 + c * 15} y={54 + r * 11} width="9" height="6" rx="2" fill={r === 1 && c === 2 ? A : r === 2 && c === 3 ? G : N} opacity={r === 1 && c === 2 ? 1 : r === 2 && c === 3 ? 1 : 0.6} />))}
    </g>
  ),
};

/** An empty screen that says what goes here and offers the first step. */
export function EmptyState({ scene, title, children, action }: { scene: Scene; title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-10 text-center">
      <Illustration scene={scene} size={168} className="rise" />
      <p className="mt-3 text-[17px] font-semibold text-ink">{title}</p>
      {children && <div className="mt-1 max-w-md text-ink-2">{children}</div>}
      {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}
