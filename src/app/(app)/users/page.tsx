"use client";
import { motion } from "motion/react";
import { Users } from "lucide-react";
import { toast } from "sonner";
import { ago, api, useApi } from "@/lib/client";
import { Card, Empty, PageHeader, Skeleton, Toggle } from "@/components/ui";

export default function UsersPage() {
  const { data, reload, error } = useApi("admin.users");
  const set = async (action: string, body: object, msg: string) => {
    try { await api(action, body); toast.success(msg); reload(); } catch (e: any) { toast.error(e.message); }
  };
  if (error) return <Card><Empty icon={<Users className="size-6" />} title={error} /></Card>;
  return (
    <>
      <PageHeader title="Users" sub="Each user connects their own channels and sees only their own videos.">
        {data && <div className="glass flex items-center gap-3 px-4 py-2 text-sm">Allow new sign-ups <Toggle on={data.signup_open} onChange={(v) => set("admin.signup", { open: v }, v ? "Sign-ups open" : "Sign-ups closed")} /></div>}
      </PageHeader>
      {!data ? <Skeleton className="h-72" /> : (
        <Card className="overflow-x-auto p-0">
          <table className="tbl">
            <thead><tr><th>User</th><th>Role</th><th>Videos</th><th>Posted</th><th>Last login</th><th>Active</th></tr></thead>
            <tbody>
              {data.users.map((u: any, i: number) => (
                <motion.tr key={u.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.03 }}>
                  <td><div className="flex items-center gap-3"><span className="grid size-8 place-items-center rounded-full bg-gradient-to-br from-violet-500 to-pink-500 text-xs font-bold">{u.name[0]?.toUpperCase()}</span><div><div className="font-medium">{u.name}</div><div className="text-xs text-[var(--color-muted)]">{u.email}</div></div></div></td>
                  <td>
                    <select className="input w-auto py-1 text-xs" value={u.role} onChange={(e) => set("admin.user", { id: u.id, role: e.target.value }, "Role changed")}>
                      <option value="user">Member</option><option value="admin">Admin</option>
                    </select>
                  </td>
                  <td className="tabular-nums">{u.videos}</td>
                  <td className="tabular-nums">{u.posted}</td>
                  <td className="text-xs text-[var(--color-muted)]">{ago(u.last_login_at)}</td>
                  <td><Toggle on={!!u.is_active} onChange={(v) => set("admin.user", { id: u.id, is_active: v }, v ? "Enabled" : "Disabled")} /></td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}
