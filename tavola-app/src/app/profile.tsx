// Profile: your chef type, your streak and five sections (redesign, Martin 17 Dec).
// Settings ask Pronto in plain words, so the same consent steps and
// confirmations apply as anywhere else (allergies need consent; leaving
// deletes everything); the answer appears in the chat. The "Your week"
// switch and going away are done directly.
import { clearDraft } from "../lib/signup-draft";
import { track } from "../lib/track";
import { useEffect, useState } from "react";
import { Image, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { call, devMode, supabase } from "../lib/api";
import { useFeed } from "../lib/feed";
import { chefArt, chefInfo } from "../lib/chef-art";
import { ChefCharacter } from "../lib/ChefCharacter";
import { startChefQuiz } from "../lib/Onboarding";
import { openKitchenAsks, openMealtimes, pendingText } from "../lib/KitchenAsks";
import { closeLayer, forgetLayers, openLayer } from "../lib/back";
import { ICONS } from "../lib/icons";
import type { DayState, Week } from "../lib/api";
import PushPrompt from "../lib/push";
import { Action, Badge, Busy, Card, T, styles, ring, ringRound } from "../lib/ui";
import { color, font, glow, radius, size, space } from "../lib/theme";

// The last day away, from today, as YYYY-MM-DD in this phone's calendar.
// Going away (Martin, 18 November): people say the day they're back. The
// server takes the last day away, so that is the day before.
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
function plusDays(base: string | null, n: number) {
  const d = base ? new Date(`${base}T12:00:00`) : new Date();
  d.setDate(d.getDate() + n);
  return iso(d);
}
// "The weekend": Saturday and Sunday, back on Monday. On a Saturday or Sunday
// it starts today; on a weekday it starts on the coming Saturday.
function weekend() {
  const d = new Date(), wd = d.getDay(); // 0 Sunday … 6 Saturday
  const from = wd === 6 || wd === 0 ? iso(d) : plusDays(null, 6 - wd);
  const back = plusDays(null, wd === 0 ? 1 : 8 - wd);
  return { from, back };
}
const lastDayBefore = (back: string) => plusDays(back, -1);
const niceDay = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));

// These rows ask Pronto in the chat (allergies need the consent wording there;
// pausing and reporting are conversations). Servings, cooking time and meals
// are changed right here (UI round 1: doing those through the chat confused people).
const GROUPS: [string, [string, string][]][] = [
  ["Ask Pronto (opens the chat)", [
    ["Allergies and diet", "which allergies or diet do you have saved for me?"],
    ["Pause messages", "pause messages for a while"],
    ["What Pronto can do", "help"],
    ["Report a problem to Martin", "report"],
  ]],
];
const COOK: [string, number][] = [["Under 15 min", 15], ["15–30 min", 30], ["30–45 min", 45], ["45+ min", 60]];
const NOTICE = "https://docs.google.com/document/d/1Jg6wtO-D-xuG0njaSMWndX9wRJY1cxWzh8o3rlbUszY/edit?usp=sharing";

// A choice row: the options as buttons, the current one marked.
function Choice<V>({ options, value, onPick, disabled }: { options: [string, V][]; value: V; onPick: (v: V) => void; disabled?: boolean }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space(2) }}>
      {options.map(([label, v]) => (
        <Action key={label} kind={v === value ? "strong" : "quiet"} label={v === value ? `✓ ${label}` : label}
          disabled={disabled} onPress={() => v !== value && onPick(v)} />
      ))}
    </View>
  );
}

function Row({ label, onPress, disabled, hint = "Opens the chat with Pronto" }: { label: string; onPress: () => void; disabled?: boolean; hint?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityHint={hint} disabled={disabled} onPress={onPress}
      style={({ pressed, focused }: any) => [s.row, pressed && { backgroundColor: color.glassStrong }, ringRound(focused), disabled && { opacity: 0.45 }]}>
      <Text style={s.rowText}>{label}</Text>
      <Text style={s.chevron} importantForAccessibility="no">›</Text>
    </Pressable>
  );
}

// Line icons for the sections (Martin, 22 Nov: no emoji, as in the mockup).
const LINE = {
  star: require("../../assets/tabs/star.png"), meals: require("../../assets/tabs/meals.png"),
  away: require("../../assets/tabs/away.png"), help: require("../../assets/tabs/help.png"),
  week: require("../../assets/tabs/week.png"), bell: require("../../assets/tabs/bell.png"),
  idea: require("../../assets/tabs/idea.png"), lock: require("../../assets/tabs/lock.png"),
  alert: require("../../assets/tabs/alert.png"), leaf: require("../../assets/tabs/leaf.png"),
  profile: require("../../assets/tabs/profile.png"),
};

// Profile redesign (Martin, 17 Dec, P7D on the canvas): a compact header with
// the photo and the streak number, the week as a line of flames, one card that
// is red until today is done and green after, and five sections that each open
// their own page. No stacks of boxes: thin lines between rows.
type Section = "cooking" | "progress" | "notifications" | "help" | "account";
const SECTIONS: { key: Section; icon: keyof typeof LINE; title: string }[] = [
  { key: "cooking", icon: "meals", title: "Cooking" },
  { key: "progress", icon: "leaf", title: "Progress" },
  { key: "notifications", icon: "bell", title: "Notifications" },
  { key: "help", icon: "idea", title: "Help and feedback" },
  { key: "account", icon: "lock", title: "Account and privacy" },
];

const flameImg = ICONS["🔥"];
function Flame({ px, dim }: { px: number; dim?: boolean }) {
  return <Image source={flameImg} style={{ width: px, height: px, opacity: dim ? 0.3 : 1 }} importantForAccessibility="no" />;
}
function Ice({ px }: { px: number }) {
  return (
    <View style={{ width: px, height: px, borderRadius: px * 0.28, backgroundColor: "#E2F2FC", borderWidth: 1, borderColor: "#9ED2F2", alignItems: "center", justifyContent: "center" }} importantForAccessibility="no">
      <Text style={{ fontSize: px * 0.62, lineHeight: px * 0.8 }}>🧊</Text>
    </View>
  );
}

// The last 7 days as a line: a flame for a day kept, ice for a day a freeze covered.
function WeekLine({ days }: { days: { day: string; state: DayState }[] }) {
  const label = (d: string, i: number) => {
    if (i === days.length - 1) return "Today";
    const w = new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });
    return w.slice(0, 2);
  };
  return (
    <View style={s.line} accessibilityRole="summary"
      accessibilityLabel={`Last 7 days: ${days.map((d) => d.state === "done" ? "kept" : d.state === "frozen" ? "freeze used" : d.state === "today" ? "today not done yet" : d.state === "away" ? "away" : "missed").join(", ")}`}>
      <View style={s.lineRule} />
      {days.map((d, i) => {
        const today = i === days.length - 1;
        return (
          <View key={d.day} style={s.node}>
            {d.state === "done" ? <Flame px={26} /> : d.state === "frozen" ? <Ice px={26} /> : <Flame px={26} dim />}
            <Text style={[s.nodeText, today && { color: d.state === "done" ? color.mint : "#C62F22", fontFamily: font.bodyBold }]}>{label(d.day, i)}</Text>
          </View>
        );
      })}
    </View>
  );
}


// Red 2 (17 Dec) replaced 21 Dec: the red warning moved to the bar above the tabs.
function TodayCard({ week, onUpdate }: { week: NonNullable<Week>; onUpdate: () => void }) {
  const n = week.streak ?? 0;
  if (week.streak_today) {
    return (
      <View style={[s.card, { backgroundColor: "#E4F4EA" }]} accessibilityLiveRegion="polite">
        <Text style={[s.cardTitle, { color: "#0B4A30" }]}>✓ Done for today</Text>
        <Text style={[s.cardSub, { color: "#2E6B4A" }]}>Your streak is safe. See you tomorrow.</Text>
      </View>
    );
  }
  // Not done yet with a streak to keep: the red bar above the tabs says it (Martin, 21 Dec).
  if (n >= 1) return null;
  const title = "Start a streak today";
  const sub = "One change to your kitchen counts";
  return (
    <Pressable accessibilityRole="button" accessibilityHint="Opens your kitchen" onPress={onUpdate}
      style={({ focused, pressed }: any) => [s.card, { backgroundColor: color.mint, flexDirection: "row", alignItems: "center" }, pressed && { opacity: 0.9 }, ringRound(focused)]}>
      <View style={{ flex: 1 }}>
        <Text style={[s.cardTitle, { color: "#FFFFFF" }]}>{title}</Text>
        <Text style={[s.cardSub, { color: "#FFFFFF", opacity: 0.92 }]}>{sub}</Text>
      </View>
      <Text style={{ color: "#FFFFFF", fontSize: 22, fontFamily: font.bodyBold }} importantForAccessibility="no">→</Text>
    </Pressable>
  );
}

// A row of the main list or of a section page.
function Line({ icon, title, sub, value, onPress, hint, danger }: { icon?: keyof typeof LINE; title: string; sub?: string; value?: string; onPress: () => void; hint?: string; danger?: boolean }) {
  // Inside a section page (no icon) a row reads like the others there: regular weight.
  return (
    <Pressable accessibilityRole="button" accessibilityHint={hint} onPress={onPress}
      style={({ pressed, focused }: any) => [s.lineRow, pressed && { backgroundColor: color.glassStrong }, ringRound(focused)]}>
      {icon && <Image source={LINE[icon]} style={{ width: 22, height: 22, tintColor: color.mint }} importantForAccessibility="no" />}
      <View style={{ flex: 1 }}>
        <Text style={[s.lineTitle, !icon && { fontFamily: font.body }, danger && { color: color.danger }]}>{title}</Text>
        {!!sub && <Text style={s.lineSub} numberOfLines={1}>{sub}</Text>}
      </View>
      {!!value && <Text style={s.lineValue} numberOfLines={1}>{value}</Text>}
      <Text style={s.chevron} importantForAccessibility="no">›</Text>
    </Pressable>
  );
}

// A row that opens its controls in place (inside a section page).
function Open({ title, value, children }: { title: string; value?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={s.openWrap}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)}
        style={({ pressed, focused }: any) => [s.lineRow, { borderBottomWidth: 0 }, pressed && { backgroundColor: color.glassStrong }, ringRound(focused)]}>
        <Text style={[s.lineTitle, { flex: 1, fontFamily: font.body }]}>{title}</Text>
        {!!value && <Text style={s.lineValue} numberOfLines={1}>{value}</Text>}
        <Text style={s.chevron} importantForAccessibility="no">{open ? "▾" : "›"}</Text>
      </Pressable>
      {open && <View style={{ paddingBottom: space(4), gap: space(2) }}>{children}</View>}
    </View>
  );
}

// Your chef type as your picture (Martin, 23 Dec; canvas "Profile: your chef
// type as your picture"). It replaces the profile photo. The character sits on
// a solid green circle so it stands out from the light page. Tap: the chef sheet.
function ChefAvatar({ chefKey, onPress }: { chefKey: string | null; onPress: () => void }) {
  const info = chefInfo(chefKey);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={info ? `Your chef type: ${info.name}. Open` : "Find your chef type"} onPress={onPress}
      style={({ focused }: any) => [s.avatar, ringRound(focused)]}>
      {info
        // A plain <img>: the web Image component doesn't show an SVG drawing.
        ? <img src={chefArt(chefKey, { still: true })} width={64} height={70} alt="" style={{ display: "block" }} />
        : <Image source={require("../../assets/pronto-face.png")} style={{ width: 52, height: 52 }} importantForAccessibility="no" />}
    </Pressable>
  );
}

function ChefSheet({ chefKey, open, onClose }: { chefKey: string | null; open: boolean; onClose: () => void }) {
  const info = chefInfo(chefKey);
  const [shared, setShared] = useState("");
  if (!info) return null;
  async function share() {
    const text = `I'm ${info!.name} on Tavola. Which one are you?`;
    const url = "https://usetavola.com";
    try {
      if ((navigator as any).share) await (navigator as any).share({ text, url });
      else { await navigator.clipboard?.writeText(`${text} ${url}`); setShared("Copied. Paste it in a message."); }
      track("feature_used", { feature: "chef_shared" });
    } catch { /* closed the share menu */ }
  }
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.scrim} onPress={onClose} accessibilityLabel="Close" />
      <View style={[s.sheet, glow.panel, { alignItems: "center" }]} accessibilityViewIsModal>
        <Pressable accessibilityRole="button" onPress={onClose} hitSlop={10} style={{ alignSelf: "flex-end" }}><Text style={s.link}>Done</Text></Pressable>
        <View style={s.chefGlow}>{open && <ChefCharacter chefKey={chefKey} name={info.name} width={190} height={207} from={220} />}</View>
        <Text style={[s.kicker, { color: color.mint, marginTop: space(4) }]}>YOUR CHEF TYPE</Text>
        <Text accessibilityRole="header" style={s.chefName}>{info.name}</Text>
        <T style={{ textAlign: "center", marginTop: space(2), color: color.muted }}>{info.line}</T>
        <View style={s.chip}><Text style={s.chipText}>⏱ {info.time}</Text></View>
        <View style={{ alignSelf: "stretch", marginTop: space(6) }}>
          <Pressable accessibilityRole="button" onPress={share} style={({ pressed }) => [s.shareBtn, { opacity: pressed ? 0.85 : 1 }]}>
            <Text style={s.shareText}>Share my chef type</Text>
          </Pressable>
          {!!shared && <T kind="small" style={{ textAlign: "center", marginTop: space(2) }}>{shared}</T>}
        </View>
      </View>
    </Modal>
  );
}

const mealsText = (m: string) => (m === "dinner_only" ? "Dinner" : m === "lunch_only" ? "Lunch" : "Lunch and dinner");

export default function Profile() {
  const feed = useFeed();
  useEffect(() => { feed.refresh().catch(() => {}); }, []);
  const [section, setSection] = useState<Section | null>(null);
  // A section is a step of its own: Back, on screen or by swiping, returns to the profile.
  const openSection = (k: Section) => { setSection(k); openLayer(() => setSection(null)); };
  useEffect(() => forgetLayers, []);
  const [readMore, setReadMore] = useState(false);
  // Meals cooked and favourites (Martin, 18 November).
  const [meals, setMeals] = useState<{ id: string; dish: string; day: string; favourite: boolean }[]>([]);
  const [allMeals, setAllMeals] = useState(false);
  const loadMeals = (extra: Record<string, unknown> = {}) =>
    call<{ meals: typeof meals }>("meals", extra).then((r) => setMeals(r.meals ?? [])).catch(() => {});
  useEffect(() => { loadMeals(); }, []);
  const favourites = [...new Map(meals.filter((m) => m.favourite).map((m) => [m.dish.toLowerCase(), m])).values()];
  const [chefOpen, setChefOpen] = useState(false);
  const openChef = () => (feed.chef ? setChefOpen(true) : startChefQuiz());
  const [download, setDownload] = useState<"" | "busy" | "done" | string>("");
  const [privacy, setPrivacy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [backOn, setBackOn] = useState<string | null>(null);
  // Every settings change says "Saved" for a moment (UI round 3: no feedback).
  const save = (change: Parameters<typeof feed.setSettings>[0]) =>
    feed.setSettings(change).then(() => { setSaved(true); setTimeout(() => setSaved(false), 2500); }).catch(() => {});

  // A copy of everything Pronto holds about you, made now and saved straight
  // to this device. Nothing is kept on the server.
  const downloadData = async () => {
    setDownload("busy");
    try {
      const out = await call<{ filename: string; data: unknown }>("export");
      const blob = new Blob([JSON.stringify(out.data, null, 2)], { type: "application/json" });
      if (Platform.OS === "web") {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = out.filename;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      }
      setDownload("done");
    } catch (e) {
      setDownload(e instanceof Error ? e.message : "That didn't work. Try again.");
    }
  };

  const ask = (words: string) => { router.navigate("/pronto"); feed.say(words).catch(() => {}); };
  const approved = feed.status === "approved";
  const busy = !!feed.busy;
  const week = feed.week;
  const st = feed.settings;
  const n = week?.streak ?? 0;
  const days = week?.last_days ?? [];
  const signOut = () => { clearDraft(); try { localStorage.removeItem("tavola-quickstart"); } catch { /* */ } supabase.auth.signOut().catch(() => {}); };

  const summary: Record<Section, string> = {
    cooking: st ? `${st.servings} ${st.servings === 1 ? "person" : "people"} · ${mealsText(st.meals).toLowerCase()}${feed.awayUntil ? " · away" : ""}` : "Servings, meals, allergies, away",
    progress: week ? `${(week.used_eur ?? 0) >= 1 ? `€${Number(week.used_eur).toFixed(2)} saved this week · ` : ""}${meals.length} ${meals.length === 1 ? "meal" : "meals"} cooked` : "What you saved and cooked",
    notifications: `${feed.pushDetails === false ? "Details hidden" : "Ideas, reminders, fixes"}${feed.email && feed.email.mode !== "off" ? " · weekly email" : ""}`,
    help: "Improvements for Pronto · tell a friend",
    account: "Your data · sign out · leave",
  };

  // A section's own page, with "‹ Profile" to go back (Martin, 17 Dec: open a
  // section, see only what's in it).
  if (section) {
    const title = SECTIONS.find((x) => x.key === section)!.title;
    return (
      <ScrollView style={styles.page} contentContainerStyle={[styles.column, { paddingTop: space(10), paddingBottom: space(10) }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to your profile" onPress={closeLayer} hitSlop={10}
          style={({ focused }: any) => [{ alignSelf: "flex-start", paddingVertical: space(1) }, ringRound(focused)]}>
          <Text style={s.back}>‹ Profile</Text>
        </Pressable>
        <T kind="hero" style={{ marginTop: space(2) }}>{title}</T>
        {busy ? <Busy label={feed.busy} /> : null}
        {!!feed.error && <T style={{ color: color.danger, marginTop: space(3) }}>{feed.error}</T>}
        <View style={{ marginTop: space(4) }}>
          {section === "cooking" && st && (
            <>
              <Open title="Cooking for" value={`${st.servings} ${st.servings === 1 ? "person" : "people"}`}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
                  <Action label="−" disabled={busy || st.servings <= 1} onPress={() => save({ servings: st.servings - 1 })} hint="One person fewer" />
                  <Text style={s.mid} accessibilityLiveRegion="polite">{st.servings} {st.servings === 1 ? "person" : "people"}</Text>
                  <Action label="+" disabled={busy || st.servings >= 8} onPress={() => save({ servings: st.servings + 1 })} hint="One person more" />
                </View>
              </Open>
              <Open title="Ideas for" value={mealsText(st.meals)}>
                <Choice options={[["Lunch", "lunch_only"], ["Dinner", "dinner_only"], ["Lunch and dinner", "lunch_and_dinner"]]} value={st.meals} disabled={busy} onPick={(v) => save({ meals: v })} />
              </Open>
              <Open title="Weekday cooking time" value={`${st.cook_minutes} min`}>
                <Choice options={COOK} value={st.cook_minutes} disabled={busy} onPick={(v) => save({ cook_minutes: v })} />
              </Open>
              {saved && <Text style={{ color: color.mint, marginVertical: space(2) }} accessibilityLiveRegion="polite">✓ Saved</Text>}
              {!!feed.asks && <Line title="Your kitchen, basics and days" hint="Change what you cook with" onPress={() => openKitchenAsks([])} />}
              <Line title="Allergies and diet" hint="Opens the chat with Pronto" onPress={() => ask("which allergies or diet do you have saved for me?")} />
              <Open title="Away mode" value={feed.awayUntil ? `Until ${niceDay(feed.awayUntil)}` : "Off"}>
                {feed.awayUntil ? (
                  <>
                    <T kind="small">{feed.awayFrom ? `Away from ${niceDay(feed.awayFrom)}` : `Away until ${niceDay(feed.awayUntil)}`}, back on {niceDay(plusDays(feed.awayUntil, 1))}. No ideas or reminders while you're away, and your streak waits for you.</T>
                    <View style={{ alignItems: "flex-start" }}><Action label={feed.awayFrom ? "Cancel this trip" : "I'm back"} disabled={busy} onPress={() => feed.away("back").catch(() => {})} /></View>
                  </>
                ) : backOn ? (
                  <View style={{ gap: space(2) }} accessibilityLabel="Choose the day you're back">
                    <T kind="small">I'm back on</T>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: space(2) }}>
                      <Action kind="plain" label="− 1 day" disabled={backOn <= plusDays(null, 1)} onPress={() => setBackOn(plusDays(backOn, -1))} />
                      <T style={{ flex: 1, textAlign: "center", fontWeight: "700" }}>{niceDay(backOn)}</T>
                      <Action kind="plain" label="+ 1 day" onPress={() => setBackOn(plusDays(backOn, 1))} />
                    </View>
                    <View style={{ flexDirection: "row", gap: space(2) }}>
                      <View style={{ flex: 1 }}><Action kind="plain" label="+ 1 week" onPress={() => setBackOn(plusDays(backOn, 7))} /></View>
                      <View style={{ flex: 1 }}><Action kind="strong" label="Save" disabled={busy} onPress={() => feed.away(lastDayBefore(backOn)).then(() => setBackOn(null)).catch(() => {})} /></View>
                    </View>
                    <View style={{ alignItems: "flex-start" }}><Action kind="quiet" label="Cancel" onPress={() => setBackOn(null)} /></View>
                  </View>
                ) : (
                  <>
                    <T kind="small">Pause ideas and reminders while you're away. Your streak waits for you.</T>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space(2) }}>
                      <Action label="The weekend" hint={`Saturday and Sunday, back on ${niceDay(weekend().back)}`} disabled={busy} onPress={() => { const w = weekend(); feed.away(lastDayBefore(w.back), w.from).catch(() => {}); }} />
                      <Action label="1 week" hint={`Back on ${niceDay(plusDays(null, 7))}`} disabled={busy} onPress={() => feed.away(lastDayBefore(plusDays(null, 7))).catch(() => {})} />
                      <Action label="Choose the day I'm back" disabled={busy} onPress={() => setBackOn(plusDays(null, 3))} />
                    </View>
                  </>
                )}
              </Open>
            </>
          )}

          {section === "progress" && (
            <>
              {week && (
                <Open title="This week you saved" value={(week.used_eur ?? 0) >= 1 ? `€${Number(week.used_eur).toFixed(2)}` : `${week.used ?? 0} ${week.used === 1 ? "food" : "foods"}`}>
                  <T kind="small">{`${week.used ?? 0} ${week.used === 1 ? "food" : "foods"} used before its date${week.binned ? `, ${week.binned} thrown away` : ""}. The amount is roughly what it cost you.`}</T>
                  {!!week.used_names?.length && <T kind="small"><Text style={{ fontFamily: font.bodyBold }}>Used: </Text>{week.used_names.join(", ")}</T>}
                  {!!week.binned_names?.length && <T kind="small"><Text style={{ fontFamily: font.bodyBold }}>Thrown away: </Text>{week.binned_names.join(", ")}</T>}
                  <T kind="small">When you mark a food, choose "Finished" or "Threw it away", so these stay right.</T>
                </Open>
              )}
              <Open title="Favourite meals" value={`${favourites.length}`}>
                {favourites.length === 0
                  ? <T kind="small">Give a meal 5 stars, or tap ⭐ next to it in "Meals I cooked". Pronto will suggest your favourites when you have the food for them.</T>
                  : favourites.map((m) => (
                    <View key={m.id} style={s.mealRow}>
                      <Text style={[s.mealName, { flex: 1 }]}>{m.dish}</Text>
                      <Action kind="quiet" label="Remove" hint={`Removes ${m.dish} from favourites`} onPress={() => loadMeals({ fav: m.id, on: false })} />
                    </View>
                  ))}
              </Open>
              <Open title="Meals I cooked" value={`${meals.length}`}>
                {meals.length === 0
                  ? <T kind="small">Meals you cook from Pronto's ideas, or tell Pronto about, show up here with the date.</T>
                  : (allMeals ? meals : meals.slice(0, 6)).map((m) => (
                    <View key={m.id} style={s.mealRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={s.mealName}>{m.dish}</Text>
                        <T kind="small">{new Date(`${m.day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}</T>
                      </View>
                      <Pressable accessibilityRole="button" accessibilityLabel={m.favourite ? `Remove ${m.dish} from favourites` : `Save ${m.dish} to favourites`}
                        onPress={() => loadMeals({ fav: m.id, on: !m.favourite })} hitSlop={10} style={({ focused }: any) => [{ padding: space(2) }, ring(focused)]}>
                        <Text style={{ fontSize: 22, opacity: m.favourite ? 1 : 0.35 }}>⭐</Text>
                      </Pressable>
                    </View>
                  ))}
                {meals.length > 6 && !allMeals && <Action kind="quiet" label={`Show all ${meals.length}`} onPress={() => setAllMeals(true)} />}
              </Open>
              <Open title="Your week and streak" value={feed.weekOn ? "On" : "Off"}>
                <T kind="small">{feed.weekOn ? "On. Your streak shows here, and Pronto adds a short summary on Sunday evening." : "Off. No streak, and no Sunday summary."}</T>
                <View style={{ alignItems: "flex-start" }}><Action kind="quiet" label={feed.weekOn ? "Turn off" : "Turn on"} disabled={busy} onPress={() => feed.setWeek(!feed.weekOn).catch(() => {})} /></View>
              </Open>
            </>
          )}

          {section === "notifications" && (
            <>
              <View style={{ paddingVertical: space(3) }}><PushPrompt where="profile" /></View>
              {!!feed.asks && <Line title="Your mealtimes" hint="So ideas come in time to cook" onPress={() => openMealtimes("plain")} />}
              <Open title="Show details" value={feed.pushDetails === false ? "Off" : "On"}>
                <T kind="small">{feed.pushDetails === false
                  ? "Off. Your lock screen only says \"Something new from Pronto\"."
                  : "On. Notifications say what's waiting, for example \"Tonight: pasta with spinach\". They never mention allergies, diet or health."}</T>
                <View style={{ alignItems: "flex-start" }}><Action kind="quiet" label={feed.pushDetails === false ? "Show details" : "Hide details"} disabled={busy} onPress={() => feed.setPushDetails(feed.pushDetails === false).catch(() => {})} /></View>
              </Open>
              <T kind="small" style={{ marginTop: space(3) }}>At most 3 a day, only between 10:00 and 21:30, and only when there's something to see.</T>
              {feed.email && (
                <Open title="Weekly email" value={feed.email.mode === "off" ? "Off" : feed.email.mode === "on" ? "Every week" : "When needed"}>
                  <T kind="small">
                    {feed.email.mode === "off" ? "Off. Pronto won't email you."
                      : feed.email.mode === "on" ? `Every week. On Sunday evening, an email${feed.email.address ? ` to ${feed.email.address}` : ""} with the foods to use up that week.`
                        : `Only when needed. If Pronto can't send you notifications, or you haven't used it for 3 days, it emails you${feed.email.address ? ` at ${feed.email.address}` : ""} on Sunday evening.`}
                  </T>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space(2) }}>
                    {feed.email.mode !== "on" && <Action kind="quiet" label="Every week" disabled={busy} onPress={() => feed.setEmail("on").catch(() => {})} />}
                    {feed.email.mode !== "auto" && <Action kind="quiet" label="Only when needed" disabled={busy} onPress={() => feed.setEmail("auto").catch(() => {})} />}
                    {feed.email.mode !== "off" && <Action kind="quiet" label="Turn off" disabled={busy} onPress={() => feed.setEmail("off").catch(() => {})} />}
                  </View>
                </Open>
              )}
            </>
          )}

          {section === "help" && (
            <>
              <Open title="Improvements for Pronto"><IdeaBox /></Open>
              <Open title="Tell a friend"><TellAFriend /></Open>
              <Line title="Ask Pronto a question" hint="Opens the chat with Pronto" onPress={() => router.navigate("/pronto")} />
              <Line title="Report a problem" hint="Opens the Report tab" onPress={() => router.navigate("/report")} />
              <Line title="Show the tour again" hint="Three quick steps on how Pronto works" onPress={() => { feed.tourAgain().then(() => router.navigate("/fridge")).catch(() => {}); }} />
            </>
          )}

          {section === "account" && (
            <>
              <Line title="How Pronto uses your data" hint="Shows a short summary" onPress={() => setPrivacy(true)} />
              <Open title="Download my data">
                <T kind="small">A file with everything Pronto holds about you, made when you ask and saved only to this device.</T>
                <View style={{ alignItems: "flex-start" }}><Action label={download === "busy" ? "Preparing your file…" : "Download my data"} disabled={download === "busy"} onPress={downloadData} /></View>
                {download === "done" && <T kind="small">Downloaded. Check your downloads folder.</T>}
                {download && download !== "busy" && download !== "done" && <T kind="small" style={{ color: color.danger }}>{download}</T>}
              </Open>
              {!devMode && <Line title="Sign out on this device" onPress={signOut} />}
              <Line title="Leave and delete my data" danger hint="Pronto asks you to confirm in the chat" onPress={() => ask("I want to leave the pilot and delete my data")} />
            </>
          )}
        </View>
        <PrivacySheet open={privacy} onClose={() => setPrivacy(false)} />
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.page} contentContainerStyle={[styles.column, { paddingTop: space(16), paddingBottom: space(10) }]}>
      <View style={s.header}>
        <ChefAvatar chefKey={feed.chef} onPress={openChef} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space(2) }}>
            <T kind="title" style={{ flexShrink: 1 }}>{feed.name || "My profile"}</T>
            {approved && week && feed.weekOn && (
              <View style={s.count} accessibilityLabel={`${n} day streak`}>
                <Flame px={24} dim={!week.streak_today} />
                <Text style={[s.countText, !week.streak_today && { color: color.muted }]}>{n}</Text>
              </View>
            )}
          </View>
          <Pressable accessibilityRole="button" onPress={openChef} style={({ focused }: any) => [s.pill, ring(focused)]}>
            <Text style={s.pillText} numberOfLines={1}>{chefInfo(feed.chef)?.short ?? "Find your chef type"} ›</Text>
          </Pressable>
        </View>
      </View>
      {approved && !!feed.asks?.left.length && (
        <Pressable accessibilityRole="button" onPress={() => openKitchenAsks(feed.asks!.left)} style={({ pressed, focused }: any) => [s.pending, pressed && { opacity: 0.85 }, ringRound(focused)]}>
          <View style={s.pendingDot} />
          <Text style={s.pendingText}>{pendingText(feed.asks.left.length)}</Text>
          <Text style={[s.pendingText, { flex: 0, fontSize: 20 }]} importantForAccessibility="no">›</Text>
        </Pressable>
      )}
      {busy ? <Busy label={feed.busy} /> : null}
      {!!feed.error && <T style={{ color: color.danger, marginTop: space(3) }}>{feed.error}</T>}

      {approved && week && feed.weekOn && (
        <View style={{ marginTop: space(6) }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
            <Text style={s.kicker}>THIS WEEK</Text>
            <Pressable accessibilityRole="button" onPress={() => setReadMore(true)} hitSlop={10} style={({ focused }: any) => ringRound(focused)}>
              <Text style={s.link}>Read more</Text>
            </Pressable>
          </View>
          {days.length > 0 && <WeekLine days={days} />}
          <View style={{ marginTop: space(4) }}><TodayCard week={week} onUpdate={() => router.navigate("/fridge")} /></View>
        </View>
      )}

      <View style={{ marginTop: space(5) }}>
        {feed.owner && <Line title="Pilot people" sub="Requests and invite links · only you see this" onPress={() => router.navigate("/people")} />}
        {SECTIONS.filter((x) => approved || x.key === "account" || x.key === "help").map((x) => (
          <Line key={x.key} icon={x.icon} title={x.title} sub={summary[x.key]} onPress={() => { track("feature_used", { feature: `${x.key}_opened` }); openSection(x.key); }} />
        ))}
      </View>

      <Modal visible={readMore} transparent animationType="slide" onRequestClose={() => setReadMore(false)}>
        <Pressable style={s.scrim} onPress={() => setReadMore(false)} accessibilityLabel="Close" />
        <View style={[s.sheet, glow.panel]} accessibilityViewIsModal>
          <T kind="title">How your streak works</T>
          <View style={{ gap: space(3), marginTop: space(4) }}>
            <T>• Each day you change something in your kitchen (mark a food, add a receipt, tell Pronto what you cooked), your streak grows by one.</T>
            <T>• Miss a day and a streak freeze 🧊 covers it: your streak stays, but that day doesn't add to it.</T>
            <T>{`• You earn a freeze for every 7 days in a row, 2 at most. You have ${week?.freezes ?? 0} now.`}</T>
            <T>• With no freezes left, a missed day starts it again from 0.</T>
          </View>
          <View style={{ marginTop: space(6) }}><Action kind="quiet" label="Close" onPress={() => setReadMore(false)} /></View>
        </View>
      </Modal>
      <PrivacySheet open={privacy} onClose={() => setPrivacy(false)} />
      <ChefSheet chefKey={feed.chef} open={chefOpen} onClose={() => setChefOpen(false)} />
    </ScrollView>
  );
}

function PrivacySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.scrim} onPress={onClose} accessibilityLabel="Close" />
      <View style={[s.sheet, glow.panel]} accessibilityViewIsModal>
        <T kind="title">Your data, in short</T>
        <View style={{ gap: space(3), marginTop: space(4) }}>
          <T>• An AI service (Anthropic's Claude) reads your receipts and messages so Pronto can reply, and the date on any pack photo you take (the photo isn't kept).</T>
          <T>• Your messages aren't stored: only what kind of request each was.</T>
          <T>• Problem reports and ideas you send us are kept for 30 days so we can fix and improve Pronto, then deleted.</T>
          <T>• Receipt photos are deleted within 48 hours. Your fridge list is kept until 60 days after the pilot ends.</T>
          <T>• Your profile photo, if you add one, is encrypted, seen only by you and never sent to the AI.</T>
          <T>• Allergies and diet are saved only with your consent, encrypted.</T>
          <T>• Download a copy any time, or leave and delete everything.</T>
        </View>
        <View style={{ gap: space(3), marginTop: space(6) }}>
          <Action kind="strong" label="Read the full privacy notice" onPress={() => Linking.openURL(NOTICE)} />
          <Action kind="quiet" label="Close" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

// Tell a friend (Martin, 1 Dec: "maybe you just share a link"): the public
// sign-up form, nothing else. Nothing about the person is sent or kept; Martin
// still approves each sign-up, so the pilot stays small.
const SIGNUP_URL = "https://tally.so/r/Eqk4l4";
function TellAFriend() {
  const [note, setNote] = useState("");
  const share = async () => {
    const text = "I'm trying Tavola: you send your supermarket receipts and it suggests meals from what's in your fridge. Sign up here:";
    const nav = (globalThis as any).navigator;
    try {
      if (nav?.share) { await nav.share({ title: "Tavola", text, url: SIGNUP_URL }); return; }
      await nav?.clipboard?.writeText(`${text} ${SIGNUP_URL}`);
      setNote("Link copied. Paste it in a message to your friend.");
    } catch {
      setNote(`Send them this link: ${SIGNUP_URL}`);
    }
  };
  return (
    <View style={{ gap: space(2) }}>
      <T kind="small">The pilot is small, so Martin approves each person who signs up.</T>
      <Row label="Share the sign-up link" hint="Opens your phone's share menu" onPress={share} />
      {!!note && <View accessibilityLiveRegion="polite"><T kind="small">{note}</T></View>}
    </View>
  );
}

// Ideas to make Pronto better (Martin, 16-18 November): any time, one box.
// Sent to Martin and kept 30 days; Martin picks which ones to build, and the
// person hears from Pronto when theirs is in the app.
function IdeaBox() {
  const [idea, setIdea] = useState("");
  const [state, setState] = useState<"" | "busy" | "sent" | string>("");
  const send = () => {
    setState("busy");
    call("idea", { idea }).then(() => { setIdea(""); setState("sent"); })
      .catch((e) => setState(e instanceof Error ? e.message : "It didn't send. Try again."));
  };
  return (
    <View>
      <View style={{ gap: space(3) }}>
        {state === "sent" ? (
          <>
            <T>Thank you! Martin reads every idea. If yours gets built, Pronto will tell you.</T>
            <View style={{ alignItems: "flex-start" }}><Action kind="quiet" label="Send another idea" onPress={() => setState("")} /></View>
          </>
        ) : (
          <>
            <T kind="small">What would make Pronto more useful for you? Something broken goes in the Report tab instead.</T>
            <TextInput value={idea} onChangeText={setIdea} multiline maxLength={1000} placeholder="For example: let me plan meals for the whole week"
              placeholderTextColor={color.muted} accessibilityLabel="Your idea" style={s.ideaBox} />
            {!!state && state !== "busy" && <T kind="small" style={{ color: color.danger }}>{state}</T>}
            <View style={{ alignItems: "flex-start" }}>
              <Action label={state === "busy" ? "Sending…" : "Send idea"} disabled={state === "busy" || idea.trim().length < 3} onPress={send} />
            </View>
          </>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  pending: { marginTop: space(5), minHeight: 60, borderRadius: 18, borderWidth: 1.5, borderColor: "#F28C38", backgroundColor: "#FFF4EA", paddingVertical: 10, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 12 },
  pendingDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#F28C38" },
  pendingText: { flex: 1, fontFamily: font.bodyBold, fontSize: 16, color: "#6B3206" },
  avatar: { width: 76, height: 76, borderRadius: 38, alignItems: "center", justifyContent: "center", overflow: "hidden", backgroundColor: color.mint, ...({ backgroundImage: "radial-gradient(circle at 50% 38%, #1E8A50, #13703F 62%, #0E5A32)", boxShadow: "0 0 0 3px #FFFFFF, 0 6px 16px rgba(19,112,63,0.35)" } as any) },
  pill: { alignSelf: "flex-start", marginTop: space(2), paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.btn, backgroundColor: color.leaf, maxWidth: "100%" },
  pillText: { fontFamily: font.bodyBold, fontSize: 13, color: color.mint },
  chefGlow: { width: 230, height: 230, borderRadius: 115, alignItems: "center", justifyContent: "center", ...({ backgroundImage: "radial-gradient(circle at 50% 45%, #C9EBD6, #E4F4EA 72%)" } as any) },
  chefName: { fontFamily: font.display, fontSize: 28, lineHeight: 32, color: color.text, textAlign: "center", marginTop: space(1) },
  chip: { marginTop: space(4), paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.btn, backgroundColor: color.leaf },
  chipText: { fontFamily: font.bodyBold, fontSize: 13, color: color.mint },
  shareBtn: { height: 54, borderRadius: 16, backgroundColor: color.mint, alignItems: "center", justifyContent: "center" },
  shareText: { fontFamily: font.bodyBold, fontSize: 17, color: "#FFFFFF" },
  count: { flexDirection: "row", alignItems: "center", gap: 3 },
  countText: { fontFamily: font.display, fontSize: 26, color: color.text, letterSpacing: -1 },
  kicker: { fontFamily: font.bodyBold, fontSize: 13, letterSpacing: 1.2, color: "#E0622F" },
  link: { fontFamily: font.bodyBold, fontSize: 14, color: color.mint },
  line: { marginTop: space(4), flexDirection: "row", justifyContent: "space-between" },
  lineRule: { position: "absolute", left: 14, right: 14, top: 13, height: 2, backgroundColor: "#F2DCCD" },
  node: { alignItems: "center", gap: 6, backgroundColor: color.night, paddingHorizontal: 2 },
  nodeText: { fontFamily: font.body, fontSize: 12, color: color.muted },
  card: { borderRadius: 20, paddingVertical: space(4), paddingHorizontal: space(4), gap: 2 },
  cardTitle: { fontFamily: font.bodyBold, fontSize: 16 },
  cardSub: { fontFamily: font.body, fontSize: 14 },
  lineRow: { flexDirection: "row", alignItems: "center", gap: space(3), minHeight: 64, paddingVertical: space(3), borderBottomWidth: 1, borderBottomColor: color.edge },
  lineTitle: { fontFamily: font.bodyBold, fontSize: size.m, color: color.text },
  lineSub: { fontFamily: font.body, fontSize: size.xs, color: color.muted, marginTop: 2 },
  lineValue: { fontFamily: font.body, fontSize: size.s, color: color.muted, maxWidth: 160 },
  openWrap: { borderBottomWidth: 1, borderBottomColor: color.edge },
  back: { fontFamily: font.bodyBold, fontSize: 15, color: color.mint },
  savedRow: { flexDirection: "row", gap: space(3), marginVertical: space(3) },
  savedBox: { flex: 1, borderRadius: radius.m, padding: space(3), gap: 2 },
  header: { flexDirection: "row", alignItems: "center", gap: space(4) },
  me: { width: 56, height: 56, borderRadius: 28, backgroundColor: color.mint, alignItems: "center", justifyContent: "center" },
  fold: { marginTop: space(3), backgroundColor: "#FFFFFF", borderRadius: radius.l, borderWidth: 1, borderColor: color.edge, overflow: "hidden" },
  foldHead: { flexDirection: "row", alignItems: "center", gap: space(3), minHeight: 64, paddingHorizontal: space(4), paddingVertical: space(3) },
  foldIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: color.leaf, alignItems: "center", justifyContent: "center" },
  foldTitle: { fontFamily: font.bodyBold, fontSize: size.m, color: color.text },
  foldSub: { fontFamily: font.body, fontSize: size.xs, color: color.muted, marginTop: 2 },
  foldBody: { paddingHorizontal: space(4), paddingBottom: space(4), gap: space(2) },
  ideaBox: {
    minHeight: 90, borderRadius: radius.m, borderWidth: 1, borderColor: color.edgeStrong, backgroundColor: color.glass,
    padding: space(3), color: color.text, fontFamily: font.body, fontSize: size.m, textAlignVertical: "top",
  },
  mealRow: { flexDirection: "row", alignItems: "center", gap: space(2), paddingVertical: space(1) },
  mealName: { fontFamily: font.bodyBold, fontSize: size.m, color: color.text },
  scrim: { flex: 1, backgroundColor: "rgba(18,32,26,0.45)" },
  sheet: {
    position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: color.deep, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl,
    borderWidth: 1, borderColor: color.edge, padding: space(6), paddingBottom: space(10), width: "100%", maxWidth: 620, alignSelf: "center",
  },
  bento: { flexDirection: "row", gap: space(3), marginTop: space(6), flexWrap: "wrap" },
  tile: { flex: 1, minWidth: 150, gap: space(2) },
  big: { fontFamily: font.display, fontSize: size.giant, lineHeight: 66, letterSpacing: -2.5 },
  mid: { fontFamily: font.display, fontSize: size.xl, lineHeight: 32, color: color.text, letterSpacing: -0.8 },
  group: { fontFamily: font.bodyBold, fontSize: size.xs, color: color.muted, marginBottom: space(2), letterSpacing: 0.2 },
  list: { borderRadius: radius.l, borderWidth: 1, borderColor: color.edge, backgroundColor: color.glass, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", minHeight: 52, paddingHorizontal: space(4) },
  rowText: { flex: 1, fontFamily: font.body, fontSize: size.m, color: color.text },
  chevron: { fontFamily: font.body, fontSize: 24, color: color.faint },
  divider: { borderTopWidth: 1, borderTopColor: color.edge },
});
