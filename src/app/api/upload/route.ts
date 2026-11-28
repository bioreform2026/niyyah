import { NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { currentUser } from "@/lib/auth";

const ALLOWED = [
  "image/png", "image/jpeg", "image/webp", "image/gif",
  "application/pdf", "text/plain", "text/csv",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/msword", "application/vnd.ms-excel", "application/zip",
];

/** Issues a short-lived upload token for one file, into a folder named after the item it belongs to. */
export async function POST(req: Request) {
  const body = (await req.json()) as HandleUploadBody;
  try {
    const result = await handleUpload({
      body, request: req,
      onBeforeGenerateToken: async (pathname) => {
        const me = await currentUser();
        if (!me) throw new Error("Sign in required");
        if (!/^niyyah\/(task|request|page)\/[0-9a-f-]{36}\/[^/]{1,200}$/.test(pathname)) throw new Error("Bad upload path");
        return { allowedContentTypes: ALLOWED, maximumSizeInBytes: 25 * 1024 * 1024, addRandomSuffix: true, tokenPayload: JSON.stringify({ uid: me.id }) };
      },
      onUploadCompleted: async () => { /* the file is registered by the addAttachment action */ },
    });
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Upload refused" }, { status: 400 });
  }
}
