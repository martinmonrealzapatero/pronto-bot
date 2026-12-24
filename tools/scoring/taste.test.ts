// What the stars and describers do to the ideas shown (Martin, 24 Dec).
// Run: node --experimental-strip-types tools/scoring/taste.test.ts
import { choose, type Candidate, type Context } from "../../supabase/functions/_shared/scoring.ts";
import { asksForDish, cleanTags, comesBack, isOut, learn, likes, sameDish, tasteLines, tastePoints, type Rated } from "../../supabase/functions/_shared/taste.ts";
import { pickBase, type BaseRecipe } from "../../supabase/functions/_shared/base-recipes.ts";
let failed = 0;
const ok = (c: boolean, what: string) => { console.log(`${c ? "PASS" : "FAIL"}  ${what}`); if (!c) failed++; };
const R = (title: string, stars: number, tags: string[] = [], daysAgo = 10, kind = "curry", cuisine = "thai"): Rated => ({ title, stars, tags, daysAgo, kind, cuisine, protein: "fish", rich: false, fried: false });
const C = (title: string, kind: string, cuisine: string, o: Partial<Candidate> = {}): Candidate => ({ title, kind, cuisine, main: title, minutes: 20,
  tags: { veg: 1, protein: "poultry", carb: "refined", fried: false, rich: false }, foodsDays: [3], ...o });
const show = (cs: Candidate[], rated: Rated[], o: Partial<Context> = {}) => {
  const t = learn(rated);
  return choose(cs, { urgentDays: [3], week: [], mood: "anything", typedRequest: false, weekend: false, lazy: false, favourites: [], cooked: [], limit: 30,
    taste: (x) => tastePoints(t, x, 30, o.week ?? []), ...(rated.length ? { familiar: (x: Candidate) => likes(t, x) > 0.3 } : {}), ...o }).picked;
};
const curry = C("Thai fish curry", "curry", "thai"), red = C("Thai red chicken curry", "curry", "thai"), noodles = C("Pad kra pao", "stir_fry", "thai");
const pasta = C("Pasta al pomodoro", "pasta", "italian"), tacos = C("Beef tacos", "tacos", "mexican");

ok(tastePoints(learn([]), curry, 30) === 0, "no ratings yet: nothing changes");
ok(show([pasta, curry, tacos], [R("Thai fish curry", 5, ["tasty"])])[0].title === "Thai fish curry", "5 stars, 10 days ago: the dish comes first");
ok(tastePoints(learn([R("Thai fish curry", 5, [], 2)]), curry, 30) < tastePoints(learn([R("Thai fish curry", 5, [], 8)]), curry, 30), "5 stars but eaten 2 days ago: not pushed yet");
ok(!comesBack(learn([R("Thai fish curry", 5, [], 6)]), curry) && comesBack(learn([R("Thai fish curry", 4, [], 7)]), curry), "a liked dish may return from day 7");
ok(isOut(learn([R("Thai fish curry", 1)]), { title: "Thai-style fish curry" }), "1 star: out for good, also under a slightly different name");
ok(!isOut(learn([R("Thai fish curry", 1)]), red) && !sameDish({ title: "Beef tacos" }, { title: "Fish tacos" }), "1 star doesn't take out other curries");
ok(show([curry, pasta, tacos], [R("Thai fish curry", 2)]).at(-1)!.title === "Thai fish curry", "2 stars: the dish drops to last");
const hard = learn([R("Thai fish curry", 2, ["difficult"])]);
ok((hard.cuisines.get("thai") ?? 0) === 0 && likes(hard, red) === 0, "\"Too difficult\" never counts against Thai food or curries");
ok(tastePoints(hard, { ...pasta, difficulty: "hard" }, 30) < tastePoints(hard, { ...pasta, difficulty: "easy" }, 30), "\"Too difficult\": easier dishes gain, hard ones lose");
ok(tastePoints(learn([R("Thai fish curry", 2, ["taste"])]), noodles, 30) < 0, "\"Didn't like the taste\": similar dishes lose a little");
const long = learn([R("x y", 3, ["long"])]);
ok(tastePoints(long, { ...pasta, minutes: 30 }, 30) < tastePoints(long, { ...pasta, minutes: 15 }, 30), "\"Took too long\": quicker dishes win");
const heavy = learn([R("x y", 3, ["heavy"])]);
ok(tastePoints(heavy, { ...pasta, tags: { ...pasta.tags, rich: true } }, 30) < tastePoints(heavy, pasta, 30), "\"Too heavy\": rich dishes lose");
const thin = learn([R("x y", 3, ["not_filling"])]);
ok(tastePoints(thin, { ...pasta, tags: { ...pasta.tags, carb: "none" } }, 30) < tastePoints(thin, pasta, 30), "\"Not filling\": dishes without a carb or protein lose");
ok(tastePoints(learn([R("Thai fish curry", 5)]), red, 30) > 0, "loved one Thai curry: another gains a little");
const loved = Array.from({ length: 12 }, (_, i) => R(`Thai dish ${i} number${i}`, 5));
ok(show([C("Pasta with milk", "pasta", "italian", { foodsDays: [0] }), curry], [...loved, R("Thai fish curry", 5)], { urgentDays: [0, 3] })[0].title === "Pasta with milk", "food going off today still leads over the most loved dish");
ok(learn([R("Thai fish curry", 5, [], 9), R("Thai fish curry", 1, [], 90)]).rated[0].stars === 5, "a new rating of the same dish replaces the old one");
ok(cleanTags(5, ["tasty", "difficult", "<x>"]).join() === "tasty" && cleanTags(2, ["difficult", "tasty"]).join() === "difficult", "only describers that go with the stars are kept");
ok(/Never suggest.*Thai fish curry/.test(tasteLines(learn([R("Thai fish curry", 1)]))), "the idea writer is told what not to suggest");
// Similar dishes, and variety (Martin, 24 Dec, second note).
const one = learn([R("Thai fish curry", 5)]), pt = (x: Candidate, t = one, week: any[] = []) => tastePoints(t, x, 30, week);
const viet = C("Vietnamese beef stew", "stew", "vietnamese"), fishItalian = C("Baked cod", "fish_plate", "italian", { tags: { veg: 1, protein: "fish", carb: "potato", fried: false, rich: false } });
console.log("  one 5-star Thai fish curry gives:", [red, noodles, viet, fishItalian, pasta].map((x) => `${x.title} +${pt(x)}`).join(", "));
ok(pt(red) > pt(noodles) && pt(noodles) > 0, "same cuisine and kind gains most, same cuisine alone gains some");
ok(pt(viet) > 0 && pt(viet) < pt(red), "a neighbouring cuisine and kind (Vietnamese stew) gains a little");
ok(pt(pasta) === 0, "an unrelated dish isn't touched");
const bad1 = learn([R("Thai fish curry", 1, ["taste"])]);
ok(pt(red, bad1) < 0 && pt(red, bad1) > -6 && !isOut(bad1, red), "1 star for the taste lowers similar dishes, never removes them");
ok(pt(red, learn([R("Thai a b", 5), R("Thai c d", 5), R("Thai e f", 4)])) > pt(red), "more ratings that agree make it surer");
const fan = Array.from({ length: 8 }, (_, i) => R(`Thai d${i} n${i}`, 5));
const had = (n: number) => Array.from({ length: n }, (_, i) => ({ cuisine: "thai", kind: "x", daysAgo: i + 1, eaten: true }));
ok(pt(red, learn(fan), had(3)) < pt(red, learn(fan)) / 2, "three Thai meals this week: Thai food is pushed much less");
const ago = (...days: number[]) => days.map((d) => ({ cuisine: "thai", kind: "x", daysAgo: d, eaten: true }));
ok(pt(red, learn(fan), ago(7, 8, 9)) === pt(red, learn(fan)), "the full push is back the next week, once those meals are 7 days old (Martin, 24 Dec)");
ok(pt(red, learn(fan), ago(1, 2, 3)) < pt(red, learn(fan), ago(5, 6, 7)) && pt(red, learn(fan), ago(5, 6, 7)) < pt(red, learn(fan)), "and it comes back step by step as each meal passes 7 days");
const thai = [red, noodles, C("Thai prawn soup", "soup", "thai"), C("Thai rice salad", "salad", "thai")];
const mix = show([...thai, C("Lentil bowl", "bowl", "greek")], fan);
ok(mix.length === 3 && mix.filter((x) => x.cuisine === "thai").length === 2, `a Thai fan still sees something else: ${mix.map((x) => x.title).join(", ")}`);
ok(show([...thai, C("Lentil bowl", "bowl", "greek")], fan, { typedRequest: true, specific: true, mood: "custom" }).every((x) => x.cuisine === "thai"), "but asking for Thai gives Thai: their words beat variety");
ok(show([...thai, C("Lentil bowl", "bowl", "greek")], fan, { typedRequest: true, mood: "custom" }).some((x) => x.cuisine !== "thai"), "\"something warm\" isn't specific: variety stays on");
ok(["pasta tonight", "a good soup", "What I want: one of my favourites", "the curry again please"].every(asksForDish), "read as asking for something specific");
ok(!["something warm", "no pasta please", "I'm tired of soup", "What I want: quicker, lighter", "anything but pizza"].some(asksForDish), "not read as specific, or asks for something different");
ok(!/keep it varied/.test(tasteLines(learn(fan), false)) && /keep it varied/.test(tasteLines(learn(fan))), "the idea writer is asked for variety unless they were specific");
const due = show([...thai.map((x, i) => (i < 2 ? { ...x, foodsDays: [0] } : x)), C("Lentil bowl", "bowl", "greek")], fan, { urgentDays: [0] });
ok(due.filter((x) => x.usesToday).length >= 2, "variety never costs the 2 ideas that use food going off today");
// A year of a Thai fan's dinners in small: 28 days, 6 mixed ideas a day, they eat the first and love all Thai.
{
  const pool = ["thai", "italian", "greek", "mexican", "indian", "french", "japanese"].flatMap((c) => ["curry", "stir_fry", "soup", "salad", "bowl", "tray_bake"].map((k) => C(`${c} ${k} ${c}${k}`, k, c)));
  const run = (rate: boolean) => {
    const eaten: any[] = []; let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let d = 0; d < 28; d++) {
      const day = [...pool].sort(() => rnd() - 0.5).slice(0, 5); if (!day.some((x) => x.cuisine === "thai")) day.push(pool[Math.floor(rnd() * 6)]);
      const week = eaten.map((e) => ({ ...e, daysAgo: d - e.day }));
      const got = show(day, rate ? week.map((e) => R(e.title, e.cuisine === "thai" ? 5 : 3, [], e.daysAgo, e.kind, e.cuisine)) : [], { week });
      eaten.push({ title: got[0].title, cuisine: got[0].cuisine, kind: got[0].kind, main: got[0].main, day: d, eaten: true });
    }
    return { thai: eaten.filter((e) => e.cuisine === "thai").length, cuisines: new Set(eaten.map((e) => e.cuisine)).size };
  };
  const off = run(false), on = run(true);
  console.log(`  28 dinners, someone who loves Thai: ${off.thai} Thai without ratings, ${on.thai} with; ${on.cuisines} of 7 cuisines eaten`);
  ok(on.thai > off.thai && on.thai <= 14 && on.cuisines >= 5, "ratings bring more of what they love, never more than half, and most cuisines still come up");
}
const rec = (id: string, title: string): BaseRecipe => ({ id, title, cuisine: "italian", kind: "pasta", minutes: 15, moods: [], foods: ["dry_pasta"], extras: [], allergens: [], steps: [] });
const pick = (rated: Rated[]) => { const t = learn(rated); return pickBase([rec("a", "Pasta al pomodoro"), rec("b", "Pasta e ceci")], [{ name: "Spaghetti", food_group: "pantry", days: null, staple: false }],
  { slot: "dinner", minutes: 30, request: "", mood: "anything", allowBuying: false, avoidTitles: ["pasta al pomodoro"].filter((x) => !comesBack(t, { title: x })), isOut: () => false, allergenWord: (x) => x, day: "2026-12-24",
    skip: (r) => isOut(t, { title: r.title, base: r.id }), boost: (r) => tastePoints(t, { ...r, base: r.id }, 30) / 4 }).map((x) => x.recipe.id).join(); };
ok(pick([]) === "b" && pick([R("Pasta al pomodoro", 5)]).startsWith("a"), "cookbook: a loved dish is back on the list, a merely cooked one still isn't");
ok(pick([R("Pasta e ceci", 1)]) === "", "cookbook: a 1-star dish is never listed");
console.log(failed ? `\n${failed} FAILED` : "\nAll taste tests passed."); if (failed) process.exit(1);
