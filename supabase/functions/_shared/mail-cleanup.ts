// Clean-up of the pilot Gmail's own copies (Martin, 18 November).
// Every email sent through Gmail leaves a copy in the pilot's Sent folder:
// the sign-in codes (sent by Supabase) and the weekly email. Once a day this
// signs in over IMAP with the same app password and deletes for good the
// copies older than a day. Only these two kinds are touched, matched by their
// exact subject and sent from the pilot's own address; nothing else in the
// mailbox is read or changed. Nothing about the messages is logged, only how
// many were deleted.
import { FROM } from "./mail.ts";
import { EMAIL_SUBJECT } from "./weekly-email-text.ts";

const SUBJECTS = ["Your Tavola sign-in code", EMAIL_SUBJECT];
const MAX = 500;

// Gmail search for our own copies (IMAP quoted string, inner quotes escaped).
function query(extra: string): string {
  const subjects = SUBJECTS.map((s) => `subject:\\"${s.replace(/["\\]/g, "")}\\"`).join(" ");
  return `"from:me ${extra}{${subjects}}"`;
}

type Imap = { cmd: (line: string) => Promise<string[]>; close: () => void };

async function connect(): Promise<Imap> {
  const conn = await Deno.connectTls({ hostname: "imap.gmail.com", port: 993 });
  const enc = new TextEncoder(), dec = new TextDecoder();
  let buf = "", n = 0;
  const line = async (): Promise<string> => {
    while (!buf.includes("\r\n")) {
      const chunk = new Uint8Array(8192);
      const got = await conn.read(chunk);
      if (got === null) throw new Error("mail clean-up: connection closed");
      buf += dec.decode(chunk.subarray(0, got));
    }
    const i = buf.indexOf("\r\n");
    const l = buf.slice(0, i);
    buf = buf.slice(i + 2);
    return l;
  };
  // Greeting.
  if (!(await line()).startsWith("* OK")) throw new Error("mail clean-up: no greeting");
  // One command; returns its untagged lines, or throws if it isn't OK.
  // The command itself (it can hold the password) never appears in an error.
  const cmd = async (c: string) => {
    const tag = `a${++n}`;
    await conn.write(enc.encode(`${tag} ${c}\r\n`));
    const out: string[] = [];
    while (true) {
      const l = await line();
      if (l.startsWith(`${tag} `)) {
        if (!l.startsWith(`${tag} OK`)) throw new Error(`mail clean-up: ${c.split(" ")[0]} refused`);
        return out;
      }
      out.push(l);
    }
  };
  return { cmd, close: () => conn.close() };
}

const uidsOf = (lines: string[]) =>
  lines.filter((l) => l.startsWith("* SEARCH")).flatMap((l) => l.slice(8).trim().split(/\s+/)).filter((x) => /^\d+$/.test(x)).slice(0, MAX);

// Returns how many copies were deleted.
export async function cleanSentCopies(): Promise<{ ok: boolean; deleted?: number; error?: string }> {
  const pass = (Deno.env.get("GMAIL_APP_PASSWORD") ?? "").replace(/\s+/g, "");
  if (!pass) return { ok: false, error: "mail clean-up: no app password set" };
  let c: Imap | null = null;
  try {
    c = await connect();
    await c.cmd(`LOGIN "${FROM}" "${pass}"`);
    // Gmail's folder names depend on the account's language: find them by role.
    const boxes = await c.cmd(`LIST "" "*"`);
    const box = (flag: string) => {
      const l = boxes.find((b) => new RegExp(`^\\* LIST \\([^)]*\\\\${flag}\\b`).test(b));
      return l?.match(/ ("(?:[^"\\]|\\.)*"|\S+)$/)?.[1] ?? null;
    };
    const all = box("All"), trash = box("Trash");
    if (!all || !trash) throw new Error("mail clean-up: folders not found");

    // 1. Our copies older than a day go to the bin…
    await c.cmd(`SELECT ${all}`);
    const old = uidsOf(await c.cmd(`UID SEARCH X-GM-RAW ${query("in:sent older_than:1d ")}`));
    if (old.length) await c.cmd(`UID MOVE ${old.join(",")} ${trash}`);

    // 2. …and are deleted from the bin for good (only ours, never anything else there).
    await c.cmd(`SELECT ${trash}`);
    const binned = uidsOf(await c.cmd(`UID SEARCH X-GM-RAW ${query("")}`));
    if (binned.length) {
      await c.cmd(`UID STORE ${binned.join(",")} +FLAGS.SILENT (\\Deleted)`);
      await c.cmd(`UID EXPUNGE ${binned.join(",")}`);
    }
    await c.cmd("LOGOUT").catch(() => {});
    return { ok: true, deleted: binned.length };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "mail clean-up: failed" };
  } finally {
    try { c?.close(); } catch { /* already closed */ }
  }
}
