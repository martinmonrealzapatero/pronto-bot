// Pilot people (Martin only, 21-23 Dec): sign-ups waiting for him, and invite
// links. An invite link lets its first person straight in; anyone later with
// the same link signs up and waits here. The server refuses everyone else.
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { call } from "../lib/api";
import { useFeed } from "../lib/feed";
import { T, styles } from "../lib/ui";
import { color, font, glow, radius, space } from "../lib/theme";

type Person = { id: string; status: string; name: string | null; country: string | null; email: string | null; invite: string | null; since: string };
type Data = { approved: number; cap: number; waiting: Person[]; invites: { code: string; used: boolean; by?: string | null; waiting: number }[] };

const linkFor = (code: string) => {
  const base = typeof location !== "undefined" ? `${location.origin}${process.env.EXPO_BASE_URL ?? ""}` : "";
  return `${base}/?invite=${code}`;
};
function ago(iso: string) {
  const m = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
}

export default function People() {
  const feed = useFeed();
  const [d, setD] = useState<Data | null>(null);
  const [busy, setBusy] = useState("");
  const [copied, setCopied] = useState("");
  const [error, setError] = useState("");
  const load = (p: Promise<Data>) => p.then(setD).catch((e) => setError(e?.message ?? "Couldn't load.")).finally(() => setBusy(""));
  useEffect(() => { if (!feed.status) feed.refresh().catch(() => {}); load(call<Data>("people")); }, []);
  if (!feed.owner) return <ScrollView style={styles.page}><T style={{ padding: space(6) }}>Nothing here.</T></ScrollView>;

  async function share(code: string) {
    const url = linkFor(code);
    const text = `Join me in the Tavola pilot: dinner ideas from what's in your fridge. ${url}`;
    try {
      if ((navigator as any).share) await (navigator as any).share({ text });
      else { await navigator.clipboard.writeText(text); setCopied(code); }
    } catch { /* closed the share sheet */ }
  }

  return (
    <ScrollView style={styles.page} contentContainerStyle={[styles.column, { paddingTop: space(12), paddingBottom: space(30) }]}>
      <Pressable accessibilityRole="button" onPress={() => router.navigate("/profile")}><Text style={s.back}>‹ Profile</Text></Pressable>
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginTop: space(3) }}>
        <T kind="hero">Pilot people</T>
        {d && <Text style={s.count}>{d.approved} of {d.cap} in</Text>}
      </View>
      {!!error && <T style={{ color: color.danger }}>{error}</T>}

      <Text style={s.label}>Waiting for you</Text>
      {d && d.waiting.length === 0 && <T kind="small">Nobody is waiting. You get a notification for every new request.</T>}
      {d?.waiting.map((p) => (
        <View key={p.id} style={[s.card, glow.panel]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
            <View style={s.avatar}><Text style={s.avatarText}>{(p.name ?? "?").slice(0, 1).toUpperCase()}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={s.name}>{p.name ?? "No name"}{p.country ? ` · ${p.country}` : ""}</Text>
              <Text style={s.sub}>{[p.email, ago(p.since), p.invite ? `invite already used (${p.invite})` : "no invite", p.status === "waitlisted" ? "not now" : ""].filter(Boolean).join(" · ")}</Text>
            </View>
          </View>
          <View style={{ flexDirection: "row", gap: space(2) }}>
            <Pressable accessibilityRole="button" disabled={!!busy} onPress={() => { setBusy(p.id); load(call<Data>("people_decide", { id: p.id, let_in: false })); }} style={[s.btn, s.btnQuiet]}>
              <Text style={s.btnQuietText}>Not now</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={!!busy} onPress={() => { setBusy(p.id); load(call<Data>("people_decide", { id: p.id, let_in: true })); }} style={[s.btn, s.btnDark]}>
              <Text style={s.btnDarkText}>{busy === p.id ? "…" : "Let in"}</Text>
            </Pressable>
          </View>
        </View>
      ))}

      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: space(6) }}>
        <Text style={[s.label, { marginTop: 0 }]}>Invites</Text>
        <Pressable accessibilityRole="button" disabled={!!busy} onPress={() => { setBusy("new"); load(call<Data & { code: string }>("invite_new")); }} style={s.newBtn}>
          <Text style={s.newText}>{busy === "new" ? "Making…" : "+ New invite"}</Text>
        </Pressable>
      </View>
      <View style={[s.card, glow.panel, { gap: 0, paddingVertical: space(1) }]}>
        {d && d.invites.length === 0 && <T kind="small" style={{ paddingVertical: space(3) }}>No invites yet. Make one and share its link.</T>}
        {d?.invites.map((i, n) => (
          <View key={i.code} style={[s.invite, n > 0 && { borderTopWidth: 1, borderTopColor: color.edge }]}>
            <View style={{ flex: 1 }}>
              <Text style={s.code}>{i.code}</Text>
              <Text style={s.sub}>{i.used ? `Used${i.by ? ` by ${i.by}` : ""}${i.waiting ? ` · ${i.waiting} friend${i.waiting === 1 ? "" : "s"} waiting` : ""}` : "Not used yet"}</Text>
            </View>
            {!i.used && (
              <Pressable accessibilityRole="button" accessibilityLabel={`Share the link for ${i.code}`} onPress={() => share(i.code)} style={s.share}>
                <Text style={s.shareText}>{copied === i.code ? "Copied" : "Share link"}</Text>
              </Pressable>
            )}
          </View>
        ))}
      </View>
      <T kind="small" style={{ marginTop: space(3) }}>
        Each invite link lets its first person straight in. Anyone else who opens it later (say, a friend it was forwarded to) can still sign up, and waits for your Let in. Only you see this page.
      </T>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  back: { fontFamily: font.bodyBold, fontSize: 16, color: color.text },
  count: { fontFamily: font.bodyBold, fontSize: 16, color: color.mint },
  label: { fontFamily: font.bodyBold, fontSize: 12, letterSpacing: 0.8, textTransform: "uppercase", color: color.muted, marginTop: space(6), marginBottom: space(2) },
  card: { backgroundColor: color.deep, borderRadius: radius.l, padding: space(4), gap: space(3), marginBottom: space(3) },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: color.leaf, alignItems: "center", justifyContent: "center" },
  avatarText: { fontFamily: font.display, fontSize: 18, color: "#0F2A1D" },
  name: { fontFamily: font.bodyBold, fontSize: 16, color: color.text },
  sub: { fontFamily: font.body, fontSize: 13, color: color.muted },
  btn: { flex: 1, height: 48, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  btnQuiet: { borderWidth: 1.5, borderColor: color.edgeStrong },
  btnQuietText: { fontFamily: font.bodyBold, fontSize: 15, color: color.text },
  btnDark: { backgroundColor: "#0F2A1D" },
  btnDarkText: { fontFamily: font.bodyBold, fontSize: 15, color: "#FFFFFF" },
  newBtn: { borderWidth: 1.5, borderColor: color.text, borderRadius: radius.pill, paddingHorizontal: space(4), height: 40, justifyContent: "center" },
  newText: { fontFamily: font.bodyBold, fontSize: 14, color: color.text },
  invite: { flexDirection: "row", alignItems: "center", paddingVertical: space(3) },
  code: { fontFamily: font.bodyBold, fontSize: 16, letterSpacing: 3, color: color.text },
  share: { backgroundColor: color.leaf, borderRadius: radius.pill, paddingHorizontal: space(4), height: 40, justifyContent: "center" },
  shareText: { fontFamily: font.bodyBold, fontSize: 14, color: color.mint },
});
