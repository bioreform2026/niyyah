import { Logo } from "./shell";

export function AuthFrame({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center bg-paper px-4 py-12">
      <div className="mb-6 flex items-center gap-2.5"><Logo size={32} /><span className="text-[22px] font-semibold">Niyyah</span></div>
      <div className="w-full max-w-[400px] rounded-lg bg-surface px-10 py-8 shadow-[var(--shadow-overlay)]">
        <h1 className="text-center text-[16px]">{title}</h1>
        <p className="mb-6 mt-1 text-center text-ink-2">{sub}</p>
        {children}
      </div>
      <p className="mt-6 max-w-[400px] text-center text-ink-3">
        <span className="font-arabic text-[17px]" lang="ar">إنما الأعمال بالنيات</span><br />Actions are judged by intentions.
      </p>
    </div>
  );
}
