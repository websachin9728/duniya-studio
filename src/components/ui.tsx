"use client";
import { AnimatePresence, animate, motion, useInView, useMotionValue, useTransform } from "motion/react";
import { ChevronDown, Eye, EyeOff, Loader2, X } from "lucide-react";
import clsx from "clsx";
import { useEffect, useRef, useState, type ReactNode } from "react";

export { clsx };

/* ---------- brand icons (lucide dropped brand logos) ---------- */
export function YouTubeIcon({ className = "size-4" }: { className?: string }) {
  return (<svg viewBox="0 0 24 24" className={className} fill="currentColor"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8ZM9.6 15.6V8.4l6.3 3.6-6.3 3.6Z" /></svg>);
}
export function FacebookIcon({ className = "size-4" }: { className?: string }) {
  return (<svg viewBox="0 0 24 24" className={className} fill="currentColor"><path d="M24 12a12 12 0 1 0-13.9 11.9v-8.4h-3V12h3V9.4c0-3 1.8-4.7 4.5-4.7 1.3 0 2.7.2 2.7.2v3h-1.5c-1.5 0-2 .9-2 1.9V12h3.4l-.5 3.5h-2.9v8.4A12 12 0 0 0 24 12Z" /></svg>);
}
export function InstagramIcon({ className = "size-4" }: { className?: string }) {
  return (<svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="2" width="20" height="20" rx="5.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="17.6" cy="6.4" r="1" fill="currentColor" stroke="none" /></svg>);
}
export const PLATFORM_UI = {
  youtube: { label: "YouTube", Icon: YouTubeIcon, color: "text-[var(--color-yt)]", bg: "bg-[var(--color-yt)]", hex: "#ff4545", link: (id: string) => `https://youtu.be/${id}` },
  facebook: { label: "Facebook", Icon: FacebookIcon, color: "text-[var(--color-fb)]", bg: "bg-[var(--color-fb)]", hex: "#5299f5", link: (id: string) => `https://www.facebook.com/watch/?v=${id}` },
  instagram: { label: "Instagram", Icon: InstagramIcon, color: "text-[var(--color-ig)]", bg: "bg-[var(--color-ig)]", hex: "#b62bd0", link: (id: string) => `https://www.instagram.com/reel/${id}` },
} as const;
export type PlatformKey = keyof typeof PLATFORM_UI;

/* ---------- layout ---------- */
export function PageHeader({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight md:text-3xl">{title}</h1>
        {sub && <p className="mt-1 text-sm text-[var(--color-muted)]">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </motion.div>
  );
}

export function Card({ children, className, delay = 0, hover = false }: { children: ReactNode; className?: string; delay?: number; hover?: boolean }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] }}
      whileHover={hover ? { y: -3 } : undefined}
      className={clsx("glass glass-hover p-5", className)}
    >
      {children}
    </motion.div>
  );
}

export function CountUp({ value, className }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => new Intl.NumberFormat("en-IN").format(Math.round(v)));
  useEffect(() => {
    if (!inView) return;
    const c = animate(mv, value, { duration: 1.1, ease: [0.22, 1, 0.36, 1] });
    return () => c.stop();
  }, [inView, value, mv]);
  return <motion.span ref={ref} className={className}>{text}</motion.span>;
}

export function Stat({ label, value, icon, tint, delay = 0, foot }: { label: string; value: number; icon: ReactNode; tint: string; delay?: number; foot?: ReactNode }) {
  return (
    <Card delay={delay} hover className="relative overflow-hidden">
      <div className="pointer-events-none absolute -right-8 -top-8 size-28 rounded-full opacity-25 blur-2xl" style={{ background: tint }} />
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">{label}</span>
        <span className="grid size-9 place-items-center rounded-xl" style={{ background: `${tint}22`, color: tint }}>{icon}</span>
      </div>
      <CountUp value={value} className="mt-3 block text-3xl font-bold tabular-nums" />
      {foot && <div className="mt-1 text-xs text-[var(--color-muted)]">{foot}</div>}
    </Card>
  );
}

const STATUS: Record<string, { label: string; cls: string; dot: string }> = {
  draft: { label: "Needs video", cls: "bg-zinc-500/15 text-zinc-300 border-zinc-500/25", dot: "bg-zinc-400" },
  uploading: { label: "Uploading", cls: "bg-sky-500/15 text-sky-300 border-sky-500/25", dot: "bg-sky-400" },
  ready: { label: "Ready", cls: "bg-amber-500/15 text-amber-300 border-amber-500/25", dot: "bg-amber-400" },
  posting: { label: "Posting now", cls: "bg-violet-500/15 text-violet-300 border-violet-500/25", dot: "bg-violet-400" },
  posted: { label: "Posted", cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/25", dot: "bg-emerald-400" },
  failed: { label: "Failed", cls: "bg-red-500/15 text-red-300 border-red-500/25", dot: "bg-red-400" },
};
export function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? STATUS.draft;
  return (
    <span className={clsx("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium", s.cls)}>
      <span className={clsx("size-1.5 rounded-full", s.dot, (status === "uploading" || status === "posting") && "pulse-dot")} />
      {s.label}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx("shimmer", className)} />;
}

export function Empty({ icon, title, text, children }: { icon: ReactNode; title: string; text?: string; children?: ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <motion.div animate={{ y: [0, -6, 0] }} transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }} className="mb-4 grid size-14 place-items-center rounded-2xl bg-white/5 text-[var(--color-muted)]">{icon}</motion.div>
      <div className="font-semibold">{title}</div>
      {text && <p className="mt-1 max-w-sm text-sm text-[var(--color-muted)]">{text}</p>}
      {children && <div className="mt-5">{children}</div>}
    </motion.div>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 grid place-items-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            role="dialog"
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            className={clsx("glass relative max-h-[90vh] w-full overflow-y-auto bg-[#0e0e16]/90 p-6", wide ? "max-w-3xl" : "max-w-lg")}
          >
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-semibold">{title}</h3>
              <button onClick={onClose} className="rounded-lg p-1.5 text-[var(--color-muted)] hover:bg-white/10 hover:text-white" aria-label="Close"><X className="size-5" /></button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Toggle({ on, onChange, disabled }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={clsx("relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50", on ? "bg-gradient-to-r from-amber-500 to-pink-500" : "bg-white/15")}
      aria-pressed={on}
    >
      <motion.span layout transition={{ type: "spring", stiffness: 500, damping: 32 }} className={clsx("absolute top-0.5 size-5 rounded-full bg-white shadow", on ? "right-0.5" : "left-0.5")} />
    </button>
  );
}

export function Spinner({ className = "size-4" }: { className?: string }) {
  return <Loader2 className={clsx("spin", className)} />;
}

/* button that shows a spinner while its async handler runs */
export function AsyncButton({ onClick, children, className = "btn btn-ghost", disabled }: { onClick: () => Promise<unknown>; children: ReactNode; className?: string; disabled?: boolean }) {
  const [busy, setBusy] = useState(false);
  return (
    <button className={className} disabled={busy || disabled} onClick={async () => { setBusy(true); try { await onClick(); } finally { setBusy(false); } }}>
      {busy && <Spinner />}
      {children}
    </button>
  );
}

export function Thumb({ id, has, title, className }: { id: number; has: boolean | number; title: string; className?: string }) {
  const [err, setErr] = useState(false);
  const letters = title.replace(/[^\p{L}\p{N} ]/gu, "").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "DD";
  return (
    <div className={clsx("relative shrink-0 overflow-hidden rounded-lg bg-gradient-to-br from-amber-500/30 via-pink-500/25 to-violet-500/30", className)}>
      {has && !err ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/thumb/${id}`} alt="" loading="lazy" onError={() => setErr(true)} className="size-full object-cover" />
      ) : (
        <span className="absolute inset-0 grid place-items-center text-xs font-bold text-white/80">{letters}</span>
      )}
    </div>
  );
}

export function Countdown({ to }: { to: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const s = Math.max(0, Math.floor((new Date(to).getTime() - now) / 1000));
  const parts = [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, "0"));
  return (
    <span className="font-mono tabular-nums">
      {parts.map((p, i) => (
        <span key={i}>
          <span className="relative inline-block overflow-hidden align-bottom">
            <span className="invisible">{p}</span>
            <AnimatePresence initial={false}>
              <motion.span key={p} initial={{ y: "-100%", opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: "100%", opacity: 0 }} transition={{ duration: 0.35 }} className="absolute inset-0">{p}</motion.span>
            </AnimatePresence>
          </span>
          {i < 2 && <span className="mx-0.5 opacity-50">:</span>}
        </span>
      ))}
    </span>
  );
}

/* password box with a show/hide eye */
export function PasswordInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input {...props} type={show ? "text" : "password"} className={clsx("input pr-11", props.className)} />
      <button type="button" tabIndex={-1} onClick={() => setShow(!show)} title={show ? "Hide password" : "Show password"} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[var(--color-muted)] hover:bg-white/10 hover:text-white">
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

/* collapsible "how to get this" help */
export function Guide({ title, children, open: start = false }: { title: string; children: ReactNode; open?: boolean }) {
  const [open, setOpen] = useState(start);
  return (
    <div className="rounded-xl border border-amber-500/20 bg-amber-500/[.05]">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-medium text-amber-200">
        <span>📘 {title}</span>
        <motion.span animate={{ rotate: open ? 180 : 0 }}><ChevronDown className="size-4" /></motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="guide space-y-2 px-4 pb-4 text-sm leading-relaxed text-zinc-300">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
