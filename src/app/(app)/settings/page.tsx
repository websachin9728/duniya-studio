"use client";
import { AnimatePresence, motion } from "motion/react";
import { CalendarDays, CheckCircle2, Clock, Eye, Music, Plus, Trash2, GitBranch, KeyRound, ListVideo, Lock, RefreshCw, Save, ShieldCheck, Wifi, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, todayIST, useApi } from "@/lib/client";
import { hoursFor, parseWin, type Special } from "@/lib/plan";
import { AsyncButton, Card, Modal, PLATFORM_UI, PageHeader, PasswordInput, Skeleton, Toggle, clsx, type PlatformKey } from "@/components/ui";
import { SETUP_GUIDES } from "@/components/guides";
import { CATEGORIES } from "@/components/formats";

/* same checks as the server, shown while typing */
const RULES: Record<string, [RegExp, string]> = {
  google_client_id: [/^\d+-\w+\.apps\.googleusercontent\.com$/, "Should end with .apps.googleusercontent.com"],
  google_client_secret: [/^GOCSPX-[\w-]+$/, "Should start with GOCSPX-"],
  google_refresh_token: [/^1\/\/[\w-]+$/, "Should start with 1//"],
  drive_root_folder_id: [/(^[\w-]{20,}$)|folders\/[\w-]+/, "Paste the folder link or its ID"],
  fb_token: [/^EAA\w+$/, "Should start with EAA, no spaces"],
  fb_page_id: [/^\d{6,}$/, "Only digits"],
  ig_user_id: [/^\d{6,}$/, "Only digits"],
  github_repo: [/^[\w.-]+\/[\w.-]+$/, "Write it as owner/repo"],
  github_token: [/^(github_pat_|ghp_)\w+$/, "Should start with github_pat_"],
};
const formatHint = (k: string, v: string) => (v && !v.startsWith("••") && RULES[k] && !RULES[k][0].test(v.trim()) ? RULES[k][1] : "");

export default function SettingsPage() {
  const { data, reload } = useApi("settings.get");
  const [vals, setVals] = useState<Record<string, string>>({});
  const [on, setOn] = useState<Record<string, boolean>>({});
  const [checks, setChecks] = useState<Record<string, any> | null>(null);
  const [reveal, setReveal] = useState<string | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("google")) toast.success(q.get("google") === "ok-synced" ? "Google reconnected and copied to GitHub" : "Google reconnected");
    if (q.get("error")) toast.error(q.get("error")!);
    if (q.toString()) window.history.replaceState(null, "", "/settings");
  }, []);

  useEffect(() => {
    if (!data) return;
    setVals(Object.fromEntries(Object.entries(data.settings).map(([k, v]: any) => [k, v.value])));
    setOn(Object.fromEntries(Object.entries(data.platforms).map(([k, v]: any) => [k, v.on])));
  }, [data]);

  if (!data) return <div className="space-y-6"><Skeleton className="h-10 w-48" /><Skeleton className="h-40" /><Skeleton className="h-96" /></div>;

  const dirty = Object.entries(data.settings).some(([k, v]: any) => vals[k] !== v.value) || Object.entries(data.platforms).some(([k, v]: any) => on[k] !== v.on);
  const save = async () => {
    try {
      const r = await api("settings.save", { ...vals, ...Object.fromEntries(Object.entries(on).map(([k, v]) => [`enable_${k}`, v])) });
      toast.success(data.github ? "Saved and copied to GitHub" : "Saved (secrets are stored encrypted)");
      if (r.warning) toast.warning(r.warning);
      await reload();
    } catch (e: any) { toast.error(e.message); }
  };
  const test = async () => {
    try { const r = await api("settings.test"); setChecks(r.live.checks); const bad = Object.values(r.live.checks).filter((c: any) => !c.ok).length; bad ? toast.error(`${bad} connection(s) failed`) : toast.success("All connections work"); }
    catch (e: any) { toast.error(e.message); }
  };

  const groups = new Map<string, [string, any][]>();
  for (const e of Object.entries(data.settings) as [string, any][]) groups.set(e[1].group, [...(groups.get(e[1].group) || []), e]);

  return (
    <>
      <PageHeader title="Settings" sub="Your own keys and channels. Secrets are encrypted in the database and never shown in full.">
        <AsyncButton onClick={test} disabled={dirty}><Wifi className="size-4" /> Test connections</AsyncButton>
      </PageHeader>

      <Card className="mb-6">
        <h3 className="mb-1 font-semibold">Where to post</h3>
        <p className="mb-4 text-sm text-[var(--color-muted)]">Use any one platform or all three. Switched-off platforms are skipped by the poster.</p>
        <div className="grid gap-3 md:grid-cols-3">
          {(Object.keys(PLATFORM_UI) as PlatformKey[]).map((p) => {
            const P = PLATFORM_UI[p];
            const c = checks?.[p === "youtube" ? "youtube" : p === "facebook" ? "facebook" : "instagram"];
            return (
              <motion.div key={p} whileHover={{ y: -2 }} className={clsx("flex items-center gap-3 rounded-2xl border p-4 transition-colors", on[p] ? "border-white/15 bg-white/[.04]" : "border-white/5 opacity-60")}>
                <P.Icon className={clsx("size-6", P.color)} />
                <div className="flex-1">
                  <div className="font-medium">{P.label}</div>
                  {c && <div className={clsx("flex items-center gap-1 text-xs", c.ok ? "text-emerald-400" : "text-red-400")}>{c.ok ? <><CheckCircle2 className="size-3" /> Works</> : <><XCircle className="size-3" /> {c.error.slice(0, 60)}</>}</div>}
                </div>
                <Toggle on={!!on[p]} onChange={(v) => setOn({ ...on, [p]: v })} />
              </motion.div>
            );
          })}
        </div>
        {on.instagram && <p className="mt-3 text-xs text-amber-300/80">Instagram needs an Instagram Business/Creator account linked to your Facebook Page, and the token needs instagram_basic + instagram_content_publish.</p>}
      </Card>

      <PostingCard initial={data.posting} />

      <div className="grid gap-6 lg:grid-cols-2">
        {[...groups.entries()].map(([g, fields], gi) => (
          <Card key={g} delay={0.05 * gi}>
            <h3 className="mb-4 flex items-center gap-2 font-semibold"><KeyRound className="size-4 text-amber-400" />{g}</h3>
            {SETUP_GUIDES[g] && <div className="mb-5">{SETUP_GUIDES[g]}</div>}
            {g.startsWith("Google") && data.settings.google_client_id?.set && (
              <div className="mb-5 flex items-center gap-3 rounded-xl bg-white/[.04] p-3 text-xs text-[var(--color-muted)]">
                <a href="/api/google/connect" className="btn btn-ghost shrink-0 py-1.5 text-xs"><RefreshCw className="size-3.5" /> Reconnect Google</a>
                Log in to Google again: fills the refresh token for you and allows playlists.
              </div>
            )}
            {g.startsWith("GitHub") && data.github && (
              <div className="mb-5 flex items-center gap-3 rounded-xl bg-white/[.04] p-3 text-xs text-[var(--color-muted)]">
                <AsyncButton className="btn btn-ghost shrink-0 py-1.5 text-xs" onClick={async () => { try { const r = await api("github.sync"); toast.success(`${r.synced} keys copied to GitHub`); } catch (e: any) { toast.error(e.message); } }}><GitBranch className="size-3.5" /> Copy keys to GitHub</AsyncButton>
                Done on every Save too.
              </div>
            )}
            <div className="space-y-4">
              {fields.map(([k, d]) => (
                <div key={k}>
                  <label className="lbl flex items-center gap-2">{d.label}{d.secret && <Lock className="size-3" />}{d.set && <CheckCircle2 className="size-3 text-emerald-400" />}</label>
                  <div className="flex gap-2">
                    <input className="input font-mono text-[13px]" value={vals[k] ?? ""} onChange={(e) => setVals({ ...vals, [k]: e.target.value })} onFocus={(e) => d.secret && e.target.value.startsWith("••") && e.target.select()} placeholder={d.secret ? "paste to replace" : ""} spellCheck={false} autoComplete="off" />
                    {d.secret && d.set && <button className="btn btn-ghost px-3" title="Show" onClick={() => setReveal(k)}><Eye className="size-4" /></button>}
                  </div>
                  {formatHint(k, vals[k] ?? "") ? <p className="mt-1 text-[11px] text-red-400">⚠ {formatHint(k, vals[k] ?? "")}</p> : <p className="mt-1 text-[11px] text-[var(--color-muted)]">{d.help}</p>}
                </div>
              ))}
            </div>
          </Card>
        ))}
        <PasswordCard />
      </div>

      <SaveBar dirty={dirty} onSave={save} label="Save keys" />

      <RevealModal name={reveal} label={reveal ? data.settings[reveal].label : ""} onClose={() => setReveal(null)} />
    </>
  );
}

const HOURS = Array.from({ length: 14 }, (_, i) => `${String(9 + i).padStart(2, "0")}:00`);
const label12 = (hm: string) => { const h = Number(hm.slice(0, 2)); return `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`; };

/* When and how videos go out. Saved here and on the Drive folder, where the poster reads it on every run. */
function PostingCard({ initial }: { initial: any }) {
  const [f, setF] = useState(initial);
  const { data: pl } = useApi("yt.playlists");
  useEffect(() => setF(initial), [initial]);
  const slots: string[] = f.slots.split(",").filter(Boolean);
  const toggle = (h: string) => setF({ ...f, slots: (slots.includes(h) ? slots.filter((s) => s !== h) : [...slots, h]).sort().join(",") });
  const special: Special[] = (() => { try { return JSON.parse(f.special || "[]"); } catch { return []; } })();
  const setSpecial = (l: Special[]) => setF({ ...f, special: JSON.stringify(l) });
  const [ws, we] = String(f.window || "10-22").split("-").map(Number);
  const dirty = JSON.stringify(f) !== JSON.stringify(initial);
  const preview = (n: number) => hoursFor({ mode: "auto", hours: parseWin(f.window), special: false }, n).map((h) => label12(`${String(h).padStart(2, "0")}:00`)).join(", ");
  return (
    <Card className="mb-6">
      <div className="mb-4">
        <h3 className="flex items-center gap-2 font-semibold"><Clock className="size-4 text-amber-400" />Posting</h3>
        <p className="mt-1 text-sm text-[var(--color-muted)]">When videos go out (IST). The poster reads this on every run, no code change needed.</p>
      </div>

      <div className="mb-4 inline-flex rounded-xl bg-white/[.05] p-1">
        {([["auto", "Auto: as many as I upload"], ["fixed", "Fixed times"]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setF({ ...f, mode: k })} className={clsx("relative rounded-lg px-4 py-1.5 text-sm font-medium transition-colors", f.mode === k ? "text-white" : "text-[var(--color-muted)] hover:text-white")}>
            {f.mode === k && <motion.span layoutId="mode-pill" className="absolute inset-0 rounded-lg bg-gradient-to-r from-amber-500/30 to-pink-500/30" />}
            <span className="relative">{l}</span>
          </button>
        ))}
      </div>

      {f.mode === "auto" ? (
        <div>
          <p className="mb-3 text-sm text-[var(--color-muted)]">Each day&apos;s videos are spread evenly between these hours. Upload 2 for a day and 2 go out, upload 8 and 8 go out. Other days are not affected.</p>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm">Between</span>
            <select className="input w-auto" value={ws} onChange={(e) => setF({ ...f, window: `${Math.min(Number(e.target.value), we)}-${we}` })}>
              {HOURS.map((h) => <option key={h} value={Number(h.slice(0, 2))}>{label12(h)}</option>)}
            </select>
            <span className="text-sm">and</span>
            <select className="input w-auto" value={we} onChange={(e) => setF({ ...f, window: `${ws}-${Math.max(Number(e.target.value), ws)}` })}>
              {HOURS.map((h) => <option key={h} value={Number(h.slice(0, 2))}>{label12(h)}</option>)}
            </select>
            <span className="text-xs text-[var(--color-muted)]">up to {we - ws + 1} a day</span>
          </div>
          <div className="mt-3 grid gap-1 rounded-xl bg-white/[.04] p-3 text-xs text-[var(--color-muted)]">
            {[1, 2, 3, 5].map((n) => <div key={n}><b className="text-white">{n} video{n > 1 ? "s" : ""}</b> → {preview(n)}</div>)}
          </div>
        </div>
      ) : (
        <div>
          <label className="lbl">Posting times · {slots.length} a day</label>
          <div className="flex flex-wrap gap-2">
            {HOURS.map((h) => (
              <motion.button key={h} whileTap={{ scale: 0.92 }} onClick={() => toggle(h)}
                className={clsx("rounded-xl border px-3 py-1.5 text-sm tabular-nums transition-colors", slots.includes(h) ? "border-amber-400/50 bg-amber-400/15 text-amber-200" : "border-white/10 text-[var(--color-muted)] hover:border-white/25 hover:text-white")}>
                {label12(h)}
              </motion.button>
            ))}
          </div>
          <p className="mt-2 text-xs text-[var(--color-muted)]">One video per time, in folder order. Every video keeps its own time: if one fails or misses its time, the others do not move. Extra videos (more than the times) wait on the Videos page for you to pick a time.</p>
        </div>
      )}

      <div className="mt-6 rounded-2xl border border-white/10 bg-white/[.02] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-sm font-medium"><CalendarDays className="size-4 text-pink-300" />Special days</div>
            <p className="text-xs text-[var(--color-muted)]">A date or date range with its own timing, e.g. New Year or a festival week. Other days stay as above.</p>
          </div>
          {special.length < 10 && (
            <button className="btn btn-ghost py-1.5 text-sm" onClick={() => setSpecial([...special, { from: todayIST(), to: todayIST(), mode: "auto", win: f.window || "10-22" }])}><Plus className="size-4" /> Add special day</button>
          )}
        </div>
        {!special.length && <p className="text-xs text-[var(--color-muted)]">None.</p>}
        <AnimatePresence initial={false}>
          {special.map((x, i) => {
            const put = (p: Partial<Special>) => setSpecial(special.map((y, j) => (j === i ? { ...y, ...p } : y)));
            const [a, b] = String(x.win || "10-22").split("-").map(Number);
            const hrs = String(x.hours || "").split(",").filter(Boolean);
            return (
              <motion.div key={i} layout initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} className="mb-2 rounded-xl border border-white/5 bg-white/[.03] p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input type="date" className="input w-auto py-1.5" value={x.from} onChange={(e) => put({ from: e.target.value, to: x.to < e.target.value ? e.target.value : x.to })} />
                  <span className="text-sm text-[var(--color-muted)]">to</span>
                  <input type="date" className="input w-auto py-1.5" value={x.to} min={x.from} onChange={(e) => put({ to: e.target.value })} />
                  <select className="input w-auto py-1.5" value={x.mode} onChange={(e) => put({ mode: e.target.value as Special["mode"] })}>
                    <option value="auto">Auto between</option><option value="fixed">Fixed times</option>
                  </select>
                  {x.mode === "auto" && (
                    <>
                      <select className="input w-auto py-1.5" value={a} onChange={(e) => put({ win: `${Math.min(Number(e.target.value), b)}-${b}` })}>{HOURS.map((h) => <option key={h} value={Number(h.slice(0, 2))}>{label12(h)}</option>)}</select>
                      <span className="text-sm text-[var(--color-muted)]">and</span>
                      <select className="input w-auto py-1.5" value={b} onChange={(e) => put({ win: `${a}-${Math.max(Number(e.target.value), a)}` })}>{HOURS.map((h) => <option key={h} value={Number(h.slice(0, 2))}>{label12(h)}</option>)}</select>
                    </>
                  )}
                  <button className="ml-auto rounded-lg p-2 text-[var(--color-muted)] hover:bg-red-500/15 hover:text-red-300" title="Remove" onClick={() => setSpecial(special.filter((_, j) => j !== i))}><Trash2 className="size-4" /></button>
                </div>
                {x.mode === "fixed" && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {HOURS.map((h) => {
                      const n = String(Number(h.slice(0, 2))); const on = hrs.includes(n);
                      return (
                        <button key={h} onClick={() => put({ hours: (on ? hrs.filter((z) => z !== n) : [...hrs, n]).sort((p, q) => Number(p) - Number(q)).join(",") })}
                          className={clsx("rounded-lg border px-2 py-1 text-xs tabular-nums", on ? "border-pink-400/50 bg-pink-400/15 text-pink-200" : "border-white/10 text-[var(--color-muted)] hover:text-white")}>{label12(h)}</button>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-5">
        <div>
          <label className="lbl">YouTube visibility</label>
          <select className="input" value={f.yt_privacy} onChange={(e) => setF({ ...f, yt_privacy: e.target.value })}>
            <option value="public">Public</option><option value="unlisted">Unlisted</option><option value="private">Private</option>
          </select>
        </div>
        <div>
          <label className="lbl">YouTube category</label>
          <select className="input" value={f.yt_category} onChange={(e) => setF({ ...f, yt_category: e.target.value })}>
            {CATEGORIES.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div>
        <div>
          <label className="lbl flex items-center gap-1.5"><ListVideo className="size-3.5" /> Default playlist</label>
          <input className="input" list="yt-playlists" placeholder="None" value={f.yt_playlist} onChange={(e) => setF({ ...f, yt_playlist: e.target.value })} />
          <datalist id="yt-playlists">{(pl?.playlists || []).map((p: any) => <option key={p.id} value={p.title}>{p.count} videos</option>)}</datalist>
          <p className="mt-1 text-[11px] text-[var(--color-muted)]">{pl?.error === "reconnect" ? <span className="text-amber-300">Press “Reconnect Google” below once to allow playlists</span> : "A new name creates the playlist"}</p>
        </div>
        <div>
          <label className="lbl">Facebook format</label>
          <select className="input" value={f.fb_format} onChange={(e) => setF({ ...f, fb_format: e.target.value })}>
            <option value="auto">Auto</option><option value="reel">Always Reel</option><option value="video">Always video</option>
          </select>
          <p className="mt-1 text-[11px] text-[var(--color-muted)]">Auto: vertical up to 90 s goes as a Reel</p>
        </div>
        <div>
          <label className="lbl flex items-center gap-1.5"><Music className="size-3.5" /> Video sound with music</label>
          <select className="input" value={f.vid_vol} onChange={(e) => setF({ ...f, vid_vol: e.target.value })}>
            {[0, 10, 20, 30, 50, 80, 100].map((x) => <option key={x} value={String(x)}>{x === 0 ? "Off (music only)" : `${x}%`}</option>)}
          </select>
          <p className="mt-1 text-[11px] text-[var(--color-muted)]">Only when the folder has an Audio.mp3</p>
        </div>
      </div>
      <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 bg-white/[.03] p-3">
        <input type="checkbox" className="mt-0.5 size-4 accent-amber-400" checked={f.ai !== "0"} onChange={(e) => setF({ ...f, ai: e.target.checked ? "1" : "0" })} />
        <span className="text-sm">
          <b>Made with AI</b> <span className="text-[var(--color-muted)]">(label every video)</span>
          <span className="mt-1 block text-xs text-[var(--color-muted)]">YouTube: marked as &quot;altered or synthetic content&quot;. Facebook: an &quot;AI-generated&quot; line is added to the description (Meta&apos;s API cannot set the AI label itself yet). Realistic AI videos without a label get less reach.</span>
        </span>
      </label>
      <p className="mt-4 rounded-xl bg-white/[.04] p-3 text-xs leading-relaxed text-[var(--color-muted)]">
        <b className="text-white">YouTube Short or video?</b> YouTube decides by itself: a <b className="text-white">vertical (9:16)</b> video up to <b className="text-white">3 minutes</b> becomes a Short, a landscape (16:9) video is always a normal video. Each video&apos;s format is shown on the Videos page.
      </p>
      <div className="mt-5 flex items-center justify-end gap-3 border-t border-white/5 pt-4">
        {dirty && <span className="text-xs text-amber-300">Not saved yet</span>}
        <AsyncButton className="btn btn-primary" disabled={!dirty || (f.mode === "fixed" && !slots.length)} onClick={async () => {
          try { const r = await api("posting.save", f); toast.success("Posting settings saved"); if (r.warning) toast.warning(r.warning); }
          catch (e: any) { toast.error(e.message); }
        }}><Save className="size-4" /> Save posting</AsyncButton>
      </div>
    </Card>
  );
}

function RevealModal({ name, label, onClose }: { name: string | null; label: string; onClose: () => void }) {
  const [pw, setPw] = useState(""); const [value, setValue] = useState("");
  useEffect(() => { setPw(""); setValue(""); }, [name]);
  return (
    <Modal open={!!name} onClose={onClose} title={`Show ${label}`}>
      {value ? (
        <div>
          <textarea readOnly className="input min-h-24 font-mono text-xs" value={value} onFocus={(e) => e.target.select()} />
          <button className="btn btn-ghost mt-3 w-full" onClick={() => { navigator.clipboard.writeText(value); toast.success("Copied"); }}>Copy</button>
        </div>
      ) : (
        <form onSubmit={async (e) => { e.preventDefault(); try { setValue((await api("settings.reveal", { name, password: pw })).value); } catch (err: any) { toast.error(err.message); } }}>
          <label className="lbl">Your login password</label>
          <PasswordInput value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
          <button className="btn btn-primary mt-4 w-full"><ShieldCheck className="size-4" /> Show</button>
        </form>
      )}
    </Modal>
  );
}

function PasswordCard() {
  const [f, setF] = useState({ current: "", new: "" });
  return (
    <Card delay={0.2}>
      <h3 className="mb-4 flex items-center gap-2 font-semibold"><Lock className="size-4 text-pink-400" />Change password</h3>
      <div className="space-y-3">
        <PasswordInput placeholder="Current password (empty if you use Google/GitHub login)" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} autoComplete="current-password" />
        <PasswordInput placeholder="New password (8+ characters)" value={f.new} onChange={(e) => setF({ ...f, new: e.target.value })} autoComplete="new-password" />
        <AsyncButton className="btn btn-ghost w-full" disabled={f.new.length < 8} onClick={async () => { try { await api("account.password", f); toast.success("Password changed"); setF({ current: "", new: "" }); } catch (e: any) { toast.error(e.message); } }}>Update password</AsyncButton>
      </div>
    </Card>
  );
}

/* Save button that stays at the bottom of the screen, so a change is never left unsaved */
function SaveBar({ dirty, onSave, label = "Save" }: { dirty: boolean; onSave: () => Promise<void>; label?: string }) {
  return (
    <AnimatePresence>
      {dirty && (
        <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
          className="fixed bottom-5 right-6 z-30 flex items-center gap-4 rounded-2xl border border-amber-400/40 bg-[#1b1420]/95 p-2 pl-4 shadow-2xl shadow-black/50 backdrop-blur">
          <span className="text-sm text-amber-200">You have unsaved changes</span>
          <AsyncButton className="btn btn-primary" onClick={onSave}><Save className="size-4" /> {label}</AsyncButton>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
