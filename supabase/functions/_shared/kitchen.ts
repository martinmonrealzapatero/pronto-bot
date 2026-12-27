// Kitchen changes by tap in the app (engagement review, 12 November).
// Before, each tap was turned into a sentence ("finished the milk") and sent
// through the message router: one AI call per tap, a wait of a few seconds,
// and a chance of being misread. A tap already says exactly which pack and
// what happened, so this is done in code: instant, free, and never wrong
// about which food was meant.
//
// "Threw it away" is kept apart from "Finished", so the weekly numbers never
// count binned food as used. Only the item and its food group are logged.
import { sql } from "./db.ts";
import { Keyboard, sendMessage } from "./telegram.ts";
import { logEvent } from "./events.ts";
import { byWhen, shortName } from "./fridge-view.ts";
import { moveOpenedToFridge } from "./opened.ts";
import { shortenOnOpen } from "./shelf-life.ts";
import { rememberItems } from "./recent.ts";
import { freezerTap } from "./freezer.ts";
import { stockAnswer } from "./stock.ts";
import { T } from "./texts.ts";

export const KITCHEN_CHANGES = ["finished", "binned", "low", "opened", "froze", "took_out", "still_have", "unopened", "unfroze"] as const;
export type KitchenChange = (typeof KITCHEN_CHANGES)[number];

// What each change is allowed on. Used by the app function before anything
// is touched, and tested on its own.
export function changeAllowed(change: string, item: { status: string; storage: string }): change is KitchenChange {
  if (!(KITCHEN_CHANGES as readonly string[]).includes(change) || item.status === "gone") return false;
  if (change === "took_out" || change === "unfroze") return item.storage === "freezer";
  // A second tap on Opened takes it back (Martin, 26 Dec).
  if (change === "unopened") return item.storage !== "freezer" && (item.status === "partly" || item.status === "low");
  if (change === "froze" || change === "opened") return item.storage !== "freezer";
  return true;
}

// The statuses a food can go back to with [Undo].
const BACK_TO = ["full", "partly", "low", "may_have"];
const undoButton = (id: string, prev: string): Keyboard => [[{ text: T.undo, callback_data: `ku:${id}:${prev}` }]];

type P = { id: string; time_zone?: string | null };

export async function kitchenChange(p: P, chatId: number, itemId: string, change: string) {
  const [it] = await sql`
    select id, name, status, storage, food_group, est_use_by, pack_count,
      est_use_by < (now() at time zone ${p.time_zone ?? "Europe/Rome"})::date as past
    from items where id = ${itemId} and participant_id = ${p.id}`;
  if (!it || !changeAllowed(change, it as any)) return;
  const name = shortName(it.name).toLowerCase();
  const tz = p.time_zone ?? "Europe/Rome";
  await logEvent(p.id, "kitchen_item", { change });

  // Several packs of the same food (a "×2" line): finishing one finishes one
  // pack, not all of them (docs/plans/idea-misses-plan.md, small fixes).
  if (change === "finished" && (it.pack_count ?? 1) > 1) {
    await sql`update items set pack_count = pack_count - 1, checked_at = now() where id = ${it.id} and participant_id = ${p.id}`;
    return sendMessage(chatId, T.onePackGone(name, it.pack_count - 1), undoButton(it.id, "pack"));
  }
  if (change === "finished" || change === "binned") {
    await rememberItems(p.id, [it.id], { [it.id]: it.status }, "marked as finished");
    await sql`update items set status = 'gone', used_at = now() where id = ${it.id} and participant_id = ${p.id}`;
    if (change === "binned") await logEvent(p.id, "item_binned", { item: it.id, group: it.food_group });
    return sendMessage(chatId, change === "binned" ? T.binned(name) : T.fridgeMarked(name), undoButton(it.id, it.status));
  }
  if (change === "low") {
    await rememberItems(p.id, [it.id], { [it.id]: it.status }, "marked as running low");
    await sql`update items set status = 'low', opened_at = coalesce(opened_at, now()) where id = ${it.id} and participant_id = ${p.id}`;
    await moveOpenedToFridge([it.id]);
    // Running low means it's open, so the opened date applies too (26 Dec).
    await shortenOnOpen([it.id]);
    return sendMessage(chatId, T.fridgeLow(name));
  }
  if (change === "opened") {
    // Kept so a second tap can put it back exactly as it was (no text, only the food's own state).
    const [was] = await sql`select est_use_by::text as use_by, storage, food_group, shelf_life_source as source from items where id = ${it.id}`;
    await sql`update items set status = 'partly', opened_at = coalesce(opened_at, now()), checked_at = now()
      where id = ${it.id} and participant_id = ${p.id} and status = 'full'`;
    const moved = await moveOpenedToFridge([it.id]);
    await shortenOnOpen([it.id]);
    const [now] = await sql`select est_use_by::text as use_by from items where id = ${it.id}`;
    await logEvent(p.id, "opened_tap", { item: it.id, prev: was, to: now?.use_by ?? null } as any);
    await rememberItems(p.id, [it.id]);
    if (!moved.length) return sendMessage(chatId, T.openedNoted(name));
    const [r] = await sql`select est_use_by from items where id = ${it.id}`;
    return sendMessage(chatId, T.openedToFridge(name, byWhen(r.est_use_by, tz)));
  }
  // Opened by mistake: not opened again. Its date and place come back too,
  // unless the person has set another date since.
  if (change === "unopened") {
    const [ev] = await sql`
      select props from events where participant_id = ${p.id} and event = 'opened_tap' and props->>'item' = ${it.id}
      order by at desc limit 1`;
    await sql`update items set status = 'full', opened_at = null, est_left = null, checked_at = now()
      where id = ${it.id} and participant_id = ${p.id}`;
    const prev = ev?.props?.prev;
    if (prev) {
      await sql`update items set est_use_by = ${prev.use_by ?? null}, storage = ${prev.storage}, food_group = ${prev.food_group}, shelf_life_source = ${prev.source ?? null}
        where id = ${it.id} and participant_id = ${p.id} and est_use_by is not distinct from ${ev.props.to ?? null}::date`;
    }
    return sendMessage(chatId, T.notOpened(name));
  }
  // Frozen by mistake: back where it was. Freezing never changes the date.
  if (change === "unfroze") {
    const [ev] = await sql`
      select props from events where participant_id = ${p.id} and event = 'items_discussed' and props->>'action' = 'frozen' and props->'prev' ? ${it.id}
      order by at desc limit 1`;
    const back = ev?.props?.prev?.[it.id];
    await sql`update items set storage = ${back && back !== "freezer" ? back : "fridge"}, frozen_at = null
      where id = ${it.id} and participant_id = ${p.id}`;
    await logEvent(p.id, "freeze_undone", { items: 1 });
    return sendMessage(chatId, T.unfrozen(name));
  }
  // Freezing and defrosting keep their own rules and wording (freezer.ts).
  if (change === "froze") return freezerTap(p, chatId, `fz:f:${it.id}`);
  if (change === "took_out") return freezerTap(p, chatId, `fz:t:${it.id}`);
  // "Still have it": Pronto is now sure it's there. If its date has passed,
  // that is said plainly, with the usual caution.
  const r = await stockAnswer(p.id, `sk:y:${it.id}`);
  if (!r) return;
  // Past its estimated date but low risk (bread, hard cheese, sturdy fruit and
  // veg), and the date was Pronto's guess, not the label: usable for 2 more
  // days, so it can come back into ideas. Raw meat and fish, fresh pasta,
  // ready meals and soft dairy stay out (resilience plan, M8).
  if (it.past && await keepLowRisk(it.id, tz)) return sendMessage(chatId, T.leftKept(r.name));
  return sendMessage(chatId, it.past && !["pantry", "drink"].includes(it.food_group) ? T.keptPastDate(r.name) : T.leftKept(r.name));
}

// Past its estimated date but low risk (bread, hard cheese, sturdy fruit and
// veg) and the date was Pronto's guess, not the label: 2 more days. Used by
// "still have it" here and by the quick swipe in the app.
export async function keepLowRisk(itemId: string, tz: string): Promise<boolean> {
  const [row] = await sql`select shelf_life_source, name, food_group from items where id = ${itemId}`;
  if (!row) return false;
  const lowRisk = ["bread", "fruit_veg_hardy"].includes(row.food_group) ||
    (row.food_group === "dairy" && /parmesan|parmigiano|grana|pecorino|hard cheese|cheddar|emmental/i.test(row.name ?? ""));
  if (!lowRisk || ["pack_date", "date_asked"].includes(row.shelf_life_source)) return false;
  // Never one 5 or more days past: it was folded under "Probably gone", and stays out of dinners.
  const [row2] = await sql`update items set est_use_by = (now() at time zone ${tz})::date + 2 where id = ${itemId} and est_use_by < (now() at time zone ${tz})::date
    and est_use_by > (now() at time zone ${tz})::date - 5 returning id`;
  return !!row2;
}

// [Undo] under "marked as gone": back to what it was, within 30 minutes.
// After that the list may have moved on (ideas sent, a new receipt), so it
// says so instead of guessing.
export async function kitchenUndo(p: P, chatId: number, data: string) {
  const [, itemId, prev] = data.split(":");
  if (prev === "pack") {
    const [it] = await sql`update items set pack_count = pack_count + 1 where id = ${itemId} and participant_id = ${p.id} and status <> 'gone' returning name`;
    if (!it) return sendMessage(chatId, T.undoTooLate);
    await logEvent(p.id, "kitchen_item", { change: "undo" });
    return sendMessage(chatId, T.undone(shortName(it.name).toLowerCase()));
  }
  if (!BACK_TO.includes(prev)) return;
  const [it] = await sql`
    update items set status = ${prev}, used_at = null
    where id = ${itemId} and participant_id = ${p.id} and status = 'gone' and used_at > now() - interval '30 minutes'
    returning id, name`;
  if (!it) return sendMessage(chatId, T.undoTooLate);
  await sql`delete from events where participant_id = ${p.id} and event = 'item_binned' and props->>'item' = ${it.id}`;
  await logEvent(p.id, "kitchen_item", { change: "undo" });
  return sendMessage(chatId, T.undone(shortName(it.name).toLowerCase()));
}
