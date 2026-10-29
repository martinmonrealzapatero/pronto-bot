// Encryption for sensitive answers (allergies, diet, dislikes, exclusions).
// AES-256-GCM with the key from ENCRYPTION_KEY (32 random bytes, base64),
// held only in Supabase secrets. Stored format: version byte, 12-byte IV,
// then the ciphertext. The version byte lets us rotate the key later.

import { Buffer } from "node:buffer"; // the database driver stores Buffers as bytea

const KEY_VERSION = 1;
let keyPromise: Promise<CryptoKey> | null = null;

function getKey() {
  if (!keyPromise) {
    const raw = Uint8Array.from(atob(Deno.env.get("ENCRYPTION_KEY") ?? ""), (c) => c.charCodeAt(0));
    if (raw.length !== 32) throw new Error("ENCRYPTION_KEY must be 32 bytes in base64");
    keyPromise = crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
  }
  return keyPromise;
}

export async function encrypt(text: string | null | undefined): Promise<Uint8Array | null> {
  if (text == null || text === "") return null;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await getKey(), new TextEncoder().encode(text)),
  );
  const out = new Uint8Array(1 + iv.length + cipher.length);
  out[0] = KEY_VERSION;
  out.set(iv, 1);
  out.set(cipher, 1 + iv.length);
  return Buffer.from(out);
}

export async function decrypt(data: Uint8Array | null | undefined): Promise<string | null> {
  if (!data || data.length < 14) return null;
  if (data[0] !== KEY_VERSION) throw new Error("Unknown encryption key version");
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: data.slice(1, 13) },
    await getKey(),
    data.slice(13),
  );
  return new TextDecoder().decode(plain);
}
