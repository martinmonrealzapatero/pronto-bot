// The chef characters (Martin, 21-27 Dec): each of the 9 types has its own, with its own move
// (chef-svg.ts, drawn by tools/chefs/build.py).
import { CHEF_SVG } from "./chef-svg";

// still: the resting pose, for small pictures. run: a new number starts the move again.
export function chefArt(key: string | null | undefined, o: { still?: boolean; run?: number } = {}) {
  const svg = CHEF_SVG[key ?? ""] ?? CHEF_SVG.classic_allrounder;
  return "data:image/svg+xml;utf8," + encodeURIComponent(o.still ? svg.replace("</style>", "*{animation:none!important}</style>") : `${svg}<!--${o.run ?? 0}-->`);
}

// How each one comes in: sprinters dash, all-rounders stroll, simmerers take their time,
// and the one under the balloon floats down.
export function chefEntrance(key: string | null | undefined): { x: number; y: number; ms: number; steps: number } {
  if (key === "globetrotting_simmerer") return { x: 0, y: -1, ms: 2600, steps: 0 };
  const pace = (key ?? "").split("_")[1];
  return pace === "sprinter" ? { x: 1, y: 0, ms: 950, steps: 0 } : pace === "simmerer" ? { x: 1, y: 0, ms: 2600, steps: 6 } : { x: 1, y: 0, ms: 1600, steps: 4 };
}

// Name and one line for each of the 9 types, from the key the server saves
// (e.g. "globetrotting_sprinter"; chefType() in _shared/signup-app.ts).
const ADJ: Record<string, [string, string]> = {
  classic: ["Classic", "You stick to the food you know and love"],
  curious: ["Curious", "You like trying new things now and then"],
  globetrotting: ["Globetrotting", "You love food from all over"],
};
const NOUN: Record<string, [string, string, string]> = {
  sprinter: ["Sprinter", "and cook in about 15 minutes", "15 min"],
  allrounder: ["All-rounder", "and give dinner about half an hour", "30 min"],
  simmerer: ["Simmerer", "and happily give dinner 45 minutes", "45 min"],
};
export function chefInfo(key: string | null | undefined): { name: string; short: string; line: string; time: string } | null {
  const [a, n] = (key ?? "").split("_");
  if (!ADJ[a] || !NOUN[n]) return null;
  return {
    name: `The ${ADJ[a][0]} ${NOUN[n][0]} Chef`,
    short: `${ADJ[a][0]} ${NOUN[n][0]} Chef`,
    line: `${ADJ[a][1]} ${NOUN[n][1]}. Pronto shapes its ideas around that.`,
    time: NOUN[n][2],
  };
}
