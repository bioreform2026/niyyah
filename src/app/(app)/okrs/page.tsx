import { redirect } from "next/navigation";

/** OKRs and the goals map are one page now. */
export default async function OkrsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const q = new URLSearchParams(await searchParams).toString();
  redirect(`/goals${q ? `?${q}` : ""}`);
}
