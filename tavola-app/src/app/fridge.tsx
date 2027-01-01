// My fridge (condensed 18 Nov, docs/evals/fridge-review-18nov.md): the plan
// so nothing goes off, then "Use first" as big squares (due in 3 days), then
// everything else as short rows by kind, the cupboard folded. Each food shows
// once. Tap any food for its date and what to do with it; Pronto does the
// change in code, at once, and its reply (with Undo) floats above the tabs.
import { track } from "../lib/track";
import { useCallback, useEffect, useRef, useState } from "react";
import { Image, Modal, Pressable, RefreshControl, ScrollView, ScrollViewInstance, StyleSheet, Text, TextInput, View, ViewInstance } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { call, Change, Item } from "../lib/api";
import { UPDATING, useFeed } from "../lib/feed";
import { onePack } from "../lib/instant";
import { amount, Spot, spot, SPOTS } from "../lib/food";
import { AllGrid, CheckCard, CheckDoneBar, due, FoodPic, GoneFood, Header, ORDER, ProbablyGone, RecentlyGone, SECTION, Sections, Switch, Timeline, View3 } from "../lib/kitchen";
import { useFirstWin } from "../lib/first-run";
import { streakWaits } from "../lib/Streak";
import { SLIDE } from "../lib/SwipeRow";
import { SwipeCheck, swipeCandidates } from "../lib/SwipeCheck";
import { FoodSheet } from "../lib/FoodSheet";
import { AddFoods } from "../lib/AddFoods";
import { cookWith } from "../lib/dishes";
import { Action, Busy, Message, T, styles, ring, ringRound } from "../lib/ui";
import { pickDatePhoto } from "../lib/receipt";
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

type PlanFood = { id: string; name: string };
type PlanView = { days: { day: number; label: string; main: PlanFood[]; sides: PlanFood[]; dish?: string | null }[]; freeze: PlanFood[]; later: PlanFood[]; at_risk: PlanFood[] } | null;

export default function Fridge() {
  const feed = useFeed();
  const [open, setOpen] = useState<Item | null>(null);
  // Editing the use-by date in the food card: the date being set, before Save.
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  // Reading the date from a photo of the pack: busy, then a note to check it.
  const [photoNote, setPhotoNote] = useState("");
  const [reading, setReading] = useState(false);
  const dateFromPhoto = async (i: Item) => {
    const p = await pickDatePhoto().catch(() => null);
    if (!p) return;
    setReading(true); setPhotoNote("");
    try {
      const out = await call<{ date: string }>("read_date", { id: i.id, media_type: p.type, base64: p.base64 });
      if (out.date) { setDraft(out.date); setEditing(true); setPhotoNote("Read from your photo. Check it matches the pack, then Save date."); }
      else setPhotoNote("Pronto couldn't read a date in that photo. Try closer, in good light, or use Edit date.");
    } catch (e: any) {
      setPhotoNote(e?.message ?? "Something went wrong. Try again, or use Edit date.");
    } finally { setReading(false); }
  };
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
  // Opening a section scrolls up to it (Martin, 1 Dec: a section tapped near the
  // bottom opened at the top of the list, out of sight).
  const scroller = useRef<ScrollViewInstance>(null);
  const scrolled = useRef(0);
  const sections = useRef<ViewInstance>(null);
  const showSection = (k: Spot | null) => {
    clear(); setShown(k);
    if (!k) return;
    setTimeout(() => sections.current?.measureInWindow((_x, y) => {
      // Where the list starts on screen, so the section lands just below its top.
      const go = (top: number) => scroller.current?.scrollTo({ y: Math.max(0, scrolled.current + y - top - space(3)), animated: true });
      const sv = scroller.current as any;
      if (typeof sv?.measureInWindow === "function") sv.measureInWindow((_sx: number, top: number) => go(top || 0));
      else go(0);
    }), 60);
  };
  const search = (q: string) => {
    setQuery(q);
    if (timer.current) clearTimeout(timer.current);
    if (q.trim().length < 2) { setFound(null); return; }
    // The server also matches the Italian receipt line and small typos.
    timer.current = setTimeout(() => {
      call<{ found: { id: string }[] }>("search", { q }).then((r) => {
        setFound((r.found ?? []).map((f) => f.id));
        // Pilot measurement: a search and whether it found something (never the words).
        track("feature_used", { feature: "search", result: r.found?.length ? "found" : "empty" });
      }).catch(() => setFound([]));
    }, 250);
  };
  const clear = () => { if (timer.current) clearTimeout(timer.current); setQuery(""); setFound(null); };
  useFocusEffect(useCallback(() => () => clear(), []));
  const [since, setSince] = useState<number | null>(null);
  const [swiping, setSwiping] = useState<Item[] | null>(null);
  const items = feed.kitchen;
  // The use-up plan (same as tonight's ideas), fetched again whenever the food changes.
  const [plan, setPlan] = useState<PlanView>(null);
  useEffect(() => { if (feed.kitchenOnServer) call<{ plan: PlanView }>("plan").then((r) => setPlan(r.plan ?? null)).catch(() => {}); }, [feed.kitchenOnServer]);
  // Which group is open (null: the buttons). The plan starts folded (21 Nov: buttons first, details on tap).
  const [shown, setShown] = useState<Spot | null>(null);
  const [planOpen, setPlanOpen] = useState(false);
  const [view, setView] = useState<View3>("sections");
  // The quick check over the header: the foods Pronto is least sure of, fixed
  // for this visit so the list doesn't jump while answering.
  const [checkList, setCheckList] = useState<Item[] | null>(null);
  const [checkStep, setCheckStep] = useState(0);
  // Closed until they open it (Martin, 26 Dec: it stood in the way of the list): a line says how many.
  const [checkHidden, setCheckHidden] = useState(false); // open from the start: closed, hardly any food got checked (simulation, 26 Dec)
  // From "Update your fridge for today" on Home: the quick check is what they came for.
  // Or from the streak notification (sw.js adds n=streak).
  const { check: asked, n: from, add: wantsAdd } = useLocalSearchParams<{ check?: string; n?: string; add?: string }>();
  // "Type what I have" elsewhere (1 Jan): straight to the box that adds food.
  const [adding, setAdding] = useState<string | null>(null); // the words it opens with
  useEffect(() => { if (!wantsAdd) return; setAdding(""); router.setParams({ add: undefined }); }, [wantsAdd]);
  const check = asked ?? (from === "streak" ? from : undefined);
  useEffect(() => { if (check) { setCheckHidden(false); setView("sections"); } }, [check]);
  // The answer given to each food in this round, so ‹ can go back and change it.
  const [checkAnswers, setCheckAnswers] = useState<Record<string, boolean>>({});
  const [barClosed, setBarClosed] = useState(false);
  // "Recently gone": foods that left the kitchen in the last 24 hours.
  const [gone, setGone] = useState<GoneFood[]>([]);
  // The open food follows the list: a saved date or count shows at once; gone closes it.
  useEffect(() => { if (!open || !items) return; const now = items.find((i) => i.id === open.id); if (!now) setOpen(null); else if (now !== open) setOpen(now); }, [items]);
  useEffect(() => { if (feed.kitchenOnServer) call<{ gone: GoneFood[] }>("recent_gone").then((r) => setGone(r.gone ?? [])).catch(() => {}); }, [feed.kitchenOnServer]);
  useEffect(() => { if (items && checkList === null) setCheckList(swipeCandidates(items.filter((i) => !i.faded)).slice(0, 5)); }, [items]);

  useFocusEffect(useCallback(() => { feed.loadKitchen().catch(() => {}); }, []));
  const load = useCallback(() => feed.loadKitchen().catch(() => {}), []);

  async function change(item: Item, what: Change, slide = 0) {
    // Finished or thrown away: gone from the screen at once, saved behind it (Martin, 30 Dec).
    if (what === "finished" || what === "binned") {
      setOpen(null); setSince(null); streakWaits();
      // Nor asked about in the quick check any more.
      if (!onePack(item, what)) setCheckList((l) => l && l.filter((i, n) => i.id !== item.id || n < checkStep));
      return feed.gone(item, what, slide);
    }
    feed.clearNote();
    if (since === null) setSince(feed.items.length ? feed.items[feed.items.length - 1].id : 0);
    // Opened and frozen can be tapped again to take them back, so the card stays
    // open and its date changes in view. "Still have it" too, unless its date has passed.
    const stays = ["opened", "unopened", "froze", "unfroze", "took_out"].includes(what) || (what === "still_have" && (item.days_left ?? 0) >= 0);
    if (!stays) setOpen(null);
    if (what === "still_have") return feed.haveNow(item).then(() => {});
    await feed.change(item, what).catch(() => {});
  }

  const lastMsg = () => (feed.items.length ? feed.items[feed.items.length - 1].id : 0);
  const answer = since === null ? undefined : feed.items.filter((m) => m.id > since).slice(-1)[0];
  // Food well past its date is folded under "Probably gone" (26 Dec); the search still finds it.
  const faded = (items ?? []).filter((i) => i.faded);
  const all = (items ?? []).filter((i) => !i.faded);
  // Past its date, or Pronto thinks it's probably gone: checked first.
  // (A food you just said you still have stays in its place, marked "past date".)
  const past = all.filter((i) => i.storage !== "freezer" && i.belief !== "sure" && ((i.days_left !== null && i.days_left < 0) || i.belief === "probably_gone"));
  const unsure = all.filter((i) => i.belief === "unsure" && i.storage !== "freezer").length;
  const pastIds = new Set(past.map((i) => i.id));
  // "Use first": what goes off in the next 3 days, wherever it is, soonest
  // first (UI round 3: the top complaint was having to hunt for it).
  const soon = all.filter((i) => !i.avoid && i.storage !== "freezer" && !pastIds.has(i.id) && i.days_left !== null && i.days_left >= 0 && i.days_left <= 3 && i.belief !== "probably_gone");
  const soonIds = new Set(soon.map((i) => i.id));
  // Every food is in its group (panel, 18 Nov: people looked for the beef under
  // Meat and didn't find it); Use first only picks out the urgent ones on top.
  const at = (where: Spot) => all.filter((i) => spot(i) === where && !pastIds.has(i.id));
  const open_ = (i: Item) => { setEditing(false); setCounting(null); setPhotoNote(""); setOpen(i); };
  // What the search shows: foods you have now whose name matches as you type,
  // plus the server's matches (Italian receipt line, small typos).
  const q = query.trim().toLowerCase();
  const results = q.length < 2 ? null : (() => {
    const words = q.split(/\s+/);
    const local = (items ?? []).filter((i) => { const n = i.name.toLowerCase(); return words.every((w) => n.includes(w)); });
    const extra = (found ?? []).map((id) => (items ?? []).find((i) => i.id === id)).filter((i): i is Item => !!i);
    const seen = new Set<string>();
    return [...local, ...extra].filter((i) => !seen.has(i.id) && !!seen.add(i.id))
      .sort((a, b) => (a.days_left ?? 999) - (b.days_left ?? 999)).slice(0, 8);
  })();
  // Searched for and not there: one tap takes the words to the box that adds food. Not when that very food is listed.
  const plainName = (x: string) => x.toLowerCase().trim().replace(/(\w{3})e?s$/, "$1");
  const canAdd = q.length > 2 && !(results ?? []).some((i) => plainName(i.name) === plainName(q));
  const addTyped = (typed: string) => {
    const before = lastMsg();
    feed.say(`I also have ${typed}`, false, "fridge").then(() => { setAdding(null); clear(); setSince(before); return load(); }).catch(() => {});
  };
  // The plan so nothing goes off (plan-core.ts), the same one tonight's ideas follow.
  const planBlock = (
    <>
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

    </>
  );

  // Sections with food in them, in kitchen order (every food in its section, past ones too).
  const secGroups = ORDER.map((k) => ({ sec: SECTION[k], items: all.filter((i) => spot(i) === k) })).filter((g) => g.items.length > 0);
  // Example foods (28 Dec, Martin: it must be plain that this isn't their food): said in the title
  // and on top, with a clear button; no "still have it?" about food nobody has.
  const demo = all.some((i) => i.example);
  // Nor in the first run: their food was bought just now (28 Dec).
  const noCheck = useFirstWin() === "kitchen" || demo;
  const checking = noCheck ? null : !checkHidden && checkList !== null && checkStep < checkList.length ? checkList[checkStep] : null;
  const soonN = soon.length;
  const answerCheck = (have: boolean) => {
    const it = checking; if (!it) return;
    const was = checkAnswers[it.id];
    setCheckAnswers((a) => ({ ...a, [it.id]: have }));
    setCheckStep((n) => n + 1); setBarClosed(false);
    if (was === have) return; // same answer as before: nothing to change
    // A changed answer: first put the food back as it was, then record the new one.
    (was === undefined ? Promise.resolve() : feed.swipeUndo(it)).then(() => feed.checkNow(it, have)).catch(() => {});
  };
  const checkBack = () => { setCheckStep((n) => Math.max(0, n - 1)); setCheckHidden(false); };
  const checkFwd = () => { if (checking && checkAnswers[checking.id] !== undefined) setCheckStep((n) => n + 1); };
  const checkedAll = !noCheck && !checkHidden && checkList !== null && checkList.length > 0 && checkStep >= checkList.length && !barClosed;
  const goneNames = (checkList ?? []).filter((i) => checkAnswers[i.id] === false).map((i) => i.name.toLowerCase());
  const checkSummary = goneNames.length === 0 ? "all still here" : goneNames.length === 1 ? `${goneNames[0]} gone` : `${goneNames.length} gone`;

  return (
    <View style={{ flex: 1, backgroundColor: "#FFFFFF" }}>
      <ScrollView ref={scroller} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: space(28) }}
        onScroll={(e) => { scrolled.current = e.nativeEvent.contentOffset.y; }} scrollEventThrottle={32}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={color.mint} />}>
        {/* The Kitchen Martin chose (1 Dec): a photo header with + Receipt and
            search, the quick check over it, then Sections / Use soon / All. */}
        <Header title={demo ? "Example kitchen" : undefined} total={all.length} soonN={soonN} onReceipt={() => router.navigate("/receipt")}>
          <View style={{ flexDirection: "row", gap: space(2), marginBottom: checking || checkedAll ? 64 : space(5) }}>
          <View style={s.searchBar}>
            <Text style={s.searchIcon} importantForAccessibility="no">⌕</Text>
            <TextInput value={query} onChangeText={search} placeholder="Search my kitchen" placeholderTextColor="rgba(255,255,255,0.92)"
              accessibilityLabel="Search my kitchen" returnKeyType="search" autoCorrect={false}
              style={s.searchInput} />
            {query.length > 0 && (
              <Pressable accessibilityRole="button" accessibilityLabel="Clear the search" onPress={clear} hitSlop={8}
                style={({ focused }: any) => [s.searchClear, ringRound(focused)]}>
                <Text style={s.searchClearText}>✕</Text>
              </Pressable>
            )}
          </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Add food by typing" onPress={() => setAdding("")} style={({ pressed, focused }: any) => [s.addFood, pressed && { opacity: 0.85 }, ringRound(focused)]}>
              <Text style={s.addFoodText}>+  Food</Text>
            </Pressable>
          </View>
        </Header>

        <View style={[styles.column, { paddingBottom: 0, gap: space(4) }]}>
          {checking && (
            <View style={{ marginTop: -50 }}>
              <CheckCard item={checking} left={checkList!.length - checkStep} total={checkList!.length}
                onAnswer={answerCheck} onLater={() => setCheckHidden(true)}
                was={checkAnswers[checking.id] ?? null} canBack={checkStep > 0} canFwd={checkAnswers[checking.id] !== undefined}
                onBack={checkBack} onFwd={checkFwd} />
            </View>
          )}
          {checkedAll && (
            <View style={{ marginTop: -50 }}>
              <CheckDoneBar summary={checkSummary} onBack={checkBack} onClose={() => setBarClosed(true)} />
            </View>
          )}

          {demo && (
            <View style={[s.example, glow.panel]}>
              <Text style={s.exampleTitle}>This isn't your food</Text>
              <T kind="small" style={{ color: "#6B3206" }}>It's an example to try Tavola with.</T>
              <Pressable accessibilityRole="button" disabled={!!feed.busy} onPress={() => { feed.exampleKitchen(true).catch(() => {}); }}
                style={({ pressed, focused }: any) => [s.exampleClear, (pressed || !!feed.busy) && { opacity: 0.8 }, ringRound(focused)]}>
                <Text style={s.exampleClearText}>Clear example kitchen</Text>
              </Pressable>
            </View>
          )}

          {results !== null && (
            <View style={[s.results, glow.panel, !checking && { marginTop: space(4) }]} accessibilityLiveRegion="polite">
              {results.length === 0 && <View style={{ paddingHorizontal: space(4), paddingTop: space(4) }}><T kind="small">{`No "${query.trim()}" in your kitchen right now.`}</T></View>}
              {results.map((i, n) => {
                const c = due(i);
                const where = SECTION[spot(i)].short;
                return (
                  <Pressable key={i.id} accessibilityRole="button" accessibilityLabel={`${i.name}, ${where}, ${c.text}`}
                    accessibilityHint="Opens it in your kitchen"
                    onPress={() => { clear(); setView("sections"); setShown(spot(i)); open_(i); }}
                    style={({ pressed, focused }: any) => [s.result, n > 0 && s.resultLine, pressed && { backgroundColor: "#F1F6F3" }, ring(focused)]}>
                    <FoodPic item={i} px={36} r={10} />
                    <View style={{ flex: 1 }}>
                      <Text style={s.resultName} numberOfLines={1}>{i.name}</Text>
                      <Text style={s.resultWhere} numberOfLines={1}>{where}<Text style={{ color: c.tone, fontFamily: font.bodyBold }}>{`  ·  ${c.text}`}</Text></Text>
                    </View>
                    <Text style={s.rowMore} importantForAccessibility="no">›</Text>
                  </Pressable>
                );
              })}
              {canAdd && (
                <Pressable accessibilityRole="button" accessibilityHint="Opens the box that adds food" onPress={() => setAdding(query.trim())}
                  style={({ pressed, focused }: any) => [s.result, results.length > 0 && s.resultLine, pressed && { backgroundColor: "#F1F6F3" }, ring(focused)]}>
                  <View style={s.addIcon}><Text style={s.addPlus}>+</Text></View>
                  <Text style={[s.resultName, { flex: 1, color: color.mint }]} numberOfLines={2}>{`Add ${query.trim().toLowerCase()} to my kitchen`}</Text>
                </Pressable>
              )}
            </View>
          )}

          {feed.busy && feed.busy !== UPDATING && adding === null ? <View style={{ marginTop: checking || checkedAll ? 0 : space(3) }}><Busy label={feed.busy} /></View> : null}
          {!!feed.error && <T style={{ color: color.danger }}>{feed.error}</T>}

          {items !== null && all.length === 0 && (
            <View style={[s.empty, { marginTop: checking ? 0 : space(5) }]}>
              <Image source={SECTION.drawer.hero} style={{ width: 132, height: 88, borderRadius: 20 }} resizeMode="cover" accessibilityIgnoresInvertColors />
              <T style={{ textAlign: "center" }}>Your kitchen is empty for now. A receipt fills it in one go.</T>
              <Action kind="strong" label="Add a receipt" onPress={() => router.navigate("/receipt")} />
              <Action label="Type what I have" onPress={() => setAdding("")} />
              <Action kind="plain" label="No receipt? Try an example kitchen" disabled={!!feed.busy} onPress={() => { feed.exampleKitchen().catch(() => {}); }} />
            </View>
          )}

          {all.length > 0 && (
            <View style={{ marginTop: checking || checkedAll ? 0 : space(5), gap: space(4) }}>
              {!noCheck && !checking && !checkedAll && !!checkList && checkStep < checkList.length && (
                <Pressable accessibilityRole="button" accessibilityHint="Opens a quick check, one food at a time" onPress={() => { setCheckHidden(false); scroller.current?.scrollTo({ y: 0, animated: true }); }}
                  style={({ pressed, focused }: any) => [s.checkLine, pressed && { opacity: 0.8 }, ring(focused)]}>
                  <Text style={s.checkLineText}>{`Pronto isn't sure about ${checkList.length - checkStep === 1 ? "1 food" : `${checkList.length - checkStep} foods`}`}</Text>
                  <Text style={[s.checkLineText, { fontFamily: font.bodyBold, color: color.mint }]}>Quick check  ›</Text>
                </Pressable>
              )}
              <Switch view={view} soonN={soonN} onPick={(v) => { clear(); setView(v); }} />
              {view === "sections" && (
                <View ref={sections}>
                  <Sections groups={secGroups} open={shown} onToggle={showSection} onFood={open_} onGone={(i, what) => change(i, what, SLIDE)} />
                </View>
              )}
              {view === "soon" && (
                <>
                  <Timeline soon={soon} past={past} onFood={open_} onGone={(i, what) => change(i, what, SLIDE)}
                    empty={<T kind="small">Nothing needs using in the next 3 days.</T>} />
                  {past.length + unsure >= 3 && (
                    <View style={s.cardActions}>
                      <Action kind="quiet" label="Mark old fresh food as gone" onPress={() => { if (since === null) setSince(feed.items.length ? feed.items[feed.items.length - 1].id : 0); feed.clearOld().catch(() => {}); }} />
                    </View>
                  )}
                  {planBlock}
                </>
              )}
              {view === "all" && <AllGrid groups={secGroups} onFood={open_} />}
            </View>
          )}
          <ProbablyGone foods={faded} busy={!!feed.busy} onHave={(i) => feed.checkNow(i, true)} onAll={() => { streakWaits(); feed.allGoneNow(faded); }} />
          <RecentlyGone foods={gone} onBack={(f) => { setSince(null); setGone((l) => l.filter((x) => x.id !== f.id)); feed.bringBackNow(f).then((ok) => { if (!ok) setGone((l) => (l.some((x) => x.id === f.id) ? l : [f, ...l])); }); }} />
        </View>
      </ScrollView>

      {/* Pronto's reply to the last change, with Undo, kept in view above the tabs. */}
      {(feed.note || feed.failed) && !open ? (
        <View style={[s.toast, glow.panel, { flexDirection: "column", alignItems: "stretch" }]} accessibilityLiveRegion="polite">
          {!!feed.failed && <Note text={feed.failed} button="Try again" onPress={feed.tryAgain} onHide={feed.clearFailed} />}
          {feed.note && <Note text={feed.note.text} button={feed.note.op ? "↩️ Undo" : null} onPress={feed.undoGone} onHide={feed.clearNote} />}
        </View>
      ) : answer && !open && (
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
        <SwipeCheck foods={swiping} onAnswer={(i, have) => feed.checkNow(i, have)} onClose={() => setSwiping(null)} />
      )}
      {adding !== null && <AddFoods first={adding} busy={!!feed.busy} error={feed.error} onAdd={addTyped} onClose={() => setAdding(null)} onReceipt={() => { setAdding(null); router.navigate("/receipt"); }} />}
      <Modal visible={!!open} transparent animationType="slide" onRequestClose={() => setOpen(null)}>
        <Pressable style={s.scrim} onPress={() => { setOpen(null); setEditing(false); setCounting(null); }} accessibilityLabel="Close" />
        {open && (
          <FoodSheet key={open.id} item={open} busy={!!feed.busy}
            onClose={() => setOpen(null)}
            onDate={(d) => { feed.dateNow(open, d); }}
            onChange={(what) => change(open, what)}
            onCount={(n) => { if (n === 0) change(open, "finished"); else feed.countNow(open, n); }}
            onCook={() => { cookWith(open.id, open.name); setOpen(null); router.navigate("/dishes"); }} />
        )}
      </Modal>
    </View>
  );
}

// One line above the tabs: what just happened, its button, and ✕ to hide it.
function Note({ text, button, onPress, onHide }: { text: string; button: string | null; onPress: () => void; onHide: () => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <View style={{ flex: 1, paddingVertical: space(3), gap: space(3) }}>
        <T>{text}</T>
        {button && <View style={styles.buttons}><Action label={button} onPress={onPress} /></View>}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Hide" onPress={onHide} hitSlop={10}
        style={({ focused }: any) => [{ padding: space(3) }, ring(focused)]}>
        <Text style={s.doneText}>✕</Text>
      </Pressable>
    </View>
  );
}

const SQUARE = 72; // 4 per row on a phone (review, 18 Nov)
const s = StyleSheet.create({
  checkLine: { minHeight: 48, borderRadius: 14, backgroundColor: "#F1F6F3", paddingHorizontal: space(4), flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space(2) },
  checkLineText: { fontFamily: font.body, fontSize: 14, color: color.text },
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
  // On the header photo: a glass pill with white text (Martin, 30 Nov).
  addFood: { height: 48, borderRadius: 24, backgroundColor: "#FFFFFF", paddingHorizontal: 16, alignItems: "center", justifyContent: "center" },
  addFoodText: { fontFamily: font.bodyBold, fontSize: 14, color: "#12201A" },
  searchBar: { flex: 1, minHeight: 48, borderRadius: 24, paddingLeft: space(4), paddingRight: space(1), flexDirection: "row", alignItems: "center", backgroundColor: "rgba(255,255,255,0.22)" },
  searchIcon: { fontSize: 22, color: "#FFFFFF", marginRight: space(2), marginTop: -2 },
  addIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: color.leaf, alignItems: "center", justifyContent: "center" },
  addPlus: { fontFamily: font.bodyBold, fontSize: 22, lineHeight: 26, color: color.mint },
  searchInput: { flex: 1, minHeight: 48, color: "#FFFFFF", fontFamily: font.body, fontSize: size.m, outlineStyle: "none" } as any,
  example: { marginTop: space(4), gap: space(1), backgroundColor: color.flameTint, borderRadius: radius.l, borderWidth: 1.5, borderColor: color.flame, padding: space(4) },
  exampleTitle: { fontFamily: font.bodyBold, fontSize: size.m, color: "#6B3206" },
  exampleClear: { marginTop: space(2), minHeight: 50, borderRadius: 14, backgroundColor: color.flameText, alignItems: "center", justifyContent: "center", paddingHorizontal: space(4) },
  exampleClearText: { fontFamily: font.bodyBold, fontSize: 16, color: "#FFFFFF" },
  empty: { alignItems: "center", gap: space(4), paddingVertical: space(10), paddingHorizontal: space(4), borderRadius: radius.xl, backgroundColor: "#F4F8F5" },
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
