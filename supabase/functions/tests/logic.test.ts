// Automatic tests for the logic that needs no Telegram, database or AI call.
// Run from supabase/functions:
//   ANTHROPIC_API_KEY=test deno test --allow-env --allow-read tests/
// Test data is made up; no real receipts or personal data.
import { namesLimit } from "../_shared/limits.ts";
import { assert, assertEquals } from "jsr:@std/assert@1.0.13";
import {
  changedFields, decodeRefs, dictionaryKey, encodeRefs, Line, mask, printedSize, reconcile, validDate,
} from "../_shared/receipts.ts";
import { isBlocked } from "../_shared/safety.ts";
import { byWhen, shortName } from "../_shared/fridge-view.ts";
import { typedPhrases } from "../_shared/exclusions.ts";

function line(raw: string, price: number, discount = 0, group = "pantry"): Line {
  return {
    raw_text: raw, name: raw, food_group: group, pack_count: 1, price_eur: price, discount_eur: discount,
    storage: "pantry", confidence: 1, staple_kind: "", question: "", options: [],
  };
}

// --- Masking card and loyalty numbers ---------------------------------------

Deno.test("mask: hides masked card numbers", () => {
  assertEquals(mask("CARTA ****1234"), "CARTA [masked]");
  assertEquals(mask("XXXX XXXX 5678"), "XXXX [masked]");
});

Deno.test("mask: hides long digit runs (loyalty cards, barcodes)", () => {
  assertEquals(mask("FIDATY 1234 5678 9012"), "FIDATY [masked]");
  assertEquals(mask("8001234567890"), "[masked]");
});

Deno.test("mask: keeps sizes, prices and dates", () => {
  assertEquals(mask("MUTTI PASSATA GR700"), "MUTTI PASSATA GR700");
  assertEquals(mask("TOTALE 101.21"), "TOTALE 101.21");
  assertEquals(mask("22/10/2026 18:42"), "22/10/2026 18:42");
});

// --- Printed sizes -----------------------------------------------------------

Deno.test("printedSize: weights and volumes", () => {
  assertEquals(printedSize("MUTTI PASSATA GR700"), "700 g");
  assertEquals(printedSize("MILA SKYR BIANCO 150G"), "150 g");
  assertEquals(printedSize("KIWI GIALLO 650 G"), "650 g");
  assertEquals(printedSize("LATTE 1,5L"), "1.5 l");
});

Deno.test("printedSize: pack counts, including when stuck to the name", () => {
  assertEquals(printedSize("UOVA X6 BIO"), "x6");
  assertEquals(printedSize("UOVAX6 ESS. BIO"), "x6");
});

Deno.test("printedSize: nothing printed", () => {
  assertEquals(printedSize("BANANE *"), null);
});

// --- Total check ---------------------------------------------------------------

Deno.test("reconcile: the Esselunga example adds up", () => {
  const lines = [line("A", 100.0, 10.0), line("B", 12.13, 0.92)];
  const r = reconcile(lines, 101.21);
  assertEquals(r.linesTotal, 112.13);
  assertEquals(r.discounts, 10.92);
  assertEquals(r.difference, 0);
  assertEquals(r.ok, true);
});

Deno.test("reconcile: 10 cents too much is found and not ok", () => {
  const r = reconcile([line("A", 112.23, 10.92)], 101.21);
  assertEquals(r.difference, 0.1);
  assertEquals(r.ok, false);
});

Deno.test("reconcile: bags count towards the total", () => {
  const r = reconcile([line("FOOD", 5.0), line("BAG", 0.02, 0, "non_food")], 5.02);
  assertEquals(r.ok, true);
  assertEquals(r.nonFood, 0.02);
});

// --- Dates ---------------------------------------------------------------------

Deno.test("validDate: Italian and ISO formats", () => {
  assertEquals(validDate("2026-10-22"), "2026-10-22");
  assertEquals(validDate("22/10/2026"), "2026-10-22");
  assertEquals(validDate("22-10-26"), "2026-10-22");
  assertEquals(validDate("2.3.2026"), "2026-03-02");
});

Deno.test("validDate: missing or impossible dates", () => {
  assertEquals(validDate(""), null);
  assertEquals(validDate("32/13/2026"), null);
  assertEquals(validDate("yesterday"), null);
});

Deno.test("byWhen: today and tomorrow", () => {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date());
  const tomorrow = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date(Date.now() + 86400000));
  assertEquals(byWhen(today, "Europe/Rome"), "today");
  assertEquals(byWhen(tomorrow, "Europe/Rome"), "tomorrow");
  assertEquals(byWhen("2020-01-01", "Europe/Rome"), "today"); // past dates read as today
  assertEquals(byWhen("2030-01-06", "Europe/Rome"), "6 Jan"); // more than 6 days away: the date, not a weekday
});

// --- File references -------------------------------------------------------------

Deno.test("file references: round trip and the older format", () => {
  const refs = [
    { fileId: "abc", mime: "image/jpeg", kind: "photo" as const },
    { fileId: "def", mime: "application/pdf", kind: "file" as const },
  ];
  assertEquals(decodeRefs(encodeRefs(refs)), refs);
  assertEquals(decodeRefs("image/jpeg;old"), [{ kind: "photo", mime: "image/jpeg", fileId: "old" }]);
  assertEquals(decodeRefs(null), []);
});

// --- Corrections and dictionary ---------------------------------------------------

Deno.test("changedFields: names fields, never words", () => {
  const before = [line("UOVAX6", 5.78), line("PANE", 1.69)];
  const after = [{ ...line("UOVAX6", 5.78), pack_count: 2 }, line("PANE", 1.69), line("LATTE", 1.2)];
  assertEquals(changedFields(before, after), "fields changed: pack_count ×1, added ×1");
  assertEquals(changedFields(before, before), "no fields changed");
});

Deno.test("dictionaryKey: store plus normalised text", () => {
  assertEquals(dictionaryKey("Esselunga", "COUS COUS VEG"), "esselunga|cous cous veg");
  assertEquals(dictionaryKey("ESSELUNGA ", "cous-cous  veg."), "esselunga|cous cous veg");
});

// --- Allergen and diet filter -------------------------------------------------------

Deno.test("isBlocked: a kiwi allergy blocks kiwi products only", () => {
  const words = ["kiwi", "kiwi juice"];
  assertEquals(isBlocked("Yellow kiwi 650 g", words), true);
  assertEquals(isBlocked("KIWI GIALLO", words), true);
  assertEquals(isBlocked("Organic eggs", words), false);
});

Deno.test("isBlocked: short words match whole words only", () => {
  assertEquals(isBlocked("Champagne", ["ham"]), false);
  assertEquals(isBlocked("Cooked ham", ["ham"]), true);
  assertEquals(isBlocked("Organic eggs, pack of 6", ["egg"]), true);
  assertEquals(isBlocked("Eggplant", ["egg"]), false);
});

Deno.test("isBlocked: Italian receipt words are caught", () => {
  assertEquals(isBlocked("ESSEL.RAVIOLI ERBETTE", ["ravioli"]), true);
  assertEquals(isBlocked("MILA SKYR COCCO", ["skyr"]), true);
  assertEquals(isBlocked("PROS S.DANIELE DOP", ["prosciutto", "pros "]), true);
});

// --- Display names and typed phrases --------------------------------------------------

Deno.test("shortName: drops store brands and notes in brackets", () => {
  assertEquals(shortName("Esselunga fresh ravioli with pumpkin"), "Fresh ravioli with pumpkin");
  assertEquals(shortName("Skipper blueberry drink (sugar-free, abbreviation unclear)"), "Blueberry drink");
  assertEquals(shortName("Naturama rocket (arugula)"), "Rocket");
});

Deno.test("typedPhrases: splits an 'Other' answer into phrases", () => {
  assertEquals(typedPhrases("kiwi and stone fruit, mango"), ["kiwi", "stone fruit", "mango"]);
  assertEquals(typedPhrases("kiwi e fragole"), ["kiwi", "fragole"]);
});

// --- Meal idea wording --------------------------------------------------------------

Deno.test("sentence: a reason always ends with a full stop", async () => {
  const { sentence } = await import("../_shared/meals.ts");
  assertEquals(sentence("Uses chicken and rocket, both expiring soon"), "Uses chicken and rocket, both expiring soon.");
  assertEquals(sentence("Quick and easy!"), "Quick and easy!");
  assertEquals(sentence("Uses the chicken (cook by tomorrow)"), "Uses the chicken (cook by tomorrow)");
});

// --- Button codes -------------------------------------------------------------------

// Every button sends a short code ("c:15", "s:<id>:1"). The bot routes taps
// by the start of that code, so two features must never use the same start:
// on 1 November the settings buttons reused "c:", and the cooking-time
// buttons at setup stopped working. Each start may be created in one file only.
Deno.test("button codes: no two files use the same start", async () => {
  const files = [
    "_shared/cooked-other.ts", "_shared/diet-change.ts", "_shared/freezer.ts", "_shared/free-text.ts", "_shared/meals.ts", "_shared/receipt-flow.ts",
    "_shared/participants.ts", "_shared/lunch-check.ts", "_shared/belief.ts", "_shared/open-reply.ts", "_shared/report.ts", "_shared/stock.ts", "telegram/handler.ts", "tally-webhook/handler.ts", "jobs/run.ts",
  ];
  const owners = new Map<string, Set<string>>();
  for (const f of files) {
    const text = await Deno.readTextFile(new URL(`../${f}`, import.meta.url));
    for (const m of text.matchAll(/callback_data: [`"]([a-z]+)[:`"]/g)) {
      if (!owners.has(m[1])) owners.set(m[1], new Set());
      owners.get(m[1])!.add(f);
    }
  }
  const clashes = [...owners].filter(([, set]) => set.size > 1).map(([code, set]) => `${code}: ${[...set].join(", ")}`);
  assertEquals(clashes, []);
});

// --- Help ------------------------------------------------------------------------------

Deno.test("help: mentions every shortcut, with balanced formatting", async () => {
  const { T } = await import("../_shared/texts.ts");
  for (const c of ["ideas", "fridge", "help", "buttons below"]) assertEquals(T.help.includes(c), true);
  assertEquals((T.help.match(/<b>/g) ?? []).length, (T.help.match(/<\/b>/g) ?? []).length);
});

Deno.test("shortcuts: the word alone works, with or without /", async () => {
  const src = await Deno.readTextFile(new URL("../_shared/free-text.ts", import.meta.url));
  // The same normalising as handleCommand.
  const norm = (t: string) => t.trim().toLowerCase().replace(/@\S+$/, "").replace(/^\//, "").replace(/[^a-z]/g, "");
  assertEquals(src.includes('command === "help"'), true);
  for (const t of ["help", "Help!", "/help", "/help@pronto_test_tavola_bot", " HELP "]) assertEquals(norm(t), "help");
  assertEquals(norm("Fridge?"), "fridge");
  assertEquals(norm("ideas"), "ideas");
  assertEquals(norm("help me with the chicken") === "help", false);
});

Deno.test("bottom buttons: each one is a working shortcut", async () => {
  const { MENU_BUTTONS } = await import("../_shared/telegram.ts");
  const norm = (t: string) => t.trim().toLowerCase().replace(/@\S+$/, "").replace(/^\//, "").replace(/[^a-z]/g, "");
  assertEquals(MENU_BUTTONS.map(norm), ["ideas", "fridge", "help", "reportaproblem"]);
  for (const b of MENU_BUTTONS) assertEquals(b.length <= 20, true); // only short messages count as shortcuts
});

Deno.test("end of sign-up: one short message, with the helper lines on their own", async () => {
  const { T } = await import("../_shared/texts.ts");
  const message = `${T.youreIn}\n\n${T.photoTip}\n\n${T.buttonsHint}`;
  assertEquals(message.length <= 400, true); // short enough to read in one go
  assertEquals(T.help.includes('tonight"\n⏱️'), true); // "cooking for 3" and "15 minutes" on separate lines
});

Deno.test("cooked something else: each food with several packs gets its own question", async () => {
  const { sortAnswer } = await import("../_shared/cooked-other.ts");
  const items = [
    { id: "a", name: "Chicken slices", status: "unopened" },
    { id: "b", name: "Farfalle", status: "unopened" },
    { id: "c", name: "Penne", status: "partly" },
    { id: "d", name: "Tomato passata", status: "unopened" },
    { id: "e", name: "Mozzarella", status: "unopened" },
    { id: "f", name: "Parmesan", status: "unopened" },
  ];
  const answer = {
    dish: "chicken pasta",
    used: [
      { food: "chicken", options: [0], amount: "all" as const },
      { food: "pasta", options: [1, 2], amount: "some" as const },
      { food: "tomato sauce", options: [3], amount: "some" as const },
      { food: "cheese", options: [4, 5], amount: "some" as const },
    ],
  };
  const asked = sortAnswer(answer, items, true);
  // One question for the pasta, then one for the cheese; nothing is taken
  // off either until they tap.
  assertEquals(asked.picks.map((k) => [k.no, k.food]), [[0, "pasta"], [1, "cheese"]]);
  assertEquals(asked.picks[0].options.map((o) => o.id), ["b", "c"]);
  assertEquals(asked.used.map((d) => d.id), ["a", "d"]);
  // In a correction there are no questions: the pack that goes off soonest.
  assertEquals(sortAnswer(answer, items, false).picks, []);
  assertEquals(sortAnswer(answer, items, false).used.map((d) => d.id), ["a", "b", "d", "e"]);
});

Deno.test("storage: if in doubt, the fridge", async () => {
  const { storageFor } = await import("../_shared/receipts.ts");
  assertEquals(storageFor("dairy", "pantry", 0.95), "fridge"); // blueberry skyr
  assertEquals(storageFor("bread", "pantry", 0.6), "fridge"); // piadina, unsure
  assertEquals(storageFor("fruit_veg_hardy", "somewhere", 0.9), "fridge"); // unknown place
  assertEquals(storageFor("pantry", "pantry", 0.95), "pantry"); // dry pasta stays
  assertEquals(storageFor("dairy", "freezer", 0.95), "freezer");
});

Deno.test("how much is left: plain words for each pack", async () => {
  const { T } = await import("../_shared/texts.ts");
  assertEquals(T.amountUnopened(1), "unopened");
  assertEquals(T.amountUnopened(2), "2 packs, unopened");
});

Deno.test("opened jars and tins go in the fridge, dry goods stay", async () => {
  const { fridgeOnceOpen } = await import("../_shared/opened.ts");
  assertEquals(fridgeOnceOpen("Tomato passata", "pantry", "pantry"), true);
  assertEquals(fridgeOnceOpen("Tinned chickpeas", "pantry", "pantry"), true);
  assertEquals(fridgeOnceOpen("Penne pasta", "pantry", "pantry"), false);
  assertEquals(fridgeOnceOpen("Tomato passata", "pantry", "fridge"), false); // already there
});

Deno.test("eggs: two boxes of six are 12", async () => {
  const { pieces } = await import("../_shared/fridge-view.ts");
  assertEquals(pieces(2, "x6"), 12);
  assertEquals(pieces(1, "x6"), 6);
  assertEquals(pieces(2, "150 g"), null);
  assertEquals(pieces(1, null), null);
});

Deno.test("eggs: said as individual eggs", async () => {
  const { T } = await import("../_shared/texts.ts");
  assertEquals(T.amountPieces(12, "Organic eggs"), "12 individual eggs, unopened");
  assertEquals(T.piecesOf(4, "Yoghurt"), "4 individual pieces");
});

Deno.test("allergies in chat: one entry per thing named, removable on its own", async () => {
  const { toEntries } = await import("../_shared/exclusions.ts");
  const { matchRemovals, savedLines } = await import("../_shared/diet-change.ts");
  const entries = toEntries("allergy", [
    { named: "kiwi", english: "kiwi", italian: "" },
    { named: "kiwi", english: "kiwi juice", italian: "succo di kiwi" },
    { named: "stone fruit", english: "peach", italian: "pesca" },
  ], ["kiwi", "stone fruit"]);
  assertEquals(entries.map((e) => e.label), ["kiwi", "stone fruit"]);
  assertEquals(entries[0].words, ["kiwi", "kiwi juice", "succo di kiwi"]);
  assertEquals(entries[1].shown, ["peach"]);

  const saved = {
    consent: { allergy: true, diet: true },
    allergens: ["Milk or lactose", "peanuts"],
    diets: ["Vegetarian"],
    entries,
  };
  const item = (group: string, label: string) => ({ kind: "allergy" as const, group, label, ingredients: [] });
  const r = matchRemovals(saved, [item("milk", "dairy"), item("", "kiwi"), item("", "mango")]);
  assertEquals(r.allergens, ["Milk or lactose"]);
  assertEquals(r.entries, [0]);
  assertEquals(r.missing, ["mango"]);
  assertEquals(matchRemovals(saved, [{ ...item("vegetarian", "vegetarian"), kind: "diet" }]).diets, ["Vegetarian"]);
  assertEquals(savedLines(saved), [
    "🚫 Allergies and intolerances: milk or lactose, peanuts, kiwi, stone fruit",
    "🥗 Diet: vegetarian",
  ]);
});

Deno.test("owner tools: every command is listed in /owner", async () => {
  const { T } = await import("../_shared/texts.ts");
  const code = await Deno.readTextFile(new URL("../_shared/owner.ts", import.meta.url));
  const commands = [...code.matchAll(/case "(\/[a-z]+)"/g)].map((m) => m[1]).filter((c) => c !== "/owner");
  for (const c of commands) assertEquals(T.ownerHelp.includes(c), true, c);
});

Deno.test("freezer: days to cook after defrosting, the safe end of each window", async () => {
  const { thawDays } = await import("../_shared/freezer.ts");
  assertEquals(thawDays("Chicken breast", "raw_meat"), 1);
  assertEquals(thawDays("Minced beef", "raw_meat"), 1);
  assertEquals(thawDays("Salmon fillet", "raw_meat"), 1);
  assertEquals(thawDays("Beef steak", "raw_meat"), 3);
  assertEquals(thawDays("Lamb chops", "raw_meat"), 3);
  assertEquals(thawDays("Frozen peas", "steam_veg"), 2);
});

Deno.test("matching a food word to item names", async () => {
  const { nameMatches } = await import("../_shared/find-items.ts");
  assertEquals(nameMatches("chicken", "Chicken wings"), true);
  assertEquals(nameMatches("eggs", "Organic eggs"), true);
  assertEquals(nameMatches("egg", "Eggplant"), false);
  assertEquals(nameMatches("mince", "Minced beef"), false); // the small model handles this one
  assertEquals(nameMatches("latte", "Whole milk"), true); // common Italian words, in code
  assertEquals(nameMatches("latte", "Oat drink"), false);
});

Deno.test("freeze offer: only the meat that won't fit before its date, one a day", async () => {
  const { freezeCandidates } = await import("../_shared/freezer.ts");
  const today = "2026-11-01";
  const d = (n: number) => ({ est_use_by: new Date(Date.parse(`${today}T00:00:00Z`) + n * 86400000), n });
  // Due today, tomorrow, tomorrow, tomorrow: tonight and tomorrow are covered, two are extra.
  assertEquals(freezeCandidates([d(0), d(1), d(1), d(1)], today).length, 2);
  // Due today and in 3 days: both fit.
  assertEquals(freezeCandidates([d(0), d(3)], today).length, 0);
  // Two due today: one is extra.
  assertEquals(freezeCandidates([d(0), d(0)], today).length, 1);
});

Deno.test("receipt files: the real type comes from the first bytes", async () => {
  const { sniffType } = await import("../_shared/receipts.ts");
  assertEquals(sniffType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0]), "image/jpeg"), "image/png");
  assertEquals(sniffType(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0, 0, 0, 0, 0, 0, 0, 0]), "image/jpeg"), "application/pdf");
  assertEquals(sniffType(new Uint8Array([0xff, 0xd8, 0xff, 0, 0, 0, 0, 0, 0, 0, 0, 0]), "image/png"), "image/jpeg");
  assertEquals(sniffType(new Uint8Array(12), "image/jpeg"), "image/jpeg");
});

// --- Test suite fixes (2 November) ------------------------------------------------

Deno.test("gluten: soy sauce and other wheat foods are blocked for coeliacs", async () => {
  const { allergenWords } = await import("../_shared/safety.ts");
  const words = allergenWords("gluten");
  for (const food of ["Soy sauce", "Teriyaki glaze", "Egg noodles", "Panko breadcrumbs", "Chicken stock cube"]) assertEquals(isBlocked(food, words), true);
  assertEquals(isBlocked("Basmati rice", words), false);
});

Deno.test("new texts: suggestions to Martin carry a label only", async () => {
  const { T } = await import("../_shared/texts.ts");
  assertEquals(T.ownerFeature("shopping list"), "💡 Someone asked for something Pronto can't do yet: shopping list.");
  assertEquals(T.suggestIt.length < 30, true);
});

Deno.test("think wider: more time and something quicker", async () => {
  const { widerMinutes } = await import("../_shared/meals.ts");
  assertEquals(widerMinutes(30, "more"), 60);
  assertEquals(widerMinutes(60, "more"), 90);
  assertEquals(widerMinutes(30, "less"), 15);
  assertEquals(widerMinutes(15, "less"), 10);
  assertEquals(widerMinutes(30, "stay"), undefined);
});

Deno.test("fridge list: how many were bought, in plain words", async () => {
  const { packWord } = await import("../_shared/fridge-view.ts");
  assertEquals(packWord("Tomato passata", 2), "2 jars");
  assertEquals(packWord("Chickpeas", 3), "3 tins");
  assertEquals(packWord("Olive oil", 2), "2 bottles");
  assertEquals(packWord("Penne pasta", 2), "2 packs");
});

Deno.test("recipes: eggs and meat always fully cooked, checked in code", async () => {
  const { NOT_FULLY_COOKED } = await import("../_shared/meals.ts");
  for (const bad of ["Fry until the yolks are cooked to your liking", "Soft-boiled eggs", "a runny yolk", "Sear until medium-rare", "leave it slightly pink"]) {
    assertEquals(NOT_FULLY_COOKED.test(bad), true);
  }
  for (const bad of ["no need to cook it through, a runny yolk is nice", "not fully set, still runny"]) {
    assertEquals(NOT_FULLY_COOKED.test(bad), true);
  }
  for (const ok of ["Season to taste, then whisk the eggs", "Cook until no longer pink inside", "until the yolk is firm",
    "Cook until there is no runny egg left.", "firm all the way through, with no runny or liquid egg left inside", "the yolk isn't runny", "with no pink left in the middle"]) {
    assertEquals(NOT_FULLY_COOKED.test(ok), false);
  }
});

Deno.test("dates: a weekday only within 6 days, the date after that", async () => {
  const { byWhen } = await import("../_shared/fridge-view.ts");
  const iso = (days: number) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
  assertEquals(byWhen(iso(1), "UTC"), "tomorrow");
  assertEquals(/^[A-Z][a-z]+day$/.test(byWhen(iso(4), "UTC")), true);
  assertEquals(/^\d{1,2} [A-Z][a-z]{2}$/.test(byWhen(iso(10), "UTC")), true);
});

Deno.test("label estimates: meat only from the same animal, never fish", async () => {
  const { meatKind } = await import("../_shared/receipt-flow.ts");
  assertEquals(meatKind("Minced beef NAT.POLPA TRITA"), "beef");
  assertEquals(meatKind("Beef burgers NATUR.HAMB.SCOTT."), "beef");
  assertEquals(meatKind("Chicken slices FETTINE SOTT.POLLO"), "poultry");
  assertEquals(meatKind("Prawn tails CODE SG. MAZZANCOLLA"), null);
  assertEquals(meatKind("Salmon fillet"), null);
});

Deno.test("dish names: no 'garlic-free' unless it's something they avoid", async () => {
  const { plainTitle } = await import("../_shared/meals.ts");
  assertEquals(plainTitle("Garlic-free Prawn and Rocket Pesto Trofie", []), "Prawn and Rocket Pesto Trofie");
  assertEquals(plainTitle("Gluten-free Chicken Rice Bowl", ["wheat", "pasta", "bread"]), "Gluten-free Chicken Rice Bowl");
  assertEquals(plainTitle("Dairy-free Risotto", ["milk", "cheese"]), "Dairy-free Risotto");
  assertEquals(plainTitle("Egg-free Tiramisu", []), "Egg-free Tiramisu");
});

Deno.test("label dates: one that can't be right for the food is not used", async () => {
  const { plausibleLabelDate } = await import("../_shared/receipt-flow.ts");
  const today = new Date().toISOString().slice(0, 10);
  const inDays = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  assertEquals(plausibleLabelDate("raw_meat", today, inDays(4)), true);
  assertEquals(plausibleLabelDate("raw_meat", today, inDays(200)), false); // "18 Jul" on chicken bought today
  assertEquals(plausibleLabelDate("fresh_pasta", today, inDays(40)), true);
  assertEquals(plausibleLabelDate("dairy", today, inDays(-30)), false);
});

Deno.test("stock: pack sizes, recipe amounts and what people see", async () => {
  const { packSize, readAmount, recipeAmount, stateFor, portion } = await import("../_shared/stock.ts");
  assertEquals(packSize("raw_meat", "500 g", 1), { amount: 500, unit: "g" });
  assertEquals(packSize("raw_meat", null, 2), { amount: 800, unit: "g" }); // default 400 g a pack
  assertEquals(packSize("raw_meat", null, 1, "Beef burgers"), { amount: 2, unit: "count" }); // by the piece
  assertEquals(packSize("eggs", "x6", 2), { amount: 12, unit: "count" });
  assertEquals(packSize("dairy", "1 l", 1), { amount: 1000, unit: "ml" });
  assertEquals(readAmount("250 g", "g"), 250);
  assertEquals(readAmount("2 slices (about 70 g)", "g"), 70);
  assertEquals(readAmount("2 burgers", "count"), 2);
  assertEquals(recipeAmount("Minced beef", [{ name: "Minced beef", amount: "250 g" }, { name: "Onion", amount: "1" }], "g"), 250);
  assertEquals(stateFor(0.5), "partly");
  assertEquals(stateFor(0.2), "low");
  assertEquals(stateFor(0.05), "gone");
  assertEquals(portion("pantry", "Penne pasta"), { amount: 80, unit: "g" });
  assertEquals(portion("raw_meat", "Salmon fillet"), { amount: 150, unit: "g" });
});

Deno.test("receipts: a multipack is the whole pack", () => {
  assertEquals(printedSize("YOG.GRECO 4X125G"), "500 g");
  assertEquals(printedSize("TONNO 3X80G"), "240 g");
});

Deno.test("eggs: a count before the name is read too", () => {
  assertEquals(printedSize("10 UOVA ESSELUNGA BIO"), "x10");
  assertEquals(printedSize("UOVAX6 ESS. BIO"), "x6");
});

Deno.test("stock: portions left, for ideas and 'enough for 4?'", async () => {
  const { portionsLeft } = await import("../_shared/stock.ts");
  assertEquals(portionsLeft({ name: "Minced beef", food_group: "raw_meat", pack_size: "500 g", pack_count: 1, est_left: 1 }), 5);
  assertEquals(portionsLeft({ name: "Minced beef", food_group: "raw_meat", pack_size: "500 g", pack_count: 1, est_left: 0.5 }), 2);
  assertEquals(portionsLeft({ name: "Beef burgers", food_group: "raw_meat", pack_size: null, pack_count: 1, est_left: null }), 2);
  assertEquals(portionsLeft({ name: "Organic eggs", food_group: "eggs", pack_size: "x10", pack_count: 1, est_left: 1 }), 10);
});

// 11 November: peanut dishes are blocked for a peanut allergy (satay reached a
// simulated peanut-allergic person through an open reply).
Deno.test("peanut dishes are blocked", () => {
  const words = ["peanut", "arachid", "groundnut", "satay", "gado gado", "kung pao", "pad thai"];
  assertEquals(isBlocked("Yes, satay sauce works well with chicken", words), true);
  assertEquals(isBlocked("Chicken kung pao with rice", words), true);
  assertEquals(isBlocked("Chicken with penne and salad", words), false);
});

// 11 November (independent review): open answers block raw meat, fish and egg dishes in code.
import { EGG_SAFE, RAW_DISH, RAW_EGG, SERVED_RAW } from "../_shared/meals.ts";
Deno.test("open answers: raw dishes are caught", () => {
  const unsafe = (t: string) => SERVED_RAW.test(t) || RAW_DISH.test(t) || (RAW_EGG.test(t) && !EGG_SAFE.test(t));
  assertEquals(unsafe("Beef tartare is lovely with capers and a raw yolk"), true);
  assertEquals(unsafe("Slice it thin for carpaccio"), true);
  assertEquals(unsafe("Make a quick tiramisu with mascarpone"), true);
  assertEquals(unsafe("An egg-free tiramisu works well"), false);
  assertEquals(unsafe("Fry the mince until no pink is left"), false);
});

// --- Engagement review (12 November): your week, quiet mode, kitchen taps -----
import { rhythmLine, streak, weekLines, weekStart } from "../_shared/week.ts";
import { emptyListMessage, silence } from "../_shared/quiet.ts";
import { changeAllowed } from "../_shared/kitchen.ts";
import { forApp } from "../_shared/app-channel.ts";
import { isSunday, weeklyText } from "../_shared/weekly.ts";
import { APP_T, T as TEXTS } from "../_shared/texts.ts";

const day = (s: string) => new Date(`${s}T12:00:00Z`);

Deno.test("week: starts on Monday in the person's own time zone", () => {
  assertEquals(weekStart(day("2026-11-12"), "Europe/Rome"), "2026-11-09"); // a Thursday
  assertEquals(weekStart(day("2026-11-09"), "Europe/Rome"), "2026-11-09"); // a Monday
  assertEquals(weekStart(day("2026-11-15"), "Europe/Rome"), "2026-11-09"); // a Sunday
  // Sunday 23:30 in Rome is still that week; the same moment in Auckland is already Monday.
  const lateSunday = new Date("2026-11-15T22:30:00Z");
  assertEquals(weekStart(lateSunday, "Europe/Rome"), "2026-11-09");
  assertEquals(weekStart(lateSunday, "Pacific/Auckland"), "2026-11-16");
});

Deno.test("streak: counts days, and today unfinished is never a miss", () => {
  assertEquals(streak([], [], "2026-11-13").days, 0);
  assertEquals(streak(["2026-11-13"], [], "2026-11-13").days, 1);
  assertEquals(streak(["2026-11-13"], [], "2026-11-13").today, true);
  assertEquals(streak(["2026-11-12", "2026-11-11"], [], "2026-11-13").days, 2);
  assertEquals(streak(["2026-11-13", "2026-11-12", "2026-11-11"], [], "2026-11-13").days, 3);
});

Deno.test("streak: a missed day uses a freeze (start with 1, +1 per 7 days, max 2); days away are skipped", () => {
  // Missed the 11th only: the freeze covers it.
  const one = streak(["2026-11-13", "2026-11-12", "2026-11-10", "2026-11-09"], [], "2026-11-13");
  assertEquals(one.days, 4);
  assertEquals(one.frozen, ["2026-11-11"]);
  assertEquals(one.freezes, 0);
  // Missed the 8th and the 11th, only one freeze: the run restarts after the 11th.
  assertEquals(streak(["2026-11-13", "2026-11-12", "2026-11-10", "2026-11-09", "2026-11-07"], [], "2026-11-13").days, 2);
  // 7 days in a row earn a second freeze: two misses are covered.
  const week = ["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06", "2026-11-07", "2026-11-09", "2026-11-11"];
  assertEquals(streak(week, [], "2026-11-11").days, 9);
  // Away 5 to 11 November: neither counts nor breaks.
  const away = ["2026-11-05", "2026-11-06", "2026-11-07", "2026-11-08", "2026-11-09", "2026-11-10", "2026-11-11"];
  assertEquals(streak(["2026-11-13", "2026-11-12", "2026-11-04", "2026-11-03"], away, "2026-11-13").days, 4);
  // Yesterday missed, today not yet done: the run before still stands.
  assertEquals(streak(["2026-11-11", "2026-11-10"], [], "2026-11-13").days, 2);
  // Long gone: nothing.
  assertEquals(streak(["2026-10-01"], [], "2026-11-13").days, 0);
});

Deno.test("week: the words say only what is known, and nothing when there is nothing", () => {
  assertEquals(weekLines({ meals: 0, used: 0, usedEur: 0, days: 0, today: false }), []);
  assertEquals(weekLines({ meals: 1, used: 1, usedEur: 0.6, days: 1, today: true }), [
    "1 meal cooked from your kitchen", "1 fresh food finished before its date",
  ]);
  assertEquals(weekLines({ meals: 4, used: 9, usedEur: 23.4, days: 3, today: true }), [
    "4 meals cooked from your kitchen", "9 fresh foods finished before their date (about €23 of food)",
  ]);
  // Someone who only added receipts this week still sees that counted (month-1 personas).
  assertEquals(weekLines({ meals: 0, used: 0, usedEur: 0, days: 0, today: false, receipts: 1 }), ["1 receipt added"]);
  assertEquals(weekLines({ meals: 0, used: 0, usedEur: 0, days: 0, today: false, receipts: 2 }), ["2 receipts added"]);
  // A run is mentioned from the second week only, and never as something to lose.
  assertEquals(rhythmLine({ meals: 0, used: 0, usedEur: 0, days: 1, today: true }), "");
  assertEquals(rhythmLine({ meals: 0, used: 0, usedEur: 0, days: 5, today: true }), "Kitchen kept up to date 5 days in a row.");
});

Deno.test("weekly summary: no guilt, no pressure, no claim about money saved", () => {
  const texts = [
    weeklyText({ meals: 0, used: 0, usedEur: 0, days: 0, today: false }),
    weeklyText({ meals: 4, used: 9, usedEur: 23.4, days: 3, today: true }),
    TEXTS.silenceCheck, TEXTS.silenceKept, TEXTS.lowFridge, TEXTS.lowFridgeLater, TEXTS.firstReceiptNudge,
    TEXTS.weekStopped, TEXTS.binned("spinach"), TEXTS.keptPastDate("spinach"),
  ].join("\n");
  assertEquals(/\bsaved?\b|streak|don't (lose|break)|keep it (up|going)|last chance|hurry|only \d+ (days?|hours?) left|you (missed|forgot|failed|wasted)|miss(ed)? (a|your)/i.test(texts), false);
  assertEquals(weeklyText({ meals: 0, used: 0, usedEur: 0, days: 0, today: false }).includes("that's fine"), true);
  assertEquals(isSunday("Europe/Rome", day("2026-11-15")), true);
  assertEquals(isSunday("Europe/Rome", day("2026-11-12")), false);
});

Deno.test("quiet mode: asks once after 3 silent days, then rests until they come back", () => {
  const now = day("2026-11-12");
  const base = { approvedAt: day("2026-10-20"), keptGoingAt: null, askedAt: null, ideasSince: true };
  assertEquals(silence({ ...base, lastSeen: day("2026-11-10") }, now), "active");
  assertEquals(silence({ ...base, lastSeen: day("2026-11-08") }, now), "ask");
  // Asked already since they were last here: never the same question twice.
  assertEquals(silence({ ...base, lastSeen: day("2026-11-08"), askedAt: day("2026-11-11") }, now), "resting");
  // They came back after the question: everything is on again.
  assertEquals(silence({ ...base, lastSeen: day("2026-11-12"), askedAt: day("2026-11-11") }, now), "active");
  // Silent again later: the old question doesn't count, so one new question.
  assertEquals(silence({ ...base, lastSeen: day("2026-11-08"), askedAt: day("2026-11-01") }, now), "ask");
  // Nothing was sent to be silent about (an empty list): rest without asking.
  assertEquals(silence({ ...base, lastSeen: day("2026-11-08"), ideasSince: false }, now), "resting");
});

Deno.test("quiet mode: after [Keep going], a reader who doesn't tap isn't asked again for a week", () => {
  const now = day("2026-11-12");
  const kept = { approvedAt: day("2026-10-20"), keptGoingAt: day("2026-11-07"), askedAt: day("2026-11-07"), ideasSince: true };
  assertEquals(silence({ ...kept, lastSeen: day("2026-11-07") }, now), "active"); // 5 days
  assertEquals(silence({ ...kept, lastSeen: day("2026-11-07") }, day("2026-11-15")), "ask"); // 8 days
  // Never used at all, approved long ago and no ideas ever sent: rest.
  assertEquals(silence({ lastSeen: null, approvedAt: day("2026-10-20"), keptGoingAt: null, askedAt: null, ideasSince: false }, now), "resting");
  assertEquals(silence({ lastSeen: null, approvedAt: null, keptGoingAt: null, askedAt: null, ideasSince: false }, now), "active");
});

Deno.test("empty list: one reminder for a first receipt, one question per missing receipt", () => {
  const now = day("2026-11-12");
  const none = { receipts: 0, lastReceiptAt: null, lowAskedAt: null, firstNudged: false };
  assertEquals(emptyListMessage({ ...none, approvedAt: day("2026-11-11") }, now), null); // only a day in
  assertEquals(emptyListMessage({ ...none, approvedAt: day("2026-11-09") }, now), "first_receipt");
  assertEquals(emptyListMessage({ ...none, approvedAt: day("2026-11-01"), firstNudged: true }, now), null);
  const some = { receipts: 2, approvedAt: day("2026-10-20"), firstNudged: false };
  assertEquals(emptyListMessage({ ...some, lastReceiptAt: day("2026-11-01"), lowAskedAt: null }, now), "low_fridge");
  // Asked since the last receipt and ignored: not asked again.
  assertEquals(emptyListMessage({ ...some, lastReceiptAt: day("2026-11-01"), lowAskedAt: day("2026-11-08") }, now), null);
  // A new receipt came and has been used up: one new question.
  assertEquals(emptyListMessage({ ...some, lastReceiptAt: day("2026-11-10"), lowAskedAt: day("2026-11-08") }, now), "low_fridge");
});

Deno.test("kitchen taps: only changes that fit the food", () => {
  const fridge = { status: "full", storage: "fridge" }, frozen = { status: "full", storage: "freezer" };
  assertEquals(changeAllowed("finished", fridge), true);
  assertEquals(changeAllowed("binned", frozen), true);
  assertEquals(changeAllowed("froze", fridge), true);
  assertEquals(changeAllowed("froze", frozen), false);
  assertEquals(changeAllowed("took_out", frozen), true);
  assertEquals(changeAllowed("took_out", fridge), false);
  assertEquals(changeAllowed("opened", frozen), false);
  assertEquals(changeAllowed("finished", { status: "gone", storage: "fridge" }), false);
  assertEquals(changeAllowed("delete everything", fridge), false);
  // Taking back a tap on Opened or Froze (26 Dec).
  assertEquals(changeAllowed("unopened", { status: "partly", storage: "fridge" }), true);
  assertEquals(changeAllowed("unopened", { status: "low", storage: "fridge" }), true);
  assertEquals(changeAllowed("unopened", fridge), false);
  assertEquals(changeAllowed("unopened", { status: "partly", storage: "freezer" }), false);
  assertEquals(changeAllowed("unfroze", frozen), true);
  assertEquals(changeAllowed("unfroze", fridge), false);
});

Deno.test("app wording: nothing points to Telegram's buttons or commands", () => {
  for (const [key, text] of Object.entries(APP_T)) {
    assertEquals(typeof (TEXTS as any)[key], "string", `${key} must replace a fixed message`);
    assertEquals(/telegram|📎|❓|\/start|\/fridge|\/help|buttons below|in this chat|swipe/i.test(text!), false, key);
  }
  assertEquals(forApp(TEXTS.notUnderstood), APP_T.notUnderstood);
  assertEquals(forApp(`${TEXTS.youreIn}\n\n${TEXTS.photoTip}\n\n${TEXTS.buttonsHint}`), `${APP_T.youreIn}\n\n${TEXTS.photoTip}\n\n${APP_T.buttonsHint}`);
  // Anything else passes through untouched, including what the AI wrote.
  assertEquals(forApp("Tonight (1 serving)\n\n1. 🍝 Pasta al pomodoro"), "Tonight (1 serving)\n\n1. 🍝 Pasta al pomodoro");
  assertEquals(forApp(TEXTS.healthConcern), TEXTS.healthConcern);
  assertEquals(forApp(TEXTS.leaveDone), TEXTS.leaveDone);
});

Deno.test("app users get the privacy answer that matches the app", async () => {
  const { forApp } = await import("../_shared/app-channel.ts");
  const { T } = await import("../_shared/texts.ts");
  const out = forApp(T.privacy);
  if (out.includes("don't store the receipt image")) throw new Error("app privacy answer still says no image is stored");
  if (!out.includes("48 hours")) throw new Error("app privacy answer missing the 48 hours");
});

// Resilience plan (docs/plans/resilience-plan.md): how sure Pronto is that a food is still there.
Deno.test("belief: silence means more from someone who logs often, and the freezer keeps", async () => {
  const { beliefOf } = await import("../_shared/belief.ts");
  const day = 86400000, now = Date.UTC(2026, 10, 20);
  const salad = (daysAgo: number, extra = {}) => ({
    id: "x", name: "Mixed salad", food_group: "leafy", storage: "fridge", status: "full", is_staple: false,
    est_left: null, confidence: null, created_at: new Date(now - daysAgo * day), checked_at: null, est_use_by: null, ...extra,
  });
  // Bought today: sure, whoever it is.
  assertEquals(beliefOf(salad(0), 0, now).belief, "sure");
  // Five days of silence: a diligent logger probably still has it; someone who never logs probably doesn't.
  const diligent = beliefOf(salad(5), 1, now).p, silent = beliefOf(salad(5), 0, now).p;
  assertEquals(diligent > silent, true);
  assertEquals(beliefOf(salad(9), 0, now).belief, "probably_gone");
  // Confirmed yesterday: sure again.
  assertEquals(beliefOf(salad(9, { checked_at: new Date(now - 1 * day) }), 0, now).belief, "sure");
  // Running low counts against it.
  assertEquals(beliefOf(salad(2, { status: "low" }), 0.5, now).p < beliefOf(salad(2), 0.5, now).p, true);
  // The freezer doesn't fade with time; the cupboard fades slowly (it gets used too).
  assertEquals(beliefOf(salad(60, { storage: "freezer" }), 0, now).belief, "sure");
  assertEquals(beliefOf(salad(5, { name: "Rice", food_group: "pantry", storage: "pantry" }), 0, now).belief === "probably_gone", false);
  assertEquals(beliefOf(salad(120, { name: "Rice", food_group: "pantry", storage: "pantry" }), 0, now).belief, "probably_gone");
});

Deno.test("whole-list messages: clearing and checking are recognised, ordinary updates aren't", async () => {
  const { CLEAR_ALL, CHECK_ME } = await import("../_shared/free-text.ts");
  for (const t of ["I threw everything away", "my fridge broke, I lost everything in it", "the fridge is empty", "clear my list"]) assertEquals(CLEAR_ALL.test(t), true, t);
  for (const t of ["finished the milk", "threw away the salad", "I'm leaving the pilot"]) assertEquals(CLEAR_ALL.test(t), false, t);
  for (const t of ["update my fridge", "ate most of the stuff", "used some veg", "my list is wrong", "quick check"]) assertEquals(CHECK_ME.test(t), true, t);
  for (const t of ["finished the yoghurt", "what can I cook?"]) assertEquals(CHECK_ME.test(t), false, t);
});

Deno.test("list complaints and message-volume complaints are told apart", async () => {
  const { NOT_HAVE, TOO_MANY, CLEAR_ALL, CHECK_ME } = await import("../_shared/free-text.ts");
  for (const t of ["I don't have that anymore", "I already ate it", "that's not in my fridge", "dont have any of that"]) assertEquals(NOT_HAVE.test(t), true, t);
  for (const t of ["I have eggs", "do I have enough milk?"]) assertEquals(NOT_HAVE.test(t), false, t);
  for (const t of ["too many messages", "please stop messaging me", "fewer messages please"]) assertEquals(TOO_MANY.test(t), true, t);
  assertEquals(TOO_MANY.test("too many eggs"), false);
  assertEquals(CLEAR_ALL.test("everything on that list is gone lol"), true);
  assertEquals(CHECK_ME.test("I haven't updated this in ages"), true);
});

Deno.test("learnPace: only answers that contradict the typical pace move it, within limits", async () => {
  const { learnPace } = await import("../_shared/belief.ts");
  assertEquals(learnPace([]), {});
  const fast = learnPace([{ group: "eggs", days: 3, typical: 9, gone: true }, { group: "eggs", days: 4, typical: 9, gone: true }]);
  if (!(fast.eggs < 1 && fast.eggs >= 0.4)) throw new Error(`eggs ${fast.eggs}`);
  assertEquals(learnPace([{ group: "dairy", days: 10, typical: 6, gone: true }, { group: "dairy", days: 2, typical: 6, gone: false }]), {});
  const slow = learnPace([{ group: "bread", days: 30, typical: 3, gone: false }]);
  if (!(slow.bread > 1 && slow.bread <= 1.6)) throw new Error(`bread ${slow.bread}`);
});

Deno.test("CHECK_ME and NOT_HAVE catch vague and Italian updates", async () => {
  const { CHECK_ME, NOT_HAVE } = await import("../_shared/free-text.ts");
  for (const t of ["ate a lot this week", "we finished loads", "everything is different now"]) if (!CHECK_ME.test(t)) throw new Error(t);
  for (const t of ["non ce l'ho più", "l'ho finito"]) if (!NOT_HAVE.test(t)) throw new Error(t);
  if (CHECK_ME.test("what can I cook tonight")) throw new Error("false positive");
});

Deno.test("calibrate: raises mid chances, keeps order, leaves raw meat alone", async () => {
  const { calibrate } = await import("../_shared/belief.ts");
  const xs = [0.05, 0.3, 0.5, 0.75, 0.95].map((p) => calibrate(p, "dairy"));
  for (let i = 1; i < xs.length; i++) if (!(xs[i] > xs[i - 1])) throw new Error("order");
  if (!(calibrate(0.5, "dairy") > 0.7)) throw new Error("mid");
  assertEquals(calibrate(0.4, "raw_meat"), 0.4);
});

// Martin's real message, 17 Nov: opened foods must stay in the fridge.
import { isOpened, openedFoods } from "../_shared/verbs.ts";
Deno.test("opened foods are kept apart from what was eaten", () => {
  const a = openedFoods("Last night I ate dinner and had the spicy chicken wings, opened the rocket, and opened the cherry tomatoes");
  assertEquals(a.opened, ["rocket", "cherry tomatoes"]);
  assert(/chicken wings/.test(a.rest) && !/rocket|tomato/.test(a.rest));
  assertEquals(openedFoods("opened the rocket and the tomatoes").opened, ["rocket", "tomatoes"]);
  assertEquals(openedFoods("I finished the milk and opened the yoghurt").opened, ["yoghurt"]);
  assert(/milk/.test(openedFoods("I finished the milk and opened the yoghurt").rest));
  assertEquals(openedFoods("ho aperto la rucola e ho finito il latte").opened, ["rucola"]);
  assertEquals(openedFoods("had pasta with chicken").opened, []);
  assert(isOpened("Cherry tomatoes 250g", ["cherry tomatoes"]));
  assert(!isOpened("Spicy chicken wings", ["rocket", "cherry tomatoes"]));
});

// One shelf-life strategy for every food (Martin, 17 Nov).
import { estimateDays, nearDateDiscount } from "../_shared/shelf-life.ts";
import { frozenOnlyIfSaid } from "../_shared/receipts.ts";
Deno.test("shelf life: per-product estimate within safety limits", () => {
  assertEquals(estimateDays("raw_meat", 6), 4); // raw meat and fish: never above 4 days without a pack date
  assertEquals(estimateDays("cured_meat", 30), 30); // vacuum-packed speck keeps weeks
  assertEquals(estimateDays("bread", 21), 21); // packaged piadina
  assertEquals(estimateDays("leafy", undefined), 2); // no estimate: cautious fallback
  assertEquals(estimateDays("dairy", 0), 7);
});
Deno.test("shelf life: discounts and the freezer", () => {
  assert(nearDateDiscount("raw_meat", 6, 2.4));
  assert(!nearDateDiscount("raw_meat", 6, 0.5));
  assert(!nearDateDiscount("pantry", 6, 3));
  assertEquals(frozenOnlyIfSaid({ storage: "freezer", food_group: "raw_meat", raw_text: "CODE GAMBERI ROSSI", name: "Red shrimp tails" }), "fridge");
  assertEquals(frozenOnlyIfSaid({ storage: "freezer", food_group: "raw_meat", raw_text: "GAMBERI SURGELATI", name: "Frozen prawns" }), "freezer");
  assertEquals(frozenOnlyIfSaid({ storage: "freezer", food_group: "fruit_veg_hardy", raw_text: "AVOCADO", name: "Avocado" }), "fridge");
});

// Pieces or packs, from the person's own words (Martin, 18 Nov).
import { unitSaid } from "../_shared/free-text.ts";
Deno.test("count unit: pieces vs packs, never guessed", () => {
  assertEquals(unitSaid("I ate one of the 4 piadina pieces", "packs"), "pieces");
  assertEquals(unitSaid("I have 2 packs of ham left"), "packs");
  assertEquals(unitSaid("only 3 eggs left"), "pieces");
  assertEquals(unitSaid("we have 3 piadine left"), "unclear");
  assertEquals(unitSaid("3 yoghurt pots left from the pack", "pieces"), "pieces");
});

// Ideas by number, with a change (Martin's video, 17 Nov).
import { ideaNumber } from "../_shared/free-text.ts";
Deno.test("idea by number, with an optional change", () => {
  assertEquals(ideaNumber("Number 1 but replace the spinach with broccoli"), { idea: 1, tweak: "replace the spinach with broccoli" });
  assertEquals(ideaNumber("2"), { idea: 2, tweak: "" });
  assertEquals(ideaNumber("the second one please"), { idea: 2, tweak: "" });
  assertEquals(ideaNumber("3 eggs left"), null);
  assertEquals(ideaNumber("I ate 2 apples"), null);
});

// Personal date learning (Martin, 18 Nov): shorter at once, longer after 2.
import { personalDays } from "../_shared/shelf-life.ts";
Deno.test("personal dates: shorter at once, longer only after 2, raw meat capped", () => {
  assertEquals(personalDays("bread", 21, []), 21);
  assertEquals(personalDays("bread", 21, [14]), 14); // one shorter correction: used
  assertEquals(personalDays("bread", 21, [32]), 21); // one longer: not yet
  assertEquals(personalDays("bread", 21, [32, 30]), 30); // two longer: the shorter of the two
  assertEquals(personalDays("bread", 21, [32, 18]), 21); // mixed: keep the estimate
  assertEquals(personalDays("raw_meat", 4, [7, 7]), 4); // raw meat: never above 4 without the pack date
});

// Morning follow-up on reports (Martin, 18 November).
import { feedbackLine } from "../_shared/report.ts";
Deno.test("feedback: fixed, built and not reproduced each get one line; others none", () => {
  const fixed = feedbackLine({ kind: "bug", status: "fixed", what: "Opened rocket disappeared", fix_note: "Opened foods now stay in your fridge." });
  assert(fixed?.includes("we fixed it") && fixed.includes("Opened foods now stay"));
  assert(feedbackLine({ kind: "idea", status: "built", what: "Dark mode", fix_note: null })?.includes("is now in Pronto"));
  assert(feedbackLine({ kind: "bug", status: "not_reproduced", what: "x".repeat(200), fix_note: null })?.includes("…"));
  assertEquals(feedbackLine({ kind: "bug", status: "needs_martin", what: "Login", fix_note: null }), null);
  assertEquals(feedbackLine({ kind: "bug", status: "new", what: "Login", fix_note: null }), null);
});

// --- Weekly email words --------------------------------------------------------
import { dayWord, emailText } from "../_shared/weekly-email-text.ts";

Deno.test("weekly email: days said from Sunday", () => {
  assertEquals([0, 1, 2, 6].map((d) => dayWord(d, 0)), ["today", "tomorrow", "Tuesday", "Saturday"]);
});

Deno.test("weekly email: soonest first, at most 12 lines", () => {
  const t = emailText(Array.from({ length: 14 }, (_, i) => ({ name: `Food ${i}`, days_left: i % 7 })), 0);
  assert(t.includes("and 2 more in the app"));
  assert(!t.includes("Saturday"));
  assert(t.includes("turn") || t.includes("Turn off"));
});

// --- Use-up plan -----------------------------------------------------------------
import { makePlan, mealDays } from "../_shared/plan-core.ts";

Deno.test("plan: a ripe avocado joins tonight as a side; one that keeps doesn't (Martin, 22 Nov)", () => {
  const t = "2026-11-22";
  const d = (n: number) => new Date(Date.parse(`${t}T00:00:00Z`) + n * 864e5);
  const it = (name: string, g: string, n: number) => ({ id: name, name, food_group: g, est_use_by: d(n), portions: 1 });
  const p = makePlan([it("Minced beef", "raw_meat", 1), it("Avocado", "fruit_veg_hardy", 0), it("Spinach", "leafy", 1), it("Potatoes", "fruit_veg_hardy", 20)], t, 1, mealDays(1, 1));
  assertEquals(p.meals[0].main.map((i) => i.name), ["Minced beef"]);
  assertEquals(p.meals[0].sides.map((i) => i.name), ["Avocado", "Spinach"]);
  assertEquals(p.tonightSides.map((i) => i.name), ["Avocado", "Spinach"]);
});

Deno.test("plan: earliest date first, every main food has a meal, nothing to freeze when it fits", () => {
  const t = "2026-11-18";
  const d = (n: number) => new Date(Date.parse(`${t}T00:00:00Z`) + n * 864e5);
  const it = (name: string, g: string, n: number) => ({ id: name, name, food_group: g, est_use_by: d(n), portions: 1 });
  const p = makePlan([it("Beef burgers", "raw_meat", 3), it("Minced beef", "raw_meat", 3), it("Tortellini", "fresh_pasta", 4), it("Rocket", "leafy", 0)], t, 1, mealDays(1, 1));
  assertEquals(p.meals.map((m) => m.main[0].name), ["Beef burgers", "Minced beef", "Tortellini"]);
  assertEquals(p.freeze.length + p.freezeLater.length, 0);
  assertEquals(p.tonightSides.map((i) => i.name), ["Rocket"]);
  assert(p.tonight.length === 3);
});

Deno.test("plan: more meat than dinners before the date means freeze one today", () => {
  const t = "2026-11-18";
  const d = (n: number) => new Date(Date.parse(`${t}T00:00:00Z`) + n * 864e5);
  const it = (name: string, n: number) => ({ id: name, name, food_group: "raw_meat", est_use_by: d(n), portions: 1 });
  const p = makePlan([it("Burgers", 1), it("Mince", 1), it("Chicken", 2), it("Pork", 2)], t, 1, mealDays(1, 1));
  assertEquals(p.meals.length, 3);
  assertEquals(p.freeze.length, 1);
});

// Thrown away is kept apart from finished (Martin, 23 Nov).
import { binnedFoods } from "../_shared/verbs.ts";
Deno.test("thrown-away foods are read in code", () => {
  assertEquals(binnedFoods("I threw away the milk"), ["milk"]);
  assertEquals(binnedFoods("threw out the ham and the rocket"), ["ham", "rocket"]);
  assertEquals(binnedFoods("the yogurt went off"), ["yogurt"]);
  assertEquals(binnedFoods("ho buttato il latte"), ["latte"]);
  assertEquals(binnedFoods("I finished the milk and threw away the bread"), ["bread"]);
  assertEquals(binnedFoods("finished the pasta"), []);
  assert(isOpened("Fresh milk", binnedFoods("I threw the milk away")));
});

// Honest streak, Duolingo style (Martin, 23 Nov).
import { streakRisk } from "../_shared/week.ts";
Deno.test("streak: frozen days never add, no freezes left resets, risk is flagged", () => {
  // Active 3 days, 1 missed (frozen), active again: 4, not 5.
  const r = streak(["2026-11-10", "2026-11-11", "2026-11-12", "2026-11-14"], [], "2026-11-14");
  assertEquals(r.days, 4);
  assertEquals(r.frozen, ["2026-11-13"]);
  // Out of freezes: the next miss starts again from 0.
  const g = streak(["2026-11-10", "2026-11-11", "2026-11-13", "2026-11-14"], [], "2026-11-15");
  assertEquals(g.freezes, 0);
  assertEquals(streakRisk(g, "2026-11-15"), "reset");
  assertEquals(streak(["2026-11-10", "2026-11-11", "2026-11-13", "2026-11-14"], [], "2026-11-16").days, 0);
  // Missed yesterday, freezes left, today not done: warned.
  const f = streak(["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06", "2026-11-07"], [], "2026-11-09");
  assertEquals(streakRisk(f, "2026-11-09"), "freeze");
  // Done today, or a 1-day streak: no warning.
  assertEquals(streakRisk(streak(["2026-11-09", "2026-11-08"], [], "2026-11-09"), "2026-11-09"), null);
  assertEquals(streakRisk(streak(["2026-11-08"], [], "2026-11-09"), "2026-11-09"), null);
});

Deno.test("typed request: foods asked for and cooking time (request-match check, 2 Dec)", async () => {
  const { asksFor, minutesAsked } = await import("../_shared/meals.ts");
  assert(asksFor("What I want: something with the prawns", "Prawn tails"));
  assert(asksFor("What I want: use the minced beef", "Minced beef"));
  assert(asksFor("What I want: chicken", "Chicken slices"));
  assert(asksFor("ideas with rocket", "Rocket"));
  assert(asksFor("What I want: something with eggs and rice", "Basmati rice") && asksFor("What I want: use up the last courgettes", "Courgettes"));
  assert(!asksFor("What I want: leave out the milk, my son gets a rash", "Whole milk") && !asksFor("What I want: Peanuts are dangerous for my guest", "Peanuts"));
  assert(asksFor("What I want: salmon for dinner tonight", "Salmon fillet") && asksFor("ideas for the salmon", "Salmon"));
  // A food someone can't have is never one they ask for, however it is said (27 Dec).
  for (const s of ["no nuts, my guest is allergic", "my son can\u2019t have milk", "nut-free please", "make it milk free", "I want to keep peanuts out of dinner", "cook something, peanuts are bad for my guest",
    "what can I cook for my guest, peanuts could kill him", "peanuts make my friend ill", "leave out the milk, my son gets a rash", "with peanuts my guest gets unwell", "we shouldn\u2019t use the milk", "my guest mustn't eat eggs",
    "use anything free from gluten", "senza latte per mio figlio", "mia figlia non tollera il latte", "le noci fanno male a mio figlio", "\u{1F6AB} nuts", "don't use the peanuts", "keep away from shellfish"])
    assert(namesLimit(s), s);
  for (const s of ["something with the rocket", "prawns tonight \u{1F364}", "no time tonight, something with the shrimp", "use the bacon rashers", "salmon for dinner tonight", "chicken and rice for dinner", "pasta con zucchine",
    "use up the courgettes", "finish the courgettes before they go off", "something warm for 4", "free-range eggs tonight", "salmone per cena stasera", "a quick recipe with the shrimp", "chicken, not too spicy", "not sure what to do with the chicken", "not too heavy, with the salmon", "something vegetarian with the courgettes", "I feel free tonight, cook the salmon"])
    assert(!namesLimit(s), s);
  assert(!asksFor("What I want: Thai green curry", "Prawn curry onigiri"));
  assert(!asksFor("What I want: Asian", "Basil lemon pesto"));
  assertEquals(minutesAsked("ready in 10 minutes"), 10);
  assertEquals(minutesAsked("quick Thai with the chicken"), 20);
  assertEquals(minutesAsked("Asian"), undefined);
});

// Quick-check rounds and one combined thank-you (Martin, 15 Dec 2026).
import { checkRounds } from "../_shared/check-rounds.ts";
import { feedbackDigest } from "../_shared/report.ts";
Deno.test("quick check: answers within 10 minutes are one round", () => {
  const d = (m: number) => new Date(2026, 11, 15, 12, m);
  assertEquals(checkRounds([]), 0);
  assertEquals(checkRounds([d(0), d(1), d(2)]), 1);
  assertEquals(checkRounds([d(0), d(20), d(21), d(50)]), 3);
});
Deno.test("several answered reports become one message", () => {
  const one = feedbackDigest([{ kind: "bug", status: "fixed", what: "A", fix_note: "Done." }]);
  assert(one?.includes("we fixed it"));
  const many = feedbackDigest([
    { kind: "bug", status: "fixed", what: "A", fix_note: "Done." },
    { kind: "idea", status: "built", what: "B", fix_note: null },
    { kind: "bug", status: "not_reproduced", what: "C", fix_note: null },
  ])!;
  assert(many.startsWith("🛠️ Thanks to your reports, we made 2 changes"));
  assertEquals(many.split("\n\n").length, 5);
});

// Notifications say what they're about (Martin, 17 Dec).
import { expiryPush, fixedPush, ideasPush, pushPayload, streakPush, weekPush } from "../_shared/push-text.ts";
Deno.test("push: ideas name the top dish and fit a lock screen", () => {
  const p = ideasPush({ slot: "lunch", dishes: [{ title: "Chicken and rocket wrap", minutes: 15, uses: 3 }, { title: "x", minutes: 10, uses: 2 }], useToday: [] });
  assertEquals(p.title, "Lunch idea: chicken and rocket wrap");
  assertEquals(p.body, "Uses 3 things you have, ready in 15 min. Pronto has 1 more. Want to see?");
  const d = ideasPush({ slot: "dinner", dishes: [{ title: "Pasta with spinach and ricotta", minutes: 20, uses: 2 }], useToday: ["spinach"] });
  assertEquals(d.title, "Tonight: pasta with spinach and ricotta");
  assertEquals(d.body, "Your spinach is best used today. Want to see?");
  for (const x of [p, d]) { assert(x.title!.length <= 40); assert(x.body!.length <= 90); }
});
Deno.test("push: fixed only names what was fixed", () => {
  assertEquals(fixedPush([{ kind: "bug", what: "Go back in the quick check" }]).title, "Fixed: go back in the quick check");
  assertEquals(fixedPush([{ kind: "bug", what: "a" }, { kind: "idea", what: "b" }]).title, "2 of your reports are fixed");
});
Deno.test("push: details off and sensitive text stay generic", () => {
  const p = expiryPush(["chicken"]);
  assertEquals(pushPayload(p, "", false).title, "Pronto");
  assertEquals(pushPayload({ kind: "answer" }, "Your gluten-free list is saved.", true).title, "Pronto");
  assertEquals(pushPayload({ kind: "answer" }, "Yes, you can freeze the salmon. It keeps 3 months.", true).body, "Yes, you can freeze the salmon");
  assertEquals(pushPayload(streakPush(5, "reset"), "", true).tag, "tavola-streak");
  assertEquals(weekPush({ used: 4, meals: 9, eur: 6.4 }).title, "Your week: €6.40 of food saved");
});

// Pilot measurement: only listed events and safe values are kept (18 Dec).
import { cleanEvent } from "../_shared/track.ts";
Deno.test("track: unknown events, text and old rows are dropped", () => {
  const now = Date.parse("2026-12-18T12:00:00Z");
  const at = "2026-12-18T11:59:00Z";
  assertEquals(cleanEvent({ event: "chat_text", at }, now), null);
  assertEquals(cleanEvent({ event: "screen_viewed", at: "2026-12-10T00:00:00Z" }, now), null);
  const e = cleanEvent({ event: "kitchen_prompt_viewed", at, r: "kitchen", props: { channel: "quick_check", topic: "Still have the spinach?", item: "6787a1ac-d51f-4021-a351-26d5b818361b", extra: "x" } }, now)!;
  assertEquals(e.props.channel, "quick_check");
  assertEquals(e.props.topic, undefined);
  assertEquals((e.props as any).extra, undefined);
  assertEquals(e.props.screen, "kitchen");
});
