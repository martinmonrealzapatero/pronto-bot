// Kitchen: what's in the fridge, freezer and pantry, soonest first.
// A tap on a food says what happened to it. Pronto does that in code, at
// once: it already knows exactly which pack you tapped.
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { Change, Item } from "../lib/api";
import { useFeed } from "../lib/feed";
import { Action, Busy, Message, T, styles } from "../lib/ui";
import { color, font, space, urgency } from "../lib/theme";

const PLACES: [string, string][] = [["fridge", "Fridge"], ["freezer", "Freezer"], ["counter", "On the counter"], ["pantry", "Pantry"]];

// What can be said about a food, depending on where it is and its date.
function choices(i: Item): [string, Change][] {
  if (i.storage === "freezer") return [["Took it out", "took_out"], ["Finished", "finished"], ["Threw it away", "binned"]];
  if (i.days_left !== null && i.days_left < 0) return [["Finished", "finished"], ["Threw it away", "binned"], ["Still have it", "still_have"]];
  return [["Finished", "finished"], ["Opened", "opened"], ["Froze it", "froze"], ["Threw it away", "binned"]];
}

function frozenLabel(i: Item) {
  return i.frozen ? `frozen since ${i.frozen.slice(5).split("-").reverse().join("/")}` : "frozen";
}

export default function Kitchen() {
  const feed = useFeed();
  const [open, setOpen] = useState<string | null>(null);
  const [since, setSince] = useState<number | null>(null);
  const items = feed.kitchen;

  const load = useCallback(() => feed.loadKitchen().catch(() => {}), []);
  useEffect(() => void load(), [load]);

  async function change(item: Item, what: Change) {
    if (since === null) setSince(feed.items.length ? feed.items[feed.items.length - 1].id : 0);
    setOpen(null);
    await feed.change(item, what).catch(() => {});
  }

  // Pronto's answers to what was tapped here, newest first, at most three.
  const answers = since === null ? [] : feed.items.filter((m) => m.id > since).slice(-3).reverse();
  const past = (items ?? []).filter((i) => i.storage !== "freezer" && i.days_left !== null && i.days_left < 0);
  const pastIds = new Set(past.map((i) => i.id));

  const row = (i: Item) => {
    const u = i.storage === "freezer" ? { label: frozenLabel(i), tone: color.ice } : urgency(i.days_left);
    const isOpen = open === i.id;
    return (
      <View key={i.id} style={s.row}>
        <Pressable
          accessibilityRole="button" accessibilityState={{ expanded: isOpen }}
          accessibilityLabel={`${i.name}${u.label ? `, ${u.label}` : ""}`} accessibilityHint="Shows what you can tell Pronto about it"
          onPress={() => setOpen(isOpen ? null : i.id)} style={s.line}
        >
          <View style={[s.tick, { backgroundColor: u.tone }]} />
          <T style={{ flex: 1 }}>{i.name}{i.packs > 1 ? ` × ${i.packs}` : ""}</T>
          <T kind="small" style={{ color: u.tone, fontFamily: font.bodyBold }}>{u.label}</T>
        </Pressable>
        {isOpen && (
          <View style={s.actions}>
            {choices(i).map(([label, what]) => (
              <Action key={what} label={label} disabled={!!feed.busy} onPress={() => change(i, what)} />
            ))}
          </View>
        )}
      </View>
    );
  };

  return (
    <ScrollView style={styles.page} contentContainerStyle={[styles.column, { paddingTop: space(14) }]}
      refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}>
      <T kind="hero">Kitchen</T>
      {items !== null && items.length > 0 && (
        <T kind="small" style={{ marginTop: space(2) }}>Tap a food to say it's finished, opened, frozen or thrown away.</T>
      )}
      {feed.busy ? <Busy label={feed.busy} /> : null}
      {!!feed.error && <T style={{ color: color.passata, marginTop: space(3) }}>{feed.error}</T>}
      {answers.map((m) => <Message key={m.id} item={m} busy={!!feed.busy} onTap={(b) => feed.tap(m, b).then(load).catch(() => {})} />)}
      {items?.length === 0 && (
        <T style={{ marginTop: space(4) }}>Nothing here yet. Add a receipt and Pronto fills this in for you.</T>
      )}

      {past.length > 0 && (
        <View style={{ marginTop: space(8) }}>
          <T kind="title">Check these first</T>
          <T kind="small" style={{ marginTop: space(1) }}>
            Their date on your list has passed. Dates are estimates unless they came from the label, so check the pack. When in doubt, throw it out.
          </T>
          {past.map(row)}
        </View>
      )}

      {PLACES.map(([place, title]) => {
        const here = (items ?? []).filter((i) => i.storage === place && !pastIds.has(i.id));
        if (!here.length) return null;
        return (
          <View key={place} style={{ marginTop: space(8) }}>
            <T kind="title">{title}</T>
            {here.map(row)}
          </View>
        );
      })}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  row: { borderBottomWidth: 1, borderBottomColor: color.line },
  line: { flexDirection: "row", alignItems: "center", gap: space(3), paddingVertical: space(3.5), minHeight: 48 },
  tick: { width: 4, alignSelf: "stretch", borderRadius: 2 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space(2), paddingBottom: space(4), paddingLeft: space(4) },
});
