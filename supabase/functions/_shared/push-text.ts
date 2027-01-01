// What a notification says (Martin, 29 Nov and 17 Dec): the title is the
// topic, the body the specific thing and what's waiting in the app. Built
// from the same data as the message, never by the model. Lock-screen sized:
// title up to 40 characters, body up to 90.
export type Push = {
  kind: PushKind;
  title?: string;
  body?: string;
  style?: string; // which wording it used (meal-push.ts), to see which ones people open
  url?: string; // the screen it opens, e.g. "/dishes"
  seenOn?: string; // the screen that shows an answer asked for outside the chat
  // Only the chat shows this one: Pronto's face on Home gets a dot until they open it (1 Jan).
  // "shop" is about a nearly empty kitchen, so the app drops it once there is food again.
  waits?: "question" | "shop";
};
// receipt and answer react to something the person just did; the rest are scheduled.
// signup: a sign-up waiting for Martin (his phone only); joined: Martin let someone in.
export type PushKind = "ideas" | "expiry" | "streak" | "fixed" | "week" | "receipt" | "answer" | "signup" | "joined" | "other";
// The screens where the person already sees it: a read receipt shows in the chat too.
// These are never limited to one a day per kind: each sign-up and each "you're in" is told.
export const REACTIVE_SCREEN: Partial<Record<PushKind, string[]>> = { receipt: ["receipt", "pronto"], answer: ["pronto"], signup: ["people"], joined: [] };
export const MAX_PUSHES_PER_DAY = 3;
// A question Pronto asks by himself: its notification opens the chat, where the answer buttons are.
export const ASKS: Push = { kind: "other", url: "/pronto", waits: "question" };

export const GENERIC = { title: "Pronto", body: "Something new from Pronto is waiting in the app." };

export function cut(t: string, n: number): string {
  t = t.replace(/\s+/g, " ").trim();
  if (t.length <= n) return t;
  const w = t.slice(0, n - 1);
  const sp = w.lastIndexOf(" ");
  return `${(sp > n * 0.5 ? w.slice(0, sp) : w).replace(/[,;:\s]+$/, "")}…`;
}

export function plain(text: string): string {
  return text.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\p{Extended_Pictographic}\uFE0F?/gu, "").replace(/\s+/g, " ").trim();
}

// Never on a lock screen: anything about allergies, diet or health.
export const SENSITIVE = /allerg|intoller|intoleran|celiac|coeliac|gluten|lactos|lattosio|vegan|vegetarian|diet|halal|kosher|pregnan|incinta|medic|health|salute/i;

const firstSentence = (t: string) => {
  const m = t.match(/^(.+?[.!?])(\s|$)/);
  return { first: (m ? m[1] : t).replace(/[.]$/, ""), rest: m ? t.slice(m[0].length).trim() : "" };
};

const lc = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const list = (xs: string[]) => xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;

// Lunch or dinner ideas: the top dish is the title.
export function ideasPush(o: { slot: string; tomorrow?: boolean; dishes: { title: string; minutes: number; uses: number }[]; useToday: string[] }): Push {
  const top = o.dishes[0];
  if (!top) return { kind: "ideas", url: "/dishes" };
  const head = o.slot === "lunch" ? (o.tomorrow ? "Lunch tomorrow" : "Lunch idea") : (o.tomorrow ? "Tomorrow" : "Tonight");
  const more = o.dishes.length - 1;
  const moreText = more > 0 ? ` Pronto has ${more} more.` : "";
  const body = o.useToday.length
    ? `Your ${list(o.useToday.slice(0, 2))} ${o.useToday.length > 1 ? "are" : "is"} best used today.${moreText} Want to see?`
    : `Uses ${top.uses} thing${top.uses === 1 ? "" : "s"} you have, ready in ${top.minutes} min.${moreText} Want to see?`;
  return { kind: "ideas", title: cut(`${head}: ${lc(top.title)}`, 40), body: cut(body, 90), url: "/dishes" };
}

// The morning warning: raw meat or fish going off today.
export function expiryPush(foods: string[]): Push {
  const f = list(foods.slice(0, 2));
  return { kind: "expiry", title: cut(`Your ${f} should be used today`, 40), body: "Cook it tonight or freeze it now? Pronto has ideas.", url: "/fridge" };
}

export function streakPush(days: number, risk: string): Push {
  return risk === "reset"
    ? { kind: "streak", title: "Update your fridge for today", body: `Takes 10 seconds and saves your ${days}-day streak 🔥`, url: "/fridge" }
    : { kind: "streak", title: "Update your fridge for today", body: `Takes 10 seconds and keeps your ${days}-day streak. A freeze covered yesterday.`, url: "/fridge" };
}

// Reports or ideas the person sent that are now fixed or done. Only called when there is at least one.
export function fixedPush(rows: { kind: string; what: string }[]): Push {
  if (rows.length === 1) {
    const what = plain(rows[0].what);
    return {
      kind: "fixed",
      title: cut(`Fixed: ${lc(what)}`, 40),
      body: rows[0].kind === "idea" ? "Your idea is live now. Thanks for helping make Pronto better." : "Thanks to your report, it works now. Take a look.",
      url: "/",
    };
  }
  return { kind: "fixed", title: `${rows.length} of your reports are fixed`, body: "See what changed thanks to you.", url: "/" };
}

export function weekPush(o: { used: number; meals: number; eur?: number }): Push {
  const title = (o.eur ?? 0) >= 0.5 ? `Your week: €${(o.eur as number).toFixed(2)} of food saved`
    : o.used > 0 ? `Your week: ${o.used} food${o.used === 1 ? "" : "s"} used in time` : "Your week with Pronto";
  return { kind: "week", title: cut(title, 40), body: o.meals > 0 ? `${o.meals} meal${o.meals === 1 ? "" : "s"} cooked. See your week and streak.` : "See your week and streak.", url: "/profile",
    waits: "question" }; // "Did anything go in the bin?" is answered in the chat
}

// Built from the message itself: a read receipt, Pronto's reply, anything else.
export function fromMessage(kind: PushKind, text: string): { title: string; body: string } {
  const t = plain(text);
  if (!t || SENSITIVE.test(t)) return GENERIC;
  const { first, rest } = firstSentence(t);
  if (kind === "answer") return { title: "Pronto replied", body: cut(first, 90) };
  if (kind === "receipt") return { title: cut(first, 40), body: rest ? cut(rest, 90) : "Tap to check the list." };
  return { title: cut(first, 40), body: rest ? cut(rest, 90) : "Tap to open Tavola." };
}

// The final text for one notification. details=false (Show details off): the generic line only.
export function pushPayload(p: Push, text: string, details: boolean): { title: string; body: string; url: string; tag: string; style?: string } {
  const url = p.url ?? (p.kind === "receipt" ? "/receipt" : p.kind === "answer" ? "/pronto" : "/");
  const tag = `tavola-${p.kind}`;
  if (!details) return { ...GENERIC, url, tag };
  const built = p.title && p.body ? { title: p.title, body: p.body } : fromMessage(p.kind, text);
  if (SENSITIVE.test(`${built.title} ${built.body}`)) return { ...GENERIC, url, tag };
  return { ...built, url, tag, ...(p.style ? { style: p.style } : {}) };
}
