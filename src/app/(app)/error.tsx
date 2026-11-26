"use client";

import { useEffect } from "react";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <div className="mx-auto max-w-md px-6 py-20 text-center">
      <h1 className="text-[22px] font-semibold">This screen didn't load</h1>
      <p className="mt-1 text-ink-2">{error.message && !error.message.includes("digest") ? error.message : "Something went wrong on our side."} Try again, and if it keeps happening, reload the page.</p>
      <div className="mt-5 flex justify-center gap-2">
        <button className="btn btn-primary" onClick={reset}>Try again</button>
        <button className="btn btn-line" onClick={() => location.reload()}>Reload</button>
      </div>
    </div>
  );
}
