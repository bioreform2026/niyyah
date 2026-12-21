/** Shown the moment you click, while the next screen loads. */
export default function Loading() {
  const bar = "rounded bg-line-2 animate-pulse";
  return (
    <div className="mx-auto max-w-[1160px] px-5 py-6 md:px-10 md:py-10" aria-busy="true" aria-label="Loading">
      <div className={`${bar} h-4 w-40`} />
      <div className={`${bar} mt-3 h-8 w-72`} />
      <div className="mt-8 space-y-3">
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} className="flex items-center gap-3 px-2">
            <div className="h-[18px] w-[18px] rounded-full bg-line-2" />
            <div className={`${bar} h-4`} style={{ width: `${70 - i * 6}%` }} />
          </div>
        ))}
      </div>
    </div>
  );
}
