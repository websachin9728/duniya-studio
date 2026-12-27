"use client";
import { AnimatePresence, motion } from "motion/react";
import { CheckCircle2, CloudUpload, FileText, FolderOpen, ImageIcon, Pause, Play, Plus, RotateCcw, Trash2, Video, XCircle } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { api, fmtBytes, fmtDate, todayIST } from "@/lib/client";
import { Card, Empty, Modal, PageHeader, Spinner, StatusBadge, clsx } from "@/components/ui";

type Item = {
  key: string; date: string; position: number; folder: string; title: string; description: string;
  video?: File; thumb?: File; txt?: File;
  include: boolean; existing?: { id: number; status: string } | null;
  state: "waiting" | "creating" | "thumb" | "video" | "done" | "error" | "skipped";
  progress: number; speed: number; error?: string; videoId?: number;
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VIDEO_RE = /\.(mp4|mov|m4v|webm|mkv)$/i;
const IMG_RE = /\.(jpe?g|png)$/i;

const videoMime = (f: File) => f.type.startsWith("video/") ? f.type : /\.mov$/i.test(f.name) ? "video/quicktime" : /\.webm$/i.test(f.name) ? "video/webm" : "video/mp4";
const imgMime = (f: File) => /\.png$/i.test(f.name) ? "image/png" : "image/jpeg";
const titleFrom = (s: string) => s.replace(/\.[^.]+$/, "").replace(/^\d+[\s._-]+/, "").replace(/_/g, " ").trim();

/* walk a dropped folder tree (Chrome/Safari) */
async function walk(entry: any, path = ""): Promise<{ file: File; path: string }[]> {
  if (entry.isFile) return [{ file: await new Promise<File>((res, rej) => entry.file(res, rej)), path: path + entry.name }];
  const reader = entry.createReader();
  const out: { file: File; path: string }[] = [];
  for (;;) {
    const batch: any[] = await new Promise((res, rej) => reader.readEntries(res, rej));
    if (!batch.length) break;
    for (const e of batch) out.push(...(await walk(e, `${path}${entry.name}/`)));
  }
  return out;
}

/* turn file paths into one item per video folder: <date>/<NN_Name>/files */
function group(files: { file: File; path: string }[], fallbackDate: string) {
  const map = new Map<string, Partial<Item> & { files: File[] }>();
  for (const { file, path } of files) {
    if (file.name.startsWith(".")) continue;
    const parts = path.split("/").filter(Boolean);
    const di = parts.findIndex((p) => DATE_RE.test(p));
    let date = fallbackDate, folder: string;
    if (di >= 0) { date = parts[di]; folder = parts[di + 1] && di + 1 < parts.length - 1 ? parts[di + 1] : titleFrom(file.name); }
    else folder = parts.length > 1 ? parts[parts.length - 2] : file.name.replace(/\.[^.]+$/, "");
    if (["Uploaded", "Lost and Found"].includes(folder) || parts.includes("Uploaded")) continue;
    const key = `${date}/${folder}`;
    if (!map.has(key)) map.set(key, { key, date, folder, files: [] });
    map.get(key)!.files.push(file);
  }
  const items: Item[] = [];
  for (const g of map.values()) {
    const video = g.files.filter((f) => VIDEO_RE.test(f.name)).sort((a, b) => b.size - a.size)[0];
    if (!video) continue;
    const thumb = g.files.find((f) => IMG_RE.test(f.name) && /thumb/i.test(f.name)) ?? g.files.find((f) => IMG_RE.test(f.name));
    const txt = g.files.find((f) => /\.txt$/i.test(f.name));
    const pos = Number(/^(\d+)/.exec(g.folder!)?.[1] || 0);
    items.push({ key: g.key!, date: g.date!, folder: g.folder!, position: pos, title: titleFrom(g.folder!), description: "", video, thumb, txt, include: true, state: "waiting", progress: 0, speed: 0 });
  }
  items.sort((a, b) => a.date.localeCompare(b.date) || a.position - b.position || a.folder.localeCompare(b.folder));
  /* number the ones without NN_ after the numbered ones of their day */
  const next: Record<string, number> = {};
  for (const it of items) next[it.date] = Math.max(next[it.date] || 0, it.position);
  for (const it of items) if (!it.position) it.position = ++next[it.date];
  return items;
}

export default function UploadPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [drag, setDrag] = useState(false);
  const [date, setDate] = useState(todayIST());
  const [running, setRunning] = useState(false);
  const [manual, setManual] = useState(false);
  const stopRef = useRef(false);
  const dirInput = useRef<HTMLInputElement>(null);

  const patch = useCallback((key: string, p: Partial<Item>) => setItems((list) => list.map((i) => (i.key === key ? { ...i, ...p } : i))), []);

  /* read txt files and match with what is already on Drive */
  const load = useCallback(async (raw: { file: File; path: string }[]) => {
    const found = group(raw, date);
    if (!found.length) { toast.error("No video files found. Drop a day folder like 2026-12-28 or a video folder."); return; }
    for (const it of found) {
      if (it.txt) {
        const text = (await it.txt.text()).replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").trim();
        it.description = text;
        it.title = text.split("\n")[0].trim() || it.title;
      }
    }
    try {
      const { videos } = await api("videos.list", { status: "all" });
      for (const it of found) {
        const ex = videos.find((v: any) => v.post_date === it.date && v.position === it.position);
        it.existing = ex ? { id: ex.id, status: ex.status } : null;
        if (ex && ["ready", "posted"].includes(ex.status)) { it.include = false; it.state = "skipped"; }
      }
    } catch (e: any) { toast.error(e.message); }
    setItems((old) => [...old.filter((o) => !found.some((f) => f.key === o.key)), ...found]);
    toast.success(`${found.length} video${found.length > 1 ? "s" : ""} found`);
  }, [date]);

  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault(); setDrag(false);
    const entries = [...e.dataTransfer.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
    const files = (await Promise.all(entries.map((en) => walk(en)))).flat();
    load(files);
  };

  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files || [])].map((f) => ({ file: f, path: (f as any).webkitRelativePath || f.name }));
    e.target.value = "";
    load(files);
  };

  /* upload one file in chunks through the app to Google Drive */
  async function sendFile(videoId: number, kind: "video" | "thumb", file: File, onProgress: (p: number, speed: number) => void) {
    const mime = kind === "video" ? videoMime(file) : imgMime(file);
    const { session, chunk } = await api("upload.start", { video_id: videoId, kind, size: file.size, mime, name: file.name });
    let offset = 0, tries = 0;
    const t0 = performance.now();
    while (offset < file.size) {
      if (stopRef.current) throw new Error("Paused");
      try {
        const r = await fetch(`/api/upload/${session}?o=${offset}`, { method: "PUT", headers: { "x-ds": "1", "content-type": "application/octet-stream" }, body: file.slice(offset, offset + chunk) });
        const j = await r.json();
        if (!j.ok) throw new Error(j.error);
        offset = j.received; tries = 0;
        onProgress(offset / file.size, offset / ((performance.now() - t0) / 1000));
        if (j.done) return;
      } catch (e: any) {
        if (++tries > 5 || /expired|not found/i.test(e.message)) throw e;
        await new Promise((r) => setTimeout(r, 1500 * tries));
      }
    }
  }

  const start = async () => {
    stopRef.current = false; setRunning(true);
    const todo = items.filter((i) => i.include && i.state !== "done");
    let ok = 0;
    for (const it of todo) {
      if (stopRef.current) break;
      try {
        let id = it.existing && !["ready", "posted"].includes(it.existing.status) ? it.existing.id : it.videoId;
        if (!id) {
          patch(it.key, { state: "creating", error: undefined });
          id = (await api("videos.create", { date: it.date, title: it.title, description: it.description, position: it.position })).video.id;
          patch(it.key, { videoId: id });
        }
        if (it.thumb) {
          if (it.thumb.size > 2 * 1024 * 1024) toast.warning(`${it.title}: thumbnail is over 2 MB, skipped (YouTube limit)`);
          else { patch(it.key, { state: "thumb", progress: 0 }); await sendFile(id!, "thumb", it.thumb, () => {}); }
        }
        patch(it.key, { state: "video", progress: 0 });
        await sendFile(id!, "video", it.video!, (p, speed) => patch(it.key, { progress: p, speed }));
        patch(it.key, { state: "done", progress: 1 });
        ok++;
      } catch (e: any) {
        patch(it.key, { state: e.message === "Paused" ? "waiting" : "error", error: e.message });
        if (e.message !== "Paused") toast.error(`${it.title}: ${e.message}`);
      }
    }
    setRunning(false);
    if (ok) toast.success(`${ok} video${ok > 1 ? "s" : ""} uploaded to Drive. They will post on schedule.`);
  };

  useEffect(() => {
    if (!running) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);

  const chosen = items.filter((i) => i.include);
  const total = chosen.reduce((s, i) => s + (i.video?.size || 0), 0);
  const sent = chosen.reduce((s, i) => s + (i.video?.size || 0) * (i.state === "done" ? 1 : i.progress), 0);

  return (
    <>
      <PageHeader title="Upload" sub="Drop day folders from Duniya_Diaries. Each video folder needs the video; Thumbnail.jpg and Description_Hashtags.txt are picked up automatically.">
        <button className="btn btn-ghost" onClick={() => setManual(true)}><Plus className="size-4" /> Add one video</button>
      </PageHeader>

      <motion.div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={onDrop}
        animate={{ scale: drag ? 1.01 : 1, borderColor: drag ? "rgba(236,72,153,.7)" : "rgba(255,255,255,.12)" }}
        className="relative mb-6 overflow-hidden rounded-3xl border-2 border-dashed bg-white/[.02] p-10 text-center"
      >
        <AnimatePresence>{drag && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-gradient-to-br from-amber-500/10 to-pink-500/15" />}</AnimatePresence>
        <motion.div animate={{ y: drag ? -6 : [0, -6, 0] }} transition={drag ? {} : { duration: 3, repeat: Infinity }} className="relative mx-auto mb-4 grid size-16 place-items-center rounded-2xl bg-gradient-to-br from-amber-500 to-pink-500 shadow-xl shadow-pink-500/30">
          <CloudUpload className="size-7" />
        </motion.div>
        <div className="relative text-lg font-semibold">Drop folders here</div>
        <p className="relative mt-1 text-sm text-[var(--color-muted)]">e.g. the whole <b>2026-12-28</b> folder, several days at once, or single video folders</p>
        <div className="relative mt-5 flex flex-wrap items-center justify-center gap-3">
          <button className="btn btn-ghost" onClick={() => dirInput.current?.click()}><FolderOpen className="size-4" /> Choose folder</button>
          <div className="flex items-center gap-2 text-sm text-[var(--color-muted)]">
            Date for folders without a date:
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="input w-auto py-1.5" />
          </div>
        </div>
        <input ref={dirInput} type="file" {...{ webkitdirectory: "" }} multiple hidden onChange={onPick} />
      </motion.div>

      {items.length > 0 && (
        <Card className="p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 p-5">
            <div>
              <div className="font-semibold">{chosen.length} of {items.length} selected · {fmtBytes(total)}</div>
              {running && <div className="text-xs text-[var(--color-muted)]">{fmtBytes(sent)} sent · keep this tab open</div>}
            </div>
            <div className="flex gap-2">
              {!running && <button className="btn btn-ghost" onClick={() => setItems([])}><Trash2 className="size-4" /> Clear</button>}
              {running
                ? <button className="btn btn-ghost" onClick={() => { stopRef.current = true; }}><Pause className="size-4" /> Pause</button>
                : <button className="btn btn-primary" disabled={!chosen.some((i) => i.state !== "done")} onClick={start}><Play className="size-4" /> Start upload</button>}
            </div>
          </div>
          {running && total > 0 && (
            <div className="h-1 bg-white/5"><motion.div className="progress-bar h-full" animate={{ width: `${(sent / total) * 100}%` }} /></div>
          )}
          <ul className="divide-y divide-white/5">
            <AnimatePresence initial={false}>
              {items.map((it, i) => (
                <motion.li key={it.key} layout initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, height: 0 }} transition={{ delay: Math.min(i, 10) * 0.03 }} className={clsx("flex flex-wrap items-center gap-4 p-4", !it.include && "opacity-45")}>
                  <input type="checkbox" checked={it.include} disabled={running} onChange={(e) => patch(it.key, { include: e.target.checked, state: e.target.checked && it.state === "skipped" ? "waiting" : it.state })} className="size-4 accent-pink-500" />
                  <Preview file={it.thumb} title={it.title} />
                  <div className="min-w-0 flex-1">
                    <input value={it.title} disabled={running || it.state === "done"} onChange={(e) => patch(it.key, { title: e.target.value })} className="w-full truncate bg-transparent font-medium outline-none focus:text-amber-200" />
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--color-muted)]">
                      <span>{fmtDate(it.date)} · #{it.position}</span>
                      <span className="flex items-center gap-1"><Video className="size-3" />{fmtBytes(it.video?.size)}</span>
                      <span className={clsx("flex items-center gap-1", !it.thumb && "text-amber-400")}><ImageIcon className="size-3" />{it.thumb ? "thumbnail" : "no thumbnail"}</span>
                      <span className={clsx("flex items-center gap-1", !it.txt && "text-amber-400")}><FileText className="size-3" />{it.txt ? `${it.description.length} chars` : "no description"}</span>
                      {it.existing && <span className="flex items-center gap-1">already in app: <StatusBadge status={it.existing.status} /></span>}
                    </div>
                    {it.state === "video" && (
                      <div className="mt-2 flex items-center gap-3">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10"><motion.div className="progress-bar h-full rounded-full" animate={{ width: `${it.progress * 100}%` }} transition={{ ease: "linear" }} /></div>
                        <span className="w-28 text-right text-xs tabular-nums text-[var(--color-muted)]">{Math.round(it.progress * 100)}% · {fmtBytes(it.speed)}/s</span>
                      </div>
                    )}
                    {it.error && it.state === "error" && <div className="mt-1 text-xs text-red-400">{it.error}</div>}
                  </div>
                  <StateIcon item={it} onRetry={() => patch(it.key, { state: "waiting", include: true, error: undefined })} />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </Card>
      )}

      {!items.length && (
        <Card delay={0.1}>
          <Empty icon={<FolderOpen className="size-6" />} title="How it works" text="Videos go to your Google Drive folder. The poster then takes one per slot (10 AM, 1 PM, 4 PM, 8 PM IST) and posts it to every platform that is switched on." />
        </Card>
      )}

      <ManualAdd open={manual} onClose={() => setManual(false)} onAdd={(it) => { setItems((l) => [...l, it]); setManual(false); }} defaultDate={date} />
    </>
  );
}

function StateIcon({ item, onRetry }: { item: Item; onRetry: () => void }) {
  const s = item.state;
  if (s === "done") return <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring" }}><CheckCircle2 className="size-6 text-emerald-400" /></motion.span>;
  if (s === "error") return <button onClick={onRetry} title="Try again" className="flex items-center gap-1 text-xs text-red-300"><XCircle className="size-5" /><RotateCcw className="size-4" /></button>;
  if (s === "creating" || s === "thumb") return <span className="flex items-center gap-2 text-xs text-[var(--color-muted)]"><Spinner /> {s === "creating" ? "Creating" : "Thumbnail"}</span>;
  if (s === "video") return <Spinner className="size-5 text-pink-400" />;
  if (s === "skipped") return <span className="text-xs text-[var(--color-muted)]">skip</span>;
  return <span className="text-xs text-[var(--color-muted)]">waiting</span>;
}

function Preview({ file, title }: { file?: File; title: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!file) return;
    const u = URL.createObjectURL(file); setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return (
    <div className="relative h-12 w-20 shrink-0 overflow-hidden rounded-lg bg-gradient-to-br from-amber-500/30 to-pink-500/30">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url ? <img src={url} alt="" className="size-full object-cover" /> : <span className="absolute inset-0 grid place-items-center text-[10px] font-bold">{title.slice(0, 2).toUpperCase()}</span>}
    </div>
  );
}

function ManualAdd({ open, onClose, onAdd, defaultDate }: { open: boolean; onClose: () => void; onAdd: (it: Item) => void; defaultDate: string }) {
  const [f, setF] = useState({ date: defaultDate, title: "", description: "" });
  const [video, setVideo] = useState<File>();
  const [thumb, setThumb] = useState<File>();
  useEffect(() => { if (open) { setF({ date: defaultDate, title: "", description: "" }); setVideo(undefined); setThumb(undefined); } }, [open, defaultDate]);
  const add = () => {
    if (!video || !f.title.trim()) { toast.error("Title and video are required"); return; }
    onAdd({ key: `manual-${Date.now()}`, date: f.date, position: 0, folder: f.title, title: f.title.trim(), description: f.description.trim() ? `${f.title.trim()}\n\n${f.description.trim()}` : "", video, thumb, include: true, state: "waiting", progress: 0, speed: 0, existing: null });
  };
  return (
    <Modal open={open} onClose={onClose} title="Add one video">
      <div className="space-y-4">
        <div><label className="lbl">Post date</label><input type="date" className="input" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
        <div><label className="lbl">Title</label><input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="First line of the post" /></div>
        <div><label className="lbl">Description and #hashtags</label><textarea className="input min-h-28" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
        <div className="grid grid-cols-2 gap-3">
          <label className="glass glass-hover cursor-pointer p-4 text-center text-sm"><Video className="mx-auto mb-1 size-5" />{video ? video.name : "Choose video"}<input type="file" accept="video/*" hidden onChange={(e) => setVideo(e.target.files?.[0])} /></label>
          <label className="glass glass-hover cursor-pointer p-4 text-center text-sm"><ImageIcon className="mx-auto mb-1 size-5" />{thumb ? thumb.name : "Thumbnail (optional)"}<input type="file" accept="image/jpeg,image/png" hidden onChange={(e) => setThumb(e.target.files?.[0])} /></label>
        </div>
        <button className="btn btn-primary w-full" onClick={add}>Add to list</button>
      </div>
    </Modal>
  );
}
