// My fridge (condensed 18 Nov, docs/evals/fridge-review-18nov.md): the plan
// so nothing goes off, then "Use first" as big squares (due in 3 days), then
// everything else as short rows by kind, the cupboard folded. Each food shows
// once. Tap any food for its date and what to do with it; Pronto does the
// change in code, at once, and its reply (with Undo) floats above the tabs.
import { useCallback, useEffect, useRef, useState } from "react";
import { Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { call, Change, Item } from "../lib/api";
import { useFeed } from "../lib/feed";
import { amount, Spot, spot, SPOTS } from "../lib/food";
import { FoodIcon } from "../lib/FoodIcon";
import { SwipeCheck, swipeCandidates } from "../lib/SwipeCheck";
import { Action, Busy, Message, T, styles, ring, ringRound } from "../lib/ui";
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
  if (name.length > 16 || longest >= 10) return { fontSize: 11, lineHeight: 13 };
  return null;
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
        <View style={s.icon}><FoodIcon item={item} px={26} /></View>
        <Text style={[s.name, fit(item.name)]} numberOfLines={2}>{item.name}</Text>
        {!!c.text && <Text style={[s.chip, { color: c.tone }]}>{c.text}</Text>}
        {item.packs > 1 && <Text style={s.packs} importantForAccessibility="no">×{item.packs}</Text>}
      </Pressable>
    </View>
  );
}

// A short row for food that isn't urgent: picture, name, date words.
function Row({ item, onOpen }: { item: Item; onOpen: () => void }) {
  const c = chip(item);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${item.name}${c.text ? `, ${c.text}` : ""}`} onPress={onOpen}
      style={({ pressed, focused }: any) => [s.row, pressed && { opacity: 0.7 }, ring(focused)]}>
      <View style={s.rowIcon}><FoodIcon item={item} px={24} /></View>
      <Text style={s.rowName} numberOfLines={1}>{item.name}{item.packs > 1 ? <Text style={s.rowPacks}>  ×{item.packs}</Text> : null}</Text>
      {!!c.text && <Text style={[s.rowDate, { color: c.tone }]}>{c.text}</Text>}
      <Text style={s.rowMore} importantForAccessibility="no">›</Text>
    </Pressable>
  );
}

type PlanFood = { id: string; name: string };
type PlanView = { days: { day: number; label: string; main: PlanFood[]; sides: PlanFood[]; dish?: string | null }[]; freeze: PlanFood[]; later: PlanFood[]; at_risk: PlanFood[] } | null;

// Each group's colour behind its pictures (redesign, 21 Nov).
const PLACE: Partial<Record<Spot, string>> = { freezer: "Frozen", counter: "On the counter", pantry: "In the cupboard", door: "Fridge door" };
const TINT: Partial<Record<Spot, string>> = {
  bottom: "#FCE9E6", drawer: "#E5F5EA", top: "#FFF4D6", middle: "#F2EEFA", bread: "#F7EFE3",
  door: "#E8F1FB", freezer: "#E3F1FA", counter: "#FFEFD9", pantry: "#F4ECE1",
};

export default function Fridge() {
  const feed = useFeed();
  const [open, setOpen] = useState<Item | null>(null);
  // Editing the use-by date in the food card: the date being set, before Save.
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  // Changing how many are left: eggs one by one, foods bought in several packs by pack.
  const [counting, setCounting] = useState<number | null>(null);
  // Food search (Martin, 17 Nov; reworked 23 Nov): only what you have now,
  // shown from the live kitchen list (so a food marked gone drops out at
  // once), as compact rows with its picture. X clears it in one tap; tapping
  // a result opens its group and its card. Leaving the screen or opening a
  // group clears it, so it never sticks.
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<string[] | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const search = (q: string) => {
    setQuery(q);
    if (timer.current) clearTimeout(timer.current);
    if (q.trim().length < 2) { setFound(null); return; }
    // The server also matches the Italian receipt line and small typos.
    timer.current = setTimeout(() => {
      call<{ found: { id: string }[] }>("search", { q }).then((r) => setFound((r.found ?? []).map((f) => f.id))).catch(() => setFound([]));
    }, 250);
  };
  const clear = () => { if (timer.current) clearTimeout(timer.current); setQuery(""); setFound(null); };
  useFocusEffect(useCallback(() => () => clear(), []));
  const [since, setSince] = useState<number | null>(null);
  const [swiping, setSwiping] = useState<Item[] | null>(null);
  const items = feed.kitchen;
  // The use-up plan (same as tonight's ideas), fetched again whenever the food changes.
  const [plan, setPlan] = useState<PlanView>(null);
  useEffect(() => { call<{ plan: PlanView }>("plan").then((r) => setPlan(r.plan ?? null)).catch(() => {}); }, [items]);
  // Which group is open (null: the buttons). The plan starts folded (21 Nov: buttons first, details on tap).
  const [shown, setShown] = useState<Spot | null>(null);
  const [planOpen, setPlanOpen] = useState(false);
  const [useOpen, setUseOpen] = useState(false);

  useFocusEffect(useCallback(() => { feed.loadKitchen().catch(() => {}); }, []));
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
  const soonIds = new Set(soon.map((i) => i.id));
  // Every food is in its group (panel, 18 Nov: people looked for the beef under
  // Meat and didn't find it); Use first only picks out the urgent ones on top.
  const at = (where: Spot) => all.filter((i) => spot(i) === where && !pastIds.has(i.id));
  const open_ = (i: Item) => { setEditing(false); setCounting(null); setOpen(i); };
  // What the search shows: foods you have now whose name matches as you type,
  // plus the server's matches (Italian receipt line, small typos).
  const q = query.trim().toLowerCase();
  const results = q.length < 2 ? null : (() => {
    const words = q.split(/\s+/);
    const local = all.filter((i) => { const n = i.name.toLowerCase(); return words.every((w) => n.includes(w)); });
    const extra = (found ?? []).map((id) => all.find((i) => i.id === id)).filter((i): i is Item => !!i);
    const seen = new Set<string>();
    return [...local, ...extra].filter((i) => !seen.has(i.id) && !!seen.add(i.id))
      .sort((a, b) => (a.days_left ?? 999) - (b.days_left ?? 999)).slice(0, 8);
  })();
  const rows = (list: Item[]) => {
    const groups = new Map<string, Item[]>();
    for (const i of list) { const k = `${i.name.toLowerCase()}|${i.storage}`; groups.set(k, [...(groups.get(k) ?? []), i]); }
    const soonest = (xs: Item[]) => xs.slice().sort((a, b) => (a.days_left ?? 999) - (b.days_left ?? 999))[0];
    const tiles = [...groups.values()].map((xs) => ({ ...soonest(xs), packs: xs.reduce((n, x) => n + Math.max(1, x.packs ?? 1), 0) }))
      .sort((a, b) => (a.days_left ?? 999) - (b.days_left ?? 999) || a.name.localeCompare(b.name));
    return <View>{tiles.map((i) => <Row key={i.id} item={i} onOpen={() => open_(i)} />)}</View>;
  };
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
  // Named by what's in them, no shelf words (review, 18 Nov).
  const groups = [
    { key: "freezer" as Spot, label: "Freezer" },
    ...SPOTS.map((sp) => ({ key: sp.key, label: sp.label })),
    { key: "counter" as Spot, label: "On the counter" },
    { key: "pantry" as Spot, label: "Cupboard: pasta, tins and snacks" },
  ].filter((g) => at(g.key).length > 0);

  return (
    <View style={{ flex: 1, backgroundColor: color.night }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={[styles.column, { paddingTop: space(14), paddingBottom: space(28) }]}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={color.mint} />}>
        {/* As in the mockup (Martin, 22 Nov): title, search, Use first, the
            groups, then Add a receipt. Details open on tap. */}
        <T kind="hero">My kitchen</T>
        {all.length > 0 && (
          <T kind="small" style={{ marginTop: space(1) }}>
            {`${all.length} ${all.length === 1 ? "food" : "foods"}`}
            {byTomorrow > 0 ? <Text style={{ color: color.today }}>{` · ${byTomorrow} to use by tomorrow`}</Text> : null}
            {past.length > 0 ? <Text style={{ color: color.today }}>{` · ${past.length} to check`}</Text> : null}
          </T>
        )}

        <View style={s.searchBar}>
          <Text style={s.searchIcon} importantForAccessibility="no">⌕</Text>
          <TextInput value={query} onChangeText={search} placeholder="Search a food" placeholderTextColor={color.muted}
            accessibilityLabel="Search a food" returnKeyType="search" autoCorrect={false}
            style={s.searchInput} />
          {query.length > 0 && (
            <Pressable accessibilityRole="button" accessibilityLabel="Clear the search" onPress={clear} hitSlop={8}
              style={({ focused }: any) => [s.searchClear, ringRound(focused)]}>
              <Text style={s.searchClearText}>✕</Text>
            </Pressable>
          )}
        </View>
        {results !== null && (
          <View style={[s.results, glow.panel]} accessibilityLiveRegion="polite">
            {results.length === 0 ? (
              <View style={{ padding: space(4), gap: space(3) }}>
                <T kind="small">{`No "${query.trim()}" in your kitchen right now.`}</T>
                <Action kind="plain" label={`I have ${query.trim().toLowerCase()}: add it`} hint="Tells Pronto in the chat"
                  onPress={() => { const q = query.trim(); clear(); feed.say(`I also have ${q}`).catch(() => {}); router.navigate("/pronto"); }} />
              </View>
            ) : results.map((i, n) => {
              const c = chip(i);
              const where = ({ freezer: "Freezer", counter: "Counter", pantry: "Cupboard" } as Record<string, string>)[i.storage] ?? "Fridge";
              return (
                <Pressable key={i.id} accessibilityRole="button" accessibilityLabel={`${i.name}, ${where}${c.text ? `, ${c.text}` : ""}`}
                  accessibilityHint="Opens it in your kitchen"
                  onPress={() => { clear(); setShown(spot(i)); open_(i); }}
                  style={({ pressed, focused }: any) => [s.result, n > 0 && s.resultLine, pressed && { backgroundColor: "#F1F6F3" }, ring(focused)]}>
                  <View style={s.rowIcon}><FoodIcon item={i} px={22} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.resultName} numberOfLines={1}>{i.name}{i.packs > 1 ? <Text style={s.rowPacks}>  ×{i.packs}</Text> : null}</Text>
                    <Text style={s.resultWhere} numberOfLines={1}>{where}{c.text ? <Text style={{ color: c.tone, fontFamily: font.bodyBold }}>{`  ·  ${c.text}`}</Text> : null}</Text>
                  </View>
                  <Text style={s.rowMore} importantForAccessibility="no">›</Text>
                </Pressable>
              );
            })}
          </View>
        )}

        {shown !== null && (
          <View style={{ marginTop: space(6) }}>
            <Pressable accessibilityRole="button" onPress={() => { clear(); setShown(null); }} style={({ focused }: any) => [s.backChip, ring(focused)]}>
              <Text style={s.backChipText}>‹ All of your kitchen</Text>
            </Pressable>
            <T kind="title" style={{ marginTop: space(3) }}>{groups.find((g) => g.key === shown)?.label ?? ""}</T>
            <T kind="small" style={{ marginBottom: space(2) }}>Tap a food for its date, or to mark it finished.</T>
            {rows(at(shown))}
          </View>
        )}
        {feed.busy ? <Busy label={feed.busy} /> : null}
        {!!feed.error && <T style={{ color: color.danger, marginTop: space(3) }}>{feed.error}</T>}

        {items !== null && all.length === 0 && (
          <View style={[s.fridge, glow.cabinet, { marginTop: space(6), alignItems: "center", paddingVertical: space(12), gap: space(4) }]}>
            <Text style={{ fontSize: 44 }} importantForAccessibility="no">🧊</Text>
            <T style={{ textAlign: "center" }}>Your kitchen is empty for now. Add a receipt and Pronto fills it in for you.</T>
            <Action kind="strong" label="Add a receipt" onPress={() => router.navigate("/receipt")} />
          </View>
        )}

        {shown === null && (soon.length > 0 || past.length > 0 || (plan && (plan.days.length > 0 || plan.freeze.length > 0))) && (
          <View style={[s.useFirst, { marginTop: space(5) }]}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: useOpen }} onPress={() => setUseOpen(!useOpen)}
              style={({ focused }: any) => [s.useHead, ring(focused)]}>
              <View style={s.clock}><Text style={{ fontSize: 20, color: color.soon }} importantForAccessibility="no">◷</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={s.useTitle}>{soon.length ? `Use first: ${soon.length} ${soon.length === 1 ? "food" : "foods"}` : past.length ? `Check ${past.length} ${past.length === 1 ? "food" : "foods"}` : "Plan so nothing goes off"}</Text>
                <Text style={s.useSub} numberOfLines={1}>{soon.length ? soon.slice(0, 4).map((i) => i.name).join(", ") : past.length ? past.slice(0, 4).map((i) => i.name).join(", ") : "Nothing urgent this week"}</Text>
              </View>
              <Text style={[s.useSub, { fontSize: 20 }]} importantForAccessibility="no">{useOpen ? "▾" : "›"}</Text>
            </Pressable>
            {useOpen && (
              <View style={{ paddingHorizontal: space(3), paddingBottom: space(4) }}>
                {soon.length > 0 && <T kind="small" style={{ marginBottom: space(3) }}>Goes off in the next 3 days.</T>}
                {soon.length > 0 && squares(soon)}
            {past.length > 0 && (
              <View style={{ marginTop: space(5) }}>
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

            {past.length === 0 && swipeCandidates(all).length >= 3 && (
              <View style={{ marginTop: space(5) }}>
                <T kind="small" style={{ marginBottom: space(3) }}>I'm not sure about a few foods. A ten-second check keeps tonight's ideas right.</T>
                <Action kind="strong" label="Quick check" onPress={() => setSwiping(swipeCandidates(all))} />
              </View>
            )}

            {/* The plan so nothing goes off (plan-core.ts), the same one tonight's ideas follow. */}
            {plan && (plan.days.length > 0 || plan.freeze.length > 0) && (
              <View style={{ marginTop: space(5) }} accessibilityLabel="Plan so nothing goes off">
                {/* The next two meals with every food they use (Martin, 22 Nov);
                    tonight follows today's real ideas (app/index.ts, plan). */}
                <T kind="heading">Plan so nothing goes off</T>
                <T kind="small" style={{ marginBottom: space(3), marginTop: space(1) }}>Your next meals, soonest date first. Tonight's dishes follow it.</T>
                {(planOpen ? plan.days : plan.days.slice(0, 2)).map((d) => {
                  const foods = [...d.main, ...d.sides].map((f) => f.name);
                  const list = foods.length > 1 ? `${foods.slice(0, -1).join(", ")} and ${foods[foods.length - 1]}` : foods[0] ?? "";
                  return (
                    <View key={d.day} style={s.planRow}>
                      <Text style={[s.planDay, d.day === 0 && { color: color.mint }]}>{d.label}</Text>
                      <View style={{ flex: 1 }}>
                        {!!d.dish && <Text style={[s.planFood, { fontFamily: font.bodyBold }]}>{d.dish}</Text>}
                        <Text style={s.planFood}>{d.dish ? `with your ${list.toLowerCase()}` : list || "Any of tonight's dishes"}</Text>
                      </View>
                    </View>
                  );
                })}
                {plan.days.length > 2 && (
                  <Pressable accessibilityRole="button" accessibilityState={{ expanded: planOpen }} onPress={() => setPlanOpen(!planOpen)}
                    style={({ focused }: any) => [{ paddingVertical: space(2) }, ring(focused)]}>
                    <Text style={s.foldWord}>{planOpen ? "Show less ▴" : `The rest of the week (${plan.days.length - 2} more) ▾`}</Text>
                  </Pressable>
                )}
                {plan.freeze.map((f) => {
                  const it = all.find((i) => i.id === f.id);
                  return (
                    <View key={f.id} style={[s.planRow, { alignItems: "center" }]}>
                      <Text style={[s.planDay, { color: color.frozen }]}>Freeze today</Text>
                      <Text style={[s.planFood, { flex: 1 }]}>{f.name}</Text>
                      {it && <Action kind="plain" label="Freeze" hint={`Moves the ${f.name.toLowerCase()} to the freezer`} disabled={!!feed.busy} onPress={() => change(it, "froze")} />}
                    </View>
                  );
                })}
                {plan.freeze.length === 0 && plan.later.length === 0 && plan.at_risk.length === 0 && (
                  <T kind="small" style={{ marginTop: space(2) }}>Everything fits before its date: nothing to freeze.</T>
                )}
                {(plan.later.length > 0 || plan.at_risk.length > 0) && (
                  <T kind="small" style={{ marginTop: space(2) }}>
                    {`No meal for ${[...plan.later, ...plan.at_risk].map((f) => f.name.toLowerCase()).join(" or ")} before its date yet. ${plan.later.length ? "If that doesn't change, freeze it a day or two before." : ""}`.trim()}
                  </T>
                )}
              </View>
            )}

              </View>
            )}
          </View>
        )}

        {/* Everything else, by kind (redesign, 21 Nov): one button per group,
            with pictures of the foods really in it. Tap to see the list. */}
        {groups.length > 0 && shown === null && (
          <View style={{ marginTop: space(6) }}>
            <T kind="heading" style={{ marginBottom: space(3) }}>What's in your kitchen</T>
            <View style={s.tiles}>
              {groups.map((g) => {
                const list = at(g.key);
                return (
                  <Pressable key={g.key} accessibilityRole="button" accessibilityLabel={`${g.label}, ${list.length} ${list.length === 1 ? "food" : "foods"}`}
                    onPress={() => { clear(); setShown(g.key); }} style={({ pressed, focused }: any) => [s.tile, glow.panel, pressed && { opacity: 0.85 }, ringRound(focused)]}>
                    <View style={[s.tileTop, { backgroundColor: TINT[g.key] ?? color.leaf }]}>
                      {list.slice().sort((x, y) => (x.days_left ?? 999) - (y.days_left ?? 999)).slice(0, 3).map((i) => <FoodIcon key={i.id} item={i} px={40} />)}
                      <View style={s.count}><Text style={s.countText}>{list.length}</Text></View>
                    </View>
                    <View style={{ padding: space(3) }}>
                      <Text style={s.tileName} numberOfLines={2}>{g.label}</Text>
                      <Text style={s.tilePlace}>{(PLACE[g.key] ?? "In the fridge") === g.label ? `${list.length} ${list.length === 1 ? "food" : "foods"}` : PLACE[g.key] ?? "In the fridge"}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
        {shown === null && all.length > 0 && (
          <Pressable accessibilityRole="button" onPress={() => router.navigate("/receipt")}
            style={({ pressed, focused }: any) => [s.addReceipt, { marginTop: space(6) }, pressed && { opacity: 0.85 }, ring(focused)]}>
            <Text style={s.addReceiptText}>+ Add a receipt</Text>
          </Pressable>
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
                  onPress={() => { const n = open.name; setOpen(null); feed.say(`What can I cook with the ${n.toLowerCase()}?`).catch(() => {}); router.navigate("/pronto"); }} />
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

const SQUARE = 72; // 4 per row on a phone (review, 18 Nov)
const s = StyleSheet.create({
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: space(3) },
  tile: { width: "47%", flexGrow: 1, backgroundColor: "#FFFFFF", borderRadius: radius.l, borderWidth: 1, borderColor: color.edge, overflow: "hidden" },
  tileTop: { height: 88, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4 },
  tileName: { fontFamily: font.bodyBold, fontSize: size.s, lineHeight: 20, color: color.text },
  count: { position: "absolute", top: 8, right: 8, minWidth: 28, height: 28, borderRadius: 14, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  countText: { fontFamily: font.bodyBold, fontSize: size.xs, color: "#0B4A30" },
  backChip: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center", paddingHorizontal: space(4), borderRadius: radius.pill, backgroundColor: "#F1F6F3" },
  backChipText: { fontFamily: font.bodyBold, fontSize: size.s, color: color.text },
  addReceipt: { minHeight: 54, paddingHorizontal: space(4), borderRadius: radius.pill, backgroundColor: color.mint, justifyContent: "center", alignItems: "center" },
  addReceiptText: { fontFamily: font.bodyBold, fontSize: size.m, color: color.onMint },
  cardActions: { flexDirection: "row", flexWrap: "wrap", gap: space(2), marginTop: space(4) },
  plan: { borderRadius: radius.l, borderWidth: 1, borderColor: "rgba(123,227,162,0.35)", backgroundColor: "rgba(123,227,162,0.05)", padding: space(4) },
  planRow: { flexDirection: "row", gap: space(3), paddingVertical: space(2), borderTopWidth: 1, borderTopColor: color.edge },
  planDay: { width: 104, fontFamily: font.bodyBold, fontSize: size.s, color: color.text },
  planFood: { flex: 1, fontFamily: font.body, fontSize: size.s, color: color.text },
  planSides: { color: color.muted },
  group: { borderRadius: radius.l, borderWidth: 1, borderColor: color.edge, backgroundColor: color.glass, paddingHorizontal: space(3), marginBottom: space(3) },
  groupHead: { flexDirection: "row", alignItems: "center", minHeight: 48 },
  row: { flexDirection: "row", alignItems: "center", gap: space(3), minHeight: 44, borderTopWidth: 1, borderTopColor: color.edge },
  rowIcon: { width: 28, alignItems: "center" },
  rowName: { flex: 1, fontFamily: font.body, fontSize: size.s, color: color.text },
  rowPacks: { fontFamily: font.bodyBold, fontSize: 12, color: color.muted },
  rowDate: { fontFamily: font.bodyBold, fontSize: 12 },
  rowMore: { fontFamily: font.body, fontSize: size.m, color: color.muted, marginLeft: -space(1) },
  foldWord: { fontFamily: font.bodyBold, fontSize: size.xs, color: color.mint },
  preview: { fontFamily: font.body, fontSize: size.xs, color: color.muted, marginTop: -space(2), paddingBottom: space(3) },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space(2), marginTop: space(5) },
  jumpLabel: { fontFamily: font.bodyBold, fontSize: size.xs, color: color.muted, marginBottom: space(1) },
  jump: { flexDirection: "row", alignItems: "center", gap: space(2), borderRadius: 999, borderWidth: 1, borderColor: "rgba(123,227,162,0.45)",
    paddingVertical: space(2), paddingHorizontal: space(3), backgroundColor: "rgba(123,227,162,0.08)" },
  jumpText: { fontFamily: font.bodyBold, fontSize: size.s, color: color.mint },
  jumpCount: { fontFamily: font.body, fontSize: size.xs, color: color.muted },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space(2) },
  square: { width: SQUARE },
  squareBody: {
    height: SQUARE + 16, borderRadius: radius.m, backgroundColor: color.glass, borderWidth: 1, borderColor: color.edge,
    alignItems: "center", justifyContent: "center", paddingHorizontal: 4, gap: 2,
  },
  hot: { borderColor: "rgba(255,138,115,0.6)" },
  icon: { height: 28, justifyContent: "center", marginBottom: 1 },
  name: { fontFamily: font.body, fontSize: 12, lineHeight: 14, color: color.text, textAlign: "center" },
  chip: { fontFamily: font.bodyBold, fontSize: 11, lineHeight: 13 },
  packs: { position: "absolute", left: 7, top: 5, fontFamily: font.bodyBold, fontSize: 11, color: color.muted },
  doneText: { fontFamily: font.bodyBold, fontSize: 12, lineHeight: 14, color: color.text },
  place: { fontFamily: font.bodyBold, fontSize: size.s, color: color.text, marginBottom: space(2), letterSpacing: 0.2 },
  where: { fontFamily: font.body, fontSize: size.xs, color: color.muted },
  searchBar: { marginTop: space(4), minHeight: 50, borderRadius: 25, paddingLeft: space(4), paddingRight: space(1), flexDirection: "row", alignItems: "center", backgroundColor: "#F1F6F3" },
  searchIcon: { fontSize: 22, color: color.muted, marginRight: space(2), marginTop: -2 },
  searchInput: { flex: 1, minHeight: 50, color: color.text, fontFamily: font.body, fontSize: size.m, outlineStyle: "none" } as any,
  searchClear: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "#DDE7E1" },
  searchClearText: { fontFamily: font.bodyBold, fontSize: 15, color: color.text },
  results: { marginTop: space(2), backgroundColor: "#FFFFFF", borderRadius: radius.l, borderWidth: 1, borderColor: color.edge, overflow: "hidden" },
  result: { flexDirection: "row", alignItems: "center", gap: space(3), minHeight: 52, paddingHorizontal: space(4), paddingVertical: space(2) },
  resultLine: { borderTopWidth: 1, borderTopColor: color.edge },
  resultName: { fontFamily: font.body, fontSize: size.s, color: color.text },
  resultWhere: { fontFamily: font.body, fontSize: 12, color: color.muted, marginTop: 1 },
  useFirst: { backgroundColor: "#FFF2DA", borderRadius: radius.l, overflow: "hidden" },
  useHead: { flexDirection: "row", alignItems: "center", gap: space(3), padding: space(4) },
  clock: { width: 44, height: 44, borderRadius: 22, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  useTitle: { fontFamily: font.bodyBold, fontSize: size.m, color: color.text },
  useSub: { fontFamily: font.body, fontSize: size.xs, color: "#6B4100", marginTop: 2 },
  tilePlace: { fontFamily: font.body, fontSize: size.xs, color: color.muted, marginTop: 2 },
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
  scrim: { flex: 1, backgroundColor: "rgba(18,32,26,0.45)" },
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
