// The chef characters (Martin, 21-23 Dec). Only the Globetrotting Sprinter
// (moka pot) is drawn so far; each of the 9 types will get its own.
// Generated from the mockup canvas "Tavola first run" (char.py).
const svg = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"220\" height=\"240\" viewBox=\"0 0 220 240\" role=\"img\" aria-label=\"The Globetrotting Sprinter: a little moka pot running with a backpack and sunglasses\" style=\"\">\n  <ellipse cx=\"114\" cy=\"229\" rx=\"60\" ry=\"8\" fill=\"#000000\" opacity=\"0.16\"></ellipse>\n  <g stroke=\"#9FE0B8\" stroke-width=\"5\" stroke-linecap=\"round\"><path d=\"M6 116h30\"></path><path d=\"M16 138h24\"></path><path d=\"M2 160h32\"></path></g>\n  <path d=\"M172 52c-7-8 2-13 0-20s-6-10 0-16\" stroke=\"#FFFFFF\" stroke-opacity=\"0.75\" stroke-width=\"4\" fill=\"none\" stroke-linecap=\"round\"></path>\n  <g>\n  <rect x=\"42\" y=\"82\" width=\"42\" height=\"80\" rx=\"13\" fill=\"#E8A33D\" stroke=\"#0F2A1D\" stroke-width=\"4\"></rect>\n  <rect x=\"49\" y=\"122\" width=\"28\" height=\"24\" rx=\"7\" fill=\"#F4C86C\" stroke=\"#0F2A1D\" stroke-width=\"3\"></rect>\n  <circle cx=\"57\" cy=\"101\" r=\"8\" fill=\"#4FA6E8\" stroke=\"#0F2A1D\" stroke-width=\"2.5\"></circle>\n  <path d=\"M49 101h16M57 93c-4 5-4 11 0 16M57 93c4 5 4 11 0 16\" stroke=\"#0F2A1D\" stroke-width=\"1.6\" fill=\"none\"></path>\n  <rect x=\"68\" y=\"94\" width=\"11\" height=\"11\" rx=\"2.5\" fill=\"#FF7A59\" stroke=\"#0F2A1D\" stroke-width=\"2\" transform=\"rotate(14 73 100)\"></rect>\n  <g><path d=\"M100 186 L88 212\" stroke=\"#0F2A1D\" stroke-width=\"8\" stroke-linecap=\"round\"></path>\n  <rect x=\"68\" y=\"207\" width=\"34\" height=\"15\" rx=\"7.5\" fill=\"#FF7A59\" stroke=\"#0F2A1D\" stroke-width=\"3.5\"></rect>\n  <path d=\"M76 214h10\" stroke=\"#FFFFFF\" stroke-width=\"3\" stroke-linecap=\"round\"></path></g>\n  <g><path d=\"M128 186 L148 204\" stroke=\"#0F2A1D\" stroke-width=\"8\" stroke-linecap=\"round\"></path>\n  <g transform=\"rotate(-28 158 204)\"><rect x=\"141\" y=\"197\" width=\"34\" height=\"15\" rx=\"7.5\" fill=\"#FF7A59\" stroke=\"#0F2A1D\" stroke-width=\"3.5\"></rect><path d=\"M149 204h10\" stroke=\"#FFFFFF\" stroke-width=\"3\" stroke-linecap=\"round\"></path></g></g>\n  <path d=\"M86 140 Q66 152 62 138\" stroke=\"#0F2A1D\" stroke-width=\"7\" fill=\"none\" stroke-linecap=\"round\"></path>\n  <ellipse cx=\"60\" cy=\"133\" rx=\"7\" ry=\"8\" fill=\"#FFFFFF\" stroke=\"#0F2A1D\" stroke-width=\"3\"></ellipse>\n  <path d=\"M80 128 L148 128 L140 188 L88 188 Z\" fill=\"#C7D2CC\" stroke=\"#0F2A1D\" stroke-width=\"4\" stroke-linejoin=\"round\"></path>\n  <path d=\"M102 131 L101 185 M126 131 L127 185\" stroke=\"#A3B2AA\" stroke-width=\"3\"></path>\n  <rect x=\"86\" y=\"117\" width=\"56\" height=\"13\" rx=\"4\" fill=\"#0F2A1D\"></rect>\n  <path d=\"M86 118 L142 118 L152 64 L76 64 Z\" fill=\"#E4EBE7\" stroke=\"#0F2A1D\" stroke-width=\"4\" stroke-linejoin=\"round\"></path>\n  <path d=\"M150 66 L174 56 L163 78 Z\" fill=\"#C7D2CC\" stroke=\"#0F2A1D\" stroke-width=\"4\" stroke-linejoin=\"round\"></path>\n  <path d=\"M71 64 Q114 38 157 64 Z\" fill=\"#C7D2CC\" stroke=\"#0F2A1D\" stroke-width=\"4\" stroke-linejoin=\"round\"></path>\n  <circle cx=\"114\" cy=\"45\" r=\"6.5\" fill=\"#0F2A1D\"></circle>\n  <path d=\"M84 70 L66 84 M84 110 L66 124\" stroke=\"#B5791F\" stroke-width=\"5\" stroke-linecap=\"round\"></path>\n  <rect x=\"90\" y=\"77\" width=\"22\" height=\"14\" rx=\"6\" fill=\"#0F2A1D\"></rect>\n  <rect x=\"118\" y=\"77\" width=\"22\" height=\"14\" rx=\"6\" fill=\"#0F2A1D\"></rect>\n  <path d=\"M112 82h6\" stroke=\"#0F2A1D\" stroke-width=\"3\"></path>\n  <path d=\"M94 81h6M122 81h6\" stroke=\"#FFFFFF\" stroke-width=\"2.2\" stroke-linecap=\"round\"></path>\n  <circle cx=\"93\" cy=\"100\" r=\"4.5\" fill=\"#FF9F8A\" opacity=\"0.85\"></circle>\n  <circle cx=\"137\" cy=\"100\" r=\"4.5\" fill=\"#FF9F8A\" opacity=\"0.85\"></circle>\n  <path d=\"M103 99 Q115 111 127 99\" stroke=\"#0F2A1D\" stroke-width=\"4\" fill=\"none\" stroke-linecap=\"round\"></path>\n  <g><path d=\"M146 138 Q170 128 175 110\" stroke=\"#0F2A1D\" stroke-width=\"7\" fill=\"none\" stroke-linecap=\"round\"></path>\n  <ellipse cx=\"177\" cy=\"99\" rx=\"9\" ry=\"11\" fill=\"#FFFFFF\" stroke=\"#0F2A1D\" stroke-width=\"3\"></ellipse>\n  <ellipse cx=\"167\" cy=\"103\" rx=\"3.5\" ry=\"5.5\" fill=\"#FFFFFF\" stroke=\"#0F2A1D\" stroke-width=\"2.5\" transform=\"rotate(-30 167 103)\"></ellipse>\n  <path d=\"M174 92v6M179 91v7\" stroke=\"#0F2A1D\" stroke-width=\"2\" stroke-linecap=\"round\"></path></g>\n  </g>\n</svg>";
export const CHEF_ART: Record<string, string> = {
  globetrotting_sprinter: "data:image/svg+xml;utf8," + encodeURIComponent(svg),
};
export const chefArt = (key: string | null | undefined) => CHEF_ART[key ?? ""] ?? CHEF_ART.globetrotting_sprinter;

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
