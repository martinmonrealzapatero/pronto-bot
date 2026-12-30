// The whole night and the next day, end to end, on a private copy (Martin, 30 Dec 2026): the 10 made-up kitchens of
// kitchens.ts use the real app server; the database is a local Postgres; the AI is a stand-in that only counts.
// Days pass by moving the stored dates back, not by changing any clock. Never touches the live project.
//   SUPABASE_DB_URL=postgres://postgres@127.0.0.1:54329/pronto deno run -A --import-map … tools/night/sim.ts <phase> [args]
// phases: setup | night | ideas <file> | day <1|2> | age   env: PHOTOS=file with photo keys that are live by now, or "all"
import { sql } from "../../supabase/functions/_shared/db.ts";
import { encrypt } from "../../supabase/functions/_shared/crypto.ts";
import { PHOTO_SEEN } from "../../supabase/functions/_shared/photo-seen.ts";
import { foodKeys, foodLabel } from "../../supabase/functions/_shared/base-recipes.ts";
if (!/127\.0\.0\.1|localhost/.test(Deno.env.get("SUPABASE_DB_URL") ?? "")) throw new Error("local copy only");
const DIR = Deno.env.get("LLM_SIM_DIR")!, phase = Deno.args[0], OUT = Deno.env.get("OUT") ?? "/tmp/sim";
await Deno.mkdir(DIR + "/req", { recursive: true }); await Deno.mkdir(DIR + "/res", { recursive: true }); await Deno.mkdir(OUT, { recursive: true });
type K = { name: string; foods: string; shop?: string; basics: string; no: string[]; tools: string[]; minutes: number; loves: string[]; goals?: string[]; asks: [string, string][] };
const src = await Deno.readTextFile(new URL("./kitchens.ts", import.meta.url));
const block = src.slice(src.indexOf("export const KITCHENS"), src.indexOf("\n];") + 3).replace("export const KITCHENS: K[] =", "return");
const KITCHENS: K[] = new Function("H", "O", "A", "M", "B", block)("hob", "oven", "air_fryer", "microwave", "blender");
const uid = (i: number) => `00000000-0000-4000-8000-0000000009${String(i).padStart(2, "0")}`;
const GROUP: [string, string][] = [["raw_meat", "chicken_breast chicken_thighs minced_beef pork_loin turkey sausage salmon white_fish prawns mussels squid"], ["cured_meat", "ham smoked_salmon"], ["eggs", "eggs"], ["dairy", "milk mozzarella parmesan yogurt greek_yogurt butter cream feta brie gorgonzola hard_cheese"],
  ["leafy", "spinach salad_leaves rocket kale parsley"], ["bread", "bread flatbread"], ["chilled_ready", "hummus tofu"], ["pantry", "rice dry_pasta passata beans chickpeas lentils tuna_tin sweetcorn couscous olives"]];
const groupOf = (k: string) => GROUP.find(([, l]) => l.split(" ").includes(k))?.[0] ?? "fruit_veg_hardy";
const NAMES: Record<string, string> = { hard_cheese: "Cheddar", white_fish: "Cod fillets", tuna_tin: "Tinned tuna", dry_pasta: "Pasta", salad_leaves: "Salad leaves", sweetcorn: "Sweetcorn", flatbread: "Piadina", bread: "Bread", chicken_breast: "Chicken breast", olives: "Olives", tofu: "Tofu", hummus: "Hummus" };
const nameOf = (k: string) => [NAMES[k], foodLabel(k).split(/ \/ | or /)[0], k.replace(/_/g, " ")].find((n) => n && foodKeys(n, groupOf(k)).includes(k)) ?? (console.log("no name for", k), k);

if (phase === "setup") {
  await sql`delete from participants`; await sql`delete from auth_deletions`; await sql`delete from night_dishes`; await sql`delete from llm_calls`; await sql`update settings set paused = false, night_claude = true`;
  for (const [i, k] of KITCHENS.entries()) {
    const assessment = { cuisines: k.loves, goals: k.goals ?? [], tools: k.tools, basics: ["olive_oil", "salt_pepper", ...k.basics.split(" ").filter((b) => ["garlic", "onions", "rice", "pasta", "lemons", "eggs", "flour", "passata", "spices", "chilli_flakes"].includes(b))], feel: 3 };
    const [p] = await sql`insert into participants (code, telegram_chat_id, telegram_user_id, status, time_zone, meal_slots, weekday_cook_minutes, approved_at, last_seen_at, auth_user_id, assessment, is_test)
      values (${"T" + String(100 + i)}, ${7000000000900 + i}, ${7000000000900 + i}, 'approved', 'Europe/Rome', 'lunch_and_dinner', ${k.minutes}, now(), now(), ${uid(i)}, ${sql.json(assessment as any)}, true) returning id`;
    const diet = k.no.includes("meat") ? ["vegan"] : [], allergies = k.no.filter((x) => ["milk", "tree_nuts"].includes(x) && !diet.length), dislikes = k.no.includes("pork") ? "pork, alcohol, wine" : "";
    await sql`insert into signups ${sql({ participant_id: p.id, tally_submission_id: "sim" + i, consent_allergy: true, consent_diet: true, allergies: await encrypt(JSON.stringify(allergies)), diet_pattern: await encrypt(JSON.stringify(diet)), dislikes: await encrypt(dislikes) } as any)}`;
    for (const x of k.foods.split(" ")) { const [f, d] = x.split(":"), g = groupOf(f);
      await sql`insert into items (participant_id, name, food_group, storage, est_use_by, shelf_life_source, pack_count) values (${p.id}, ${nameOf(f)}, ${g}, ${g === "pantry" ? "pantry" : "fridge"}, ${+d >= 300 ? null : sql`current_date + ${+d}::int`}, 'category_default', 1)`; }
  }
  console.log((await sql`select count(*) n from items`)[0].n, "foods in 10 kitchens");
}
// A night passes: dates one day back, moments 20 hours back.
if (phase === "age") {
  for (const c of await sql`select table_name t, column_name c, data_type d from information_schema.columns where table_schema = 'public' and data_type in ('date', 'timestamp with time zone') and table_name in (select table_name from information_schema.tables where table_schema='public' and table_type = 'BASE TABLE') and table_name not in ('recipes', 'settings')`)
    await sql.unsafe(c.d === "date" ? `update public.${c.t} set ${c.c} = ${c.c} - 1` : `update public.${c.t} set ${c.c} = ${c.c} - interval '20 hours'`).catch((e) => console.log(c.t, c.c, String(e).slice(0, 80)));
  console.log("one day later");
}
const live = Deno.env.get("PHOTOS") ?? "";
if (live) { const keys = live === "all" ? null : new Set((await Deno.readTextFile(live)).split(/\s+/)); let n = 0;
  for (const r of await sql`select photo_key, kind, foods from recipes`) if (!PHOTO_SEEN[r.photo_key] && (!keys || keys.has(r.photo_key))) { PHOTO_SEEN[r.photo_key] = { form: r.kind, see: r.foods }; n++; } console.log(n, "new photos count as live"); }

if (phase === "night") {
  const { prepareOne, collectDay } = await import("../../supabase/functions/_shared/night.ts");
  const kept = await collectDay(); let t = performance.now(); const cpu = Deno.memoryUsage().heapUsed; void cpu;
  for (const [i, k] of KITCHENS.entries()) { const [p] = await sql`select * from participants where auth_user_id = ${uid(i)}`; const day = (await sql`select (current_date + 1)::text d`)[0].d; const r = await prepareOne(p, day);
    const live = await sql`select r.photo_key from prepared_dishes d join recipes r on r.id = d.recipe_id where d.participant_id = ${p.id}`; console.log(`${k.name}: ${r.ready} from the cookbook (${live.filter((x) => PHOTO_SEEN[x.photo_key]).length} live now), ${r.ordered} for Claude to write, ${Math.round(performance.now() - t)} ms`); t = performance.now(); }
  const o = await sql`select no, ask from night_orders order by no`; await Deno.writeTextFile(OUT + "/orders.json", JSON.stringify(o, null, 1));
  await Deno.writeTextFile(OUT + "/today.json", JSON.stringify(await sql`select id, dish from night_dishes where not done`, null, 1)); console.log(o.length, "orders;", kept, "dishes the AI made today, kept for everyone");
}
if (phase === "ideas") {
  const { scoreIdeas } = await import("../../supabase/functions/_shared/night.ts");
  const all: Record<string, string[]> = {}; let no = ""; // "@1234" then one idea a line
  for (const l of (await Deno.readTextFile(Deno.args[1])).split("\n")) if (l[0] === "@") all[no = l.slice(1).trim()] = []; else if (l.trim()) all[no].push(l);
  for (const [no, ideas] of Object.entries(all)) await sql`update night_orders set ideas = ${sql.json(ideas as any)}, chosen = null where no = ${+no}`;
  console.log(await scoreIdeas()); for (const o of await sql`select no, chosen, ask->'write' as w, jsonb_array_length(ideas) as n from night_orders where ideas is not null`) console.log(o.no, JSON.stringify(o.w), `${o.n} ideas →`, o.chosen.join(" "));
}
if (phase === "day") {
  const N = +Deno.args[1];
  // The stand-in for the AI: plain made-up answers. What counts is how often it is needed.
  const WISH: Record<string, any> = { salmon: { foods: ["salmon"] }, chicken: { foods: ["chicken"] }, lamb: { foods: ["lamb"] }, potato: { foods: ["potato"] }, prawns: { foods: ["prawns"] }, couscous: { foods: ["couscous"] }, curry: { kinds: ["curry"] }, soup: { kinds: ["soup"] }, wrap: { kinds: ["wrap"] }, risotto: { kinds: ["risotto"] }, pie: { kinds: ["pie", "tart"] }, taco: { kinds: ["tacos"] }, salad: { kinds: ["salad"] },
    quick: { moods: ["quick"] }, light: { moods: ["light"] }, spicy: { moods: ["spicy"] }, asian: { cuisines: ["thai", "vietnamese", "chinese", "japanese", "korean", "indonesian", "filipino"] } };
  let stop = false; const calls: Record<string, number> = {};
  const standIn = (async () => { const done = new Set<string>(); while (!stop) { for await (const f of Deno.readDir(DIR + "/req")) { if (!f.name.endsWith(".json") || done.has(f.name)) continue; done.add(f.name);
    const q = JSON.parse(await Deno.readTextFile(`${DIR}/req/${f.name}`)), P = q.schema?.properties ?? {}, u = typeof q.user === "string" ? q.user : JSON.stringify(q.user); let a: any = {}, kind = "other";
    if (P.max_minutes) { kind = "small: sentence to filters"; const w = Object.keys(WISH).find((x) => u.toLowerCase().includes(x)); a = { cuisines: [], kinds: [], moods: [], foods: [], without: [], max_minutes: 0, name: "", all: !!w, ...(w ? WISH[w] : {}) }; a.cuisines = a.cuisines.filter((c: string) => P.cuisines.items.enum.includes(c)); a.kinds = a.kinds.filter((c: string) => P.kinds.items.enum.includes(c)); }
    else if (P.options) { kind = "main: dish ideas"; const L = [...u.split("Foods:\n")[1].matchAll(/^(\d+): ([^(\n]+)/gm)].map((m) => [+m[1], m[2].trim()] as [number, string]); const KIND = ["salad", "soup", "stir_fry", "pasta", "omelette", "stew"];
      a = { options: KIND.map((k, i) => { const x = L[i % L.length], y = L[(i + 1 + (i >> 1)) % L.length]; return { title: `${x[1]} and ${y[1].toLowerCase()} ${k.replace("_", "-").replace("stir-fry", "stir-fry")}`, emoji: "🍽️", minutes: 15, reason: "Uses what you have.", ingredients: [...new Set([x[0], y[0]])], kind: k, cuisine: "italian", veg: 1, protein: "none", carb: "none", fried: false, rich: false, base: "", english: "", to_buy: [] }; }) }; }
    else if (P.lines) { kind = "main: receipt"; const K = KITCHENS.find((k, i) => q.simk === i) ?? null; void K; a = JSON.parse(await Deno.readTextFile(OUT + "/receipt.json")); }
    else if (P.doneness) { kind = "main: recipe steps"; const L = [...u.matchAll(/^- (.+?)(?: \(to buy\))?$/gm)].map((m) => m[1]); a = { ingredients: L.map((n) => ({ name: n, amount: "150 g" })), steps: [{ title: "Prepare", uses: L, parts: [{ place: "board", heat: "off", text: "Cut everything into pieces." }] }, { title: "Cook", uses: L, parts: [{ place: "pan", heat: "medium", text: "Cook in 1 tbsp oil about 12 minutes, until cooked through, with no pink inside and any egg fully set." }] }], doneness: "Everything is cooked through." }; }
    else console.log("unknown request:", Object.keys(P).join(","));
    calls[kind] = (calls[kind] ?? 0) + 1; await Deno.writeTextFile(`${DIR}/res/${q.id}.json`, JSON.stringify({ text: JSON.stringify(a) })); }
    await new Promise((r) => setTimeout(r, 60)); } })();
  await import("../../supabase/functions/app/index.ts"); await new Promise((r) => setTimeout(r, 500));
  const api = async (i: number, body: unknown) => { const t = performance.now(); const r = await fetch("http://127.0.0.1:8000/", { method: "POST", headers: { "x-dev-user": uid(i), "content-type": "application/json" }, body: JSON.stringify(body) }); const j = await r.json(); return { ms: Math.round(performance.now() - t), status: r.status, j }; };
  const log: any[] = [];
  const count = () => Object.entries(calls).filter(([k]) => k.startsWith("main: d") || k.startsWith("main: recipe")).reduce((s, [, n]) => s + n, 0);
  const book = new Map((await sql`select id, photo_key, title, foods, allergens from recipes`).map((r) => [r.id, r]));
  const ask = async (i: number, when: string, mood: string, text = "", more = false) => {
    const a0 = count(), r = await api(i, { action: "dishes", ask: { when, mood, ...(text ? { text } : {}), ...(more ? { more: true } : {}) } }); const d = r.j.dishes, [e] = await sql`select props from events where event = 'ideas_ready' and participant_id = (select id from participants where auth_user_id = ${uid(i)}) order by at desc, id desc limit 1`;
    const [s] = d ? await sql`select options from suggestions where id = ${d.id}` : [{ options: [] }];
    const opts = (d?.options ?? []).map((o: any) => { const x = s.options[o.n - 1], b = book.get(x.base); return { n: o.n, title: o.title, book: !!b && b.title === o.title, photo: o.photo ?? null, own: !!b && b.title === o.title && String(o.photo ?? "").includes(b.photo_key), minutes: o.minutes }; });
    const row = { k: i + 1, when, mood: text || mood, more, ms: r.ms, status: r.status, ai: count() - a0, how: e?.props?.how, ready: e?.props?.ready, opts, error: r.j.error }; log.push(row); return { d, row };
  };
  const cook = async (i: number, d: any, row: any) => { const o = row.opts[0]; if (!d || !o) return; const a0 = count(), r = await api(i, { action: "dish_open", id: d.id, n: o.n }); row.open = { ms: r.ms, ai: count() - a0, ok: r.status === 200, steps: r.j.recipe?.steps?.length, title: o.title };
    await api(i, { action: "dish_cook", id: d.id, n: o.n }); const again = await api(i, { action: "dishes" }); const m = again.j.dishes?.recipe_msg; const c = m ? await api(i, { action: "tap", id: m, data: `k:${d.id}:cooked` }) : { status: 0 }; row.cooked = c.status === 200; };
  for (const [i, k] of KITCHENS.entries()) {
    const l = await ask(i, "lunch_today", N === 1 ? "quick" : "light"); await cook(i, l.d, l.row);
    const w = await ask(i, "tonight", "custom", { quick: "Something quick", light: "Something light", asian: "Something Asian", spicy: "Something spicy" }[k.asks[N - 1][1]] ?? `I'd like ${k.asks[N - 1][1]}`); void w;
    const d = await ask(i, "tonight", "any"); if (i % 3 === 0) { const m = await ask(i, "tonight", "any", "", true); await cook(i, m.d, m.row); } else await cook(i, d.d, d.row);
    if (N === 1 && k.shop) { // a receipt, through the real upload
      const lines = k.shop.split(" ").map((x) => x.split(":")[0]).map((f) => ({ raw_text: nameOf(f).toUpperCase(), name: nameOf(f), food_group: groupOf(f), pack_count: 1, price_eur: 2, discount_eur: 0, storage: groupOf(f) === "pantry" ? "pantry" : "fridge", keeps_days: 5, shelf_key: "none", sold_as: "fresh", shelf_category: "none", icon: "🛍️", confidence: 0.95, staple_kind: "none", question: "", options: [] }));
      await Deno.writeTextFile(OUT + "/receipt.json", JSON.stringify({ is_receipt: true, health_photo: false, photo_kind: "receipt", store: "Esselunga", purchased_on: new Date().toISOString().slice(0, 10), total_eur: 2 * lines.length, lines }));
      const [b] = await sql`select count(*)::int n from prepared_dishes d join participants p on p.id = d.participant_id where auth_user_id = ${uid(i)}`; const r = await api(i, { action: "upload", media_type: "application/pdf", base64: btoa("%PDF-1.4 test " + i) });
      const [n] = await sql`select (select count(*)::int from prepared_dishes d where d.participant_id = p.id) as list, (select count(*)::int from items where participant_id = p.id and receipt_id is not null) as foods from participants p where auth_user_id = ${uid(i)}`; log.push({ k: i + 1, shop: r.status, error: r.j.error, list_before: b.n, list_after: n.list, new_foods: n.foods }); }
  }
  stop = true; await standIn; await Deno.writeTextFile(`${OUT}/day${N}.json`, JSON.stringify({ log, calls }, null, 1));
  const asks = log.filter((x) => x.opts), all = asks.flatMap((x) => x.opts), ms = asks.filter((x) => !x.ai).map((x) => x.ms).sort((a, b) => a - b), opens = asks.filter((x) => x.open);
  for (const x of log) console.log(x.shop ? `  k${x.k} receipt (${x.shop} ${x.error ?? ""}): ${x.new_foods} foods, list ${x.list_before} → ${x.list_after}` : `k${x.k} ${x.when} ${x.mood}${x.more ? " (3 more)" : ""}: ${x.opts.map((o: any) => o.title + (o.own ? "" : o.book ? " [other photo]" : " [AI]")).join(" | ") || x.error || "nothing"} (${x.how}, ${x.ms} ms${x.ai ? ", AI " + x.ai : ""})${x.open ? ` → opened ${x.open.ms} ms${x.open.ai ? " AI" : ""}${x.cooked ? ", cooked" : ", NOT cooked"}` : ""}`);
  console.log(JSON.stringify({ requests: asks.length, without_ai: asks.filter((x) => !x.ai).length, dishes: all.length, from_book: all.filter((o: any) => o.book).length, own_photo: all.filter((o: any) => o.own).length, any_photo: all.filter((o: any) => o.photo).length, ms_median: ms[ms.length >> 1], ms_max: ms.at(-1), opened: opens.length, opened_ready: opens.filter((x) => x.open.ok && !x.open.ai).length, open_ms: opens.map((x) => x.open.ms).sort((a: number, b: number) => a - b)[opens.length >> 1], cooked: opens.filter((x) => x.cooked).length, calls }));
}
await sql.end({ timeout: 1 }); Deno.exit(0);
