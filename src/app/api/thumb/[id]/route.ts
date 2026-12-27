import { type NextRequest } from "next/server";
import { currentUser } from "@/lib/auth";
import { Google } from "@/lib/google";
import { videoFor } from "@/lib/videos";

export const dynamic = "force-dynamic";

/* The video's thumbnail from its Drive folder (Drive files are private, so the app proxies them). */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return new Response("Please log in", { status: 401 });
  try {
    const v = await videoFor(user.id, Number((await params).id));
    if (!v.drive_folder_id) return new Response("No folder", { status: 404 });
    const g = new Google(user.id);
    const img = (await g.list(v.drive_folder_id)).find((f) => /^image\/(jpeg|png)$/.test(f.mimeType));
    if (!img) return new Response("No thumbnail", { status: 404 });
    return new Response(await g.bytes(img.id), { headers: { "Content-Type": img.mimeType, "Cache-Control": "private, max-age=3600" } });
  } catch (e: any) {
    return new Response(e.message, { status: e.status || 500 });
  }
}
