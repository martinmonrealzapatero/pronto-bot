// Tools for Martin only (build brief, step 8): the pause switch, alerts when
// the Claude credit runs low or spending passes a step, the waitlist, and the
// export of one participant's data. Commands work only from Martin's own
// Telegram account (OWNER_TELEGRAM_ID).
import { sql } from "./db.ts";
import { Keyboard, sendDocument, sendMessage } from "./telegram.ts";
import { decrypt } from "./crypto.ts";
import { logError } from "./log.ts";
import { logEvent } from "./events.ts";
import { T } from "./texts.ts";

const OWNER_ID = Deno.env.get("OWNER_TELEGRAM_ID") ?? "";

export const isOwner = (telegramId: number | string) => !!OWNER_ID && String(telegramId) === OWNER_ID;

// The test simulator sets this to fake a paused bot for its own fake
// participants, so the real bot is never paused by a test.
// `outside` runs a step outside the simulator's capture, so an alert about the
// real Anthropic account (limit reached, credit) still reaches Martin.
export const pauseOverride: {
  get?: () => boolean | undefined;
  simulating?: () => boolean;
  outside?: <R>(fn: () => R) => R;
} = {};

export async function isPaused(): Promise<boolean> {
  const fake = pauseOverride.get?.();
  if (fake !== undefined) return fake;
  const [s] = await sql`select paused from settings`;
  return !!s?.paused;
}

// A message to Martin, at most once per kind in the given hours, so an
// outage doesn't flood his chat. Recorded as a system event (no participant).
export async function alertOwner(kind: string, text: string, hours = 3): Promise<void> {
  if (!OWNER_ID) return;
  // Inside the test simulator, send it for real, outside the capture.
  if (pauseOverride.simulating?.()) {
    if (pauseOverride.outside) await pauseOverride.outside(() => alertOwner(kind, text, hours));
    return;
  }
  try {
    const [recent] = await sql`
      select 1 from events
      where participant_id is null and event = 'owner_alert' and props->>'kind' = ${kind}
        and at > now() - ${`${hours} hours`}::interval`;
    if (recent) return;
    const [row] = await sql`insert into events (event, props) values ('owner_alert', ${sql.json({ kind })}) returning id`;
    // Recorded first so two calls at once don't both send; removed again
    // if the message didn't go out, so the next check tries again.
    await sendMessage(Number(OWNER_ID), text).catch(async (e) => {
      await sql`delete from events where id = ${row.id}`;
      throw e;
    });
  } catch (e) {
    logError("owner alert", e);
  }
}

// Claude spending this month. When Martin has told Pronto his Anthropic
// spending limit (/limit), he gets a message at 50% and 80% of it, before
// it is reached; without one, a message each time spending passes another $5.
export const SPEND_STEP_USD = 5;
export const LIMIT_WARNINGS = [50, 80];
export async function checkSpending() {
  const [m] = await sql`
    select coalesce(sum(cost_usd), 0)::float as spent, (select spend_limit_usd::float from settings) as cap
    from llm_calls where at >= date_trunc('month', now())`;
  const month = new Date().toISOString().slice(0, 7);
  if (m.cap > 0) {
    const pct = [...LIMIT_WARNINGS].reverse().find((p) => m.spent >= (m.cap * p) / 100);
    if (pct) await alertOwner(`spend:${month}:${m.cap}:${pct}`, T.ownerNearLimit(pct, m.spent, m.cap), 24 * 40);
    return;
  }
  const step = Math.floor(m.spent / SPEND_STEP_USD) * SPEND_STEP_USD;
  if (step < SPEND_STEP_USD) return;
  await alertOwner(`spend:${month}:${step}`, T.ownerSpend(step, m.spent), 24 * 40);
}

// Tables that hold something about one person: every table with a
// participant_id column, so the export can't miss one added later.
async function personalTables(): Promise<string[]> {
  const rows = await sql`
    select table_name from information_schema.columns
    where table_schema = 'public' and column_name = 'participant_id'
    order by table_name`;
  return rows.map((r) => r.table_name as string);
}

// Everything held about one participant, as readable JSON. Encrypted
// answers are decrypted; Telegram file references are left out.
export async function exportData(pid: string): Promise<string> {
  const out: Record<string, unknown> = {};
  const [p] = await sql`select * from participants where id = ${pid}`;
  // The quick taste answers are kept encrypted: readable in the person's own copy.
  out.participant = p ? { ...p, tastes: JSON.parse((await decrypt(p.tastes).catch(() => null)) ?? "null") } : p;
  for (const table of await personalTables()) {
    const rows = await sql`select * from ${sql(table)} where participant_id = ${pid}`;
    out[table] = await Promise.all(rows.map(async (r) => {
      const row: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(r)) {
        if (k === "telegram_file_id") continue;
        // The receipt file itself (kept at most 48 hours) is not part of the copy; the list read from it is.
        if (table === "app_uploads" && k === "data") { row[k] = "(receipt file, deleted within 48 hours)"; continue; }
        if (v instanceof Uint8Array) {
          const plain = await decrypt(v).catch(() => null);
          row[k] = plain;
          if (plain && /^[\[{]/.test(plain)) {
            try {
              row[k] = JSON.parse(plain);
            } catch { /* plain text that starts with a bracket */ }
          }
        } else row[k] = v;
      }
      return row;
    }));
  }
  return JSON.stringify(out, null, 2);
}

// Martin's commands. Returns true when the message was one of them.
export async function ownerCommand(text: string, chatId: number): Promise<boolean> {
  const [cmd, arg] = text.trim().split(/\s+/);
  switch (cmd.toLowerCase()) {
    case "/pausebot":
      await sql`update settings set paused = true`;
      await sendMessage(chatId, T.ownerPaused);
      return true;
    case "/resumebot":
      await sql`update settings set paused = false`;
      await sendMessage(chatId, T.ownerResumed);
      return true;
    case "/spend": {
      const [m] = await sql`
        select coalesce(sum(cost_usd), 0)::float as month,
          coalesce(sum(cost_usd) filter (where at >= date_trunc('day', now())), 0)::float as today,
          (select spend_limit_usd::float from settings) as cap
        from llm_calls where at >= date_trunc('month', now())`;
      await sendMessage(chatId, T.ownerSpendNow(m.today, m.month, m.cap));
      return true;
    }
    case "/limit": {
      const usd = Number((arg ?? "").replace(/[$,]/g, (c) => (c === "," ? "." : "")));
      if (!(usd > 0)) {
        await sendMessage(chatId, T.ownerLimitHow);
        return true;
      }
      await sql`update settings set spend_limit_usd = ${usd}`;
      await sendMessage(chatId, T.ownerLimitSet(usd));
      await checkSpending();
      return true;
    }
    case "/waitlist": {
      const people = await sql`
        select id, code from participants where status = 'waitlisted' order by form_received_at nulls last`;
      if (!people.length) {
        await sendMessage(chatId, T.ownerWaitlistEmpty);
        return true;
      }
      for (const p of people) {
        const buttons: Keyboard = [[
          { text: T.approve, callback_data: `o:a:${p.id}` },
          { text: T.decline, callback_data: `o:d:${p.id}` },
        ]];
        await sendMessage(chatId, T.ownerWaitlistItem(p.code), buttons);
      }
      return true;
    }
    case "/export": {
      const code = (arg ?? "").toUpperCase();
      const [p] = code ? await sql`select id, code, telegram_chat_id from participants where code = ${code}` : [];
      if (!p?.telegram_chat_id) {
        await sendMessage(chatId, T.ownerExportNotFound(code || "?"));
        return true;
      }
      // Sent to the person themself, not to Martin: one less copy.
      await sendDocument(p.telegram_chat_id, `pronto-data-${p.code}.json`, await exportData(p.id), T.exportCaption);
      await logEvent(p.id, "data_exported");
      await sendMessage(chatId, T.ownerExported(p.code));
      return true;
    }
    case "/owner":
      await sendMessage(chatId, T.ownerHelp);
      return true;
  }
  return false;
}
