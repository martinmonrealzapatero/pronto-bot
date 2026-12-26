// A food's details (Martin's pick W4, 15 Dec): a photo of the food, then two
// rows, Use by and Status, each opening its own small screen; one big
// "Cook with it" photo; "Ask Pronto" and "Finished" side by side. Greens only, red only for a
// date that has passed. Canvas "Tavola app redesign", row "Food details W4".
import { track } from "./track";
import { useEffect, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Change, Item } from "./api";
import { Calendar } from "./Calendar";
import { photoFor as dishPhoto } from "./dishes";
import { photoFor, SECTION } from "./kitchen";
import { spot } from "./food";
import { ring, ringRound } from "./ui";
import { color, font, space, web } from "./theme";

const fmt = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
const CHAT = require("../../assets/tabs/pronto.png");
const PLACE: Record<string, string> = { freezer: "In the freezer", counter: "On the counter", pantry: "In the cupboard" };
const WORD: Record<string, string> = { full: "Not opened", partly: "Opened", low: "Running low", may_have: "Not sure" };

type Status = { label: string; hint: string; change: Change | null; on: boolean; gone?: boolean; icon: string };

export function FoodSheet({ item, busy, onClose, onDate, onChange, onCount, onCook, onAsk }: {
  item: Item; busy: boolean;
  onClose: () => void;
  onDate: (day: string) => void;
  onChange: (what: Change) => void;
  onCount: (n: number) => void;
  onCook: () => void;
  onAsk: () => void;
}) {
  const [view, setView] = useState<"main" | "date" | "status">("main");
  // Pilot measurement: the sheet opened, and the date or status question seen.
  useEffect(() => { track("feature_used", { feature: "food_sheet_opened" }); }, [item.id]);
  useEffect(() => {
    if (view === "date") track("kitchen_prompt_viewed", { channel: "sheet", topic: "date", item: item.id });
    if (view === "status") track("kitchen_prompt_viewed", { channel: "sheet", topic: "stock", item: item.id });
  }, [view]);
  const [picked, setPicked] = useState<string | null>(null);
  const frozen = item.storage === "freezer";
  const past = item.days_left !== null && item.days_left < 0;
  const estimate = !item.from_label;
  const many = item.units != null || item.packs > 1;
  const count = item.units ?? item.packs;
  const unit = item.units != null ? (item.group === "eggs" ? (count === 1 ? "egg" : "eggs") : (count === 1 ? "piece" : "pieces")) : (count === 1 ? "pack" : "packs");
  const finish = item.units == null && item.packs > 1 ? "Finished one" : "Finished";
  const statusWord = frozen ? "Frozen" : WORD[item.status] ?? "In your kitchen";
  const hero = photoFor(item, "m") ?? SECTION[spot(item)]?.hero ?? null;

  // The choices, current one ticked. Only the changes that make sense for this food.
  const keep: Status[] = frozen ? [
    { label: "Frozen", hint: "Lasts months", change: null, on: true, icon: "❄" },
    { label: "Took it out", hint: "Thawing in the fridge", change: "took_out", on: false, icon: "↗" },
  ] : [
    { label: "Not opened", hint: "As bought", change: null, on: item.status === "full", icon: "▢" },
    { label: "Opened", hint: "Keeps less long", change: item.status === "full" ? "opened" : null, on: item.status === "partly", icon: "◫" },
    { label: "Running low", hint: "Almost done", change: item.status !== "low" ? "low" : null, on: item.status === "low", icon: "▁" },
    { label: "Froze it", hint: "Lasts months", change: "froze", on: false, icon: "❄" },
  ];
  // "Not sure" foods (past date, Pronto unsure): say plainly it's still here.
  if (!frozen && (past || item.belief !== "sure")) keep.unshift({ label: "Still have it", hint: "It's still in my kitchen", change: "still_have", on: false, icon: "✓" });
  const goneList: Status[] = [
    { label: "Finished", hint: "Ate it all", change: "finished", on: false, gone: true, icon: "✓" },
    { label: "Threw it away", hint: "Went off", change: "binned", on: false, gone: true, icon: "🗑" },
  ];

  const header = (title: string) => (
    <View style={s.subHead}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Back to ${item.name}`} onPress={() => { setView("main"); setPicked(null); }}
        style={({ focused }: any) => [s.back, ringRound(focused)]}>
        <Text style={s.backText}>‹</Text>
      </Pressable>
      {hero ? <Image source={hero} style={s.subPic} resizeMode="cover" /> : <View style={[s.subPic, { backgroundColor: "#E4F4EA" }]} />}
      <View style={{ flex: 1 }}>
        <Text style={s.subFood} numberOfLines={1}>{item.name}</Text>
        <Text style={s.subTitle} accessibilityRole="header">{title}</Text>
      </View>
    </View>
  );

  const row = (label: string, value: string, note: string | null, red: boolean, onPress: () => void, icon: string) => (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value}${note ? `, ${note}` : ""}`} onPress={onPress}
      style={({ pressed, focused }: any) => [s.row, pressed && { backgroundColor: "#F3F8F5" }, ring(focused)]}>
      <View style={s.rowIcon}><Text style={s.rowIconText}>{icon}</Text></View>
      <Text style={s.rowLabel}>{label}</Text>
      <View style={{ alignItems: "flex-end" }}>
        <Text style={s.rowValue}>{value}</Text>
        {!!note && <Text style={[s.rowNote, red && { color: color.today }]}>{note}</Text>}
      </View>
      <Text style={s.chev}>›</Text>
    </Pressable>
  );

  return (
    <View style={[s.sheet, web({ boxShadow: "0 -8px 30px rgba(0,0,0,0.12)" })]} accessibilityViewIsModal>
      <View style={s.grab} importantForAccessibility="no" />
      <ScrollView contentContainerStyle={{ gap: space(4), paddingBottom: space(6) }} showsVerticalScrollIndicator={false}>
        {view === "main" && (
          <>
            <View style={s.hero}>
              {hero && <Image source={hero} style={s.fillImg} resizeMode="cover" accessibilityIgnoresInvertColors />}
              <View style={[StyleSheet.absoluteFill, web({ backgroundImage: "linear-gradient(rgba(0,0,0,0) 35%, rgba(6,32,19,0.82))" }) as any]} />
              <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={({ focused }: any) => [s.close, ringRound(focused)]}>
                <Text style={s.closeText}>✕</Text>
              </Pressable>
              <View style={s.heroText}>
                <Text style={s.heroName} accessibilityRole="header">{item.name}</Text>
                <Text style={s.heroPlace}>{PLACE[item.storage] ?? "In the fridge"}</Text>
              </View>
            </View>
            <View>
              {frozen
                ? row("Frozen", item.frozen ? `since ${fmt(item.frozen)}` : "yes", null, false, () => setView("status"), "❄")
                : item.use_by
                  ? row("Use by", fmt(item.use_by), past ? (estimate ? "Past · estimate" : "Past its date") : estimate ? (item.typed ? "estimate · you added it" : "estimate") : "from the pack", past, () => setView("date"), "▦")
                  : row("Use by", "Keeps long", null, false, () => setView("date"), "▦")}
              {row("Status", `${statusWord} · ${count} ${unit}`, null, false, () => setView("status"), "✓")}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={`Cook with the ${item.name.toLowerCase()}`} accessibilityHint="Shows dishes that use it first"
              onPress={onCook} style={({ focused }: any) => [s.meal, ring(focused)]}>
              <Image source={dishPhoto(item.name)} style={s.fillImg} resizeMode="cover" accessibilityIgnoresInvertColors />
              <View style={[StyleSheet.absoluteFill, web({ backgroundImage: "linear-gradient(rgba(8,40,24,0) 35%, rgba(8,40,24,0.85))" }) as any]} />
              <View style={s.mealText}>
                <Text style={s.mealTitle}>Cook with it</Text>
                <Text style={s.mealSub}>Dishes that use the {item.name.toLowerCase()} first</Text>
              </View>
            </Pressable>
          </>
        )}

        {view === "date" && (
          <>
            {header("Use by")}
            <Calendar marked={item.use_by ?? null} past={past && estimate} selected={picked} onPick={setPicked} />
            <Text style={s.hint}>Tap the date printed on the pack, then Save.</Text>
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: !picked || busy }} disabled={!picked || busy}
              onPress={() => { if (picked) { onDate(picked); setPicked(null); setView("main"); } }}
              style={({ focused }: any) => [s.save, !picked && s.saveOff, ringRound(focused)]}>
              <Text style={[s.saveText, !picked && { color: "#9AA69F" }]}>Save</Text>
            </Pressable>
          </>
        )}

        {view === "status" && (
          <>
            {header("Status")}
            {/* How many are left, only when there's more than one to count (Martin, 15 Dec). */}
            {many && (
              <View style={s.counter}>
                <View style={{ flex: 1 }}>
                  <Text style={s.counterLabel}>{`${unit.toUpperCase()} LEFT`}</Text>
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel={`One ${unit.replace(/s$/, "")} less`} disabled={busy} onPress={() => onCount(Math.max(0, count - 1))}
                  style={({ focused }: any) => [s.step, ringRound(focused)]}><Text style={s.stepText}>−</Text></Pressable>
                <Text style={s.count} accessibilityLiveRegion="polite">{count}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel={`One ${unit.replace(/s$/, "")} more`} disabled={busy} onPress={() => onCount(Math.min(99, count + 1))}
                  style={({ focused }: any) => [s.step, { backgroundColor: "#FFFFFF" }, ringRound(focused)]}><Text style={[s.stepText, { color: "#0B4A30" }]}>+</Text></Pressable>
              </View>
            )}
            <Text style={s.group}>STILL IN YOUR KITCHEN</Text>
            <View style={s.list}>
              {keep.map((o) => (
                <Pressable key={o.label} accessibilityRole="button" accessibilityState={{ selected: o.on, disabled: !o.change || busy }}
                  disabled={!o.change || busy} onPress={() => o.change && onChange(o.change)}
                  style={({ pressed, focused }: any) => [s.opt, pressed && { backgroundColor: "#E9F3EC" }, ring(focused)]}>
                  <View style={s.optIcon}><Text style={s.optIconText}>{o.icon}</Text></View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.optLabel}>{o.label}</Text>
                    <Text style={s.optHint}>{o.hint}</Text>
                  </View>
                  <View style={[s.tick, o.on && s.tickOn]}>{o.on && <Text style={s.tickText}>✓</Text>}</View>
                </Pressable>
              ))}
            </View>
            <Text style={[s.group, { color: "#56645C" }]}>GONE</Text>
            <View style={[s.list, { backgroundColor: "#F5F6F5" }]}>
              {goneList.map((o) => (
                <Pressable key={o.label} accessibilityRole="button" disabled={busy} onPress={() => o.change && onChange(o.change)}
                  style={({ pressed, focused }: any) => [s.opt, pressed && { backgroundColor: "#ECEEEC" }, ring(focused)]}>
                  <View style={[s.optIcon, { backgroundColor: "#E6E9E7" }]}><Text style={[s.optIconText, { color: "#3E4B44" }]}>{o.icon}</Text></View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.optLabel}>{o.label}</Text>
                    <Text style={s.optHint}>{o.hint}</Text>
                  </View>
                </Pressable>
              ))}
            </View>
            <Text style={s.hint}>Gone foods stay in "Recently gone" for a day, at the bottom of Kitchen.</Text>
          </>
        )}
      </ScrollView>
      {/* Always in view, whatever the phone's height (Martin, 26 Dec). One pack at a time, as in Status. */}
      {view === "main" && (
        <View style={s.foot}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Ask Pronto about the ${item.name.toLowerCase()}`} onPress={onAsk}
            style={({ pressed, focused }: any) => [s.footBtn, s.footAsk, web({ boxShadow: pressed ? "0 1px 2px rgba(11,74,48,0.18)" : "0 1px 2px rgba(11,74,48,0.16), 0 5px 14px rgba(11,74,48,0.16)" }), pressed && { backgroundColor: "#CBE6D5" }, ring(focused)]}>
            <Image source={CHAT} style={s.footIcon} tintColor="#0F5C36" accessibilityIgnoresInvertColors />
            <Text style={s.footAskText}>Ask Pronto</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`${finish}: ${item.name}`} accessibilityHint="Takes it off your list. You can undo it." accessibilityState={{ disabled: busy }} disabled={busy}
            onPress={() => onChange("finished")} style={({ pressed, focused }: any) => [s.footBtn, s.footDone, web({ boxShadow: pressed ? "0 1px 2px rgba(6,32,19,0.3)" : "0 1px 2px rgba(6,32,19,0.24), 0 5px 14px rgba(15,92,54,0.28)" }), (pressed || busy) && { opacity: 0.85 }, ring(focused)]}>
            <Text style={s.footDoneText}>{finish}</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  fillImg: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  sheet: { backgroundColor: "#FFFFFF", borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: space(4.5), paddingTop: space(2.5),
    width: "100%", maxWidth: 620, alignSelf: "center", maxHeight: "92%" as any, minHeight: "70%" as any },
  grab: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: "#D5DED9", marginBottom: space(3) },
  hero: { height: 210, borderRadius: 26, overflow: "hidden", backgroundColor: "#12201A", justifyContent: "flex-end" },
  close: { position: "absolute", top: 12, right: 12, width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(255,255,255,0.92)", alignItems: "center", justifyContent: "center" },
  closeText: { fontFamily: font.bodyBold, fontSize: 16, color: color.text },
  heroText: { padding: space(4.5) },
  heroName: { fontFamily: font.display, fontSize: 28, lineHeight: 32, color: "#FFFFFF", letterSpacing: -0.5 },
  heroPlace: { fontFamily: font.body, fontSize: 13, color: "#DCEFE3", marginTop: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: space(3), minHeight: 60, borderBottomWidth: 1, borderBottomColor: "#EEF2EF", paddingHorizontal: space(1) },
  rowIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: "#DCEFE3", alignItems: "center", justifyContent: "center" },
  rowIconText: { fontSize: 15, color: "#0F5C36", fontFamily: font.bodyBold },
  rowLabel: { flex: 1, fontFamily: font.body, fontSize: 15, color: "#3E4B44" },
  rowValue: { fontFamily: font.bodyBold, fontSize: 15, color: color.text },
  rowNote: { fontFamily: font.bodyBold, fontSize: 11, color: "#6B7871" },
  chev: { fontFamily: font.bodyBold, fontSize: 20, color: "#9AA69F", marginLeft: space(1) },
  meal: { minHeight: 170, flexGrow: 1, borderRadius: 24, overflow: "hidden", backgroundColor: "#12201A", justifyContent: "flex-end" },
  mealText: { padding: space(4.5) },
  mealTitle: { fontFamily: font.bodyBold, fontSize: 18, color: "#FFFFFF" },
  mealSub: { fontFamily: font.body, fontSize: 12, color: "#CDEBD8", marginTop: 2 },
  foot: { flexDirection: "row", gap: space(2.5), paddingTop: space(3), paddingBottom: space(5), backgroundColor: "#FFFFFF" },
  footBtn: { flex: 1, flexDirection: "row", gap: space(2), height: 54, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  footAsk: { backgroundColor: "#DCEFE3" },
  footIcon: { width: 20, height: 20 },
  footAskText: { fontFamily: font.bodyBold, fontSize: 16, color: "#0F5C36" },
  footDone: { backgroundColor: "#0F5C36" },
  footDoneText: { fontFamily: font.bodyBold, fontSize: 16, color: "#FFFFFF" },
  subHead: { flexDirection: "row", alignItems: "center", gap: space(2.5), marginLeft: -space(2.5) },
  back: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  backText: { fontFamily: font.bodyBold, fontSize: 26, lineHeight: 28, color: color.text, marginTop: -3 },
  subPic: { width: 44, height: 44, borderRadius: 12 },
  subFood: { fontFamily: font.bodyBold, fontSize: 12, color: "#56645C" },
  subTitle: { fontFamily: font.display, fontSize: 20, color: color.text, letterSpacing: -0.3 },
  hint: { fontFamily: font.body, fontSize: 13, color: "#56645C", textAlign: "center" },
  save: { height: 56, borderRadius: 28, backgroundColor: "#0F5C36", alignItems: "center", justifyContent: "center" },
  saveOff: { backgroundColor: "#E4EAE6" },
  saveText: { fontFamily: font.bodyBold, fontSize: 16, color: "#FFFFFF" },
  counter: { flexDirection: "row", alignItems: "center", gap: space(2.5), borderRadius: 22, backgroundColor: "#0F5C36", paddingVertical: space(2.5), paddingLeft: space(4.5), paddingRight: space(2.5) },
  counterLabel: { fontFamily: font.bodyBold, fontSize: 12, color: "#BFE3CC", letterSpacing: 0.5 },
  step: { width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(255,255,255,0.16)", alignItems: "center", justifyContent: "center" },
  stepText: { fontFamily: font.bodyBold, fontSize: 22, color: "#FFFFFF" },
  count: { minWidth: 36, textAlign: "center", fontFamily: font.display, fontSize: 28, color: "#FFFFFF" },
  group: { fontFamily: font.bodyBold, fontSize: 12, letterSpacing: 0.5, color: "#2E6B4A", marginBottom: -space(2), marginLeft: space(1) },
  list: { borderRadius: 22, backgroundColor: "#F3F8F5", paddingVertical: space(1) },
  opt: { flexDirection: "row", alignItems: "center", gap: space(3), minHeight: 62, paddingHorizontal: space(3.5), borderRadius: 18 },
  optIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: "#DCEFE3", alignItems: "center", justifyContent: "center" },
  optIconText: { fontSize: 15, color: "#0F5C36", fontFamily: font.bodyBold },
  optLabel: { fontFamily: font.bodyBold, fontSize: 15, color: color.text },
  optHint: { fontFamily: font.body, fontSize: 12, color: "#56645C" },
  tick: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: "#C9D3CD", alignItems: "center", justifyContent: "center" },
  tickOn: { backgroundColor: color.mint, borderColor: color.mint },
  tickText: { color: "#FFFFFF", fontFamily: font.bodyBold, fontSize: 13 },
});
