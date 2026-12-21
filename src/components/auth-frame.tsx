import { Logo } from "./shell";

/** Sign-in and set-up screens: the mark, one clear heading, the form. No card, no noise. */
export function AuthFrame({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-paper px-6 py-8">
      <div className="flex items-center gap-2.5"><Logo size={32} /><span className="text-[19px] font-semibold tracking-[-0.02em]">Niyyah</span></div>
      <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-12">
        <h1 className="text-[32px] font-semibold leading-[38px] tracking-[-0.035em]">{title}</h1>
        <p className="mb-8 mt-2 text-[16px] text-ink-2">{sub}</p>
        {children}
      </div>
      <p className="mx-auto max-w-[400px] text-center text-[14px] text-ink-3">
        <span className="font-arabic text-[18px]" lang="ar">إنما الأعمال بالنيات</span><br />Actions are judged by intentions.
      </p>
    </div>
  );
}
