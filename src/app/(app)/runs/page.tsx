"use client";
import { motion } from "motion/react";
import Link from "next/link";
import { CheckCircle2, CircleDashed, ExternalLink, FlaskConical, GitBranch as Github, Play, RefreshCw, XCircle } from "lucide-react";
import { useEffect } from "react";
import { toast } from "sonner";
import { ago, api, fmtWhen, useApi } from "@/lib/client";
import { AsyncButton, Card, Empty, PageHeader, Skeleton, clsx } from "@/components/ui";

const EVENT: Record<string, string> = { schedule: "Scheduled", workflow_dispatch: "Started by hand", push: "Push" };

export default function RunsPage() {
  const { data, reload } = useApi("runs.list");
  const active = data?.runs?.some((r: any) => r.status !== "completed");
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => reload(), 8000);
    return () => clearInterval(t);
  }, [active, reload]);

  const dispatch = async (dry: boolean) => {
    try { await api("runs.dispatch", { dry_run: dry }); toast.success(dry ? "Dry run started" : "Posting the next video now"); setTimeout(() => reload(), 3000); }
    catch (e: any) { toast.error(e.message); }
  };

  return (
    <>
      <PageHeader title="Runs" sub="The poster runs on GitHub at every slot. Each run posts at most one video.">
        {data?.ready && <>
          <AsyncButton onClick={() => reload()}><RefreshCw className="size-4" /></AsyncButton>
          <AsyncButton onClick={() => dispatch(true)}><FlaskConical className="size-4" /> Dry run</AsyncButton>
          <AsyncButton className="btn btn-primary" onClick={() => dispatch(false)}><Play className="size-4" /> Post next now</AsyncButton>
        </>}
      </PageHeader>
      {!data ? <Skeleton className="h-96" /> : !data.ready ? (
        <Card><Empty icon={<Github className="size-6" />} title="Connect GitHub to see runs" text="Add the repository and a token with Actions read & write in Settings. Posting works without it; this only shows history and adds a Post now button."><Link href="/settings" className="btn btn-primary">Open settings</Link></Empty></Card>
      ) : (
        <Card className="p-0">
          {data.runs.length === 0 ? <Empty icon={<Play className="size-6" />} title="No runs yet" /> : (
            <ul className="divide-y divide-white/5">
              {data.runs.map((r: any, i: number) => {
                const ok = r.conclusion === "success", running = r.status !== "completed";
                return (
                  <motion.li key={r.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }} className="flex items-center gap-4 p-4 hover:bg-white/[.02]">
                    <span className={clsx("grid size-9 place-items-center rounded-xl", running ? "bg-sky-500/15 text-sky-300" : ok ? "bg-emerald-500/15 text-emerald-300" : "bg-red-500/15 text-red-300")}>
                      {running ? <CircleDashed className="spin size-5" /> : ok ? <CheckCircle2 className="size-5" /> : <XCircle className="size-5" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{r.title}</div>
                      <div className="text-xs text-[var(--color-muted)]">{EVENT[r.event] || r.event} · {fmtWhen(r.created)} · {ago(r.created)}</div>
                    </div>
                    <span className="text-xs capitalize text-[var(--color-muted)]">{running ? r.status.replace("_", " ") : r.conclusion}</span>
                    <a href={r.url} target="_blank" rel="noreferrer" className="rounded-lg p-2 text-[var(--color-muted)] hover:bg-white/10 hover:text-white" title="Open log on GitHub"><ExternalLink className="size-4" /></a>
                  </motion.li>
                );
              })}
            </ul>
          )}
        </Card>
      )}
    </>
  );
}
