"use client";
import { motion } from "motion/react";
import { AlertTriangle, CheckCircle2, CloudUpload, Pencil, Play, Plus, RefreshCw, Settings, Trash2, User } from "lucide-react";
import { fmtWhen, useApi } from "@/lib/client";
import { Card, Empty, PageHeader, Skeleton } from "@/components/ui";

const ICON: Record<string, [React.ElementType, string]> = {
  posted: [CheckCircle2, "#10b981"], uploaded: [CloudUpload, "#38bdf8"], created: [Plus, "#f59e0b"], edited: [Pencil, "#a78bfa"],
  deleted: [Trash2, "#f87171"], error: [AlertTriangle, "#ef4444"], sync: [RefreshCw, "#94a3b8"], settings: [Settings, "#94a3b8"],
  run: [Play, "#ec4899"], account: [User, "#94a3b8"],
};

export default function ActivityPage() {
  const { data } = useApi("activity");
  const groups = new Map<string, any[]>();
  for (const a of data?.activity || []) { const d = String(a.created_at).slice(0, 10); groups.set(d, [...(groups.get(d) || []), a]); }

  return (
    <>
      <PageHeader title="Activity" sub="Everything that happened, newest first." />
      {!data ? <Skeleton className="h-96" /> : !data.activity.length ? <Card><Empty icon={<Play className="size-6" />} title="Nothing yet" /></Card> : (
        <div className="space-y-6">
          {[...groups.entries()].map(([day, list], gi) => (
            <Card key={day} delay={gi * 0.05}>
              <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">{new Date(`${day}T00:00:00+05:30`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</div>
              <ol className="relative space-y-3 border-l border-white/10 pl-6">
                {list.map((a, i) => {
                  const [I, c] = ICON[a.type] || [Play, "#94a3b8"];
                  return (
                    <motion.li key={a.id} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: gi * 0.05 + i * 0.02 }} className="relative">
                      <span className="absolute -left-[37px] grid size-6 place-items-center rounded-full border-2 border-[#0b0b12]" style={{ background: `${c}30`, color: c }}><I className="size-3" /></span>
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-sm">{a.message}</span>
                        <span className="shrink-0 text-xs text-[var(--color-muted)]">{fmtWhen(a.created_at).split(", ").pop()}</span>
                      </div>
                    </motion.li>
                  );
                })}
              </ol>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
