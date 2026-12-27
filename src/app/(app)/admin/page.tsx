"use client";
import { motion } from "motion/react";
import { AlertTriangle, CheckCircle2, Film, KeyRound, LifeBuoy, Lock, Save, Send, UserPlus, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { toast } from "sonner";
import { ago, api, useApi } from "@/lib/client";
import { AsyncButton, Card, Empty, PLATFORM_UI, PageHeader, Skeleton, Stat, Toggle, clsx, type PlatformKey } from "@/components/ui";
import { ADMIN_GUIDES } from "@/components/guides";

const TABS = ["Overview", "Users", "Support", "Settings"] as const;

export default function AdminPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Overview");
  return (
    <>
      <PageHeader title="Admin" sub="Users, support messages and app settings." />
      <div className="mb-6 flex flex-wrap gap-1 rounded-2xl bg-black/25 p-1">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)} className={clsx("relative rounded-xl px-5 py-2 text-sm font-medium", tab === t ? "text-white" : "text-[var(--color-muted)] hover:text-white")}>
            {tab === t && <motion.span layoutId="atab" className="absolute inset-0 rounded-xl bg-white/10" />}
            <span className="relative">{t}</span>
          </button>
        ))}
      </div>
      {tab === "Overview" && <Overview />}
      {tab === "Users" && <UsersTab />}
      {tab === "Support" && <SupportTab />}
      {tab === "Settings" && <SettingsTab />}
    </>
  );
}

function Overview() {
  const { data, error } = useApi("admin.overview");
  if (error) return <Card><Empty icon={<Lock className="size-6" />} title={error} /></Card>;
  if (!data) return <Skeleton className="h-96" />;
  const days = [];
  const map = new Map((data.signups as any[]).map((r) => [String(r.d).slice(0, 10), +r.n]));
  for (let i = 29; i >= 0; i--) { const d = new Date(Date.now() + 5.5 * 3600e3 - i * 86400e3).toISOString().slice(0, 10); days.push({ d: d.slice(5), n: map.get(d) || 0 }); }
  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Total users" value={data.users} icon={<Users className="size-4" />} tint="#f59e0b" foot={`${data.new_7d} new this week`} />
        <Stat label="Active (7 days)" value={data.active_7d} icon={<UserPlus className="size-4" />} tint="#10b981" delay={0.05} />
        <Stat label="Videos posted" value={data.posted} icon={<Send className="size-4" />} tint="#ec4899" delay={0.1} foot={`${data.videos} uploaded · ${data.failed} failed`} />
        <Stat label="Open support" value={data.open_support} icon={<LifeBuoy className="size-4" />} tint="#8b5cf6" delay={0.15} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h3 className="mb-4 font-semibold">New sign-ups · 30 days</h3>
          <div className="h-56">
            <ResponsiveContainer>
              <BarChart data={days}>
                <XAxis dataKey="d" tick={{ fill: "#8b8ba3", fontSize: 10 }} axisLine={false} tickLine={false} interval={4} />
                <Tooltip contentStyle={{ background: "#12121a", border: "1px solid rgba(255,255,255,.1)", borderRadius: 12 }} cursor={{ fill: "rgba(255,255,255,.04)" }} formatter={(v: any) => [v, "Sign-ups"]} />
                <Bar dataKey="n" fill="#f59e0b" radius={[4, 4, 0, 0]} maxBarSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card delay={0.1}>
          <h3 className="mb-4 font-semibold">Posts by platform (all users)</h3>
          <div className="space-y-3">
            {(Object.keys(PLATFORM_UI) as PlatformKey[]).map((p) => {
              const P = PLATFORM_UI[p]; const n = data.platforms[p]; const max = Math.max(1, ...Object.values(data.platforms as Record<string, number>));
              return (
                <div key={p}>
                  <div className="mb-1 flex items-center justify-between text-sm"><span className="flex items-center gap-2"><P.Icon className={clsx("size-4", P.color)} />{P.label}</span><span className="tabular-nums">{n}</span></div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/5"><motion.div initial={{ width: 0 }} animate={{ width: `${(n / max) * 100}%` }} className="h-full rounded-full" style={{ background: P.hex }} /></div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>
    </>
  );
}

function UsersTab() {
  const { data, reload } = useApi("admin.users");
  const [q, setQ] = useState("");
  const set = async (action: string, body: object, msg: string) => { try { await api(action, body); toast.success(msg); reload(); } catch (e: any) { toast.error(e.message); } };
  if (!data) return <Skeleton className="h-72" />;
  const list = data.users.filter((u: any) => `${u.name} ${u.email}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <input className="input w-72" placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="glass flex items-center gap-3 px-4 py-2 text-sm">Allow new sign-ups <Toggle on={data.signup_open} onChange={(v) => set("admin.signup", { open: v }, v ? "Sign-ups open" : "Sign-ups closed")} /></div>
      </div>
      <Card className="overflow-x-auto p-0">
        <table className="tbl">
          <thead><tr><th>User</th><th>Login with</th><th>Setup</th><th>Videos</th><th>Posted</th><th>Last seen</th><th>Joined</th><th>Plan</th><th>Role</th><th>Active</th></tr></thead>
          <tbody>
            {list.map((u: any) => (
              <tr key={u.id}>
                <td><div className="flex items-center gap-3">
                  {u.avatar_url ? <img src={u.avatar_url} alt="" className="size-8 rounded-full" /> : <span className="grid size-8 place-items-center rounded-full bg-gradient-to-br from-violet-500 to-pink-500 text-xs font-bold">{u.name[0]?.toUpperCase()}</span>}
                  <div><div className="font-medium">{u.name}</div><div className="text-xs text-[var(--color-muted)]">{u.email}</div></div></div></td>
                <td className="text-xs capitalize">{u.provider}</td>
                <td>{Number(u.connected) >= 2 ? <span className="flex items-center gap-1 text-xs text-emerald-400"><CheckCircle2 className="size-3" /> Connected</span> : Number(u.connected) === 1 ? <span className="text-xs text-amber-300">Half done</span> : <span className="flex items-center gap-1 text-xs text-[var(--color-muted)]"><AlertTriangle className="size-3" /> Not set up</span>}</td>
                <td className="tabular-nums">{u.videos}</td>
                <td className="tabular-nums">{u.posted}</td>
                <td className="text-xs text-[var(--color-muted)]">{ago(u.last_seen_at || u.last_login_at)}</td>
                <td className="text-xs text-[var(--color-muted)]">{ago(u.created_at)}</td>
                <td><select className="input w-auto py-1 text-xs" value={u.plan} onChange={(e) => set("admin.user", { id: u.id, plan: e.target.value }, "Plan changed")}><option value="free">Free</option><option value="pro">Pro</option></select></td>
                <td><select className="input w-auto py-1 text-xs" value={u.role} onChange={(e) => set("admin.user", { id: u.id, role: e.target.value }, "Role changed")}><option value="user">Member</option><option value="admin">Admin</option></select></td>
                <td><Toggle on={!!u.is_active} onChange={(v) => set("admin.user", { id: u.id, is_active: v }, v ? "Enabled" : "Disabled")} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}

function SupportTab() {
  const { data, reload } = useApi("admin.support");
  const [reply, setReply] = useState<Record<number, string>>({});
  if (!data) return <Skeleton className="h-72" />;
  if (!data.messages.length) return <Card><Empty icon={<LifeBuoy className="size-6" />} title="No support messages" /></Card>;
  return (
    <div className="space-y-4">
      {data.messages.map((m: any) => (
        <Card key={m.id} className={clsx(m.status === "open" && "border-amber-500/30")}>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><b>{m.name} <span className="font-normal text-[var(--color-muted)]">{m.email}</span></b><span className="text-xs text-[var(--color-muted)]">{ago(m.created_at)} · {m.status}</span></div>
          <p className="mt-2 whitespace-pre-wrap text-sm">{m.message}</p>
          {m.reply && <p className="mt-2 rounded-lg bg-emerald-500/10 p-2 text-sm"><b>You:</b> {m.reply}</p>}
          {m.status !== "closed" && (
            <div className="mt-3 flex gap-2">
              <input className="input" placeholder="Write a reply" value={reply[m.id] || ""} onChange={(e) => setReply({ ...reply, [m.id]: e.target.value })} />
              <AsyncButton className="btn btn-primary" disabled={!reply[m.id]} onClick={async () => { await api("admin.reply", { id: m.id, reply: reply[m.id] }); toast.success("Reply sent"); reload(); }}>Reply</AsyncButton>
              <AsyncButton onClick={async () => { await api("admin.reply", { id: m.id, reply: "", close: true }); reload(); }}>Close</AsyncButton>
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}

function SettingsTab() {
  const { data, reload } = useApi("admin.settings");
  const [vals, setVals] = useState<Record<string, string>>({});
  useEffect(() => { if (data) setVals(Object.fromEntries(Object.entries(data.settings).map(([k, v]: any) => [k, v.value]))); }, [data]);
  if (!data) return <Skeleton className="h-96" />;
  const groups = new Map<string, [string, any][]>();
  for (const e of Object.entries(data.settings) as [string, any][]) groups.set(e[1].group, [...(groups.get(e[1].group) || []), e]);
  const dirty = Object.entries(data.settings).some(([k, v]: any) => (vals[k] ?? "") !== (v.value ?? ""));
  const save = async () => { try { await api("admin.settings.save", vals); toast.success("Saved"); reload(); } catch (e: any) { toast.error(e.message); } };
  return (
    <>
      <div className="grid gap-6 lg:grid-cols-2">
        {[...groups.entries()].map(([g, fields]) => (
          <Card key={g}>
            <h3 className="mb-4 flex items-center gap-2 font-semibold"><KeyRound className="size-4 text-amber-400" />{g}</h3>
            {ADMIN_GUIDES[g] && <div className="mb-4">{ADMIN_GUIDES[g]}</div>}
            <div className="space-y-4">
              {fields.map(([k, d]) => (
                <div key={k}>
                  <label className="lbl flex items-center gap-2">{d.label}{d.secret && <Lock className="size-3" />}{d.set && <CheckCircle2 className="size-3 text-emerald-400" />}</label>
                  <input className="input font-mono text-[13px]" value={vals[k] ?? ""} onChange={(e) => setVals({ ...vals, [k]: e.target.value })} placeholder={d.secret ? "paste to replace" : ""} spellCheck={false} autoComplete="off" />
                  <p className="mt-1 text-[11px] text-[var(--color-muted)]">{d.help}</p>
                </div>
              ))}
            </div>
          </Card>
        ))}
      </div>
      <div className="sticky bottom-4 z-20 mt-6 flex justify-end">
        <div className={clsx("glass flex items-center gap-4 rounded-2xl p-2 pl-4 shadow-2xl", dirty && "border-amber-400/40")}>
          <span className={clsx("text-sm", dirty ? "text-amber-200" : "text-[var(--color-muted)]")}>{dirty ? "You have unsaved changes" : "All changes saved"}</span>
          <AsyncButton className="btn btn-primary" onClick={save} disabled={!dirty}><Save className="size-4" /> Save settings</AsyncButton>
        </div>
      </div>
    </>
  );
}
