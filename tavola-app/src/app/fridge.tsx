// Fridge: your food, laid out like a real fridge seen at night with the door
// open. The freezer on top, glass shelves, the fruit and veg drawer and the
// door, then the counter and the cupboard. Each food is a frosted square: tap
// it for its date and what's left, or tap ✕ when it's finished. Pronto does
// the change in code, at once, and its reply (with Undo) floats above the tabs.
import { useCallback, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Image, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { call, Change, Item } from "../lib/api";
import { useFeed } from "../lib/feed";
import { amount, jumpTo, PLACES, Spot, spot, SPOTS } from "../lib/food";
import { FoodIcon } from "../lib/FoodIcon";
import { SwipeCheck, swipeCandidates } from "../lib/SwipeCheck";
import { Action, Badge, Busy, Chip, Message, T, styles, ring, ringRound } from "../lib/ui";
import { color, font, glow, radius, size, space, urgency } from "../lib/theme";

// What can be said about a food, depending on where it is and its date.
function choices(i: Item): [string, Change][] {
  if (i.storage === "freezer") return [["Took it out", "took_out"], ["Finished", "finished"], ["Threw it away", "binned"]];
  // Past its date, throwing it away is the likelier answer, so it comes first.
  if (i.days_left !== null && i.days_left < 0) return [["Threw it away", "binned"], ["Finished", "finished"], ["Still have it", "still_have"]];
  if (i.belief === "probably_gone" || i.belief === "unsure") return [["Finished", "finished"], ["Threw it away", "binned"], ["Still have it", "still_have"]];
  const out: [string, Change][] = [["Finished", "finished"]];
  if (i.status === "full") out.push(["Opened it", "opened"]);
  if (i.status !== "low") out.push(["Running low", "low"]);
  out.push(["Froze it", "froze"], ["Threw it away", "binned"]);
  return out;
}

const day = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));

// A date moved by n days (YYYY-MM-DD, calendar days, no time zone).
const shift = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

// The short date line under a square: few characters, colour for how soon.
function chip(i: Item): { text: string; tone: string } {
  if (i.storage === "freezer") return { text: "frozen", tone: color.frozen };
  if (i.days_left !== null && i.days_left < 0) return { text: i.days_left === -1 ? "1 day past" : `${-i.days_left} days past`, tone: color.today };
  if (i.belief === "probably_gone" || i.belief === "unsure") return { text: "still there?", tone: color.soon };
  if (i.days_left === null) return { text: "", tone: color.muted };
  if (i.days_left === 0) return { text: "today", tone: color.today };
  if (i.days_left === 1) return { text: "tomorrow", tone: color.today };
  return { text: `${i.days_left} days`, tone: i.days_left <= 3 ? color.soon : color.fine };
}

// A long single word ("Mushrooms", "Mozzarella") gets a smaller size, so it
// is never split across two lines in the middle of the word.
function fit(name: string) {
  const longest = Math.max(...name.split(/\s+/).map((w) => w.length));
  if (name.length > 16) return { fontSize: 12, lineHeight: 14 };
  return longest >= 11 ? { fontSize: 12, lineHeight: 14 } : longest >= 9 ? { fontSize: 13, lineHeight: 16 } : null;
}

function Square({ item, onOpen }: { item: Item; onOpen: () => void }) {
  const c = chip(item);
  const u = item.storage === "freezer" ? "frozen" : urgency(item.days_left).label;
  const hot = c.tone === color.today;
  return (
    <View style={s.square}>
      <Pressable
        accessibilityRole="button" accessibilityLabel={`${item.name}${u ? `, ${u}` : ""}`} accessibilityHint="Mark it finished, or see its date and what's left"
        onPress={onOpen}
        style={({ pressed, focused }: any) => [s.squareBody, glow.panel, hot && s.hot, pressed && { opacity: 0.75, transform: [{ scale: 0.97 }] }, ringRound(focused)]}
      >
        <View style={s.icon}><FoodIcon item={item} px={34} /></View>
        <Text style={[s.name, fit(item.name)]} numberOfLines={2}>{item.name}</Text>
        {!!c.text && <Text style={[s.chip, { color: c.tone }]}>{c.text}</Text>}
        {item.packs > 1 && <Text style={s.packs} importantForAccessibility="no">×{item.packs}</Text>}
      </Pressable>
    </View>
  );
}

export default function Fridge() {
  const feed = useFeed();
  const [open, setOpen] = useState<Item | null>(null);
  // Editing the use-by date in the food card: the date being set, before Save.
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  // Changing how many are left: eggs one by one, foods bought in several packs by pack.
  const [counting, setCounting] = useState<number | null>(null);
  // Food search (Martin, 17 November): still here, or when it was finished.
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ id: string; name: string; here: boolean; storage: string; gone_on: string | null }[] | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const search = (q: string) => {
    setQuery(q);
    if (timer.current) clearTimeout(timer.current);
    if (q.trim().length < 2) { setFound(null); return; }
    timer.current = setTimeout(() => {
      call<{ found: typeof found }>("search", { q }).then((r) => setFound(r.found ?? [])).catch(() => setFound([]));
    }, 250);
  };
  const [since, setSince] = useState<number | null>(null);
  const [swiping, setSwiping] = useState<Item[] | null>(null);
  const items = feed.kitchen;

  // The one moment of motion: the fridge light comes on when you open it.
  const light = useRef(new Animated.Value(0)).current;
  useFocusEffect(useCallback(() => {
    feed.loadKitchen().catch(() => {});
    light.setValue(0);
    AccessibilityInfo.isReduceMotionEnabled().then((still) => {
      if (still) light.setValue(1);
      else Animated.timing(light, { toValue: 1, duration: 700, useNativeDriver: false }).start();
    }).catch(() => light.setValue(1));
  }, []));
  const load = useCallback(() => feed.loadKitchen().catch(() => {}), []);

  async function change(item: Item, what: Change) {
    if (since === null) setSince(feed.items.length ? feed.items[feed.items.length - 1].id : 0);
    setOpen(null);
    await feed.change(item, what).catch(() => {});
  }

  const answer = since === null ? undefined : feed.items.filter((m) => m.id > since).slice(-1)[0];
  const all = items ?? [];
  // Past its date, or Pronto thinks it's probably gone: checked first.
  // (A food you just said you still have stays in its place, marked "past date".)
  const past = all.filter((i) => i.storage !== "freezer" && i.belief !== "sure" && ((i.days_left !== null && i.days_left < 0) || i.belief === "probably_gone"));
  const unsure = all.filter((i) => i.belief === "unsure" && i.storage !== "freezer").length;
  const pastIds = new Set(past.map((i) => i.id));
  // "Use first": what goes off in the next 3 days, wherever it is, soonest
  // first (UI round 3: the top complaint was having to hunt for it).
  const soon = all.filter((i) => i.storage !== "freezer" && !pastIds.has(i.id) && i.days_left !== null && i.days_left >= 0 && i.days_left <= 3 && i.belief !== "probably_gone");
  const at = (where: Spot) => all.filter((i) => spot(i) === where && !pastIds.has(i.id));
  const byTomorrow = all.filter((i) => i.storage !== "freezer" && i.days_left !== null && i.days_left >= 0 && i.days_left <= 1).length;
  // Same food bought more than once: one square with the count, soonest first
  // (UI round 1: "Butter ×3 as three squares" and no order were the top complaints).
  const squares = (list: Item[]) => {
    const groups = new Map<string, Item[]>();
    for (const i of list) { const k = `${i.name.toLowerCase()}|${i.storage}`; groups.set(k, [...(groups.get(k) ?? []), i]); }
    const soonest = (xs: Item[]) => xs.slice().sort((a, b) => (a.days_left ?? 999) - (b.days_left ?? 999))[0];
    const tiles = [...groups.values()].map((xs) => ({ ...soonest(xs), packs: xs.reduce((n, x) => n + Math.max(1, x.packs ?? 1), 0) }))
      .sort((a, b) => (a.days_left ?? 999) - (b.days_left ?? 999));
    return (
      <View style={s.grid}>
        {tiles.map((i) => <Square key={i.id} item={i} onOpen={() => { setEditing(false); setCounting(null); setOpen(i); }} />)}
      </View>
    );
  };
  const freezer = at("freezer"), counter = at("counter"), pantry = at("pantry");
  const inFridge = SPOTS.filter((sp) => at(sp.key).length > 0);
  // Signposts (Martin, 17-18 November): one chip per section that has food,
  // in the order they appear, with how many foods are in it. Tap to jump there.
  const sections = [PLACES[0], ...SPOTS, PLACES[1], PLACES[2]].filter((sp) => at(sp.key).length > 0);

  return (
    <View style={{ flex: 1, backgroundColor: color.night }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={[styles.column, { paddingTop: space(14), paddingBottom: space(28) }]}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={color.mint} />}>
        <Badge label="Your fridge" />
        <T kind="hero" style={{ marginTop: space(3) }}>What you have</T>
        {all.length > 0 && (
          <T kind="small" style={{ marginTop: space(2) }}>Tap a food to mark it finished, or to see its date and what's left.</T>
        )}

        {all.length > 0 && (
          <View style={s.chips}>
            <Chip value={all.length} label={all.length === 1 ? "food" : "foods"} />
            {byTomorrow > 0 && <Chip value={byTomorrow} label="use by tomorrow" tone={color.today} />}
            {past.length > 0 && <Chip value={past.length} label="to check" tone={color.today} />}
          </View>
        )}
        {sections.length > 1 && (
          <View style={{ marginTop: space(4) }}>
            <Text style={s.jumpLabel}>Jump to</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space(2), paddingVertical: space(1) }}>
              {sections.map((sp) => (
                <Pressable key={sp.key} accessibilityRole="button" accessibilityLabel={`${sp.short}, ${at(sp.key).length} foods`}
                  accessibilityHint="Scrolls to that section" onPress={() => jumpTo(sp.key)}
                  style={({ pressed, focused }: any) => [s.jump, pressed && { opacity: 0.7 }, ringRound(focused)]}>
                  <Text style={[s.jumpText, sp.key === "freezer" && { color: color.frozen }]}>{sp.short}</Text>
                  <Text style={s.jumpCount}>{at(sp.key).length}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}

        <TextInput value={query} onChangeText={search} placeholder="Search a food" placeholderTextColor={color.muted}
          accessibilityLabel="Search a food" returnKeyType="search" autoCorrect={false}
          style={s.search} />
        {found !== null && (
          <View style={[s.check, { marginTop: space(3) }]} accessibilityLiveRegion="polite">
            {found.length === 0 ? (
              <View style={{ gap: space(3) }}>
                <T kind="small">{`No "${query.trim()}" in your kitchen, and not finished recently.`}</T>
                <Action kind="plain" label={`I have ${query.trim().toLowerCase()}: add it`} hint="Tells Pronto in the chat"
                  onPress={() => { const q = query.trim(); search(""); feed.say(`I also have ${q}`).catch(() => {}); router.navigate("/"); }} />
              </View>
            ) : found.map((f) => {
              const live = all.find((i) => i.id === f.id);
              const where = f.storage === "freezer" ? "in the freezer" : f.storage === "counter" ? "on the counter" : f.storage === "pantry" ? "in the cupboard" : "in the fridge";
              const when = f.gone_on ? new Date(`${f.gone_on}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "";
              return (
                <Pressable key={f.id} accessibilityRole={live ? "button" : undefined} disabled={!live}
                  onPress={() => { if (live) { setEditing(false); setCounting(null); setOpen(live); } }}
                  style={({ focused }: any) => [{ paddingVertical: space(2) }, ring(focused)]}>
                  <Text style={s.factValue}>{f.name}</Text>
                  <T kind="small">{f.here ? `Still here, ${where}. Tap for its date.` : `Finished or thrown away${when ? ` on ${when}` : ""}.`}</T>
                </Pressable>
              );
            })}
          </View>
        )}

        {feed.busy ? <Busy label={feed.busy} /> : null}
        {!!feed.error && <T style={{ color: color.danger, marginTop: space(3) }}>{feed.error}</T>}

        {items !== null && all.length === 0 && (
          <View style={[s.fridge, glow.cabinet, { marginTop: space(6), alignItems: "center", paddingVertical: space(12), gap: space(4) }]}>
            <Text style={{ fontSize: 44 }} importantForAccessibility="no">🧊</Text>
            <T style={{ textAlign: "center" }}>Your fridge is empty for now. Add a receipt in the chat and Pronto fills it in for you.</T>
            <Action kind="strong" label="Go to the chat" onPress={() => router.navigate("/")} />
          </View>
        )}

        {past.length === 0 && swipeCandidates(all).length >= 3 && (
          <View style={[s.check, { marginTop: space(6) }]}>
            <T kind="small" style={{ marginBottom: space(3) }}>I'm not sure about a few foods. A ten-second check keeps tonight's ideas right.</T>
            <Action kind="strong" label="Quick check" onPress={() => setSwiping(swipeCandidates(all))} />
          </View>
        )}

        {past.length > 0 && (
          <View style={[s.check, { marginTop: space(6) }]}>
            <T kind="heading">Check these first</T>
            <T kind="small" style={{ marginBottom: space(3) }}>Past their date, or I haven't heard about them in a while. Soonest first. Dates are estimates unless they came from the label: when in doubt, throw it out.</T>
            {past.length + unsure >= 3 && (
              <View style={[s.cardActions, { marginTop: 0, marginBottom: space(4) }]}>
                <Action kind="strong" label="Quick check" hint="Ten seconds: swipe through the foods I'm least sure of" onPress={() => setSwiping(swipeCandidates(all))} />
                <Action kind="quiet" label="Mark old fresh food as gone" onPress={() => { if (since === null) setSince(feed.items.length ? feed.items[feed.items.length - 1].id : 0); feed.clearOld().catch(() => {}); }} />
              </View>
            )}
            {squares(past)}
          </View>
        )}

        {soon.length > 0 && (
          <View style={[s.check, { marginTop: space(6) }]} accessibilityLabel="Use first">
            <T kind="heading" style={{ marginBottom: space(1) }}>Use first</T>
            <T kind="small" style={{ marginBottom: space(3) }}>Goes off in the next 3 days. Tap one for ideas.</T>
            {squares(soon)}
          </View>
        )}

        <Animated.View style={{ opacity: light.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }) }}>
          {freezer.length > 0 && (
            <View nativeID="spot-freezer" style={[s.freezer, glow.freezer, { marginTop: space(6) }]} accessibilityLabel="Freezer">
              <Text style={[s.place, { color: color.frozen }]}>Freezer</Text>
              {squares(freezer)}
            </View>
          )}

          {inFridge.length > 0 && (
            <View style={[s.fridge, glow.cabinet, { marginTop: freezer.length ? space(2) : space(6) }]} accessibilityLabel="Fridge">
              {inFridge.map((sp, n) => {
                const last = n === inFridge.length - 1;
                const box = sp.key === "drawer" ? s.drawer : sp.key === "door" ? s.door : [s.shelf, !last && glow.shelfEdge, last && { borderBottomWidth: 0 }];
                return (
                  <View key={sp.key} nativeID={`spot-${sp.key}`} style={box as any}>
                    <Text style={s.place}>{sp.label} <Text style={s.where}>· {sp.where}</Text></Text>
                    {squares(at(sp.key))}
                  </View>
                );
              })}
            </View>
          )}
        </Animated.View>

        {counter.length > 0 && (
          <View nativeID="spot-counter" style={[s.cupboard, glow.panel, { marginTop: space(6) }]} accessibilityLabel="On the counter">
            <Text style={s.place}>Fruit, bread and veg <Text style={s.where}>· on the counter</Text></Text>
            {squares(counter)}
          </View>
        )}
        {pantry.length > 0 && (
          <View nativeID="spot-pantry" style={[s.cupboard, glow.panel, { marginTop: space(4) }]} accessibilityLabel="Cupboard">
            <Text style={s.place}>Pasta, tins and snacks <Text style={s.where}>· cupboard</Text></Text>
            {squares(pantry)}
          </View>
        )}
      </ScrollView>

      {/* Pronto's reply to the last change, with Undo, kept in view above the tabs. */}
      {answer && !open && (
        <View style={[s.toast, glow.panel]} accessibilityLiveRegion="polite">
          <View style={{ flex: 1, paddingVertical: space(3) }}>
            <Message plain item={answer} busy={!!feed.busy} onTap={(b) => feed.tap(answer, b).then(load).catch(() => {})} />
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Hide" onPress={() => setSince(null)} hitSlop={10}
            style={({ focused }: any) => [{ padding: space(3) }, ring(focused)]}>
            <Text style={s.doneText}>✕</Text>
          </Pressable>
        </View>
      )}

      {swiping && swiping.length > 0 && (
        <SwipeCheck foods={swiping} onAnswer={(i, have) => feed.swipe(i, have)} onClose={() => { setSwiping(null); load(); }} />
      )}
      <Modal visible={!!open} transparent animationType="slide" onRequestClose={() => setOpen(null)}>
        <Pressable style={s.scrim} onPress={() => { setOpen(null); setEditing(false); setCounting(null); }} accessibilityLabel="Close" />
        {open && (
          <View style={[s.sheet, glow.panel]} accessibilityViewIsModal>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space(4) }}>
              <View style={[s.bigTile, glow.panel]}><FoodIcon item={open} px={52} /></View>
              <View style={{ flex: 1 }}>
                <T kind="title">{open.name}</T>
                <T kind="small">{({ freezer: "In the freezer", counter: "On the counter", pantry: "In the cupboard" } as Record<string, string>)[open.storage] ?? "In the fridge"}</T>
              </View>
            </View>
            <View style={s.facts}>
              <View style={[s.fact, glow.panel]}>
                <Text style={s.factLabel}>{open.storage === "freezer" ? "Frozen" : "Use by"}</Text>
                <Text style={[s.factValue, { color: open.storage === "freezer" ? color.frozen : urgency(open.days_left).tone }]}>
                  {open.storage === "freezer" ? (open.frozen ? `since ${day(open.frozen)}` : "yes")
                    : open.use_by && open.days_left !== null ? day(open.use_by) : "keeps long"}
                </Text>
                {open.storage !== "freezer" && open.days_left !== null && <Text style={s.factNote}>{urgency(open.days_left).label}</Text>}
              </View>
              <View style={[s.fact, glow.panel]}>
                <Text style={s.factLabel}>What's left</Text>
                <Text style={s.factValue}>{amount(open).split(", ")[0]}</Text>
                {amount(open).includes(", ") && <Text style={s.factNote}>{amount(open).split(", ")[1]}</Text>}
              </View>
            </View>
            {open.storage !== "freezer" && open.use_by && open.days_left !== null && (
              editing ? (
                <View style={{ marginTop: space(3), gap: space(2) }} accessibilityLabel="Edit the use-by date">
                  <T kind="small">Use by</T>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: space(2) }}>
                    <Action kind="plain" label="− 1 day" onPress={() => setDraft(shift(draft!, -1))} />
                    <Text style={[s.factValue, { flex: 1, textAlign: "center" }]} accessibilityLiveRegion="polite">{day(draft!)}</Text>
                    <Action kind="plain" label="+ 1 day" onPress={() => setDraft(shift(draft!, 1))} />
                  </View>
                  <View style={{ flexDirection: "row", gap: space(2) }}>
                    <View style={{ flex: 1 }}><Action kind="plain" label="+ 1 week" onPress={() => setDraft(shift(draft!, 7))} /></View>
                    <View style={{ flex: 1 }}><Action kind="strong" label="Save date" disabled={!!feed.busy}
                      onPress={() => feed.setDate(open, draft!).then(() => { setEditing(false); setOpen(null); }).catch(() => {})} /></View>
                  </View>
                </View>
              ) : (
                <View style={{ marginTop: space(3), flexDirection: "row", alignItems: "center", gap: space(2) }}>
                  <T kind="small" style={{ flex: 1 }}>{open.from_label ? "Your date." : "Pronto's estimate. The date on the pack comes first."}</T>
                  <Action kind="quiet" label="Edit date" onPress={() => { setDraft(open.use_by!); setEditing(true); }} />
                </View>
              )
            )}
            {open.storage !== "freezer" && (open.units != null || open.packs > 1) && (
              counting === null ? (
                <View style={{ marginTop: space(3), flexDirection: "row", alignItems: "center", gap: space(2) }}>
                  <T kind="small" style={{ flex: 1 }}>{open.units != null ? (open.group === "eggs" ? "Used some eggs?" : "Used some pieces?") : "Used one of the packs?"}</T>
                  <Action kind="quiet" label="Change how many" onPress={() => setCounting(open.units ?? open.packs)} />
                </View>
              ) : (
                <View style={{ marginTop: space(3), gap: space(2) }} accessibilityLabel="How many are left">
                  <T kind="small">{open.units != null ? (open.group === "eggs" ? "Eggs left" : "Pieces left") : "Packs left"}</T>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: space(2) }}>
                    <Action kind="plain" label="−" onPress={() => setCounting(Math.max(0, counting - 1))} />
                    <Text style={[s.factValue, { flex: 1, textAlign: "center" }]} accessibilityLiveRegion="polite">{counting}</Text>
                    <Action kind="plain" label="+" onPress={() => setCounting(Math.min(99, counting + 1))} />
                  </View>
                  <Action kind="strong" label={counting === 0 ? "Save: all used up" : "Save"} disabled={!!feed.busy}
                    onPress={() => feed.setCount(open, counting).then(() => { setCounting(null); setOpen(null); }).catch(() => {})} />
                </View>
              )
            )}
            <View style={s.actions}>
              {choices(open).map(([label, what], n) => (
                <Action key={what} kind={n === 0 ? "strong" : "plain"} label={label} disabled={!!feed.busy} onPress={() => change(open, what)} />
              ))}
            </View>
            {/* Food going off soon: the obvious next question is what to cook with it. */}
            {open.storage !== "freezer" && open.days_left !== null && open.days_left <= 3 && (
              <View style={{ marginTop: space(3) }}>
                <Action label={`Ideas with ${open.name.toLowerCase()}`} hint="Asks Pronto in the chat"
                  onPress={() => { const n = open.name; setOpen(null); feed.say(`What can I cook with the ${n.toLowerCase()}?`).catch(() => {}); router.navigate("/"); }} />
              </View>
            )}
            {/* Keep it where you keep it: remembered for your next receipt (Martin, 17 November). */}
            {["fruit_veg_hardy", "bread", "eggs"].includes(open.group) && (open.storage === "counter" || open.storage === "fridge") && (
              <View style={{ marginTop: space(3) }}>
                <Action kind="plain" label={open.storage === "fridge" ? "I keep it on the counter" : "I keep it in the fridge"}
                  hint="Pronto remembers for next time"
                  onPress={() => { const it = open; setOpen(null); feed.move(it, it.storage === "fridge" ? "counter" : "fridge").catch(() => {}); }} />
              </View>
            )}
            <View style={{ marginTop: space(3) }}>
              <Action kind="quiet" label="Close" onPress={() => { setOpen(null); setEditing(false); setCounting(null); }} />
            </View>
          </View>
        )}
      </Modal>
    </View>
  );
}

const SQUARE = 100;
const s = StyleSheet.create({
  cardActions: { flexDirection: "row", flexWrap: "wrap", gap: space(2), marginTop: space(4) },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space(2), marginTop: space(5) },
  jumpLabel: { fontFamily: font.bodyBold, fontSize: size.xs, color: color.muted, marginBottom: space(1) },
  jump: { flexDirection: "row", alignItems: "center", gap: space(2), borderRadius: 999, borderWidth: 1, borderColor: "rgba(123,227,162,0.45)",
    paddingVertical: space(2), paddingHorizontal: space(3), backgroundColor: "rgba(123,227,162,0.08)" },
  jumpText: { fontFamily: font.bodyBold, fontSize: size.s, color: color.mint },
  jumpCount: { fontFamily: font.body, fontSize: size.xs, color: color.muted },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space(2) },
  square: { width: SQUARE },
  squareBody: {
    height: SQUARE + 14, borderRadius: radius.m, backgroundColor: color.glass, borderWidth: 1, borderColor: color.edge,
    alignItems: "center", justifyContent: "center", paddingHorizontal: 4, gap: 2,
  },
  hot: { borderColor: "rgba(255,138,115,0.6)" },
  icon: { height: 36, justifyContent: "center", marginBottom: 2 },
  name: { fontFamily: font.body, fontSize: size.s, lineHeight: 17, color: color.text, textAlign: "center" },
  chip: { fontFamily: font.bodyBold, fontSize: 12, lineHeight: 14 },
  packs: { position: "absolute", left: 7, top: 5, fontFamily: font.bodyBold, fontSize: 11, color: color.muted },
  doneText: { fontFamily: font.bodyBold, fontSize: 12, lineHeight: 14, color: color.text },
  place: { fontFamily: font.bodyBold, fontSize: size.s, color: color.text, marginBottom: space(2), letterSpacing: 0.2 },
  where: { fontFamily: font.body, fontSize: size.xs, color: color.muted },
  search: { marginTop: space(4), minHeight: 48, borderRadius: radius.m, borderWidth: 1, borderColor: color.edgeStrong,
    paddingHorizontal: space(4), color: color.text, fontFamily: font.body, fontSize: size.m, backgroundColor: color.glass },
  check: { borderRadius: radius.l, borderWidth: 1, borderColor: "rgba(255,138,115,0.35)", backgroundColor: "rgba(255,138,115,0.05)", padding: space(4) },
  fridge: { backgroundColor: "#101A17", borderRadius: radius.xl, borderWidth: 1, borderColor: color.edge, padding: space(3) },
  shelf: { paddingVertical: space(3), borderBottomWidth: 1, borderBottomColor: "rgba(214,240,255,0.22)" },
  drawer: { marginTop: space(3), padding: space(3), borderRadius: radius.m, backgroundColor: "rgba(123,227,162,0.06)", borderWidth: 1, borderColor: "rgba(123,227,162,0.20)" },
  door: { marginTop: space(3), padding: space(3), borderRadius: radius.m, backgroundColor: color.glass, borderWidth: 1, borderStyle: "dashed", borderColor: color.edgeStrong },
  freezer: { backgroundColor: "#0F1A20", borderRadius: radius.xl, borderWidth: 1, borderColor: "rgba(143,208,247,0.25)", padding: space(3) },
  cupboard: { backgroundColor: color.glass, borderRadius: radius.l, borderWidth: 1, borderColor: color.edge, padding: space(3) },
  toast: {
    position: "absolute", left: space(3), right: space(3), bottom: space(3), maxWidth: 600, alignSelf: "center",
    flexDirection: "row", alignItems: "flex-start", backgroundColor: color.deep, borderRadius: radius.l, borderWidth: 1,
    borderColor: color.edgeStrong, paddingLeft: space(4),
  },
  scrim: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)" },
  sheet: {
    backgroundColor: color.deep, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, borderWidth: 1, borderColor: color.edge,
    padding: space(6), paddingBottom: space(10), width: "100%", maxWidth: 620, alignSelf: "center",
  },
  bigTile: { width: 76, height: 76, borderRadius: radius.l, borderWidth: 1, borderColor: color.edge, backgroundColor: color.glass, alignItems: "center", justifyContent: "center" },
  facts: { flexDirection: "row", gap: space(3), marginTop: space(5) },
  fact: { flex: 1, borderRadius: radius.m, borderWidth: 1, borderColor: color.edge, backgroundColor: color.glass, padding: space(3), gap: 2 },
  factLabel: { fontFamily: font.bodyBold, fontSize: size.xs, color: color.muted },
  factValue: { fontFamily: font.display, fontSize: size.l, lineHeight: 26, color: color.text, letterSpacing: -0.4 },
  factNote: { fontFamily: font.body, fontSize: size.xs, color: color.muted },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space(2), marginTop: space(5) },
});
