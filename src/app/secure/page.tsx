import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { AuthFrame } from "@/components/auth-frame";
import { TwoStep } from "@/components/security-client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Set up two-step sign-in" };

export default async function SecurePage() {
  const me = await requireUser();
  if (me.mfaEnabledAt) redirect("/");
  return (
    <AuthFrame title="One more step" sub="Your workspace asks everyone to use two-step sign-in. It takes a minute.">
      <TwoStep enabled={false} codesLeft={0} required />
    </AuthFrame>
  );
}
