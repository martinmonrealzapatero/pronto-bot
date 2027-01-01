// While Pronto cooks up dish ideas (Martin, 15-16 Dec, canvas "A4 · Tap a day,
// then Save"): up to 3 foods whose use-by date is still Pronto's guess, one at a
// time, to get the real date from the pack. Optional, never holds up the
// dishes: when they're ready the loading line turns into a button. Answers are
// saved for next time (Pronto doesn't wait for them) and count for the streak.
import { track } from "./track";
import { useEffect, useRef, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { call, Item } from "./api";
import { Calendar } from "./Calendar";
import { photoFor, SECTION } from "./kitchen";
import { MOOD, ownPhoto } from "./dishes";
import { spot } from "./food";
import { ring, ringRound } from "./ui";
import { color, font, space, web, radius } from "./theme";

// kind "look" (Martin, 24 Dec, canvas "Look check"): loose fruit and veg have
// no printed date, so Pronto asks how they look: a question that names what to
// look at, and three answers (ok keeps the estimate, soon = Use soon, gone =
// thrown away).
// kind "have" and "taste" (Martin, 24 Dec), while a receipt is read: is it still in the
// kitchen, and three questions about what they like. Same layout as the others.
export type LookOption = { v: string; label: string };
export type DateAsk = { id: string; name: string; group: string; icon: string | null; use_by: string | null;
  kind?: "date" | "look" | "have" | "taste" | "pair"; meals?: { id: string; title: string; photo: string }[]; question?: string; options?: LookOption[] };
// kind "pair" (Martin, 28 Dec): with nothing left to ask about the kitchen, which of two meals
// they'd rather eat. One tap answers; no meal is ever shown twice.
// What to ask while dishes load, the same from Home and from a notification (Martin, 26 Dec):
// one question each time (Martin, 31 Dec: three is too much), pack dates first; with none to ask (a kitchen of cupboard foods), "still there?" or taste.
export async function waitAsks(): Promise<DateAsk[]> {
  const dates = await call<{ foods: DateAsk[] }>("date_asks", { one: true }).catch(() => ({ foods: [] as DateAsk[] }));
  if (dates.foods?.length) return dates.foods;
  const rest = () => call<{ foods: DateAsk[] }>("receipt_asks", { wait: "dishes", pairs: true, one: true });
  // One more try after a hiccup: without questions the wait is wasted (Martin, 28 Dec).
  return (await rest().catch(() => new Promise((r) => setTimeout(r, 2000)).then(rest))).foods ?? [];
}
const TAG = { date: "▦  Expiry dates", look: "◉  How it looks", have: "◉  Still there?", taste: "♥  Your taste", pair: "♥  Your taste" };
const HAVE: LookOption[] = [{ v: "have", label: "Yes, I still have it" }, { v: "finished", label: "No, it's finished" }, { v: "binned", label: "No, I threw it away" }];
const HAVE_MANY: LookOption[] = [{ v: "have", label: "Yes, I still have them" }, { v: "finished", label: "No, they're finished" }, { v: "binned", label: "No, I threw them away" }];
const many = (name: string) => /[^s]s$/i.test(name.trim());
// A photo for each taste question: dishes from the cookbook.
const TASTE_PHOTO: Record<string, string> = { repeat: "bibimbap", meat: "paella" };

const lower = (n: string) => n.charAt(0).toLowerCase() + n.slice(1);

// note: Pronto answered, but not with the list it was asked for (its own words, not an error).
export function WaitDates({ job = "dishes", about, foods: given, ready, error, note, onSeeDishes, onClose }: {
  about?: string[] | null; // the foods a notification named: the loading line says so
  job?: "dishes" | "receipt"; foods: DateAsk[]; ready: boolean; error: string; note?: string; onSeeDishes: () => void; onClose: () => void;
}) {
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [look, setLook] = useState<string | null>(null);
  const [saved, setSaved] = useState(0);
  const receipt = job === "receipt";
  // "One more?" after an answer, while the dishes are still being made. Never asked for by itself.
  const [extra, setExtra] = useState<DateAsk[]>([]);
  const [more, setMore] = useState<"" | "loading" | "none">("");
  const foods = [...given, ...extra], one = given.length === 1;
  const answered = useRef(false);
  const oneMore = () => {
    if (more) return;
    setMore("loading");
    waitAsks().then((f) => { const fresh = f.filter((x) => !foods.some((y) => y.id === x.id)); setExtra((e) => [...e, ...fresh]); setMore(fresh.length ? "" : "none"); }).catch(() => setMore("none"));
  };
  const channel = receipt ? "receipt_wait" : "wait_screen";
  const expected = receipt ? 60_000 : 20_000;
  // An honest progress line: about 20 seconds (a minute for a receipt), never shown as done before it is.
  const t0 = useRef(Date.now());
  const [pct, setPct] = useState(3);
  useEffect(() => {
    const id = setInterval(() => setPct(Math.min(95, Math.round(((Date.now() - t0.current) / expected) * 100))), 500);
    return () => clearInterval(id);
  }, []);
  const done = i >= foods.length;
  const cur = foods[Math.min(i, foods.length - 1)];
  // Skip leaves out this question only (Martin, 31 Dec); after the last one the screen says so.
  // Pilot measurement: each date question seen, and each one skipped.
  useEffect(() => { if (!done && cur) track("kitchen_prompt_viewed", { channel, topic: cur.kind ?? "date", item: cur.id }); }, [cur?.id, done]);
  const asItem = { ...(cur as any), storage: "fridge", status: "full", packs: 1, units: null, days_left: null } as Item;
  const pair = cur?.kind === "pair" && cur.meals?.length === 2 ? cur.meals : null;
  const taste = cur?.kind === "taste", have = cur?.kind === "have";
  const pic = !cur ? null : taste ? ownPhoto(TASTE_PHOTO[cur.id], "m") ?? MOOD.light : photoFor(asItem, "m") ?? SECTION[spot(asItem)]?.hero ?? null;
  const options = have ? (many(cur.name) ? HAVE_MANY : HAVE) : cur?.options ?? [];
  const question = have ? `Do you still have the ${lower(cur.name)}?` : cur?.question;
  const isLook = cur?.kind !== undefined && cur.kind !== "date" && options.length > 0; // answers to pick from, no calendar
  const anyLook = foods.some((f) => (f.kind ?? "date") !== "date");
  const allTaste = foods.every((f) => f.kind === "taste" || f.kind === "pair");
  const next = (skipped = false) => { answered.current = !skipped; setPicked(null); setLook(null); setI((n) => n + 1); };
  // The tapped meal shows its tick for a moment, then the next pair comes.
  const choose = (n: number) => {
    if (!pair || look) return;
    setLook(pair[n].id);
    call("pair_answer", { win: pair[n].id, lose: pair[1 - n].id }).catch(() => {});
    setTimeout(() => { setSaved((x) => x + 1); next(); }, 350);
  };
  const saveLook = () => {
    if (!look || !cur) return;
    if (taste) call("taste_answer", { key: cur.id, v: look }).catch(() => {});
    else if (have) (look === "binned" ? call("item", { id: cur.id, change: "binned" }) : call("swipe", { id: cur.id, have: look === "have", where: "wait" })).catch(() => {});
    else if (look === "gone") call("item", { id: cur.id, change: "binned" }).catch(() => {});
    else call("look_answer", { id: cur.id, v: look }).catch(() => {});
    setSaved((n) => n + 1); next();
  };
  const save = () => {
    if (!picked || !cur) return;
    call("set_date", { id: cur.id, date: picked }).catch(() => {});
    setSaved((n) => n + 1); next();
  };
  const noHave = () => { if (cur) call("swipe", { id: cur.id, have: false, where: "wait" }).catch(() => {}); next(); };
  const noDate = () => { if (cur) call("date_skip", { id: cur.id }).catch(() => {}); next(); };

  return (
    <View style={s.page}>
      <ScrollView contentContainerStyle={s.body} showsVerticalScrollIndicator={false}>
        {ready ? (
          <Pressable accessibilityRole="button" onPress={onSeeDishes} style={({ focused }: any) => [s.ready, web({ boxShadow: "0 8px 20px rgba(15,92,54,0.25)" }), ringRound(focused)]}>
            <Text style={s.readyText}>{receipt ? "Your receipt is read" : "Your dishes are ready"}</Text>
            <View style={s.readyArrow}><Text style={s.readyArrowText}>→</Text></View>
          </Pressable>
        ) : error || note ? (
          <View style={{ gap: space(2) }}>
            <Text style={[s.loadText, note ? { fontSize: 15, lineHeight: 21 } : { color: color.danger }]}>{note || error}</Text>
            <Pressable accessibilityRole="button" onPress={onClose} style={({ focused }: any) => [{ minHeight: 44, justifyContent: "center" }, ring(focused)]}>
              <Text style={s.link}>Back</Text>
            </Pressable>
          </View>
        ) : (
          <View style={{ gap: space(2.5) }} accessibilityLiveRegion="polite">
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={[s.loadText, { flexShrink: 1 }]}>{`${receipt ? "Pronto is reading your receipt" : about?.length ? `Pronto is finding dishes with your ${about.join(" and ")}` : "Pronto is cooking up ideas"} · ${pct}%`}</Text>
              {!done && (
                <Pressable accessibilityRole="button" onPress={() => { if (cur) track("kitchen_prompt_skipped", { channel, topic: cur.kind ?? "date", item: cur.id, mode: "skip_one" }); next(true); }} style={({ focused }: any) => [{ minHeight: 44, justifyContent: "center" }, ring(focused)]}>
                  <Text style={s.skip}>Skip</Text>
                </Pressable>
              )}
            </View>
            <View style={s.bar} importantForAccessibility="no"><View style={[s.barFill, { width: `${pct}%` }]} /></View>
          </View>
        )}

        <View style={{ gap: space(1.5) }}>
          <Text style={s.h1} accessibilityRole="header">{receipt ? "While Pronto reads," : error ? "Not this time," : done ? (ready ? "All set," : "Nearly there,") : ready ? (one ? "Answer this if you like," : "Finish these if you like,") : "While you wait,"}</Text>
          {/* Something to pass the time, never a step before the dishes (Martin, 26 Dec). */}
          <Text style={s.lead}>{!receipt
            ? error ? "your new dishes didn't come through." : done ? (ready ? "your dishes are ready." : "your dishes are on their way.") : ready ? "or go straight to your dishes."
              : one && !allTaste && !anyLook ? "might as well check one date, right? Your dishes are coming either way."
              : `might as well ${allTaste ? `answer ${foods.length === 1 ? "1 quick question" : `${foods.length} quick questions`}` : anyLook ? `check ${one ? "one food" : `${foods.length} foods`}` : `check the dates on ${foods.length === 1 ? "1 pack" : `${foods.length} packs`}`}, right? Your dishes are coming either way.`
            : allTaste
            ? `tell it what you like: ${foods.length === 1 ? "1 quick question" : `${foods.length} quick questions`}.`
            : anyLook
            ? `help it plan better: check ${foods.length === 1 ? "1 food" : `${foods.length} foods`}.`
            : `help it plan better: check the dates on ${foods.length === 1 ? "1 pack" : `${foods.length} packs`}.`}</Text>
        </View>

        {!done && cur ? (
          <>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <View style={s.tag}><Text style={s.tagText}>{TAG[cur.kind ?? "date"]}</Text></View>
              {!one && <View style={{ flexDirection: "row", gap: 5 }} importantForAccessibility="no">
                {foods.map((f, n) => <View key={f.id} style={[s.dot, n === i && s.dotOn, n < i && s.dotDone]} />)}
              </View>}
            </View>
            {pair ? (
              <>
                <Text nativeID="pairq" style={s.question}>Which would you rather eat?</Text>
                <View accessibilityRole="radiogroup" aria-labelledby="pairq" style={{ flexDirection: "row", gap: space(3) }}>
                  {pair.map((m, n) => (
                    <Pressable key={m.id} accessibilityRole="radio" accessibilityState={{ checked: look === m.id }} aria-checked={look === m.id} accessibilityLabel={m.title}
                      onPress={() => choose(n)} style={({ pressed, focused }: any) => [s.meal, look === m.id && s.mealOn, pressed && { opacity: 0.9 }, ring(focused)]}>
                      <Image source={ownPhoto(m.photo, "m") ?? MOOD.light} style={s.mealPic} resizeMode="cover" accessibilityIgnoresInvertColors />
                      <Text style={s.mealText} numberOfLines={3}>{m.title}</Text>
                      {look === m.id && <View style={s.mealTick}><Text style={s.mealTickText}>✓</Text></View>}
                    </Pressable>
                  ))}
                </View>
                <Pressable accessibilityRole="button" onPress={() => { if (!look) next(true); }} style={({ focused }: any) => [s.small, { alignSelf: "center" }, ring(focused)]}><Text style={s.smallText}>Can't choose</Text></Pressable>
              </>
            ) : <><View style={s.card}>
              {pic && <Image source={pic} style={s.fillImg} resizeMode="cover" accessibilityIgnoresInvertColors />}
              <View style={[StyleSheet.absoluteFill, web({ backgroundImage: "linear-gradient(rgba(0,0,0,0) 25%, rgba(6,32,19,0.85))" }) as any]} />
              {!one && <Text style={s.count}>{`${i + 1} of ${foods.length}`}</Text>}
              <View style={{ padding: space(4) }}>
                <Text style={s.food}>{cur.name}</Text>
                <Text style={s.foodSub}>{taste ? "So your dishes suit you better" : have ? "Already in your kitchen" : isLook ? (/s$/i.test(cur.name.trim()) ? "Bought loose, so there is no date on them" : "Bought loose, so there is no date on it") : "Tap the use-by date on its pack below"}</Text>
              </View>
            </View>
            {isLook ? (
              <>
                <Text nativeID="lookq" style={s.question}>{question}</Text>
                <View accessibilityRole="radiogroup" aria-labelledby="lookq" style={{ gap: space(2) }}>
                  {options.map((o) => {
                    const on = look === o.v;
                    return (
                      <Pressable key={o.v} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} onPress={() => setLook(o.v)}
                        style={({ focused }: any) => [s.opt, on && s.optOn, ring(focused)]}>
                        <View style={[s.radio, on && s.radioOn]}>{on && <View style={s.radioDot} />}</View>
                        <Text style={s.optText}>{o.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Pressable accessibilityRole="button" accessibilityState={{ disabled: !look }} disabled={!look} onPress={saveLook}
                  style={({ focused }: any) => [s.save, !look && s.saveOff, ringRound(focused)]}>
                  <Text style={[s.saveText, !look && { color: "#9AA69F" }]}>Save</Text>
                </Pressable>
                <View style={{ flexDirection: "row", justifyContent: "center" }}>
                  {taste || have
                    ? <Pressable accessibilityRole="button" onPress={() => next(true)} style={({ focused }: any) => [s.small, ring(focused)]}><Text style={s.smallText}>{have ? "Not sure, skip" : "Skip"}</Text></Pressable>
                    : <Pressable accessibilityRole="button" onPress={noHave} style={({ focused }: any) => [s.small, ring(focused)]}><Text style={s.smallText}>I don't have it</Text></Pressable>}
                </View>
              </>
            ) : (
              <>
                <Calendar key={cur.id} marked={cur.use_by ?? undefined} markStyle="dashed" selected={picked} onPick={setPicked} />
                <Pressable accessibilityRole="button" accessibilityState={{ disabled: !picked }} disabled={!picked} onPress={save}
                  style={({ focused }: any) => [s.save, !picked && s.saveOff, ringRound(focused)]}>
                  <Text style={[s.saveText, !picked && { color: "#9AA69F" }]}>Save</Text>
                </Pressable>
                <View style={{ flexDirection: "row", justifyContent: "center", gap: space(2) }}>
                  <Pressable accessibilityRole="button" onPress={noHave} style={({ focused }: any) => [s.small, ring(focused)]}><Text style={s.smallText}>I don't have it</Text></Pressable>
                  <Pressable accessibilityRole="button" onPress={noDate} style={({ focused }: any) => [s.small, ring(focused)]}><Text style={s.smallText}>No date on it</Text></Pressable>
                </View>
              </>
            )}</>}
          </>
        ) : (
          <View style={s.doneCard} accessibilityLiveRegion="polite">
            <View style={s.doneTick}><Text style={s.doneTickText}>✓</Text></View>
            <Text style={s.doneTitle}>{saved === 0 ? "No problem" : allTaste ? "Got it, thanks" : anyLook ? (saved === 1 ? "1 food checked" : `${saved} foods checked`) : saved === 1 ? "1 date saved" : `${saved} dates saved`}</Text>
            <Text style={s.doneLine}>{saved === 0 ? (allTaste ? "Pronto learns your taste as you cook." : "Pronto keeps its guesses for now.") : allTaste ? "Your next dishes will follow your taste." : anyLook ? "Pronto plans with what you told it from now on. It counts for your streak." : "Pronto plans with the real dates from now on. It counts for your streak."}</Text>
            {one && !receipt && !ready && !error && !note && answered.current && more !== "none" && (
              <Pressable accessibilityRole="button" accessibilityState={{ busy: more === "loading" }} onPress={oneMore} style={({ focused }: any) => [s.save, { alignSelf: "stretch", marginTop: space(2) }, more === "loading" && { opacity: 0.6 }, ringRound(focused)]}>
                <Text style={s.saveText}>One more?</Text>
              </Pressable>
            )}
            {!ready && !error && !note && (
              <Pressable accessibilityRole="button" onPress={onClose} style={({ focused }: any) => [{ minHeight: 44, justifyContent: "center" }, ring(focused)]}>
                <Text style={s.link}>{receipt ? "Back to the app while it reads" : "Look around until they're ready"}</Text>
              </Pressable>
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  fillImg: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  page: { flex: 1, backgroundColor: "#FFFFFF" },
  body: { paddingTop: space(14), paddingHorizontal: space(5), paddingBottom: space(8), gap: space(3.5), width: "100%", maxWidth: 560, alignSelf: "center" },
  loadText: { fontFamily: font.bodyBold, fontSize: 13, color: "#0B4A30" },
  skip: { fontFamily: font.bodyBold, fontSize: 13, color: "#56645C" },
  link: { fontFamily: font.bodyBold, fontSize: 14, color: color.mint },
  bar: { height: 6, borderRadius: 3, backgroundColor: "#E4F4EA", overflow: "hidden" },
  barFill: { height: 6, borderRadius: 3, backgroundColor: color.mint },
  ready: { height: 52, borderRadius: radius.btn, backgroundColor: color.mint, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: space(4.5), paddingRight: 6 },
  readyText: { fontFamily: font.bodyBold, fontSize: 15, color: "#FFFFFF" },
  readyArrow: { width: 40, height: 40, borderRadius: radius.btn, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  readyArrowText: { fontFamily: font.bodyBold, fontSize: 18, color: "#0F5C36" },
  h1: { fontFamily: font.display, fontSize: 26, color: color.text, letterSpacing: -0.5 },
  lead: { fontFamily: font.body, fontSize: 15, color: "#3E4B44" },
  tag: { height: 30, borderRadius: 15, paddingHorizontal: space(3), backgroundColor: "#E4F4EA", justifyContent: "center" },
  tagText: { fontFamily: font.bodyBold, fontSize: 13, color: "#0B4A30" },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#D5DED9" },
  dotOn: { width: 18, backgroundColor: "#5FA77A" },
  dotDone: { backgroundColor: color.mint },
  card: { height: 112, borderRadius: 24, overflow: "hidden", backgroundColor: "#12201A", justifyContent: "flex-end" },
  count: { position: "absolute", top: 12, right: 12, paddingHorizontal: 10, height: 28, lineHeight: 28, borderRadius: 14, overflow: "hidden", backgroundColor: "rgba(255,255,255,0.92)", fontFamily: font.bodyBold, fontSize: 12, color: "#0B4A30" },
  food: { fontFamily: font.display, fontSize: 22, color: "#FFFFFF" },
  foodSub: { fontFamily: font.body, fontSize: 13, color: "#DCEFE3" },
  save: { height: 56, borderRadius: radius.btn, backgroundColor: "#0F5C36", alignItems: "center", justifyContent: "center" },
  saveOff: { backgroundColor: "#E4EAE6" },
  saveText: { fontFamily: font.bodyBold, fontSize: 16, color: "#FFFFFF" },
  question: { fontFamily: font.bodyBold, fontSize: 17, lineHeight: 23, color: color.text },
  opt: { minHeight: 56, borderRadius: 18, paddingVertical: space(2.5), paddingHorizontal: space(3.5), flexDirection: "row", alignItems: "center", gap: space(3), backgroundColor: "#FFFFFF", borderWidth: 1.5, borderColor: "#DCE4DF" },
  optOn: { backgroundColor: "#E4F4EA", borderWidth: 2, borderColor: "#13703F" },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: "#9AA69F", alignItems: "center", justifyContent: "center" },
  radioOn: { borderColor: "#13703F" },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#13703F" },
  optText: { flex: 1, fontFamily: font.bodyBold, fontSize: 15, color: color.text },
  meal: { flex: 1, borderRadius: 24, overflow: "hidden", backgroundColor: "#FFFFFF", borderWidth: 2, borderColor: "#DCE4DF" },
  mealOn: { borderColor: "#13703F", backgroundColor: "#E4F4EA" },
  mealPic: { width: "100%", height: 190, backgroundColor: "#E4F4EA" },
  mealText: { fontFamily: font.bodyBold, fontSize: 16, lineHeight: 21, color: color.text, padding: space(3), minHeight: 86 },
  mealTick: { position: "absolute", top: 10, right: 10, width: 32, height: 32, borderRadius: 16, backgroundColor: "#13703F", alignItems: "center", justifyContent: "center" },
  mealTickText: { color: "#FFFFFF", fontFamily: font.bodyBold, fontSize: 17 },
  small: { minHeight: 44, justifyContent: "center", paddingHorizontal: space(3) },
  smallText: { fontFamily: font.bodyBold, fontSize: 13, color: "#3E4B44" },
  doneCard: { borderRadius: 26, backgroundColor: "#E4F4EA", padding: space(5), alignItems: "center", gap: space(2) },
  doneTick: { width: 56, height: 56, borderRadius: 28, backgroundColor: "#0F5C36", alignItems: "center", justifyContent: "center" },
  doneTickText: { color: "#FFFFFF", fontFamily: font.bodyBold, fontSize: 26 },
  doneTitle: { fontFamily: font.display, fontSize: 20, color: "#0B4A30" },
  doneLine: { fontFamily: font.body, fontSize: 14, color: "#2E5A44", textAlign: "center" },
});
