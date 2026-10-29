// Participant codes and the welcome message with the sign-up link.
import { sql } from "./db.ts";
import { sendMessage } from "./telegram.ts";
import { FORM_URL, T } from "./texts.ts";
import { logEvent } from "./events.ts";

// No look-alikes: no 0/O, 1/I/L.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

// A random 4-character code that has never been issued before.
export async function newCode(): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const bytes = crypto.getRandomValues(new Uint8Array(4));
    const code = [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join("");
    const [row] = await sql`
      insert into used_codes (code) values (${code})
      on conflict do nothing returning code`;
    if (row) return code;
  }
  throw new Error("Could not create a new code");
}

export function formLink(code: string) {
  return `${FORM_URL}?code=${encodeURIComponent(code)}`;
}

export async function sendWelcome(chatId: number, participantId: string, code: string) {
  await sendMessage(chatId, T.welcome, [[{ text: T.openForm, url: formLink(code) }]]);
  await logEvent(participantId, "form_link_sent");
}

export async function approvedCount(): Promise<number> {
  const [r] = await sql`select count(*)::int as n from participants where status = 'approved'`;
  return r.n;
}
