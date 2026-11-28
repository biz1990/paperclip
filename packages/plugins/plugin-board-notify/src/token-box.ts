import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * Zalo rotates its refresh token on every refresh, so the newest one must
 * outlive a worker restart. It is kept in plugin state only as AES-256-GCM
 * ciphertext whose key comes from the Zalo app secret, which itself lives in
 * Paperclip secrets and is never stored here. Without the app secret the
 * stored value is useless.
 */
function keyFrom(appSecret: string): Buffer {
  return createHash("sha256").update(`paperclip.board-notify:zalo:${appSecret}`).digest();
}

export interface SealedBox {
  v: 1;
  iv: string;
  tag: string;
  data: string;
}

export function seal(value: unknown, appSecret: string): SealedBox {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFrom(appSecret), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return { v: 1, iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: data.toString("base64") };
}

/** Returns null when the box is missing, malformed, or sealed with another secret. */
export function open<T>(box: unknown, appSecret: string): T | null {
  if (!box || typeof box !== "object") return null;
  const sealed = box as Partial<SealedBox>;
  if (sealed.v !== 1 || !sealed.iv || !sealed.tag || !sealed.data) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", keyFrom(appSecret), Buffer.from(sealed.iv, "base64"));
    decipher.setAuthTag(Buffer.from(sealed.tag, "base64"));
    const plain = Buffer.concat([decipher.update(Buffer.from(sealed.data, "base64")), decipher.final()]);
    return JSON.parse(plain.toString("utf8")) as T;
  } catch {
    return null;
  }
}
