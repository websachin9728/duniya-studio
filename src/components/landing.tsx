"use client";
import { motion } from "motion/react";
import Link from "next/link";
import { ArrowRight, BarChart3, CalendarClock, Check, CloudUpload, LifeBuoy, ShieldCheck, Sparkles } from "lucide-react";
import { FacebookIcon, InstagramIcon, YouTubeIcon } from "./ui";

const FEATURES = [
  { icon: CloudUpload, t: "Drop a folder, done", d: "Drag your day folder. Video, thumbnail, title and hashtags are picked up on their own." },
  { icon: CalendarClock, t: "Posts on time, every day", d: "Up to 4 slots a day. Your computer can be off, the posting still happens." },
  { icon: BarChart3, t: "See what works", d: "Views, likes and comments from YouTube and Facebook in one dashboard." },
  { icon: LifeBuoy, t: "Help built in", d: "An AI assistant checks your account and tells you exactly what to fix." },
];
const STEPS = [
  ["Sign up", "Create an account with email, Google or GitHub."],
  ["Connect", "Follow the step-by-step guide to link YouTube, Facebook and Drive."],
  ["Upload", "Drop your videos. They go out on schedule, everywhere you switched on."],
];
const PLANS = [
  { name: "Free", price: "₹0", note: "for now, everything included", items: ["YouTube, Facebook, Instagram", "4 posts a day", "Analytics dashboard", "AI support assistant"], cta: true },
  { name: "Pro", price: "Soon", note: "for creators with many channels", items: ["Everything in Free", "More channels and slots", "Team members", "Priority support"], cta: false },
];

const up = (i = 0) => ({ initial: { opacity: 0, y: 24 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true }, transition: { duration: 0.5, delay: i * 0.08 } });

export default function Landing({ loggedIn, name }: { loggedIn: boolean; name: string }) {
  return (
    <div className="relative">
      <div className="grid-bg pointer-events-none absolute inset-x-0 top-0 h-[700px]" />
      <header className="sticky top-0 z-30 border-b border-white/5 bg-black/30 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3">
          <Link href="/" className="flex items-center gap-2.5 font-bold">
            <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-amber-500 to-pink-500"><Sparkles className="size-4" /></span>{name}
          </Link>
          <nav className="flex items-center gap-2 text-sm">
            <a href="#features" className="hidden px-3 py-2 text-[var(--color-muted)] hover:text-white sm:block">Features</a>
            <a href="#pricing" className="hidden px-3 py-2 text-[var(--color-muted)] hover:text-white sm:block">Pricing</a>
            {loggedIn ? <Link href="/dashboard" className="btn btn-primary">Open dashboard</Link> : <>
              <Link href="/login" className="btn btn-ghost">Log in</Link>
              <Link href="/login?signup=1" className="btn btn-primary">Start free</Link>
            </>}
          </nav>
        </div>
      </header>

      <section className="relative mx-auto max-w-6xl px-5 pb-20 pt-20 text-center md:pt-28">
        <motion.div {...up()} className="mx-auto mb-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-1.5 text-xs text-[var(--color-muted)]">
          <span className="size-1.5 rounded-full bg-emerald-400" /> Free while in early access
        </motion.div>
        <motion.h1 {...up(1)} className="mx-auto max-w-3xl text-4xl font-bold leading-tight tracking-tight md:text-6xl">
          Upload once. <span className="grad-text">Post everywhere,</span> every day.
        </motion.h1>
        <motion.p {...up(2)} className="mx-auto mt-5 max-w-xl text-[var(--color-muted)] md:text-lg">
          {name} puts your videos on YouTube, Facebook and Instagram on a daily schedule, and shows how each one is doing.
        </motion.p>
        <motion.div {...up(3)} className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href={loggedIn ? "/dashboard" : "/login?signup=1"} className="btn btn-primary px-6 py-3 text-base">{loggedIn ? "Open dashboard" : "Start free"} <ArrowRight className="size-4" /></Link>
          <a href="#how" className="btn btn-ghost px-6 py-3 text-base">How it works</a>
        </motion.div>
        <div className="mt-14 flex justify-center gap-5">
          {[{ I: YouTubeIcon, c: "#ff4545" }, { I: FacebookIcon, c: "#5299f5" }, { I: InstagramIcon, c: "#b62bd0" }].map(({ I, c }, i) => (
            <motion.div key={i} animate={{ y: [0, -10, 0] }} transition={{ duration: 3.5, repeat: Infinity, delay: i * 0.5 }} className="glass grid size-16 place-items-center md:size-20" style={{ color: c, boxShadow: `0 10px 40px -12px ${c}` }}>
              <I className="size-8" />
            </motion.div>
          ))}
        </div>
      </section>

      <section id="features" className="mx-auto max-w-6xl px-5 py-16">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f, i) => (
            <motion.div key={f.t} {...up(i)} className="glass glass-hover p-6">
              <f.icon className="mb-4 size-6 text-amber-400" />
              <h3 className="font-semibold">{f.t}</h3>
              <p className="mt-2 text-sm text-[var(--color-muted)]">{f.d}</p>
            </motion.div>
          ))}
        </div>
      </section>

      <section id="how" className="mx-auto max-w-4xl px-5 py-16">
        <motion.h2 {...up()} className="mb-10 text-center text-3xl font-bold">Three steps</motion.h2>
        <div className="grid gap-4 md:grid-cols-3">
          {STEPS.map(([t, d], i) => (
            <motion.div key={t} {...up(i)} className="glass p-6">
              <div className="mb-3 grid size-9 place-items-center rounded-full bg-gradient-to-br from-amber-500 to-pink-500 font-bold">{i + 1}</div>
              <h3 className="font-semibold">{t}</h3>
              <p className="mt-1 text-sm text-[var(--color-muted)]">{d}</p>
            </motion.div>
          ))}
        </div>
      </section>

      <section id="pricing" className="mx-auto max-w-4xl px-5 py-16">
        <motion.h2 {...up()} className="text-center text-3xl font-bold">Pricing</motion.h2>
        <motion.p {...up(1)} className="mb-10 mt-2 text-center text-[var(--color-muted)]">Free during early access. Paid plans come later; early users keep a discount.</motion.p>
        <div className="grid gap-5 md:grid-cols-2">
          {PLANS.map((p, i) => (
            <motion.div key={p.name} {...up(i)} className={`glass p-7 ${p.cta ? "border-pink-500/40" : "opacity-80"}`}>
              <div className="text-sm font-semibold text-[var(--color-muted)]">{p.name}</div>
              <div className="mt-2 text-4xl font-bold">{p.price}</div>
              <div className="text-xs text-[var(--color-muted)]">{p.note}</div>
              <ul className="mt-6 space-y-2.5 text-sm">{p.items.map((x) => <li key={x} className="flex gap-2"><Check className="size-4 shrink-0 text-emerald-400" />{x}</li>)}</ul>
              {p.cta ? <Link href={loggedIn ? "/dashboard" : "/login?signup=1"} className="btn btn-primary mt-7 w-full">{loggedIn ? "Open dashboard" : "Start free"}</Link> : <button disabled className="btn btn-ghost mt-7 w-full">Coming soon</button>}
            </motion.div>
          ))}
        </div>
      </section>

      <footer className="border-t border-white/5 py-8 text-center text-xs text-[var(--color-muted)]">
        <div className="flex items-center justify-center gap-2"><ShieldCheck className="size-3.5" /> Your keys are stored encrypted. © {new Date().getFullYear()} {name}</div>
      </footer>
    </div>
  );
}
