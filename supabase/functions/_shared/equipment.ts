// What a kitchen can cook with (Martin, 28 Dec 2026): dishes only from the tools the person has.
// Each cookbook recipe says what it needs in groups; the kitchen needs one tool of every group:
//   [["oven", "air_fryer"], ["hob"]] = an oven or an air fryer, and a stovetop. [] = no cooking.
// Judged recipe by recipe in supabase/recipes/equipment.py. A rule in code, not only in the
// prompt. Pure: tests in tools/recipes/equipment.test.ts.
export type Needs = string[][];
export const AF_MAX = 2; // an air fryer basket holds about 2 portions: for more it doesn't replace the oven
const COOKERS = ["hob", "oven", "microwave", "air_fryer"];
const NAME: Record<string, string> = { hob: "stovetop", oven: "oven", microwave: "microwave", air_fryer: "air fryer", blender: "blender" };

// The tools they ticked, or null when they haven't said (nothing is left out then). Someone who
// ticked only a freezer or a blender hasn't told us how they cook, so that counts as not said.
export function toolsOf(assessment: unknown): string[] | null {
  const t = (assessment as { tools?: unknown } | null)?.tools;
  if (!Array.isArray(t)) return null;
  // A grill pan is used on a stovetop, so ticking it says there is one.
  const all = t.includes("grill_pan") && !t.includes("hob") ? [...t.map(String), "hob"] : t.map(String);
  return all.some((x) => COOKERS.includes(x)) ? all : null;
}
const usable = (tools: string[], people: number) => new Set(tools.filter((t) => t !== "air_fryer" || people <= AF_MAX));

export function canCook(needs: Needs | null | undefined, tools: string[] | null, people = 1): boolean {
  if (!tools || !Array.isArray(needs)) return true;
  const have = usable(tools, people);
  return needs.every((g) => g.some((t) => have.has(t)));
}

// The AI's own dishes have no such list: read from their kind and name.
const OVEN_ONLY = new Set(["pizza", "tart", "pie"]);
const BAKED = new Set(["tray_bake", "roast", "gratin"]);
const DRY_HEAT = new Set(["toast", "flatbread", "quesadilla", "tacos", "skewers", "grill", "burger", "meatballs", "cutlet", "meat_plate", "fish_plate"]);
const COLD = new Set(["salad", "sandwich", "wrap", "dip", "dessert"]);
const MICRO = new Set(["porridge", "eggs", "omelette", "soup", "rice", "bowl", "legumes"]);
const BAKED_WORDS = /(?<!pan[ -])\broast(?:ed)?\b|\bbaked\b(?! beans)|\bgratin\b|\btray ?bake\b|\bal forno\b|\bjacket potato/i;
const NAMES_OVEN = /(?<!\b(?:no|without an?|without the|microwave) )\boven\b(?![- ]?(?:proof|safe))/i;
export function dishFits(o: { title: string; reason?: string; kind?: string }, tools: string[] | null, people = 1, raw = false): boolean {
  if (!tools) return true;
  const have = usable(tools, people), kind = o.kind ?? "other";
  const hob = have.has("hob"), oven = have.has("oven"), air = have.has("air_fryer"), micro = have.has("microwave");
  if (!oven) {
    if (OVEN_ONLY.has(kind) || NAMES_OVEN.test(`${o.title} ; ${o.reason ?? ""}`)) return false;
    if (!air && (BAKED.has(kind) || BAKED_WORDS.test(o.title))) return false;
  }
  if (hob) return true;
  // No stovetop. Raw meat and fish only where they surely cook through, never in a microwave alone.
  if (raw && !oven && !air) return false;
  if ((oven || air) && (OVEN_ONLY.has(kind) || BAKED.has(kind) || DRY_HEAT.has(kind))) return true;
  if (COLD.has(kind) && !raw) return true;
  return micro && !raw && MICRO.has(kind);
}

// Said to the AI for the ideas. Empty when they haven't told us.
export function kitchenLine(tools: string[] | null, people = 1): string {
  if (!tools) return "";
  const have = usable(tools, people);
  const yes = COOKERS.filter((t) => have.has(t)), no = COOKERS.filter((t) => !have.has(t) && t !== "microwave");
  if (!no.some((t) => t !== "air_fryer")) return ""; // stovetop and oven: everything works
  return `Their kitchen has: ${yes.map((t) => NAME[t]).join(", ") || "nothing to cook with"}. It has no ${no.map((t) => NAME[t]).join(" and no ")}. This is a hard limit: every meal can be cooked with what they have${!have.has("oven") && have.has("air_fryer") ? " (small pieces that would go in the oven can go in the air fryer)" : ""}.${
    !have.has("hob") && !have.has("oven") && !have.has("air_fryer") ? " No raw meat or raw fish: a microwave doesn't cook them evenly." : ""}`;
}

// Said to the AI when it writes the steps.
export function stepsLine(tools: string[] | null, people = 1): string {
  if (!tools) return "";
  const have = usable(tools, people), out: string[] = [];
  const missing = [...COOKERS, "blender"].filter((t) => !have.has(t));
  if (!missing.length) return "";
  out.push(`They cook with: ${COOKERS.filter((t) => have.has(t)).map((t) => NAME[t]).join(", ") || "nothing hot"}. Never use or mention: ${missing.map((t) => NAME[t]).join(", ")}. This beats the skeleton's method.`);
  if (!have.has("oven") && have.has("air_fryer")) out.push(`Whatever the skeleton does in the oven goes in the air fryer (place "air_fryer"): about 20°C lower and about a fifth less time than in an oven, in one layer, in batches if it doesn't fit, turned or shaken halfway. Meat and fish get the same doneness check as always.`);
  else if (!have.has("oven") && have.has("hob")) out.push("Whatever the skeleton does in the oven is done in a pan on the stovetop, covered where that helps it cook through or melt. Meat and fish get the same doneness check as always.");
  if (!have.has("hob") && have.has("microwave")) out.push('In the microwave (place "microwave"): a covered microwave-safe bowl, stir halfway, and let it stand a minute.');
  if (!have.has("blender")) out.push("Anything blended is mashed, grated or finely chopped by hand.");
  return `\n${out.join(" ")}`;
}

// The written steps, checked: no tool they don't have.
export function stepsFit(r: { steps: string[]; cards?: { parts: { place: string }[] }[] }, tools: string[] | null, people = 1): boolean {
  if (!tools) return true;
  const have = usable(tools, people), text = r.steps.join(" ; ");
  const places = new Set((r.cards ?? []).flatMap((c) => c.parts.map((p) => p.place)));
  if (!have.has("oven") && (places.has("oven") || NAMES_OVEN.test(text))) return false;
  if (!have.has("air_fryer") && (places.has("air_fryer") || /\bair[- ]?fryer\b/i.test(text))) return false;
  if (!have.has("microwave") && (places.has("microwave") || /\bmicrowave\b(?![- ]safe)/i.test(text))) return false;
  if (!have.has("hob") && (places.has("pan") || places.has("pot") || /\b(?:stove(?:top)?|hob|frying pan|saucepan|skillet)\b/i.test(text))) return false;
  return true;
}
