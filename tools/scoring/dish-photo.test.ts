// Run: node --experimental-strip-types tools/scoring/dish-photo.test.ts
// A dish gets one of Martin's own photos when one honestly fits (26 Dec), against the real cookbook.
import { readFileSync, readdirSync } from "node:fs";
import { PHOTO_SEEN } from "../../supabase/functions/_shared/photo-seen.ts";
import { dishPhotos, needSeen, photoNeed } from "../../supabase/functions/_shared/dish-photo.ts";
import { gapsOf } from "../../supabase/functions/_shared/photo-gaps.ts";
const dir = new URL("../../supabase/recipes/batches/", import.meta.url);
const R: any[] = readdirSync(dir).filter((f) => f.endsWith(".json")).flatMap((f) => JSON.parse(readFileSync(new URL(f, dir), "utf8")).recipes);
let failed = 0;
const ok = (c: boolean, what: string) => { console.log(`${c ? "PASS" : "FAIL"}  ${what}`); if (!c) failed++; };
const one = (title: string, kind: string, words: string, book = R) => dishPhotos([{ title, kind, words }], book)[0];
const sees = (k: string | null) => k ? PHOTO_SEEN[k].see : [];

const lost = R.filter((r) => dishPhotos([{ title: r.title, kind: r.kind, base: r.id, words: r.foods.join(" ; ").replace(/_/g, " ") }], R)[0] !== r.photo_key);
ok(!lost.length, `every cookbook dish has its own photo: ${R.length - lost.length} of ${R.length}`);
ok(R.every((r) => PHOTO_SEEN[r.photo_key]), "every photo is described (new recipes: run tools/photos/build_seen.py)");

// Martin's screenshot, 26 Dec 18:14: it showed meatball spaghetti, a raspberry cake and radishes.
const shot = dishPhotos([{ title: "Penne cacio e pepe with Grana Padano", kind: "pasta", base: "pasta-cacio-e-pepe", words: "Mezze penne ; Grated Grana Padano" },
  { title: "Crispy fusilli cake with tuna and Grana", kind: "other", words: "Fusilli ; Tuna in water ; Grated Grana Padano" }, { title: "Popcorn-crusted tuna cakes with Grana", kind: "fritters", words: "Microwave popcorn ; Tuna in water ; Grated Grana Padano" }], R);
ok(shot.join() === "cacio_e_pepe,,", `cacio e pepe gets its own photo; the two cakes have none in the gallery: ${shot.map(String)}`);

// The right photo, by eye.
for (const [t, k, w, want] of [
  ["Fusilli cacio e pepe with tuna", "pasta", "Fusilli ; Tuna in water", "cacio_e_pepe"], ["Penne aglio e olio", "pasta", "Penne", "spaghetti_aglio_olio"],
  ["Fusilli and tuna salad", "salad", "Fusilli ; Tuna in water", "pesce_spada_style_tuna_pasta"], ["Chilli con carne", "stew", "Minced beef ; Kidney beans ; Chopped tomatoes", "chili_con_carne"],
  ["Mushroom omelette", "omelette", "Eggs ; Mushrooms", "omelette_champignons_salade"], ["Spinach omelette", "omelette", "Eggs ; Spinach", "omelette_spinach_mozzarella"], ["Potato and onion tortilla", "omelette", "Eggs ; Potatoes ; Onion", "tortilla_espanola"],
  ["Tuna rice bowl with avocado", "bowl", "Tuna ; Rice ; Avocado ; Carrots", "korean_tuna_rice_bowl"], ["Prawn tacos", "tacos", "Tortillas ; Prawns ; Cabbage", "prawn_tacos"], ["Mushroom risotto", "risotto", "Rice ; Mushrooms", "risotto_funghi"],
]) ok(one(t, k, w) === want, `${t} → ${one(t, k, w)}`);

// Words that used to be misread (26 Dec evening).
ok(!sees(one("Pan-fried salmon steak", "fish_plate", "Salmon steak")).some((f) => ["beef_steak", "minced_beef"].includes(f)), "salmon steak never shows beef");
ok(!sees(one("Bean burger", "burger", "Burger buns ; Beans")).some((f) => ["burger", "minced_beef"].includes(f)), "a bean burger never shows a beef one");
ok(one("Creamy pumpkin soup", "soup", "Pumpkin ; Potatoes") !== null, "a pumpkin soup gets a pumpkin soup");
ok(!sees(one("Lentil meatballs", "meatballs", "Lentils ; Breadcrumbs")).includes("meatballs") && !sees(one("Aubergine polpette", "meatballs", "Aubergine ; Breadcrumbs")).includes("meatballs"), "lentil and aubergine balls never show meatballs");
ok(!sees(one("Pizza with spinach and ricotta", "pizza", "Pizza dough ; Spinach ; Ricotta")).includes("gorgonzola"), "no blue cheese that isn't in it");
ok(sees(one("Fusilli with pesto and cherry tomatoes", "pasta", "Fusilli ; Pesto ; Cherry tomatoes")).includes("pesto"), "pesto pasta shows pesto");
ok(one("Toast with ricotta and pear", "toast", "Bread ; Ricotta ; Pear") !== "toast_avocado_feta", "ricotta toast isn't avocado toast");

// Missing photos: what they must show, never the dish's own words.
{
  const secret = { title: "Grandma Rosa's nut-free halal fusilli with tuna", kind: "pasta", words: "Barilla Fusilli ; Rio Mare tuna in water" };
  const [g] = gapsOf([secret], [null], R);
  ok(g?.key === "need_pasta_short_plain_pasta_tuna_tin" && !/rosa|nut|halal|barilla|rio/i.test(JSON.stringify(g)), `a gap says only what to show: ${JSON.stringify(g)}`);
  ok(gapsOf([{ title: "Mushroom risotto", kind: "risotto", words: "Rice ; Mushrooms" }], [null], R).length === 0, "no gap when the gallery has one (it was taken by another dish)");
  ok(gapsOf([secret], [null], []).length === 0, "no gap when the cookbook didn't load");
  const n = photoNeed(secret)!; PHOTO_SEEN.test_photo = needSeen(n);
  ok(PHOTO_SEEN.test_photo.extra === true && PHOTO_SEEN.test_photo.form === "pasta", "a finished photo's description comes from the gap"); delete PHOTO_SEEN.test_photo;
}

// Rather none than a wrong one.
for (const [t, k, w, why] of [
  ["Tuna fusilli in bianco", "pasta", "Fusilli ; Tuna in water", "no plain short pasta in the gallery, and never a red or a long one"],
  ["Chicken and avocado salad", "salad", "Chicken breast ; Avocado ; Lettuce", "no photo shows both"], ["Tuna and taralli bites", "salad", "Tuna ; Taralli", "nothing like it"], ["Chicken and broccoli stir-fry", "stir_fry", "Chicken breast ; Broccoli", "broccoli alone isn't it"],
]) { const p = one(t, k, w); ok(p === null || t.startsWith("Chicken and broccoli") && sees(p).some((f) => f.startsWith("chicken")), `${t}: ${p} (${why})`); }

// Never a meat, fish or egg that isn't in the dish: every recipe without them, with another name, against the whole gallery.
const ANIMAL = /eggs|chicken|turkey|pork|veal|beef|burger|meatballs|lamb|rabbit|sausage|frankfurter|skewers|ham|prosciutto|speck|pancetta|bresaola|salami|mortadella|fish|salmon|tuna|prawns|surimi|squid|cuttlefish|octopus|mussels|clams|anchovies/;
let wrong = 0, tried = 0, got = 0;
for (const r of R.filter((r) => !r.foods.some((f: string) => ANIMAL.test(f)))) {
  const words = r.foods.map((f: string) => f.replace(/_/g, " "));
  const p = one(`${words.slice(0, 2).join(" and ")} ${r.kind.replace(/_/g, " ")}`, r.kind, words.join(" ; "));
  tried++; if (p) got++; if (sees(p).some((f) => ANIMAL.test(f)) && !/omelette|eggs|shakshuka/.test(r.kind)) { wrong++; if (wrong < 5) console.log("      ", r.title, "→", p, sees(p).join()); }
}
ok(!wrong, `meat-free dishes never show meat, fish or egg: ${tried} tried, ${got} with a photo, ${wrong} wrong`);
const three = dishPhotos([{ title: "Spinach omelette", kind: "omelette", words: "Eggs ; Spinach" }, { title: "Omelette with spinach", kind: "omelette", words: "Eggs ; Spinach" }, { title: "Cheesy spinach omelette", kind: "omelette", words: "Eggs ; Spinach ; Cheese" }], R);
ok(new Set(three).size === 3, `three alike dishes never share a photo: ${three}`);
if (failed) process.exit(1);
