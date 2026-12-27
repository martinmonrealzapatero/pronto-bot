// Everything Pronto does with a Telegram update: sign-up and setup (step 2),
// receipts (step 3), ideas, free text and buttons. Used by the webhook
// (index.ts) and by the test simulator (simulate/index.ts).
// Message text is never stored or logged: typed answers are read in memory,
// turned into a category or setting, and dropped.
import { dateAnswer } from "../_shared/date-ask.ts";
import { lockSql, sql } from "../_shared/db.ts";
import { isAppChat, withPush } from "../_shared/app-channel.ts";
import { lunchCheckTap } from "../_shared/lunch-check.ts";
import { finishReport, reportTap } from "../_shared/report.ts";
import { stockAnswer, stockButtons, stockQuestion, updateList } from "../_shared/stock.ts";
import { answerCallback, editKeyboard, editMessage, escapeHtml, Keyboard, sendMessage, sendWithMenu, tellOwner } from "../_shared/telegram.ts";
import {
  confirmCooked, ideasTap, moreIdeas, recipeAgain, recipeNotSent, sendRecipe, showIdeasAgain, thinkWiderButtons,
  sendIdeas,
} from "../_shared/meals.ts";
import { zoneForPlace } from "../_shared/time.ts";
import { dietConfirm } from "../_shared/diet-change.ts";
import { defrostTap, freezeOfferTap, freezerTap } from "../_shared/freezer.ts";
import { isOwner, isPaused, ownerCommand } from "../_shared/owner.ts";
import { cookedOtherAnswer, cookedOtherConfirmed, cookedOtherCorrection, cookedOtherPicked } from "../_shared/cooked-other.ts";
import { logError } from "../_shared/log.ts";
import { logEvent } from "../_shared/events.ts";
import { answeredRow, checkAnswer, clearAskKeyboard, clearFresh, confirmGone, missingKeyboard, quickCheck, undoClear, undoClearKeyboard } from "../_shared/belief.ts";
import { newCode, sendWelcome } from "../_shared/participants.ts";
import { addExclusions, Kind, shownByKind, typedAnswers } from "../_shared/exclusions.ts";
import { askJson, models } from "../_shared/claude.ts";
import { T } from "../_shared/texts.ts";
import {
  decodeRefs, dictionaryKey, encodeRefs, FileRef, FOOD_GROUPS,
  SHELF_DAYS as SHELF_DAYS_BY_GROUP,
} from "../_shared/receipts.ts";
import {
  applyLabelDates, applyOneTap, clearState, labelOddTap, continueSaved, halfButtons, keepOneCopy, labelSkipButton, processReceipt, setState,
} from "../_shared/receipt-flow.ts";
import { FRIDGE_TABS, fridgePage, shortName } from "../_shared/fridge-view.ts";
import { applyCount, applySetting, breakfastKeyboard, feedbackTap, leftCheck, leftTap, fridgeTap, handleCommand, handleFreeText, otherRequest, leaveNow, pauseNow, sendHelp } from "../_shared/free-text.ts";
import { reviveTap } from "../_shared/history.ts";
import { lowFridgeTap, silenceTap } from "../_shared/quiet.ts";
import { weeklyTap } from "../_shared/weekly.ts";
import { emailTap } from "../_shared/weekly-email.ts";
import { kitchenChange, kitchenUndo } from "../_shared/kitchen.ts";

const OWNER_ID = Deno.env.get("OWNER_TELEGRAM_ID") ?? "";
const CODE_DAYS = 7;

// One person's messages and taps are handled in the order they arrive. Two
// quick messages ("finished the rocket", "and the clementines too") were
// handled side by side, so the second couldn't see the first. Within one
// running copy a chain per person keeps the order; across copies a database
// lock per person does (released when the work ends, or if the copy stops).
const chains = new Map<number, Promise<unknown>>();

export function handleUpdate(update: any): Promise<unknown> {
  const uid = Number(update?.message?.from?.id ?? update?.callback_query?.from?.id ?? 0);
  if (!uid) return handleOne(update);
  const next = (chains.get(uid) ?? Promise.resolve()).catch(() => {}).then(() => inTurn(uid, () => handleOne(update)));
  chains.set(uid, next);
  next.finally(() => chains.get(uid) === next && chains.delete(uid)).catch(() => {});
  return next;
}

async function inTurn<T>(uid: number, work: () => Promise<T>): Promise<T> {
  await lockSql`select pg_advisory_lock(${uid}::bigint)`;
  try {
    return await work();
  } finally {
    await lockSql`select pg_advisory_unlock(${uid}::bigint)`.catch(() => {});
  }
}

async function handleOne(update: any) {
  if (typeof update?.update_id !== "number") return;

  // Telegram may send the same update twice; handle each one only once.
  const fresh = await sql`
    insert into processed_updates (telegram_update_id)
    values (${update.update_id})
    on conflict do nothing
    returning telegram_update_id`;
  if (fresh.length === 0) return;

  if (update.callback_query) return handleCallback(update.callback_query);
  if (update.message) return handleMessage(update.message);
}

// ---------------------------------------------------------------------------
// Messages

async function handleMessage(msg: any) {
  if (!msg?.from || msg.chat?.type !== "private") return;
  const fromId = String(msg.from.id);
  const chatId: number = msg.chat.id;
  const text: string = (msg.text ?? "").trim();

  // Before OWNER_TELEGRAM_ID is set, /myid tells the sender their own ID.
  if (!OWNER_ID) {
    if (text === "/myid") await sendMessage(chatId, `Your Telegram ID is ${fromId}`);
    return;
  }

  // Martin's own tools (/pausebot, /export CODE, …), then the pause switch.
  if (isOwner(fromId) && text.startsWith("/") && await ownerCommand(text, chatId)) return;
  if (!isOwner(fromId) && await isPaused()) return pausedReply(msg.from.id, chatId);

  if (text.startsWith("/start")) return handleStart(msg.from, chatId);

  // No code, no processing.
  const p = await participantByTelegram(msg.from.id);
  if (!p) return;
  await sql`update participants set last_seen_at = now() where id = ${p.id}`;

  const [state] = await sql`
    select waiting_for, related_receipt_id from conversation_state
    where participant_id = ${p.id} and expires_at > now()`;

  if (state && text) {
    // What went wrong, after "⚠️ Report a problem": goes to Martin as it is.
    if (state.waiting_for === "report") return finishReport(p, chatId, msg);
    // "Cancel" typed while an allergy or diet change waits for [Save].
    if (state.waiting_for.startsWith("diet_confirm:") && /^(no,? )?(cancel|annulla)( that| it| this)?[.!]*$/i.test(text)) {
      return sendMessage(chatId, await dietConfirm(p.id, "no:latest"), undefined, true);
    }
    if (state.waiting_for === "city") return answerCity(p, chatId, text);
    if (state.waiting_for === "breakfast_other") return answerBreakfastOther(p, chatId, text);
    // Setup's allergy question must be answered before any ideas.
    if (state.waiting_for.startsWith("exclusions:") && /\b(ideas?|recipes?|cook|dinner|lunch|tonight|idee|cena|pranzo)\b/i.test(text) && text.length < 60) {
      return sendMessage(chatId, T.answerFirst);
    }
    if (state.waiting_for.startsWith("exclusions:")) {
      const [, kind, group] = state.waiting_for.split(":");
      if (kind === "allergy" || kind === "diet") return answerExclusions(p, chatId, kind, text, group);
    }
    // The correction is passed to Claude for one re-read and never saved.
    // A message that is clearly another request is handled as that request.
    const asked = { correction: T.offPrompt, cooked_other: T.whatDidYouMake, lunch_check: T.lunchCheck }[state.waiting_for as string]
      ?? (state.waiting_for.startsWith("cooked_fix:") ? T.whatToChange : null);
    const foodsAreAnswers = state.waiting_for.startsWith("cooked_fix:") || state.waiting_for === "correction";
    if (asked && p.status === "approved" && await otherRequest(p, chatId, asked, text, foodsAreAnswers)) {
      await clearState(p.id);
      return;
    }
    if (state.waiting_for === "correction" && p.status === "approved") {
      await clearState(p.id);
      return processReceipt(p, state.related_receipt_id, { correction: text });
    }
    // The answer to "Did you have lunch at home today?": a meal, as above.
    if (state.waiting_for === "lunch_check" && p.status === "approved") {
      await clearState(p.id);
      return cookedOtherAnswer(p.id, chatId, `Lunch: ${text}`, 1);
    }
    // "What did you make?" and "What should I change?" (scripts 7).
    if (state.waiting_for === "cooked_other" && p.status === "approved") {
      await clearState(p.id);
      return cookedOtherAnswer(p.id, chatId, text, p.default_servings ?? 1);
    }
    if (state.waiting_for.startsWith("cooked_fix:") && p.status === "approved") {
      await clearState(p.id);
      return cookedOtherCorrection(p.id, chatId, state.waiting_for.slice("cooked_fix:".length), text);
    }
    if ((state.waiting_for === "half_or_whole" || state.waiting_for === "half") && p.status === "approved") {
      return answerHalfText(p, chatId, state.waiting_for, state.related_receipt_id, text);
    }
  }

  // Receipts: approved people only.
  const ref = fileRefOf(msg);
  if (ref) {
    if (p.status === "approved") return receiveFile(p, chatId, ref, state);
    if (p.status === "form_received") return sendMessage(chatId, T.waitingApprovalReceipt);
    return;
  }
  // Voice notes, stickers, locations, contacts, other files: say what works.
  // Nothing from them is read or kept.
  if (!text) {
    if (p.status === "approved") return sendMessage(chatId, T.onlyReceiptsAndText);
    if (p.status === "form_received") return sendMessage(chatId, T.waitingApproval);
    return;
  }

  // Mid-setup, a typed message answers the setup: at the breakfast question
  // it is the "Something else" answer; otherwise the current question comes again.
  if (p.status === "approved" && !text.startsWith("/") && !(await hasEvent(p.id, "menu_set")) && !(await hasEvent(p.id, "help_pinned"))) {
    const [s] = await sql`
      select p.time_zone, p.meal_slots, p.weekday_cook_minutes, h.participant_id as has_habits
      from participants p left join habits h on h.participant_id = p.id where p.id = ${p.id}`;
    if (s.time_zone && s.meal_slots && s.weekday_cook_minutes && !s.has_habits) {
      await sql`insert into habits (participant_id, breakfast_items) values (${p.id}, ${["other"]}) on conflict do nothing`;
      return answerBreakfastOther(p, chatId, text);
    }
    if (!s.time_zone || !s.meal_slots || !s.weekday_cook_minutes) return nextSetupStep(p.id, chatId);
  }

  // People approved before the bottom buttons existed get them, with the
  // pinned help message, once.
  if (p.status === "approved" && !(await hasEvent(p.id, "menu_set")) && !(await hasEvent(p.id, "help_pinned"))) {
    await sendHelp(p.id, chatId);
    if (/^[^a-z]*\/?help[^a-z]*$/i.test(text)) return; // they asked for help: already sent
  }

  // Shortcuts (/help, /fridge, /ideas, or just "help", "fridge", "ideas"):
  // handled in code, no AI call. Only short messages can be a shortcut.
  if (text && text.length <= 20 && (await handleCommand(p, chatId, text))) return;

  // Typed messages are understood only from people who have consented on
  // the form; someone with just a code is never sent to the AI.
  if (text && ["approved", "paused", "form_received", "waitlisted"].includes(p.status)) {
    const forwarded = !!(msg.forward_origin || msg.forward_from || msg.forward_sender_name || msg.forward_date);
    return handleFreeText(p, chatId, text, forwarded);
  }
}

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

// A normal photo (Telegram sends several sizes; the largest is last), or a
// PDF or image sent as a file.
function fileRefOf(msg: any): FileRef | null {
  if (msg.photo?.length) {
    return { fileId: msg.photo[msg.photo.length - 1].file_id, mime: "image/jpeg", kind: "photo" };
  }
  const d = msg.document;
  if (d && (d.mime_type === "application/pdf" || IMAGE_TYPES.includes(d.mime_type))) {
    return { fileId: d.file_id, mime: d.mime_type, kind: "file" };
  }
  return null;
}

async function receiveFile(p: any, chatId: number, ref: FileRef, state: any) {
  const waiting = state?.waiting_for;
  const related = state?.related_receipt_id;
  const isPhoto = ref.kind === "photo";

  // A new photo or file ends a pending correction.
  if (waiting === "correction") await clearState(p.id);

  // A photo of the labels for the meat and fresh pasta. If it turns out to
  // be a receipt, it is read as a new receipt instead.
  if (waiting === "label_photo" && ref.mime !== "application/pdf") {
    if (await answerLabelPhoto(p, chatId, related, ref)) return;
  }

  // A file while waiting about a photo replaces that photo.
  if ((waiting === "half" || waiting === "half_or_whole") && !isPhoto) {
    await clearState(p.id);
    await sql`delete from receipts where id = ${related}`;
  }

  // The second of two half photos (also when sent without tapping a button):
  // read both together.
  if ((waiting === "half" || waiting === "half_or_whole") && isPhoto) {
    await clearState(p.id);
    const [r] = await sql`select telegram_file_id from receipts where id = ${related}`;
    const refs = [...decodeRefs(r?.telegram_file_id ?? null), ref];
    await sql`update receipts set telegram_file_id = ${encodeRefs(refs)} where id = ${related}`;
    await sendMessage(chatId, T.gotIt);
    return processReceipt(p, related);
  }

  const receiptId = await newReceipt(p.id, ref);
  await logEvent(p.id, "receipt_received", { kind: isPhoto ? "photo" : "file" });

  // After "hard to read": a file replaces the earlier reading; for a photo,
  // ask whether it is the whole receipt or one of two halves. When nothing
  // at all could be read before, the new photo is simply read (second try).
  if (waiting === "resend") {
    await clearState(p.id);
    const [{ n }] = await sql`select count(*)::int as n from items where receipt_id = ${related}`;
    await sql`delete from receipts where id = ${related}`;
    if (isPhoto && n > 0) {
      await setState(p.id, "half_or_whole", receiptId);
      return sendMessage(chatId, T.halfOrWhole, [halfButtons(receiptId)]);
    }
    await sendMessage(chatId, T.gotIt);
    return processReceipt(p, receiptId, { secondTry: true });
  }

  await sendMessage(chatId, T.gotIt);
  return processReceipt(p, receiptId);
}

async function readAsWhole(p: any, chatId: number, receiptId: string) {
  await clearState(p.id);
  await sendMessage(chatId, T.gotIt);
  return processReceipt(p, receiptId, { secondTry: true });
}

async function expectOtherHalf(p: any, chatId: number, receiptId: string) {
  await setState(p.id, "half", receiptId);
  return sendMessage(chatId, T.firstHalf);
}

// A typed reply while the bot is waiting about a photo ("only one half",
// "that's all of it", "cancel"). Haiku sorts it into a category; the words
// are not kept.
async function answerHalfText(p: any, chatId: number, waiting: string, receiptId: string, text: string) {
  const { small } = await models();
  const answer = await askJson<{ meaning: string }>({
    purpose: "classify",
    model: small,
    system:
      'The user sent a photo of a supermarket receipt and was asked whether it is the whole receipt or one of two halves. Sort their reply: "whole" (the photo is the whole receipt, or there is only one photo), "half" (they will send another half), "cancel" (they want to drop it), or "unclear".',
    user: text,
    schema: {
      type: "object",
      properties: { meaning: { type: "string", enum: ["whole", "half", "cancel", "unclear"] } },
      required: ["meaning"],
      additionalProperties: false,
    },
    effort: "low",
    maxTokens: 500,
    participantId: p.id,
  }).catch((e) => {
    logError("half or whole", e);
    return null;
  });
  const meaning = answer?.meaning ?? "unclear";
  await logEvent(p.id, "receipt_reply", { meaning });

  if (meaning === "whole") return readAsWhole(p, chatId, receiptId);
  if (meaning === "half" && waiting === "half_or_whole") return expectOtherHalf(p, chatId, receiptId);
  if (meaning === "cancel") {
    await clearState(p.id);
    await sql`delete from receipts where id = ${receiptId}`;
    return sendMessage(chatId, T.receiptDropped);
  }
  return waiting === "half"
    ? sendMessage(chatId, T.waitingOtherHalf, [halfButtons(receiptId, true)])
    : sendMessage(chatId, T.halfOrWhole, [halfButtons(receiptId)]);
}

async function newReceipt(pid: string, ref: FileRef): Promise<string> {
  const [r] = await sql`
    insert into receipts (participant_id, status, telegram_file_id, file_ref_delete_at)
    values (${pid}, 'received', ${encodeRefs([ref])}, now() + interval '48 hours')
    returning id`;
  return r.id;
}

// Returns false if the photo is a receipt, not labels.
// A label photo while Pronto waits for the meat and fresh pasta labels. People
// often send one photo per pack, so Pronto keeps waiting until every food it
// asked about has a date from its label (or 48 hours pass, or they skip).
async function answerLabelPhoto(p: any, chatId: number, receiptId: string, ref: FileRef): Promise<boolean> {
  const askedFor = async () => await sql`
    select id, name from items
    where receipt_id = ${receiptId} and food_group in ('raw_meat', 'fresh_pasta') and status <> 'gone'
      and shelf_life_source not in ('pack_date', 'similar_label')`;
  const before = await askedFor();
  const result = await applyLabelDates(p, ref, before.map((i) => i.id));
  if (result?.isReceipt) {
    await clearState(p.id);
    await sql`
      update questions set ignored = true
      where receipt_id = ${receiptId} and kind = 'label_photo' and answered_at is null`;
    await logEvent(p.id, "photo_ignored");
    return false;
  }
  const lines = result?.lines ?? [];
  await logEvent(p.id, "photo_received", { dates: lines.length });
  const left = await askedFor();
  if (!left.length) {
    await clearState(p.id);
    await sql`
      update questions set answered_at = now(), answer = 'dates read'
      where receipt_id = ${receiptId} and kind = 'label_photo' and answered_at is null`;
  }
  const more = left.length ? T.labelMore(escapeHtml(left.map((i) => shortName(i.name).toLowerCase()).join(", "))) : "";
  const buttons = [...(result?.ask ?? []), ...(left.length ? labelSkipButton(receiptId) : [])];
  await sendMessage(chatId, [lines.length ? lines.join("\n") : T.labelNoDate, more].filter(Boolean).join("\n\n"),
    buttons.length ? buttons : undefined, true);
  return true;
}

async function handleStart(from: any, chatId: number) {
  const p = await participantByTelegram(from.id);

  if (!p) {
    const code = await newCode();
    const [created] = await sql`
      insert into participants
        (code, telegram_user_id, telegram_chat_id, telegram_username, status, code_expires_at, is_test)
      values
        (${code}, ${from.id}, ${chatId}, ${from.username ?? null}, 'code_issued',
         now() + ${`${CODE_DAYS} days`}::interval, ${String(from.id) === OWNER_ID})
      returning id`;
    await logEvent(created.id, "start");
    await logEvent(created.id, "code_issued");
    return sendWelcome(chatId, created.id, code);
  }

  await logEvent(p.id, "start");
  if (p.status !== "code_issued") return sendMessage(chatId, T.alreadySignedUp);

  // Pressing Start again resends the same link; an expired code is replaced quietly.
  let code = p.code;
  if (new Date(p.code_expires_at) < new Date()) {
    code = await newCode();
    await sql`
      update participants set code = ${code}, code_expires_at = now() + ${`${CODE_DAYS} days`}::interval
      where id = ${p.id}`;
    await logEvent(p.id, "code_issued");
  }
  return sendWelcome(chatId, p.id, code);
}

// ---------------------------------------------------------------------------
// Button taps

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// [Something's missing] under ideas: the foods those ideas use, one button each.
async function missingPicker(pid: string, chatId: number, suggestionId: string) {
  const k = await missingKeyboard(pid, suggestionId);
  return k ? sendMessage(chatId, T.missingAsk, k) : sendMessage(chatId, T.checkNothing);
}

async function handleCallback(cb: any) {
  await answerCallback(cb.id).catch(() => {});
  const data: string = cb.data ?? "";
  const chatId: number = cb.message?.chat?.id;
  const messageId: number = cb.message?.message_id;
  if (!chatId || !messageId) return;

  if (data.startsWith("o:")) {
    if (String(cb.from.id) !== OWNER_ID) return;
    return ownerDecision(data, chatId, messageId, cb.message.text ?? "");
  }

  if (!isOwner(cb.from.id) && await isPaused()) return pausedReply(cb.from.id, chatId);

  const p = await participantByTelegram(cb.from.id);
  if (!p) return;
  await sql`update participants set last_seen_at = now() where id = ${p.id}`;

  if (data === "nm" && p.status === "form_received") return notMe(p, chatId, messageId);
  if (data.startsWith("fb:") && p.status === "approved") return feedbackTap(p, chatId, messageId, data);
  if (data.startsWith("lf:") && p.status === "approved") return leftTap(p, chatId, messageId, data);
  // "Still got the mince?" [Some left] [Low] [Gone], and the [✏️ Update] list.
  if (data.startsWith("sk:") && p.status === "approved") {
    await editKeyboard(chatId, messageId, []);
    const r = await stockAnswer(p.id, data);
    if (r) await sendMessage(chatId, r.answer === "gone" ? T.fridgeMarked(r.name) : r.answer === "low" ? T.fridgeLow(r.name) : T.leftKept(r.name));
    return;
  }
  // "Not sure you still have…" rows, the quick check, [Something's missing]
  // and clearing old fresh food (belief.ts, docs/plans/resilience-plan.md).
  if (data === "qc:x") return;
  if (data === "qc:open" && p.status === "approved") {
    const q = await quickCheck(p.id);
    return sendMessage(chatId, q.text, q.keyboard.length ? q.keyboard : undefined);
  }
  if (data.startsWith("qc:") && p.status === "approved") {
    const r = await checkAnswer(p.id, data);
    const rows: Keyboard = cb.message?.reply_markup?.inline_keyboard ?? [];
    const label = r ? (r.have ? T.checkHave(cap(r.name)) : T.checkGone(cap(r.name))) : null;
    const next = rows.map((row) => row.some((b) => b.callback_data === data) && label ? answeredRow(label) : row);
    await editKeyboard(chatId, messageId, next);
    return;
  }
  if (data.startsWith("rm:g:") && p.status === "approved") {
    const itemId = data.slice(5);
    const [it] = await sql`select name from items where id = ${itemId} and participant_id = ${p.id}`;
    await confirmGone(p.id, itemId);
    await logEvent(p.id, "missing_marked");
    const rows: Keyboard = cb.message?.reply_markup?.inline_keyboard ?? [];
    const next = rows.map((row) => row.some((b) => b.callback_data === data) && it ? answeredRow(T.checkGone(cap(shortName(it.name).toLowerCase()))) : row);
    return editKeyboard(chatId, messageId, next);
  }
  if (data.startsWith("rm:d:") && p.status === "approved") {
    await editKeyboard(chatId, messageId, []);
    const [sg] = await sql`select slot from suggestions where id = ${data.slice(5)} and participant_id = ${p.id}`;
    return sendIdeas(p as any, (sg?.slot ?? "dinner") as any, {});
  }
  if (data.startsWith("rm:") && p.status === "approved") return missingPicker(p.id, chatId, data.slice(3));
  if (data.startsWith("bc:") && p.status === "approved") {
    const [, what, scope] = data.split(":");
    if (what === "all" || what === "old") {
      return sendMessage(chatId, what === "all" ? T.clearAsk : T.clearOldAsk, clearAskKeyboard(what));
    }
    await editKeyboard(chatId, messageId, []);
    if (what === "n") return sendMessage(chatId, T.clearKept);
    if (what === "u") return sendMessage(chatId, T.clearUndone(await undoClear(p.id)));
    if (what === "y") {
      const ids = await clearFresh(p.id, scope === "old");
      if (!ids.length) return sendMessage(chatId, T.clearNone);
      return sendMessage(chatId, T.clearDone(ids.length), undoClearKeyboard());
    }
    return;
  }
  // A tab on the fridge page: the same message shows the other page.
  if (data.startsWith("fp:") && p.status === "approved") {
    const tab = data.slice(3) as (typeof FRIDGE_TABS)[number];
    if (!FRIDGE_TABS.includes(tab)) return;
    const page = await fridgePage(p.id, p.time_zone ?? "Europe/Rome", tab);
    if (page) await editMessage(chatId, messageId, page.text, page.keyboard, true).catch(() => {}); // unchanged page: Telegram refuses
    return logEvent(p.id, "fridge_tab", { tab });
  }
  if (data === "su:list" && p.status === "approved") {
    const list = await updateList(p.id);
    return list.length ? sendMessage(chatId, T.updateWhich, list) : sendMessage(chatId, T.updateNothing);
  }
  if (data.startsWith("su:i:") && p.status === "approved") {
    const [it] = await sql`select id, name from items where id = ${data.slice(5)} and participant_id = ${p.id} and status <> 'gone'`;
    if (!it) return;
    const name = shortName(it.name).toLowerCase();
    return sendMessage(chatId, T.stillGot(name), stockButtons(it.id));
  }
  if (data === "rp:start") return reportTap(p.id, chatId, messageId);
  if (data.startsWith("ld:") && p.status === "approved") return labelOddTap(p.id, chatId, messageId, data, p.time_zone ?? "Europe/Rome");
  if (data.startsWith("lc:") && p.status === "approved") return lunchCheckTap(p.id, chatId, messageId, data);

  // Leaving (scripts section 10), open to anyone with a sign-up.
  if (data.startsWith("l:")) {
    await editMessage(chatId, messageId, T.leaveAsk);
    if (data === "l:leave") return leaveNow(p, chatId);
    if (data === "l:pause" && p.status === "approved") return pauseNow(p, chatId);
    await logEvent(p.id, "withdrawal_choice", { choice: "keep" });
    return sendMessage(chatId, T.carryOn);
  }
  if (data === "w:y" && p.status === "waitlisted") {
    await editMessage(chatId, messageId, T.full);
    if (await hasEvent(p.id, "waitlist_kept")) return; // a second tap: already confirmed
    await logEvent(p.id, "waitlist_kept");
    return sendMessage(chatId, T.onWaitlist);
  }
  if (data === "w:n" && p.status === "waitlisted") {
    await editMessage(chatId, messageId, T.full);
    await sendMessage(chatId, T.declined);
    await removeParticipant(p, "declined");
    return ownerMessage(T.ownerWaitlistNo(p.code));
  }

  if (p.status !== "approved") return;

  if (data.startsWith("r:")) return receiptButton(p, data, chatId, messageId, cb.message.text ?? "");
  // Engagement review, 12 November: the one "Still want these ideas?"
  // question, the empty-list question, the Sunday summary, and Kitchen
  // changes by tap in the app (kitchen.ts: no AI call).
  if (data.startsWith("sc:")) {
    await editKeyboard(chatId, messageId, []);
    return silenceTap(p, chatId, data);
  }
  if (data.startsWith("lw:")) {
    await editKeyboard(chatId, messageId, []);
    return lowFridgeTap(p.id, chatId, data);
  }
  if (data.startsWith("wb:") || data === "wk:off") return weeklyTap(p.id, chatId, messageId, data);
  if (data === "em:off") {
    await editKeyboard(chatId, messageId, []);
    return emailTap(p.id, chatId, data);
  }
  if (data.startsWith("ka:")) {
    const [, change, itemId] = data.split(":");
    return kitchenChange(p, chatId, itemId, change);
  }
  // ⭐ Save to favourites, under a cooked meal.
  if (data.startsWith("fv:")) {
    await editKeyboard(chatId, messageId, []);
    const [m] = await sql`update meal_log set favourite = true where id = ${data.slice(3)} and participant_id = ${p.id} returning dish_name`;
    if (!m) return;
    await logEvent(p.id, "favourite_saved");
    return sendMessage(chatId, T.favouriteSaved(m.dish_name ?? "it"));
  }
  // Pieces or packs? The answer to that one short question.
  if (data.startsWith("cu:")) {
    await editKeyboard(chatId, messageId, []);
    const [, itemId, n, unit] = data.split(":");
    const [it] = await sql`select name from items where id = ${itemId} and participant_id = ${p.id} and status <> 'gone'`;
    if (!it || !["pieces", "packs"].includes(unit)) return;
    return sendMessage(chatId, await applyCount(p.id, itemId, Math.max(0, Math.min(99, Number(n) || 0)), unit as "pieces" | "packs", shortName(it.name)));
  }
  if (data.startsWith("ku:")) {
    await editKeyboard(chatId, messageId, []);
    return kitchenUndo(p, chatId, data);
  }
  // [Done] / [Not tomorrow] under the "take it out tonight" line.
  if (data.startsWith("dh:")) {
    const [, itemId, yes] = data.split(":");
    const rows: Keyboard = cb.message?.reply_markup?.inline_keyboard ?? [];
    await editKeyboard(chatId, messageId, rows.filter((row) => !row.some((b) => b.callback_data?.startsWith("dh:"))));
    return defrostTap(p, chatId, itemId, yes === "y");
  }
  // [Freeze the mince] / [Not now] after a receipt. A tap removes only that
  // button, so more than one item can be frozen.
  if (data.startsWith("fo:")) {
    const rest = data === "fo:no" ? [] : withoutButton(cb, data);
    await editKeyboard(chatId, messageId, rest.length === 1 ? [] : rest);
    if (data === "fo:no") return logEvent(p.id, "freeze_declined");
    return freezeOfferTap(p, chatId, data.slice(3));
  }
  // [🔄 I still have the rocket]: back on the list (history.ts).
  if (data.startsWith("rv:")) {
    await editKeyboard(chatId, messageId, withoutButton(cb, data));
    const line = await reviveTap(p.id, data.slice(3));
    return line ? sendMessage(chatId, line) : undefined;
  }
  // A tap under "Which chicken is finished / running low?".
  if (data.startsWith("fu:")) {
    await editKeyboard(chatId, messageId, []);
    return fridgeTap(p, chatId, data);
  }
  // [Expiry date] / [Purchase date] under a typed date (date-ask.ts).
  if (data.startsWith("dq:")) {
    await editKeyboard(chatId, messageId, []);
    return dateAnswer(p, chatId, data);
  }
  // A tap under "Which chicken did you freeze / take out?".
  if (data.startsWith("fz:")) {
    await editKeyboard(chatId, messageId, []);
    return freezerTap(p, chatId, data);
  }
  // [Save] / [I agree, save it] / [Remove all] / [Cancel] for allergies and diet.
  if (data.startsWith("al:")) {
    await editKeyboard(chatId, messageId, []);
    return sendMessage(chatId, await dietConfirm(p.id, data.slice(3)), undefined, true);
  }

  // [Just this once] / [From now on] after a settings change. ("st:", not
  // "c:", which the cooking-time buttons at setup use.)
  if (data.startsWith("st:")) {
    const reply = await applySetting(p.id, data);
    if (!reply) return;
    await editKeyboard(chatId, messageId, []);
    return sendMessage(chatId, reply);
  }

  // Buttons under the meal ideas.
  if (data.startsWith("s:")) {
    const [, suggestionId, choice] = data.split(":");
    // [More ideas]: ask whether to stay with the fridge or buy a few things.
    if (choice === "more") {
      await logEvent(p.id, "more_ideas_tapped");
      return sendMessage(chatId, T.thinkWider, thinkWiderButtons(suggestionId));
    }
    const result = await ideasTap(p.id, suggestionId, choice);
    if (result.avoided) return sendMessage(chatId, T.ideaAvoided);
    if (!result.ok) return;
    const label = result.title ?? (choice === "out" ? T.ateOut : choice === "skip" ? T.skipped : T.cookedOther);
    await editKeyboard(chatId, messageId, []);
    if (choice === "other") {
      await setState(p.id, "cooked_other");
      return sendMessage(chatId, `✓ ${label}\n${T.whatDidYouMake}`);
    }
    await sendMessage(chatId, `✓ ${label}\n${result.title ? T.mealNoted : T.outcomeNoted}`);
    // The recipe for the chosen dish (scripts section 6), with [Cooked] [Back].
    if (result.option) {
      const sent = await sendRecipe(p, result.option, result.servings ?? 1, suggestionId);
      if (sent !== "sent") return recipeNotSent(p.id, chatId, suggestionId, sent);
    }
    return;
  }

  // [Stay with what I have] / [I'm open to buying a few things] /
  // [I have more time] / [Something quicker].
  if (data.startsWith("x:")) {
    const [, suggestionId, choice] = data.split(":");
    const label = { buy: T.openToBuying, more: T.moreTime, less: T.lessTime }[choice] ?? T.stayWithFridge;
    await editMessage(chatId, messageId, `${T.thinkWider} ✓ ${label}`);
    await moreIdeas(p, suggestionId, choice);
    return;
  }

  // A pack tapped under "Which pasta did you use?".
  if (data.startsWith("cp:")) {
    const [, mealId, no, choice] = data.split(":");
    await editKeyboard(chatId, messageId, []);
    if (choice === undefined) return; // a button from before this change
    return cookedOtherPicked(p.id, chatId, mealId, Number(no), choice);
  }

  // [Sounds right] / [Not quite] after "I took off …".
  if (data.startsWith("co:")) {
    const [, mealId, choice] = data.split(":");
    await editKeyboard(chatId, messageId, []);
    if (choice === "ok") {
      await cookedOtherConfirmed(p.id, mealId);
      const [m] = await sql`select ingredients_deducted as d from meal_log where id = ${mealId} and participant_id = ${p.id}`;
      return askStock(p, chatId);
    }
    await setState(p.id, `cooked_fix:${mealId}`);
    return sendMessage(chatId, T.whatToChange);
  }

  // [Cooked] or [Back] under a recipe.
  if (data.startsWith("k:")) {
    const [, suggestionId, choice] = data.split(":");
    await editKeyboard(chatId, messageId, []);
    if (choice === "back") {
      await showIdeasAgain(p.id, chatId, suggestionId);
      return;
    }
    if (choice === "again") return recipeAgain(p, suggestionId);
    const title = await confirmCooked(p.id, suggestionId, false);
    if (!title) return;
    await sendMessage(chatId, `✓ ${title}\n${T.cookedNoted}`); // favourites now come from the stars, asked on Home later (24 Dec)
    const [s] = await sql`select options, tapped_option from suggestions where id = ${suggestionId}`;
    return askStock(p, chatId);
  }

  // A receipt that looks like one already sent.
  if (data.startsWith("d:")) {
    const [, choice, receiptId] = data.split(":");
    const [r] = await sql`select id from receipts where id = ${receiptId} and participant_id = ${p.id}`;
    if (!r) return;
    await editMessage(chatId, messageId, `${cb.message.text ?? ""}\n\n✓ ${choice === "same" ? T.sameReceipt : T.newReceipt}`);
    if (choice === "new") {
      await logEvent(p.id, "duplicate_new");
      return continueSaved(p, receiptId);
    }
    await logEvent(p.id, "duplicate_same");
    const kept = await keepOneCopy(receiptId);
    await sendMessage(chatId, T.keptOneCopy);
    // If the new reading was the better one, it still needs confirming.
    if (kept === "new") return continueSaved(p, receiptId);
    return;
  }
  if (data.startsWith("h:")) {
    const [, choice, receiptId] = data.split(":");
    const [r] = await sql`select id from receipts where id = ${receiptId} and participant_id = ${p.id}`;
    if (!r) return;
    await editMessage(chatId, messageId, `${cb.message.text ?? ""}\n\n✓ ${choice === "whole" ? T.wholeReceipt : T.oneOfTwo}`);
    return choice === "whole" ? readAsWhole(p, chatId, receiptId) : expectOtherHalf(p, chatId, receiptId);
  }
  if (data.startsWith("q:")) return oneTapAnswer(p, data, chatId, messageId, cb.message.text ?? "");

  if (data === "tz:rome") {
    await editMessage(chatId, messageId, `${T.tzQuestion} ✓ Yes`);
    await sql`update participants set time_zone = 'Europe/Rome' where id = ${p.id}`;
    await logEvent(p.id, "setup_timezone", { choice: "rome" });
    return nextSetupStep(p.id, chatId);
  }
  if (data === "tz:else") {
    await editMessage(chatId, messageId, `${T.tzQuestion} ✓ ${T.tzElsewhere}`);
    await setState(p.id, "city");
    return sendMessage(chatId, T.tzCity);
  }
  if (data === "m:d" || data === "m:ld") {
    const slots = data === "m:d" ? "dinner_only" : "lunch_and_dinner";
    await editMessage(chatId, messageId, `${T.mealsQuestion} ✓ ${data === "m:d" ? T.dinnerOnly : T.lunchAndDinner}`);
    await sql`update participants set meal_slots = ${slots} where id = ${p.id}`;
    await logEvent(p.id, "setup_meals", { choice: slots });
    return nextSetupStep(p.id, chatId);
  }
  if (data.startsWith("c:")) {
    const minutes = Number(data.slice(2));
    const label = T.cookOptions.find(([, m]) => m === minutes)?.[0];
    if (!label) return;
    await editMessage(chatId, messageId, `${T.cookQuestion} ✓ ${label}`);
    await sql`update participants set weekday_cook_minutes = ${minutes} where id = ${p.id}`;
    await logEvent(p.id, "setup_cook_time", { minutes });
    return nextSetupStep(p.id, chatId);
  }
  // Breakfast: the ticks live on the buttons until Done is tapped.
  if (data.startsWith("b:t:")) {
    const picked = pickedBreakfast(cb.message.reply_markup);
    const key = data.slice(4);
    picked.has(key) ? picked.delete(key) : picked.add(key);
    return editMessage(chatId, messageId, T.breakfastQuestion, breakfastKeyboard(picked));
  }
  if (data === "b:done") return breakfastDone(p, chatId, messageId, pickedBreakfast(cb.message.reply_markup));
  if (data.startsWith("bd:")) {
    const days = data.slice(3);
    const label = T.breakfastDaysOptions.find(([, k]) => k === days)?.[0];
    if (!label) return;
    await editMessage(chatId, messageId, `${T.breakfastDays} ✓ ${label}`);
    await sql`update habits set breakfast_days_per_week = ${days}, updated_at = now() where participant_id = ${p.id}`;
    await updateBreakfastEstimates(p.id);
    return nextSetupStep(p.id, chatId);
  }
}

async function ownerDecision(data: string, chatId: number, messageId: number, original: string) {
  const [, action, pid] = data.split(":");
  const [p] = await sql`select * from participants where id = ${pid}`;
  if (!p || !["form_received", "waitlisted"].includes(p.status)) {
    return editMessage(chatId, messageId, `${original}\n\n(Already handled.)`);
  }

  if (action === "a") {
    await sql`update participants set status = 'approved', approved_at = now() where id = ${p.id}`;
    // The sign-up form asked "How many people usually eat at home?": ideas start
    // at that many servings (1 to 5; "5 or more" is 5). The person can change it any time.
    await sql`
      update participants set default_servings = least(5, greatest(1, substring(s.household_size from '[0-9]+')::int))
      from signups s where s.participant_id = participants.id and participants.id = ${p.id}
        and participants.default_servings = 1 and s.household_size ~ '[0-9]'`;
    await logEvent(p.id, "approved");
    await editMessage(chatId, messageId, `${original}\n\n${T.ownerApproved(p.code)}`);
    // App sign-ups (23 Dec) answer the assessment in the app: until it's done,
    // a short note instead of the setup questions in the chat.
    if (isAppChat(p.telegram_chat_id) && !p.assessed_at) {
      return withPush({ kind: "joined", title: "You're in the Tavola pilot", body: "Martin let you in. Open Tavola to start.", url: "/" },
        () => sendMessage(p.telegram_chat_id, "You're in! Martin let you into the pilot. Open Tavola to finish setting up."));
    }
    return nextSetupStep(p.id, p.telegram_chat_id);
  }
  if (action === "d") {
    await sendMessage(p.telegram_chat_id, T.declined);
    await removeParticipant(p, "declined");
    return editMessage(chatId, messageId, `${original}\n\n${T.ownerDeclined(p.code)}`);
  }
  if (action === "w") {
    await sql`update participants set status = 'waitlisted' where id = ${p.id}`;
    await logEvent(p.id, "waitlisted");
    await sendMessage(p.telegram_chat_id, T.full, [[
      { text: T.yes, callback_data: "w:y" },
      { text: T.no, callback_data: "w:n" },
    ]]);
    return editMessage(chatId, messageId, `${original}\n\n${T.ownerWaitlisted(p.code)}`);
  }
}

// [Looks right], [Something's off] and [Skip] under receipt messages.
async function receiptButton(p: any, data: string, chatId: number, messageId: number, original: string) {
  const [, action, receiptId] = data.split(":");
  const [r] = await sql`select id, status from receipts where id = ${receiptId} and participant_id = ${p.id}`;
  if (!r) return;

  if (action === "ok") {
    // Confirmed: the photo reference is deleted now, not after 48 hours.
    await sql`
      update receipts set status = 'confirmed', telegram_file_id = null, file_ref_delete_at = now()
      where id = ${receiptId}`;
    await editMessage(chatId, messageId, `${original}\n\n✓ ${T.looksRight}`);
    return logEvent(p.id, "confirm_ok");
  }
  if (action === "off") {
    await editMessage(chatId, messageId, `${original}\n\n✓ ${T.somethingsOff}`);
    await logEvent(p.id, "confirm_off");
    const [done] = await sql`
      select count(*)::int as n from events
      where participant_id = ${p.id} and event = 'correction_text' and props->>'receipt' = ${receiptId}`;
    // The photo is re-read once; after that Martin checks it.
    if (done.n > 0) {
      await sql`
        insert into review_queue (kind, participant_id, receipt_id, note)
        values ('correction', ${p.id}, ${receiptId}, 'still wrong after one re-read')`;
      return sendMessage(chatId, T.totalMismatch);
    }
    await setState(p.id, "correction", receiptId);
    return sendMessage(chatId, T.offPrompt);
  }
  if (action === "skip") {
    await clearState(p.id);
    await sql`
      update questions set answered_at = now(), answer = 'skip'
      where receipt_id = ${receiptId} and kind = 'label_photo' and answered_at is null`;
    await editMessage(chatId, messageId, T.labelPhoto);
    await logEvent(p.id, "photo_skipped");
    return sendMessage(chatId, T.labelSkipped);
  }
}

// A one-tap answer changes the item's group (and so its shelf life), and
// goes into the shared product dictionary so nobody is asked again.
async function oneTapAnswer(p: any, data: string, chatId: number, messageId: number, original: string) {
  const [, questionId, group] = data.split(":");
  if (!(await applyOneTap(p.id, questionId, group))) return;
  return editMessage(chatId, messageId, `${original} ✓`);
}

// After Cooked: one "Still got the …?" question, if Pronto is unsure about
// something that matters soon (stock.ts decides, within a weekly budget).
async function askStock(p: any, chatId: number) {
  const q = await stockQuestion(p.id, p.time_zone ?? "Europe/Rome");
  if (q) return sendMessage(chatId, q.text, q.keyboard);
}

// A friend used this person's link first: drop those answers, start again.
async function notMe(p: any, chatId: number, messageId: number) {
  await editMessage(chatId, messageId, T.formReceived);
  await sql`delete from signups where participant_id = ${p.id}`;
  const code = await newCode();
  await sql`
    update participants
    set code = ${code}, status = 'code_issued', form_received_at = null,
        code_expires_at = now() + ${`${CODE_DAYS} days`}::interval
    where id = ${p.id}`;
  await logEvent(p.id, "not_me");
  await sendMessage(chatId, T.notMeDone);
  await sendWelcome(chatId, p.id, code);
  await ownerMessage(T.ownerNotMe(p.code));
}

// ---------------------------------------------------------------------------
// Setup, asked once after approval, in this order. Each step is skipped
// once it has an answer; the welcome message comes last.

export async function nextSetupStep(pid: string, chatId: number) {
  const [p] = await sql`
    select p.*, h.participant_id as has_habits, h.breakfast_items, h.breakfast_days_per_week
    from participants p left join habits h on h.participant_id = p.id
    where p.id = ${pid}`;

  if (!p.time_zone) {
    return sendMessage(chatId, T.tzQuestion, [[
      { text: T.yes, callback_data: "tz:rome" },
      { text: T.tzElsewhere, callback_data: "tz:else" },
    ]]);
  }
  if (!p.meal_slots) {
    return sendMessage(chatId, T.mealsQuestion, [[
      { text: T.dinnerOnly, callback_data: "m:d" },
      { text: T.lunchAndDinner, callback_data: "m:ld" },
    ]]);
  }
  if (!p.weekday_cook_minutes) {
    return sendMessage(chatId, T.cookQuestion, T.cookOptions.map(([label, m]) => [{ text: label, callback_data: `c:${m}` }]));
  }
  if (!p.has_habits) {
    return sendMessage(chatId, T.breakfastQuestion, breakfastKeyboard(new Set()));
  }
  const eats = (p.breakfast_items as string[]).some((i) => !["coffee_only", "none"].includes(i));
  if (eats && !p.breakfast_days_per_week) {
    return sendMessage(chatId, T.breakfastDays, [
      T.breakfastDaysOptions.map(([label, k]) => ({ text: label, callback_data: `bd:${k}` })),
    ]);
  }
  await retryFailedExclusions(pid);
  const unclear = await kindsWithEvent(pid, "exclusions_unclear", "exclusions_followup_asked");
  if (unclear.length) {
    await setState(pid, `exclusions:${unclear[0]}`);
    await logEvent(pid, "exclusions_followup_asked", { kind: unclear[0] });
    return sendMessage(chatId, T.exclusionsFollowUp);
  }
  // Setup was finished before: this was a change (for example breakfast by message).
  if (await hasEvent(pid, "menu_set") || await hasEvent(pid, "help_pinned")) {
    await updateBreakfastEstimates(pid);
    return sendMessage(chatId, T.preferencesUpdated);
  }
  // One message, not three: welcome, photo tip and the bottom buttons.
  // The full help list comes later, when they tap Help.
  await sendWithMenu(chatId, `${T.youreIn}\n\n${T.photoTip}\n\n${T.buttonsHint}`);
  await logEvent(pid, "menu_set");
}

// Which questions ("allergy", "diet") have event `has` but not yet event `without`.
async function kindsWithEvent(pid: string, has: string, without: string): Promise<Kind[]> {
  const rows = await sql`
    select distinct props->>'kind' as kind from events
    where participant_id = ${pid} and event = ${has}
      and props->>'kind' not in (
        select props->>'kind' from events where participant_id = ${pid} and event = ${without})`;
  return rows.map((r) => r.kind as Kind).filter((k) => k === "allergy" || k === "diet");
}

// A check that failed at sign-up (for example the AI service was down) is
// tried once more after approval, using the typed answer saved at sign-up.
async function retryFailedExclusions(pid: string) {
  const failed = await kindsWithEvent(pid, "exclusions_failed", "exclusions_retried");
  if (!failed.length) return;
  const typed = await typedAnswers(pid);
  for (const kind of failed) {
    const text = typed[kind];
    const result = text ? await addExclusions(pid, kind, text) : "failed";
    await logEvent(pid, "exclusions_retried", { kind, result });
    if (result === "unclear") await logEvent(pid, "exclusions_unclear", { kind });
  }
}

function pickedBreakfast(markup: any): Set<string> {
  const picked = new Set<string>();
  for (const row of markup?.inline_keyboard ?? []) {
    for (const b of row) {
      if (b.text?.startsWith("✓ ") && b.callback_data?.startsWith("b:t:")) picked.add(b.callback_data.slice(4));
    }
  }
  return picked;
}

async function breakfastDone(p: any, chatId: number, messageId: number, picked: Set<string>) {
  const labels = T.breakfastOptions.filter(([, k]) => picked.has(k)).map(([l]) => l);
  await editMessage(chatId, messageId, `${T.breakfastQuestion} ✓ ${labels.join(", ") || "—"}`);
  await sql`
    insert into habits (participant_id, breakfast_items)
    values (${p.id}, ${[...picked]})
    on conflict (participant_id) do update
      set breakfast_items = excluded.breakfast_items, breakfast_foods = '[]', updated_at = now()`;
  await logEvent(p.id, "setup_breakfast", { items: picked.size });
  if (picked.has("other")) {
    await setState(p.id, "breakfast_other");
    return sendMessage(chatId, T.breakfastOther);
  }
  return nextSetupStep(p.id, chatId);
}

// ---------------------------------------------------------------------------
// Typed answers. The text is used in memory only and never saved.

async function answerCity(p: any, chatId: number, text: string) {
  await clearState(p.id);
  const zone = (await zoneForPlace(p.id, text)) ?? "Europe/Rome";
  await sql`update participants set time_zone = ${zone} where id = ${p.id}`;
  await logEvent(p.id, "setup_timezone", { choice: "other" });
  return nextSetupStep(p.id, chatId);
}

// Categories for a typed "Something else" breakfast answer. Wider than the
// tap buttons, and in line with how receipt items are grouped.
const BREAKFAST_GROUPS = [
  "yoghurt_or_skyr", "bread_or_toast", "eggs", "cereal_or_oats", "fruit",
  "cured_meat", "cheese", "milk", "spreads", "other",
];
const FOOD_NAME = /^[\p{L} '-]{2,30}$/u;

// Only short food names and their categories are kept, never the message.
async function answerBreakfastOther(p: any, chatId: number, text: string) {
  await clearState(p.id);
  const { small } = await models();
  const answer = await askJson<{ foods: { name: string; group: string }[] }>({
    purpose: "classify",
    model: small,
    system:
      `List each food the user says they eat for breakfast, as a short everyday name in English, singular and lowercase (for example "prosciutto", "toast", "greek yoghurt"). Give each one a group from: ${BREAKFAST_GROUPS.join(", ")}. Use "other" if none fits. Leave out anything that is not a food, and never repeat the user's sentence.`,
    user: text,
    schema: {
      type: "object",
      properties: {
        foods: {
          type: "array",
          items: {
            type: "object",
            properties: { name: { type: "string" }, group: { type: "string", enum: BREAKFAST_GROUPS } },
            required: ["name", "group"],
            additionalProperties: false,
          },
        },
      },
      required: ["foods"],
      additionalProperties: false,
    },
    effort: "low",
    maxTokens: 1000,
    participantId: p.id,
  });
  const foods = (answer?.foods ?? [])
    .map((f) => ({ name: f.name.trim().toLowerCase(), group: f.group }))
    .filter((f) => FOOD_NAME.test(f.name) && BREAKFAST_GROUPS.includes(f.group))
    .slice(0, 5);
  const groups = foods.length ? [...new Set(foods.map((f) => f.group))] : ["other"];

  // "other" stood for the typed answer; replace it with what was found.
  await sql`
    update habits
    set breakfast_items = array(
          select distinct unnest(array_remove(breakfast_items, 'other') || ${groups}::text[])),
        breakfast_foods = ${sql.json(foods)},
        updated_at = now()
    where participant_id = ${p.id}`;
  return nextSetupStep(p.id, chatId);
}

// The answer to "which foods should I always leave out?". "Some fruits make
// my mouth itch" names a group, not which ones: Pronto asks "Which fruits…?"
// once. If that still doesn't say which, the whole group is left out.
async function answerExclusions(p: any, chatId: number, kind: Kind, text: string, group?: string) {
  await clearState(p.id);
  const ask: { group?: string } = {};
  let result = await addExclusions(p.id, kind, text, group ? undefined : ask);
  if (result === "vague" && ask.group) {
    await setState(p.id, `exclusions:${kind}:${ask.group}`);
    await logEvent(p.id, "exclusions_which_asked", { kind });
    return sendMessage(chatId, T.whichOfGroup(ask.group));
  }
  if (group && result !== "ok") result = await addExclusions(p.id, kind, group);
  await logEvent(p.id, "exclusions_followup_answered", { kind, result });
  // Say what was saved, so a misreading can be spotted.
  const shown = (await shownByKind(p.id))[kind];
  if (result === "ok" && shown.length) await sendMessage(chatId, T.setupLeaveOut(shown.slice(0, 12).join(", ")));
  return nextSetupStep(p.id, chatId);
}

// Rough daily use of breakfast staples, from the breakfast taps. Each row
// names the specific breakfast food (product_key, for example
// "yoghurt_or_skyr" or "prosciutto") and its broad fridge group, so skyr is
// never confused with milk.
const GROUP_OF: Record<string, string> = {
  yoghurt_or_skyr: "dairy",
  bread_or_toast: "bread",
  eggs: "eggs",
  cereal_or_oats: "pantry",
  fruit: "fruit_veg_hardy",
  cured_meat: "cured_meat",
  cheese: "dairy",
  milk: "dairy",
  spreads: "pantry",
};
const TAP_ITEMS = ["yoghurt_or_skyr", "bread_or_toast", "eggs", "cereal_or_oats", "fruit"];
const MORNINGS: Record<string, number> = { "1_to_3": 2, "4_to_6": 5, every_day: 7 };

async function updateBreakfastEstimates(pid: string) {
  const [h] = await sql`
    select breakfast_items, breakfast_foods, breakfast_days_per_week from habits where participant_id = ${pid}`;
  await sql`delete from consumption_estimates where participant_id = ${pid} and source = 'habits'`;
  const perDay = (MORNINGS[h.breakfast_days_per_week] ?? 0) / 7;
  if (!perDay) return;

  const tapped = (h.breakfast_items as string[]).filter((i) => TAP_ITEMS.includes(i));
  // A typed food already covered by a tapped button is not counted twice.
  const typed = (h.breakfast_foods as { name: string; group: string }[]).filter((f) => !tapped.includes(f.group));
  const rows = [
    ...tapped.map((key) => ({ key, group: GROUP_OF[key] })),
    ...typed.map((f) => ({ key: f.name, group: GROUP_OF[f.group] ?? null })),
  ];
  for (const r of rows) {
    await sql`
      insert into consumption_estimates (participant_id, product_key, food_group, units_per_day, source)
      values (${pid}, ${r.key}, ${r.group}, ${perDay}, 'habits')`;
  }
}

// ---------------------------------------------------------------------------
// Helpers

// deno-lint-ignore no-explicit-any -- a participants row, with all its columns
async function participantByTelegram(telegramUserId: number): Promise<any | null> {
  const [p] = await sql`select * from participants where telegram_user_id = ${telegramUserId}`;
  return p ?? null;
}

// Deleting the participant row deletes everything about them. The event is
// logged first, so the anonymous daily count keeps it.
async function removeParticipant(p: any, event: string) {
  await logEvent(p.id, event);
  await sql`delete from participants where id = ${p.id}`;
}

async function hasEvent(pid: string, event: string): Promise<boolean> {
  const [r] = await sql`select 1 from events where participant_id = ${pid} and event = ${event} limit 1`;
  return !!r;
}

// In a private chat, the chat ID is the user's Telegram ID.
// The message's buttons without the one just tapped.
function withoutButton(cb: any, data: string): Keyboard {
  const rows: Keyboard = cb.message?.reply_markup?.inline_keyboard ?? [];
  return rows.map((row) => row.filter((b) => b.callback_data !== data)).filter((row) => row.length);
}

// While Pronto is paused: one short reply every 6 hours at most per person.
async function pausedReply(telegramId: number, chatId: number) {
  const p = await participantByTelegram(telegramId);
  if (p) {
    if (await hasEventSince(p.id, "paused_reply", 6)) return;
    await logEvent(p.id, "paused_reply");
  }
  await sendMessage(chatId, T.botPaused);
}

async function hasEventSince(pid: string, event: string, hours: number) {
  const [e] = await sql`
    select 1 from events where participant_id = ${pid} and event = ${event}
      and at > now() - ${`${hours} hours`}::interval`;
  return !!e;
}

async function ownerMessage(text: string) {
  await tellOwner(text);
}
