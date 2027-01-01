// Today's dishes for Home, the dish page and Cook with me (redesign, 21 Nov).
// One shared copy while the app is open, like feed.ts. Choosing a dish or
// saying it was cooked taps the same buttons as in the chat, so Pronto
// records it exactly as before (planned, cooked, ingredients used).
import { track } from "./track";
import { useEffect, useState } from "react";
import { call, FeedItem, Interrupted, Offline, Told } from "./api";
import { inLine, kitchenSaved, quickStart, useFeed } from "./feed";
import { nextMeals } from "./next-meals";
import { Kind, kindsFor } from "./dish-kind";
import { whyEmpty } from "./why-empty";

// cards: the same steps laid out for Cook with me (21 Dec); older recipes have none.
export type StepCard = { title: string; uses: string[]; parts: { place: string; heat: string; text: string }[] };
export type Recipe = { ingredients: { name: string; amount: string }[]; steps: string[]; doneness: string; cards?: StepCard[] };
export type Dish = {
  n: number; title: string; emoji: string; minutes: number; note: string;
  english?: string | null; cuisine?: string | null; // "warm minced chicken salad", "thai"
  photo?: string | null; // a cookbook dish's own photo (dish-photo.ts on the server), when one matches
  why?: string | null; // Surprise me: what makes it one
  // Its job on the ideas screen (dish-roles.ts on the server): use it up, fastest, something new.
  role?: "use" | "fast" | "new" | "long" | "surprise" | null; role_food?: string | null; role_days?: number | null;
  uses: { name: string; icon: string | null; group?: string }[];
  to_buy: { item: string; why: string }[];
  ask?: { id: string; name: string } | null; // a food for it Pronto isn't sure you still have (26 Dec)
  recipe: Recipe | null;
};
export type Dishes = {
  limited?: boolean; // the request named something to leave out
  id: string; slot: "lunch" | "dinner"; servings: number; outcome: string | null; chosen: number | null;
  ideas_msg: number | null; recipe_msg: number | null; options: Dish[];
  starter?: boolean; // only the notification's dish so far: two more are made when the ideas open
  order?: number[]; // dish numbers in screen order, the big photo first
} | null;
export type Ask = { when: "lunch_today" | "tonight" | "lunch" | "tomorrow"; mood: "any" | "quick" | "light" | "custom"; text?: string;
  more?: boolean; chips?: string[]; nudge?: boolean; food?: string }; // more: "3 new ideas" or "Tweak" on the ideas screen

// The foods of a notification not opened yet ("Fusilli + tuna"): opening it makes dishes with them.
let nudge: string[] | null = null;
// "Cook with this" on a food (Martin, 28 Dec: dishes, not the chat): the ideas screen, once open,
// makes dishes with that food, on the same path and waiting screen as the notification's foods.
let cookFood: { id: string; name: string } | null = null;
let foodWaiting = false;
export function cookWith(id: string, name: string) { cookFood = { id, name: name.toLowerCase() }; foodWaiting = true; }
// True once, for the ideas screen, right after "Cook with this".
export function takeCookWith(): boolean { const w = foodWaiting; foodWaiting = false; return w; }
let current: Dishes = null;
// Pronto choosing dishes belongs to the whole app, not to the screen that asked (Martin, 28 Dec):
// people can look around meanwhile, and a banner at the top says when the dishes are there.
let asking: { label: string; job: Promise<Dishes> } | null = null;
let askError = "";
let askTold = false; // askError is something Pronto told them, not a glitch
export type DishNews = "ready" | "none" | "failed" | null;
let news: DishNews = null;
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

// The last thing they asked for on Home (mood and their own words), kept in
// memory while the app is open, so going back shows it ready to change instead
// of an empty box (Martin, 1 Dec). Not saved anywhere: gone when the app closes.
let lastAsk: Ask | null = null;
// A line from Pronto above these dishes (plain food when someone isn't well). Not kept.
let tip: string | null = null;
export const lastAskFor = () => lastAsk;
// The words sent with the ideas on screen. If they named something to leave out (the server says so:
// limited), they go along with every new round. Kept in memory only, never on the phone.
let sentWords = "";
// Typed dates that have passed: expiry date, or the day they bought it? (27 Dec)
export type DateWhich = { id: string; name: string; date: string; msg: number };
let dateAsks: DateWhich[] = [];
export const wordsKept = () => (current?.limited ? sentWords : "");
// Set when the last ask brought no new dishes: the reason, shown on the ideas screen. Not kept.
let emptyWhy: string | null = null;
export const nothingNew = () => emptyWhy !== null;
// Two more dishes next to the notification's one (Martin, 24 Dec): asked once, while that dish
// is already on screen.
let completing: Promise<void> | null = null;
let completeError = "";
// The recipe is written when a dish is opened, so "How it goes" shows before "Cook this" (Martin,
// 28 Dec). One request per dish, shared by every screen; going back to look at another dish never
// stops or blocks it. Kept by dish (its title too: a dish can be replaced under the same number).
const keyOf = (sid: string, x: { n: number; title: string }) => `${sid}:${x.n}:${x.title}`;
const writing = new Map<string, Promise<Recipe | null>>();
const writeError = new Map<string, string>();
// "I cooked it" or "Not today" on its way to Pronto: the screens already show it as done.
type Telling = { sid: string; n: number | null; outcome: "cooked" | "later" } | null;
let telling: Telling = null;
// It didn't get through: said at the top of any screen, unless the screen itself says so.
let untold: { outcome: "cooked" | "later"; n: number | null } | null = null;
export const clearUntold = () => { untold = null; emit(); };
let view: Dishes = null, viewOf: Dishes = null, viewFor: Telling = null;
function onView(): Dishes {
  if (current !== viewOf || telling !== viewFor) {
    view = current && telling?.sid === current.id ? { ...current, ...(telling.outcome === "cooked" ? { chosen: telling.n, outcome: "cooked" } : { chosen: null, outcome: null }) } : current;
    viewOf = current; viewFor = telling;
  }
  return view;
}
// "Cook this" on its way to Pronto, while the steps are already on screen.
let choosing: Promise<void> | null = null;
// The server's copy can be a moment behind: a pick on its way and a recipe just written stay.
function keepPick(next: Dishes): Dishes {
  if (!next || !current || next.id !== current.id) return next;
  const was = current;
  return { ...next, ...(choosing ? { chosen: was.chosen, outcome: was.outcome, recipe_msg: null } : {}),
    options: next.options.map((o) => (o.recipe ? o : { ...o, recipe: was.options.find((x) => keyOf(was.id, x) === keyOf(next.id, o))?.recipe ?? null })) };
}
function openRecipe(x: Dish): Promise<Recipe | null> {
  if (!current) return Promise.resolve(null);
  if (x.recipe) return Promise.resolve(x.recipe);
  const sid = current.id, key = keyOf(sid, x);
  const going = writing.get(key);
  if (going) return going;
  writeError.delete(key);
  const job = call<{ recipe: Recipe }>("dish_open", { id: sid, n: x.n })
    .then(({ recipe }) => {
      if (current?.id === sid) current = { ...current, options: current.options.map((o) => (keyOf(sid, o) === key ? { ...o, recipe } : o)) };
      return recipe;
    })
    .catch((e: any) => { writeError.set(key, e?.message ?? "Something went wrong. Try again."); return null; })
    .finally(() => { writing.delete(key); emit(); });
  writing.set(key, job);
  emit();
  return job;
}

type Answer = { dishes: Dishes; feed?: FeedItem[]; tip?: string | null; nudge?: string[] | null; date_asks?: DateWhich[] };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// Pronto keeps working when the connection drops (a locked phone, another app, a lift), so the new
// dishes are looked for a while before anyone is told it failed.
async function askDishes(ask: Ask): Promise<Answer> {
  const known = loaded, was = current;
  await kitchenSaved(); // a food just finished must not be in the dishes
  try { return await call<Answer>("dishes", { ask }); } catch (e) {
    // A server that stopped halfway often saved the dishes just before: a short look, not a minute (31 Dec).
    const cut = e instanceof Interrupted;
    if (!(e instanceof Offline || cut) || !known) throw e;
    for (let i = 0; i < (cut ? 3 : 15); i++) {
      await sleep(cut ? 1500 : 4000);
      const out = await call<Answer>("dishes").catch((x) => { if (x instanceof Offline || x instanceof Interrupted) return null; throw x; });
      if (out?.dishes && (out.dishes.id !== was?.id || out.dishes.options.length !== was?.options.length)) return out;
    }
    throw e;
  }
}

export function useUntold() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const l = () => setTick((t) => t + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return untold;
}

export function useDishNews(): [DishNews, () => void] {
  const [, setTick] = useState(0);
  useEffect(() => {
    const l = () => setTick((t) => t + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return [news, () => { if (news) { news = null; emit(); } }];
}

// "Pronto didn't answer" goes away by itself after 3 seconds on screen (Martin, 31 Dec: it stayed for minutes).
// Only counted while it can be seen: not on another screen, nor with the phone locked.
// What Pronto told them ("check with a doctor... call 112", "tap Tweak and type it again") is too long
// and too important for 3 seconds: it stays until they ask again or leave the screen.
export function useBriefError(message: string, seen: boolean, quiet: () => void, told = false) {
  useEffect(() => {
    if (!message || !seen) return;
    if (told) return quiet;
    let t: ReturnType<typeof setTimeout> | undefined;
    const start = () => { clearTimeout(t); if (typeof document === "undefined" || !document.hidden) t = setTimeout(quiet, 3000); };
    start();
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", start);
    return () => { clearTimeout(t); if (typeof document !== "undefined") document.removeEventListener("visibilitychange", start); };
  }, [message, seen, told]);
}

export function useDishes() {
  const feed = useFeed();
  const [, setTick] = useState(0);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const l = () => setTick((t) => t + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);

  const load = async (ask?: Ask): Promise<Dishes> => {
    if (!ask) return fetchDishes();
    if (asking) return asking.job;
    const label = ask.food && cookFood ? `Pronto is finding dishes with your ${cookFood.name}. Look around, you'll hear when they're ready.`
      : ask.nudge && nudge?.length ? `Pronto is finding dishes with your ${nudge.join(" and ")}. Look around, you'll hear when they're ready.`
      : "Pronto is choosing your dishes. Look around, you'll hear when they're ready.";
    askError = ""; news = null;
    const job = fetchDishes(ask).then((x) => { news = emptyWhy === null ? "ready" : "none"; return x; },
      (e: any) => { askTold = e instanceof Told; askError = e?.message ?? "Something went wrong. Try again."; news = "failed"; throw e; })
      .finally(() => { asking = null; emit(); });
    asking = { label, job };
    emit();
    return job;
  };
  const fetchDishes = async (ask?: Ask) => {
    if (ask && !ask.more && !ask.nudge && !ask.food) lastAsk = { ...ask };
    const words = ask ? String((ask as { text?: string }).text ?? "") : null;
    if (ask) emptyWhy = null;
    if (!ask && !foodWaiting) cookFood = null; // looking at the dishes again: that request is over
    setError("");
    if (!ask) setBusy("");
    try {
      const was = current; // what was there when they asked: looking around may reload it meanwhile
      const out = ask ? await askDishes(ask) : await call<Answer>("dishes");
      if (ask) emptyWhy = whyEmpty(was, out.dishes, out.feed);
      if (out.dishes && out.dishes.id !== was?.id) askError = ""; // new dishes came after all: nothing went wrong any more
      current = keepPick(out.dishes);
      if (words !== null) sentWords = words;
      nudge = out.nudge ?? null;
      if (ask?.food) cookFood = null;
      dateAsks = out.date_asks ?? [];
      if (ask) tip = out.tip ?? null;
      loaded = true;
      emit();
      if (ask) feed.refresh().catch(() => {});
      return out.dishes;
    } catch (e: any) {
      if (!ask) setError(e?.message ?? "Something went wrong. Try again.");
      throw e;
    } finally {
      if (!ask) setBusy("");
    }
  };

  // Taps a button on Pronto's message for these dishes (same as in the chat).
  const tap = async (msgId: number | null, data: string) => {
    if (!msgId) throw new Error("Those ideas have expired. Ask for new ones on Home.");
    const item = feed.items.find((m) => m.id === msgId) ?? ({ id: msgId, text: "", html: false, at: "", buttons: [] } as FeedItem);
    await feed.tap(item, { text: "", data });
    await load();
  };

  return {
    dishes: onView(),
    tip,
    emptyWhy,
    loaded,
    busy: busy || "",
    error,
    // Shared by every screen: Pronto choosing dishes, and why that last failed.
    asking: asking?.label ?? "",
    askError,
    askTold: !!askError && askTold,
    quiet: () => { setError(""); if (askError) { askError = ""; emit(); } },
    load,
    ask: (a: Ask) => load(a),
    // From its notification: dishes with the foods it named, or whatever is already there.
    dateAsks,
    // The same buttons as in the chat; what Pronto answers shows above the dishes.
    answerDate: async (a: DateWhich, expiry: boolean) => {
      setBusy("One moment…"); setError("");
      try {
        await tap(a.msg, `dq:${a.id}:${expiry ? "e" : "b"}`);
        track("feature_used", { feature: "date_meaning", result: expiry ? "expiry" : "purchase" });
        const said = expiry ? `Okay, ${a.date} is the expiry date of the ${a.name}.` : `Okay, Pronto counts from the day you bought the ${a.name}.`;
        if (current?.options.length) tip = said; else emptyWhy = said;
        emit(); feed.loadKitchen().catch(() => {});
      } catch (e: any) { setError(e?.message ?? "Something went wrong. Try again."); } finally { setBusy(""); }
    },
    nudgeFoods: () => (cookFood ? [cookFood.name] : nudge),
    openNudge: () => load(cookFood
      ? { when: nextMeals(feed.settings?.meals ?? quickStart?.meals)[0][0], mood: "any", food: cookFood.id }
      : { when: "tonight", mood: "any", nudge: true }),
    completing: !!completing,
    completeError,
    complete: () => {
      if (completing || !current?.starter) return;
      completeError = "";
      completing = call<{ dishes: Dishes }>("dishes", { ask: { complete: true } })
        .then((out) => { if (out.dishes) current = keepPick(out.dishes); feed.refresh().catch(() => {}); })
        .catch((e: any) => { completeError = e?.message ?? "Something went wrong. Try again."; })
        .finally(() => { completing = null; emit(); });
      emit();
    },
    // "Still have the bulgur?" on an idea. No: Pronto takes it off the list and puts another dish
    // in the place of each one that needed it.
    stillHave: async (dish: Dish, have: boolean) => {
      if (!current || !dish.ask) return;
      const name = dish.ask.name;
      if (!have) setBusy("Finding you another dish…");
      setError("");
      try {
        const out = await call<{ how: string }>("dish_have", { id: current.id, n: dish.n, item: dish.ask.id, have });
        await load();
        tip = have ? null : out.how === "none" ? `Okay, no ${name}. I found nothing to replace that dish.` : `Okay, no ${name}. Here's something else.`;
        emit();
        if (!have) { feed.loadKitchen().catch(() => {}); feed.refresh().catch(() => {}); }
      } catch (e: any) { setError(e?.message ?? "Something went wrong. Try again."); throw e; } finally { setBusy(""); }
    },
    // Opening a dish: its recipe, without choosing it.
    openRecipe,
    writeError: (x: Dish) => (current && writeError.get(keyOf(current.id, x))) || "",
    // "Cook this": Pronto plans the dish and puts the recipe in the chat, while the steps are already
    // on screen. Picking another dish later simply switches to it.
    choose: (x: Dish): Promise<void> => {
      if (!current || (current.chosen === x.n && ["planned", "cooked"].includes(current.outcome ?? ""))) return choosing ?? Promise.resolve();
      const before = { chosen: current.chosen, outcome: current.outcome, recipe_msg: current.recipe_msg }, sid = current.id;
      setError("");
      current = { ...current, chosen: x.n, outcome: "planned", recipe_msg: null };
      emit();
      const job: Promise<void> = (choosing ?? Promise.resolve()).catch(() => {})
        .then(() => call("dish_cook", { id: sid, n: x.n }))
        .then(() => { if (choosing === job) choosing = null; return load(); })
        .then(() => { feed.refresh().catch(() => {}); })
        .catch((e: any) => {
          // Not planned after all (no connection, say): the steps stay readable, and "I cooked it" tries again.
          if (choosing === job) choosing = null;
          if (current?.id === sid && current.chosen === x.n && !current.recipe_msg) { current = { ...current, ...before }; emit(); }
          setError(e?.message ?? "Something went wrong. Try again.");
          throw e;
        });
      choosing = job;
      return job;
    },
    // "I cooked it" or "Not today", the same from every screen: shown at once, and Pronto is told
    // behind it (30 Dec). The cooking session (and its "Back to cooking" line) ends, and the kitchen
    // is looked up again; new dishes wait for it, so a food just used isn't in them.
    // x: the dish on screen. If Pronto never heard it was chosen (no connection), that goes first.
    finish: (outcome: "cooked" | "later", x?: Dish): Promise<void> => {
      if (!current) return Promise.resolve();
      const sid = current.id;
      const kept = cookSession.end();
      telling = { sid, n: x?.n ?? current.chosen, outcome }; untold = null;
      setError("");
      emit();
      const job = async () => {
        await choosing?.catch(() => {});
        if (x && current && (current.chosen !== x.n || !current.recipe_msg)) {
          if (outcome === "later" && current.chosen !== x.n) return; // never planned: nothing to take back
          await call("dish_cook", { id: sid, n: x.n });
          await load();
        }
        if (current?.id !== sid || !current.recipe_msg) throw new Error("Those ideas have expired. Ask for new ones on Home.");
        try { await tap(current.recipe_msg, `k:${sid}:${outcome === "cooked" ? "cooked" : "back"}`); }
        catch (e) {
          // Only the answer got lost? Then the dishes say it was done.
          await load().catch(() => {});
          if (current?.id !== sid || (outcome === "cooked" ? current.outcome !== "cooked" : current.chosen !== null)) throw e;
        }
        track("cook_completed", { outcome });
      };
      const told = job().then(() => { telling = null; emit(); }, (e: any) => {
        telling = null;
        untold = { outcome, n: x?.n ?? current?.chosen ?? null };
        if (kept) cookSession.back(kept);
        setError(e?.message ?? "Something went wrong. Try again.");
        emit();
        throw e;
      });
      // Kitchen changes and new dishes wait for it, but never longer than 20 seconds.
      inLine(() => Promise.race([told.catch(() => {}), sleep(20_000)])).then(() => feed.loadKitchen()).catch(() => {});
      return told;
    },
  };
}

// A photo for a dish, by what kind of dish it is. Bundled with the app at
// phone sharpness (1080 px), so nothing is fetched from anyone
// (assets/dishes/SOURCE.md). Every dish gets a real photo, never a drawing
// (Martin, 22 Nov); a kind with no photo of its own gets fresh ingredients.
/* eslint-disable @typescript-eslint/no-require-imports */
const P = {
  pasta: require("../../assets/dishes/pasta.jpg"), bowl: require("../../assets/dishes/bowl.jpg"),
  eggs: require("../../assets/dishes/eggs.jpg"), salad: require("../../assets/dishes/salad.jpg"),
  pizza: require("../../assets/dishes/pizza.jpg"), toast: require("../../assets/dishes/toast.jpg"),
  sweet: require("../../assets/dishes/sweet.jpg"), veg: require("../../assets/dishes/veg.jpg"),
  peppers: require("../../assets/dishes/peppers.jpg"), greens: require("../../assets/dishes/greens.jpg"),
};

// A matched dish's own photo (21 Dec), from the public "photos" bucket. l: 1200 px wide.
const DISH_BASE = `${process.env.EXPO_PUBLIC_SUPABASE_URL ?? ""}/storage/v1/object/public/photos/dishes`;
export function ownPhoto(key: string | null | undefined, size: "l" | "m" = "l"): { uri: string } | null {
  return key && DISH_BASE.startsWith("http") && /^[a-z0-9_]+$/.test(key) ? { uri: `${DISH_BASE}/${key}/${size}.jpg` } : null;
}
export function photoFor(title: string, others: string[] = [title]): number {
  return P[kindFor(title, others)] ?? P.veg;
}
function kindFor(title: string, others: string[]): Kind {
  const all = others.includes(title) ? others : [title, ...others];
  return kindsFor(all)[all.indexOf(title)];
}

export const INGREDIENTS = P.veg;
// For a dish no photo is right for: a set table, no food (27 Dec).
export const NO_FOOD = require("../../assets/dishes/no-food.jpg");
export const MOOD = { any: P.bowl, quick: P.eggs, light: P.salad };

// Cook with me keeps going when you leave it (Martin, 22 Nov): which dish and
// step you're on and the timer, kept for the day on this phone. The timer
// runs on the clock (endsAt), so it keeps counting while you're elsewhere,
// and the alarm (CookBar in the layout) rings wherever you are in the app.
// Several can run at once (28 Dec: the rice keeps counting while you fry the
// garlic). key: "step.chain"; phase: which of that chain's times it is.
export type CookTimer = { key: string; step: number; phase: number; label: string; total: number; endsAt: number | null; left: number; rang?: boolean };
// at: how far each chain of times has got ("1.0": 2 = its third time is next).
export type CookSession = { sid: string; n: number; title: string; step: number; steps: number; timers: CookTimer[]; at: Record<string, number> };
let cook: CookSession | null = (() => {
  try {
    const v = JSON.parse(globalThis.localStorage?.getItem("tavola_cook") ?? "null");
    return v && v.day === new Date().toDateString() && v.s ? { ...v.s, timers: v.s.timers ?? [], at: v.s.at ?? {} } : null;
  } catch { return null; }
})();
const cookListeners = new Set<() => void>();
// A run's id for measurement: made from the dish request's id and the dish number, no names.
const runId = () => (cook ? `${String(cook.sid).replace(/[^0-9a-f-]/gi, "").slice(0, 28)}${cook.n}` : "");
function saveCook(next: CookSession | null) {
  cook = next;
  try { globalThis.localStorage?.setItem("tavola_cook", JSON.stringify({ day: new Date().toDateString(), s: next })); } catch { /* no storage */ }
  cookListeners.forEach((l) => l());
}
export const cookSession = {
  get: () => cook,
  // Pilot measurement (18 Dec): a run is this dish today; steps and timers by number only.
  start: (sid: string, n: number, title: string, steps: number) => {
    if (cook && cook.sid === sid && cook.n === n) return;
    saveCook({ sid, n, title, step: 0, steps, timers: [], at: {} });
    track("cook_started", { run: runId(), steps });
  },
  step: (step: number) => {
    if (!cook) return;
    const before = cook.step;
    // A timer that already rang on the step you leave is dealt with.
    saveCook({ ...cook, step, timers: step === before ? cook.timers : cook.timers.filter((t) => t.step !== before || !timerDone(t)) });
    if (step !== before) track("cook_step_viewed", { run: runId(), step: step + 1, direction: step > before ? "next" : "back" });
  },
  setTimer: (t: CookTimer) => {
    if (!cook) return;
    const was = cook.timers.find((x) => x.key === t.key);
    saveCook({ ...cook, timers: [...cook.timers.filter((x) => x.key !== t.key), { ...t, rang: false }], at: { ...cook.at, [t.key]: t.phase } });
    if (t.endsAt && t.left === t.total && !(was?.endsAt && was.phase === t.phase)) track("timer_started", { run: runId(), step: t.step + 1, duration_s: t.total });
  },
  // Stops a chain's timer and moves it to a phase (its first, the next, or past the last).
  setPhase: (key: string, phase: number) => {
    if (!cook) return;
    const was = cook.timers.find((x) => x.key === key);
    saveCook({ ...cook, timers: cook.timers.filter((x) => x.key !== key), at: { ...cook.at, [key]: phase } });
    if (was && !timerDone(was)) track("timer_stopped", { run: runId(), step: was.step + 1, mode: "reset" });
  },
  rang: (key: string) => {
    const t = cook?.timers.find((x) => x.key === key);
    if (!cook || !t) return;
    saveCook({ ...cook, timers: cook.timers.map((x) => (x === t ? { ...x, rang: true } : x)) });
    track("timer_finished", { run: runId(), step: t.step + 1 });
  },
  end: () => { const was = cook; saveCook(null); return was; },
  back: (was: NonNullable<typeof cook>) => { if (!cook) saveCook(was); }, // "I cooked it" didn't get through
};
export const timerDone = (t: CookTimer) => !!t.endsAt && timeLeft(t) === 0;
export function timeLeft(t: Pick<CookTimer, "endsAt" | "left">): number {
  return t.endsAt ? Math.max(0, Math.round((t.endsAt - Date.now()) / 1000)) : t.left;
}
export function useCook() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const l = () => setTick((x) => x + 1);
    cookListeners.add(l);
    const iv = setInterval(l, 1000); // the clock face
    return () => { cookListeners.delete(l); clearInterval(iv); };
  }, []);
  return cook;
}
