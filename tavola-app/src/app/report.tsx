// Report a problem (Martin, 18 November: its own tab during the pilot). What
// happened, what you expected, and optional screenshots or screen recordings. It goes to Martin
// on Telegram so he can fix it, and is kept 30 days (without the screenshot)
// for the nightly fix run.
import { useEffect, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { call, uploadReportFile } from "../lib/api";
import { Attachment, pickMedia } from "../lib/receipt";
import { Action, Busy, Card, T, styles } from "../lib/ui";
import { cameFrom, placeName } from "../lib/back";
import { color, font, radius, size, space } from "../lib/theme";

// The screen they were on before opening this tab (set by the tab bar).
export let reportFrom = "";
export function setReportFrom(path: string) { reportFrom = path; }

// The draft survives leaving the tab (Martin, 29 Nov: going to another section
// and back lost everything). Kept for 10 minutes after the last change. The
// words are also kept in this browser so a page reload doesn't lose them;
// screenshots and recordings stay in memory only (too big for the browser).
const KEEP_MS = 10 * 60 * 1000;
const STORE = "tavola.report.draft";
const MAX_FILES = 5;
const MAX_IMAGE = 5 * 1024 * 1024;
const MAX_VIDEO = 50 * 1024 * 1024;
type Draft = { what: string; expected: string; files: Attachment[]; at: number };
let draft: Draft = { what: "", expected: "", files: [], at: 0 };

function loadDraft(): Draft {
  if (draft.at && Date.now() - draft.at < KEEP_MS) return draft;
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? "null");
    if (saved && Date.now() - saved.at < KEEP_MS) return { what: saved.what ?? "", expected: saved.expected ?? "", files: [], at: saved.at };
  } catch {}
  return { what: "", expected: "", files: [], at: 0 };
}
function saveDraft(d: Omit<Draft, "at">) {
  const empty = !d.what && !d.expected && !d.files.length;
  draft = { ...d, at: empty ? 0 : Date.now() };
  try {
    if (empty) localStorage.removeItem(STORE);
    else localStorage.setItem(STORE, JSON.stringify({ what: d.what, expected: d.expected, at: draft.at }));
  } catch {}
}

const mb = (n: number) => `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`;

export default function Report() {
  const [start] = useState(loadDraft);
  const [what, setWhat] = useState(start.what);
  const [expected, setExpected] = useState(start.expected);
  const [files, setFiles] = useState<Attachment[]>(start.files);
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => { if (state === "idle" || state === "error") saveDraft({ what, expected, files }); }, [what, expected, files, state]);

  const add = async () => {
    setNote("");
    const picked = await pickMedia().catch(() => [] as Attachment[]);
    const ok: Attachment[] = [];
    const notes: string[] = [];
    for (const a of picked) {
      if (a.video ? a.bytes > MAX_VIDEO : a.bytes > MAX_IMAGE) {
        notes.push(a.video ? `A recording is too big (${mb(a.bytes)}, 50 MB at most). Try a shorter one.` : `A screenshot is too big (${mb(a.bytes)}).`);
      } else ok.push(a);
    }
    const room = MAX_FILES - files.length;
    if (ok.length > room) notes.push(`You can add up to ${MAX_FILES} in total.`);
    if (ok.length) setFiles([...files, ...ok.slice(0, Math.max(0, room))]);
    if (notes.length) setNote(notes.join(" "));
  };

  const clear = () => { setWhat(""); setExpected(""); setFiles([]); setNote(""); saveDraft({ what: "", expected: "", files: [] }); };

  const send = async () => {
    setState("sending");
    setProgress("Sending to Martin…");
    let id: string;
    try {
      ({ id } = await call<{ id: string }>("report", { what, expected, screen: reportFrom || "unknown", files: files.length }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "It didn't send. Try again.");
      setState("error");
      return;
    }
    // The report is in; now each attachment, one at a time.
    let failed = 0;
    for (let i = 0; i < files.length; i++) {
      setProgress(files.length > 1 ? `Sending attachment ${i + 1} of ${files.length}…` : files[i].video ? "Sending your recording…" : "Sending your screenshot…");
      try {
        await uploadReportFile({ report: id, n: i + 1, of: files.length }, files[i].blob, files[i].type);
      } catch { failed++; }
    }
    setNote(failed ? `Your report was sent, but ${failed === 1 ? "one attachment" : `${failed} attachments`} didn't go through.` : "");
    saveDraft({ what: "", expected: "", files: [] });
    setState("sent");
  };

  if (state === "sent") {
    return (
      <ScrollView contentContainerStyle={[styles.column, { paddingTop: space(16) }]}>
        <T kind="hero">Thank you!</T>
        <T style={{ marginTop: space(3) }}>We have your report. We work on reports overnight, and if it's fixed, Pronto will tell you the next morning.</T>
        {!!note && <T kind="small" style={{ marginTop: space(2), color: color.soon }}>{note}</T>}
        <View style={{ marginTop: space(6), gap: space(3) }}>
          <Action kind="strong" label={placeName(cameFrom(["/report"]))} onPress={() => { clear(); setState("idle"); router.navigate(cameFrom(["/report"]) as any); }} />
          <Action kind="quiet" label="Report something else" onPress={() => { clear(); setState("idle"); }} />
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={[styles.column, { paddingTop: space(16), paddingBottom: space(28) }]} keyboardShouldPersistTaps="handled">
      <T kind="hero">Report a problem</T>
      <View style={{ alignSelf: "flex-start", marginTop: space(2), backgroundColor: color.leaf, borderRadius: 999, paddingVertical: 6, paddingHorizontal: space(3) }}>
        <Text style={{ fontFamily: font.bodyBold, fontSize: size.xs, color: "#0B4A30" }}>Only during the pilot</Text>
      </View>
      <T kind="small" style={{ marginTop: space(2) }}>This tab is here while we test Tavola together, so we can fix things fast. Something wrong, confusing or broken? Tell us here. Martin gets it, and we keep what you write for 30 days so we can fix it. Please don't include private details, in the text, screenshots or recordings.</T>

      <Card style={{ marginTop: space(5), gap: space(2) }}>
        <T kind="heading">What went wrong?</T>
        <TextInput value={what} onChangeText={setWhat} multiline placeholder="For example: I said I opened the rocket and it disappeared from my fridge"
          placeholderTextColor={color.muted} accessibilityLabel="What went wrong" style={s.box} maxLength={1000} />
        <T kind="heading" style={{ marginTop: space(3) }}>What did you expect? <T kind="small">(optional)</T></T>
        <TextInput value={expected} onChangeText={setExpected} multiline placeholder="For example: the rocket should stay, marked as opened"
          placeholderTextColor={color.muted} accessibilityLabel="What did you expect" style={[s.box, { minHeight: 70 }]} maxLength={600} />
        <T kind="heading" style={{ marginTop: space(3) }}>Screenshots or screen recordings <T kind="small">(optional, helps a lot)</T></T>
        {files.length > 0 && (
          <View style={s.grid}>
            {files.map((f, i) => (
              <View key={f.uri + i} style={s.tile}>
                {f.video ? (
                  <View style={[s.thumb, s.videoThumb]} accessibilityLabel={`Screen recording, ${mb(f.bytes)}`}>
                    <Text style={{ fontSize: 26, color: color.mint }}>▶</Text>
                    <Text style={{ fontFamily: font.body, fontSize: size.xs, color: color.muted }}>{mb(f.bytes)}</Text>
                  </View>
                ) : (
                  <Image source={{ uri: f.uri }} style={s.thumb} accessibilityLabel={`Screenshot ${i + 1}`} resizeMode="cover" />
                )}
                <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${f.video ? "recording" : "screenshot"} ${i + 1}`} hitSlop={8}
                  onPress={() => setFiles(files.filter((_, j) => j !== i))} style={s.remove}>
                  <Text style={{ color: "#FFFFFF", fontFamily: font.bodyBold, fontSize: size.s }}>✕</Text>
                </Pressable>
              </View>
            ))}
          </View>
        )}
        {files.length < MAX_FILES && (
          <Action kind="plain" label={files.length ? "Add more" : "📷 Add screenshots or recordings"} hint={`Choose pictures or screen recordings from your phone (up to ${MAX_FILES}, recordings up to 50 MB each)`} onPress={add} />
        )}
        {!!note && <T kind="small" style={{ color: color.soon }}>{note}</T>}
      </Card>

      {state === "error" && <T style={{ color: color.danger, marginTop: space(3) }}>{error}</T>}
      {state === "sending" ? <Busy label={progress} /> : (
        <View style={{ marginTop: space(5) }}>
          <Action kind="strong" label="Send to Martin" disabled={what.trim().length < 3} onPress={send} />
        </View>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  box: {
    minHeight: 110, borderRadius: radius.m, borderWidth: 1, borderColor: color.edgeStrong, backgroundColor: color.glass,
    padding: space(3), color: color.text, fontFamily: font.body, fontSize: size.m, textAlignVertical: "top",
  },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space(2) },
  tile: { width: 92, height: 140 },
  thumb: { width: 92, height: 140, borderRadius: radius.m, backgroundColor: color.glassStrong, borderWidth: 1, borderColor: color.edge },
  videoThumb: { alignItems: "center", justifyContent: "center", gap: 4 },
  remove: { position: "absolute", top: 4, right: 4, width: 26, height: 26, borderRadius: 13, backgroundColor: "rgba(18,32,26,0.75)", alignItems: "center", justifyContent: "center" },
});
