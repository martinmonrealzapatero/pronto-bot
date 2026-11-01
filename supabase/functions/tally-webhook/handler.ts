// One sign-up form submission: saves the answers (encrypted where needed)
// and tells Martin. Used by the webhook (index.ts) and the test simulator.
import { sql } from "../_shared/db.ts";
import { sendMessage } from "../_shared/telegram.ts";
import { logError } from "../_shared/log.ts";
import { logEvent } from "../_shared/events.ts";
import { encrypt } from "../_shared/crypto.ts";
import { addExclusions, Kind, KIND_LABEL, Result, shownByKind } from "../_shared/exclusions.ts";
import { approvedCount } from "../_shared/participants.ts";
import { FORM_VERSION, T } from "../_shared/texts.ts";

const OWNER_ID = Deno.env.get("OWNER_TELEGRAM_ID") ?? "";

// ---------------------------------------------------------------------------

type Field = { key: string; label: string; type: string; value: any; options?: { id: string; text: string }[] };

export async function handleSubmission(data: any) {
  const fields: Field[] = data?.fields ?? [];
  const submissionId: string = data?.submissionId ?? data?.responseId ?? "";
  if (!submissionId) return;

  // Tally retries failed deliveries: each submission is handled once.
  const [seen] = await sql`select 1 from signups where tally_submission_id = ${submissionId}`;
  if (seen) return;

  const code = String(fields.find((f) => f.type === "HIDDEN_FIELDS" && f.label === "code")?.value ?? "")
    .trim()
    .toUpperCase();
  const [p] = code ? await sql`select * from participants where code = ${code}` : [];

  if (!p) return reportBadCode(code || "(none)", "unknown", null);
  if (p.status !== "code_issued") return reportBadCode(code, "already linked to another account", p.id);
  // Codes last 7 days (build brief): an old link's answers are not saved,
  // and the person is told how to get a new one.
  if (p.code_expires_at && new Date(p.code_expires_at) < new Date()) {
    await logEvent(p.id, "code_expired", { at: "form" });
    if (p.telegram_chat_id) await sendMessage(p.telegram_chat_id, T.formCodeExpired);
    // The answers are still in Tally: Martin deletes that submission.
    await sendMessage(Number(OWNER_ID), T.ownerExpiredForm(code));
    return;
  }

  const a = answers(fields);
  const allergiesOther = a.consentAllergy ? a.allergiesOther : null;
  const dietOther = a.consentDiet ? a.dietOther : null;

  const inserted = await sql`
    insert into signups (
      participant_id, tally_submission_id, submitted_at, form_version,
      consent_adult, consent_processing, consent_understand,
      household_type, household_size, age_range, main_supermarket, shopping_style,
      cooking_nights, help_wanted, waste_last_week, dislikes,
      consent_allergy, allergies, allergies_other, consent_diet, diet_pattern, diet_other
    ) values (
      ${p.id}, ${submissionId}, ${data?.createdAt ?? new Date().toISOString()}, ${FORM_VERSION},
      ${a.consentAdult}, ${a.consentProcessing}, ${a.consentUnderstand},
      ${a.householdType}, ${a.householdSize}, ${a.ageRange}, ${a.mainSupermarket}, ${a.shoppingStyle},
      ${a.cookingNights}, ${a.helpWanted}, ${a.wasteLastWeek}, ${await encrypt(a.dislikes)},
      ${a.consentAllergy}, ${a.consentAllergy ? await encrypt(JSON.stringify(a.allergies)) : null},
      ${await encrypt(allergiesOther)},
      ${a.consentDiet}, ${a.consentDiet ? await encrypt(JSON.stringify(a.diet)) : null},
      ${await encrypt(dietOther)}
    )
    on conflict do nothing
    returning id`;
  if (inserted.length === 0) return;

  await sql`update participants set status = 'form_received', form_received_at = now() where id = ${p.id}`;
  await logEvent(p.id, "form_received");
  await sendMessage(p.telegram_chat_id, T.formReceived, [[{ text: T.notMe, callback_data: "nm" }]]);

  // Typed "Other" answers become a list of ingredients to avoid, one per
  // question. Only the typed words are sent, and only with the matching consent.
  const typed: [Kind, string | null][] = [["allergy", allergiesOther], ["diet", dietOther]];
  const results: [Kind, Result][] = [];
  for (const [kind, text] of typed) {
    if (!text) continue;
    // Without ask, never "vague": a vague answer comes back "unclear" and is asked again at setup.
    const result = (await addExclusions(p.id, kind, text)) as Result;
    results.push([kind, result]);
    if (result !== "ok") await logEvent(p.id, `exclusions_${result}`, { kind });
  }

  // Message to Martin, who always decides.
  const [settings] = await sql`select pilot_cap from settings`;
  const lines = [];
  if ((await approvedCount()) >= settings.pilot_cap) lines.push(T.ownerHeadsUp(settings.pilot_cap));
  lines.push(T.ownerNewSignup(code, a.householdType ?? "?", a.mainSupermarket ?? "?", a.cookingNights ?? "?"));
  if (results.length) {
    const lists = await shownByKind(p.id);
    for (const [kind, result] of results) {
      if (lists[kind].length) lines.push(T.ownerAvoids(KIND_LABEL[kind], lists[kind].join(", ")));
      if (result === "unclear") lines.push(T.ownerOtherUnclear(KIND_LABEL[kind]));
      if (result === "failed") lines.push(T.ownerOtherFailed(KIND_LABEL[kind]));
    }
  }
  await sendMessage(Number(OWNER_ID), lines.join("\n\n"), [[
    { text: T.approve, callback_data: `o:a:${p.id}` },
    { text: T.decline, callback_data: `o:d:${p.id}` },
    { text: T.waitlist, callback_data: `o:w:${p.id}` },
  ]]);
  await logEvent(p.id, "owner_notified");
}

async function reportBadCode(code: string, why: "unknown" | "already linked to another account", pid: string | null) {
  await sql`
    insert into review_queue (kind, participant_id, note)
    values (${why === "unknown" ? "unknown_code" : "duplicate_code"}, ${pid}, ${`code ${code}`})`;
  await logEvent(pid, "duplicate_code_flag", { reason: why === "unknown" ? "unknown" : "already_linked" });
  await sendMessage(Number(OWNER_ID), T.ownerBadCode(code, why));
}

// Reads the answers by question title, as they appear in the form (v0.4).
function answers(fields: Field[]) {
  // Exact titles only: Tally also sends one extra field per tick box, titled "Question (Option)".
  const byLabel = (label: string) => fields.find((f) => f.label?.trim() === label);
  const byStart = (start: string) => fields.find((f) => f.label?.startsWith(start) && Array.isArray(f.value));

  const texts = (f?: Field): string[] => {
    if (!f || f.value == null) return [];
    const ids: string[] = Array.isArray(f.value) ? f.value : [f.value];
    return ids.map((id) => f.options?.find((o) => o.id === id)?.text ?? String(id));
  };
  const one = (label: string) => texts(byLabel(label))[0] ?? null;
  const text = (label: string) => {
    const v = byLabel(label)?.value;
    return typeof v === "string" && v.trim() ? v.trim() : null;
  };
  const ticked = (f?: Field) => Array.isArray(f?.value) && f!.value.length > 0;

  // The two "I give my explicit consent" questions share a title; tell them
  // apart by the text of their single tick box.
  const consents = fields.filter((f) => f.label?.trim() === "I give my explicit consent" && Array.isArray(f.value));
  const consentFor = (start: string) => consents.find((f) => f.options?.some((o) => o.text.startsWith(start)));

  return {
    consentAdult: ticked(byStart("I am 18 or older")),
    consentProcessing: ticked(byStart("I consent to Martin")),
    consentUnderstand: ticked(byStart("I understand that an AI service")),
    householdType: one("Who do you cook for?"),
    householdSize: one("How many people usually eat at home?"),
    ageRange: one("Your age range"),
    mainSupermarket: text("Where do you mainly shop for food?"),
    shoppingStyle: one("How do you usually shop?"),
    cookingNights: one("How many nights a week do you cook a meal from scratch?"),
    helpWanted: texts(byLabel("What would you most like help with?")),
    wasteLastWeek: one("Roughly how much food did you throw away last week?"),
    dislikes: text("Foods you dislike"),
    consentAllergy: ticked(consentFor("Allergies and intolerances")),
    allergies: texts(byLabel("Allergies or intolerances to avoid")),
    allergiesOther: text("Which other allergies or intolerances?"),
    consentDiet: ticked(consentFor("Your dietary pattern")),
    diet: texts(byLabel("Dietary pattern")),
    dietOther: text("Which other dietary pattern?"),
  };
}
