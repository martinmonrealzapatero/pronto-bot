// Tavola's look: "the kitchen at night". A dark, quiet shell lit from inside
// like an open fridge, with Pronto's own colours (his cream body, the green
// he was drawn on) as the warm, living part. Every value lives here; screens
// never hard-code colours, sizes or glows.
import { Platform, ViewStyle } from "react-native";

export const color = {
  night: "#0C1311", // page ground: green-black, from Pronto's backdrop in the dark
  deep: "#121B18", // raised surface
  glass: "rgba(240,248,244,0.06)", // frosted panel fill
  glassStrong: "rgba(240,248,244,0.10)",
  edge: "rgba(240,248,244,0.12)", // thin glass border
  edgeStrong: "rgba(240,248,244,0.22)",
  text: "#F2F6F3", // main text (17:1 on night)
  muted: "rgba(242,246,243,0.70)", // secondary text (8.7:1 on night, 6.8:1 on glass)
  faint: "rgba(242,246,243,0.56)", // small print (6:1 on night, 4.6:1 on glass)
  cream: "#F3E9D2", // Pronto's body: his speech bubbles
  ink: "#1F2A26", // text on cream (12:1)
  inkMuted: "#4E5A55", // secondary text on cream (6:1)
  pronto: "#2FA34A", // Pronto's green: avatar ground, glows
  mint: "#7BE3A2", // accent on dark: the streak, focus, main buttons (12:1)
  lamp: "#FFC98B", // warm kitchen-lamp light (only as glow)
  // How soon a food must be used. All at least 4.5:1 on night and on deep.
  today: "#FF8A73",
  soon: "#F5BE63",
  fine: "#7BE3A2",
  frozen: "#8FD0F7",
  danger: "#FF8A73",
  shelf: "#FFFFFF",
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

export const radius = { s: 10, m: 16, l: 22, xl: 28, pill: 999 };

// CSS-only touches (gradients, blur, glow). The app ships to the web today;
// on a phone build these quietly fall away and the solid colours remain.
export const web = (style: Record<string, string>): ViewStyle => (Platform.OS === "web" ? (style as ViewStyle) : {});

export const glow = {
  // A glass panel: frosted fill, thin edge, a faint inner light at the top.
  panel: web({
    backgroundImage: "linear-gradient(180deg, rgba(240,248,244,0.09) 0%, rgba(240,248,244,0.04) 100%)",
    backdropFilter: "blur(14px)",
    boxShadow: "inset 0 1px 0 rgba(255,255,255,0.08), 0 12px 32px rgba(0,0,0,0.35)",
  }),
  // The cozy kitchen behind the chat: a warm lamp from above, Pronto's green
  // low on the left, and a faint tiled wall.
  kitchen: web({
    backgroundImage: [
      "radial-gradient(110% 50% at 50% 14%, rgba(255,201,139,0.26) 0%, rgba(255,190,120,0.10) 38%, rgba(255,201,139,0) 68%)",
      "radial-gradient(55% 35% at 100% 70%, rgba(255,170,110,0.10) 0%, rgba(255,170,110,0) 70%)",
      "radial-gradient(60% 40% at 0% 100%, rgba(47,163,74,0.20) 0%, rgba(47,163,74,0) 70%)",
      "linear-gradient(rgba(255,236,210,0.035) 1px, transparent 1px)",
      "linear-gradient(90deg, rgba(255,236,210,0.035) 1px, transparent 1px)",
    ].join(", "),
    backgroundSize: "auto, auto, auto, 44px 44px, 44px 44px",
    backgroundPosition: "center, center, center, -1px -1px, -1px -1px",
  }),
  // Inside the fridge: cold white light from the top.
  cabinet: web({
    backgroundImage: "radial-gradient(90% 55% at 50% 0%, rgba(214,240,255,0.16) 0%, rgba(214,240,255,0.03) 60%, rgba(214,240,255,0) 100%)",
    boxShadow: "inset 0 0 0 1px rgba(240,248,244,0.10), inset 0 24px 60px rgba(214,240,255,0.05), 0 24px 60px rgba(0,0,0,0.45)",
  }),
  freezer: web({
    backgroundImage: "radial-gradient(90% 80% at 50% 0%, rgba(143,208,247,0.20) 0%, rgba(143,208,247,0.04) 70%)",
    boxShadow: "inset 0 0 0 1px rgba(143,208,247,0.22), 0 18px 40px rgba(0,0,0,0.4)",
  }),
  // The edge of a glass shelf catching the light.
  shelfEdge: web({ boxShadow: "0 1px 0 rgba(214,240,255,0.25), 0 6px 18px rgba(214,240,255,0.06)" }),
  pronto: web({ boxShadow: "0 0 0 2px rgba(123,227,162,0.35), 0 0 24px rgba(47,163,74,0.45)" }),
  cream: web({ boxShadow: "0 8px 24px rgba(0,0,0,0.35)" }),
  mint: web({ boxShadow: "0 0 24px rgba(123,227,162,0.35)" }),
  tabBar: web({ backdropFilter: "blur(18px)", backgroundImage: "linear-gradient(180deg, rgba(12,19,17,0.72), rgba(12,19,17,0.92))" }),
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
