// Kitchen: what's in the fridge, freezer and pantry, soonest first.
// Changes go through Pronto in plain words ("finished the milk"), so they
// follow exactly the same rules as typing them.
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { call, Item } from "../lib/api";
import { useFeed } from "../lib/feed";
import { Action, Busy, Message, T, styles } from "../lib/ui";
import { color, font, size, space, urgency } from "../lib/theme";

const PLACES: [string, string][] = [["fridge", "Fridge"], ["freezer", "Freezer"], ["counter", "On the counter"], ["pantry", "Pantry"]];

export default function Kitchen() {
  const feed = useFeed();
  const [items, setItems] = useState<Item[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [reply, setReply] = useState<number | null>(null);

  const load = useCallback(async () => setItems((await call<{ items: Item[] }>("kitchen")).items), []);
  useEffect(() => void load().catch(() => setItems([])), [load]);

  async function change(item: Item, words: string) {
    const before = feed.items.length ? feed.items[feed.items.length - 1].id : 0;
    await feed.say(`${words} the ${item.name.toLowerCase()}`).catch(() => {});
    setReply(before);
    setOpen(null);
    await load();
  }

  const answers = reply === null ? [] : feed.items.filter((m) => m.id > reply);

  return (
    <ScrollView style={styles.page} contentContainerStyle={[styles.column, { paddingTop: space(14) }]}
      refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}>
      <T kind="hero">Kitchen</T>
      {feed.busy ? <Busy label={feed.busy} /> : null}
      {answers.map((m) => <Message key={m.id} item={m} busy={!!feed.busy} onTap={(b) => feed.tap(m, b).then(load).catch(() => {})} />)}
      {items?.length === 0 && (
        <T style={{ marginTop: space(4) }}>Nothing here yet. Add a receipt and Pronto fills this in for you.</T>
      )}
      {PLACES.map(([place, title]) => {
        const here = (items ?? []).filter((i) => i.storage === place);
        if (!here.length) return null;
        return (
          <View key={place} style={{ marginTop: space(8) }}>
            <T kind="title">{title}</T>
            {here.map((i) => {
              const u = place === "freezer" ? { label: i.frozen ? `frozen since ${i.frozen.slice(5).split("-").reverse().join("/")}` : "frozen", tone: color.ice } : urgency(i.use_by);
              return (
                <View key={i.id} style={s.row}>
                  <Pressable accessibilityRole="button" accessibilityHint="Shows what you can change" onPress={() => setOpen(open === i.id ? null : i.id)} style={s.line}>
                    <View style={[s.tick, { backgroundColor: u.tone }]} />
                    <T style={{ flex: 1 }}>{i.name}{i.packs > 1 ? ` × ${i.packs}` : ""}</T>
                    <T kind="small" style={{ color: u.tone, fontFamily: font.bodyBold }}>{u.label}</T>
                  </Pressable>
                  {open === i.id && (
                    <View style={s.actions}>
                      {place === "freezer" ? (
                        <Action label="Took it out" disabled={!!feed.busy} onPress={() => change(i, "took out")} />
                      ) : (
                        <>
                          <Action label="Finished" disabled={!!feed.busy} onPress={() => change(i, "finished")} />
                          <Action label="Opened" disabled={!!feed.busy} onPress={() => change(i, "opened")} />
                          <Action label="Froze it" disabled={!!feed.busy} onPress={() => change(i, "froze")} />
                        </>
                      )}
                    </View>
                  )}
                </View>
              );
            })}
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
