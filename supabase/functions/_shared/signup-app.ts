// Sign-up inside the app (Martin, 21-23 Dec), replacing the Tally form:
// joining (name, country, consents, two pain questions, invite), the
// onboarding assessment, and Martin's Pilot people page.
//
// Invites: the first person to use one joins straight away; anyone later with
// the same link signs up normally and waits for Martin (Martin, 23 Dec: so a
// forwarded link still works, but he approves the friends).
import { cleanTimes, mergeTimes, type Rows, rowsOf, slotsFor, type Times } from "./mealtimes.ts";
import { stored } from "./stored.ts";
import { sql } from "./db.ts";
import { decrypt, encrypt } from "./crypto.ts";
import { logEvent } from "./events.ts";
import { logError } from "./log.ts";
import { sendMessage } from "./telegram.ts";
import { withPush } from "./app-channel.ts";
import { TICKS } from "./dislikes.ts";
import { newCode } from "./participants.ts";

const OWNER_TG = Deno.env.get("OWNER_TELEGRAM_ID") ?? "";
export const PAIN = ["not_much", "somewhat", "a_lot"] as const;

// Martin's own app account (settings.owner_participant).
export async function ownerPid(): Promise<string | null> {
  const [s] = await sql`select owner_participant from settings`;
  return s?.owner_participant ?? null;
}
export const isOwnerPid = async (pid: string) => (await ownerPid()) === pid;

const clean = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, max);
const pain = (v: unknown) => (PAIN as readonly string[]).includes(String(v)) ? String(v) : null;
const inviteOf = (v: unknown) => {
  const c = String(v ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return c.length === 4 ? c : null;
};

export type JoinResult = { status: "approved" | "form_received"; invited: boolean };

// "Join the pilot". Consent to join is required; measurement is its own,
// optional, unticked choice (GDPR: never bundled).
export async function joinPilot(pid: string, body: Record<string, unknown>): Promise<JoinResult | { error: string }> {
  const [p] = await sql`select id, status, telegram_chat_id from participants where id = ${pid}`;
  if (!p) return { error: "Sign in again." };
  if (p.status !== "code_issued") return { status: p.status === "approved" ? "approved" : "form_received", invited: false };
  if (body.consent !== true) return { error: "Tick the box to join." };
  const name = clean(body.name, 60);
  const country = clean(body.country, 60);
  if (!name) return { error: "Add your name." };

  // The invite: used only if nobody has used it yet (one row update decides).
  const code = inviteOf(body.invite);
  let invited = false;
  if (code) {
    const [won] = await sql`update invites set used_by = ${pid}, used_at = now() where code = ${code} and used_by is null returning code`;
    invited = !!won;
  }
  const status = invited ? "approved" : "form_received";
  await sql`update participants set first_name = ${await encrypt(name)}, home_country = ${await encrypt(country || null)},
    invite_code = ${code}, pain_waste = ${pain(body.pain_waste)}, pain_deciding = ${pain(body.pain_deciding)},
    analytics_consent = ${body.measurement === true}, status = ${status}, form_received_at = now(),
    approved_at = ${invited ? new Date() : null}, code_expires_at = null
    where id = ${pid} and status = 'code_issued'`;
  // The consents, as the Tally form recorded them (signups row; no answers yet).
  await sql`insert into signups (participant_id, tally_submission_id, submitted_at, form_version, consent_adult, consent_processing, consent_understand)
    values (${pid}, ${`app:${pid}`}, now(), 'app-1', true, true, true) on conflict (participant_id) do nothing`;
  await logEvent(pid, "joined_app", { invited, measurement: body.measurement === true });
  if (invited) await logEvent(pid, "approved", { by: "invite" });
  else await tellMartin(pid, name, country, code).catch((e) => logError("tell martin", e));
  return { status, invited };
}

// A new request: a notification on Martin's phone (the app) and, as before,
// a Telegram message with Approve / Decline / Waitlist.
async function tellMartin(pid: string, name: string, country: string, code: string | null) {
  const owner = await ownerPid();
  const who = country ? `${name} (${country})` : name;
  const first = firstWord(name) ?? name;
  const why = code ? `Their invite ${code} was already used.` : "No invite.";
  if (owner) {
    const [m] = await sql`select telegram_chat_id from participants where id = ${owner}`;
    if (m) await withPush({ kind: "signup", title: `${first} wants to join the pilot`, body: "Tap to let them in. Only you see this.", url: "/people" },
      () => sendMessage(Number(m.telegram_chat_id), `${who} asked to join the pilot. ${why} Let them in from Profile → Pilot people.`));
  }
  if (OWNER_TG) {
    const [{ code: pcode }] = await sql`select code from participants where id = ${pid}`;
    await sendMessage(Number(OWNER_TG), `New app sign-up ${pcode}: ${who}. ${why}`, [[
      { text: "Approve", callback_data: `o:a:${pid}` },
      { text: "Decline", callback_data: `o:d:${pid}` },
      { text: "Waitlist", callback_data: `o:w:${pid}` },
    ]]);
  }
  await logEvent(pid, "owner_notified");
}

// ----------------------------------------------------------------------------
// The assessment (8 questions). Only keys from fixed lists are kept.
const TOOLS = ["hob", "oven", "microwave", "air_fryer", "blender", "grill_pan", "small_freezer", "big_freezer"];
const BASICS = ["olive_oil", "salt_pepper", "garlic", "onions", "rice", "pasta", "lemons", "eggs", "flour", "passata", "spices", "chilli_flakes"];
export const CUISINES = ["italian", "asian", "mediterranean", "northern_us", "latin_american", "middle_east_africa"];
const GOALS = ["less_thinking", "healthier", "saving", "less_waste"];
const DIETS = ["everything", "vegetarian", "vegan", "pescatarian"];
// The 14 EU allergens, as safety.ts reads them.
const ALLERGENS: Record<string, string> = {
  gluten: "Gluten", eggs: "Eggs", fish: "Fish", crustaceans: "Shellfish", peanuts: "Peanuts", tree_nuts: "Tree nuts", soy: "Soy",
  milk: "Milk or lactose", sesame: "Sesame", celery: "Celery", mustard: "Mustard", sulphites: "Sulphites", lupin: "Lupin", molluscs: "Molluscs",
};
// The ticked "most disliked" foods, as the words the filter blocks.
const DISLIKE_WORDS: Record<string, string> = {
  anchovies: "anchovy, anchovies, acciughe, alici",
  spicy: "spicy, chilli, chili, peperoncino, jalapeño, jalapeno, sriracha, harissa, gochujang, nduja, habanero, piccante",
  sardines: "sardine, sardines, sarde",
  tofu: "tofu",
  squid_octopus: "squid, octopus, calamari, calamaro, polpo, seppia",
  olives: "olive, olives, olive nere, olive verdi",
};
// The six types of food to tick (Martin, 24 Dec), saved as "type:fish" and read by dislikes.ts.
// The single foods above stay for phones that still have the previous version open.
const typeOf = (k: string, spicy: unknown) => k === "spicy" && spicy === "little" ? "type:spicy_little" : `type:${k}`;
const pick = (v: unknown, list: string[]) => (Array.isArray(v) ? [...new Set(v.map(String).filter((x) => list.includes(x)))] : []);
const num = (v: unknown, lo: number, hi: number, d: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d;
};
const zoneOk = (tz: string) => {
  try { new Intl.DateTimeFormat("en", { timeZone: tz }); return /^[A-Za-z_]+\/[A-Za-z_\/+-]+$/.test(tz); } catch { return false; }
};

// The chef type (Martin, 21 Dec): adventure word from how many cuisine groups
// they love, time word from the weeknight time. Rechecked monthly later.
export function chefType(minutes: number, loved: number): { key: string; name: string } {
  const adj = loved >= 3 ? "Globetrotting" : loved === 2 ? "Curious" : "Classic";
  const noun = minutes <= 15 ? "Sprinter" : minutes <= 30 ? "All-rounder" : "Simmerer";
  return { key: `${adj.toLowerCase()}_${noun.toLowerCase().replace("-", "")}`, name: `The ${adj} ${noun} Chef` };
}

export async function saveAssessment(pid: string, b: Record<string, any>): Promise<{ chef: { key: string; name: string } } | { error: string }> {
  const [p] = await sql`select status, time_zone, meal_slots, assessment from participants where id = ${pid}`;
  if (!p || !["approved", "form_received", "waitlisted"].includes(p.status)) return { error: "Join the pilot first." };
  const people = num(b.people, 1, 6, 1);
  const minutes = [15, 30, 45].includes(Number(b.minutes)) ? Number(b.minutes) : 30;
  // Days at home, Monday = 0 (Martin, 28 Dec: lunch by day too; the privacy notice says so).
  const days = (v: unknown) => (Array.isArray(v) ? [...new Set(v.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : []);
  const evenings = days(b.evenings);
  const lunches = days(b.lunches);
  const lunch = lunches.length ? "home" : ["home", "take", "out"].includes(b.lunch) ? b.lunch : "out";
  // Since 28 Dec the days, the kitchen tools and the basics are asked while the first receipt is
  // read (saveKitchen). A phone that still has the older questions open sends them here.
  const before = stored(p.assessment) ?? {};
  const kept = Object.fromEntries(["evenings", "lunches", "lunch", "tools", "basics", "later", "times", "times_shown"].filter((k) => k in before).map((k) => [k, before[k]]));
  const sentWeek = Array.isArray(b.evenings) || Array.isArray(b.lunches);
  const cuisines = pick(b.cuisines, CUISINES);
  const diet = DIETS.includes(b.diet) ? b.diet : "everything";
  const allergies = pick(b.allergies, Object.keys(ALLERGENS));
  const ticked = pick(b.dislikes, [...TICKS, ...Object.keys(DISLIKE_WORDS)]);
  const typed = Array.isArray(b.typed) ? b.typed.map((x: unknown) => clean(x, 40)?.replace(/:/g, " ").trim()).filter(Boolean).slice(0, 20) : [];
  // Diet and allergies are kept only with the explicit tick on that screen (GDPR, special category).
  const consent = b.health_consent === true;
  if ((diet !== "everything" || allergies.length) && !consent) return { error: "Tick the box so Pronto can keep your diet and allergies." };
  const chef = chefType(minutes, cuisines.length);
  const assessment = {
    ...kept, people, share: num(b.share, 0, 2, 0), feel: num(b.feel, 0, 2, 1),
    ...(sentWeek ? { evenings, lunches, lunch } : {}),
    ...(Array.isArray(b.tools) ? { tools: pick(b.tools, TOOLS) } : {}), ...(Array.isArray(b.basics) ? { basics: pick(b.basics, BASICS) } : {}), cuisines, goals: pick(b.goals, GOALS).slice(0, 2),
  };
  const tz = typeof b.tz === "string" && zoneOk(b.tz) ? b.tz : (p.time_zone ?? "Europe/Rome");
  await sql`update participants set default_servings = ${Math.min(5, people)}, weekday_cook_minutes = ${minutes},
    meal_slots = ${!sentWeek ? p.meal_slots ?? "dinner_only" : lunch === "out" ? "dinner_only" : lunches.length && Array.isArray(b.evenings) ? slotsFor(lunches, evenings) : "lunch_and_dinner"}, time_zone = ${tz},
    assessment = ${sql.json(assessment as any)}, assessed_at = now(), chef_type = ${chef.key} where id = ${pid}`;
  // Breakfast isn't asked any more: an empty habit, so setup doesn't ask it in the chat.
  await sql`insert into habits (participant_id, breakfast_items) values (${pid}, ${[]}) on conflict do nothing`;
  const dislikes = [...ticked.map((k) => TICKS.includes(k) ? typeOf(k, b.spicy) : DISLIKE_WORDS[k]), ...typed].join(", ");
  await sql`update signups set
    consent_diet = ${consent && diet !== "everything"}, diet_pattern = ${consent && diet !== "everything" ? await encrypt(JSON.stringify([diet])) : null},
    consent_allergy = ${consent && allergies.length > 0}, allergies = ${consent && allergies.length ? await encrypt(JSON.stringify(allergies.map((a) => ALLERGENS[a]))) : null},
    dislikes = ${await encrypt(dislikes || null)}
    where participant_id = ${pid}`;
  await logEvent(pid, "assessment_done", {
    people, minutes, ...(sentWeek ? { evenings: evenings.length, lunches: lunches.length, lunch } : {}), cuisines: cuisines.length, diet_set: diet !== "everything",
    allergies: allergies.length, dislikes: ticked.length + typed.length, chef: chef.key,
  });
  return { chef };
}

// ----------------------------------------------------------------------------
// Three questions while the first receipt is read (Martin, 28 Dec: the sign-up was too long): the
// days they eat at home, what they cook with, the basics they always have. A question counts as
// answered once its key is saved, also when the answer is "none".
// rows and times: the mealtimes question (mealtimes.ts), asked once while a later receipt is read and never
// "left": skipping it keeps the usual notification times.
export type KitchenAsks = { left: string[]; later: string | null; rows: Rows; answers: { evenings: number[]; lunches: number[]; tools: string[]; basics: string[]; times: Times } };
export function asksOf(saved: unknown, assessed: boolean, slots?: string | null): KitchenAsks | null {
  if (!assessed) return null;
  const a = (stored(saved) ?? {}) as Record<string, any>;
  return {
    left: [...("evenings" in a || "lunches" in a ? [] : ["week"]), ...("tools" in a ? [] : ["tools"]), ...("basics" in a ? [] : ["basics"])],
    later: typeof a.later === "string" ? a.later : null,
    rows: rowsOf(slots ?? "dinner_only", a),
    answers: { evenings: a.evenings ?? [], lunches: a.lunches ?? [], tools: a.tools ?? [], basics: a.basics ?? [], times: cleanTimes(a.times) },
  };
}
// Mealtimes: due while a receipt is read, once, from the second receipt on, when they have said
// which meals they eat at home. An example kitchen or a receipt Pronto couldn't read isn't a first one.
export async function mealtimesDue(pid: string): Promise<boolean> {
  const [p] = await sql`select assessment, assessed_at, meal_slots,
    exists (select 1 from receipts where participant_id = ${pid} and status in ('read', 'tentative', 'confirmed') and model_used is distinct from 'example') as again
    from participants where id = ${pid}`;
  const a = (stored(p?.assessment) ?? {}) as Record<string, any>;
  return !!p?.assessed_at && p.again && ("evenings" in a || "lunches" in a) && !a.times && !a.times_shown;
}
// Any of the three answers, and where the reminder stands: "shown" (the questions were opened, so
// the ones still open come back on the next visit) or "reminded" (they did once; they keep coming back,
// at most once per visit, until all are answered: Martin, 1 Jan).
export async function saveKitchen(pid: string, b: Record<string, any>): Promise<KitchenAsks | { error: string }> {
  const [p] = await sql`select status, assessment, assessed_at, meal_slots from participants where id = ${pid}`;
  if (p?.status !== "approved" || !p.assessed_at) return { error: "Join the pilot first." };
  const a = (stored(p.assessment) ?? {}) as Record<string, any>;
  const days = (v: unknown) => (Array.isArray(v) ? [...new Set(v.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : []);
  let meals = p.meal_slots;
  if (Array.isArray(b.evenings) && Array.isArray(b.lunches)) {
    const was = slotsFor(a.lunches ?? [], a.evenings ?? []), first = !("lunches" in a);
    a.evenings = days(b.evenings); a.lunches = days(b.lunches); a.lunch = a.lunches.length ? "home" : "out";
    // Only when lunch or dinner at home starts or stops: a choice made in Profile stays otherwise.
    const now = slotsFor(a.lunches, a.evenings);
    if (now !== was || first) meals = now;
  }
  if (Array.isArray(b.tools)) a.tools = pick(b.tools, TOOLS);
  if (Array.isArray(b.basics)) a.basics = pick(b.basics, BASICS);
  if (b.later === "shown" && a.later !== "reminded") a.later = "shown";
  if (b.later === "reminded") a.later = "reminded";
  if (b.times_shown === true) a.times_shown = true;
  const times = cleanTimes(b.times), timed = Object.keys(times).length > 0;
  if (timed) a.times = mergeTimes(a.times, times);
  await sql`update participants set assessment = ${sql.json(a as any)}, meal_slots = ${meals} where id = ${pid}`;
  const said = [...["evenings", "tools", "basics"].filter((k) => Array.isArray(b[k])), ...(timed ? ["times"] : [])];
  const out = asksOf(a, true, meals)!;
  if (said.length) await logEvent(pid, "kitchen_answers", { which: said.join(","), left: out.left.length });
  return out;
}

// For the dish brief: the cuisine groups they love and where they're from
// (Martin, 23 Dec: some ideas from their own culture). Never the name.
const CUISINE_WORDS: Record<string, string> = {
  italian: "Italian", asian: "Asian (Chinese, Japanese, Korean, Thai, Indian, Vietnamese)", mediterranean: "Mediterranean (French, Spanish, Greek, Turkish)",
  northern_us: "Northern European and American", latin_american: "Latin American (Mexican, Peruvian, Brazilian)", middle_east_africa: "Middle Eastern and African (Lebanese, Persian, Moroccan, Ethiopian)",
};
export async function tastesLine(pid: string): Promise<string> {
  const [p] = await sql`select assessment, home_country from participants where id = ${pid}`;
  if (!p) return "";
  const saved = stored(p.assessment);
  const loved: string[] = Array.isArray(saved?.cuisines) ? saved.cuisines.filter((c: string) => CUISINE_WORDS[c]) : [];
  const country = clean(await decrypt(p.home_country), 60);
  const parts = [];
  if (loved.length) parts.push(`Cuisines they love: ${loved.map((c) => CUISINE_WORDS[c]).join("; ")}. Without a cuisine in the request, take most ideas from these (the variety rule still applies inside them), with a surprise from elsewhere now and then.`);
  if (country && !/somewhere else/i.test(country)) parts.push(`They are from ${country}: when the food allows, one idea in a message may be a dish from there, cooked simply.`);
  return parts.join(" ");
}

// The person's first name and country, for Pronto's greeting and the dishes.
// People may type their full name (Martin, 23 Dec): the app greets them by the first word.
export const firstWord = (n: string | null) => (n ?? "").trim().split(/\s+/)[0] || null;
export async function nameOf(pid: string): Promise<{ name: string | null; country: string | null }> {
  const [p] = await sql`select first_name, home_country from participants where id = ${pid}`;
  return { name: p ? firstWord(await decrypt(p.first_name)) : null, country: p ? await decrypt(p.home_country) : null };
}

// ----------------------------------------------------------------------------
// Pilot people (Martin only).
export async function people() {
  const waiting = await sql`select p.id, p.code, p.status, p.invite_code, p.created_at, p.first_name, p.home_country, u.email
    from participants p left join auth.users u on u.id = p.auth_user_id
    where p.status in ('form_received', 'waitlisted') order by p.form_received_at nulls last`;
  const [{ n }] = await sql`select count(*)::int as n from participants where status in ('approved', 'paused')`;
  const [{ cap }] = await sql`select pilot_cap as cap from settings`;
  const invites = await sql`select i.code, i.created_at, i.used_by, u.first_name as used_name, (select count(*)::int from participants w where w.invite_code = i.code and w.status in ('form_received', 'waitlisted')) as waiting
    from invites i left join participants u on u.id = i.used_by order by i.used_at desc nulls last, i.created_at desc, i.code limit 30`;
  const mask = (e: string | null) => {
    if (!e) return null;
    const [u, d] = e.split("@");
    return `${u.slice(0, 3)}…@${d ?? ""}`;
  };
  return {
    approved: n, cap,
    waiting: await Promise.all(waiting.map(async (w: any) => ({
      id: w.id, status: w.status, name: await decrypt(w.first_name), country: await decrypt(w.home_country), email: mask(w.email),
      invite: w.invite_code, since: w.created_at,
    }))),
    // Used = by someone who is still here: when they leave, their link works again.
    invites: await Promise.all(invites.map(async (i: any) => ({ code: i.code, used: !!i.used_by, by: await decrypt(i.used_name), waiting: i.waiting }))),
  };
}

export async function newInvite(): Promise<string> {
  // Same alphabet and never-reused rule as participant codes.
  const code = await newCode();
  await sql`insert into invites (code) values (${code})`;
  return code;
}

// Let in, or Not now (waitlisted: kept, told kindly, can still be let in later).
export async function decide(id: string, letIn: boolean): Promise<boolean> {
  const [p] = await sql`select id, status, telegram_chat_id from participants where id = ${id}`;
  if (!p || !["form_received", "waitlisted"].includes(p.status)) return false;
  if (letIn) {
    await sql`update participants set status = 'approved', approved_at = now() where id = ${id}`;
    await logEvent(id, "approved", { by: "app" });
    return true;
  }
  await sql`update participants set status = 'waitlisted' where id = ${id}`;
  await logEvent(id, "waitlisted", { by: "app" });
  return true;
}
