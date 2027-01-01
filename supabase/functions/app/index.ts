// The Tavola app's only door to Pronto (docs/app-spec.md).
// Every request must carry the person's Supabase sign-in (email + one-time
// code). The app never reads the database itself: this function does, for the
// signed-in person only, and runs Pronto's normal code (telegram/handler.ts)
// with the app as the "chat" (app-channel.ts).
//
// POST { action, ... }
//   me                      who they are, where they are in sign-up, latest feed
//   feed    { after }        Pronto's messages after an id
//   say     { text }         a typed message, as in the chat
//   tap     { id, data }     a button on one of Pronto's messages
//   upload  { media_type, base64 }   a receipt photo or PDF
//   kitchen                  fridge, freezer and pantry, for the Kitchen screen
//   item    { id, change }   a Kitchen change by tap (finished, binned, opened…), done in code
//   setup                    the current setup question again
//   resume                   messages back on after a pause
//   prefs   { week }         "Your week" and the Sunday summary on or off
//   push    { subscription } where to send "something new is waiting"
//   read_date { id, media_type, base64 }   the date on a pack, read from a photo (not saved; the person checks it)
//   dishes  { ask? }         today's ideas as data (Home and dish screens); ask makes new ones first
import { stored } from "../_shared/stored.ts";
import { canCook, toolsOf } from "../_shared/equipment.ts";
import { isFaded } from "../_shared/faded.ts";
import { cleanTags } from "../_shared/taste.ts";
import "../_shared/edge-runtime.ts";
import { sql } from "../_shared/db.ts";
import { logError } from "../_shared/log.ts";
import { isHere } from "../_shared/quiet.ts";
import { handleUpdate, nextSetupStep } from "../telegram/handler.ts";
import { longDate, openDateAsks } from "../_shared/date-ask.ts";
import { addTyped, awayChange, fromTyped, ownFoodsNow } from "../_shared/free-text.ts";
import { mustStay } from "../_shared/limits.ts";
import { APP_CHAT_BASE, feed, inAppRequest, processAuthDeletions, quiet, saveUpload, withPush } from "../_shared/app-channel.ts";
import { decrypt, encrypt } from "../_shared/crypto.ts";
import { cleanEvent, type Tracked } from "../_shared/track.ts";
import { shortName } from "../_shared/fridge-view.ts";
import { logEvent } from "../_shared/events.ts";
import { editKeyboard, sendMessage } from "../_shared/telegram.ts";
import { changeAllowed, keepLowRisk } from "../_shared/kitchen.ts";
import { MAX_FILES, appIdea, appReport, appReportFile } from "../_shared/report.ts";
import { weekLines, weekOff, weekSummary, rhythmLine } from "../_shared/week.ts";
import { EmailMode, emailOn, modeOf, setEmailMode } from "../_shared/weekly-email.ts";
import { planFor } from "../_shared/plan.ts";
import { blocklist, isBlocked } from "../_shared/safety.ts";
import { mealPairs, withPick } from "../_shared/meal-pairs.ts";
import { avoidedDishes, avoidedNow, latestSuggestionToday, loadCookbook, minutesAsked, pendingNudge, sendIdeas, servingsAsked, stillHave, tastesOf, ideasTap, recipeNotSent, sendRecipe, writeRecipe } from "../_shared/meals.ts";
import { quickMinutes } from "../_shared/scoring.ts";
import { T } from "../_shared/texts.ts";
import { needsCare } from "../_shared/feeling.ts";
import { exportData } from "../_shared/owner.ts";
import { QUESTIONS, validTaste } from "../_shared/quick-taste.ts";
import { RANDOM_EVERY_DAYS, randomFood, receiptAsks } from "../_shared/receipt-asks.ts";
import { newCode } from "../_shared/participants.ts";
import { cookAnswer, cookQuestion } from "../_shared/cook-ask.ts";
import { decide, isOwnerPid, joinPilot, nameOf, newInvite, people, asksOf, mealtimesDue, saveAssessment, saveKitchen } from "../_shared/signup-app.ts";
import { beliefs, chanceOf, clearAskKeyboard, confirmGone, confirmHave, quickCheck } from "../_shared/belief.ts";
import { checkRounds, MAX_CHECK_ROUNDS } from "../_shared/check-rounds.ts";
import { revive } from "../_shared/history.ts";
import { nearDateDiscount } from "../_shared/shelf-life.ts";
import { freezerDays, isSafetyFood, daysIfKept, lookUncertainty, RAW_MEAT_FISH, rowDays, shelfRow, uncertainty } from "../_shared/shelf-match.ts";
import { hasLook, lookFor } from "../_shared/shelf-look.ts";
import { readPackDate } from "../_shared/pack-date.ts";
import { dishPhotos, type PhotoRecipe } from "../_shared/dish-photo.ts";
import { gapsOf, recordGaps } from "../_shared/photo-gaps.ts";
import { dishRoles } from "../_shared/dish-roles.ts";
import { addExamples, clearExamples } from "../_shared/example-kitchen.ts";
const EXPORTS_PER_DAY = 3;
const RECIPES_PER_DAY = 40; // new recipes written by opening dishes

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
// Local simulator only: lets tests act as a made-up account. LLM_SIM_DIR is
// never set on Supabase, so this can't be switched on there.
// Also refused unless Supabase's address is a local one (independent review, 11 November).
const DEV_AUTH = !!Deno.env.get("LLM_SIM_DIR") && Deno.env.get("APP_DEV_AUTH") === "1" &&
  /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(Deno.env.get("SUPABASE_URL") ?? "");
if (DEV_AUTH) console.warn("app: LOCAL TEST SIGN-IN IS ON (x-dev-user). Never on Supabase.");
const UPLOADS_PER_DAY = 10;
// Browsers' push services only: the server never posts to any other address.
const PUSH_HOSTS = /^https:\/\/(fcm\.googleapis\.com|[a-z0-9.-]+\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)\//;
const MAX_UPLOAD = 10 * 1024 * 1024;
// A profile photo, resized on the phone to 256 px: well under this.
// The app lives at usetavola.com since 23 Dec 2026 (was martinmonrealzapatero.github.io).
const ORIGIN = DEV_AUTH ? "*" : "https://usetavola.com";

const cors = {
  "access-control-allow-origin": ORIGIN,
  "access-control-allow-headers": `authorization, content-type, apikey, x-client-info${DEV_AUTH ? ", x-dev-user" : ""}`,
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-max-age": "7200", // the browser asks permission once, not before every tap
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "content-type": "application/json" } });

async function signedInUser(req: Request): Promise<string | null> {
  if (DEV_AUTH) return req.headers.get("x-dev-user");
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token || !SUPABASE_URL) return null;
  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: ANON_KEY, authorization: `Bearer ${token}` } })
    .catch(() => null);
  if (!res?.ok) return null;
  const u = await res.json().catch(() => null);
  return typeof u?.id === "string" ? u.id : null;
}

// The sign-in email, only for the person's own data copy.
async function signedInEmail(req: Request): Promise<string | null> {
  if (DEV_AUTH) return null;
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: ANON_KEY, authorization: `Bearer ${token}` } })
    .catch(() => null);
  const u = res?.ok ? await res.json().catch(() => null) : null;
  return typeof u?.email === "string" ? u.email : null;
}

const updateId = () => 3_000_000_000_000 + Math.floor(Math.random() * 1_000_000_000_000);

// The person's internal chat number; a new account starts sign-up like /start did.
async function chatFor(authId: string): Promise<{ chat: number; pid: string | null }> {
  const [p] = await sql`select id, telegram_chat_id from participants where auth_user_id = ${authId}`;
  if (p) return { chat: Number(p.telegram_chat_id), pid: p.id };
  // Two first requests at once must not start two sign-ups: one at a time per
  // account within this copy of the function; across copies, the unique
  // auth_user_id lets only one win, and the other request uses the winner's row.
  const prev = starting.get(authId) ?? Promise.resolve();
  const next = prev.catch(() => {}).then(async () => {
    const [again] = await sql`select id, telegram_chat_id from participants where auth_user_id = ${authId}`;
    if (again) return { chat: Number(again.telegram_chat_id), pid: again.id as string | null };
    try {
      return await firstSignUp(authId);
    } catch (e: any) {
      if (e?.code !== "23505") throw e;
      const [won] = await sql`select id, telegram_chat_id from participants where auth_user_id = ${authId}`;
      return { chat: Number(won.telegram_chat_id), pid: won.id as string | null };
    }
  });
  starting.set(authId, next);
  try {
    return await next;
  } finally {
    if (starting.get(authId) === next) starting.delete(authId);
  }
}
const starting = new Map<string, Promise<{ chat: number; pid: string | null }>>();

// A new app account (Martin, 23 Dec): a participant row waiting to join, no
// Tally link any more. The Join screen does the rest. Unjoined accounts are
// removed after 7 days by the background job, as unused codes always were.
async function firstSignUp(authId: string): Promise<{ chat: number; pid: string | null }> {
  const [{ n }] = await sql`select nextval('app_chat_seq')::bigint as n`;
  const chat = APP_CHAT_BASE + Number(n);
  const code = await newCode();
  const [made] = await sql`insert into participants (code, telegram_user_id, telegram_chat_id, status, code_expires_at, auth_user_id)
    values (${code}, ${chat}, ${chat}, 'code_issued', now() + interval '7 days', ${authId}) returning id`;
  await logEvent(made.id, "start", { where: "app" });
  return { chat, pid: made.id };
}

// "mozarela" finds Mozzarella: each word typed must start a word of the food,
// or be close to one (1 typo, 2 for long words).
function matchesFood(q: string, text: string): boolean {
  const words = text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const dist = (a: string, b: string) => {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    return d[a.length][b.length];
  };
  return q.split(" ").filter(Boolean).every((t) => words.some((w) => {
    if (w.startsWith(t)) return true;
    if (t.length < 4) return false;
    const allow = t.length >= 7 ? 2 : 1;
    return dist(t, w) <= allow || dist(t, w.slice(0, t.length)) <= allow || dist(t, w.slice(0, t.length + 1)) <= allow;
  }));
}

// Eggs left: what the person set, or the number on the pack ("Organic eggs 6",
// "UOVA X10") times the packs, or 6 a pack when the receipt doesn't say.
function eggsLeft(r: { units_left: number | null; name: string; raw_text: string | null; pack_count: number }): number {
  if (r.units_left !== null && r.units_left !== undefined) return r.units_left;
  const m = `${r.name} ${r.raw_text ?? ""}`.match(/(?:\bx\s*|\b)(4|6|8|10|12|15|18|20|24|30)\b/i);
  return (m ? Number(m[1]) : 6) * Math.max(1, r.pack_count || 1);
}

// Once Pronto has asked about a food, answered or not, it leaves that food alone for some days:
// in the simulation of 26 Dec two people quit over the same question again. Raw meat, fish and ready meals: one day.
const LEAVE_ALONE_DAYS = 3;

async function kitchen(pid: string) {
  const belief = await beliefs(pid);
  const avoid = await blocklist(pid);
  // Quick-check limits (Martin, 15 Dec): a food confirmed in the last day is
  // not asked again, and at most 2 rounds of questions a day.
  const answers = await sql`
    select e.at from events e join participants p on p.id = e.participant_id
    where e.participant_id = ${pid} and e.event = 'check_answer' and coalesce(e.props->>'where', 'swipe') = 'swipe'
      and (e.at at time zone coalesce(p.time_zone, 'Europe/Rome'))::date = (now() at time zone coalesce(p.time_zone, 'Europe/Rome'))::date
    order by e.at`;
  const roundsDone = checkRounds(answers.map((a) => new Date(a.at)));
  const rows = await sql`
    select i.id, i.name, i.food_group, i.storage, i.status, i.est_use_by::text as use_by, i.pack_count,
      coalesce(i.checked_at > now() - interval '24 hours', false) as checked_recently, i.checked_at,
      coalesce(i.checked_at > now() - make_interval(days => case when i.food_group in ('raw_meat', 'chilled_ready') then 1 else ${LEAVE_ALONE_DAYS} end), false) as leave_alone,
      i.frozen_at::date::text as frozen, i.shelf_life_source = 'pack_date' as from_label, i.is_staple, i.receipt_id is null as typed,
      i.units_left, i.raw_text, i.icon, i.price_eur, i.discount_eur, i.shelf_row, i.shelf_cat,
      exists (select 1 from receipts r where r.id = i.receipt_id and r.model_used = 'example') as example,
      coalesce((i.frozen_at at time zone coalesce(p.time_zone, 'Europe/Rome'))::date = (now() at time zone coalesce(p.time_zone, 'Europe/Rome'))::date, false) as frozen_today,
      (i.est_use_by - (now() at time zone coalesce(p.time_zone, 'Europe/Rome'))::date)::int as days_left
    from items i join participants p on p.id = i.participant_id
    where i.participant_id = ${pid} and i.status <> 'gone'
    order by i.storage, i.est_use_by nulls last, i.name`;
  return rows.map((r) => ({
    id: r.id, name: shortName(r.name), group: r.food_group, storage: r.storage, typed: r.typed, // no receipt: they told Pronto
    status: r.status,
    use_by: r.use_by, packs: r.pack_count, frozen: r.frozen,
    // From "Try it with an example kitchen" (example-kitchen.ts): the Kitchen says so.
    ...(r.example ? { example: true } : {}),
    // Days until its date in the person's own time zone (negative: the date has passed).
    // Pantry food and drinks keep, and breakfast staples are only "may have": no countdown for those.
    // Every fresh food shows a date, staples included (Martin, 17 November: piadina and bread had none).
    days_left: ["pantry", "drink"].includes(r.food_group) || r.storage === "freezer" ? null : r.days_left,
    from_label: !!r.from_label,
    faded: isFaded(r as any), // well past its date: folded under "Probably gone"
    // A date about safety (use-by) or only quality (best before): the food sheet words a passed pack date by it.
    safety: isSafetyFood(shelfRow(r.shelf_row), r.shelf_cat, r.food_group, r.storage),
    // In the freezer: how many days it keeps there, when the table knows.
    freezer_days: r.storage === "freezer" ? freezerDays(shelfRow(r.shelf_row), r.shelf_cat) : null,
    frozen_today: r.frozen_today === true,
    // How sure Pronto is that it's still there (belief.ts): "unsure" gets a
    // small mark, "probably_gone" moves to "Check these first".
    // Confirmed by the person in the last day: Pronto takes their word (15 Dec).
    belief: r.checked_recently ? "sure" : belief.get(r.id)?.belief ?? "sure",
    // May the Kitchen quick check ask about it now? (see checkRounds)
    // Once answered, a food is left alone for 3 days (LEAVE_ALONE_DAYS), raw meat and fish for one.
    ask_ok: !r.leave_alone && roundsDone < MAX_CHECK_ROUNDS,
    // Eggs are counted one by one; everything else by packs.
    // Single pieces left: eggs always; other foods once someone said pieces ("3 piadine left").
    units: r.food_group === "eggs" ? eggsLeft(r as any) : r.units_left ?? null,
    icon: r.icon ?? null,
    // A food they avoid (someone else at home may eat it): on the list, never under "Use first".
    avoid: isBlocked(`${r.name} ; ${r.raw_text ?? ""}`, avoid),
    // Bought at a big discount and no pack date yet: shown as "Near date" (Martin, 30 Nov).
    near_date: !r.from_label && nearDateDiscount(r.food_group, Number(r.price_eur ?? 0), Number(r.discount_eur ?? 0)),
  }));
}

// Foods whose date is still Pronto's estimate, the least sure first (date_asks, receipt_asks).
async function dateCandidates(pid: string) {
  const rows = await sql`
    select i.id, i.name, i.food_group, i.icon, i.est_use_by::text as use_by, i.shelf_row,
      (i.checked_at > now() - interval '3 days') as checked_lately,
      exists (select 1 from events e where e.participant_id = ${pid} and e.event = 'date_ask_skipped'
        and e.props->>'id' = i.id::text and e.at > now() - interval '30 days') as skipped_month,
      exists (select 1 from events e where e.participant_id = ${pid} and e.event in ('date_ask_skipped', 'date_asked')
        and e.props->>'id' = i.id::text and e.at > now() - make_interval(days => case when i.food_group in ('raw_meat', 'chilled_ready') then 1 else ${LEAVE_ALONE_DAYS} end)) as asked_today
    from items i
    where i.participant_id = ${pid} and i.status <> 'gone' and i.storage <> 'freezer'
      and i.est_use_by is not null and coalesce(i.shelf_life_source, '') not in ('pack_date', 'person', 'date_asked')
      and i.food_group not in ('pantry', 'drink')
      and i.est_use_by > current_date - 3 and i.est_use_by < current_date + 60
    order by i.est_use_by limit 60`;
  // Loose fruit and veg (no printed date) are asked how they look
  // instead (Martin, 24 Dec), when they rank among the most uncertain.
  return rows
    .filter((r) => !r.asked_today)
    .map((r) => {
      const row = shelfRow(r.shelf_row);
      const meat = !!row && RAW_MEAT_FISH.has(row[1]) || (!row && r.food_group === "raw_meat");
      const look = !!row && row[5] === "none" && hasLook(row[1]);
      return { r, meat, look, key: row ? row[1] : "", score: look ? lookUncertainty(row!) : uncertainty(row, r.food_group) };
    })
    // Other foods with no printed date score 0 (nothing to read); foods
    // without a table row keep the old rule (no loose fruit, veg or salad).
    .filter((x) => x.score > 0 && !(x.r.shelf_row == null && ["fruit_veg_hardy", "leafy"].includes(x.r.food_group)))
    .filter((x) => x.meat || !x.r.skipped_month)
    .filter((x) => !(x.look && x.r.checked_lately)) // a look answer holds for 3 days
    .sort((a, b) => b.score - a.score || String(a.r.use_by).localeCompare(String(b.r.use_by)));
}
type DateCandidate = Awaited<ReturnType<typeof dateCandidates>>[number];
const dateAsk = ({ r, look, key }: DateCandidate) => ({ id: r.id, name: r.name, group: r.food_group, icon: r.icon, use_by: r.use_by,
  ...(look ? { kind: "look", ...lookFor(key, r.name) } : { kind: "date" }) });

// Setup ends with the welcome message (handler.ts: menu_set; help_pinned for people from before).
async function setupDone(pid: string) {
  const [e] = await sql`select 1 from events where participant_id = ${pid} and event in ('menu_set', 'help_pinned') limit 1`;
  return !!e;
}

// The weekly email switch on My profile: null while Martin hasn't switched the
// option on; otherwise whether it's on, and the sign-in address it goes to.
// mode: auto (only when Pronto can't reach the person otherwise), on (every week), off.
async function emailState(authId: string, pid: string) {
  if (!(await emailOn())) return null;
  const [u] = await sql`select email from auth.users where id = ${authId}`;
  const [p]: any[] = await sql`select weekly_email_at, weekly_email_stop_at from participants where id = ${pid}`;
  return { mode: p ? modeOf(p) : "off", address: u?.email ?? null };
}

// "Your week" for the Today screen: the same words as the Sunday summary.
// null when the person switched it off.
async function week(pid: string) {
  if (await weekOff(pid)) return null;
  const [p] = await sql`select coalesce(time_zone, 'Europe/Rome') as tz from participants where id = ${pid}`;
  const w = await weekSummary(pid, p.tz);
  // used / used_eur / meals: the "Saved this week" box on My profile.
  return { lines: weekLines(w), run: rhythmLine(w), note: T.weekSource, used: w.used, used_eur: Math.round(w.usedEur), meals: w.meals,
    streak: w.days, streak_today: w.today, week_days: w.weekDays, freezes: w.freezes ?? 0,
    last_days: w.lastDays, risk: w.risk ?? null,
    binned: w.binned ?? 0, binned_eur: Math.round(w.binnedEur ?? 0), used_names: w.usedNames ?? [], binned_names: w.binnedNames ?? [] };
}

const MAX_IMAGE = 7 * 1024 * 1024;
const MAX_VIDEO = 50 * 1024 * 1024;
async function reportFile(req: Request, url: URL, authId: string) {
  const type = (req.headers.get("content-type") ?? "").split(";")[0].trim();
  const isImage = /^image\/(jpeg|png|webp)$/.test(type);
  const isVideo = /^video\/(mp4|quicktime|webm)$/.test(type);
  if (!isImage && !isVideo) return json({ error: "That file type can't be sent. Use a screenshot or a screen recording." }, 400);
  const limit = isVideo ? MAX_VIDEO : MAX_IMAGE;
  if (Number(req.headers.get("content-length") ?? 0) > limit) return json({ error: isVideo ? "That recording is too big (50 MB at most)." : "That screenshot is too big." }, 413);
  try {
    const [gone] = await sql`select 1 from auth_deletions where auth_user_id = ${authId}`;
    if (gone) return json({ status: "left" }, 410);
    const { pid } = await chatFor(authId);
    if (!pid) return json({ error: "not available" }, 503);
    const bytes = new Uint8Array(await req.arrayBuffer());
    if (!bytes.length || bytes.length > limit) return json({ error: isVideo ? "That recording is too big (50 MB at most)." : "That screenshot is too big." }, 413);
    const n = Math.max(1, Math.min(MAX_FILES, Number(url.searchParams.get("n")) || 1));
    const of = Math.max(n, Math.min(MAX_FILES, Number(url.searchParams.get("of")) || n));
    const [me] = await sql`select id, code from participants where id = ${pid}`;
    const ok = await appReportFile(me as { id: string; code: string }, { report: url.searchParams.get("report") ?? "", n, of, bytes, type });
    if (!ok) return json({ error: "We couldn't attach that. Send the report again." }, 400);
    return json({ ok: true });
  } catch (e) {
    console.error("report_file failed", e instanceof Error ? e.message : "unknown");
    return json({ error: "That didn't send. Try again." }, 500);
  }
}

// The quick choices under "Tweak" (Martin, 21 Dec), as words for Pronto's brief.
const TWEAKS: Record<string, string> = {
  quicker: "Quicker than these.", lighter: "Lighter.", filling: "More filling.",
  warm: "Something warm.", different: "Something different from what I usually cook.",
};

// The cookbook's dishes and their photos, read once per server instance for
// 10 minutes (no personal data). If it can't be read, ideas keep their kind photo.
let book: { at: number; rows: PhotoRecipe[] } | null = null;
// The idea a cooked meal came from, for its photo and its facts (kind, cuisine, recipe).
async function cookedIdea(pid: string, dish: string, at: Date | string): Promise<{ option: any | null; slot: string | null; options: any[] }> {
  const rows = await sql`select options, tapped_option, slot from suggestions
    where participant_id = ${pid} and outcome = 'cooked' and sent_at <= ${at} and sent_at > ${at}::timestamptz - interval '4 days'
    order by sent_at desc limit 20`;
  for (const r of rows) {
    const o = r.options?.[r.tapped_option - 1];
    if (o && String(o.title).toLowerCase() === String(dish).toLowerCase()) return { option: o, slot: r.slot ?? null, options: r.options };
  }
  return { option: null, slot: null, options: [] };
}

// What the photo match reads of an idea: its name, its English name and its foods. Used here only, not kept.
const toPicture = (o: any, foods: Map<string, string>) => ({
  title: String(o.title ?? ""), kind: o.kind, base: o.base, ...(o.english ? { english: String(o.english) } : {}),
  words: [...(o.item_ids ?? []).map((id: string) => foods.get(id) ?? ""), ...(o.to_buy ?? []).map((b: any) => String(b.item ?? ""))].join(" ; "),
});
async function photoBook(): Promise<PhotoRecipe[]> {
  if (book && Date.now() - book.at < 10 * 60_000) return book.rows;
  const rows = await sql`select id, title, kind, foods, photo_key from recipes`.catch((e) => { logError("photo book", e); return []; });
  book = { at: Date.now(), rows: rows as unknown as PhotoRecipe[] };
  return book.rows;
}

// No stovetop: far fewer dishes, so the ideas screen says so (Martin, 28 Dec).
const smallKitchen = (p: any) => { const t = toolsOf(stored(p?.assessment)); return !!t && !t.includes("hob"); };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  // The app waking the server (api.ts): nothing is read or answered, only the database line opened.
  if (req.method === "GET") { sql`select 1`.catch(() => {}); return new Response(null, { status: 204, headers: cors }); }
  if (req.method !== "POST") return json({ error: "not found" }, 404);
  const came = Date.now();
  const authId = await signedInUser(req);
  const signIn = Date.now() - came;
  if (!authId) return json({ error: "sign in" }, 401);
  // Report tab attachments (Martin, 29 Nov): screenshots and screen recordings
  // up to 50 MB each (Telegram's limit for bots), sent as the raw file rather
  // than base64 so a big video fits in the function's memory. Forwarded to
  // Martin on Telegram only, never stored, and never read by an AI.
  const url = new URL(req.url);
  if (url.searchParams.get("action") === "report_file") return reportFile(req, url, authId);
  // Biggest allowed JSON request: a 10 MB file as base64, plus a little.
  if (Number(req.headers.get("content-length") ?? 0) > 14 * 1024 * 1024) return json({ error: "file too big" }, 413);
  const body = await req.json().catch(() => ({}));

  try {
    // Sign-in accounts of people who left are deleted as soon as possible.
    processAuthDeletions().catch(() => {});
    // Someone who left: their account is being deleted; never start a new sign-up for it.
    const [gone] = await sql`select 1 from auth_deletions where auth_user_id = ${authId}`;
    if (gone) return json({ status: "left" }, 410);
    const { chat, pid } = await chatFor(authId);
    if (!pid) return json({ error: "not available" }, 503);
    const from = { id: chat };
    const chatRef = { id: chat, type: "private" };

    const run = (update: Record<string, unknown>) =>
      inAppRequest(() => handleUpdate({ update_id: updateId(), ...update }));
    // After anything Pronto did: the new messages, and where the person stands
    // now ("left" once their data is deleted, so the app can say so and stop).
    const reply = async (ids: number[]) => {
      const [now] = await sql`select status from participants where id = ${pid}`;
      // Just left: their sign-in goes now, so the same email can join again as someone new.
      if (!now) await processAuthDeletions().catch((e) => logError("auth deletion after leaving", e));
      return json({ status: now?.status ?? "left", feed: now ? await feed(pid, ids) : [], left: now ? undefined : T.leaveDone });
    };

    // How long each kind of request takes, in the function logs (the action's
    // name and milliseconds only, nothing about the person), to find slow screens.
    const started = Date.now();
    const action = String(body.action ?? "").slice(0, 20);
    // Using the app counts as being here (quiet.ts), at most one note a minute.
    if (isHere(action, String(body.name ?? ""))) {
      sql`update participants set last_seen_at = now() where id = ${pid} and (last_seen_at is null or last_seen_at < now() - interval '1 minute')`.catch((e) => logError("last seen", e));
    }
    try {
    switch (body.action) {
      case "me": {
        const [p] = await sql`select status, code, case when away_until >= current_date then to_char(away_until, 'YYYY-MM-DD') end as away_until,
          case when away_until >= current_date and away_from > current_date then to_char(away_from, 'YYYY-MM-DD') end as away_from,
          default_servings, weekday_cook_minutes, meal_slots, push_details, analytics_consent, tour_done_at is not null as tour_done,
          assessed_at is not null as assessed, assessment, chef_type from participants where id = ${pid}`;
        // Everything at once (17 Dec: Home waited about 8 seconds for these one after another).
        const ok = p?.status === "approved";
        const [setupOk, items, receipt, wk, off, mail] = await Promise.all([
          ok ? setupDone(pid) : Promise.resolve(true),
          feed(pid, null, Math.max(0, Number(body.after ?? 0))),
          // Foods they typed count as a start too (26 Dec); the example kitchen doesn't.
          sql`(select 1 from receipts where participant_id = ${pid} and model_used is distinct from 'example' limit 1)
            union all (select 1 from items i where i.participant_id = ${pid} and not exists (select 1 from receipts r where r.id = i.receipt_id and r.model_used = 'example') limit 1)`,
          ok ? week(pid).catch(() => null) : Promise.resolve(null),
          weekOff(pid).catch(() => false),
          ok ? emailState(authId, pid) : Promise.resolve(null),
        ]);
        const [who, owner] = await Promise.all([nameOf(pid).catch(() => ({ name: null, country: null })), isOwnerPid(pid)]);
        return json({
          // In-app sign-up (23 Dec): first name for greetings, whether the
          // assessment is done, the chef type, and whether this is Martin.
          name: who.name,
          assessed: !!p?.assessed,
          chef: p?.chef_type ?? null,
          // The three questions asked while the first receipt is read (28 Dec): which are open.
          asks: ok ? asksOf(p?.assessment, !!p?.assessed, p?.meal_slots) : null,
          owner,
          // The first-use tour runs once per person (saved on the account).
          tour: ok && !p?.tour_done,
          status: p?.status ?? "left",
          // Approved, but the setup taps (time zone, meals, cooking time, breakfast)
          // aren't finished: ideas can't be scheduled until they are, so the app says so.
          setup: ok && !setupOk,
          feed: items,
          push_key: Deno.env.get("VAPID_PUBLIC_KEY") ?? null,
          // The notification offer waits until the first receipt is in.
          has_receipt: !!receipt.length,
          week: wk,
          week_on: !off,
          push_details: p?.push_details !== false,
          // Pilot measurement: true, false, or null (not asked yet).
          measurement: p?.analytics_consent ?? null,
          // Weekly email (opt-in): shown only once Martin switched it on for the pilot.
          email: mail,
          // The last day away, if the person said they're away and it hasn't passed.
          away_until: p?.away_until ?? null,
          away_from: p?.away_from ?? null,
          // Settings shown and changed on the You screen.
          settings: { servings: p?.default_servings ?? 1, cook_minutes: p?.weekday_cook_minutes ?? 30, meals: p?.meal_slots ?? "dinner_only" },
        });
      }
      case "join": {
        // Join the pilot (in-app sign-up). Name and country come from the sign-in screen.
        const out = await joinPilot(pid, body);
        if ("error" in out) return json({ error: out.error }, 400);
        return json(out);
      }
      case "assess": {
        // The onboarding assessment; once in, setup finishes (welcome, no chat questions).
        const out = await saveAssessment(pid, body.answers ?? {});
        if ("error" in out) return json({ error: out.error }, 400);
        const [me] = await sql`select status from participants where id = ${pid}`;
        if (me?.status === "approved" && !(await setupDone(pid))) await inAppRequest(() => nextSetupStep(pid, chat)).catch((e) => logError("setup after assess", e));
        return json({ chef: out.chef, status: me?.status ?? "left" });
      }
      case "kitchen_asks": {
        // Days at home, kitchen tools, basics (28 Dec): each saved as it is answered.
        const out = await saveKitchen(pid, body);
        if ("error" in out) return json({ error: out.error }, 400);
        const [q] = await sql`select default_servings, weekday_cook_minutes, meal_slots from participants where id = ${pid}`;
        return json({ asks: out, settings: { servings: q.default_servings ?? 1, cook_minutes: q.weekday_cook_minutes ?? 30, meals: q.meal_slots ?? "dinner_only" } });
      }
      case "example_kitchen": {
        // No receipt at hand: everyday foods to try Tavola with, or take them away again.
        if (body.clear === true) await clearExamples(pid);
        else if (!(await addExamples(pid)) && !(await kitchen(pid)).length) return json({ error: "That didn't work. Try again, or add a receipt." }, 400);
        return json({ status: "approved", items: await kitchen(pid), week: await week(pid).catch(() => null) });
      }
      case "people": {
        // Pilot people: Martin only.
        if (!(await isOwnerPid(pid))) return json({ error: "not found" }, 404);
        return json(await people());
      }
      case "people_decide": {
        if (!(await isOwnerPid(pid))) return json({ error: "not found" }, 404);
        const id = String(body.id ?? "");
        const ok = /^[0-9a-f-]{36}$/.test(id) && await decide(id, body.let_in === true);
        if (ok && body.let_in === true) {
          // One notification: "You're in". With the assessment done, setup ends with the usual welcome.
          const [them] = await sql`select telegram_chat_id, assessed_at from participants where id = ${id}`;
          const chatId = Number(them.telegram_chat_id);
          await withPush({ kind: "joined", title: "You're in the Tavola pilot", body: "Martin let you in. Open Tavola to start.", url: "/" }, async () => {
            if (them.assessed_at && !(await setupDone(id))) await nextSetupStep(id, chatId);
            else await sendMessage(chatId, "You're in! Martin let you into the pilot. Open Tavola to finish setting up.");
          }).catch((e) => logError("after let in", e));
        }
        return json(await people());
      }
      case "invite_new": {
        if (!(await isOwnerPid(pid))) return json({ error: "not found" }, 404);
        const code = await newInvite();
        return json({ code, ...(await people()) });
      }
      case "feed":
        return json({ feed: await feed(pid, null, Math.max(0, Number(body.after ?? 0))) });

      case "say": {
        const text = String(body.text ?? "").trim().slice(0, 2000);
        if (!text) return json({ feed: [] });
        // A notification only if they've left the chat (or the Kitchen, when they asked there) by the time the answer comes (17 Dec).
        if (body.where === "fridge") {
          const [p] = await sql`select * from participants where id = ${pid}`;
          if (p?.status === "approved") {
            const out = await withPush({ kind: "answer", seenOn: "fridge" }, () => inAppRequest(() => addTyped(p as any, chat, text)));
            if (out.result === false) return json({ error: "That didn't get added. Try again in a moment." }, 503);
            if (out.result) return reply(out.newIds);
          }
        }
        const { newIds } = await withPush({ kind: "answer", ...(body.where === "fridge" ? { seenOn: "fridge" } : {}) }, () => run({ message: { message_id: 0, date: 0, from, chat: chatRef, text } }));
        return reply(newIds);
      }

      // Which screen is open: only its name, only the latest (17 Dec). A reply or a
      // read receipt then skips the notification while that screen is on.
      case "screen": {
        const name = String(body.name ?? "");
        if (!/^[a-z]{1,20}$/.test(name)) return json({ error: "bad screen" }, 400);
        await sql`update participants set last_screen = ${name}, last_screen_at = now() where id = ${pid}`;
        return json({ ok: true });
      }

      // Pilot measurement (18 Dec): stored only after the person said yes.
      case "track": {
        const list = Array.isArray(body.events) ? body.events.slice(0, 50) : [];
        const [me] = await sql`select analytics_consent from participants where id = ${pid}`;
        if (me?.analytics_consent !== true) return json({ ok: true, stored: 0 });
        const rows = list.map((e: unknown) => cleanEvent(e)).filter(Boolean) as Tracked[];
        for (const r of rows) {
          await sql`insert into events (participant_id, event, at, props) values (${pid}, ${r.event}, ${r.at}, ${sql.json(r.props as any)})`;
        }
        return json({ ok: true, stored: rows.length });
      }
      // Yes or no to pilot measurement. No deletes what was recorded with it.
      case "measurement": {
        if (typeof body.on !== "boolean") return json({ error: "bad choice" }, 400);
        await sql`update participants set analytics_consent = ${body.on}, analytics_consent_at = now() where id = ${pid}`;
        if (!body.on) await sql`delete from events where participant_id = ${pid} and props ? 'v1'`;
        return json({ measurement: body.on });
      }

      case "tap": {
        // Only a button that is really on this person's message can be tapped.
        const id = Number(body.id), data = String(body.data ?? "");
        const [mine] = await feed(pid, [id]);
        if (!mine || !mine.buttons.flat().some((b) => b.data === data)) return json({ error: "button not found" }, 400);
        const { newIds } = await run({
          callback_query: { id: `app:${updateId()}`, from, data, message: {
            message_id: id, chat: chatRef, text: mine.text,
            // The buttons as they are now, as Telegram sends them: questions
            // where several answers can be ticked (breakfast) read the ticks from here.
            reply_markup: { inline_keyboard: mine.buttons.map((row) => row.map((b) => (b.url ? { text: b.text, url: b.url } : { text: b.text, callback_data: b.data }))) },
          } },
        });
        const [q] = await sql`select quiet from app_messages where id = ${id} and participant_id = ${pid}`;
        // Replies to a Fridge question stay in the Fridge; a recipe or "Cooked" always shows in the chat.
        if (q?.quiet && !/^[sk]:/.test(data)) await quiet(pid, newIds);
        return reply([...new Set([id, ...newIds])]);
      }

      case "upload": {
        // Only approved participants, and a daily limit (independent review, 11 November).
        const [me] = await sql`select status from participants where id = ${pid}`;
        if (me?.status !== "approved") return json({ error: "Receipts can be added once Martin has approved your sign-up." }, 403);
        const [{ n }] = await sql`select count(*)::int as n from app_uploads where participant_id = ${pid} and created_at > now() - interval '1 day'`;
        if (n >= UPLOADS_PER_DAY) return json({ error: "That's the most receipts for today. Try again tomorrow." }, 429);
        const type = String(body.media_type ?? "");
        if (!/^(image\/(jpeg|png|webp|heic)|application\/pdf)$/.test(type)) return json({ error: "photo or PDF only" }, 400);
        const bytes = Uint8Array.from(atob(String(body.base64 ?? "")), (c) => c.charCodeAt(0));
        if (!bytes.length || bytes.length > MAX_UPLOAD) return json({ error: "file too big" }, 400);
        const fileId = await saveUpload(pid, type, bytes);
        const message = type === "application/pdf"
          ? { document: { file_id: fileId, mime_type: type, file_name: "receipt.pdf" } }
          : { photo: [{ file_id: fileId, width: 0, height: 0 }] };
        const { newIds } = await withPush({ kind: "receipt" }, () => run({ message: { message_id: 0, date: 0, from, chat: chatRef, ...message } }));
        return reply(newIds);
      }

      case "export": {
        // Settings, "Download my data": the same file Martin could send with
        // /export, made on request, sent straight to the signed-in person and
        // never stored. At most 3 a day.
        const [{ n }] = await sql`select count(*)::int as n from events where participant_id = ${pid} and event = 'data_downloaded' and at > now() - interval '1 day'`;
        if (n >= EXPORTS_PER_DAY) return json({ error: "You've downloaded your data 3 times today. Try again tomorrow." }, 429);
        await logEvent(pid, "data_downloaded");
        const [me] = await sql`select code from participants where id = ${pid}`;
        const data = JSON.parse(await exportData(pid));
        data.sign_in = { email: await signedInEmail(req), note: "Kept by Supabase's sign-in service." };
        return json({ filename: `tavola-data-${me?.code ?? "me"}.json`, data });
      }

      case "kitchen":
        return json({ items: await kitchen(pid), week: await week(pid).catch(() => null) });

      // Home and the dish screens (redesign, 21 Nov): today's ideas as data,
      // so the app can show them as photo cards. With ask, new ideas are made
      // first, the same way as asking in the chat (same filters, same checks).
      // The typed "My way" words go to the model only, never stored or logged.
      case "dishes": {
        const [p] = await sql`select * from participants where id = ${pid}`;
        if (p?.status !== "approved") return json({ dishes: null });
        const tz = p.time_zone ?? "Europe/Rome";
        const ask = body.ask && typeof body.ask === "object" ? body.ask as Record<string, unknown> : null;
        let newIds: number[] = [], quickNote: string | null = null, foodTip: string | null = null;
        // The dish of a notification (24 Dec): opening the ideas adds two more to it. Asking
        // Home for anything for the same meal does too, so the dish they came for is there.
        const latest = ask ? await latestSuggestionToday(pid, tz) : null;
        const meal = ask && ["lunch_today", "tonight"].includes(String(ask.when)) ? (ask.when === "lunch_today" ? "lunch" : "dinner") : null;
        const wantsMore = !!ask && ask.nudge !== true && !ask.food && !!latest && (ask.complete === true || (ask.more !== true && String(ask.mood) === "any" && !!meal));
        const [starter] = wantsMore ? await sql`update suggestions set options = jsonb_set(options, '{0,starter}', 'false')
          where id = ${latest} and options->0->>'starter' = 'true' and jsonb_array_length(options) = 1 and tapped_at is null
            and (${ask!.complete === true} or slot = ${meal ?? "dinner"}) returning id, slot, servings, options` : [];
        if (starter) {
          const undo = () => sql`update suggestions set options = jsonb_set(options, '{0,starter}', 'true') where id = ${starter.id} and jsonb_array_length(options) = 1`;
          await logEvent(pid, "app_dishes_asked", { when: starter.slot === "lunch" ? "lunch_today" : "tonight", mood: "any", complete: true });
          const before = (await feed(pid, (await sql`select id from app_messages where participant_id = ${pid} order by id desc limit 20`).map((r) => Number(r.id))))
            .filter((m) => m.buttons.flat().some((b) => b.data === `s:${starter.id}:1`)).map((m) => m.id);
          try {
            const out = await inAppRequest(() => sendIdeas(p as any, starter.slot, { servings: starter.servings, mood: "anything",
              avoid: [String(starter.options[0].title)], complete: { id: starter.id, first: starter.options[0] } }));
            newIds = out.newIds;
            if (!out.result) { await undo(); return json({ error: "Pronto couldn't find two more right now. Try again in a moment." }, 503); }
            // One message for this meal in the chat, not two.
            await quiet(pid, before);
          } catch (e) { await undo(); throw e; }
        } else if (ask?.nudge === true) {
          // Opened from a notification that named their foods (Martin, 26 Dec): dishes with those,
          // once per notification. Already used or replaced by other dishes: those are shown.
          const nudge = await pendingNudge(pid, tz);
          if (nudge) {
            const [{ n }] = await sql`select count(*)::int as n from events where participant_id = ${pid} and event = 'app_dishes_asked' and at > now() - interval '1 day'`;
            if (n >= 10) return json({ error: "That's a lot of ideas for one day. Try again tomorrow." }, 429);
            const [mine] = await sql`update events set props = props || '{"opened": true}'::jsonb where id = ${nudge.id} and not props ? 'opened' returning id`;
            if (mine) {
              const undo = () => sql`update events set props = props - 'opened' where id = ${nudge.id}`;
              await logEvent(pid, "app_dishes_asked", { when: nudge.slot === "lunch" ? "lunch_today" : "tonight", mood: "any", nudge: true });
              try {
                const out = await inAppRequest(() => sendIdeas(p as any, nudge.slot, { mood: "anything", foods: nudge.foods.map((f) => f.id) }));
                newIds = out.newIds;
                if (!out.result) { await undo(); return json({ error: "Pronto's ideas didn't come through this time. It's not your food: please try again." }, 503); }
              } catch (e) { await undo(); throw e; }
            }
          }
        } else if (ask?.food !== undefined && ask?.food !== null) {
          // "Cook with this" on a food in the Kitchen (Martin, 28 Dec): dishes with it, on the ideas
          // screen instead of in the chat. Same allergy and diet filter as every idea.
          const id = String(ask.food);
          if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return json({ error: "food not found" }, 400);
          const [it] = await sql`select id, name, raw_text, storage from items where id = ${id} and participant_id = ${pid} and status <> 'gone'`;
          if (!it) return json({ error: "That food isn't in your kitchen any more." }, 404);
          const word = shortName(it.name).toLowerCase();
          if (isBlocked(`${it.name} ; ${it.raw_text ?? ""}`, await blocklist(pid))) return json({ error: `You leave out ${word}, so Pronto doesn't cook with it.` }, 422);
          const [{ n }] = await sql`select count(*)::int as n from events where participant_id = ${pid} and event = 'app_dishes_asked' and at > now() - interval '1 day'`;
          if (n >= 10) return json({ error: "That's a lot of ideas for one day. Try again tomorrow." }, 429);
          const when = ["lunch_today", "tonight", "lunch", "tomorrow"].includes(String(ask.when)) ? String(ask.when) : "tonight";
          await logEvent(pid, "app_dishes_asked", { when, mood: "any", food: true });
          const out = await inAppRequest(() => sendIdeas(p as any, when === "lunch" || when === "lunch_today" ? "lunch" : "dinner", {
            // Frozen food is only used when someone asks for it by name, and is then told to defrost first.
            ...(it.storage === "freezer" ? { request: `What can I cook with the ${word}?` } : { mood: "anything" as const, foods: [id] }),
            ...(when === "lunch" || when === "tomorrow" ? { tomorrow: true } : {}),
          }));
          newIds = out.newIds;
          if (!out.result) return json({ error: `Pronto couldn't find a dish with the ${word} right now. Try again in a moment.` }, 503);
          const [made] = await sql`select options from suggestions where id = ${await latestSuggestionToday(pid, tz)}`;
          if (!((made?.options ?? []) as any[]).some((o) => (o.item_ids ?? []).includes(id))) foodTip = `The ${word} didn't fit these, so here is what else you can cook.`;
          else if (it.storage === "freezer") foodTip = `The ${word} ${/s$/.test(word) ? "are" : "is"} in your freezer. Not defrosted yet? Put the sealed bag in cold water for about 30 minutes, then cook straight away.`;
        } else if (ask && ask.complete !== true) {
          const [{ n }] = await sql`select count(*)::int as n from events where participant_id = ${pid} and event = 'app_dishes_asked' and at > now() - interval '1 day'`;
          // Cost limit (Martin, 21 Dec): 10 requests a day, new rounds included.
          if (n >= 10) return json({ error: "That's a lot of ideas for one day. Try again tomorrow." }, 429);
          // lunch_today (Martin, 25 Nov): lunch today; lunch = lunch tomorrow; tomorrow = dinner tomorrow.
          const when = ["lunch_today", "tonight", "lunch", "tomorrow"].includes(String(ask.when)) ? String(ask.when) : "tonight";
          // "3 new ideas" and "Tweak" on the ideas screen (Martin, 21 Dec): more = a new round
          // for the same meal, never the ideas on screen again; chips come from a fixed list.
          const more = ask.more === true;
          const chips = (Array.isArray(ask.chips) ? ask.chips : []).map(String).filter((c) => c in TWEAKS).slice(0, 5);
          const ownWords = String(ask.text ?? "").replace(/\s+/g, " ").trim().slice(0, 600);
          // Words in the Tweak box count without a chip too: "no nuts, my guest is allergic" was dropped (27 Dec).
          // Tweak buttons with no words of their own, one or several, are found in code (Martin, 1 Jan): dishes that are all
          // of them, then the closest ready ones; the AI is the backup. Typed words are followed to the letter.
          const pressed = chips.length && !ownWords ? chips : [];
          const lean = ([["lighter", "light"], ["filling", "filling"], ["warm", "warm"]] as const).filter(([c]) => pressed.includes(c)).map(([, l]) => l);
          const mood = pressed.includes("quicker") ? "quick" : pressed.length === 1 && lean[0] === "light" ? "light" : chips.length || (more && ownWords) ? "custom" : ["any", "quick", "light", "custom"].includes(String(ask.mood)) ? String(ask.mood) : "any";
          const typed = mood === "custom" ? [...chips.map((c) => TWEAKS[c]), ownWords].filter(Boolean).join(" ").slice(0, 800) : "";
          const request = mood === "quick" ? [`Something quick, ready in about ${quickMinutes(p?.weekday_cook_minutes ?? 30)} minutes.`, ...pressed.filter((c) => c !== "quicker").map((c) => TWEAKS[c])].join(" ")
            : mood === "light" ? "Something light and fresh."
            : typed ? `What I want: ${typed}` : undefined;
          // Warning signs get the doctor message, never dishes (feeling.ts).
          if (typed && needsCare(typed)) return json({ error: T.healthConcern }, 422);
          // Cost watch: which round this is today and how it was asked. Chips are fixed
          // words; typed text is never logged, only whether there was any.
          const [{ r }] = more ? await sql`select count(*)::int as r from events where participant_id = ${pid} and event = 'app_dishes_asked'
            and props->>'more' = 'true' and props->>'when' = ${when} and at > now() - interval '12 hours'` : [{ r: -1 }];
          // At most 3 new rounds for one meal (Martin, 21 Dec).
          if (r >= 3) return json({ error: "That's 3 new rounds for this meal. Pick one of these, or ask for another meal on Home." }, 429);
          // Something to leave out was named for these ideas, and the words are gone (the app was closed):
          // new ideas without it could hold just that food. Nothing typed is stored, so ask again (27 Dec).
          const before = more ? await latestSuggestionToday(pid, tz) : null;
          if (before && !mustStay(ownWords)) {
            const [b] = await sql`select limited from suggestions where id = ${before}`;
            if (b?.limited) return json({ error: "Earlier you named a food to leave out. Tap Tweak and type it again, so it stays out of the new ideas." }, 409);
          }
          await logEvent(pid, "app_dishes_asked", { when, mood, ...(more ? { more: true, round: r + 1, chips: chips.join(","), typed: !!ownWords } : {}) });
          const onScreen = more ? await sql`select options from suggestions where id = ${await latestSuggestionToday(pid, tz)}`.catch(() => []) : [];
          const avoid = ((onScreen[0]?.options ?? []) as any[]).map((o) => String(o.title ?? "")).filter(Boolean);
          if (typed && ownWords && !more) await ownFoodsNow(pid, ownWords);
          let stopped = "";
          const out = await inAppRequest(() => sendIdeas(p as any, when === "lunch" || when === "lunch_today" ? "lunch" : "dinner", {
            ...(request ? { request } : {}),
            // Quick is relative to their usual time (Martin, 2 Dec): scoring.ts quickMinutes.
            ...(mood === "quick" || chips.includes("quicker") ? { minutes: quickMinutes(p?.weekday_cook_minutes ?? 30) } : typed && minutesAsked(typed) ? { minutes: minutesAsked(typed) } : {}),
            ...(lean.length ? { lean } : {}), ...(pressed.includes("different") ? { surprise: true } : chips.includes("different") ? { unlike: true } : {}),
            mood: mood === "any" ? "anything" : mood as "quick" | "light" | "custom",
            // Not enough dishes that fast: said above them, with the real times.
            said: (line) => { quickNote = line; },
            // No dishes but one line: the doctor message, or "which food should stay out?".
            stop: (line) => { stopped = line; },
            ...(avoid.length ? { avoid } : {}),
            // "We're 4 tonight" in their own words (Martin, 26 Dec): for these dishes only.
            ...(typed && servingsAsked(ownWords, p?.default_servings ?? 1) ? { servings: servingsAsked(ownWords, p?.default_servings ?? 1) } : {}),
            ...(when === "lunch" || when === "tomorrow" ? { tomorrow: true } : {}),
            // "I have eggs, rice and spinach" typed on Home with an empty kitchen: they fill it, as in the chat.
            ...(typed && ownWords ? fromTyped(p as any, Number(p?.telegram_chat_id), ownWords, when === "lunch" || when === "lunch_today" ? "lunch" : "dinner",
              when === "lunch" || when === "tomorrow" ? { tomorrow: true } : {}) : {}),
          }));
          if (stopped) return json({ error: stopped }, 422);
          newIds = out.newIds;
          if (mustStay(ownWords)) await sql`update suggestions set limited = true where id = ${await latestSuggestionToday(pid, tz)}`;
        }
        const sid = await latestSuggestionToday(pid, tz);
        // Waiting to be opened from its notification: the ideas screen says which foods it is about.
        const waiting = ask ? null : (await pendingNudge(pid, tz).catch(() => null))?.foods.map((f) => f.name) ?? null;
        // "Expiry date or purchase date?" still open: asked above the dishes too, with the chat's own buttons.
        const dateAsks = await openDateAsks(pid);
        const askMsgs = dateAsks.length ? await feed(pid, (await sql`select id from app_messages where participant_id = ${pid} order by id desc limit 40`).map((r) => Number(r.id))) : [];
        const date_asks = dateAsks.map((a) => ({ id: a.id, name: a.name, date: longDate(a.iso), msg: askMsgs.filter((m) => m.buttons.flat().some((b) => b.data === `dq:${a.id}:e`)).map((m) => m.id).pop() ?? null })).filter((a) => a.msg !== null);
        if (!sid) return json({ dishes: null, date_asks, nudge: waiting, feed: newIds.length ? await feed(pid, newIds) : [] });
        const [s] = await sql`select id, slot, servings, options, tapped_option, outcome, sent_at, limited from suggestions where id = ${sid}`;
        const opts = (s.options ?? []) as any[];
        const ids = [...new Set(opts.flatMap((o) => o.item_ids ?? []))];
        const rows = ids.length ? await sql`select id, name, icon, food_group, is_staple,
            (est_use_by - (now() at time zone ${tz})::date)::int as days from items where id = any(${ids}::uuid[])` : [];
        const names = new Map<string, { name: string; icon: string | null; group: string }>(
          rows.map((r: any) => [r.id, { name: shortName(r.name), icon: r.icon ?? null, group: r.food_group }]),
        );
        // A real photo per idea where a cookbook dish matches (dish-photo.ts); the
        // food names are used here only and not kept.
        const full = new Map(rows.map((r: any) => [r.id, String(r.name)]));
        // Never a photo of a dish with a food they avoid.
        const avoided = await blocklist(pid);
        const noPhoto = await avoidedDishes(avoided);
        // An idea they can't have now is not shown; the others keep their numbers.
        const hidden = (await avoidedNow(pid, opts, avoided)).map((h, i) => h || !!opts[i].out);
        const pictured = opts.map((o) => toPicture(o, full));
        const gallery = await photoBook();
        const mayShow = gallery.filter((r) => !noPhoto.has(r.id)), avoids = (f: string) => isBlocked(f, avoided);
        const photos = dishPhotos(pictured, mayShow, avoids), itself = dishPhotos(pictured, mayShow, avoids, true);
        // No photo that fits: noted without the dish's name or whose it was, so one gets made (photo-gaps.ts).
        await recordGaps(sql, gapsOf(pictured.filter((_, i) => !hidden[i]), photos.filter((_, i) => !hidden[i]), gallery)).catch((e) => logError("photo gaps", e));
        // Each idea's job on the screen (dish-roles.ts): use it up, fastest, something new.
        const cooked = new Set((await sql`select lower(dish_name) as d from meal_log where participant_id = ${pid} and dish_name is not null`
          .catch(() => [] as any[])).map((r: any) => String(r.d)));
        const byId = new Map(rows.map((r: any) => [r.id, r]));
        const { roles, order } = dishRoles(opts.map((o, i) => ({
          minutes: Number(o.minutes) || 0, pictured: !!itself[i], longer: !!o.longer, lean: o.lean, surprise: !!o.surprise,
          cookedBefore: cooked.has(String(o.title ?? "").toLowerCase()),
          foods: (o.item_ids ?? []).map((id: string) => byId.get(id)).filter((r: any) => r && !r.is_staple)
            .map((r: any) => ({ name: shortName(r.name).toLowerCase(), days: r.days ?? null })),
        })));
        // The messages carrying this suggestion's buttons, so the app can tap them.
        const recent = await sql`select id from app_messages where participant_id = ${pid} order by id desc limit 40`;
        const msgs = await feed(pid, recent.map((r) => Number(r.id)));
        const withData = (d: string) => msgs.filter((m) => m.buttons.flat().some((b) => b.data === d)).map((m) => m.id).pop() ?? null;
        return json({
          feed: newIds.length ? await feed(pid, newIds) : [],
          // Shown once above the dishes, never stored (feeling.ts).
          nudge: waiting, date_asks,
          tip: quickNote === T.gentleLead ? quickNote : foodTip ? foodTip : quickNote ? quickNote : ask && smallKitchen(p) ? T.smallKitchen : null,
          dishes: {
            // Only the notification's dish so far: the ideas screen asks for two more when it opens.
            starter: opts.length === 1 && opts[0].starter === true && !s.tapped_option,
            id: s.id, slot: s.slot, servings: s.servings, outcome: s.outcome, limited: !!s.limited, chosen: s.tapped_option,
            ideas_msg: withData(`s:${s.id}:1`), recipe_msg: withData(`k:${s.id}:cooked`), order: order.filter((i) => !hidden[i]).map((i) => i + 1),
            options: opts.map((o, i) => ({
              n: i + 1, title: o.title, emoji: o.emoji, minutes: o.minutes, note: (o.ask && o.hedge ? String(o.note ?? "").replace(o.hedge, "").trim() : o.note) ?? o.reason ?? "", ask: s.tapped_option ? null : o.ask ?? null, english: o.english ?? null, cuisine: o.cuisine === "everyday" ? null : o.cuisine ?? null, photo: photos[i], why: o.why ?? null, role: roles[i].role, role_food: roles[i].food ?? null, role_days: roles[i].days ?? null,
              uses: (o.item_ids ?? []).map((id: string) => names.get(id)).filter(Boolean),
              to_buy: o.to_buy ?? [], recipe: o.recipe ?? null, use_today: !!o.use_today,
            })).filter((o) => !hidden[o.n - 1]),
          },
        });
      }

      // The use-up plan for My fridge (plan-core.ts): the next home meals by
      // day with their main food, and what to freeze. Same plan as tonight's ideas.
      case "plan": {
        const [p] = await sql`select id, time_zone, default_servings, meal_slots, status from participants where id = ${pid}`;
        if (p?.status !== "approved") return json({ plan: null });
        const plan = await planFor(p as any);
        const tz = p.time_zone ?? "Europe/Rome";
        const wd = (n: number, style: "long" | "short") => new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: style }).format(new Date(Date.now() + n * 86400000));
        // "Tomorrow (Thu)": the panel couldn't tell which day "Friday" was from "Tomorrow".
        const label = (n: number) => n === 0 ? "Tonight" : n === 1 ? `Tomorrow (${wd(1, "short")})` : wd(n, "long");
        const food = (i: { id: string; name: string }) => ({ id: i.id, name: shortName(i.name) });
        // Tonight follows today's real ideas (Martin, 22 Nov): when Pronto has
        // suggested dishes today, tonight's row lists only the planned foods
        // those dishes use (plus any other food they use that goes off within
        // 2 days), and names the chosen dish, so the plan never promises a
        // food the ideas don't cook.
        const sid = await latestSuggestionToday(pid, tz);
        let tonight: { dish: string | null; foods: { id: string; name: string }[] } | null = null;
        if (sid) {
          const [sg] = await sql`select options, tapped_option, slot from suggestions where id = ${sid}`;
          const every = ((sg?.options ?? []) as any[]), hidden = await avoidedNow(pid, every);
          const opts = every.filter((_, i) => !hidden[i]);
          const pick = sg?.tapped_option ? every[sg.tapped_option - 1] : null;
          const used = new Set<string>((pick ? [pick] : opts).flatMap((o) => o.item_ids ?? []));
          const day0 = plan.meals.find((m) => m.day === 0);
          const planned = [...(day0?.main ?? []), ...(day0?.sides ?? []), ...plan.tonight, ...plan.tonightSides].filter((i) => used.has(i.id));
          const extra = used.size ? await sql`
            select id, name from items where id = any(${[...used]}::uuid[]) and participant_id = ${pid} and status <> 'gone'
              and est_use_by is not null and est_use_by <= (now() at time zone ${tz})::date + 2` : [];
          const seen = new Set<string>();
          const foods = ([...planned, ...extra] as { id: string; name: string }[]).filter((i) => !seen.has(i.id) && seen.add(i.id)).map(food);
          if (foods.length || pick) tonight = { dish: pick?.title ?? null, foods };
        }
        const days = plan.meals.slice(0, 5).map((m) => ({ day: m.day, label: label(m.day), main: m.main.map(food), sides: m.sides.map(food) }));
        if (tonight) {
          const row = { day: 0, label: "Tonight", main: tonight.foods, sides: [] as { id: string; name: string }[], dish: tonight.dish };
          const i = days.findIndex((d) => d.day === 0);
          if (i >= 0) days[i] = row; else days.unshift(row);
          // A food now cooked tonight isn't planned again later in the week.
          const ids = new Set(tonight.foods.map((f) => f.id));
          for (const d of days) if (d.day > 0) { d.main = d.main.filter((f) => !ids.has(f.id)); d.sides = d.sides.filter((f) => !ids.has(f.id)); }
        }
        return json({ plan: {
          days: days.filter((d) => d.day === 0 || d.main.length || d.sides.length),
          freeze: plan.freeze.map(food),
          later: plan.freezeLater.map(food),
          at_risk: plan.atRisk.map(food),
        } });
      }

      // The Fridge card (resilience plan): a quick check of the foods Pronto
      // is unsure of, or "Mark old fresh food as gone", both answered in chat.
      case "check": {
        const { newIds } = await inAppRequest(async () => {
          const q = await quickCheck(pid);
          return sendMessage(chat, q.text, q.keyboard.length ? q.keyboard : undefined);
        });
        return reply(newIds);
      }
      case "swipe": {
        // The quick swipe in Fridge: one food still here or gone. Straight to
        // the list, no chat message (docs/plans/idea-misses-plan.md, Part D).
        const id = String(body.id ?? "");
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return json({ error: "food not found" }, 400);
        const [it] = await sql`
          select i.status, i.est_left, i.confidence::float as confidence, i.checked_at, i.used_at, p.status as person
          from items i join participants p on p.id = i.participant_id
          where i.id = ${id} and i.participant_id = ${pid}`;
        if (!it || it.person !== "approved") return json({ error: "food not found" }, 404);
        if (it.status !== "gone") {
          const before = await chanceOf(pid, id);
          // Kept so the answer can be taken back (‹ in the quick check, Martin 15 Dec).
          const prev = { status: it.status, est_left: it.est_left, confidence: it.confidence, checked_at: it.checked_at, used_at: it.used_at };
          const where = body.where === "wait" ? "wait" : "swipe";
          if (body.have === true) {
            await confirmHave(pid, id);
            const [tz] = await sql`select time_zone from participants where id = ${pid}`;
            await keepLowRisk(id, tz?.time_zone ?? "Europe/Rome");
          } else await confirmGone(pid, id);
          await logEvent(pid, "check_answer", { answer: body.have === true ? "have" : "gone", where, id, prev, ...before } as any /* prev: the food's earlier state, no text */);
        }
        return json({ status: "approved", items: await kitchen(pid), week: await week(pid).catch(() => null) });
      }
      case "swipe_undo": {
        // Take back the last quick-check answer about one food (within an hour):
        // the food goes back exactly as it was, and the answer no longer counts.
        const id = String(body.id ?? "");
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return json({ error: "food not found" }, 400);
        const [ev] = await sql`
          select id, props from events where participant_id = ${pid} and event = 'check_answer'
            and props->>'id' = ${id} and at > now() - interval '1 hour'
          order by at desc limit 1`;
        if (ev?.props?.prev) {
          const p = ev.props.prev;
          await sql`update items set status = ${p.status}, est_left = ${p.est_left ?? null}, confidence = ${p.confidence ?? null},
              checked_at = ${p.checked_at ?? null}, used_at = ${p.used_at ?? null}
            where id = ${id} and participant_id = ${pid}`;
          await sql`delete from events where id = ${ev.id}`;
        }
        return json({ status: "approved", items: await kitchen(pid), week: await week(pid).catch(() => null) });
      }

      case "recent_gone": {
        // "Recently gone" at the bottom of Kitchen (Martin, 15 Dec): foods that
        // left the kitchen in the last 24 hours, newest first, to bring back a slip.
        const rows = await sql`
          select i.id, i.name, i.food_group, i.icon, coalesce(i.used_at, i.checked_at) as gone_at
          from items i where i.participant_id = ${pid} and i.status = 'gone'
            and coalesce(i.used_at, i.checked_at) > now() - interval '24 hours'
          order by coalesce(i.used_at, i.checked_at) desc limit 60`;
        return json({ gone: rows.map((r) => ({ id: r.id, name: r.name, group: r.food_group, icon: r.icon, gone_at: new Date(r.gone_at).toISOString() })) });
      }

      case "bring_back": {
        // Bring a food back from "Recently gone": back on the list as it was (opened or not).
        const id = String(body.id ?? "");
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return json({ error: "food not found" }, 400);
        const [it] = await sql`select opened_at from items where id = ${id} and participant_id = ${pid} and status = 'gone'
          and coalesce(used_at, checked_at) > now() - interval '24 hours'`;
        if (it) await revive(pid, id, it.opened_at ? "partly" : "full", "recently_gone");
        return json({ status: "approved", items: await kitchen(pid), week: await week(pid).catch(() => null) });
      }

      case "date_asks": {
        // While the dish ideas load (Martin, 15 Dec; three at most since 26 Dec): foods whose date
        // is still Pronto's estimate, to ask for the pack date. It never waits
        // for the answers: dishes come anyway, answers improve later meals and
        // measure how accurate each estimate is (Martin, 21 Dec). Order: how
        // unsure the estimate is (shelf-match.ts uncertainty): prepacked raw
        // meat and fish first, then risky foods with weak evidence and a wide range.
        // Never one dated from the pack or asked in the last day. A "no date on it"
        // keeps a food out for a month, raw meat and fish for a day only (Martin:
        // people buy at most a few, so checking them again is little work).
        // One per request since 31 Dec (Martin: three is too much), the riskiest first. An app from before still gets three.
        const ranked = (await dateCandidates(pid)).slice(0, body.one === true ? 1 : 3);
        for (const x of ranked) await logEvent(pid, "date_asked", { id: x.r.id, look: x.look });
        return json({ foods: ranked.map(dateAsk) });
      }

      case "receipt_asks": {
        // While a receipt is read (Martin, 24 Dec): about the foods already in the kitchen,
        // never the new ones. Two at most (receipt-asks.ts).
        const [me] = await sql`select status from participants where id = ${pid}`;
        if (me?.status !== "approved") return json({ foods: [] });
        // Mealtimes, once, in place of the other questions (Martin, 1 Jan 2027).
        if (body.wait !== "dishes" && body.times === true && await mealtimesDue(pid)) return json({ foods: [], times: true });
        const [dates, items, asked] = await Promise.all([dateCandidates(pid), kitchen(pid),
          sql`select distinct e.props->>'id' as id from events e left join items i on i.id::text = e.props->>'id' where e.participant_id = ${pid} and e.event in ('have_asked', 'date_asked')
            and e.at > now() - make_interval(days => case when i.food_group in ('raw_meat', 'chilled_ready') then 1 else ${LEAVE_ALONE_DAYS} end)`]);
        const today = new Set(asked.map((r) => String(r.id)));
        // While dishes load from a notification (Martin, 26 Dec): 3 at most, as on Home, and never
        // about the foods it named, which Pronto is cooking with right now.
        const forDishes = body.wait === "dishes";
        if (forDishes) {
          const [e] = await sql`select props->>'items' as items from events where participant_id = ${pid} and event = 'ideas_nudge' order by at desc limit 1`;
          for (const id of String(e?.items ?? "").split(",")) if (id) today.add(id);
        }
        const listed = items.filter((i) => !i.faded) as any[];
        // Once a week one of them is a food picked by chance (receipt-asks.ts). Logged with the
        // chance Pronto gave it, so its answers show how right the list is. No food names.
        const [lately] = await sql`select 1 from events where participant_id = ${pid} and event = 'have_asked' and (props->>'random')::boolean and at > now() - make_interval(days => ${RANDOM_EVERY_DAYS}) limit 1`;
        const random = lately ? null : randomFood(listed, today);
        // Three at most in all, also here.
        let { have, date } = receiptAsks(listed, dates.map((x) => ({ id: String(x.r.id), x })).filter((x) => !today.has(x.id)), today, random);
        // One question per dish request (Martin, 31 Dec). The week's food picked by chance keeps its turn.
        if (forDishes && body.one === true) {
          have = have.filter((i) => i.id === random?.id).concat(have.filter((i) => i.id !== random?.id)).slice(0, 1);
          date = have.length ? [] : date.slice(0, 1);
        }
        // Nothing left to ask about the kitchen: which of two meals they'd rather eat (Martin, 28 Dec).
        // Only the app that can show it asks for it. Every meal shown counts as asked, answered or not.
        // Also while a receipt is read, two at most (Martin, 1 Jan 2027: his first receipt brought no
        // question at all). On a first receipt the kitchen questions come instead.
        if (body.pairs === true && !have.length && !date.length) {
          const past = await sql`select props->>'a' as a, props->>'b' as b from events where participant_id = ${pid} and event = 'pair_asked'`;
          const no = await avoidedDishes(await blocklist(pid));
          const [who] = await sql`select assessment, assessed_at, default_servings from participants where id = ${pid}`;
          const saved = asksOf(who?.assessment, !!who?.assessed_at);
          if (!forDishes && saved?.left.length && !saved.later) return json({ foods: [] });
          const tools = toolsOf(stored(who?.assessment)), people = who?.default_servings ?? 1;
          const photo = new Map((await photoBook()).map((r) => [r.id, r.photo_key]));
          const pairs = mealPairs(await loadCookbook(), new Set(past.flatMap((r) => [String(r.a), String(r.b)])), (r) => !no.has(r.id) && !!photo.get(r.id) && canCook(r.needs, tools, people)).slice(0, body.one === true ? 1 : forDishes ? undefined : 2);
          for (const [a, b] of pairs) await logEvent(pid, "pair_asked", { a: a.id, b: b.id });
          return json({ foods: pairs.map((two) => ({ id: two.map((r) => r.id).join("~"), name: "", group: "", icon: null, use_by: null, kind: "pair",
            meals: two.map((r) => ({ id: r.id, title: r.title, photo: photo.get(r.id) })) })) });
        }
        for (const i of have) await logEvent(pid, "have_asked", { id: i.id, ...(i.id === random?.id ? { random: true, of: listed.length, ...await chanceOf(pid, i.id).catch(() => ({})) } : {}) });
        for (const d of date) await logEvent(pid, "date_asked", { id: d.x.r.id, look: d.x.look });
        const foods: Record<string, unknown>[] = [
          ...have.map((i) => ({ id: i.id, name: i.name, group: i.group, icon: i.icon, use_by: i.use_by, kind: "have" })), ...date.map((d) => dateAsk(d.x))];
        return json({ foods });
      }

      case "taste_ask": {
        // One taste question when the app opens and there is no meal to ask about (Martin, 1 Jan: one
        // question each time it opens). Each at most once in 30 days. Phones with the older app ask
        // right after the stars, without "open": nothing for them. Only for people already asked
        // about a meal once, as before, and never within half an hour of another question.
        if (body.open !== true) return json({ question: null });
        const [me] = await sql`select status, assessment, assessed_at from participants where id = ${pid}`;
        if (me?.status !== "approved") return json({ question: null });
        // Kitchen questions they skipped come first: the app shows those instead.
        const open = asksOf(me.assessment, !!me.assessed_at);
        if (open?.left.length && open.later) return json({ question: null });
        const [seen] = await sql`select count(*) filter (where event = 'meal_rating_asked')::int as meals, coalesce(max(at) > now() - interval '30 minutes', false) as just
          from events where participant_id = ${pid} and event in ('meal_rating_asked', 'cook_asked', 'taste_asked')`;
        if (!seen?.meals || seen.just) return json({ question: null });
        const t = await tastesOf(pid);
        const lately = new Set((await sql`select props->>'key' as key from events where participant_id = ${pid} and event = 'taste_asked' and at > now() - interval '30 days'`).map((r) => String(r.key)));
        // Someone who doesn't eat meat isn't asked how often they do.
        const [d] = await sql`select diet_pattern from signups where participant_id = ${pid}`;
        const plant = /vegetarian|vegan|pescatarian/i.test((await decrypt(d?.diet_pattern).catch(() => null)) ?? "");
        const q = QUESTIONS.find((q) => !t[q.key] && !lately.has(q.key) && !(q.key === "meat" && plant));
        if (q) await logEvent(pid, "taste_asked", { key: q.key });
        return json({ question: q ? { key: q.key, question: q.question, options: q.options } : null });
      }

      case "dish_have": {
        // "Still have the bulgur?" on an idea (Martin, 26 Dec). Yes: Pronto stops asking.
        // No: it leaves the list, and every dish that needs it is replaced (meals.ts stillHave).
        const sid = String(body.id ?? ""), n = Number(body.n);
        if (!/^[0-9a-f-]{36}$/i.test(sid) || !Number.isInteger(n) || n < 1 || n > 3) return json({ error: "dish not found" }, 400);
        const [p] = await sql`select * from participants where id = ${pid}`;
        if (p?.status !== "approved") return json({ error: "not available" }, 403);
        const before = await chanceOf(pid, String(body.item ?? "")).catch(() => ({})); // how sure Pronto was: tells us how right the list is
        const { result: how, newIds } = await inAppRequest(() => stillHave(p as any, sid, n, body.have === true, String(body.item ?? "")));
        if (!how) return json({ error: "That dish has changed. Go back and look again." }, 404);
        await logEvent(pid, "dish_food_answer", { have: body.have === true, how, ...before });
        return json({ how, feed: await feed(pid, newIds) });
      }

      case "dish_open": {
        // The dish page (Martin, 28 Dec): the recipe is written when a dish is opened, so its amounts
        // and "How it goes" show before "Cook this". Nothing is chosen or kept back for it, and no
        // chat message goes out. Written once per dish; the next time it is only read.
        const sid = String(body.id ?? ""), n = Number(body.n);
        if (!/^[0-9a-f-]{36}$/i.test(sid) || !Number.isInteger(n) || n < 1 || n > 3) return json({ error: "dish not found" }, 400);
        const [p] = await sql`select id, status from participants where id = ${pid}`;
        if (p?.status !== "approved") return json({ error: "not available" }, 403);
        const [s] = await sql`select options, servings from suggestions where id = ${sid} and participant_id = ${pid}`;
        const o = s?.options?.[n - 1];
        if (!o || o.out) return json({ error: "That dish has changed. Go back and look again." }, 404);
        if (!o.recipe) {
          const [{ c }] = await sql`select count(*)::int as c from events where participant_id = ${pid} and event = 'recipe_opened' and at > now() - interval '1 day'`;
          if (c >= RECIPES_PER_DAY) return json({ error: "That's the most new recipes for today. The ones you've opened are still here." }, 429);
          await logEvent(pid, "recipe_opened", { n });
        }
        const recipe = await writeRecipe(p as any, o, s.servings ?? 1, sid);
        if (recipe === "blocked") return json({ error: "Pronto couldn't write a safe recipe for this one. Try another dish." }, 409);
        if (recipe === "unavailable") return json({ error: "Pronto couldn't write the steps just now." }, 503);
        return json({ recipe });
      }

      case "dish_cook": {
        // "Cook this": plans the dish and puts its recipe in the chat, as a tap under the ideas does,
        // but it never needs that chat button: choosing one dish took the button away, so no other
        // dish could be picked until "Not today" (Martin, 28 Dec). Picking another one switches to it.
        const sid = String(body.id ?? ""), n = Number(body.n);
        if (!/^[0-9a-f-]{36}$/i.test(sid) || !Number.isInteger(n) || n < 1 || n > 3) return json({ error: "dish not found" }, 400);
        const [p] = await sql`select id, status, telegram_chat_id from participants where id = ${pid}`;
        if (p?.status !== "approved") return json({ error: "not available" }, 403);
        const [s] = await sql`select tapped_option, outcome from suggestions where id = ${sid} and participant_id = ${pid}`;
        if (!s) return json({ error: "That dish has changed. Go back and look again." }, 404);
        if (s.outcome === "planned" && s.tapped_option === n) return json({ ok: true });
        const { result, newIds } = await inAppRequest(async () => {
          const r = await ideasTap(pid, sid, String(n));
          if (!r.ok || !r.option) return r;
          // The buttons of the ideas and of a recipe picked before: they would speak for the wrong dish now.
          const recent = await sql`select id from app_messages where participant_id = ${pid} order by id desc limit 40`;
          for (const m of await feed(pid, recent.map((x) => Number(x.id)))) {
            if (m.buttons.flat().some((b) => b.data?.startsWith(`s:${sid}:`) || b.data?.startsWith(`k:${sid}:`))) await editKeyboard(chat, m.id, []);
          }
          await sendMessage(chat, `✓ ${r.title}\n${T.mealNoted}`);
          const sent = await sendRecipe(p as any, r.option, r.servings ?? 1, sid);
          if (sent !== "sent") await recipeNotSent(pid, chat, sid, sent);
          return r;
        });
        if (result.avoided) return json({ error: T.ideaAvoided }, 409);
        if (!result.ok) return json({ error: "You've already had this meal. Ask for new ideas on Home." }, 409);
        return json({ ok: true, feed: await feed(pid, newIds) });
      }

      case "taste_answer": {
        // One quick taste question. Kept encrypted; which question is logged, never the answer.
        const key = String(body.key ?? ""), v = String(body.v ?? "");
        if (!validTaste(key, v)) return json({ error: "bad choice" }, 400);
        const [me] = await sql`select status from participants where id = ${pid}`;
        if (me?.status !== "approved") return json({ error: "not available" }, 403);
        await sql`update participants set tastes = ${await encrypt(JSON.stringify({ ...(await tastesOf(pid)), [key]: v }))} where id = ${pid}`;
        await logEvent(pid, "taste_answer", { key });
        return json({ ok: true });
      }

      case "pair_answer": {
        // The meal they'd rather eat, of two Pronto really showed them. Kept encrypted; the log
        // says only that they answered.
        const win = String(body.win ?? ""), lose = String(body.lose ?? "");
        const [me] = await sql`select status from participants where id = ${pid}`;
        if (me?.status !== "approved") return json({ error: "not available" }, 403);
        const [asked] = await sql`select 1 from events where participant_id = ${pid} and event = 'pair_asked'
          and ((props->>'a' = ${win} and props->>'b' = ${lose}) or (props->>'a' = ${lose} and props->>'b' = ${win})) limit 1`;
        if (!asked) return json({ error: "bad choice" }, 400);
        const t = await tastesOf(pid);
        await sql`update participants set tastes = ${await encrypt(JSON.stringify({ ...t, picks: withPick(t.picks, { win, lose, at: new Date().toISOString().slice(0, 10) }) }))} where id = ${pid}`;
        await logEvent(pid, "pair_answer");
        return json({ ok: true });
      }

      case "look_answer": {
        // Answer to a how-it-looks question (loose fruit and veg). ok: Pronto's
        // estimate stays; soon: due tomorrow at the latest (Use soon). "Thrown
        // away" goes through the item action (binned). Logged with the food's
        // shelf row and days since purchase, to measure the row later.
        const id = String(body.id ?? ""), v = String(body.v ?? "");
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) || !["ok", "soon"].includes(v)) return json({ error: "food not found" }, 400);
        const [it] = await sql`
          update items i set
            est_use_by = case when ${v} = 'soon' then least(coalesce(i.est_use_by, current_date + 1), current_date + 1) else i.est_use_by end,
            checked_at = now()
          from participants p
          where i.id = ${id} and i.participant_id = ${pid} and p.id = i.participant_id and p.status = 'approved' and i.status <> 'gone'
          returning i.shelf_row, (current_date - i.created_at::date) as age`;
        if (!it) return json({ error: "food not found" }, 404);
        await logEvent(pid, "look_answer", { id, v, row: it.shelf_row, age: it.age });
        return json({ status: "approved", items: await kitchen(pid), week: await week(pid).catch(() => null) });
      }

      case "date_skip": {
        // "No date on it": don't ask about this food again for a month.
        const id = String(body.id ?? "");
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return json({ error: "food not found" }, 400);
        const [own] = await sql`select 1 from items where id = ${id} and participant_id = ${pid}`;
        if (own) await logEvent(pid, "date_ask_skipped", { id });
        return json({ ok: true });
      }

      case "clear_faded": {
        // "All gone" under "Probably gone": what is folded there now. Each can come back for a day
        // ("Recently gone"). Not counted as thrown away: nobody said it was.
        // Only the foods they saw on the screen.
        const shown = new Set((Array.isArray(body.ids) ? body.ids : []).map(String));
        const ids = (await kitchen(pid)).filter((i) => i.faded && shown.has(i.id)).map((i) => i.id);
        if (ids.length) {
          await sql`update items set status = 'gone', est_left = 0, used_at = null, checked_at = now() where participant_id = ${pid} and id = any(${ids}::uuid[])`;
          await sql`insert into events (participant_id, event, props) values (${pid}, 'item_cleared', ${sql.json({ count: ids.length, ids, faded: true })})`;
        }
        return json({ status: "approved", items: await kitchen(pid), week: await week(pid).catch(() => null) });
      }

      case "clear_old": {
        const { newIds } = await inAppRequest(() => sendMessage(chat, T.clearOldAsk, clearAskKeyboard("old")));
        await quiet(pid, newIds);
        return reply(newIds);
      }

      case "item": {
        // A tap on a food in Kitchen. Checked here (their own item, a change
        // that makes sense for it), then done by Pronto's own code in the
        // person's turn, like any other tap. No AI call.
        const id = String(body.id ?? ""), change = String(body.change ?? "");
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return json({ error: "food not found" }, 400);
        const [it] = await sql`
          select i.status, i.storage, p.status as person from items i join participants p on p.id = i.participant_id
          where i.id = ${id} and i.participant_id = ${pid}`;
        if (!it || it.person !== "approved") return json({ error: "food not found" }, 404);
        if (!changeAllowed(change, it as any)) return json({ error: "That change doesn't fit this food any more. Pull down to refresh." }, 409);
        const { newIds } = await run({
          callback_query: { id: `app:${updateId()}`, from, data: `ka:${change}:${id}`, message: { message_id: -1, chat: chatRef, text: "" } },
        });
        await quiet(pid, newIds);
        return json({ status: "approved", feed: await feed(pid, newIds), items: await kitchen(pid), week: await week(pid).catch(() => null) });
      }

      case "set_date": {
        // The person's own use-by date for one food (from the pack, or what
        // they know). Their date replaces Pronto's estimate. No AI call.
        const id = String(body.id ?? ""), date = String(body.date ?? "");
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return json({ error: "food not found" }, 400);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(Date.parse(`${date}T12:00:00Z`))) return json({ error: "That date doesn't look right." }, 400);
        const days = (Date.parse(`${date}T12:00:00Z`) - Date.now()) / 86_400_000;
        if (days < -60 || days > 730) return json({ error: "That date doesn't look right." }, 400);
        const [it] = await sql`
          update items i set est_use_by = ${date}, shelf_life_source = 'pack_date'
          from participants p
          where i.id = ${id} and i.participant_id = ${pid} and p.id = i.participant_id
            and p.status = 'approved' and i.status <> 'gone' and i.storage <> 'freezer'
          returning i.id`;
        if (!it) return json({ error: "food not found" }, 404);
        await logEvent(pid, "date_set", { where: "app" });
        return json({ status: "approved", items: await kitchen(pid), week: await week(pid).catch(() => null) });
      }

      case "read_date": {
        // A photo of the pack's date (Martin, 1 Dec): read once by Claude and
        // not kept. The date comes back for the person to check and save.
        const id = String(body.id ?? ""), type = String(body.media_type ?? "");
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return json({ error: "food not found" }, 400);
        if (!/^image\/(jpeg|png|webp)$/.test(type)) return json({ error: "Please use a photo (JPEG or PNG)." }, 400);
        const data = String(body.base64 ?? "");
        if (!data || data.length > 7_000_000) return json({ error: "That photo is too big. Try a closer, smaller one." }, 400);
        const [it] = await sql`
          select i.name from items i join participants p on p.id = i.participant_id
          where i.id = ${id} and i.participant_id = ${pid} and p.status = 'approved' and i.status <> 'gone'`;
        if (!it) return json({ error: "food not found" }, 404);
        const [{ n }] = await sql`select count(*)::int as n from events where participant_id = ${pid} and event = 'date_photo' and at > now() - interval '1 day'`;
        if (n >= 20) return json({ error: "That's a lot of photos for one day. Type the date instead with Edit date." }, 429);
        const date = await readPackDate(pid, type, data, shortName(it.name));
        await logEvent(pid, "date_photo", { read: !!date });
        return json({ date });
      }

      case "report": {
        // The Report tab: sent to Martin and kept 30 days for the fix run
        // (the screenshot only goes to Martin). A screenshot is optional
        // (jpeg, png or webp, at most about 5 MB).
        const what = String(body.what ?? "").trim();
        if (what.length < 3) return json({ error: "Tell us briefly what went wrong." }, 400);
        let image: Uint8Array | undefined;
        const type = String(body.media_type ?? "");
        if (body.base64) {
          if (!/^image\/(jpeg|png|webp)$/.test(type)) return json({ error: "Screenshots can be a photo or PNG." }, 400);
          if (String(body.base64).length > 7_000_000) return json({ error: "That screenshot is too big." }, 400);
          image = Uint8Array.from(atob(String(body.base64)), (c) => c.charCodeAt(0));
        }
        const [me] = await sql`select id, code from participants where id = ${pid}`;
        const files = Math.max(0, Math.min(MAX_FILES, Number(body.files) || 0));
        const id = await appReport(me as { id: string; code: string }, { what, expected: String(body.expected ?? "").trim(), screen: String(body.screen ?? ""), image, type, files });
        return json({ ok: true, id });
      }

      case "idea": {
        // "Ideas to make Pronto better" (My profile): kept 30 days, sent to Martin.
        const idea = String(body.idea ?? "").trim();
        if (idea.length < 3) return json({ error: "Tell us your idea in a few words." }, 400);
        const [me] = await sql`select id, code from participants where id = ${pid}`;
        await appIdea(me as { id: string; code: string }, idea);
        return json({ ok: true });
      }

      case "meals": {
        // My profile: meals cooked (newest first, last 90 days) and favourites.
        // fav: save or unsave one meal as a favourite.
        if (typeof body.fav === "string" && /^[0-9a-f-]{36}$/i.test(body.fav)) {
          // Saving a dish they once gave 1 or 2 stars is a change of mind: the low rating goes.
          await sql`update meal_log set favourite = ${body.on !== false},
            rating = case when ${body.on !== false} and rating <= 2 then null else rating end
            where id = ${body.fav} and participant_id = ${pid}`;
          await logEvent(pid, body.on !== false ? "favourite_saved" : "favourite_removed", { where: "app" });
        }
        const rows = await sql`
          select id, dish_name, (logged_at at time zone 'Europe/Rome')::date::text as day, favourite from meal_log
          where participant_id = ${pid} and dish_name is not null and logged_at > now() - interval '90 days'
          order by logged_at desc limit 60`;
        return json({ meals: rows.map((r) => ({ id: r.id, dish: r.dish_name, day: r.day, favourite: r.favourite })) });
      }

      // Rate the last meal (Martin, 24 Dec): the latest meal they said they cooked, 30 minutes to
      // 2 days ago. Marked as asked here, so each meal cooked is asked about once at most,
      // whether they answer, skip or close the app. Older unrated meals are never asked.
      // Nothing to rate: a dish they picked and never confirmed, asked on the same sheet ("Did you
      // cook the lemon pasta?", 27 Dec). With cooking, only that question: another meal's stars wait.
      case "rate_ask": {
        const [me] = await sql`select time_zone from participants where id = ${pid}`;
        const tz = me?.time_zone ?? "Europe/Rome";
        const card = async (dish: string, at: string, today: string, o: any, slot: string | null, options: any[]) => {
          // The same photo the dish had among its ideas: worked out the same way, for the same set.
          const ids = [...new Set(options.flatMap((x) => x.item_ids ?? []))] as string[];
          const foods = ids.length ? await sql`select id, name, icon, food_group from items where id = any(${ids}::uuid[]) and participant_id = ${pid}` : [];
          const full = new Map(foods.map((f: any) => [f.id, String(f.name)]));
          const avoided = await blocklist(pid), noPhoto = await avoidedDishes(avoided);
          const photo = o ? dishPhotos(options.map((x) => toPicture(x, full)), (await photoBook()).filter((r) => !noPhoto.has(r.id)), (f) => isBlocked(f, avoided))[options.indexOf(o)] : null;
          const days = Math.round((Date.parse(today) - Date.parse(at)) / 86400000);
          const day = days <= 0 ? "today" : days === 1 ? "yesterday" : `on ${new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "long" }).format(new Date(`${at}T12:00:00Z`))}`;
          const meal = slot === "lunch" ? "Lunch" : slot === "breakfast" ? "Breakfast" : slot === "dinner" ? "Dinner" : "Cooked";
          // With no photo of its own, the card shows one of its foods, as the ideas screen does.
          const its = new Set((o?.item_ids ?? []) as string[]);
          const uses = foods.filter((f: any) => its.has(f.id)).map((f: any) => ({ name: shortName(f.name), icon: f.icon ?? null, group: f.food_group }));
          return { dish, when: `${meal} ${day}`, photo, uses };
        };
        const dayOf = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(d);
        const today = dayOf(new Date());
        const [last] = body.cooking === true ? [] : await sql`
          select id, dish_name, logged_at, rating_asked_at, rating from meal_log
          where participant_id = ${pid} and dish_name is not null and not assumed
            and logged_at < now() - interval '30 minutes' and logged_at > now() - interval '2 days'
          order by logged_at desc limit 1`;
        if (last && !last.rating_asked_at && !last.rating) {
          const [mine] = await sql`update meal_log set rating_asked_at = now()
            where id = ${last.id} and participant_id = ${pid} and rating_asked_at is null returning id`;
          if (!mine) return json({ meal: null });
          const { option: o, slot, options } = await cookedIdea(pid, last.dish_name, last.logged_at);
          await logEvent(pid, "meal_rating_asked");
          return json({ meal: { id: last.id, ...await card(last.dish_name, dayOf(new Date(last.logged_at)), today, o, slot, options) } });
        }
        // Phones with the older app don't know this question, so only the new one asks for it.
        const q = body.cook === true ? await cookQuestion(pid, tz, body.cooking === true) : null;
        if (!q) return json({ meal: null });
        return json({ meal: { id: "", cook: q.row.id, ...await card(q.option.title, q.row.day, today, q.option, q.row.slot, q.row.options) } });
      }

      // "Yes, I cooked it" or "No" on that sheet. Yes gives the meal to rate, on the same sheet.
      case "cook_answer": {
        const id = String(body.id ?? "");
        if (!/^[0-9a-f-]{36}$/i.test(id) || typeof body.cooked !== "boolean") return json({ error: "Tap Yes or No." }, 400);
        const [me] = await sql`select time_zone from participants where id = ${pid}`;
        const out = await cookAnswer(pid, me?.time_zone ?? "Europe/Rome", id, body.cooked);
        if (!out) return json({ error: "Pronto already knows about this meal." }, 409);
        return json(out);
      }

      // The stars (1 to 5) and the describers they tapped. 5 stars also saves it as a favourite.
      case "rate": {
        const id = String(body.id ?? ""), stars = Number(body.stars);
        if (!/^[0-9a-f-]{36}$/i.test(id) || !Number.isInteger(stars) || stars < 1 || stars > 5) return json({ error: "Tap 1 to 5 stars." }, 400);
        const tags = cleanTags(stars, body.tags);
        const [m] = await sql`select dish_name, logged_at from meal_log where id = ${id} and participant_id = ${pid} and dish_name is not null`;
        if (!m) return json({ error: "meal not found" }, 404);
        const { option: o } = await cookedIdea(pid, m.dish_name, m.logged_at);
        const facts = o ? { kind: o.kind, cuisine: o.cuisine, minutes: o.minutes, base: o.base, protein: o.tags?.protein, rich: o.tags?.rich, fried: o.tags?.fried } : null;
        await sql`update meal_log set rating = ${stars}, rating_tags = ${tags}::text[], rated_at = now(),
          rating_asked_at = coalesce(rating_asked_at, now()), dish_facts = ${facts ? sql.json(facts) : null},
          favourite = case when ${stars} = 5 then true when ${stars} <= 2 then false else favourite end
          where id = ${id} and participant_id = ${pid}`;
        await logEvent(pid, "meal_rated", { stars, tags: tags.join(",") });
        return json({ ok: true });
      }

      case "tour": {
        // done: the tour was finished or skipped; again: show it once more (My profile).
        const again = body.again === true;
        await sql`update participants set tour_done_at = ${again ? null : sql`now()`} where id = ${pid}`;
        await logEvent(pid, again ? "tour_again" : "tour_done", { step: Math.max(0, Math.min(5, Number(body.step ?? 0))) });
        return json({ tour: again });
      }

      case "search": {
        // Find a food you have now (Martin, 23 Nov: finished and thrown-away
        // foods stay out of search). Matches the English name and the Italian
        // receipt line, forgiving small typos. The app shows each match from
        // its live kitchen list, so a food marked gone drops out at once.
        const q = String(body.q ?? "").toLowerCase().replace(/[^\p{L}\p{N} ]/gu, " ").trim().slice(0, 40);
        if (q.length < 2) return json({ found: [] });
        const rows = await sql`
          select id, name, raw_text, storage from items
          where participant_id = ${pid} and status <> 'gone'
          order by est_use_by nulls last limit 400`;
        const found = rows.filter((r) => matchesFood(q, `${r.name} ${r.raw_text ?? ""}`)).slice(0, 20)
          .map((r) => ({ id: r.id, name: r.name, here: true, storage: r.storage, gone_on: null }));
        await logEvent(pid, "food_searched", { found: found.length });
        return json({ found });
      }

      case "move": {
        // Keep a food on the counter or in the fridge (fruit, veg, bread, eggs):
        // remembered for the person's next receipt. The date follows the place:
        // cool keeps fruit and veg about twice as long, warm about half.
        const id = String(body.id ?? ""), to = String(body.to ?? "");
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) || !["counter", "fridge"].includes(to)) return json({ error: "food not found" }, 400);
        const [it] = await sql`
          select i.storage, i.food_group, i.est_use_by::text as use_by, i.shelf_life_source, i.shelf_row from items i join participants p on p.id = i.participant_id
          where i.id = ${id} and i.participant_id = ${pid} and p.status = 'approved' and i.status <> 'gone'
            and i.food_group in ('fruit_veg_hardy', 'bread', 'eggs') and i.storage in ('counter', 'fridge')`;
        if (!it) return json({ error: "This food stays where it is." }, 404);
        if (it.storage !== to) {
          // The Italian table knows how long this food keeps in each place
          // (21 Dec): the time left scales by the ratio. Otherwise the old rule.
          const row = shelfRow(it.shelf_row);
          const there = row ? daysIfKept(row, to) : null;
          const factor = it.shelf_life_source === "pack_date" ? 1
            : row && there !== null && rowDays(row) ? there / (rowDays(row) as number)
            : it.food_group === "fruit_veg_hardy" ? (to === "fridge" ? 2 : 0.5) : 1;
          await sql`update items set storage = ${to}, storage_by_person = true,
            est_use_by = case when est_use_by is null or ${factor}::float = 1 then est_use_by
              else current_date + greatest(1, round(greatest(0, est_use_by - current_date) * ${factor}::float))::int end
            where id = ${id}`;
          await logEvent(pid, "food_moved", { to });
        }
        return json({ status: "approved", items: await kitchen(pid), week: await week(pid).catch(() => null) });
      }

      case "set_count": {
        // How many are left: eggs one by one, other foods by packs. Zero
        // means finished, done like the Finished tap. No AI call.
        const id = String(body.id ?? ""), n = Number(body.count);
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return json({ error: "food not found" }, 400);
        if (!Number.isInteger(n) || n < 0 || n > 99) return json({ error: "That number doesn't look right." }, 400);
        const [it] = await sql`
          select i.food_group, i.status, i.storage, p.status as person from items i join participants p on p.id = i.participant_id
          where i.id = ${id} and i.participant_id = ${pid}`;
        if (!it || it.person !== "approved" || it.status === "gone") return json({ error: "food not found" }, 404);
        if (n === 0) {
          const { newIds } = await run({
            callback_query: { id: `app:${updateId()}`, from, data: `ka:finished:${id}`, message: { message_id: -1, chat: chatRef, text: "" } },
          });
          await quiet(pid, newIds);
          return json({ status: "approved", feed: await feed(pid, newIds), items: await kitchen(pid), week: await week(pid).catch(() => null) });
        }
        if (it.food_group === "eggs" || body.unit === "pieces") {
          await sql`update items set units_left = ${n}, checked_at = now(),
            status = case when status = 'full' then 'partly' else status end where id = ${id}`;
        } else {
          await sql`update items set pack_count = ${n}, checked_at = now() where id = ${id}`;
        }
        await logEvent(pid, "count_set", { where: "app", eggs: it.food_group === "eggs" });
        return json({ status: "approved", items: await kitchen(pid), week: await week(pid).catch(() => null) });
      }

      case "setup": {
        // [Continue] on Today: the current setup question again (it may have
        // left the feed after 7 days). Nothing typed, so nothing can be misread.
        const [me] = await sql`select status from participants where id = ${pid}`;
        if (me?.status !== "approved" || await setupDone(pid)) return reply([]);
        // A typed answer still waiting (another city, "something else" for
        // breakfast) is asked again, never skipped.
        const [st] = await sql`select waiting_for from conversation_state where participant_id = ${pid} and expires_at > now()`;
        const again = st?.waiting_for === "city" ? T.tzCity : st?.waiting_for === "breakfast_other" ? T.breakfastOther : null;
        const { newIds } = await inAppRequest(() => (again ? sendMessage(chat, again) : nextSetupStep(pid, chat)));
        return reply(newIds);
      }

      case "resume": {
        // [Start again] after a pause: messages back on, in code.
        const [back] = await sql`update participants set status = 'approved', last_seen_at = now() where id = ${pid} and status = 'paused' returning id`;
        if (!back) return reply([]);
        await logEvent(pid, "unpaused");
        const { newIds } = await inAppRequest(() => sendMessage(chat, T.welcomeBack));
        return reply(newIds);
      }

      case "away": {
        // Profile, "Going away": no ideas or reminders until the day after,
        // and the days away don't count against the streak. "back" ends it.
        const until = String(body.until ?? "");
        if (until !== "back" && !/^\d{4}-\d{2}-\d{2}$/.test(until)) return json({ error: "Pick a day." }, 400);
        const [person] = await sql`select * from participants where id = ${pid} and status = 'approved'`;
        if (!person) return json({ error: "Only once you're in the pilot." }, 403);
        const from = typeof body.from === "string" ? body.from : null;
        const { newIds } = await inAppRequest(() => awayChange(person as any, chat, until, from));
        return reply(newIds);
      }

      case "settings": {
        // Servings, cooking time and which meals, changed on the You screen
        // (UI round 1: doing this through the chat confused people). Allergies
        // and diet are not here: they need the consent wording in the chat.
        const [p] = await sql`select status from participants where id = ${pid}`;
        if (p?.status !== "approved") return json({ error: "not available" }, 403);
        if (body.servings !== undefined) {
          const n = Number(body.servings);
          if (!Number.isInteger(n) || n < 1 || n > 8) return json({ error: "servings must be 1 to 8" }, 400);
          await sql`update participants set default_servings = ${n} where id = ${pid}`;
          await logEvent(pid, "settings_changed", { field: "servings" });
        }
        if (body.cook_minutes !== undefined) {
          const m = Number(body.cook_minutes);
          if (!T.cookOptions.some(([, x]) => x === m)) return json({ error: "unknown cooking time" }, 400);
          await sql`update participants set weekday_cook_minutes = ${m} where id = ${pid}`;
          await logEvent(pid, "settings_changed", { field: "cook_time" });
        }
        if (body.meals !== undefined) {
          if (!["dinner_only", "lunch_only", "lunch_and_dinner"].includes(String(body.meals))) return json({ error: "unknown meals" }, 400);
          await sql`update participants set meal_slots = ${body.meals} where id = ${pid}`;
          await logEvent(pid, "settings_changed", { field: "meals" });
        }
        const [q] = await sql`select default_servings, weekday_cook_minutes, meal_slots, assessment, assessed_at from participants where id = ${pid}`;
        return json({ asks: asksOf(q.assessment, !!q.assessed_at, q.meal_slots), settings: { servings: q.default_servings, cook_minutes: q.weekday_cook_minutes, meals: q.meal_slots } });
      }
      case "prefs": {
        // The weekly email: auto, on (every week) or off (never starts again on its own).
        if (body.email !== undefined) {
          const mode: EmailMode | null = body.email === true ? "on" : body.email === false ? "off"
            : ["auto", "on", "off"].includes(body.email) ? body.email : null;
          if (!mode) return json({ error: "unknown choice" }, 400);
          const [p]: any[] = await sql`select status, weekly_email_at, weekly_email_stop_at from participants where id = ${pid}`;
          if (p?.status !== "approved" || !(await emailOn())) return json({ error: "not available" }, 403);
          if (modeOf(p) !== mode) await setEmailMode(pid, mode);
          return json({ email: await emailState(authId, pid) });
        }
        // Notifications, "Show details" (17 Dec): off = the lock screen says only "Something new from Pronto".
        if (typeof body.push_details === "boolean") {
          await sql`update participants set push_details = ${body.push_details} where id = ${pid}`;
          await logEvent(pid, "settings_changed", { field: "push_details" });
          return json({ push_details: body.push_details });
        }
        // "Your week" on Today and the Sunday summary: one switch for both.
        if (typeof body.week !== "boolean") return json({ error: "nothing to change" }, 400);
        if ((await weekOff(pid)) === body.week) await logEvent(pid, body.week ? "week_on" : "week_off");
        return json({ week_on: body.week, week: body.week ? await week(pid).catch(() => null) : null });
      }

      case "push": {
        const s = body.subscription;
        if (typeof s?.endpoint !== "string" || !PUSH_HOSTS.test(s.endpoint) || typeof s?.keys?.p256dh !== "string") {
          return json({ error: "bad subscription" }, 400);
        }
        await sql`
          insert into push_subscriptions (participant_id, endpoint, keys) values (${pid}, ${s.endpoint}, ${sql.json({ p256dh: s.keys.p256dh, auth: String(s.keys.auth ?? "") })})
          on conflict (endpoint) do update set keys = excluded.keys
          where push_subscriptions.participant_id = excluded.participant_id`;
        return json({ ok: true });
      }
    }
    return json({ error: "unknown action" }, 400);
    } finally {
      if (/^[a-z_]+$/.test(action)) console.log(`timing ${action} ${Date.now() - started}ms, before it ${started - came}ms (sign-in ${signIn}ms)`);
    }
  } catch (e) {
    logError("app", e);
    return json({ error: "something went wrong" }, 500);
  }
});
