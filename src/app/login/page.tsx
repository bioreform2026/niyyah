import { redirect } from "next/navigation";
import { count } from "drizzle-orm";
import { db, schema } from "@/db";
import { currentUser } from "@/lib/auth";
import { LoginForm } from "@/components/login-form";
import { AuthFrame } from "@/components/auth-frame";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await currentUser()) redirect("/");
  const [{ n }] = await db.select({ n: count() }).from(schema.users);
  if (n === 0) redirect("/setup");
  return (
    <AuthFrame title="Sign in" sub="Use the email your admin added you with.">
      <LoginForm />
    </AuthFrame>
  );
}
