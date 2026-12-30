// Run: node --experimental-strip-types tools/scoring/dish-photo.test.ts
// A dish gets one of Martin's own photos when one honestly fits (26 Dec), against the real cookbook.
import { readFileSync, readdirSync } from "node:fs";
import { PHOTO_SEEN } from "../../supabase/functions/_shared/photo-seen.ts";
import { dishPhotos as anyPhotos, read, needSeen, photoNeed } from "../../supabase/functions/_shared/dish-photo.ts";
import { gapsOf } from "../../supabase/functions/_shared/photo-gaps.ts";
const dir = new URL("../../supabase/recipes/batches/", import.meta.url);
const R: any[] = readdirSync(dir).filter((f) => f.endsWith(".json")).flatMap((f) => JSON.parse(readFileSync(new URL(f, dir), "utf8")).recipes);
let failed = 0;
const ok = (c: boolean, what: string) => { console.log(`${c ? "PASS" : "FAIL"}  ${what}`); if (!c) failed++; };
// The exact rules (strict): what chooses dishes and notes missing photos. The closest dish is tested at the end.
const dishPhotos = (i: any[], book: any[], avoid?: (f: string) => boolean) => anyPhotos(i, book, avoid, true);
const one = (title: string, kind: string, words: string, book = R) => dishPhotos([{ title, kind, words }], book)[0];
const sees = (k: string | null) => k ? PHOTO_SEEN[k].see : [];

const lost = R.filter((r) => dishPhotos([{ title: r.title, kind: r.kind, base: r.id, words: r.foods.join(" ; ").replace(/_/g, " ") }], R)[0] !== r.photo_key);
ok(!lost.length, `every cookbook dish has its own photo: ${R.length - lost.length} of ${R.length}`);
ok(R.every((r) => PHOTO_SEEN[r.photo_key]), "every photo is described (new recipes: run tools/photos/build_seen.py)");

// Martin's screenshot, 26 Dec 18:14: it showed meatball spaghetti, a raspberry cake and radishes.
const shot = dishPhotos([{ title: "Penne cacio e pepe with Grana Padano", kind: "pasta", base: "pasta-cacio-e-pepe", words: "Mezze penne ; Grated Grana Padano" },
  { title: "Crispy fusilli cake with tuna and Grana", kind: "other", words: "Fusilli ; Tuna in water ; Grated Grana Padano" }, { title: "Popcorn-crusted tuna cakes with Grana", kind: "fritters", words: "Microwave popcorn ; Tuna in water ; Grated Grana Padano" }], R);
ok(shot.join() === "need_pasta_short_plain_cheese_pasta,need_pasta_cake_short_pasta_tuna_tin,", `penne with cheese, a pasta cake with tuna, and no photo yet for the popcorn cakes: ${shot.map(String)}`);

// The right photo, by eye.
for (const [t, k, w, want] of [
  ["Spaghetti cacio e pepe with Grana", "pasta", "Spaghetti ; Grana Padano", "cacio_e_pepe"], ["Linguine aglio e olio", "pasta", "Linguine", "spaghetti_aglio_olio"],
  ["Fusilli, tuna, tomato and olive salad", "salad", "Fusilli ; Tuna in water ; Cherry tomatoes ; Olives", "pesce_spada_style_tuna_pasta"], ["Chilli con carne", "stew", "Minced beef ; Kidney beans ; Chopped tomatoes", "chili_con_carne"],
  ["Mushroom omelette", "omelette", "Eggs ; Mushrooms", "omelette_champignons_salade"], ["Cheesy spinach omelette", "omelette", "Eggs ; Spinach ; Cheese", "omelette_spinach_mozzarella"], ["Potato and onion tortilla", "omelette", "Eggs ; Potatoes ; Onion", "tortilla_espanola"],
  ["Tuna rice bowl", "bowl", "Tuna ; Rice ; Avocado ; Cucumber ; Carrots", "korean_tuna_rice_bowl"], ["Prawn tacos", "tacos", "Tortillas ; Prawns ; Cabbage ; Yogurt", "prawn_tacos"], ["Mushroom risotto", "risotto", "Rice ; Mushrooms", "risotto_funghi"],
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
  const secret = { title: "Grandma Rosa's nut-free halal fusilli with crab", kind: "pasta", words: "Barilla Fusilli ; Rio Mare crab in water" };
  const [g] = gapsOf([secret], [null], R);
  ok(g?.key === "need_pasta_short_plain_crab_pasta" && !/rosa|nut|halal|barilla|rio/i.test(JSON.stringify(g)), `a gap says only what to show: ${JSON.stringify(g)}`);
  ok(gapsOf([{ title: "Mushroom risotto", kind: "risotto", words: "Rice ; Mushrooms" }], [null], R).length === 0, "no gap when the gallery has one (it was taken by another dish)");
  ok(gapsOf([secret], [null], []).length === 0, "no gap when the cookbook didn't load");
  const n = photoNeed(secret)!; PHOTO_SEEN.test_photo = needSeen(n);
  ok(PHOTO_SEEN.test_photo.extra === true && PHOTO_SEEN.test_photo.form === "pasta", "a finished photo's description comes from the gap"); delete PHOTO_SEEN.test_photo;
}

// Rather none than a wrong one.
for (const [t, k, w, why] of [
  
  ["Hard-boiled eggs with taralli", "eggs", "Eggs ; Taralli", "fried eggs"], ["Fish fingers with peas", "fish_plate", "Fish fingers ; Peas", "a plain fillet"], ["Vegetable lasagne", "pasta_bake", "Lasagne sheets ; Courgette ; Milk", "penne, not sheets"], ["Wrap with falafel", "wrap", "Piadina ; Falafel", "loose chickpeas aren't falafel"], ["Grilled chicken breast with salad", "meat_plate", "Chicken breast ; Salad", "roast thighs without a leaf"], ["Beef and vegetable soup", "soup", "Beef ; Vegetable stock", "only beef"],
  ["Tuna and taralli bites", "salad", "Tuna ; Taralli", "nothing like it"], ["Chicken and broccoli stir-fry", "stir_fry", "Chicken breast ; Broccoli", "broccoli alone isn't it"],
]) { const p = one(t, k, w); ok(p === null || t.startsWith("Chicken and broccoli") && sees(p).some((f) => f.startsWith("chicken")), `${t}: ${p} (${why})`); }
{ const p = one("Prawn omelette with rocket", "omelette", "Prawns ; Eggs ; Rocket"); ok(p === "need_omelette_eggs_leaves_prawns", `Prawn omelette with rocket: ${p} (its own photo, 30 Dec)`); }

// Never a meat, fish or egg that isn't in the dish: every recipe without them, with another name, against the whole gallery.
const ANIMAL = /eggs|chicken|turkey|pork|veal|beef|burger|meatballs|lamb|rabbit|sausage|frankfurter|skewers|ham|prosciutto|speck|pancetta|bresaola|salami|mortadella|fish|salmon|tuna|prawns|surimi|squid|cuttlefish|octopus|mussels|clams|anchovies/;
let wrong = 0, tried = 0, got = 0;
for (const r of R.filter((r) => !r.foods.some((f: string) => ANIMAL.test(f)))) {
  const words = r.foods.map((f: string) => f.replace(/_/g, " "));
  const p = one(`${words.slice(0, 2).join(" and ")} ${r.kind.replace(/_/g, " ")}`, r.kind, words.join(" ; "));
  tried++; if (p) got++; if (sees(p).some((f) => ANIMAL.test(f)) && !/omelette|eggs|shakshuka/.test(r.kind)) { wrong++; if (wrong < 5) console.log("      ", r.title, "→", p, sees(p).join()); }
}
ok(!wrong, `meat-free dishes never show meat, fish or egg: ${tried} tried, ${got} with a photo, ${wrong} wrong`);
const three = dishPhotos([{ title: "Omelette", kind: "omelette", words: "Eggs" }, { title: "Plain omelette", kind: "omelette", words: "Eggs" }, { title: "Fluffy omelette", kind: "omelette", words: "Eggs" }], R);
ok(three.some(Boolean) && new Set(three.filter(Boolean)).size === three.filter(Boolean).length, `three alike dishes never share a photo: ${three}`);

// ---- Stress test, 27 Dec (Martin: "make sure it's bulletproof") ----
// 1. Words that name a food that isn't on the plate.
for (const [t, k, w, not] of [
  ["Rice with fish sauce", "rice", "Rice ; Fish sauce", /fish|salmon|tuna|prawn/], ["Courgette ribbons salad", "salad", "Courgette", /ribs/], ["Vegan sausage pasta", "pasta", "Penne ; Vegan sausages ; Passata", /sausage/],
  ["Risotto in chicken stock", "risotto", "Risotto rice ; Chicken stock", /chicken/], ["Pasta without tuna", "pasta", "Fusilli ; passata", /tuna/], ["Oyster mushroom stir-fry", "stir_fry", "Oyster mushrooms", /oyster|clam|mussel/],
] as [string, string, string, RegExp][]) { const p = one(t, k, w); ok(!sees(p).some((f) => not.test(f)), `${t}: ${p}`); }
// 2. What the name says and the eye checks first: shape, sauce, mash, the kind of dish.
for (const [t, k, w, good] of [
  ["Penne al pomodoro", "pasta", "Penne ; Passata", (p: any) => p?.shape === "short" && p.sauce === "red"], ["Spaghetti al pomodoro", "pasta", "Spaghetti ; Passata", (p: any) => p?.shape === "long" && p.sauce === "red"],
  ["Sausages with mash and peas", "meat_plate", "Sausages ; Potatoes ; Peas", (p: any) => p?.see.includes("mashed_potato")], ["Tuna fusilli in bianco", "pasta", "Fusilli ; Tuna in water", (p: any) => p?.see.includes("tuna_tin") && p.shape === "short" && p.sauce === "plain"], ["Sedani with scrambled eggs", "pasta", "Sedani ; Eggs", (p: any) => p?.see.includes("eggs") && p.see.includes("dry_pasta")], ["Ravioli with pesto", "filled_pasta", "Ravioli ; Pesto", (p: any) => p?.shape !== "tortellini"], ["Pan-fried salmon with potatoes", "fish_plate", "Salmon ; Potatoes", (p: any) => !p?.see.includes("mashed_potato")], ["Beef patty with potatoes", "meat_plate", "Minced beef ; Potatoes", (p: any) => p?.see.includes("burger")], ["Chicken cutlet with lemon", "cutlet", "Chicken cutlet ; Lemon", (p: any) => p?.form === "cutlet"], ["Rigatoni with passata and parmesan", "pasta", "Passata ; Rigatoni ; Parmesan", (p: any) => p?.sauce === "red" && !p.see.includes("mozzarella")],
  ["Omelette sandwich", "sandwich", "Eggs ; Bread", (p: any) => p?.form === "sandwich" || p?.form === "toast"], ["Chicken cacciatore", "stew", "Chicken thighs ; Chopped tomatoes ; Olives", (p: any) => p?.sauce === "red"],
  ["Fusilli with salmon and broccoli", "pasta", "Fusilli ; Salmon ; Broccoli", (p: any) => p === null || p.see.includes("salmon")], ["Pancakes with blueberries", "pancakes", "Flour ; Eggs ; Blueberries", (p: any) => p === null || !/raspberr/.test(p.only ?? "")],
  ["Margherita pizza", "pizza", "Pizza dough ; Mozzarella ; Passata", (p: any) => p === null || !p.see.some((f: string) => /mushroom|ham|speck|tuna/.test(f))],
] as [string, string, string, (p: any) => boolean][]) { const k2 = one(t, k, w); ok(good(k2 ? PHOTO_SEEN[k2] : null), `${t}: ${k2}`); }
// 3. A dish named in another language is read by its English name.
ok(sees(dishPhotos([{ title: "Frittata di patate", english: "Potato omelette", kind: "omelette", words: "Eggs ; Potatoes" }], R)[0]).includes("potato"), "Italian names are read by their English one");
// 4. 4,000 made-up dishes: a meat, fish, nut or strong cheese in the picture is always in the dish, a named one is always in the picture.
{
  const M: Record<string, RegExp> = { "chicken breast": /chicken|turkey|cutlet/, "salmon fillet": /salmon/, "prawns": /prawn/, "sausages": /sausage|frankfurter/, "beef steak": /beef|burger|meatballs/, "cod": /fish|swordfish/, "tuna in water": /tuna/, "eggs": /eggs/, "ham": /ham|mortadella|prosciutto|speck|bresaola/, "tofu": /tofu/ };
  const V = ["broccoli", "spinach", "courgette", "cherry tomatoes", "mushrooms", "peppers", "peas", "aubergine", "chickpeas", "lentils", "carrots", "cauliflower", "asparagus"], C = ["feta", "mozzarella", "ricotta", "parmesan", ""];
  const K: [string, string, string][] = [["fusilli", "pasta", "Fusilli"], ["spaghetti", "pasta", "Spaghetti"], ["risotto", "risotto", "Risotto rice"], ["salad", "salad", "Lettuce"], ["stir-fry", "stir_fry", ""], ["omelette", "omelette", "Eggs"], ["soup", "soup", "Stock"], ["bowl", "bowl", "Rice"], ["tray bake", "tray_bake", ""], ["curry", "curry", "Coconut milk"], ["wrap", "wrap", "Tortilla wraps"], ["toast", "toast", "Bread"], ["gnocchi", "gnocchi", "Gnocchi"], ["stew", "stew", "Passata"], ["plate", "meat_plate", ""]];
  const HARD = /chicken|turkey|pork|veal|beef|burger|meatballs|lamb|rabbit|sausage|frankfurter|duck|ham$|mortadella|prosciutto|speck|pancetta|bresaola|salami|chorizo|fish|salmon|trout|mackerel|sardines|tuna|prawn|surimi|squid|cuttlefish|octopus|mussels|clams|crab|anchovies|tofu|seitan|nuts|gorgonzola|halloumi|paneer|chocolate/;
  let seed = 7; const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n, pick = <T>(l: T[]) => l[rnd(l.length)];
  let shown = 0; const bad: string[] = [], hidden: string[] = [];
  for (let n = 0; n < 4000; n++) {
    const [word, kind, base] = pick(K), meat = rnd(3) ? pick(Object.keys(M)) : "", veg = pick(V), cheese = pick(C), named = [meat, veg].filter(Boolean);
    const p = one(`${named.join(" and ")} ${word}`, kind, [base, meat, veg, cheese].filter(Boolean).join(" ; ")); if (!p) continue; shown++;
    const see = sees(p), mine = (f: string) => !!meat && M[meat].test(f);
    if (see.some((f) => HARD.test(f) && !mine(f))) bad.push(`${named.join(" and ")} ${word} → ${p} (${see})`);
    if (meat && !see.some(mine) && !(meat === "eggs" && kind === "omelette")) hidden.push(`${named.join(" and ")} ${word} → ${p} (${see})`);
    const V2: Record<string, RegExp> = { "cherry tomatoes": /tomato|passata/, peppers: /pepper/, mushrooms: /mushroom/, carrots: /carrot/, spinach: /spinach|chard|kale|greens/ };
    if (!see.some((f) => (V2[veg] ?? new RegExp(veg)).test(f)) && !(PHOTO_SEEN[p].sauce === "red" && /tomato/.test(veg))) hidden.push(`${veg}: ${named.join(" and ")} ${word} → ${p} (${see})`);
    const GREENERY = /broccoli|spinach|courgette|tomato|mushroom|pepper|peas|aubergine|chickpeas|lentils|carrot|cauliflower|asparagus|cabbage|leek|pumpkin|beetroot|olives|sweetcorn|beans/;
    const strange = see.filter((f) => GREENERY.test(f) && !(V2[veg] ?? new RegExp(veg)).test(f) && !(/tomato|passata/.test(f) && (base === "Passata" || kind === "pizza")));
    if (strange.length) bad.push(`${strange}: ${named.join(" and ")} ${word} → ${p}`);
  }
  ok(!bad.length, `4,000 made-up dishes, ${shown} with a photo: ${bad.length} show a food that isn't there ${[...new Set(bad)].slice(0, 6).join(" | ")}`);
  ok(!hidden.length, `and ${hidden.length} hide a food in their name ${[...new Set(hidden)].slice(0, 6).join(" | ")}`);
}
// 5. A food the person avoids is never in the picture, not even grated on top.
{
  const dairy = (f: string) => /parmesan|pecorino|mozzarella|feta|ricotta|cheese|burrata|yogurt|mascarpone|gorgonzola|cream|scamorza|provola/.test(f); let n = 0, wrong2 = 0;
  for (const r of R.filter((r) => !r.foods.some((f: string) => dairy(f)))) { const p = dishPhotos([{ title: r.title.replace(/,.*/, " tonight"), kind: r.kind, words: r.foods.join(" ; ").replace(/_/g, " ") }], R, dairy)[0]; if (p) { n++; if (sees(p).some(dairy)) wrong2++; } }
  ok(!wrong2 && n > 100, `no dairy in any of ${n} photos for someone who avoids it`);
}
// 6. A wrong or strange request never breaks the screen, and a long list still gets photos.
for (const t of ["", "🍝", "(((", "a".repeat(5000), "Pasta ; ; ; \\ [", "汤面", "null"]) { let fine = true; try { dishPhotos([{ title: t, words: t }], R); photoNeed({ title: t, words: "", kind: "constructor" }); } catch (e) { fine = false; console.log(e); } ok(fine, `strange name is harmless: ${t.slice(0, 12)}`); }
ok(dishPhotos(R.slice(0, 9).map((r) => ({ title: r.title, kind: r.kind, base: r.id, words: r.foods.join(" ; ") })), R).filter(Boolean).length === 9, "nine dishes at once all get theirs");
// 7. Mistakes seen on real dishes, 27 Dec: extra peas, a potato omelette without potato, tuna or egg that isn't visible,
// a pasta frittata without pasta, ravioli for tortellini. No photo rather than a wrong one, and the right one is asked for.
for (const [t, k, w, need] of [
  ["Penne with egg", "pasta", "Penne ; Eggs", ["eggs"]], ["Tuna fusilli", "pasta", "Fusilli ; Tuna in water", ["tuna_tin"]], ["Pasta frittata", "omelette", "Spaghetti ; Eggs", ["dry_pasta", "eggs"]],
  ["Potato omelette", "omelette", "Eggs ; Potatoes", ["potato"]], ["Spanish potato tortilla", "omelette", "Eggs ; Potatoes", ["potato"]], ["Tortellini with speck", "filled_pasta", "Tortellini ; Speck", ["filled_pasta", "speck"]],
  ["Scrambled eggs with taralli", "eggs", "Eggs ; Taralli", ["taralli"]], ["Spaghetti-style egg pasta", "pasta", "Dry pasta ; Organic eggs", ["eggs"]],
] as [string, string, string, string[]][]) {
  const idea = { title: t, kind: k, words: w }, got2 = dishPhotos([idea], R), see = sees(got2[0]), gap = gapsOf([idea], got2, R)[0];
  ok(got2[0] ? need.every((f) => see.includes(f)) && !see.includes("peas") : !!gap && need.every((f) => gap.see.includes(f) || f === "speck" && gap.see.includes("pancetta")), `${t}: ${got2[0] ?? `no photo, asks for ${gap?.key}`}`);
}
ok(PHOTO_SEEN[one("Tortellini with tomato sauce", "filled_pasta", "Tortellini ; Passata") ?? ""]?.shape !== "ravioli", "tortellini never look like ravioli");
ok(photoNeed({ title: "Beef burger patty with cherry tomatoes", kind: "meat_plate", words: "Minced beef ; Cherry tomatoes" })?.see.join() === "burger,cherry_tomato", "a burger patty is one meat, not two");
ok(!read({ title: "Mushroom ravioli with peas", words: "Mushroom ravioli ; Peas" }).star.includes("mushroom"), "a filling is inside, not asked for in the picture");
// ---- The closest honest dish, 28 Dec (Martin: raw peppers and courgettes as dishes "look really crap") ----
{
  // His screenshot of 28 Dec, 01:48: a pile of peppers, and the same courgettes twice.
  const set = anyPhotos([{ title: "Warm Chicken with Pepper and Tomato Salad", kind: "meat_plate", base: "hummus-chicken-cucumber-plate", words: "Chicken breast ; Cherry tomatoes ; Bell peppers ; Lemons ; Garlic" },
    { title: "Quick Chicken Curry with Courgette and Rice", kind: "curry", base: "banana-curry-chicken-quick", words: "Chicken breast ; Courgettes ; Greek yogurt ; Onions ; Garlic ; Rice" },
    { title: "Lemon Chicken with Courgette and Rice", kind: "meat_plate", base: "chicken-strips-courgette-couscous", words: "Chicken breast ; Courgettes ; Lemons ; Garlic ; Rice" }], R);
  ok(set.every((p) => sees(p).some((f) => /chicken|turkey/.test(f))) && new Set(set).size === 3 && PHOTO_SEEN[set[1]!].form === "curry", `three chicken dishes, three different chicken photos: ${set}`);
  for (const [t, k, w, good] of [
    ["Salmon mezzelune with broccoli", "filled_pasta", "Steam broccoli ; Salmon mezzelune", (f: string[]) => f.includes("filled_pasta")], ["Tortellini in Crispy Potato Hash Bowl", "other", "Potatoes ; Tortellini ; Eggs", (f: string[]) => f.includes("filled_pasta")],
    ["Chicken with tomato passata", "other", "Tomato passata ; Chicken pieces", (f: string[]) => f.some((x) => /chicken|turkey/.test(x))],
  ] as [string, string, string, (f: string[]) => boolean][]) { const p = anyPhotos([{ title: t, kind: k, words: w }], R)[0]; ok(p === null || good(sees(p)), `${t}: ${p}`); }
  // 4,000 made-up dishes: a side may be missing; nothing false is ever shown, and the meat or fish of the name always is.
  const M: Record<string, RegExp> = { "chicken breast": /chicken|turkey/, "salmon fillet": /salmon/, prawns: /prawn/, sausages: /sausage|frankfurter/, "beef steak": /beef|burger|meatballs/, cod: /fish/, "tuna in water": /tuna/, tofu: /tofu/ };
  const V: Record<string, RegExp> = { broccoli: /broccoli/, spinach: /spinach|chard|kale/, courgettes: /courgette/, "cherry tomatoes": /tomato|passata/, mushrooms: /mushroom/, "bell peppers": /pepper/, peas: /peas/, aubergine: /aubergine/, chickpeas: /chickpeas|hummus/, carrots: /carrot/ };
  const K: [string, string, string, RegExp][] = [["fusilli", "pasta", "Fusilli", /pasta/], ["with rice", "meat_plate", "Rice", /rice/], ["curry with rice", "curry", "Rice", /rice/], ["salad", "salad", "Lettuce", /leaves|rocket/], ["stir-fry", "stir_fry", "", /^$/], ["skillet", "other", "", /^$/], ["bowl", "bowl", "Rice", /rice/], ["tray bake", "tray_bake", "Potatoes", /potato/], ["wrap", "wrap", "Tortilla wraps", /flatbread|bread/]];
  const FINE = /salad_leaves|rocket|parmesan|pecorino|hard_cheese|soft_cheese|mascarpone|cream|garlic|onion|lemon|parsley|basil|endive/;
  let seed = 11, shown = 0, more = 0; const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n, pick = <T>(l: T[]) => l[rnd(l.length)], bad: string[] = [], gone: string[] = [];
  for (let n = 0; n < 4000; n++) {
    const [word, kind, base, isBase] = pick(K), meat = rnd(4) ? pick(Object.keys(M)) : "", a = pick(Object.keys(V)), b = pick(Object.keys(V));
    const p = anyPhotos([{ title: `${[meat, a, b].filter(Boolean).join(" and ")} ${word}`, kind, words: [base, meat, a, b].filter(Boolean).join(" ; ") }], R)[0]; if (!p) continue; shown++;
    const see = sees(p), wrongs = see.filter((f) => !(meat && M[meat].test(f)) && !V[a].test(f) && !V[b].test(f) && !isBase.test(f) && !FINE.test(f));
    const oneMore = wrongs.length === 1 && /pepper|courgette|tomato|passata|carrot|peas|broccoli|spinach|chard|kale|mushroom|green_beans|celery|cucumber/.test(wrongs[0]);
    if (oneMore) more++; else if (wrongs.length) bad.push(`${meat}, ${a}, ${b} ${word} → ${p} (${wrongs})`);
    if (meat && !see.some((f) => M[meat].test(f))) gone.push(`${meat}, ${a}, ${b} ${word} → ${p}`);
  }
  ok(!bad.length, `closest dish: ${shown} of 4,000 have a photo, ${more} with one ordinary vegetable more, ${bad.length} show anything else that isn't there ${[...new Set(bad)].slice(0, 8).join(" | ")}`);
  ok(!gone.length, `and ${gone.length} lack the meat or fish of their name ${gone.slice(0, 5).join(" | ")}`);
  const dairy = (f: string) => /parmesan|pecorino|mozzarella|feta|ricotta|cheese|yogurt|mascarpone|gorgonzola|cream|scamorza|brie/.test(f);
  const plain = R.filter((r) => !r.foods.some(dairy)).map((r) => anyPhotos([{ title: r.title.replace(/,.*/, " tonight"), kind: r.kind, words: r.foods.join(" ; ").replace(/_/g, " ") }], R, dairy)[0]);
  ok(!plain.some((p) => sees(p).some(dairy)), "the closest dish never shows a food the person avoids");
  const idea = { title: "Lemon Chicken with Courgette and Rice", kind: "meat_plate", words: "Chicken breast ; Courgettes ; Rice" };
  const got = anyPhotos([idea], R); ok(anyPhotos([idea], R, undefined, true)[0] !== null || gapsOf([idea], got, R).length === 1, "with only the closest photo, the right one is still asked for");
}
if (failed) process.exit(1);
