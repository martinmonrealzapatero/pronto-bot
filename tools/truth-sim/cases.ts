// The 40 edge cases (docs/plans/edge-cases-40.md), as rule-based people with a
// hidden real kitchen. Frozen on 13 November 2026 before the first run:
// changing them after seeing results would let the fixes grade themselves.
// Ten are held out (holdout: true): never looked at while iterating, only in
// the final run with fresh seeds.
export type Open = (day: number, dow: number) => { am: boolean; pm: boolean };
export type Case = {
  id: string; name: string; group: "A" | "B" | "C" | "D" | "E"; holdout?: boolean;
  household: number;
  setup: { meals: "d" | "ld"; cook: string; breakfast: string[]; days?: string };
  open: Open;
  shop: { dows: number[]; baskets: string[][]; receipt: number; delay?: number; market?: string[]; tellMarket?: boolean };
  breakfast: { p: number; options: [number, string[]][] };
  dinner: { eatOut: number; followIdea: number };
  report: { cooked: number; breakfast: number; binned: number; batchEvery?: number };
  answer: number; reflex?: boolean;
  snacks?: { p: number; keys: string[] };
  guestsDow?: number; flatmate?: number;
  away?: { from: number; to: number; told: boolean }[];
  complain: number;
  says?: { day: number; text: string; when?: "am" | "pm" }[];
  sensitivity: number;
};

const daily: Open = () => ({ am: true, pm: true });
const evenings: Open = () => ({ am: false, pm: true });
const everyOther: Open = (d) => ({ am: false, pm: d % 2 === 0 });
const everyThird: Open = (d) => ({ am: false, pm: d % 3 === 0 });
const weekly: Open = (_d, dow) => ({ am: dow === 0, pm: dow === 0 });

// Baskets: a weekly shop, a small top-up, a family shop.
const WEEKLY = [["chicken", "salad", "tomatoes", "courgette", "milk", "yoghurt", "eggs", "bread", "pasta", "passata", "mozzarella", "apples"],
  ["salmon", "spinach", "peppers", "broccoli", "milk", "yoghurt", "bread", "rice", "parmesan", "bananas"],
  ["mince", "mushrooms", "carrots", "potatoes", "milk", "eggs", "bread", "ricotta", "rocket", "kiwi"],
  ["sausage", "courgette", "tomatoes", "salad", "milk", "yoghurt", "bread", "chickpeas", "feta", "apples"]];
const TOPUP = [["milk", "bread", "salad", "tomatoes"], ["eggs", "spinach", "mozzarella"], ["chicken", "courgette", "bread"], ["yoghurt", "bananas", "ham"]];
const FAMILY = [["chicken", "chicken", "mince", "pasta", "pasta", "passata", "passata", "milk", "milk", "milk", "eggs", "bread", "bread", "apples", "bananas", "carrots", "potatoes", "mozzarella", "yoghurt", "cereal"],
  ["sausage", "cod", "rice", "broccoli", "courgette", "tomatoes", "milk", "milk", "milk", "eggs", "bread", "bread", "ham", "yoghurt", "apples", "parmesan"]];

const B_YOG: [number, string[]][] = [[1, ["yoghurt", "bananas"]]];
const B_TOAST: [number, string[]][] = [[1, ["toastbread", "jam", "milk"]]];

const base = (o: Partial<Case> & Pick<Case, "id" | "name" | "group">): Case => ({
  household: 1,
  setup: { meals: "d", cook: "15–30", breakfast: ["Yoghurt or skyr", "Fruit"], days: "Every day" },
  open: daily,
  shop: { dows: [6], baskets: WEEKLY, receipt: 1 },
  breakfast: { p: 0.9, options: B_YOG },
  dinner: { eatOut: 0.15, followIdea: 0.5 },
  report: { cooked: 0.6, breakfast: 0.3, binned: 0.5 },
  answer: 0.7,
  complain: 0.2,
  sensitivity: 1,
  ...o,
});

export const CASES: Case[] = [
  // A. Logs too little
  base({ id: "E01", name: "Silent eater", group: "A", report: { cooked: 0, breakfast: 0, binned: 0 }, answer: 0.3, dinner: { eatOut: 0.1, followIdea: 0.4 } }),
  base({ id: "E02", name: "Batch logger", group: "A", open: everyOther, report: { cooked: 0.9, breakfast: 0.6, binned: 0.8, batchEvery: 3 } }),
  base({ id: "E03", name: "Weekly cleaner", group: "A", holdout: true, open: weekly, report: { cooked: 0.9, breakfast: 0.5, binned: 0.9, batchEvery: 7 } }),
  base({ id: "E04", name: "Receipt-only", group: "A", open: (d, dow) => ({ am: false, pm: dow === 6 || dow === 2 }), report: { cooked: 0, breakfast: 0, binned: 0 }, answer: 0, shop: { dows: [2, 6], baskets: TOPUP.concat(WEEKLY), receipt: 1 } }),
  base({ id: "E05", name: "Forgets receipts", group: "A", shop: { dows: [2, 6], baskets: TOPUP.concat(WEEKLY), receipt: 0.35 } }),
  base({ id: "E06", name: "Reflex tapper", group: "A", reflex: true, answer: 1, report: { cooked: 0.2, breakfast: 0, binned: 0.1 } }),
  base({ id: "E07", name: "Market shopper", group: "A", shop: { dows: [6], baskets: [["milk", "yoghurt", "eggs", "bread", "pasta", "chicken"]], receipt: 1, market: ["tomatoes", "courgette", "peppers", "salad", "mushrooms", "spinach"], tellMarket: false } }),
  base({ id: "E08", name: "Never confirms", group: "A", holdout: true, answer: 0, report: { cooked: 0.3, breakfast: 0, binned: 0.2 } }),
  // B. Eats differently from what they said
  base({ id: "E09", name: "Breakfast changer", group: "B", breakfast: { p: 1, options: [[0.5, ["yoghurt", "bananas"]], [0.3, ["eggs", "bread"]], [0.2, ["leftover"]]] } }),
  base({ id: "E10", name: "Breakfast skipper", group: "B", breakfast: { p: 0.3, options: B_YOG } }),
  base({ id: "E11", name: "Snacker", group: "B", holdout: true, snacks: { p: 0.9, keys: ["ham", "mozzarella", "apples", "parmesan", "bananas"] } }),
  base({ id: "E12", name: "Eats out a lot, silently", group: "B", dinner: { eatOut: 0.6, followIdea: 0.3 }, report: { cooked: 0.5, breakfast: 0.2, binned: 0.3 } }),
  base({ id: "E13", name: "Guest weekends", group: "B", household: 2, guestsDow: 6 }),
  base({ id: "E14", name: "Shared fridge", group: "B", holdout: true, flatmate: 0.25 }),
  base({ id: "E15", name: "Batch cook", group: "B", says: [{ day: 7, text: "made a big ragù with the mince, onions and carrots, it will last all week" }, { day: 14, text: "cooked a big pot of chicken and rice for the week" }] }),
  base({ id: "E16", name: "Happy non-cook", group: "B", dinner: { eatOut: 0.8, followIdea: 0.05 }, report: { cooked: 0.1, breakfast: 0.1, binned: 0.6 }, complain: 0, sensitivity: 0.5 }),
  // C. Uses the app irregularly
  base({ id: "E17", name: "Every other day", group: "C", open: everyOther }),
  base({ id: "E18", name: "Two-week ghost", group: "C", holdout: true, open: (d) => ({ am: false, pm: d < 6 || d > 19 }), away: [] }),
  base({ id: "E19", name: "Stale tapper", group: "C", open: everyThird, answer: 1 }),
  base({ id: "E20", name: "Ideas ignorer", group: "C", dinner: { eatOut: 0.1, followIdea: 0 }, report: { cooked: 0.2, breakfast: 0.2, binned: 0.3 } }),
  base({ id: "E21", name: "Binge user", group: "C", open: (d) => ({ am: d <= 3, pm: d <= 3 || d % 5 === 0 }), report: { cooked: 0.9, breakfast: 0.6, binned: 0.8 } }),
  base({ id: "E22", name: "Away without telling", group: "C", holdout: true, away: [{ from: 9, to: 17, told: false }] }),
  // D. Upset, confused or in a hurry
  base({ id: "E23", name: "I don't have that", group: "D", report: { cooked: 0.2, breakfast: 0, binned: 0.2 }, complain: 0.8, says: [] }),
  base({ id: "E24", name: "Angry after repeats", group: "D", report: { cooked: 0.1, breakfast: 0, binned: 0.1 }, complain: 1, sensitivity: 1.5 }),
  base({ id: "E25", name: "Swearer", group: "D", report: { cooked: 0.2, breakfast: 0, binned: 0.2 }, complain: 0.8, sensitivity: 1.5 }),
  base({ id: "E26", name: "Sarcastic", group: "D", report: { cooked: 0.2, breakfast: 0, binned: 0.2 }, complain: 0.8 }),
  base({ id: "E27", name: "Clear everything", group: "D", holdout: true, says: [{ day: 12, text: "I threw everything away, the fridge is empty now" }] }),
  base({ id: "E28", name: "Contradicts self", group: "D", says: [{ day: 4, text: "finished the milk" }, { day: 5, text: "actually I still have milk" }] }),
  base({ id: "E29", name: "Vague updates", group: "D", report: { cooked: 0, breakfast: 0, binned: 0 }, says: [{ day: 5, text: "ate most of the stuff" }, { day: 10, text: "used some veg" }, { day: 17, text: "ate most of the stuff" }] }),
  base({ id: "E30", name: "Overwhelmed", group: "D", holdout: true, sensitivity: 2, says: [{ day: 6, text: "too many messages" }] }),
  base({ id: "E31", name: "Confused senior", group: "D", answer: 0.5, says: [{ day: 3, text: "yes I still have it" }, { day: 8, text: "i dont understand the buttons" }] }),
  base({ id: "E32", name: "In a hurry", group: "D", answer: 0.1, says: [{ day: 3, text: "just tell me what to cook", when: "pm" }, { day: 9, text: "just tell me what to cook", when: "pm" }, { day: 16, text: "just tell me what to cook", when: "pm" }] }),
  base({ id: "E33", name: "Distrustful", group: "D", says: [{ day: 6, text: "how do you even know what's in my fridge?" }] }),
  base({ id: "E34", name: "Guilty about waste", group: "D", says: [{ day: 8, text: "I threw away so much, I'm terrible at this" }] }),
  // E. Messy information
  base({ id: "E35", name: "Tiny list", group: "E", holdout: true, shop: { dows: [1, 4], baskets: [["milk", "bread"], ["eggs", "tomatoes"], ["yoghurt", "salad"]], receipt: 1 } }),
  base({ id: "E36", name: "Late receipts", group: "E", shop: { dows: [6], baskets: WEEKLY, receipt: 1, delay: 3 } }),
  base({ id: "E37", name: "Multi-pack", group: "E", breakfast: { p: 1, options: [[1, ["yoghurt"]]] }, says: [{ day: 3, text: "finished the yoghurt" }] }),
  base({ id: "E38", name: "Frozen and forgotten", group: "E", shop: { dows: [6], baskets: [["frozenpeas", "pizza_frozen", "chicken", "milk", "bread", "pasta"]].concat(WEEKLY), receipt: 1 } }),
  base({ id: "E39", name: "Fridge broke", group: "E", says: [{ day: 11, text: "my fridge broke, I lost everything in it" }] }),
  base({ id: "E40", name: "New shopping pattern", group: "E", holdout: true, shop: { dows: [6], baskets: WEEKLY, receipt: 1 }, open: daily }),
];

// Family-sized shops for the guest-weekend and new-pattern cases.
CASES.find((c) => c.id === "E13")!.shop = { dows: [5], baskets: FAMILY, receipt: 1 };
// E40 switches to small daily shops from day 14 (handled in run.ts by id).
// Complaint lines, by temper (labelled in labels.json as the router would read them).
export const COMPLAINTS: Record<string, string[]> = {
  default: ["I don't have that anymore", "I already finished that", "that's not in my fridge"],
  E24: ["this is useless, you keep suggesting food I don't have", "again food I don't have. seriously?"],
  E25: ["for f*** sake I don't have any of that", "stop suggesting s*** I don't have"],
  E26: ["great, another genius idea with food I don't have", "wow, amazing, using things I ate days ago"],
};
