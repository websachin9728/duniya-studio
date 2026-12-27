"use client";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Lock, Mail, Sparkles, User } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/client";
import { FacebookIcon, InstagramIcon, PasswordInput, Spinner, YouTubeIcon } from "@/components/ui";

export default function LoginPage() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [state, setState] = useState<{ has_users: boolean; signup_open: boolean; providers: { google: boolean; github: boolean }; site_name: string } | null>(null);
  const [f, setF] = useState({ name: "", email: "", password: "", remember: true });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api("auth.state").then((s) => {
      if (s.user) location.href = "/dashboard";
      setState(s);
      if (!s.has_users) setMode("signup");
    }).catch(() => setState({ has_users: true, signup_open: false, providers: { google: false, github: false }, site_name: "Duniya Studio" }));
    const err = new URLSearchParams(location.search).get("error");
    if (err) toast.error(err);
    if (location.search.includes("signup")) setMode("signup");
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api(mode === "login" ? "auth.login" : "auth.signup", f);
      toast.success(mode === "login" ? "Welcome back" : "Account created");
      location.href = "/dashboard";
    } catch (err: any) {
      toast.error(err.message);
      setBusy(false);
    }
  };

  const first = state && !state.has_users;

  return (
    <main className="relative grid min-h-screen lg:grid-cols-2">
      <div className="grid-bg pointer-events-none absolute inset-0" />

      {/* left: brand */}
      <section className="relative hidden flex-col justify-between p-12 lg:flex">
        <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} className="flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-2xl bg-gradient-to-br from-amber-500 to-pink-500 shadow-lg shadow-pink-500/30"><Sparkles className="size-5" /></div>
          <span className="text-lg font-bold">{state?.site_name || "Duniya Studio"}</span>
        </motion.div>
        <div>
          <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="text-5xl font-bold leading-tight tracking-tight">
            Upload once.<br /><span className="grad-text">Post everywhere,</span><br />every day.
          </motion.h1>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="mt-5 max-w-md text-[var(--color-muted)]">
            Drop your day folders, and they go out on YouTube, Facebook and Instagram on schedule. Track every post and its views in one place.
          </motion.p>
          <div className="mt-10 flex gap-4">
            {[{ I: YouTubeIcon, c: "#ff4545" }, { I: FacebookIcon, c: "#5299f5" }, { I: InstagramIcon, c: "#b62bd0" }].map(({ I, c }, i) => (
              <motion.div key={i} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: [0, -8, 0] }} transition={{ opacity: { delay: 0.4 + i * 0.1 }, y: { duration: 3.5, repeat: Infinity, delay: i * 0.5, ease: "easeInOut" } }}
                className="glass grid size-16 place-items-center" style={{ color: c, boxShadow: `0 10px 40px -12px ${c}` }}>
                <I className="size-7" />
              </motion.div>
            ))}
          </div>
        </div>
        <p className="text-xs text-[var(--color-muted)]">Runs on your machine · your data stays in your MySQL</p>
      </section>

      {/* right: form */}
      <section className="relative flex items-center justify-center p-6">
        <motion.div initial={{ opacity: 0, y: 24, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 200, damping: 22 }} className="glass w-full max-w-md p-8 shadow-2xl shadow-black/40">
          {!state ? (
            <div className="grid h-72 place-items-center"><Spinner className="size-6" /></div>
          ) : (
            <>
              <h2 className="text-2xl font-bold">{first ? "Create the admin account" : mode === "login" ? "Welcome back" : "Create your account"}</h2>
              <p className="mt-1 text-sm text-[var(--color-muted)]">{first ? "The first account manages the app and its sign-ups." : mode === "login" ? "Log in to manage your channels." : "Connect your own channels after signing up."}</p>

              {!first && state.signup_open && (
                <div className="relative mt-6 grid grid-cols-2 rounded-xl bg-black/30 p-1 text-sm font-medium">
                  {(["login", "signup"] as const).map((m) => (
                    <button key={m} type="button" onClick={() => setMode(m)} className="relative z-10 rounded-lg py-2 transition-colors" style={{ color: mode === m ? "#fff" : "var(--color-muted)" }}>
                      {mode === m && <motion.span layoutId="tab" className="absolute inset-0 -z-10 rounded-lg bg-white/10" transition={{ type: "spring", stiffness: 400, damping: 30 }} />}
                      {m === "login" ? "Log in" : "Sign up"}
                    </button>
                  ))}
                </div>
              )}

              <form onSubmit={submit} className="mt-6 space-y-4">
                <AnimatePresence initial={false}>
                  {mode === "signup" && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
                      <Field icon={<User className="size-4" />} label="Name"><input className="input pl-10" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Your name" required autoComplete="name" /></Field>
                    </motion.div>
                  )}
                </AnimatePresence>
                <Field icon={<Mail className="size-4" />} label="Email"><input className="input pl-10" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder="you@example.com" required autoComplete="email" /></Field>
                <Field icon={<Lock className="size-4" />} label="Password"><PasswordInput className="pl-10" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} placeholder={mode === "signup" ? "At least 8 characters" : "••••••••"} required minLength={mode === "signup" ? 8 : 1} autoComplete={mode === "signup" ? "new-password" : "current-password"} /></Field>
                {mode === "login" && (
                  <label className="flex cursor-pointer items-center gap-2 text-sm text-[var(--color-muted)]">
                    <input type="checkbox" checked={f.remember} onChange={(e) => setF({ ...f, remember: e.target.checked })} className="size-4 accent-pink-500" />
                    Remember me for 30 days <span className="text-xs opacity-70">(untick on a shared computer)</span>
                  </label>
                )}
                <motion.button whileTap={{ scale: 0.98 }} className="btn btn-primary w-full py-3 text-base" disabled={busy}>
                  {busy ? <Spinner /> : <>{mode === "login" ? "Log in" : "Create account"} <ArrowRight className="size-4" /></>}
                </motion.button>
              </form>
              {(state.providers.google || state.providers.github) && (
                <>
                  <div className="my-5 flex items-center gap-3 text-xs text-[var(--color-muted)]"><span className="h-px flex-1 bg-white/10" />or<span className="h-px flex-1 bg-white/10" /></div>
                  <div className="grid gap-2">
                    {state.providers.google && <a href="/api/auth/google" className="btn btn-ghost w-full py-2.5"><GoogleG /> Continue with Google</a>}
                    {state.providers.github && <a href="/api/auth/github" className="btn btn-ghost w-full py-2.5"><GitHubMark /> Continue with GitHub</a>}
                  </div>
                </>
              )}
              {!state.signup_open && state.has_users && <p className="mt-5 text-center text-xs text-[var(--color-muted)]">Sign-ups are closed. Ask the admin for an account.</p>}
            </>
          )}
        </motion.div>
      </section>
    </main>
  );
}

function Field({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="lbl">{label}</label>
      <div className="relative">
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-muted)]">{icon}</span>
        {children}
      </div>
    </div>
  );
}

function GoogleG() {
  /* official four-colour Google "G" */
  return (
    <svg viewBox="0 0 48 48" className="size-[18px]" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}
function GitHubMark() {
  return (<svg viewBox="0 0 24 24" className="size-4" fill="currentColor"><path d="M12 .5a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2.1c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1.1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1.1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-6 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0C17.3 4.6 18.3 5 18.3 5c.7 1.7.2 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .5Z" /></svg>);
}
