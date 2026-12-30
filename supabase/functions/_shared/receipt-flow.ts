// What happens after a receipt arrives: read it, save it, then send the
// confirmation and at most 2 questions. Used by the bot and by the hourly
// job (which retries a reading that failed).
import { sql } from "./db.ts";
import { clearExamples } from "./example-kitchen.ts";
import { editKeyboard, escapeHtml, Keyboard, sendMessage, tellOwner } from "./telegram.ts";
import { logEvent } from "./events.ts";
import { T } from "./texts.ts";
import { offerFreeze } from "./freezer.ts";
import {
  changedFields, confirmationText, decodeRefs, dictionaryKey, FileRef, Line, readLabelDates, readReceipt, Saved,
  saveReading, SHELF_DAYS, storageFor, FOOD_GROUPS,
} from "./receipts.ts";
import { byWhen, onDate, shortName } from "./fridge-view.ts";
import { rebought } from "./stock.ts";
import { logError } from "./log.ts";

const OWNER_ID = Deno.env.get("OWNER_TELEGRAM_ID") ?? "";
// How long the bot waits for an answer. Receipt follow-ups (a sharper copy,
// the other half, a correction) are short, so a later unrelated photo or
// message isn't mistaken for an answer.
const STATE_HOURS = 48;
const SHORT_WAITS = ["resend", "half", "half_or_whole", "correction", "cooked_other", "cooked_fix", "lunch_check"];

export async function setState(pid: string, waitingFor: string, receiptId: string | null = null) {
  const hours = SHORT_WAITS.some((w) => waitingFor === w || waitingFor.startsWith(`${w}:`)) ? 2 : STATE_HOURS;
  await sql`
    insert into conversation_state (participant_id, waiting_for, related_receipt_id, expires_at)
    values (${pid}, ${waitingFor}, ${receiptId}, now() + ${`${hours} hours`}::interval)
    on conflict (participant_id) do update
      set waiting_for = excluded.waiting_for, related_receipt_id = excluded.related_receipt_id,
          expires_at = excluded.expires_at`;
}

// Reads the use-by dates on a label photo and saves them as "from the label".
// The foods asked about (if any) come first, then the rest of the fresh
// fridge list, so a label for something else still finds its food.
// Returns one line per food updated, or null if the photo is a receipt.
export async function applyLabelDates(
  p: { id: string; time_zone?: string | null }, ref: FileRef, askedIds: string[] | null,
): Promise<{ isReceipt: boolean; lines: string[]; ask: Keyboard } | null> {
  const asked = askedIds?.length
    ? await sql`select i.id, i.name, i.raw_text, i.food_group, r.purchased_at, i.est_use_by
        from items i left join receipts r on r.id = i.receipt_id where i.id = any(${askedIds}::uuid[])`
    : [];
  // Every fresh food on the list (a long receipt has 40), meat and fresh pasta first.
  const others = await sql`
    select i.id, i.name, i.raw_text, i.food_group, r.purchased_at, i.est_use_by
    from items i left join receipts r on r.id = i.receipt_id
    where i.participant_id = ${p.id} and i.status <> 'gone' and i.storage in ('fridge', 'freezer')
      and i.food_group not in ('pantry', 'drink') and not (i.id = any(${askedIds ?? []}::uuid[]))
    order by (i.food_group in ('raw_meat', 'fresh_pasta')) desc, i.est_use_by nulls last limit 80`;
  // The receipt line too ("POLPA TRITA"): labels are in Italian, names in English.
  const all = [...asked, ...others];
  const items = all.map((i) => ({
    id: i.id as string, name: i.name as string, label: i.raw_text ? `${i.name} (receipt line: ${i.raw_text})` : i.name,
  }));
  if (!items.length) return { isReceipt: false, lines: [], ask: [] };
  const result = await readLabelDates(p.id, ref, items);
  if (!result) return { isReceipt: false, lines: [], ask: [] };
  if (result.isReceipt) return { isReceipt: true, lines: [], ask: [] };
  const ask: Keyboard = [];
  const tz = p.time_zone ?? "Europe/Rome";
  const lines: string[] = [];
  const saved: typeof result.dates = [];
  for (const d of result.dates) {
    const it = all.find((i) => i.id === d.id);
    const name = escapeHtml(shortName(it?.name ?? ""));
    // A date that can't be right for this food (a misread, or the wrong
    // label): the cautious estimate stays, and Pronto says what it read.
    if (it && !plausibleLabelDate(it.food_group, it.purchased_at, d.use_by)) {
      const read = onDate(new Date(`${d.use_by}T12:00:00Z`), "UTC");
      lines.push(T.labelOdd(name, read, escapeHtml(shortName(it.name).toLowerCase())));
      ask.push([
        { text: T.labelOddYes(shortName(it.name), read).slice(0, 60), callback_data: `ld:y:${d.id}:${d.use_by.replace(/-/g, "")}` },
        { text: T.labelOddNo(shortName(it.name)).slice(0, 60), callback_data: `ld:n:${d.id}` },
      ]);
      continue;
    }
    await sql`update items set est_use_by = ${d.use_by}, shelf_life_source = 'pack_date' where id = ${d.id} and participant_id = ${p.id}`;
    lines.push(T.labelDate(name, byWhen(d.use_by, tz)));
    saved.push(d);
  }
  const estimated = await estimateFromLabels(p.id, saved.map((d) => d.id), tz);
  if (estimated.length) lines.push(...estimated, T.labelEstimatedNote);
  await logEvent(p.id, "label_read", { dates: result.dates.length, estimated: estimated.length });
  return { isReceipt: false, lines, ask };
}

// [Yes, 18 Jul] / [No, keep the estimate] under an unusual label date.
export async function labelOddTap(pid: string, chatId: number, messageId: number, data: string, tz: string) {
  const [, choice, itemId, ymd] = data.split(":");
  await editKeyboard(chatId, messageId, []);
  const [it] = await sql`select id, name from items where id = ${itemId} and participant_id = ${pid} and status <> 'gone'`;
  if (!it) return;
  const name = escapeHtml(shortName(it.name));
  if (choice !== "y" || !/^\d{8}$/.test(ymd ?? "")) return sendMessage(chatId, T.labelOddKept(name), undefined, true);
  const day = `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6)}`;
  await sql`update items set est_use_by = ${day}, shelf_life_source = 'pack_date' where id = ${it.id}`;
  await logEvent(pid, "label_date_confirmed");
  return sendMessage(chatId, T.labelDate(name, byWhen(day, tz)), undefined, true);
}

// The longest a label date can plausibly be after purchase, in days, by kind
// of food (fresh meat a couple of weeks at most, cured meat and fresh pasta
// longer). No label date is more than a week before the purchase.
const LONGEST_DAYS: Record<string, number> = {
  raw_meat: 14, cured_meat: 90, fresh_pasta: 90, chilled_ready: 30, steam_veg: 21, leafy: 14,
  fruit_veg_hardy: 60, dairy: 90, eggs: 60, bread: 30,
};

export function plausibleLabelDate(group: string, purchased: Date | string | null, useBy: string): boolean {
  const bought = purchased ? new Date(purchased) : new Date();
  const days = (new Date(`${useBy}T12:00:00Z`).getTime() - bought.getTime()) / 86400000;
  return days >= -7 && days <= (LONGEST_DAYS[group] ?? 365);
}

// Which animal a raw meat comes from, for estimating one label from another.
// Fish and seafood are never estimated from another label.
export function meatKind(text: string): string | null {
  const t = text.toLowerCase();
  if (/fish|pesce|salmon|salmone|tuna|tonno|cod|merluzz|prawn|shrimp|gamber|mazzancoll|code sg|seafood|squid|calamar|mussel|cozz/.test(t)) return null;
  if (/beef|manzo|bovin|scotton|vitell|veal|burger|hamb/.test(t)) return "beef";
  if (/chicken|pollo|turkey|tacchino|poultry/.test(t)) return "poultry";
  if (/pork|maiale|suin|salsicc|sausage/.test(t)) return "pork";
  if (/lamb|agnello/.test(t)) return "lamb";
  return null;
}

// Similar foods from the same receipt get a cautious estimate from the label
// that was read (Martin, 3 November): fresh pasta from fresh pasta, meat only
// from the same animal. The estimate is the earliest label date in that
// group, a day earlier for meat, and never replaces a food's own label.
async function estimateFromLabels(pid: string, labelledIds: string[], tz: string): Promise<string[]> {
  if (!labelledIds.length) return [];
  const labelled = await sql`
    select id, receipt_id, name, raw_text, food_group from items
    where id = any(${labelledIds}::uuid[]) and food_group in ('raw_meat', 'fresh_pasta') and receipt_id is not null`;
  const lines: string[] = [];
  const done = new Set<string>();
  for (const l of labelled) {
    const kind = l.food_group === "raw_meat" ? meatKind(`${l.name} ${l.raw_text ?? ""}`) : "pasta";
    if (!kind) continue;
    const group = (await sql`
      select id, name, raw_text, est_use_by, shelf_life_source from items
      where participant_id = ${pid} and receipt_id = ${l.receipt_id} and food_group = ${l.food_group}
        and status <> 'gone'`)
      .filter((r) => l.food_group !== "raw_meat" || meatKind(`${r.name} ${r.raw_text ?? ""}`) === kind);
    const labels = group.filter((r) => r.shelf_life_source === "pack_date" && r.est_use_by);
    if (!labels.length) continue;
    const earliest = labels.reduce((a, b) => (a.est_use_by <= b.est_use_by ? a : b));
    const base = new Date(earliest.est_use_by);
    if (l.food_group === "raw_meat") base.setUTCDate(base.getUTCDate() - 1);
    const by = base.toISOString().slice(0, 10);
    for (const r of group) {
      if (r.shelf_life_source === "pack_date" || done.has(r.id)) continue;
      done.add(r.id);
      await sql`update items set est_use_by = ${by}, shelf_life_source = 'similar_label' where id = ${r.id}`;
      lines.push(T.labelEstimated(escapeHtml(shortName(r.name)), byWhen(by, tz), escapeHtml(shortName(earliest.name).toLowerCase())));
    }
  }
  return lines;
}

// The one-tap question about an ambiguous item ("Are the trofie dry or fresh
// chilled pasta?"), answered by a tap or in words. Pronto's own question and
// options are kept with it, never the person's words.
export async function applyOneTap(pid: string, questionId: string, group: string): Promise<string | null> {
  if (!FOOD_GROUPS.includes(group)) return null;
  const [q] = await sql`
    select q.id, q.item_id, i.raw_text, i.name, r.store, r.purchased_at
    from questions q join items i on i.id = q.item_id join receipts r on r.id = q.receipt_id
    where q.id = ${questionId} and q.participant_id = ${pid} and q.answered_at is null`;
  if (!q) return null;
  const days = SHELF_DAYS[group] ?? 3;
  await sql`
    update items set food_group = ${group},
      storage = case when ${["pantry", "drink"].includes(group)} then 'pantry'
                     when ${storageFor(group, "pantry", 1) === "fridge"} then 'fridge' else storage end,
      est_use_by = (coalesce(${q.purchased_at}::date, current_date) + ${days}::int)
    where id = ${q.item_id}`;
  await sql`update questions set answered_at = now(), answer = ${group} where id = ${q.id}`;
  await sql`
    insert into product_dictionary (key, name, food_group, times_confirmed, source)
    values (${dictionaryKey(q.store ?? "", q.raw_text)}, ${q.name}, ${group}, 1, 'one_tap')
    on conflict (key) do update set
      food_group = excluded.food_group, times_confirmed = product_dictionary.times_confirmed + 1, updated_at = now()`;
  await logEvent(pid, "clarify_answered");
  return q.name as string;
}

export async function openOneTap(pid: string) {
  const [q] = await sql`
    select q.id, q.reason, i.name from questions q join items i on i.id = q.item_id
    where q.participant_id = ${pid} and q.kind = 'one_tap' and q.answered_at is null and not q.ignored
      and q.asked_at > now() - interval '48 hours'
    order by q.asked_at desc limit 1`;
  if (!q?.reason?.startsWith("{")) return null;
  const saved = JSON.parse(q.reason) as { question: string; options: { label: string; food_group: string }[] };
  return { id: q.id as string, name: q.name as string, ...saved };
}

export const labelSkipButton = (receiptId: string) => [[{ text: T.skip, callback_data: `r:skip:${receiptId}` }]];

export async function clearState(pid: string) {
  await sql`delete from conversation_state where participant_id = ${pid}`;
}

export function confirmButtons(receiptId: string) {
  return [[
    { text: T.looksRight, callback_data: `r:ok:${receiptId}` },
    { text: T.somethingsOff, callback_data: `r:off:${receiptId}` },
  ]];
}

// Items saved for a receipt, in the shape Claude returned them, so a
// correction can be compared with the earlier reading.
export async function itemsAsLines(receiptId: string): Promise<Line[]> {
  const rows = await sql`
    select raw_text, name, food_group, pack_count, price_eur, discount_eur, storage
    from items where receipt_id = ${receiptId}`;
  return rows.map((r) => ({
    raw_text: r.raw_text, name: r.name, food_group: r.food_group, pack_count: r.pack_count,
    price_eur: Number(r.price_eur), discount_eur: Number(r.discount_eur), storage: r.storage,
    confidence: 1, staple_kind: "", question: "", options: [],
  }));
}

// [Whole receipt] [One of two halves]; only the first while the other half is awaited.
export function halfButtons(receiptId: string, wholeOnly = false) {
  const whole = { text: T.wholeReceipt, callback_data: `h:whole:${receiptId}` };
  return wholeOnly ? [whole] : [whole, { text: T.oneOfTwo, callback_data: `h:half:${receiptId}` }];
}

// Pronto won't try this receipt again: say so honestly, and close it so nothing retries it.
export async function giveUpReceipt(p: { id: string; telegram_chat_id: number }, receiptId: string, reason: "too_long" | "last_try") {
  await logEvent(p.id, "error_unreadable", { reason });
  await sql`delete from receipts where id = ${receiptId}`;
  return sendMessage(p.telegram_chat_id, reason === "too_long" ? T.receiptTooLong : T.cantRead);
}

export async function processReceipt(
  p: { id: string; code: string; telegram_chat_id: number },
  receiptId: string,
  opts: { replaces?: string; correction?: string; secondTry?: boolean; loneHalf?: boolean; lastTry?: boolean } = {},
) {
  const chatId = p.telegram_chat_id;
  const [r] = await sql`select telegram_file_id from receipts where id = ${receiptId}`;
  const refs = decodeRefs(r?.telegram_file_id ?? null);
  if (!refs.length) return sendMessage(chatId, T.resend);

  const previous = opts.correction ? await itemsAsLines(receiptId) : undefined;
  const result = await readReceipt(
    p.id,
    refs,
    opts.correction && previous ? { previous, text: opts.correction } : undefined,
  );
  if (result.kind === "gone") {
    await logEvent(p.id, "error_unreadable", { reason: "file_gone" });
    return sendMessage(chatId, T.resend);
  }
  // A correction that couldn't be read: the list they had stays, and nothing tries again.
  if (opts.correction && (result.kind === "failed" || result.kind === "too_long")) {
    await logEvent(p.id, "error_service");
    return sendMessage(chatId, T.rereadFailed);
  }
  // The answer was cut off: trying the same again won't help, so say so and close it.
  if (result.kind === "too_long") return giveUpReceipt(p, receiptId, "too_long");
  if (result.kind === "failed") {
    if (opts.lastTry) return giveUpReceipt(p, receiptId, "last_try");
    // Left as "received": the background job tries once more.
    await logEvent(p.id, "error_service");
    return sendMessage(chatId, T.serviceProblem);
  }
  const x = result.extraction;
  if (!x.is_receipt) {
    await logEvent(p.id, "error_not_receipt");
    await sql`delete from receipts where id = ${receiptId}`;
    // A photo of a rash or of medicine: the fixed health reply, never a guess.
    if (x.health_photo || x.photo_kind === "health") return sendMessage(chatId, T.healthConcern);
    // A food label with a date, sent at any time: that food's date is updated.
    if (x.photo_kind === "food_label" && refs[0]) {
      const r = await applyLabelDates(p, refs[0], null);
      return sendMessage(chatId, r?.lines.length ? r.lines.join("\n") : T.labelNotMatched, r?.ask.length ? r.ask : undefined, true);
    }
    // A restaurant or utility bill is clearly read, just not groceries: say so
    // instead of asking for a clearer photo (month-1 personas).
    if (x.photo_kind === "other_bill") return sendMessage(chatId, T.notGroceryBill);
    return sendMessage(chatId, T.notReceipt);
  }

  // Nothing readable on it: never "Done. I found 0 items". A photo gets one
  // request for a sharper copy (as for a total that doesn't add up); after
  // that, or for a file, Pronto says it can't read it and adds nothing.
  const singlePhoto = refs.length === 1 && refs[0].kind === "photo";
  if (!x.lines.some((l) => (l.price_eur ?? 0) > 0)) {
    await logEvent(p.id, "error_unreadable", { reason: "nothing_read" });
    if (singlePhoto && !opts.secondTry && !opts.lastTry && !opts.correction) {
      await setState(p.id, "resend", receiptId);
      return sendMessage(chatId, T.uncertain);
    }
    await sql`delete from receipts where id = ${receiptId}`;
    return sendMessage(chatId, T.cantRead);
  }

  // Items but no total: probably the top half of a long receipt. Ask before
  // saving anything; the other half is then read together with it.
  if (!(x.total_eur > 0) && singlePhoto && !opts.secondTry && !opts.correction) {
    await setState(p.id, "half_or_whole", receiptId);
    await logEvent(p.id, "half_asked", { reason: "no_total" });
    return sendMessage(chatId, T.halfOrWhole, [halfButtons(receiptId)]);
  }

  const saved = await saveReading(p.id, receiptId, x);
  // Their own food is in: the example foods go, before anything compares the two.
  if (saved.foodCount > 0) await clearExamples(p.id).catch((e) => logError("clear examples", e));
  // A rebuy: how long the last pack lasted, and a nearly finished one leaves the list.
  const newIds = (await sql`select id from items where receipt_id = ${receiptId}`).map((r) => r.id as string);
  await rebought(p.id, newIds).catch((e) => logError("rebuy", e));
  // New shopping: last night's list no longer counts, the next dishes are worked out from scratch (night.ts).
  await sql`delete from prepared_dishes where participant_id = ${p.id}`.catch((e) => logError("night list", e));
  await logEvent(p.id, "extraction_done", { lines: x.lines.length });
  await logEvent(p.id, saved.totalOk ? "total_check_pass" : "total_check_fail");
  if (opts.replaces) await sql`delete from receipts where id = ${opts.replaces}`;

  let unchanged = false;
  if (opts.correction && previous) {
    const changes = changedFields(previous, x.lines);
    unchanged = changes === "no fields changed";
    await sql`
      insert into review_queue (kind, participant_id, receipt_id, note)
      values ('correction', ${p.id}, ${receiptId}, ${changes})`;
    await logEvent(p.id, "correction_text", { receipt: receiptId, unchanged });
  }
  // "Thanks, I've fixed it" only when something changed.
  if (opts.correction && unchanged) {
    await releaseHeld(receiptId);
    return sendMessage(chatId, T.correctionNoChange);
  }

  if (saved.lowConfidence > 0) {
    await sql`
      insert into review_queue (kind, participant_id, receipt_id, note)
      values ('low_confidence', ${p.id}, ${receiptId}, ${`${saved.lowConfidence} items below 0.8`})`;
  }

  // The same receipt sent again: ask before adding everything twice.
  if (!opts.correction) {
    const dup = await findDuplicate(receiptId);
    if (dup) {
      // Held back from the fridge and meal ideas until answered.
      await sql`update receipts set status = 'needs_review' where id = ${receiptId}`;
      await logEvent(p.id, "duplicate_receipt_detected");
      return sendMessage(chatId, T.duplicateAsk(saved.store, saved.total.toFixed(2)), [[
        { text: T.sameReceipt, callback_data: `d:same:${receiptId}` },
        { text: T.newReceipt, callback_data: `d:new:${receiptId}` },
      ]]);
    }
  }

  return continueAfterReading(p, receiptId, refs, saved, opts);
}

// A receipt counts as already sent if it has the same shop and total, and
// either the same printed date or, when a date couldn't be read, it arrived
// within 7 days of the earlier one.
async function findDuplicate(receiptId: string): Promise<string | null> {
  return (await findDuplicates(receiptId))[0] ?? null;
}

async function findDuplicates(receiptId: string): Promise<string[]> {
  const rows = await sql`
    select r2.id from receipts r1
    join receipts r2 on r2.participant_id = r1.participant_id and r2.id <> r1.id
    where r1.id = ${receiptId} and r1.total_eur > 0
      and lower(r2.store) = lower(r1.store) and r2.total_eur = r1.total_eur
      and r2.status in ('read', 'tentative', 'needs_review', 'confirmed')
      and (
        (r1.purchase_date_printed and r2.purchase_date_printed and r1.purchased_at::date = r2.purchased_at::date)
        or ((not r1.purchase_date_printed or not r2.purchase_date_printed)
            and abs(extract(epoch from r1.received_at - r2.received_at)) < 7 * 86400)
      )`;
  return rows.map((r) => r.id);
}

// "Same receipt": keep one copy. The better reading is kept (one that adds
// up beats one that doesn't); otherwise the earlier one.
// Keeps the single best copy among this receipt and all its earlier copies:
// one that adds up first, then one already confirmed, then the earliest.
// Returns whether the new copy is the one kept.
export async function keepOneCopy(receiptId: string): Promise<"new" | "old" | null> {
  const dups = await findDuplicates(receiptId);
  if (!dups.length) {
    await releaseHeld(receiptId);
    return null;
  }
  const copies = await sql`
    select id, total_check, status, received_at from receipts where id = any(${[receiptId, ...dups]}::uuid[])
    order by total_check desc, (status = 'confirmed') desc, received_at asc`;
  const keep = copies[0].id;
  await sql`delete from receipts where id = any(${copies.slice(1).map((c) => c.id)}::uuid[])`;
  await releaseHeld(keep);
  return keep === receiptId ? "new" : "old";
}

// A receipt held back while "Same receipt?" was open goes back to read, or
// tentative if it doesn't add up within the small-difference limit.
async function releaseHeld(receiptId: string) {
  await sql`
    update receipts set status = case
      when abs(lines_total_eur - discounts_eur - total_eur)
           <= greatest(0.02, (select total_tolerance_eur from settings)) then 'read'
      else 'tentative' end
    where id = ${receiptId} and status = 'needs_review'`;
}

// The confirmation step for a receipt already saved, rebuilt from the
// database (used after "It's a new one").
export async function continueSaved(p: { id: string; code: string; telegram_chat_id: number }, receiptId: string) {
  await releaseHeld(receiptId);
  const [r] = await sql`select * from receipts where id = ${receiptId}`;
  if (!r) return;
  const items = await sql`select * from items where receipt_id = ${receiptId}`;
  const known = new Set(
    (await sql`select key from product_dictionary where key = any(${items.map((i) => dictionaryKey(r.store ?? "", i.raw_text ?? ""))})`)
      .map((k) => k.key),
  );
  const difference = Number(r.lines_total_eur) - Number(r.discounts_eur) - Number(r.total_eur);
  const saved: Saved = {
    foodCount: items.reduce((s, i) => s + (i.pack_count ?? 1), 0),
    store: r.store,
    total: Number(r.total_eur),
    totalOk: r.total_check,
    totalAcceptable: r.status !== "tentative",
    difference: Math.round(difference * 100) / 100,
    lowConfidence: items.filter((i) => Number(i.confidence) < 0.8).length,
    useFirst: items.filter((i) => !i.is_staple && (SHELF_DAYS[i.food_group] ?? 3) <= 2).map((i) => i.name),
    hasFresh: items.some((i) => ["fresh_pasta", "chilled_ready", "steam_veg", "fruit_veg_hardy", "dairy"].includes(i.food_group)),
    hasPantry: items.some((i) => ["pantry", "drink"].includes(i.food_group)),
    highRiskNeedingLabel: items.some(
      (i) => ["raw_meat", "fresh_pasta"].includes(i.food_group) && !known.has(dictionaryKey(r.store ?? "", i.raw_text ?? "")),
    ),
    oneTap: null,
  };
  return continueAfterReading(p, receiptId, decodeRefs(r.telegram_file_id), saved, {});
}

async function continueAfterReading(
  p: { id: string; code: string; telegram_chat_id: number },
  receiptId: string,
  refs: FileRef[],
  saved: Saved,
  opts: { correction?: string; secondTry?: boolean; loneHalf?: boolean },
) {
  const chatId = p.telegram_chat_id;

  // Half a receipt read on its own (the other half never came): there is no
  // total to check against, so no "doesn't add up" and nothing for Martin.
  if (opts.loneHalf && !(saved.total > 0)) {
    await logEvent(p.id, "lone_half_read");
    await sendMessage(chatId, T.loneHalf);
    await sendMessage(chatId, confirmationText(saved), confirmButtons(receiptId), true);
    await askQuestions(p.id, chatId, receiptId, saved);
    return;
  }

  // A single photo that doesn't add up, or is hard to read: ask once for a
  // file or two photos. On the second try the reading goes to Martin instead.
  // Only a normal Telegram photo can be improved on: Telegram shrinks it.
  // A file is already the best copy the person has, so it is never asked for again.
  const singlePhoto = refs.length === 1 && refs[0].kind === "photo";
  // Unsure meanings (an unclear abbreviation) can't be fixed by a sharper
  // photo, so only a total that doesn't add up counts here; unsure items go
  // to the review queue instead.
  const uncertain = !saved.totalAcceptable;
  if (singlePhoto && uncertain && !opts.correction && !opts.secondTry) {
    await setState(p.id, "resend", receiptId);
    return sendMessage(chatId, T.uncertain);
  }

  // A small gap (a misread digit, not a missing product) is accepted: the
  // person sees a normal list, and Martin finds the gap in the review queue.
  if (!saved.totalOk && saved.totalAcceptable) {
    await sql`
      insert into review_queue (kind, participant_id, receipt_id, note)
      values ('total_mismatch', ${p.id}, ${receiptId}, ${`small difference accepted: €${saved.difference.toFixed(2)}`})`;
    await logEvent(p.id, "total_small_difference");
  }

  if (!saved.totalAcceptable) {
    await sql`
      insert into review_queue (kind, participant_id, receipt_id, note)
      values ('total_mismatch', ${p.id}, ${receiptId}, ${`total check failed: €${saved.difference.toFixed(2)}`})`;
    await logEvent(p.id, "error_total_mismatch");
    const [rec] = await sql`select lines_total_eur, discounts_eur, total_eur from receipts where id = ${receiptId}`;
    await tellOwner(T.ownerTotalMismatch(
      p.code, Number(rec.lines_total_eur).toFixed(2), Number(rec.discounts_eur).toFixed(2), Number(rec.total_eur).toFixed(2),
    ));
    // The tentative list is still shown, so the person can use it meanwhile.
    await sendMessage(chatId, T.totalMismatch);
    return sendMessage(chatId, confirmationText(saved), confirmButtons(receiptId), true);
  }

  const text = confirmationText(saved);
  await sendMessage(chatId, opts.correction ? `${T.fixed}\n\n${text}` : text, confirmButtons(receiptId), true);
  if (!opts.correction) {
    const asked = await askQuestions(p.id, chatId, receiptId, saved);
    // "Freeze any of it?" only fits when fewer than 2 prompts went out.
    if (asked < 2) await offerFreeze(p.id, chatId);
  }
}

// At most 2 prompts per receipt, ranked by risk: the label photo first,
// then one one-tap clarification. Returns how many were asked.
async function askQuestions(pid: string, chatId: number, receiptId: string, s: Saved): Promise<number> {
  let asked = 0;
  // The label photo: asked at most once a week, and no more once someone has
  // skipped or ignored it twice and never sent one (they've told us the
  // answer). Cautious dates are used instead (resilience plan, message budget).
  const [lp] = await sql`
    select
      exists(select 1 from events where participant_id = ${pid} and event = 'photo_requested' and at > now() - interval '7 days') as recent,
      (select count(*)::int from events where participant_id = ${pid} and event in ('photo_skipped', 'photo_ignored')) as declined,
      exists(select 1 from events where participant_id = ${pid} and event = 'photo_received') as sent,
      (select count(*)::int from receipts where participant_id = ${pid}) as receipts`;
  // Asked on someone's first 2 receipts; after that only for people who have sent a label before.
  const labelOk = !lp.recent && (lp.sent || (lp.declined < 2 && lp.receipts <= 2));
  if (s.highRiskNeedingLabel && labelOk) {
    await sql`
      insert into questions (participant_id, receipt_id, kind, reason)
      values (${pid}, ${receiptId}, 'label_photo', 'raw meat or fresh pasta, no pack date')`;
    await setState(pid, "label_photo", receiptId);
    await logEvent(pid, "photo_requested");
    await sendMessage(chatId, T.labelPhoto, labelSkipButton(receiptId));
    asked++;
  }
  if (s.oneTap) {
    const [q] = await sql`
      insert into questions (participant_id, receipt_id, item_id, kind, reason)
      values (${pid}, ${receiptId}, ${s.oneTap.itemId}, 'one_tap',
        ${JSON.stringify({ question: s.oneTap.question, options: s.oneTap.options })})
      returning id`;
    await logEvent(pid, "clarify_asked");
    await sendMessage(chatId, s.oneTap.question, [
      s.oneTap.options.map((o) => ({ text: o.label, callback_data: `q:${q.id}:${o.food_group}` })),
    ]);
    asked++;
  }
  return asked;
}
