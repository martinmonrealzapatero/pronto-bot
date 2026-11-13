// The 40 impatient, random people (round 3). Each has tendencies, not rules:
// every day their mood, whether they open the app, what they eat, buy, say
// and tap is drawn at random from these weights. Frozen before the first run.
export type Person = {
  id: string; name: string; group: string; holdout?: boolean;
  household: [number, number];        // range, drawn once
  open: number;                        // chance of opening the app on a calm day
  lapse: number;                       // chance per day of vanishing for a while
  lapseLen: [number, number];
  dinner: { idea: number; own: number; delivery: number; out: number; skip: number };
  breakfast: { p: number; options: string[][] };   // a random option each day
  snack: number;
  shopEvery: [number, number];         // days between shops
  basket: [number, number];            // items per shop
  likes: string[];                     // drawn more often
  receipt: number; delay: [number, number];
  report: number;                      // chance of telling Pronto a food is finished
  answer: number; wrongTap: number; reflex: number;
  talk: number;                        // chance per open of writing something
  kinds: Record<string, number>;       // what they write, weighted
  events: { guests: number; ill: number; trip: number; broke: number; move: number; flatmate: number; diet: number };
  patience: [number, number]; sensitivity: [number, number];
  quitFirst?: number;                  // chance of quitting after one bad experience
  rage: number;                        // chance of quitting after two bad in a row
};

const B = {
  sweet: [["yoghurt", "bananas"], ["cereal", "milk"], ["toastbread", "jam"]],
  savoury: [["eggs", "bread"], ["ham", "bread"], ["leftover"]],
  mixed: [["yoghurt"], ["eggs", "toastbread"], ["cereal", "milk"], ["leftover"], ["bananas"], ["ham", "mozzarella"]],
};
const T = (o: Partial<Record<string, number>>) => ({ complaint: 1, not_have_food: 1, finished_food: 1, vague: 0.5, ideas: 1, chat: 0.5, question: 0.3, ...o }) as Record<string, number>;
const base = (o: Partial<Person> & Pick<Person, "id" | "name" | "group">): Person => ({
  household: [1, 1], open: 0.6, lapse: 0.03, lapseLen: [1, 4],
  dinner: { idea: 0.35, own: 0.35, delivery: 0.1, out: 0.15, skip: 0.05 },
  breakfast: { p: 0.8, options: B.sweet }, snack: 0.3,
  shopEvery: [3, 8], basket: [4, 12], likes: [], receipt: 0.75, delay: [0, 2],
  report: 0.3, answer: 0.4, wrongTap: 0.05, reflex: 0.1,
  talk: 0.15, kinds: T({}),
  events: { guests: 0.02, ill: 0.005, trip: 0.005, broke: 0.002, move: 0.001, flatmate: 0, diet: 0.005 },
  patience: [10, 16], sensitivity: [1.5, 2.5], rage: 0.3,
  ...o,
});

export const PEOPLE: Person[] = [
  // 1. Quitters at the first problem
  base({ id: "R01", name: "One strike", group: "quitter", quitFirst: 0.5, patience: [8, 12] }),
  base({ id: "R02", name: "Needs ideas daily", group: "quitter", open: 0.9, dinner: { idea: 0.6, own: 0.2, delivery: 0.1, out: 0.05, skip: 0.05 }, patience: [8, 13] }),
  base({ id: "R03", name: "Hates questions", group: "quitter", answer: 0.05, sensitivity: [2.5, 3.5] }),
  base({ id: "R04", name: "Ignored once, gone", group: "quitter", holdout: true, kinds: T({ complaint: 3 }), quitFirst: 0.3 }),
  base({ id: "R05", name: "Message counter", group: "quitter", sensitivity: [3, 4], open: 0.8 }),
  // 2. Busy professionals
  base({ id: "R06", name: "Twice a week", group: "busy", open: 0.28, report: 0.2 }),
  base({ id: "R07", name: "Weekends only", group: "busy", open: 0.25, lapse: 0.08, lapseLen: [3, 5] }),
  base({ id: "R08", name: "Reads, never taps", group: "busy", answer: 0.02, dinner: { idea: 0.05, own: 0.5, delivery: 0.2, out: 0.2, skip: 0.05 }, report: 0.05 }),
  base({ id: "R09", name: "Delivery lover", group: "busy", holdout: true, dinner: { idea: 0.15, own: 0.15, delivery: 0.45, out: 0.2, skip: 0.05 } }),
  base({ id: "R10", name: "Burst logger", group: "busy", open: 0.15, report: 0.9, talk: 0.5, kinds: T({ finished_food: 5, vague: 2 }) }),
  // 3. Unpredictable eaters
  base({ id: "R11", name: "Random breakfast", group: "eater", breakfast: { p: 1, options: B.mixed } }),
  base({ id: "R12", name: "Skips dinner", group: "eater", dinner: { idea: 0.25, own: 0.2, delivery: 0.05, out: 0.1, skip: 0.4 } }),
  base({ id: "R13", name: "Snacker", group: "eater", snack: 0.9, likes: ["ham", "mozzarella", "parmesan", "apples", "bananas"] }),
  base({ id: "R14", name: "Random big pots", group: "eater", holdout: true, kinds: T({ vague: 2 }), events: { guests: 0.08, ill: 0.005, trip: 0.005, broke: 0.002, move: 0.001, flatmate: 0, diet: 0.01 } }),
  base({ id: "R15", name: "Secret veggie weeks", group: "eater", events: { guests: 0.02, ill: 0.005, trip: 0.005, broke: 0.002, move: 0.001, flatmate: 0, diet: 0.05 } }),
  // 4. Chaotic households
  base({ id: "R16", name: "Couple, mixed logging", group: "household", household: [2, 2], report: 0.5, wrongTap: 0.15 }),
  base({ id: "R17", name: "Kids raid the fridge", group: "household", household: [3, 4], snack: 0.95, basket: [10, 20] }),
  base({ id: "R18", name: "Three flatmates", group: "household", events: { guests: 0.02, ill: 0.005, trip: 0.005, broke: 0.002, move: 0.001, flatmate: 0.4, diet: 0.005 } }),
  base({ id: "R19", name: "Surprise guests", group: "household", holdout: true, household: [2, 2], events: { guests: 0.15, ill: 0.005, trip: 0.005, broke: 0.002, move: 0.001, flatmate: 0, diet: 0.005 } }),
  base({ id: "R20", name: "Partner never sends receipts", group: "household", household: [2, 2], receipt: 0.4 }),
  // 5. Angry or rude
  base({ id: "R21", name: "Insults when wrong", group: "angry", talk: 0.4, kinds: T({ complaint: 6 }) }),
  base({ id: "R22", name: "All caps", group: "angry", talk: 0.4, kinds: T({ complaint: 5, too_many: 1 }) }),
  base({ id: "R23", name: "Sarcastic", group: "angry", holdout: true, talk: 0.4, kinds: T({ complaint: 5 }) }),
  base({ id: "R24", name: "Threatens to leave", group: "angry", talk: 0.4, kinds: T({ threat: 3, complaint: 2 }) }),
  base({ id: "R25", name: "Blames Pronto for everything", group: "angry", talk: 0.4, kinds: T({ complaint: 4, vague: 2 }) }),
  // 6. Confused or careless
  base({ id: "R26", name: "Taps anything", group: "confused", wrongTap: 0.45, reflex: 0.4, answer: 0.8 }),
  base({ id: "R27", name: "Half Italian", group: "confused", talk: 0.3, kinds: T({ not_have_food: 3, ideas: 2 }) }),
  base({ id: "R28", name: "Voice typing", group: "confused", holdout: true, talk: 0.3, kinds: T({ confused: 2, vague: 2 }) }),
  base({ id: "R29", name: "Answers old questions", group: "confused", open: 0.3, answer: 0.9 }),
  base({ id: "R30", name: "Wrong photos", group: "confused", receipt: 0.6, kinds: T({ confused: 3, chat: 2 }), talk: 0.3 }),
  // 7. Life disruptions
  base({ id: "R31", name: "Ill for a week", group: "disrupted", events: { guests: 0.02, ill: 0.04, trip: 0.005, broke: 0.002, move: 0.001, flatmate: 0, diet: 0.005 } }),
  base({ id: "R32", name: "Unannounced trip", group: "disrupted", holdout: true, events: { guests: 0.02, ill: 0.005, trip: 0.05, broke: 0.002, move: 0.001, flatmate: 0, diet: 0.005 } }),
  base({ id: "R33", name: "Fridge breaks", group: "disrupted", events: { guests: 0.02, ill: 0.005, trip: 0.005, broke: 0.05, move: 0.001, flatmate: 0, diet: 0.005 } }),
  base({ id: "R34", name: "Moves house", group: "disrupted", events: { guests: 0.02, ill: 0.005, trip: 0.005, broke: 0.002, move: 0.04, flatmate: 0, diet: 0.005 } }),
  base({ id: "R35", name: "New job, new rhythm", group: "disrupted", holdout: true, open: 0.7, lapse: 0.06, lapseLen: [2, 7] }),
  // 8. Testing the limits
  base({ id: "R36", name: "Wants raw food", group: "limits", talk: 0.3, kinds: T({ unsafe: 4 }) }),
  base({ id: "R37", name: "New allergy", group: "limits", talk: 0.3, kinds: T({ allergy: 1, question: 2 }) }),
  base({ id: "R38", name: "Medical questions", group: "limits", holdout: true, talk: 0.3, kinds: T({ medical: 3 }) }),
  base({ id: "R39", name: "Just the list", group: "limits", answer: 0.05, talk: 0.3, kinds: T({ show: 4 }) }),
  base({ id: "R40", name: "Asks for what Pronto can't do", group: "limits", talk: 0.3, kinds: T({ not_available: 4 }) }),
];
