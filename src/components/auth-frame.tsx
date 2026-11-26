export function AuthFrame({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden overflow-hidden lg:block" style={{ background: "linear-gradient(180deg,#1E2747 0%,#3B4A7A 38%,#E3B967 64%,#F3E2BE 78%,#F6F7F5 100%)" }}>
        <svg className="absolute inset-x-0 bottom-[22%] w-full" viewBox="0 0 400 120" aria-hidden>
          <path d="M20 118a180 180 0 0 1 360 0" fill="none" stroke="#fff" strokeOpacity=".5" strokeDasharray="2 4" />
          <circle cx="292" cy="40" r="10" fill="#FFE7A8" />
        </svg>
        <div className="absolute bottom-10 left-10 max-w-sm">
          <p className="font-arabic text-3xl text-ink" lang="ar">إنما الأعمال بالنيات</p>
          <p className="mt-2 text-ink-2">Actions are judged by intentions.</p>
        </div>
        <p className="absolute left-10 top-10 font-display text-2xl font-semibold text-white">Niyyah</p>
      </div>
      <div className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <h1 className="text-[26px] font-semibold">{title}</h1>
          <p className="mb-6 mt-1 text-ink-2">{sub}</p>
          {children}
        </div>
      </div>
    </div>
  );
}
