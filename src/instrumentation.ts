export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startWatchdog } = await import("./lib/watchdog");
  startWatchdog();
}
