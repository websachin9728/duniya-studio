"use client";
import { AnimatePresence, motion } from "motion/react";
import { Bot, Mail, Send, Sparkles, Trash2, User } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ago, api, useApi } from "@/lib/client";
import { AsyncButton, Card, PageHeader, Skeleton, Spinner, clsx } from "@/components/ui";

const QUICK = ["Meri video post kyu nahi hui?", "Facebook token kaise milega?", "YouTube par video private kyu hai?", "Setup check karke batao kya missing hai"];

export default function SupportPage() {
  const { data, reload } = useApi("support.list");
  const [chat, setChat] = useState<{ role: string; content: string }[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => { if (data) setChat(data.chat); }, [data]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [chat]);

  const ask = async (text: string) => {
    if (!text.trim() || busy) return;
    setQ(""); setBusy(true);
    setChat((c) => [...c, { role: "user", content: text }, { role: "assistant", content: "" }]);
    try {
      const r = await fetch("/api/chat", { method: "POST", headers: { "x-ds": "1", "content-type": "application/json" }, body: JSON.stringify({ message: text }) });
      if (!r.ok || !r.body) throw new Error(await r.text());
      const reader = r.body.getReader(); const dec = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const piece = dec.decode(value, { stream: true });
        setChat((c) => { const n = [...c]; n[n.length - 1] = { role: "assistant", content: n[n.length - 1].content + piece }; return n; });
      }
    } catch (e: any) {
      setChat((c) => { const n = [...c]; n[n.length - 1] = { role: "assistant", content: e.message || "Something went wrong" }; return n; });
    } finally { setBusy(false); }
  };

  if (!data) return <Skeleton className="h-[600px]" />;

  return (
    <>
      <PageHeader title="Support" sub="Ask the assistant (it checks your account), or message the admin." />
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card className="flex h-[640px] flex-col p-0">
          <div className="flex items-center justify-between border-b border-white/5 px-5 py-4">
            <div className="flex items-center gap-3">
              <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-amber-500 to-pink-500"><Bot className="size-5" /></span>
              <div><div className="font-semibold">AI assistant</div><div className="text-xs text-[var(--color-muted)]">{data.ai ? "Looks at your setup, videos and errors" : "Not set up yet (admin adds the key)"}</div></div>
            </div>
            {chat.length > 0 && <button className="rounded-lg p-2 text-[var(--color-muted)] hover:bg-white/10 hover:text-white" title="Clear chat" onClick={async () => { await api("chat.clear"); setChat([]); }}><Trash2 className="size-4" /></button>}
          </div>
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {chat.length === 0 && (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <Sparkles className="mb-3 size-8 text-amber-400" />
                <div className="font-semibold">Kya problem hai? Puchho.</div>
                <div className="mt-4 flex max-w-md flex-wrap justify-center gap-2">
                  {QUICK.map((x) => <button key={x} onClick={() => ask(x)} disabled={!data.ai} className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs hover:bg-white/10 disabled:opacity-40">{x}</button>)}
                </div>
              </div>
            )}
            <AnimatePresence initial={false}>
              {chat.map((m, i) => (
                <motion.div key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={clsx("flex gap-3", m.role === "user" && "flex-row-reverse")}>
                  <span className={clsx("grid size-8 shrink-0 place-items-center rounded-full", m.role === "user" ? "bg-white/10" : "bg-gradient-to-br from-amber-500/40 to-pink-500/40")}>{m.role === "user" ? <User className="size-4" /> : <Bot className="size-4" />}</span>
                  <div className={clsx("max-w-[80%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed", m.role === "user" ? "bg-pink-500/15" : "bg-white/5")}>
                    {m.content || <span className="flex items-center gap-2 text-[var(--color-muted)]"><Spinner /> checking your account…</span>}
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
            <div ref={end} />
          </div>
          <form onSubmit={(e) => { e.preventDefault(); ask(q); }} className="flex gap-2 border-t border-white/5 p-4">
            <input className="input" placeholder={data.ai ? "Apna sawal likho…" : "Assistant is not set up yet"} value={q} onChange={(e) => setQ(e.target.value)} disabled={!data.ai || busy} />
            <button className="btn btn-primary px-4" disabled={!data.ai || busy || !q.trim()}>{busy ? <Spinner /> : <Send className="size-4" />}</button>
          </form>
        </Card>

        <div className="space-y-6">
          <Card delay={0.1}>
            <h3 className="mb-3 flex items-center gap-2 font-semibold"><Mail className="size-4 text-pink-400" /> Message the admin</h3>
            <textarea className="input min-h-28" placeholder="Problem kya hai, kab se, kaunsi video…" value={msg} onChange={(e) => setMsg(e.target.value)} />
            <AsyncButton className="btn btn-ghost mt-3 w-full" disabled={msg.trim().length < 5} onClick={async () => { try { await api("support.send", { message: msg }); setMsg(""); toast.success("Sent. The reply shows up here."); reload(); } catch (e: any) { toast.error(e.message); } }}>Send</AsyncButton>
          </Card>
          <Card delay={0.15}>
            <h3 className="mb-3 font-semibold">Your messages</h3>
            {data.messages.length === 0 ? <p className="text-sm text-[var(--color-muted)]">No messages yet.</p> : (
              <div className="space-y-3">
                {data.messages.map((m: any) => (
                  <div key={m.id} className="rounded-xl border border-white/5 bg-white/[.02] p-3 text-sm">
                    <div className="flex items-center justify-between text-xs text-[var(--color-muted)]"><span>{ago(m.created_at)}</span><span className={clsx("rounded-full px-2 py-0.5", m.status === "open" ? "bg-amber-500/15 text-amber-300" : "bg-emerald-500/15 text-emerald-300")}>{m.status === "open" ? "waiting" : m.status}</span></div>
                    <p className="mt-1 whitespace-pre-wrap">{m.message}</p>
                    {m.reply && <p className="mt-2 whitespace-pre-wrap rounded-lg bg-emerald-500/10 p-2 text-emerald-100"><b>Admin:</b> {m.reply}</p>}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
