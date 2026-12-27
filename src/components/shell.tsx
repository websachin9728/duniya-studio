"use client";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Activity, BarChart3, Flame, CalendarDays, CloudUpload, Film, LayoutDashboard, LifeBuoy, LogOut, Menu, Play, Settings, ShieldCheck, Sparkles, X } from "lucide-react";
import { api } from "@/lib/client";
import { clsx } from "./ui";

type U = { id: number; name: string; email: string; role: string };

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/upload", label: "Upload", icon: CloudUpload },
  { href: "/videos", label: "Videos", icon: Film },
  { href: "/calendar", label: "Schedule", icon: CalendarDays },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/trending", label: "Trending", icon: Flame, hot: true },
  { href: "/runs", label: "Runs", icon: Play },
  { href: "/activity", label: "Activity", icon: Activity },
  { href: "/settings", label: "Settings", icon: Settings },
  { href: "/support", label: "Support", icon: LifeBuoy },
];

export default function Shell({ user, children }: { user: U; children: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const nav = user.role === "admin" ? [...NAV, { href: "/admin", label: "Admin", icon: ShieldCheck }] : NAV;

  const logout = async () => { await api("auth.logout"); location.href = "/login"; };

  const side = (
    <div className="flex h-full flex-col">
      <Link href="/dashboard" className="mb-8 flex items-center gap-3 px-2">
        <motion.div whileHover={{ rotate: 12, scale: 1.05 }} className="grid size-10 place-items-center rounded-2xl bg-gradient-to-br from-amber-500 to-pink-500 shadow-lg shadow-pink-500/30"><Sparkles className="size-5" /></motion.div>
        <div>
          <div className="font-bold leading-tight">Duniya Studio</div>
          <div className="text-[11px] text-[var(--color-muted)]">Auto posting</div>
        </div>
      </Link>
      <nav className="flex-1 space-y-1">
        {nav.map((n, i) => {
          const active = path.startsWith(n.href);
          return (
            <motion.div key={n.href} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.03 * i }}>
              <Link href={n.href} className={clsx("relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors", active ? "text-white" : "text-[var(--color-muted)] hover:text-white")}>
                {active && <motion.span layoutId="nav" className="absolute inset-0 rounded-xl border border-white/10 bg-gradient-to-r from-amber-500/20 to-pink-500/10" transition={{ type: "spring", stiffness: 380, damping: 32 }} />}
                {active && <motion.span layoutId="navbar" className="absolute left-0 top-2 bottom-2 w-1 rounded-full bg-gradient-to-b from-amber-400 to-pink-500" />}
                {"hot" in n && n.hot ? <HotItem label={n.label} active={active} /> : (
                  <>
                    <n.icon className="relative size-[18px]" />
                    <span className="relative">{n.label}</span>
                  </>
                )}
              </Link>
            </motion.div>
          );
        })}
      </nav>
      <div className="glass mt-6 flex items-center gap-3 p-3">
        <div className="grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-violet-500 to-pink-500 text-sm font-bold">{user.name.slice(0, 1).toUpperCase()}</div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{user.name}</div>
          <div className="truncate text-[11px] text-[var(--color-muted)]">{user.role === "admin" ? "Admin" : "Member"}</div>
        </div>
        <button onClick={logout} title="Log out" className="rounded-lg p-2 text-[var(--color-muted)] hover:bg-white/10 hover:text-white"><LogOut className="size-4" /></button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-white/5 bg-black/20 p-5 backdrop-blur-xl lg:block">{side}</aside>

      <AnimatePresence>
        {open && (
          <>
            <motion.div className="fixed inset-0 z-40 bg-black/60 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.aside className="fixed inset-y-0 left-0 z-50 w-72 border-r border-white/10 bg-[#0b0b12] p-5 lg:hidden" initial={{ x: -300 }} animate={{ x: 0 }} exit={{ x: -300 }} transition={{ type: "spring", stiffness: 300, damping: 32 }}>
              <button className="absolute right-4 top-5 p-1 text-[var(--color-muted)]" onClick={() => setOpen(false)}><X className="size-5" /></button>
              {side}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-white/5 bg-black/30 px-4 py-3 backdrop-blur-xl lg:hidden">
          <button onClick={() => setOpen(true)} className="rounded-lg p-2 hover:bg-white/10"><Menu className="size-5" /></button>
          <span className="font-semibold">Duniya Studio</span>
        </header>
        {/* enter-only page animation: an exit animation here blocks the next page under the App Router */}
        <motion.main key={path} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} className="mx-auto max-w-7xl p-4 md:p-8">
          {children}
        </motion.main>
      </div>
    </div>
  );
}

/* Trending link: a flickering flame, shimmering text and a pulsing HOT badge */
function HotItem({ label, active }: { label: string; active: boolean }) {
  return (
    <>
      <span className="relative grid size-[18px] place-items-center">
        <motion.span className="absolute inset-[-6px] rounded-full bg-orange-500/40 blur-md"
          animate={{ opacity: [0.35, 0.8, 0.45, 0.9, 0.35], scale: [0.9, 1.15, 1, 1.2, 0.9] }} transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }} />
        <motion.span className="relative" style={{ transformOrigin: "50% 90%" }}
          animate={{ rotate: [-6, 5, -3, 6, -6], scaleY: [1, 1.12, 0.96, 1.1, 1] }} transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}>
          <Flame className="size-[18px] text-orange-400 drop-shadow-[0_0_6px_rgba(251,146,60,.9)]" fill="rgba(251,146,60,.35)" />
        </motion.span>
      </span>
      <span className={clsx("hot-text relative font-semibold", active && "brightness-125")}>{label}</span>
      <span className="relative ml-auto flex items-center">
        <span className="absolute inset-0 animate-ping rounded-md bg-pink-500/40" />
        <span className="relative rounded-md bg-gradient-to-r from-amber-500 to-pink-500 px-1.5 py-0.5 text-[9px] font-extrabold tracking-wider text-white shadow-lg shadow-pink-500/30">HOT</span>
      </span>
    </>
  );
}
