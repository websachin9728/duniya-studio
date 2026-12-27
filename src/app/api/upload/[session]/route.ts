import { NextResponse, type NextRequest } from "next/server";
import { exec, logActivity, row } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { decrypt } from "@/lib/crypto";
import { Google } from "@/lib/google";

export const dynamic = "force-dynamic";

type Session = { id: number; user_id: number; video_id: number; kind: string; file_name: string; size: number; session_url: string; bytes_sent: number };

/* One chunk of a file: forwarded to the Google resumable session. ?o=<offset> */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ session: string }> }) {
  try {
    if (req.headers.get("x-ds") !== "1") return NextResponse.json({ ok: false, error: "Bad request" }, { status: 403 });
    const user = await currentUser();
    if (!user) return NextResponse.json({ ok: false, error: "Please log in" }, { status: 401 });
    const s = await row<Session>("SELECT * FROM upload_sessions WHERE id = ? AND user_id = ? AND status = 'open'", [Number((await params).session), user.id]);
    if (!s) return NextResponse.json({ ok: false, error: "Upload session not found, start the file again" }, { status: 404 });
    const g = new Google(user.id);
    const url = decrypt(s.session_url);
    const size = Number(s.size);
    const offset = Number(req.nextUrl.searchParams.get("o") || 0);
    const bytes = new Uint8Array(await req.arrayBuffer());
    if (offset !== Number(s.bytes_sent)) {
      /* out of step (a reply got lost): ask Google where it is */
      const r = await g.sendChunk(url, new Uint8Array(), 0, size);
      await exec("UPDATE upload_sessions SET bytes_sent = ? WHERE id = ?", [r.received, s.id]);
      return NextResponse.json({ ok: true, received: r.received, done: false, resync: true });
    }
    const r = await g.sendChunk(url, bytes, offset, size);
    const done = r.received >= size && Boolean(r.fileId);
    await exec("UPDATE upload_sessions SET bytes_sent = ?, drive_file_id = ?, status = ? WHERE id = ?", [r.received, r.fileId, done ? "done" : "open", s.id]);
    if (done) {
      if (s.kind === "thumb") await exec("UPDATE videos SET has_thumbnail = 1 WHERE id = ?", [s.video_id]);
      else if (s.kind === "audio") {
        await exec("UPDATE videos SET audio_name = ? WHERE id = ?", [s.file_name, s.video_id]);
        await logActivity(user.id, "uploaded", `Background audio added: ${s.file_name}`, s.video_id);
      }
      else {
        await exec("UPDATE videos SET status = 'ready' WHERE id = ?", [s.video_id]);
        await logActivity(user.id, "uploaded", `Uploaded ${s.file_name} (${Math.round(size / 1048576)} MB)`, s.video_id);
      }
    }
    return NextResponse.json({ ok: true, received: r.received, done });
  } catch (e: any) {
    console.error("[upload]", e);
    return NextResponse.json({ ok: false, error: e.message }, { status: 500 });
  }
}
