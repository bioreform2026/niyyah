import { eq } from "drizzle-orm";
import { get } from "@vercel/blob";
import { db, schema } from "@/db";
import { currentUser } from "@/lib/auth";

const INLINE = /^(image\/(png|jpeg|webp|gif)|application\/pdf|text\/plain)$/;

/** Files are private in storage; signed-in team members read them through here. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await currentUser();
  if (!me) return new Response("Sign in required", { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 });
  const [a] = await db.select().from(schema.attachments).where(eq(schema.attachments.id, id));
  if (!a || (a.deletedAt && me.role !== "admin")) return new Response("Not found", { status: 404 });
  const file = await get(a.url, { access: "private" });
  if (!file) return new Response("Not found", { status: 404 });
  const type = a.contentType && /^[\w.+-]+\/[\w.+-]+$/.test(a.contentType) ? a.contentType : "application/octet-stream";
  const name = encodeURIComponent(a.name);
  return new Response(file.stream, {
    headers: {
      "content-type": type,
      "content-disposition": `${INLINE.test(type) ? "inline" : "attachment"}; filename*=UTF-8''${name}`,
      "x-content-type-options": "nosniff",
      "content-security-policy": "sandbox; default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
      "cache-control": "private, max-age=300",
    },
  });
}
