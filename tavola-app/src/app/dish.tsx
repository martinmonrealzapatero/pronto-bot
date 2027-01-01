// One dish, like a hotel's page (redesign, 21 Nov): a big picture, why it's
// suggested, the foods with their amounts, "How it goes", and "Cook this", which goes
// straight to the steps (Martin, 28 Dec). The recipe is written as the page opens;
// any dish can be opened and picked, whatever was picked before.
import { track } from "../lib/track";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { canTellCooked, thanksFor } from "../lib/cooked";
import { useCook, useDishes } from "../lib/dishes";
import { unlockSound } from "../lib/CookBar";
import { stepSummary } from "../lib/step-times";
import { getOut, isBasic } from "../lib/get-out";
import { useFeed } from "../lib/feed";
import { DishPicture } from "../lib/DishPicture";
import { StillHave } from "../lib/StillHave";
import { ICONS } from "../lib/icons";
import { Item } from "../lib/api";
import { FoodPic } from "../lib/kitchen";
import { Action, Busy, T, ring } from "../lib/ui";
import { color, font, radius, size, space, web } from "../lib/theme";

function Food({ name, icon, amount }: { name: string; icon?: string | null; amount?: string }) {
  const item = { name, icon, group: "", storage: "fridge" } as any as Item;
  return (
    <View style={s.food}>
      <FoodPic item={item} px={62} r={31} />
      <Text style={s.foodName} numberOfLines={2}>{name}</Text>
      {!!amount && <Text style={s.foodAmount} numberOfLines={2}>{amount}</Text>}
    </View>
  );
}

export default function DishPage() {
  const d = useDishes();
  const feed = useFeed();
  const insets = useSafeAreaInsets();
  const { n } = useLocalSearchParams<{ n: string }>();
  const [tab, setTab] = useState<"have" | "buy">("have");
  useEffect(() => { if (!d.loaded) d.load().catch(() => {}); }, []);
  // Opened straight from a notification: the basics they ticked aren't here yet.
  useEffect(() => { if (!feed.asks) feed.refresh().catch(() => {}); }, []);
  // Pilot measurement: which of the 3 cards was opened (its number only).
  useEffect(() => { if (n) track("dish_opened", { dish: `n${String(n).replace(/\D/g, "").slice(0, 2)}`, source: "results" }); }, [n]);
  const dish = d.dishes?.options.find((o) => String(o.n) === String(n));
  const chosen = !!dish && d.dishes?.chosen === dish.n;
  const recipe = dish?.recipe;
  const session = useCook();
  const started = !!dish && !!session && session.sid === d.dishes?.id && session.n === dish.n && chosen;
  // The amounts and "How it goes" before "Cook this" (Martin, 28 Dec).
  const wanted = dish && !recipe ? `${d.dishes!.id}:${dish.n}:${dish.title}` : "";
  useEffect(() => { if (wanted && dish) d.openRecipe(dish); }, [wanted]);
  // Tapped before the steps were ready: they open as soon as they are, if this page is still on show.
  const [waiting, setWaiting] = useState(false);
  const onShow = useRef(false);
  useFocusEffect(useCallback(() => { onShow.current = true; return () => { onShow.current = false; setWaiting(false); }; }, [n]));
  const cook = async () => {
    unlockSound(); // sound only works after a tap
    if (!dish) return;
    if (!recipe) {
      setWaiting(true);
      const r = await d.openRecipe(dish);
      setWaiting(false);
      if (!r || !onShow.current) return;
    }
    const other = d.dishes?.outcome === "cooked" && !chosen; // that meal is done: Pronto says so here
    d.choose(dish).catch(() => {});
    if (other) return;
    router.navigate({ pathname: "/cook", params: { n: String(dish.n) } });
  };
  const busy = !!d.busy;
  // Cooked without the step-by-step mode: they can say so here too (as at the end of cook.tsx).
  const [told, setTold] = useState("");
  useEffect(() => setTold(""), [n]);
  const canTell = !told && canTellCooked(d.dishes, Number(n));
  const tell = (outcome: "cooked" | "later") => { setTold(thanksFor(outcome, dish!.uses.map((u) => u.name))); d.finish(outcome, dish).catch(() => setTold("")); };

  if (!dish) {
    return (
      <View style={[s.page, { paddingTop: insets.top + space(10), paddingHorizontal: space(5), gap: space(4) }]}>
        {busy ? <Busy label={d.busy} on="cream" /> : <T>This dish isn't available any more.</T>}
        <Action kind="strong" label="Back to Home" onPress={() => router.navigate("/")} />
      </View>
    );
  }

  // With a recipe, "You have" lists its amounts; before, the foods the idea uses.
  const have = recipe
    ? recipe.ingredients.filter((i) => !isBasic(i.name) || dish.uses.some((u) => u.name.toLowerCase() === i.name.toLowerCase()))
      .filter((i) => !dish.to_buy.some((b) => b.item.toLowerCase() === i.name.toLowerCase()))
      .map((i) => ({ name: i.name, amount: i.amount, icon: dish.uses.find((u) => { const a = u.name.toLowerCase(), b = i.name.toLowerCase(); return a.startsWith(b.slice(0, 4)) || b.startsWith(a.slice(0, 4)); })?.icon ?? null }))
    : dish.uses.map((u) => ({ name: u.name, amount: "", icon: u.icon }));

  const asks = feed.asks;
  const basics = recipe ? getOut(recipe, dish.uses.map((u) => u.name), asks && !asks.left.includes("basics") ? asks.answers.basics : null) : null;

  return (
    <View style={s.page}>
      <ScrollView contentContainerStyle={{ paddingBottom: space(canTell || told ? 52 : 36) }}>
        <View>
          <DishPicture dish={dish} height={360} />
          <View style={[StyleSheet.absoluteFill, web({ backgroundImage: "linear-gradient(180deg, rgba(5,28,17,0.4) 0%, rgba(5,28,17,0) 28%, rgba(5,28,17,0) 50%, rgba(5,28,17,0.75) 100%)" })]} />
          <View style={s.heroText}>
            {/* The cuisine on top (Martin, 21 Dec: "what cuisine you're cooking"), the English line under a foreign name. */}
            <Text style={s.kicker}>{[dish.cuisine?.replace(/_/g, " ").toUpperCase(), d.dishes?.slot === "lunch" ? "LUNCH" : "DINNER", `FOR ${d.dishes?.servings ?? 1}`].filter(Boolean).join(" · ")}</Text>
            <Text style={s.heroTitle} accessibilityRole="header">{dish.title}</Text>
            {!!dish.english && <Text style={s.heroEnglish}>{dish.english}</Text>}
          </View>
        </View>

        <View style={s.sheet}>
          <View style={s.stats}>
            <View style={s.stat}><Text style={s.statValue}>{dish.minutes} min</Text><Text style={s.statLabel}>ready in</Text></View>
            <View style={s.stat}><Text style={s.statValue}>{dish.uses.length}</Text><Text style={s.statLabel}>{dish.uses.length === 1 ? "food of yours" : "foods of yours"}</Text></View>
            <View style={s.stat}><Text style={s.statValue}>{dish.to_buy.length || "Nothing"}</Text><Text style={s.statLabel}>to buy</Text></View>
          </View>

          {!!dish.note && (
            <View style={s.why}>
              <Text style={s.whyText}><Text style={{ fontFamily: font.bodyBold }}>Why this: </Text>{dish.note}</Text>
            </View>
          )}

          {!chosen && !d.dishes?.starter && !!dish.ask && <StillHave dish={dish} after={(have) => { if (!have) router.navigate("/dishes"); }} />}

          <Text style={s.h2}>Ingredients</Text>
          <View style={s.seg} accessibilityRole="tablist">
            {([["have", `You have (${have.length})`], ["buy", `To buy (${dish.to_buy.length})`]] as const).map(([k, label]) => (
              <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} onPress={() => setTab(k)}
                style={({ focused }: any) => [s.segItem, tab === k && { backgroundColor: color.mint }, ring(focused)]}>
                <Text style={[s.segText, tab === k && { color: color.onMint, fontFamily: font.bodyBold }]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          {tab === "have" ? (
            <View style={s.foods}>{have.map((f, i) => <Food key={i} name={f.name} icon={f.icon} amount={f.amount} />)}</View>
          ) : dish.to_buy.length ? (
            <View style={{ gap: space(3) }}>
              {dish.to_buy.map((b) => <T key={b.item}><Text style={{ fontFamily: font.bodyBold }}>{b.item}</Text>{b.why ? `: ${b.why}` : ""}</T>)}
            </View>
          ) : <T kind="small">Nothing to buy: it's all in your kitchen.</T>}
          {/* Oil, salt and pepper aren't foods to use up, but people need to have them ready (Martin, 1 Jan). */}
          {!recipe ? <T kind="small">Plus salt, pepper, oil and water.</T> : (
            <>
              {!!basics?.out.length && <Text style={s.getOut}><Text style={{ fontFamily: font.bodyBold, color: color.text }}>Also get out: </Text>{basics.out.join(", ")}</Text>}
              {!!basics?.check.length && <Text style={s.getOut}><Text style={{ fontFamily: font.bodyBold, color: color.text }}>Check you have: </Text>{basics.check.join(", ")}</Text>}
            </>
          )}

          <Text style={s.h2}>How it goes</Text>
          {!recipe && (d.writeError(dish) ? (
            <View style={{ gap: space(3) }} accessibilityLiveRegion="polite">
              <T>{d.writeError(dish)}</T>
              <Action label="Try again" onPress={() => { d.openRecipe(dish); }} />
            </View>
          ) : <Busy label="Writing the steps…" on="cream" />)}
          {recipe && (
            <>
              {/* Only the outline here (Martin, 28 Dec): the full steps are in Cook with me. */}
              <View style={{ gap: space(3) }}>
                {recipe.steps.slice(0, 8).map((st, i) => (
                  <View key={i} style={s.step}>
                    <Text style={s.stepN}>{i + 1}</Text>
                    <Text style={s.stepName}>{stepSummary(st, recipe.cards?.[i]?.title)}</Text>
                  </View>
                ))}
              </View>
            </>
          )}
        </View>
      </ScrollView>

      <View style={[s.back, { top: insets.top + space(3) }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to the dishes" onPress={() => router.navigate("/dishes")}
          style={({ focused }: any) => [s.round, ring(focused)]}><Text style={s.roundText}>←</Text></Pressable>
      </View>

      <View style={[s.bar, { paddingBottom: space(3) }, web({ boxShadow: "0 -4px 18px rgba(11,74,48,0.08)" })]}>
        {!!told && (
          <View style={{ width: "100%", gap: space(3) }} accessibilityLiveRegion="polite">
            <Text style={s.told}>{told}</Text>
            <Action kind="strong" label="Back to Home" onPress={() => router.navigate("/")} />
          </View>
        )}
        {/* Here, not at the end of the page, where nobody saw it. */}
        {!!d.error && !told && <Text style={[s.told, { color: color.danger, backgroundColor: "#FDECEA", width: "100%" }]} accessibilityLiveRegion="polite">{d.error}</Text>}
        {canTell && !busy && (
          <View style={s.tell}>
            <Action style={{ flex: 1 }} label="I cooked it" hint="Pronto marks these foods as used" onPress={() => tell("cooked")} />
            <Action style={{ flex: 1 }} label="Not today" hint="Keeps the foods in your kitchen" onPress={() => tell("later")} />
          </View>
        )}
        {!told && <View>
          <Text style={s.barLabel}>READY IN</Text>
          <Text style={s.barValue}>{dish.minutes} min</Text>
        </View>}
        {told ? null : busy ? <Busy label={d.busy} on="cream" /> : waiting ? <Busy label="Writing the steps…" on="cream" /> : (
          <Pressable accessibilityRole="button" accessibilityHint="Opens the steps" onPress={cook}
            style={({ pressed, focused }: any) => [s.cta, pressed && { opacity: 0.85 }, ring(focused)]}>
            <Text style={s.ctaText}>{started ? "Continue cooking" : "Cook this"}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#FFFFFF" },
  heroText: { position: "absolute", left: space(5), right: space(5), bottom: space(10), gap: 4 },
  kicker: { fontFamily: font.bodyBold, fontSize: size.xs, letterSpacing: 1, color: "#FFFFFF" },
  heroEnglish: { fontFamily: font.body, fontSize: 17, color: "#E4F4EA", marginTop: 2 },
  heroTitle: { fontFamily: font.display, fontSize: 32, lineHeight: 37, color: "#FFFFFF", letterSpacing: -0.6 },
  sheet: { marginTop: -24, backgroundColor: "#FFFFFF", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: space(5), gap: space(4), width: "100%", maxWidth: 620, alignSelf: "center" },
  stats: { flexDirection: "row", gap: space(2) },
  stat: { flex: 1, backgroundColor: "#F1F6F3", borderRadius: radius.m, paddingVertical: space(3), alignItems: "center", gap: 2 },
  statValue: { fontFamily: font.bodyBold, fontSize: size.m, color: color.text },
  statLabel: { fontFamily: font.body, fontSize: size.xs, color: color.muted },
  why: { backgroundColor: color.leaf, borderRadius: radius.m, padding: space(4) },
  whyText: { fontFamily: font.body, fontSize: size.s, lineHeight: 22, color: "#0B4A30" },
  h2: { fontFamily: font.display, fontSize: size.l, color: color.text, marginTop: space(2) },
  seg: { flexDirection: "row", gap: 4, backgroundColor: "#F1F6F3", borderRadius: radius.m, padding: 4 },
  segItem: { flex: 1, minHeight: 42, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  segText: { fontFamily: font.body, fontSize: size.s, color: "#3E4B44" },
  foods: { flexDirection: "row", flexWrap: "wrap", rowGap: space(4) },
  food: { width: "25%", alignItems: "center", gap: 4, paddingHorizontal: 2 },
  foodName: { fontFamily: font.bodyBold, fontSize: size.xs, color: color.text, textAlign: "center" },
  foodAmount: { fontFamily: font.body, fontSize: 12, color: color.muted, textAlign: "center" },
  getOut: { fontFamily: font.body, fontSize: size.s, lineHeight: 22, color: color.muted },
  step: { flexDirection: "row", gap: space(3), alignItems: "center" },
  stepName: { flex: 1, fontFamily: font.body, fontSize: size.m, lineHeight: 23, color: color.text },
  stepN: { width: 28, height: 28, borderRadius: 14, backgroundColor: color.leaf, color: "#0B4A30", textAlign: "center", lineHeight: 28, fontFamily: font.bodyBold, fontSize: size.s, overflow: "hidden" },
  back: { position: "absolute", left: space(4) },
  round: { width: 44, height: 44, borderRadius: 12, backgroundColor: "rgba(18,32,26,0.55)", alignItems: "center", justifyContent: "center" },
  roundText: { color: "#FFFFFF", fontSize: 22 },
  bar: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: "#FFFFFF", borderTopWidth: 1, borderTopColor: color.edge, paddingTop: space(3), paddingHorizontal: space(5), flexDirection: "row", flexWrap: "wrap", rowGap: space(3), alignItems: "center", justifyContent: "space-between" },
  tell: { width: "100%", flexDirection: "row", gap: space(3) },
  told: { fontFamily: font.body, fontSize: size.s, lineHeight: 22, color: "#0B4A30", backgroundColor: color.leaf, borderRadius: radius.m, padding: space(3) },
  barLabel: { fontFamily: font.bodyBold, fontSize: 12, letterSpacing: 0.8, color: color.muted },
  barValue: { fontFamily: font.display, fontSize: size.l, color: color.text },
  cta: { minHeight: 54, borderRadius: radius.pill, backgroundColor: color.mint, paddingHorizontal: space(6), justifyContent: "center" },
  ctaText: { fontFamily: font.bodyBold, fontSize: size.m, color: color.onMint },
});
