import Link from "next/link";

export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center px-6">
      <div className="max-w-sm text-center">
        <h1 className="text-[26px] font-semibold">This page doesn't exist</h1>
        <p className="mt-1 text-ink-2">It may have been deleted, or the link has a typo.</p>
        <Link href="/" className="btn btn-primary mt-5 inline-flex">Go to Today</Link>
      </div>
    </div>
  );
}
