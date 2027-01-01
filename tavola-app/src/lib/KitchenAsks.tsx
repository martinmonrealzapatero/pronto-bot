// Three questions that left the sign-up because it was too long (Martin, 28 Dec): when they eat at
// home, what they cook with, and the basics they always have. Asked over the app while the first
// receipt is read, all together. Skipped: the ones still open come back together each time Tavola opens
// (after 30 minutes away, and never on top of rating a meal) until all are answered (Martin, 1 Jan). Each answer is saved as they go. Canvas "Tavola first run", last row.
import { createElement, useEffect, useRef, useState } from "react";
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, usePathname } from "expo-router";
import { Part, Times, useFeed } from "./feed";
import { Btn, C, Ic, IcBox, PATH, Page, firstWin, font, useFirstWin } from "./first-run";
import { AWAY_MS, askedThisOpen, noteAsked } from "./one-question";
import { rateIsOpen, rateSettled } from "./RateMeal";
import { radius } from "./theme";
import { track } from "./track";

const BASE = `${process.env.EXPO_PUBLIC_SUPABASE_URL ?? ""}/storage/v1/object/public/photos`;
const ing = (k: string) => ({ uri: `${BASE}/ingredients/${k}/t.jpg` });
const food = (k: string) => ({ uri: `${BASE}/foods/${k}/m.jpg` });
const TOOL_ICON: Record<string, string> = {
  hob: "M4 14h16v6H4zM7 14v-2a5 5 0 0 1 10 0v2M12 4v3", oven: "M3 4h18v16H3zM3 9h18M7 13h10v4H7z", microwave: "M2 5h20v14H2zM5 8h11v8H5zM19 9v1M19 13v1",
  air_fryer: "M6 4h12l2 16H4zM9 9h6M10 14h4", blender: "M8 3h8l-1 11H9zM9 14h6v3H9zM8 17h8v4H8z", grill_pan: "M3 8h15v10H3zM18 13h4M7 8v10M11 8v10M15 8v10",
  small_freezer: "M12 3v18M4.5 7.5l15 9M19.5 7.5l-15 9M9 4l3 3 3-3M9 20l3-3 3 3", big_freezer: "M5 3h14v18H5zM5 10h14M8 6v2M8 13v4",
};
const TOOLS: [string, string][] = [["hob", "Stovetop"], ["oven", "Oven"], ["microwave", "Microwave"], ["air_fryer", "Air fryer"], ["blender", "Blender"], ["grill_pan", "Grill pan"], ["small_freezer", "Small freezer"], ["big_freezer", "Big freezer"]];
// Kitchen basics: the app's own food photos (foods/ and ingredients/ in storage).
const BASICS: [string, string, { uri: string }][] = [
  ["olive_oil", "Olive oil", ing("olive_oil")], ["salt_pepper", "Salt & pepper", ing("black_peppercorns")], ["garlic", "Garlic", ing("garlic")],
  ["onions", "Onions", ing("onions")], ["rice", "Rice", ing("rice")], ["pasta", "Pasta", ing("spaghetti")],
  ["lemons", "Lemons", ing("lemons")], ["eggs", "Eggs", ing("eggs")], ["flour", "Flour", ing("wheat_flour")],
  ["passata", "Passata", food("passata")], ["spices", "Spices", ing("cumin_seeds")], ["chilli_flakes", "Chilli flakes", ing("dried_chilli_flakes")],
];

type Step = "week" | "tools" | "basics" | "times";
const ALL: Step[] = ["week", "tools", "basics"];
const META: Record<Step, { eyebrow: string; title: string; short: string; icon: string }> = {
  week: { eyebrow: "Your week", title: "When do you eat at home?", short: "When you eat at home", icon: PATH.date },
  tools: { eyebrow: "Your kitchen", title: "What do you have in your kitchen?", short: "What you cook with", icon: PATH.pot },
  basics: { eyebrow: "Your basics", title: "Which basics do you always have?", short: "Your basics", icon: PATH.food },
  // Not one of ALL: asked once while a later receipt is read (ReceiptAsks in _layout.tsx), never pending.
  times: { eyebrow: "Your mealtimes", title: "What time do you usually eat?", short: "Your mealtimes", icon: PATH.clock },
};
const COOKERS = ["hob", "oven", "microwave", "air_fryer"];
const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

// ---------------------------------------------------------------- what is open
// receipt: over the receipt being read; plain: from the reminder or Profile.
type Open = { mode: "receipt" | "plain"; steps: Step[] } | null;
let open: Open = null;
let seenNow = false; // asked in this visit, so the reminder waits for the next one
let reminding = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());
const setOpen = (v: Open) => { open = v; if (v) seenNow = true; else noteAsked(); emit(); };
function useOpen() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((n) => n + 1); listeners.add(f); return () => { listeners.delete(f); }; }, []);
}
// Home keeps "How was your meal?" back while one of these is up.
export function useKitchenAsksUp() { useOpen(); return reminding || !!open; }
export function openKitchenAsks(left: string[]) { setOpen({ mode: "plain", steps: left.length ? ALL.filter((k) => left.includes(k)) : ALL }); }
// When they eat (Martin, 1 Jan 2027, canvas "Tavola first run", last row). Opening it over a receipt
// counts as asked: it never comes back on its own, and Profile, Notifications has it.
export function openMealtimes(mode: "receipt" | "plain") { setOpen({ mode, steps: ["times"] }); track("feature_used", { feature: "mealtimes", result: mode === "receipt" ? "shown" : "opened" }); }
export const pendingText = (n: number) => `Pending: answer ${n} ${n === 1 ? "question" : "questions"}`;

// Mounted once, over every tab.
export function KitchenAsks() {
  const feed = useFeed();
  useOpen();
  const path = usePathname();
  const win = useFirstWin();
  const asks = feed.asks;
  const left = ALL.filter((k) => asks?.left.includes(k));
  const reading = feed.reading?.state === "reading";
  // The first receipt: straight to the questions, once. Opening them is noted at once, so closing
  // the app halfway counts as a skip and brings the reminder.
  useEffect(() => {
    if (!reading || !left.length || asks?.later || open) return;
    setOpen({ mode: "receipt", steps: left });
    track("feature_used", { feature: "kitchen_asks", result: "shown" });
    feed.kitchenAsks({ later: "shown" }).catch(() => {});
  }, [reading, left.length, asks?.later]);
  // Opened straight on the receipt screen: which questions are open isn't known yet.
  useEffect(() => { if (reading && !asks) feed.refresh().catch(() => {}); }, [reading]);
  // An iPhone keeps the app where it was: back after 30 minutes counts as opening it again.
  useEffect(() => {
    if (typeof document === "undefined") return;
    let away = 0;
    const f = () => { if (document.visibilityState === "hidden") away = Date.now(); else if (away && Date.now() - away >= AWAY_MS && !open) { seenNow = false; emit(); } };
    document.addEventListener("visibilitychange", f);
    return () => document.removeEventListener("visibilitychange", f);
  }, []);
  const due = !!left.length && !!asks?.later && !seenNow && !open && path === "/" && !(feed.tour && (win === "" || win === "1")) && !reading;
  useEffect(() => {
    if (!due || reminding) return;
    // After Home has settled, and never on top of "How was your meal?".
    let off = false;
    let t: ReturnType<typeof setTimeout>;
    const show = async () => {
      await rateSettled();
      if (off) return;
      // One question each time the app opens: this one waits for the next time.
      if (askedThisOpen()) { seenNow = true; emit(); return; }
      if (rateIsOpen()) { t = setTimeout(show, 1000); return; } // a thank-you note still up: after it
      noteAsked();
      reminding = true; seenNow = true; emit();
      track("feature_used", { feature: "kitchen_asks", result: "reminded" });
      feed.kitchenAsks({ later: "reminded" }).catch(() => {});
    };
    t = setTimeout(show, 700);
    return () => { off = true; clearTimeout(t); };
  }, [due]);
  const closeReminder = () => { reminding = false; noteAsked(); emit(); };
  return (
    <>
      <Modal visible={!!open} animationType="slide" onRequestClose={() => setOpen(null)}>
        {open && <Questions key={open.mode + open.steps.join()} mode={open.mode} steps={open.steps} onClose={() => setOpen(null)} />}
      </Modal>
      <Modal visible={reminding && !open} transparent animationType="slide" onRequestClose={closeReminder}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)" }} accessibilityLabel="Not now" onPress={closeReminder} />
        <View style={s.sheet} accessibilityViewIsModal>
          <View style={{ width: "100%", maxWidth: 520, alignSelf: "center", gap: 14 }}>
            <View style={{ alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: "#E3EAE6" }} />
            <Text accessibilityRole="header" style={[s.h1dark, { fontSize: 26, lineHeight: 29, marginTop: 4 }]}>{left.length} quick {left.length === 1 ? "question" : "questions"} left</Text>
            <Text style={s.lead}>So Pronto only suggests dishes your kitchen can make.</Text>
            <View>
              {left.map((k, i) => <View key={k} style={[s.row, i > 0 && { borderTopWidth: 1, borderTopColor: "#EEF3F0" }]}><IcBox d={META[k].icon} /><Text style={s.q}>{META[k].short}</Text></View>)}
            </View>
            <Btn kind="green" label="Answer now" onPress={() => { reminding = false; openKitchenAsks(left); }} />
            <Pressable accessibilityRole="button" onPress={closeReminder} style={{ height: 44, alignItems: "center", justifyContent: "center" }}><Text style={[s.q, { fontSize: 15, color: C.muted }]}>Not now</Text></Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

// ---------------------------------------------------------------- the questions
function Questions({ mode, steps, onClose }: { mode: "receipt" | "plain"; steps: Step[]; onClose: () => void }) {
  const feed = useFeed();
  const had = feed.asks?.answers;
  const [at, setAt] = useState(0);
  const [lunches, setLunches] = useState<number[]>(had?.lunches ?? []);
  const [evenings, setEvenings] = useState<number[]>(had?.evenings ?? []);
  const [tools, setTools] = useState<string[]>(had?.tools ?? []);
  const [basics, setBasics] = useState<string[]>(had?.basics ?? []);
  const [none, setNone] = useState(!!feed.asks && !feed.asks.left.includes("basics") && !had?.basics.length);
  const [times, setTimes] = useState<Times>(had?.times ?? {});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const page = useRef<any>(null);
  useEffect(() => { page.current?.scrollTo({ y: 0, animated: false }); }, [at]);
  const state = feed.reading?.state;
  const receipt = mode === "receipt";
  const pct = useReadingPct(state === "reading");
  const read = state === "done";

  if (at >= steps.length) return <StillReading state={state} pct={pct} onClose={onClose} />;
  const step = steps[at], last = at === steps.length - 1;
  const todo = step === "week" ? (!lunches.length && !evenings.length ? "Tap the days you eat at home." : "")
    : step === "tools" ? (!tools.length ? "Tap everything you have." : !tools.some((t) => COOKERS.includes(t)) ? "Tap what you cook with too." : "")
    : step === "basics" && !basics.length && !none ? "Tap the basics you always have." : "";
  const rows = feed.asks?.rows ?? { lunch: [], dinner: [] };
  const unanswered = step === "times" && MEALS.some(([m]) => rows[m].some((p) => !times[m]?.[p]));
  // Leaving: the receipt's own screen when its answer is there, else the page that waits for it.
  const leave = () => { if (!receipt) return onClose(); setAt(steps.length); };
  async function next() {
    if (todo || unanswered || busy) return;
    setBusy(true); setError("");
    try {
      await feed.kitchenAsks(step === "week" ? { lunches, evenings } : step === "tools" ? { tools } : step === "times" ? { times } : { basics });
      if (!last) setAt(at + 1); else if (receipt && state !== "reading") toList(onClose, state); else leave();
    } catch (e: any) { setError(e?.message ?? "That didn't save. Try again."); }
    setBusy(false);
  }
  const skip = () => { track("feature_used", { feature: step === "times" ? "mealtimes" : "kitchen_asks", result: "skipped" }); if (receipt && state !== "reading") toList(onClose, state); else leave(); };
  return (
    <ScrollView ref={page} style={{ flex: 1, backgroundColor: C.page }} contentContainerStyle={{ flexGrow: 1 }}>
      <View style={[s.band, step === "times" && { borderBottomLeftRadius: 24, borderBottomRightRadius: 24 }]} />
      <View style={s.column}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 }}>
          {at > 0 && <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={() => setAt(at - 1)} style={{ width: 28, height: 44, justifyContent: "center" }}><Ic d={PATH.back} px={22} tone={C.mint} w={2.2} /></Pressable>}
          <View style={{ flex: 1, gap: 8 }} accessibilityLiveRegion="polite">
            {receipt && (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                {read && <Ic d={PATH.tick} px={16} tone={C.mint} w={3} />}
                <Text style={s.status}>{read ? "Your receipt is read" : state === "reading" ? "Reading your receipt…" : "Pronto wrote about your receipt"}</Text>
              </View>
            )}
            <View style={s.track}><View style={[s.fill, { width: `${receipt ? (state === "reading" ? pct : 100) : Math.round(((at + 1) / steps.length) * 100)}%` as any }]} /></View>
          </View>
          <Pressable accessibilityRole="button" onPress={skip} style={{ minHeight: 44, justifyContent: "center", paddingLeft: 6 }}><Text style={s.status}>{step === "times" ? (receipt ? "Skip" : "Close") : feed.asks?.left.length ? "Skip for now" : "Close"}</Text></Pressable>
        </View>
        <View style={{ gap: 6 }}>
          <Text style={s.eyebrow}>{steps.length > 1 ? `${at + 1} of ${steps.length} · ` : ""}{META[step].eyebrow}</Text>
          <Text accessibilityRole="header" style={s.h1}>{META[step].title}</Text>
        </View>

        {step === "week" && (
          <View style={s.card}>
            <Days title="Lunch, at home or packed" days={lunches} set={setLunches} />
            <View style={{ height: 1, backgroundColor: "#EEF3F0" }} />
            <Days title="Dinner" days={evenings} set={setEvenings} />
          </View>
        )}
        {step === "times" && (
          <View style={[s.card, { borderRadius: 16, paddingVertical: 20, gap: 20 }]}>
            {MEALS.filter(([m]) => rows[m].length).map(([m, name], i) => (
              <View key={m} style={[{ gap: 10 }, i > 0 && { borderTopWidth: 1, borderTopColor: "#EEF3F0", paddingTop: 18 }]}>
                <Text accessibilityRole="header" aria-level={2} style={[s.q, { fontSize: 17, marginBottom: 2 }]}>{name}</Text>
                {rows[m].map((p) => <TimeRow key={p} meal={m} part={p} value={times[m]?.[p] ?? ""} set={(v) => setTimes({ ...times, [m]: { ...times[m], [p]: v } })} />)}
              </View>
            ))}
          </View>
        )}
        {step === "tools" && (
          <View style={s.grid2}>
            {TOOLS.map(([k, l]) => {
              const on = tools.includes(k);
              return (
                <Pressable key={k} accessibilityRole="checkbox" accessibilityState={{ checked: on }} aria-checked={on} onPress={() => setTools(toggle(tools, k))} style={[s.tool, { borderColor: on ? C.green : C.white }]}>
                  <Ic d={TOOL_ICON[k]} px={26} w={1.8} />
                  <Text style={s.toolText}>{l}</Text>
                  {on && <View style={s.badgeTick}><Text style={s.tick}>✓</Text></View>}
                </Pressable>
              );
            })}
          </View>
        )}
        {step === "basics" && (
          <View style={[s.card, { padding: 12 }]}>
            <View style={[s.grid2, { rowGap: 8 }]}>
              {BASICS.map(([k, l, src]) => {
                const on = basics.includes(k);
                return (
                  <Pressable key={k} accessibilityRole="checkbox" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={l} onPress={() => { setNone(false); setBasics(toggle(basics, k)); }} style={[s.basic, { borderColor: on ? C.green : "#E3EAE6" }]}>
                    <Image source={src} style={{ width: "100%", height: 56 }} resizeMode="cover" />
                    <Text numberOfLines={1} style={[s.basicText, { backgroundColor: on ? C.soft : C.white }]}>{l}</Text>
                    {on && <View style={[s.badgeTick, { top: 5, right: 5, borderWidth: 2, borderColor: C.white }]}><Text style={s.tick}>✓</Text></View>}
                  </Pressable>
                );
              })}
            </View>
            <View style={{ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 4 }}>
              <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: none }} aria-checked={none} onPress={() => { setNone(!none); setBasics([]); }} style={{ minHeight: 44, justifyContent: "center" }}><Text style={[s.linkText, !none && { color: C.muted }]}>{none ? "✓ None of these" : "None of these"}</Text></Pressable>
              <Pressable accessibilityRole="button" onPress={() => { setNone(false); setBasics(BASICS.map((b) => b[0])); }} style={{ minHeight: 44, justifyContent: "center" }}><Text style={s.linkText}>I have all of these</Text></Pressable>
            </View>
          </View>
        )}

        <View style={{ flexGrow: 1, minHeight: 12 }} />
        {!!error && <Text style={[s.todo, { color: "#B42318" }]}>{error}</Text>}
        <View accessibilityLiveRegion="polite">{!!todo && <Text style={s.todo}>{todo}</Text>}</View>
        <Btn label={busy ? "Saving…" : !last ? "Next" : receipt && read ? readLabel() : "Done"} disabled={busy || !!todo || unanswered} onPress={next} style={{ marginBottom: 24 }} />
      </View>
    </ScrollView>
  );
}
// Where the receipt's answer is. In the first run its foods are in the kitchen as soon as it's
// read, so that opens; otherwise the list to check, or what Pronto said about the photo.
const firstRun = () => ["receipt", "kitchen"].includes(firstWin());
function toList(close: () => void, state?: string) { close(); router.navigate(state === "done" && firstRun() ? "/fridge" : "/receipt"); }
const readLabel = () => (firstRun() ? "See my kitchen" : "Check my list");

// How far the reading is: quick at first, never full before it's done (usually 20 to 60 seconds).
function useReadingPct(on: boolean) {
  const t0 = useRef(Date.now());
  const [pct, setPct] = useState(5);
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => setPct(Math.round(95 * (1 - Math.exp(-(Date.now() - t0.current) / 18_000)))), 500);
    return () => clearInterval(id);
  }, [on]);
  return Math.max(5, pct);
}

// Finished or skipped before the receipt is read.
function StillReading({ state, pct, onClose }: { state?: string; pct: number; onClose: () => void }) {
  const waiting = state === "reading";
  const title = waiting ? "Pronto is still reading your receipt" : state === "done" ? (firstRun() ? "Your kitchen is ready" : "Your list is ready") : state === "other" ? "Pronto wrote about your receipt" : "That receipt didn't go through";
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.page }} contentContainerStyle={{ flexGrow: 1 }}>
      <Page>
        <Image source={{ uri: `${BASE}/dishes/risotto_milanese/m.jpg` }} style={{ width: "100%", height: 300, borderRadius: 28, backgroundColor: C.leaf }} resizeMode="cover" accessibilityIgnoresInvertColors />
        <View style={{ gap: 14, marginTop: 10 }} accessibilityLiveRegion="polite">
          <Text accessibilityRole="header" style={s.h1dark}>{title}</Text>
          <View style={[s.track, { height: 6, flex: undefined, backgroundColor: "#D5E3DA" }]}><View style={{ height: 6, borderRadius: 3, backgroundColor: C.green, width: `${waiting ? pct : 100}%` as any }} /></View>
        </View>
        <View style={{ flexGrow: 1 }} />
        <Btn kind="green" label={state === "other" ? "See it" : state === "failed" ? "Try again" : readLabel()} disabled={waiting} onPress={() => toList(onClose, state)} />
        {waiting && <Pressable accessibilityRole="button" onPress={onClose} style={{ height: 44, alignItems: "center", justifyContent: "center" }}><Text style={[s.q, { fontSize: 15, color: C.muted }]}>Look around meanwhile</Text></Pressable>}
      </Page>
    </ScrollView>
  );
}

// Weekdays or weekends of one meal: a time from the phone's own list, or "It varies". Empty until chosen.
const MEALS: ["lunch" | "dinner", string, number, number][] = [["lunch", "Lunch", 11 * 60, 16 * 60], ["dinner", "Dinner", 18 * 60, 23 * 60]];
const halfHours = (from: number, to: number) => { const out: string[] = []; for (let t = from; t <= to; t += 30) out.push(`${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`); return out; };
function TimeRow({ meal, part, value, set }: { meal: "lunch" | "dinner"; part: Part; value: string; set: (v: string) => void }) {
  const [, name, from, to] = MEALS.find(([m]) => m === meal)!;
  const varies = value === "varies", chosen = !!value && !varies;
  const label = part === "weekdays" ? "Weekdays" : "Weekends";
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Text style={{ width: 80, fontFamily: font.body, fontSize: 15, color: C.muted }}>{label}</Text>
      <View style={{ flex: 1 }}>
        {createElement("select", {
          "aria-label": `${name}, ${label.toLowerCase()}: time`, value: chosen ? value : "", onChange: (e: any) => set(e.target.value),
          style: { appearance: "none", WebkitAppearance: "none", display: "block", width: "100%", height: 48, boxSizing: "border-box", borderRadius: radius.btn, border: `1.5px solid ${chosen ? C.forest : C.line}`,
            backgroundColor: chosen ? C.forest : C.white, color: chosen ? C.white : C.muted, padding: "0 32px 0 13px", margin: 0, fontFamily: font.bodyBold, fontSize: 16, cursor: "pointer" },
        }, createElement("option", { value: "" }, "Time"), ...halfHours(from, to).map((t) => createElement("option", { key: t, value: t }, t)))}
        <View style={{ position: "absolute", right: 11, top: 16, pointerEvents: "none" }}><Ic d={PATH.down} px={16} tone={chosen ? C.mint : C.muted} w={2.4} /></View>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`${name}, ${label.toLowerCase()}: it varies`} accessibilityState={{ selected: varies }} aria-pressed={varies} onPress={() => set(varies ? "" : "varies")}
        style={{ width: 92, height: 48, borderRadius: radius.btn, borderWidth: 1.5, borderColor: varies ? C.forest : C.line, backgroundColor: varies ? C.forest : C.white, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ fontFamily: font.bodyBold, fontSize: 15, color: varies ? C.white : C.text }}>It varies</Text>
      </Pressable>
    </View>
  );
}

// One meal, its seven days: all empty until tapped.
const WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
function Days({ title, days, set }: { title: string; days: number[]; set: (d: number[]) => void }) {
  const all = days.length === 7;
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={s.q}>{title}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`${title}: ${all ? "clear" : "every day"}`} hitSlop={10} onPress={() => set(all ? [] : [0, 1, 2, 3, 4, 5, 6])}><Text style={s.linkText}>{all ? "Clear" : "Every day"}</Text></Pressable>
      </View>
      <View style={{ flexDirection: "row", gap: 6, justifyContent: "space-between" }}>
        {WEEK.map((d, i) => {
          const on = days.includes(i);
          return (
            <Pressable key={d} accessibilityRole="checkbox" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={`${title}, ${d}`}
              onPress={() => set(toggle(days, i) as number[])} style={[s.day, on ? { backgroundColor: C.forest, borderColor: C.forest } : null]}>
              <Text style={[s.dayText, on && { color: C.white }]}>{d[0]}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}


const s = StyleSheet.create({
  band: { position: "absolute", left: 0, right: 0, top: 0, height: 270, backgroundColor: C.forest, borderBottomLeftRadius: 36, borderBottomRightRadius: 36 },
  column: { flex: 1, width: "100%", maxWidth: 520, alignSelf: "center", paddingHorizontal: 20, paddingTop: 52, gap: 14 },
  status: { fontFamily: font.bodyBold, fontSize: 14, color: C.mint },
  track: { height: 5, borderRadius: 3, backgroundColor: C.track, overflow: "hidden" },
  fill: { height: 5, borderRadius: 3, backgroundColor: C.mint },
  eyebrow: { fontFamily: font.bodyBold, fontSize: 13, letterSpacing: 0.8, textTransform: "uppercase", color: C.mint },
  h1: { fontFamily: font.display, fontSize: 28, lineHeight: 31, color: C.white },
  h1dark: { fontFamily: font.display, fontSize: 30, lineHeight: 33, color: C.text },
  lead: { fontFamily: font.body, fontSize: 16, lineHeight: 23, color: C.muted },
  q: { fontFamily: font.bodyBold, fontSize: 16, color: C.text },
  linkText: { fontFamily: font.bodyBold, fontSize: 14, color: C.green },
  todo: { fontFamily: font.bodyBold, fontSize: 14, color: C.text, textAlign: "center" },
  card: { backgroundColor: C.white, borderRadius: 22, padding: 18, gap: 12, shadowColor: "#0B4A30", shadowOpacity: 0.1, shadowRadius: 22, shadowOffset: { width: 0, height: 8 } },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56 },
  sheet: { backgroundColor: C.white, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 10, paddingHorizontal: 20, paddingBottom: 24 },
  grid2: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10 },
  tick: { color: C.white, fontSize: 13, fontFamily: font.bodyBold, lineHeight: 15 },
  day: { flex: 1, height: 50, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, alignItems: "center", justifyContent: "center", backgroundColor: C.white },
  dayText: { fontFamily: font.bodyBold, fontSize: 15, color: C.text },
  tool: { width: "48.5%", height: 64, borderRadius: 18, borderWidth: 2, backgroundColor: C.white, flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 12, paddingRight: 34, shadowColor: "#0B4A30", shadowOpacity: 0.1, shadowRadius: 24, shadowOffset: { width: 0, height: 8 } },
  toolText: { flex: 1, fontFamily: font.bodyBold, fontSize: 15, color: C.text },
  badgeTick: { position: "absolute", right: 10, top: 21, width: 22, height: 22, borderRadius: 11, backgroundColor: C.green, alignItems: "center", justifyContent: "center" },
  basic: { width: "32%", borderRadius: 14, borderWidth: 2, overflow: "hidden", backgroundColor: C.white },
  basicText: { height: 28, lineHeight: 28, textAlign: "center", fontFamily: font.bodyBold, fontSize: 13, color: C.text },
});
