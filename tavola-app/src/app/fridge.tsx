// Fridge: your food, laid out like a real fridge. The freezer on top, the
// shelves, the fruit and veg drawer and the door, then the counter and the
// cupboard. Each food is a square: tap it for its date and what's left, or
// tap ✕ when it's finished. Pronto does the change in code, at once, and its
// reply (with Undo) shows at the top.
import { useCallback, useEffect, useState } from "react";
import { Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Change, Item } from "../lib/api";
import { useFeed } from "../lib/feed";
import { amount, emoji, Spot, spot, SPOTS } from "../lib/food";
import { Action, Busy, Message, T, styles } from "../lib/ui";
import { color, font, size, space, urgency } from "../lib/theme";

// What can be said about a food, depending on where it is and its date.
function choices(i: Item): [string, Change][] {
  if (i.storage === "freezer") return [["Took it out", "took_out"], ["Finished", "finished"], ["Threw it away", "binned"]];
  if (i.days_left !== null && i.days_left < 0) return [["Finished", "finished"], ["Threw it away", "binned"], ["Still have it", "still_have"]];
  const out: [string, Change][] = [["Finished", "finished"]];
  if (i.status === "full") out.push(["Opened it", "opened"]);
  if (i.status !== "low") out.push(["Running low", "low"]);
  out.push(["Froze it", "froze"], ["Threw it away", "binned"]);
  return out;
}

const day = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));

// The short date line under a square: few characters, colour for how soon.
function chip(i: Item): { text: string; tone: string } {
  if (i.storage === "freezer") return { text: "frozen", tone: color.ice };
  if (i.days_left === null) return { text: "", tone: color.stem };
  if (i.days_left < 0) return { text: "check", tone: color.passata };
  if (i.days_left === 0) return { text: "today", tone: color.passata };
  if (i.days_left === 1) return { text: "tomorrow", tone: color.passata };
  return { text: `${i.days_left} days`, tone: i.days_left <= 3 ? color.amber : color.herb };
}

function Square({ item, onOpen, onDone, busy }: { item: Item; onOpen: () => void; onDone: () => void; busy: boolean }) {
  const c = chip(item);
  const u = item.storage === "freezer" ? "frozen" : urgency(item.days_left).label;
  return (
    <View style={s.square}>
      <Pressable
        accessibilityRole="button" accessibilityLabel={`${item.name}${u ? `, ${u}` : ""}`} accessibilityHint="Shows its date and what's left"
        onPress={onOpen} style={({ pressed }) => [s.squareBody, pressed && { opacity: 0.7 }, c.tone === color.passata && { borderColor: color.passata }]}
      >
        <Text style={s.emoji} importantForAccessibility="no">{emoji(item)}</Text>
        <Text style={s.name} numberOfLines={2}>{item.name}</Text>
        {!!c.text && <Text style={[s.chip, { color: c.tone }]}>{c.text}</Text>}
        {item.packs > 1 && <Text style={s.packs} importantForAccessibility="no">×{item.packs}</Text>}
      </Pressable>
      <Pressable
        accessibilityRole="button" accessibilityLabel={`${item.name} is finished`} disabled={busy}
        onPress={onDone} hitSlop={8} style={({ pressed }) => [s.done, pressed && { backgroundColor: color.basil }]}
      >
        {({ pressed }) => <Text style={[s.doneText, pressed && { color: color.shelf }]}>✕</Text>}
      </Pressable>
    </View>
  );
}

export default function Fridge() {
  const feed = useFeed();
  const [open, setOpen] = useState<Item | null>(null);
  const [since, setSince] = useState<number | null>(null);
  const items = feed.kitchen;

  const load = useCallback(() => feed.loadKitchen().catch(() => {}), []);
  useEffect(() => void load(), [load]);

  async function change(item: Item, what: Change) {
    if (since === null) setSince(feed.items.length ? feed.items[feed.items.length - 1].id : 0);
    setOpen(null);
    await feed.change(item, what).catch(() => {});
  }

  // Pronto's latest answer to something changed here (with Undo when it applies).
  const answer = since === null ? undefined : feed.items.filter((m) => m.id > since).slice(-1)[0];
  const all = items ?? [];
  const past = all.filter((i) => i.storage !== "freezer" && i.days_left !== null && i.days_left < 0);
  const pastIds = new Set(past.map((i) => i.id));
  // Foods to check sit in their own row at the top, not on the shelves.
  const at = (where: Spot) => all.filter((i) => spot(i) === where && !pastIds.has(i.id));
  const squares = (list: Item[]) => (
    <View style={s.grid}>
      {list.map((i) => <Square key={i.id} item={i} busy={!!feed.busy} onOpen={() => setOpen(i)} onDone={() => change(i, "finished")} />)}
    </View>
  );
  const freezer = at("freezer"), counter = at("counter"), pantry = at("pantry");
  const inFridge = SPOTS.filter((sp) => at(sp.key).length > 0);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView style={styles.page} contentContainerStyle={[styles.column, { paddingTop: space(14) }]}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}>
        <T kind="hero">Your fridge</T>
        {all.length > 0 && (
          <T kind="small" style={{ marginTop: space(2) }}>Tap a food for its date and what's left. Tap ✕ when it's finished.</T>
        )}
        {feed.busy ? <Busy label={feed.busy} /> : null}
        {!!feed.error && <T style={{ color: color.passata, marginTop: space(3) }}>{feed.error}</T>}

        {items !== null && all.length === 0 && (
          <View style={[s.fridge, { marginTop: space(6), alignItems: "center", paddingVertical: space(12), gap: space(4) }]}>
            <Text style={{ fontSize: 44 }} importantForAccessibility="no">🧊</Text>
            <T style={{ textAlign: "center" }}>Your fridge is empty for now. Add a receipt and Pronto fills it in for you.</T>
            <Action kind="strong" label="Add a receipt" onPress={() => router.navigate("/receipt")} />
          </View>
        )}

        {past.length > 0 && (
          <View style={{ marginTop: space(6), gap: space(2) }}>
            <T kind="heading">Check these first</T>
            <T kind="small">Their date on your list has passed. Dates are estimates unless they came from the label, so check the pack. When in doubt, throw it out.</T>
            {squares(past)}
          </View>
        )}

        {freezer.length > 0 && (
          <View style={[s.freezer, { marginTop: space(6) }]} accessibilityLabel="Freezer">
            <Text style={[s.place, { color: color.ice }]}>Freezer</Text>
            {squares(freezer)}
          </View>
        )}

        {inFridge.length > 0 && (
          <View style={[s.fridge, { marginTop: freezer.length ? space(2) : space(6) }]} accessibilityLabel="Fridge">
            {inFridge.map((sp, n) => (
              <View key={sp.key} style={[sp.key === "drawer" ? s.drawer : sp.key === "door" ? s.door : s.shelf, n === inFridge.length - 1 && sp.key !== "drawer" && sp.key !== "door" && { borderBottomWidth: 0 }]}>
                <Text style={s.place}>{sp.label}</Text>
                {squares(at(sp.key))}
              </View>
            ))}
          </View>
        )}

        {counter.length > 0 && (
          <View style={[s.cupboard, { marginTop: space(6) }]} accessibilityLabel="On the counter">
            <Text style={s.place}>On the counter</Text>
            {squares(counter)}
          </View>
        )}
        {pantry.length > 0 && (
          <View style={[s.cupboard, { marginTop: space(4) }]} accessibilityLabel="Cupboard">
            <Text style={s.place}>Cupboard</Text>
            {squares(pantry)}
          </View>
        )}
      </ScrollView>

      {/* Pronto's reply to the last change, with Undo, kept in view above the tabs. */}
      {answer && !open && (
        <View style={s.toast} accessibilityLiveRegion="polite">
          <View style={{ flex: 1 }}>
            <Message item={answer} busy={!!feed.busy} onTap={(b) => feed.tap(answer, b).then(load).catch(() => {})} />
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Hide" onPress={() => setSince(null)} hitSlop={10} style={{ padding: space(2) }}>
            <Text style={s.doneText}>✕</Text>
          </Pressable>
        </View>
      )}

      <Modal visible={!!open} transparent animationType="slide" onRequestClose={() => setOpen(null)}>
        <Pressable style={s.scrim} onPress={() => setOpen(null)} accessibilityLabel="Close" />
        {open && (
          <View style={s.sheet} accessibilityViewIsModal>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space(4) }}>
              <Text style={{ fontSize: 48 }} importantForAccessibility="no">{emoji(open)}</Text>
              <View style={{ flex: 1 }}>
                <T kind="title">{open.name}</T>
                <T kind="small">{({ freezer: "In the freezer", counter: "On the counter", pantry: "In the cupboard" } as Record<string, string>)[open.storage] ?? "In the fridge"}</T>
              </View>
            </View>
            <View style={{ gap: space(1), marginTop: space(4) }}>
              {open.storage === "freezer" ? (
                <T>{open.frozen ? `Frozen since ${day(open.frozen)}` : "Frozen"}</T>
              ) : open.use_by && open.days_left !== null ? (
                <T>
                  Use by {day(open.use_by)}
                  <Text style={{ color: urgency(open.days_left).tone, fontFamily: font.bodyBold }}> · {urgency(open.days_left).label}</Text>
                </T>
              ) : (
                <T>Keeps for a long time.</T>
              )}
              {open.storage !== "freezer" && open.use_by && open.days_left !== null && (
                <T kind="small">{open.from_label ? "Date from the label." : "Pronto's estimate. The date on the pack comes first."}</T>
              )}
              <T style={{ marginTop: space(2) }}>What's left: {amount(open)}</T>
            </View>
            <View style={s.actions}>
              {choices(open).map(([label, what]) => (
                <Action key={what} label={label} disabled={!!feed.busy} onPress={() => change(open, what)} />
              ))}
            </View>
            <View style={{ marginTop: space(3) }}>
              <Action kind="quiet" label="Close" onPress={() => setOpen(null)} />
            </View>
          </View>
        )}
      </Modal>
    </View>
  );
}

const SQUARE = 84;
const s = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space(2) },
  square: { width: SQUARE, paddingTop: 6, paddingRight: 6 },
  squareBody: {
    height: SQUARE + 12, borderRadius: 14, backgroundColor: color.shelf, borderWidth: 1.5, borderColor: color.line,
    alignItems: "center", justifyContent: "center", paddingHorizontal: 4, gap: 2,
  },
  emoji: { fontSize: 30, lineHeight: 36 },
  name: { fontFamily: font.body, fontSize: size.xs, lineHeight: 15, color: color.basil, textAlign: "center" },
  chip: { fontFamily: font.bodyBold, fontSize: 12, lineHeight: 14 },
  packs: { position: "absolute", left: 6, top: 4, fontFamily: font.bodyBold, fontSize: 11, color: color.stem },
  done: {
    position: "absolute", top: 0, right: 0, width: 24, height: 24, borderRadius: 12, backgroundColor: color.shelf,
    borderWidth: 1.5, borderColor: color.basil, alignItems: "center", justifyContent: "center",
  },
  doneText: { fontFamily: font.bodyBold, fontSize: 12, lineHeight: 14, color: color.basil },
  place: { fontFamily: font.bodyBold, fontSize: size.xs, color: color.stem, marginBottom: space(2) },
  // The fridge itself: a white cabinet with glass shelves.
  fridge: {
    backgroundColor: "#FAFCFC", borderRadius: 22, borderWidth: 2, borderColor: color.line, padding: space(3), gap: 0,
  },
  shelf: { paddingVertical: space(3), borderBottomWidth: 3, borderBottomColor: "#E6EEF0" },
  drawer: { marginTop: space(3), padding: space(3), borderRadius: 14, backgroundColor: "#EEF5F1", borderWidth: 1, borderColor: color.line },
  door: { marginTop: space(3), padding: space(3), borderRadius: 14, backgroundColor: color.frost, borderWidth: 1, borderStyle: "dashed", borderColor: color.line },
  freezer: { backgroundColor: "#EAF2F7", borderRadius: 22, borderWidth: 2, borderColor: "#C9DCE8", padding: space(3) },
  cupboard: { backgroundColor: color.shelf, borderRadius: 14, borderWidth: 1, borderColor: color.line, padding: space(3) },
  toast: {
    position: "absolute", left: space(3), right: space(3), bottom: space(3), maxWidth: 540, alignSelf: "center",
    flexDirection: "row", alignItems: "flex-start", backgroundColor: color.shelf, borderRadius: 16, borderWidth: 1.5,
    borderColor: color.basil, paddingHorizontal: space(4), shadowColor: "#000", shadowOpacity: 0.12, shadowRadius: 12, elevation: 4,
  },
  scrim: { flex: 1, backgroundColor: "rgba(28,43,39,0.35)" },
  sheet: {
    backgroundColor: color.shelf, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: space(6), paddingBottom: space(10),
    width: "100%", maxWidth: 560, alignSelf: "center",
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space(2), marginTop: space(5) },
});
