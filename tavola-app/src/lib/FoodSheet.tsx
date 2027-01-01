// A food's details (Martin's pick 1D, 26 Dec, canvas "Tavola food status"): the
// food's whole photo with how long it has left, then the four things that can
// happen to it: Finished, Opened, Froze, Threw away. "Cook with this" waits at
// the bottom. Past its date, or when Pronto isn't sure, it asks "Is it still
// there?" instead. Red only for a date that has passed. "Change" opens the calendar.
import { track } from "./track";
import { ReactNode, useEffect, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Change, Item } from "./api";
import { Calendar } from "./Calendar";
import { photoFor as dishPhoto, MOOD } from "./dishes";
import { largePhoto, SECTION } from "./kitchen";
import { spot } from "./food";
import { daysTo, timeLeft, timePast } from "./time-left";
import { ring, ringRound } from "./ui";
import { color, font, space, web, radius } from "./theme";

// "Tue 29 Dec"; a date most of a year away or more shows its year instead of the weekday.
const fmt = (iso: string) => daysTo(iso) > 300
  ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`))
  : new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
const plus = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

// Line icons, drawn here so nothing is fetched and no emoji is needed.
const ICON: Record<string, string> = {
  finished: '<circle cx="14" cy="14" r="11"/><path d="M9 14.5l3.5 3.5 6.5-7.5"/>',
  opened: '<path d="M5 11h18l-2 14H7z"/><path d="M5 11l3-4 3 3 3-5 3 5 3-3 3 4"/>',
  froze: '<path d="M14 3v22M4.5 8.5l19 11M23.5 8.5l-19 11"/><path d="M11 5l3 3 3-3M11 23l3-3 3 3"/>',
  out: '<path d="M14 24V6"/><path d="M7 13l7-7 7 7"/>',
  binned: '<path d="M4 8h20M11 8V4h6v4M7 8l1.3 16h11.4L21 8M12 13v6M16 13v6"/>',
  have: '<path d="M6 3h16v22H6zM6 11h16M10 6.5v2M10 14.5v4"/>',
};
function Icon({ name, tone, px = 30 }: { name: string; tone: string; px?: number }) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" fill="none" stroke="${tone}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${ICON[name]}</svg>`;
  return <Image source={{ uri: `data:image/svg+xml,${encodeURIComponent(svg)}` }} style={{ width: px, height: px }} accessibilityIgnoresInvertColors />;
}

const TONE = {
  leaf: ["#E4F4EA", "#0F5C36"], leafOn: ["#0F5C36", "#FFFFFF"],
  ice: ["#DDEEF8", "#174F73"], iceOn: ["#1A5F8B", "#FFFFFF"],
  grey: ["#EBEEEC", "#2E3833"], green: ["#13703F", "#FFFFFF"], dark: ["#2E3833", "#FFFFFF"],
} as const;

export function FoodSheet({ item, busy, onClose, onDate, onChange, onCount, onCook }: {
  item: Item; busy: boolean;
  onClose: () => void;
  onDate: (day: string) => void;
  onChange: (what: Change) => void;
  onCount: (n: number) => void;
  onCook: () => void;
}) {
  const [view, setView] = useState<"main" | "date">("main");
  // Pilot measurement: the sheet opened (its status question in view), and the date question seen.
  useEffect(() => {
    track("feature_used", { feature: "food_sheet_opened" });
    track("kitchen_prompt_viewed", { channel: "sheet", topic: "stock", item: item.id });
  }, [item.id]);
  useEffect(() => { if (view === "date") track("kitchen_prompt_viewed", { channel: "sheet", topic: "date", item: item.id }); }, [view]);
  const [picked, setPicked] = useState<string | null>(null);
  const { height } = useWindowDimensions();

  const frozen = item.storage === "freezer";
  const left = frozen || !item.use_by ? null : item.days_left ?? daysTo(item.use_by);
  const past = left !== null && left < 0;
  const unsure = !frozen && !past && (item.belief === "unsure" || item.belief === "probably_gone");
  const asking = past || unsure;
  // Only a pack date that is about safety says "don't eat it"; a best-before date is about quality.
  const unsafe = past && item.from_label && item.safety === true;
  const opened = item.status === "partly" || item.status === "low";
  const many = item.units != null || item.packs > 1;
  const count = item.units ?? item.packs;
  const unit = item.units != null ? (item.group === "eggs" ? (count === 1 ? "egg" : "eggs") : (count === 1 ? "piece" : "pieces")) : (count === 1 ? "pack" : "packs");
  // An online photo that doesn't load gives way to the section's own photo.
  const [failed, setFailed] = useState(false);
  const photo = largePhoto(item);
  const hero = (failed ? null : photo.small) ?? SECTION[spot(item)]?.hero ?? null;
  // The small photo shows at once; the large one covers it when it has arrived.
  const [sharp, setSharp] = useState(false);
  const freezerBy = frozen && item.frozen && item.freezer_days ? plus(item.frozen, item.freezer_days) : null;

  const title = frozen ? (freezerBy && daysTo(freezerBy) > 0 ? timeLeft(daysTo(freezerBy)) : "Frozen")
    : left === null ? "Keeps long" : past ? timePast(-left) : timeLeft(left);
  const by = item.use_by ? fmt(item.use_by) : "";
  const quality = item.safety === false && ["pantry", "drink"].includes(item.group);
  const line = frozen ? (freezerBy ? `Frozen, best before ${fmt(freezerBy)}` : item.frozen ? `Since ${fmt(item.frozen)}` : "In the freezer")
    : !item.use_by ? "No date yet"
    : past ? (!item.from_label ? `Our estimate was ${by}` : opened ? `Its date was ${by}` : `Pack says ${quality ? "" : "use by "}${by}`)
    : opened ? `Opened, so use by ${by}`
    : `${quality ? "Best before" : "Use by"} ${by}, ${item.from_label ? "from the pack" : "our estimate"}`;
  const ask = unsafe ? "Don't eat it now" : "Is it still there?";
  const askNote = unsafe ? "It may not be safe, even if it looks fine."
    : unsure ? "You haven't mentioned it for a while."
    : item.from_label ? "Check how it looks and smells first."
    : item.safety ? "This was our guess. Check the date on the pack first."
    : "This was our guess, so it may still be fine.";

  // The photo takes the room the actions leave, so the four of them always show
  // and only the edge of "Cook with this" peeks out below.
  const rest = 14 + 64 + 12 + 96 + 12 + (many ? 68 : 0) + (asking ? 72 + 12 + 26 : 20 + 12 + 60);
  const photoH = Math.max(210, Math.min(474, Math.round(height * 0.92) - rest));

  const main = (label: string, icon: string, change: Change, tone: keyof typeof TONE) => (
    <Pressable accessibilityRole="button" disabled={busy} onPress={() => onChange(change)}
      style={({ pressed, focused }: any) => [s.main, { backgroundColor: TONE[tone][0] }, pressed && { opacity: 0.85 }, ringRound(focused)]}>
      <Icon name={icon} tone={TONE[tone][1]} px={26} />
      <Text style={[s.mainText, { color: TONE[tone][1] }]}>{label}</Text>
    </Pressable>
  );
  const small = (label: string, icon: string, change: Change, tone: keyof typeof TONE, on = false, hint?: string): ReactNode => (
    <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} accessibilityState={{ selected: on, disabled: busy }} disabled={busy} onPress={() => onChange(change)}
      style={({ pressed, focused }: any) => [s.small, { backgroundColor: TONE[tone][0] }, pressed && { opacity: 0.8 }, ring(focused)]}>
      <Icon name={icon} tone={TONE[tone][1]} />
      <Text style={[s.smallText, { color: TONE[tone][1] }]} numberOfLines={1}>{on ? `${label} ✓` : label}</Text>
    </Pressable>
  );
  const finish = item.units == null && item.packs > 1 ? "Finished one pack" : "Finished it";

  return (
    <View style={[s.sheet, web({ boxShadow: "0 -8px 30px rgba(0,0,0,0.12)" })]} accessibilityViewIsModal>
      <ScrollView contentContainerStyle={{ gap: space(3), padding: 14, paddingBottom: space(6.5) }} showsVerticalScrollIndicator={false}>
        {view === "main" && (
          <>
            <View style={[s.hero, { height: photoH }]}>
              {hero && <Image source={hero} onError={() => setFailed(true)} style={s.fillImg} resizeMode="cover" accessibilityIgnoresInvertColors />}
              {photo.large && <Image source={{ uri: photo.large }} onLoad={() => setSharp(true)} style={[s.fillImg, { opacity: sharp ? 1 : 0 }]} resizeMode="cover" accessibilityIgnoresInvertColors />}
              <View style={[StyleSheet.absoluteFill, web({ backgroundImage: past
                ? "linear-gradient(rgba(60,14,10,0.72), rgba(60,14,10,0) 28%, rgba(110,24,16,0) 38%, rgba(120,24,16,0.95) 80%)"
                : "linear-gradient(rgba(6,32,19,0.7), rgba(6,32,19,0) 28%, rgba(6,32,19,0) 40%, rgba(6,32,19,0.9) 82%)" }) as any]} />
              <View style={s.heroTop}>
                <Text style={s.heroName} numberOfLines={2} accessibilityRole="header">{item.name}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={({ focused }: any) => [s.close, ringRound(focused)]}>
                  <Text style={s.closeText}>✕</Text>
                </Pressable>
              </View>
              <View style={s.heroText} accessibilityLiveRegion="polite">
                <Text style={[s.left, title.length > 11 && { fontSize: 50, lineHeight: 54, letterSpacing: -1.7 }]}>{title}</Text>
                <View style={s.lineRow}>
                  <Text style={s.line}>{line}</Text>
                  {!frozen && (
                    <Pressable accessibilityRole="button" accessibilityLabel="Change the date" onPress={() => setView("date")} style={({ focused }: any) => [s.change, ring(focused)]}>
                      <Text style={s.changeText}>Change</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            </View>

            {many && (
              <View style={s.counter}>
                <Text style={s.counterLabel} accessibilityLiveRegion="polite">{`${count} ${unit} left`}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel={`One ${unit.replace(/s$/, "")} less`} disabled={busy} onPress={() => onCount(Math.max(0, count - 1))}
                  style={({ focused }: any) => [s.step, ringRound(focused)]}><Text style={s.stepText}>−</Text></Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={`One ${unit.replace(/s$/, "")} more`} disabled={busy} onPress={() => onCount(Math.min(99, count + 1))}
                  style={({ focused }: any) => [s.step, ringRound(focused)]}><Text style={s.stepText}>+</Text></Pressable>
              </View>
            )}

            {asking ? (
              <>
                <View style={s.ask}>
                  <Text style={s.askTitle}>{ask}</Text>
                  <Text style={s.askNote}>{askNote}</Text>
                </View>
                {unsafe ? main("Threw it away", "binned", "binned", "dark") : main(finish, "finished", "finished", "green")}
                <View style={s.three}>
                  {unsafe && small(finish, "finished", "finished", "leaf")}
                  {small("Still have it", "have", "still_have", "leaf")}
                  {!unsafe && small("Threw it away", "binned", "binned", "grey")}
                </View>
              </>
            ) : (
              <>
                {main(finish, "finished", "finished", "green")}
                <View style={s.three}>
                  {frozen
                    ? <>
                        {item.frozen_today && small("Frozen", "froze", "unfroze", "iceOn", true, "Tap again if you didn't freeze it")}
                        {small("Took it out", "out", "took_out", "leaf")}
                      </>
                    : <>
                        {opened ? small("Opened", "opened", "unopened", "leafOn", true, "Tap again if it isn't open") : small("Opened it", "opened", "opened", "leaf")}
                        {small("Froze it", "froze", "froze", "ice")}
                      </>}
                  {small("Threw away", "binned", "binned", "grey")}
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel={`Cook with the ${item.name.toLowerCase()}`} accessibilityHint="Shows dishes that use it first"
                  onPress={onCook} style={({ focused }: any) => [s.meal, ring(focused)]}>
                  <Image source={cookPhoto(item.name)} style={s.fillImg} resizeMode="cover" accessibilityIgnoresInvertColors />
                  <View style={[StyleSheet.absoluteFill, web({ backgroundImage: "linear-gradient(rgba(6,20,13,0.82), rgba(6,20,13,0.1) 55%)" }) as any]} />
                  <View style={s.mealText}>
                    <Text style={s.mealTitle}>Cook with this</Text>
                    <Text style={s.mealSub}>Dishes that use it first</Text>
                  </View>
                </Pressable>
              </>
            )}
          </>
        )}

        {view === "date" && (
          <>
            <View style={s.subHead}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Back to ${item.name}`} onPress={() => { setView("main"); setPicked(null); }}
                style={({ focused }: any) => [s.back, ringRound(focused)]}>
                <Text style={s.backText}>‹</Text>
              </Pressable>
              {hero ? <Image source={hero} style={s.subPic} resizeMode="cover" /> : <View style={[s.subPic, { backgroundColor: "#E4F4EA" }]} />}
              <View style={{ flex: 1 }}>
                <Text style={s.subFood} numberOfLines={1}>{item.name}</Text>
                <Text style={s.subTitle} accessibilityRole="header">Use by</Text>
              </View>
            </View>
            <Calendar marked={item.use_by ?? null} past={past && !item.from_label} selected={picked} onPick={setPicked} />
            <Text style={s.hint}>Tap the date printed on the pack, then Save.</Text>
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: !picked || busy }} disabled={!picked || busy}
              onPress={() => { if (picked) { onDate(picked); setPicked(null); setView("main"); } }}
              style={({ focused }: any) => [s.save, !picked && s.saveOff, ringRound(focused)]}>
              <Text style={[s.saveText, !picked && { color: "#56645C" }]}>Save</Text>
            </Pressable>
          </>
        )}
      </ScrollView>
    </View>
  );
}

// A finished dish, never raw ingredients (Martin, 22 Nov): the two kinds that
// only have an ingredients photo show a real plate instead.
const RAW = [dishPhoto("spinach"), dishPhoto("vegetables")];
const cookPhoto = (name: string) => { const p = dishPhoto(name); return RAW.includes(p) ? (p === RAW[0] ? MOOD.quick : MOOD.any) : p; };

const s = StyleSheet.create({
  fillImg: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  sheet: { backgroundColor: "#FFFFFF", borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: "hidden",
    width: "100%", maxWidth: 620, alignSelf: "center", maxHeight: "92%" as any },
  hero: { borderRadius: 26, overflow: "hidden", backgroundColor: "#0B4A30", justifyContent: "space-between" },
  heroTop: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: space(3), paddingTop: 14, paddingRight: 14, paddingLeft: 20 },
  heroName: { flex: 1, fontFamily: font.bodyBold, fontSize: 20, lineHeight: 24, color: "#FFFFFF", paddingTop: 10 },
  close: { width: 44, height: 44, borderRadius: radius.btn, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  closeText: { fontFamily: font.bodyBold, fontSize: 16, color: color.text },
  heroText: { paddingLeft: 20, paddingRight: 18, paddingBottom: 8 },
  left: { fontFamily: font.display, fontSize: 62, lineHeight: 64, letterSpacing: -2.4, color: "#FFFFFF" },
  lineRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space(3), minHeight: 44 },
  line: { flex: 1, fontFamily: font.body, fontSize: 16, lineHeight: 20, color: "#FFFFFF" },
  change: { minHeight: 44, justifyContent: "center" },
  changeText: { fontFamily: font.bodyBold, fontSize: 16, color: "#FFFFFF", textDecorationLine: "underline" },
  counter: { flexDirection: "row", alignItems: "center", gap: space(2), height: 56, borderRadius: radius.btn, backgroundColor: "#F3F8F5", paddingLeft: 20, paddingRight: 6 },
  counterLabel: { flex: 1, fontFamily: font.bodyBold, fontSize: 17, color: color.text },
  step: { width: 44, height: 44, borderRadius: radius.btn, backgroundColor: "#DCEFE3", alignItems: "center", justifyContent: "center" },
  stepText: { fontFamily: font.bodyBold, fontSize: 22, lineHeight: 26, color: "#0F5C36" },
  main: { height: 64, borderRadius: radius.btn, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  mainText: { fontFamily: font.bodyBold, fontSize: 19 },
  three: { flexDirection: "row", gap: 10 },
  small: { flex: 1, height: 96, borderRadius: radius.m, alignItems: "center", justifyContent: "center", gap: 9, paddingHorizontal: 2 },
  smallText: { fontFamily: font.bodyBold, fontSize: 16 },
  ask: { minHeight: 72, justifyContent: "center", paddingHorizontal: 6 },
  askTitle: { fontFamily: font.display, fontSize: 25, lineHeight: 29, letterSpacing: -0.4, color: color.text },
  askNote: { fontFamily: font.body, fontSize: 16, lineHeight: 21, color: "#3E4B44", marginTop: 4 },
  meal: { height: 230, marginTop: 20, borderRadius: 28, overflow: "hidden", backgroundColor: "#12201A" },
  mealText: { paddingHorizontal: 20, paddingTop: 16 },
  mealTitle: { fontFamily: font.bodyBold, fontSize: 19, lineHeight: 23, color: "#FFFFFF" },
  mealSub: { fontFamily: font.body, fontSize: 14, lineHeight: 20, color: "#FFFFFF" },
  subHead: { flexDirection: "row", alignItems: "center", gap: space(2.5), marginLeft: -space(2) },
  back: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  backText: { fontFamily: font.bodyBold, fontSize: 26, lineHeight: 28, color: color.text, marginTop: -3 },
  subPic: { width: 44, height: 44, borderRadius: 12 },
  subFood: { fontFamily: font.bodyBold, fontSize: 12, color: "#56645C" },
  subTitle: { fontFamily: font.display, fontSize: 20, color: color.text, letterSpacing: -0.3 },
  hint: { fontFamily: font.body, fontSize: 15, color: "#56645C", textAlign: "center" },
  save: { height: 56, borderRadius: radius.btn, backgroundColor: "#0F5C36", alignItems: "center", justifyContent: "center" },
  saveOff: { backgroundColor: "#E4EAE6" },
  saveText: { fontFamily: font.bodyBold, fontSize: 16, color: "#FFFFFF" },
});
