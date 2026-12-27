import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/* Secrets in the settings table are stored with AES-256-GCM. Key: APP_KEY (base64, 32 bytes). */
function key(): Buffer {
  const k = Buffer.from(process.env.APP_KEY || "", "base64");
  if (k.length !== 32) throw new Error("APP_KEY missing or not 32 bytes (base64) in .env.local");
  return k;
}

export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return "enc:" + Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64");
}

export function decrypt(v: string | null | undefined): string {
  if (!v) return "";
  if (!v.startsWith("enc:")) return v;
  try {
    const raw = Buffer.from(v.slice(4), "base64");
    const d = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8");
  } catch {
    return "";
  }
}
