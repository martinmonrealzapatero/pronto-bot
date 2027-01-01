// Tavola's look (redesign, 21 Nov): white and clean, green as the theme in
// several tones, big food photos. Formerly "the kitchen at night". A dark, quiet shell lit from inside
// like an open fridge, with Pronto's own colours (his cream body, the green
// he was drawn on) as the warm, living part. Every value lives here; screens
// never hard-code colours, sizes or glows.
import { Platform, ViewStyle } from "react-native";

export const color = {
  night: "#F6F9F7", // page ground: off-white with a hint of green
  deep: "#FFFFFF", // raised surface: sheets, cards
  glass: "#FFFFFF", // panel fill
  glassStrong: "#EEF4F0", // pressed / selected fill
  edge: "#E3EAE6", // thin border
  edgeStrong: "#CBD6D0",
  text: "#12201A", // main text (16:1 on white)
  muted: "#4E5C55", // secondary text (6.9:1 on white)
  faint: "#5F6C66", // small print (5.6:1 on white)
  cream: "#FFFFFF", // Pronto's speech bubbles
  ink: "#12201A", // text on bubbles
  inkMuted: "#4E5C55",
  pronto: "#E4F4EA", // ground behind Pronto's face
  mint: "#13703F", // the green: main buttons, accents (6.3:1 with white text)
  onMint: "#FFFFFF", // text on the green
  leaf: "#E4F4EA", // light green fill: chips, selected tabs
  lamp: "#FFC98B", // warm light (only as glow)
  // How soon a food must be used. All at least 4.5:1 on white.
  today: "#B42318",
  soon: "#8A5300",
  fine: "#13703F",
  frozen: "#1D6FA3",
  danger: "#B42318",
  shelf: "#FFFFFF",
  // The streak's warm colours (on white or flameTint).
  flame: "#F28C38",
  flameText: "#9A4308",
  flameTint: "#FFF4EA",
};

export const font = {
  display: "BricolageGrotesque_700Bold",
  displayMedium: "BricolageGrotesque_500Medium",
  body: "AtkinsonHyperlegible_400Regular",
  bodyBold: "AtkinsonHyperlegible_700Bold",
};

// Type scale (about 1.25 steps), body at 17 for reading in a kitchen.
export const size = { xs: 13, s: 15, m: 17, l: 21, xl: 28, xxl: 40, giant: 64 };

export const space = (n: number) => n * 4;

// btn: every button, 12 px (Martin, 1 Jan: no round buttons).
export const radius = { btn: 12, s: 10, m: 16, l: 22, xl: 28, pill: 999 };

// CSS-only touches (gradients, blur, glow). The app ships to the web today;
// on a phone build these quietly fall away and the solid colours remain.
export const web = (style: Record<string, string>): ViewStyle => (Platform.OS === "web" ? (style as ViewStyle) : {});

export const glow = {
  // A white card with a soft green-grey shadow.
  panel: web({ boxShadow: "0 4px 18px rgba(11,74,48,0.07)" }),
  // Behind the chat: a soft green wash at the top.
  kitchen: web({ backgroundImage: "linear-gradient(180deg, #EEF7F1 0%, #F6F9F7 240px)" }),
  cabinet: web({ boxShadow: "0 4px 18px rgba(11,74,48,0.07)" }),
  freezer: web({ backgroundImage: "linear-gradient(180deg, #E3F1FA 0%, #FFFFFF 100%)" }),
  shelfEdge: web({}),
  pronto: web({ boxShadow: "0 0 0 2px #CDEBD8" }),
  cream: web({ boxShadow: "0 2px 10px rgba(11,74,48,0.08)" }),
  mint: web({ boxShadow: "0 4px 14px rgba(19,112,63,0.22)" }),
  tabBar: web({ boxShadow: "0 8px 28px rgba(11,74,48,0.16)" }),
};


// How soon a food must be used, in words and colour. The days come from
// Pronto (the person's own time zone), never from this device's clock.
// A date that has passed is said as that, never as "today".
export function urgency(days: number | null): { label: string; tone: string } {
  if (days === null || days === undefined) return { label: "", tone: color.muted };
  if (days < 0) return { label: "past its date", tone: color.today };
  if (days === 0) return { label: "today", tone: color.today };
  if (days === 1) return { label: "by tomorrow", tone: color.today };
  if (days <= 3) return { label: `in ${days} days`, tone: color.soon };
  return { label: `in ${days} days`, tone: color.fine };
}
