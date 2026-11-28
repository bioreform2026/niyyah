import { redirect } from "next/navigation";
import { count } from "drizzle-orm";
import { db, schema } from "@/db";
import { setupFirstAdmin } from "@/lib/actions";
import { AuthForm } from "@/components/auth-form";
import { AuthFrame } from "@/components/auth-frame";

export const dynamic = "force-dynamic";
export const metadata = { title: "Set up" };

export default async function SetupPage() {
  const [{ n }] = await db.select({ n: count() }).from(schema.users);
  if (n > 0) redirect("/login");
  return (
    <AuthFrame title="Set up Niyyah" sub="Create the first admin account. You'll add the rest of the team from inside.">
      <AuthForm action={setupFirstAdmin} submit="Create admin account"
        fields={[
          { name: "name", label: "Full name", autoComplete: "name" },
          { name: "email", label: "Email", type: "email", autoComplete: "email" },
          { name: "password", label: "Password (10+ characters)", type: "password", autoComplete: "new-password" },
        ]}
        extra={<label className="flex items-center gap-2 text-ink-2"><input type="checkbox" name="faithMode" defaultChecked className="accent-forest" /> Show salah features for me</label>} />
    </AuthFrame>
  );
}
