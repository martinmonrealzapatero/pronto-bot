// You: your streak and your week, going away, your settings and your data.
// Settings ask Pronto in plain words, so the same consent steps and
// confirmations apply as anywhere else (allergies need consent; leaving
// deletes everything); the answer appears in the chat. The "Your week"
// switch and going away are done directly.
import { useEffect, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { call, devMode, supabase } from "../lib/api";
import { useFeed } from "../lib/feed";
import { Action, Badge, Busy, Card, T, styles, ring, ringRound } from "../lib/ui";
import { color, font, glow, radius, size, space } from "../lib/theme";

// The last day away, from today, as YYYY-MM-DD in this phone's calendar.
function lastDay(daysAway: number) {
  const d = new Date();
  d.setDate(d.getDate() + daysAway - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const niceDay = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));

// Each row asks Pronto. The answer (and any follow-up question) appears in the chat.
const GROUPS: [string, [string, string][]][] = [
  ["Your meals", [
    ["Servings", "change how many people I cook for"],
    ["Cooking time", "change my cooking time"],
    ["Lunch and dinner", "which meals do I get ideas for?"],
    ["Allergies and diet", "which allergies or diet do you have saved for me?"],
  ]],
  ["Messages", [["Pause messages", "pause messages for a while"]]],
  ["Help", [
    ["What Pronto can do", "help"],
    ["Report a problem to Martin", "report"],
    ["Privacy and my data", "how is my data used?"],
  ]],
];

function Row({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityHint="Asks Pronto in the chat" disabled={disabled} onPress={onPress}
      style={({ pressed, focused }: any) => [s.row, pressed && { backgroundColor: color.glassStrong }, ringRound(focused), disabled && { opacity: 0.45 }]}>
      <Text style={s.rowText}>{label}</Text>
      <Text style={s.chevron} importantForAccessibility="no">›</Text>
    </Pressable>
  );
}

export default function Profile() {
  const feed = useFeed();
  useEffect(() => { feed.refresh().catch(() => {}); }, []);
  const [download, setDownload] = useState<"" | "busy" | "done" | string>("");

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

  const ask = (words: string) => { router.navigate("/"); feed.say(words).catch(() => {}); };
  const approved = feed.status === "approved";
  const busy = !!feed.busy;
  const streak = feed.week?.run ? Number(feed.week.run.match(/\d+/)?.[0] ?? 0) : 0;
  const week = feed.week;

  return (
    <ScrollView style={styles.page} contentContainerStyle={[styles.column, { paddingTop: space(14) }]}>
      <Badge label="You" />
      <T kind="hero" style={{ marginTop: space(3) }}>Your kitchen</T>
      {busy ? <Busy label={feed.busy} /> : null}
      {!!feed.error && <T style={{ color: color.danger, marginTop: space(3) }}>{feed.error}</T>}

      {approved && week && (
        <View style={s.bento}>
          <Card label="Your streak" style={streak >= 2 ? [s.tile, glow.mint, { borderColor: "rgba(123,227,162,0.35)" }] : s.tile}>
            <Text style={[s.big, { color: streak >= 2 ? color.mint : color.text }]}>{streak >= 2 ? streak : "–"}</Text>
            <T kind="small">{streak >= 2 ? "days in a row with your fridge up to date" : "Your streak starts on your second day in a row"}</T>
          </Card>
          <Card label="This week" style={s.tile}>
            {week.lines.length > 0 ? week.lines.map((l) => {
              const [n, ...rest] = l.split(" ");
              return (
                <View key={l}>
                  <Text style={s.mid}>{n}</Text>
                  <T kind="small">{rest.join(" ")}</T>
                </View>
              );
            }) : <T kind="small">Nothing logged this week yet, and that's fine.</T>}
          </Card>
        </View>
      )}
      {approved && week && (
        <T kind="small" style={{ marginTop: space(3) }}>{week.note} One missed day a week is forgiven, and days away don't count.</T>
      )}

      {approved && (
        <Card style={{ marginTop: space(8) }}>
          <T kind="heading">Going away?</T>
          {feed.awayUntil ? (
            <>
              <T>Away until {niceDay(feed.awayUntil)}. No ideas or reminders until you're back, and your streak waits for you.</T>
              <View style={{ alignItems: "flex-start", marginTop: space(2) }}>
                <Action label="I'm back" disabled={busy} onPress={() => feed.away("back").catch(() => {})} />
              </View>
            </>
          ) : (
            <>
              <T kind="small">Pronto stops ideas and reminders while you're away, and your streak is paused.</T>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space(2), marginTop: space(2) }}>
                {([["A few days", 3], ["A week", 7], ["Two weeks", 14]] as [string, number][]).map(([label, n]) => (
                  <Action key={label} label={label} disabled={busy} onPress={() => feed.away(lastDay(n)).catch(() => {})} />
                ))}
              </View>
              <T kind="small">Other dates: tell Pronto, for example "I'm away until the 20th".</T>
            </>
          )}
        </Card>
      )}

      {GROUPS.map(([title, rows]) => (
        <View key={title} style={{ marginTop: space(8) }}>
          <Text style={s.group}>{title}</Text>
          <View style={[s.list, glow.panel]}>
            {rows.map(([label, words], n) => (
              <View key={label} style={n > 0 && s.divider}><Row label={label} disabled={busy} onPress={() => ask(words)} /></View>
            ))}
          </View>
        </View>
      ))}

      <View style={{ marginTop: space(8) }}>
        <Text style={s.group}>Your week and streak</Text>
        <View style={[s.list, glow.panel, { padding: space(4), gap: space(3) }]}>
          <T kind="small">
            {feed.weekOn
              ? "On. You see your numbers and streak here, and Pronto adds a short summary on Sunday evening."
              : "Off. No weekly numbers or streak, and no Sunday summary."}
          </T>
          <View style={{ alignItems: "flex-start" }}>
            <Action kind="quiet" label={feed.weekOn ? "Turn off" : "Turn on"} disabled={busy} onPress={() => feed.setWeek(!feed.weekOn).catch(() => {})} />
          </View>
        </View>
      </View>

      <View style={{ marginTop: space(8) }}>
        <Text style={s.group}>Your data</Text>
        <View style={[s.list, glow.panel, { padding: space(4), gap: space(3) }]}>
          <T kind="small">A file with everything Pronto holds about you: your answers, fridge list, meals and messages. It's made when you ask and goes only to this device.</T>
          <View style={{ alignItems: "flex-start" }}>
            <Action label={download === "busy" ? "Preparing your file…" : "Download my data"} disabled={download === "busy"} onPress={downloadData} />
          </View>
          {download === "done" && <T kind="small">Downloaded. Check your downloads folder.</T>}
          {download && download !== "busy" && download !== "done" && <T kind="small" style={{ color: color.danger }}>{download}</T>}
        </View>
      </View>

      <View style={{ marginTop: space(8), gap: space(3), alignItems: "flex-start" }}>
        <Text style={s.group}>Leaving</Text>
        <Action kind="danger" label="Leave and delete my data" disabled={busy} onPress={() => ask("I want to leave the pilot and delete my data")} />
        {!devMode && <Action kind="quiet" label="Sign out on this device" onPress={() => supabase.auth.signOut().then(() => router.navigate("/"))} />}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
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
