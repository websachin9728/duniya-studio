"use client";
import { motion } from "motion/react";
import { CheckCircle2, Eye, KeyRound, Lock, Save, ShieldCheck, Wifi, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, useApi } from "@/lib/client";
import { AsyncButton, Card, Modal, PLATFORM_UI, PageHeader, PasswordInput, Skeleton, Toggle, clsx, type PlatformKey } from "@/components/ui";
import { SETUP_GUIDES } from "@/components/guides";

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
    if (!data) return;
    setVals(Object.fromEntries(Object.entries(data.settings).map(([k, v]: any) => [k, v.value])));
    setOn(Object.fromEntries(Object.entries(data.platforms).map(([k, v]: any) => [k, v.on])));
  }, [data]);

  if (!data) return <div className="space-y-6"><Skeleton className="h-10 w-48" /><Skeleton className="h-40" /><Skeleton className="h-96" /></div>;

  const dirty = Object.entries(data.settings).some(([k, v]: any) => vals[k] !== v.value) || Object.entries(data.platforms).some(([k, v]: any) => on[k] !== v.on);
  const save = async () => {
    try {
      await api("settings.save", { ...vals, ...Object.fromEntries(Object.entries(on).map(([k, v]) => [`enable_${k}`, v])) });
      toast.success("Saved (secrets are stored encrypted)");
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
        <AsyncButton className="btn btn-primary" onClick={save} disabled={!dirty}><Save className="size-4" /> Save</AsyncButton>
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

      <div className="grid gap-6 lg:grid-cols-2">
        {[...groups.entries()].map(([g, fields], gi) => (
          <Card key={g} delay={0.05 * gi}>
            <h3 className="mb-4 flex items-center gap-2 font-semibold"><KeyRound className="size-4 text-amber-400" />{g}</h3>
            {SETUP_GUIDES[g] && <div className="mb-5">{SETUP_GUIDES[g]}</div>}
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

      <RevealModal name={reveal} label={reveal ? data.settings[reveal].label : ""} onClose={() => setReveal(null)} />
    </>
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
