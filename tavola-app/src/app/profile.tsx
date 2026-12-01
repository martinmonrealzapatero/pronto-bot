// You: your streak and your week, going away, your settings and your data.
// Settings ask Pronto in plain words, so the same consent steps and
// confirmations apply as anywhere else (allergies need consent; leaving
// deletes everything); the answer appears in the chat. The "Your week"
// switch and going away are done directly.
import { useEffect, useState } from "react";
import { Image, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { call, devMode, supabase } from "../lib/api";
import { useFeed } from "../lib/feed";
import { StreakCard } from "../lib/Streak";
import PushPrompt from "../lib/push";
import { Action, Badge, Busy, Card, T, styles, ring, ringRound } from "../lib/ui";
import { color, font, glow, radius, size, space } from "../lib/theme";

// The last day away, from today, as YYYY-MM-DD in this phone's calendar.
// Going away (Martin, 18 November): people say the day they're back. The
// server takes the last day away, so that is the day before.
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
function plusDays(base: string | null, n: number) {
  const d = base ? new Date(`${base}T12:00:00`) : new Date();
  d.setDate(d.getDate() + n);
  return iso(d);
}
// "The weekend": Saturday and Sunday, back on Monday. On a Saturday or Sunday
// it starts today; on a weekday it starts on the coming Saturday.
function weekend() {
  const d = new Date(), wd = d.getDay(); // 0 Sunday … 6 Saturday
  const from = wd === 6 || wd === 0 ? iso(d) : plusDays(null, 6 - wd);
  const back = plusDays(null, wd === 0 ? 1 : 8 - wd);
  return { from, back };
}
const lastDayBefore = (back: string) => plusDays(back, -1);
const niceDay = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));

// These rows ask Pronto in the chat (allergies need the consent wording there;
// pausing and reporting are conversations). Servings, cooking time and meals
// are changed right here (UI round 1: doing those through the chat confused people).
const GROUPS: [string, [string, string][]][] = [
  ["Ask Pronto (opens the chat)", [
    ["Allergies and diet", "which allergies or diet do you have saved for me?"],
    ["Pause messages", "pause messages for a while"],
    ["What Pronto can do", "help"],
    ["Report a problem to Martin", "report"],
  ]],
];
const COOK: [string, number][] = [["Under 15 min", 15], ["15–30 min", 30], ["30–45 min", 45], ["45+ min", 60]];
const NOTICE = "https://docs.google.com/document/d/1Jg6wtO-D-xuG0njaSMWndX9wRJY1cxWzh8o3rlbUszY/edit?usp=sharing";

// A choice row: the options as buttons, the current one marked.
function Choice<V>({ options, value, onPick, disabled }: { options: [string, V][]; value: V; onPick: (v: V) => void; disabled?: boolean }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space(2) }}>
      {options.map(([label, v]) => (
        <Action key={label} kind={v === value ? "strong" : "quiet"} label={v === value ? `✓ ${label}` : label}
          disabled={disabled} onPress={() => v !== value && onPick(v)} />
      ))}
    </View>
  );
}

function Row({ label, onPress, disabled, hint = "Opens the chat with Pronto" }: { label: string; onPress: () => void; disabled?: boolean; hint?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityHint={hint} disabled={disabled} onPress={onPress}
      style={({ pressed, focused }: any) => [s.row, pressed && { backgroundColor: color.glassStrong }, ringRound(focused), disabled && { opacity: 0.45 }]}>
      <Text style={s.rowText}>{label}</Text>
      <Text style={s.chevron} importantForAccessibility="no">›</Text>
    </Pressable>
  );
}

// Line icons for the sections (Martin, 22 Nov: no emoji, as in the mockup).
const LINE = {
  star: require("../../assets/tabs/star.png"), meals: require("../../assets/tabs/meals.png"),
  away: require("../../assets/tabs/away.png"), help: require("../../assets/tabs/help.png"),
  week: require("../../assets/tabs/week.png"), bell: require("../../assets/tabs/bell.png"),
  idea: require("../../assets/tabs/idea.png"), lock: require("../../assets/tabs/lock.png"),
  alert: require("../../assets/tabs/alert.png"), leaf: require("../../assets/tabs/leaf.png"),
  profile: require("../../assets/tabs/profile.png"),
};

// A section as one button (redesign, 21 Nov): title and a one-line summary;
// the details open on tap, so the page isn't a wall of boxes.
function Fold({ icon, title, sub, children }: { icon: keyof typeof LINE; title: string; sub: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={[s.fold, glow.panel]}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${title}. ${sub}`} onPress={() => setOpen(!open)}
        style={({ pressed, focused }: any) => [s.foldHead, pressed && { backgroundColor: color.glassStrong }, ringRound(focused)]}>
        <View style={s.foldIcon}><Image source={LINE[icon]} style={{ width: 22, height: 22, tintColor: "#0B4A30" }} importantForAccessibility="no" /></View>
        <View style={{ flex: 1 }}>
          <Text style={s.foldTitle}>{title}</Text>
          <Text style={s.foldSub} numberOfLines={1}>{sub}</Text>
        </View>
        <Text style={s.chevron} importantForAccessibility="no">{open ? "▾" : "›"}</Text>
      </Pressable>
      {open && <View style={s.foldBody}>{children}</View>}
    </View>
  );
}

export default function Profile() {
  const feed = useFeed();
  useEffect(() => { feed.refresh().catch(() => {}); }, []);
  // Meals cooked and favourites (Martin, 18 November).
  const [meals, setMeals] = useState<{ id: string; dish: string; day: string; favourite: boolean }[]>([]);
  const [allMeals, setAllMeals] = useState(false);
  const loadMeals = (extra: Record<string, unknown> = {}) =>
    call<{ meals: typeof meals }>("meals", extra).then((r) => setMeals(r.meals ?? [])).catch(() => {});
  useEffect(() => { loadMeals(); }, []);
  const favourites = [...new Map(meals.filter((m) => m.favourite).map((m) => [m.dish.toLowerCase(), m])).values()];
  const [download, setDownload] = useState<"" | "busy" | "done" | string>("");
  const [privacy, setPrivacy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [backOn, setBackOn] = useState<string | null>(null);
  // Every settings change says "Saved" for a moment (UI round 3: no feedback).
  const save = (change: Parameters<typeof feed.setSettings>[0]) =>
    feed.setSettings(change).then(() => { setSaved(true); setTimeout(() => setSaved(false), 2500); }).catch(() => {});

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

  const ask = (words: string) => { router.navigate("/pronto"); feed.say(words).catch(() => {}); };
  const approved = feed.status === "approved";
  const busy = !!feed.busy;
  const streak = feed.week?.run ? Number(feed.week.run.match(/\d+/)?.[0] ?? 0) : 0;
  const week = feed.week;

  return (
    <ScrollView style={styles.page} contentContainerStyle={[styles.column, { paddingTop: space(12), paddingBottom: space(10) }]}>
      {/* As in the mockup (Martin, 22 Nov): a short header, the streak card, then sections. */}
      <View style={s.header}>
        <View style={s.me}><Image source={LINE.profile} style={{ width: 28, height: 28, tintColor: "#FFFFFF" }} importantForAccessibility="no" /></View>
        <View style={{ flex: 1 }}>
          <T kind="title">My profile</T>
          {feed.settings && <T kind="small">{`Cooking for ${feed.settings.servings} · ${feed.settings.meals === "dinner_only" ? "dinner ideas" : "lunch and dinner ideas"}`}</T>}
        </View>
      </View>
      {busy ? <Busy label={feed.busy} /> : null}
      {!!feed.error && <T style={{ color: color.danger, marginTop: space(3) }}>{feed.error}</T>}

      {approved && week && (
        <View style={{ marginTop: space(5) }}>
          <StreakCard week={week} onUpdate={() => router.navigate("/fridge")} />
        </View>
      )}
      {approved && week && (
        <View style={{ marginTop: space(5) }}>
          {/* Used in time and thrown away, kept apart (Martin, 23 Nov): the
              pilot's real numbers on waste. */}
          <Fold icon="leaf" title="This week you saved"
            sub={week.used ? `${(week.used_eur ?? 0) >= 1 ? `€${week.used_eur} of food not wasted · ` : ""}${week.used} ${week.used === 1 ? "food" : "foods"} used in time${week.binned ? ` · ${week.binned} thrown away` : ""}`
              : week.binned ? `${week.binned} ${week.binned === 1 ? "food" : "foods"} thrown away this week` : "Food you use before it goes off counts here"}>
            <T kind="small">{"Food you used up before its date, so it didn't end up in the bin. The amount is roughly what it cost you."}</T>
            <View style={s.savedRow}>
              <View style={[s.savedBox, { backgroundColor: "#E8F6EE" }]}>
                <Text style={[s.mid, { color: color.mint }]}>{(week.used_eur ?? 0) >= 1 ? `€${week.used_eur}` : `${week.used ?? 0}`}</Text>
                <T kind="small">{`${week.used ?? 0} ${week.used === 1 ? "food" : "foods"} used in time`}</T>
              </View>
              <View style={[s.savedBox, { backgroundColor: "#FDEDEA" }]}>
                <Text style={[s.mid, { color: color.today }]}>{(week.binned_eur ?? 0) >= 1 ? `€${week.binned_eur}` : `${week.binned ?? 0}`}</Text>
                <T kind="small">{`${week.binned ?? 0} thrown away`}</T>
              </View>
            </View>
            {!!week.used_names?.length && <T kind="small"><Text style={{ fontFamily: font.bodyBold }}>Used: </Text>{week.used_names.join(", ")}</T>}
            {!!week.binned_names?.length && <T kind="small"><Text style={{ fontFamily: font.bodyBold }}>Thrown away: </Text>{week.binned_names.join(", ")}</T>}
            {!week.used && !week.binned && <T kind="small">Use a food before its date and it counts here.</T>}
            {(week.meals ?? 0) > 0 && <T kind="small">{`${week.meals} ${week.meals === 1 ? "meal" : "meals"} cooked at home`}</T>}
            <T kind="small" style={{ marginTop: space(2) }}>{`${week.note} When you mark a food, choose "Finished" or "Threw it away", so these stay right.`}</T>
          </Fold>
        </View>
      )}

      
      {approved && (
        <Fold icon="star" title="My meals" sub={meals.length ? `${meals.length} cooked · ${favourites.length} ${favourites.length === 1 ? "favourite" : "favourites"}` : "What you cooked and your favourites"}>
          <T kind="heading">My favourite meals</T>
          {favourites.length === 0
            ? <T kind="small">After you cook something, tap "⭐ Save to favourites". Pronto will suggest your favourites when you have the food for them.</T>
            : favourites.map((m) => (
              <View key={m.id} style={s.mealRow}>
                <Text style={[s.mealName, { flex: 1 }]}>{m.dish}</Text>
                <Action kind="quiet" label="Remove" hint={`Removes ${m.dish} from favourites`} onPress={() => loadMeals({ fav: m.id, on: false })} />
              </View>
            ))}
          <T kind="heading" style={{ marginTop: space(3) }}>Meals I cooked</T>
          {meals.length === 0
            ? <T kind="small">Meals you cook from Pronto's ideas, or tell Pronto about, show up here with the date.</T>
            : (allMeals ? meals : meals.slice(0, 6)).map((m) => (
              <View key={m.id} style={s.mealRow}>
                <View style={{ flex: 1 }}>
                  <Text style={s.mealName}>{m.dish}</Text>
                  <T kind="small">{new Date(`${m.day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}</T>
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel={m.favourite ? `Remove ${m.dish} from favourites` : `Save ${m.dish} to favourites`}
                  onPress={() => loadMeals({ fav: m.id, on: !m.favourite })} hitSlop={10}
                  style={({ focused }: any) => [{ padding: space(2) }, ring(focused)]}>
                  <Text style={{ fontSize: 22, opacity: m.favourite ? 1 : 0.35 }}>⭐</Text>
                </Pressable>
              </View>
            ))}
          {meals.length > 6 && !allMeals && <Action kind="quiet" label={`Show all ${meals.length}`} onPress={() => setAllMeals(true)} />}
        </Fold>
      )}

      {approved && feed.settings && (
        <Fold icon="meals" title="Meals and servings" sub={`For ${feed.settings.servings} · up to ${feed.settings.cook_minutes} min · ${feed.settings.meals === "dinner_only" ? "dinner" : "lunch and dinner"}`}>
          <T kind="small">Cooking for</T>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
            <Action label="−" disabled={busy || feed.settings.servings <= 1} onPress={() => save({ servings: feed.settings!.servings - 1 })} hint="One person fewer" />
            <Text style={s.mid} accessibilityLiveRegion="polite">{feed.settings.servings} {feed.settings.servings === 1 ? "person" : "people"}</Text>
            <Action label="+" disabled={busy || feed.settings.servings >= 8} onPress={() => save({ servings: feed.settings!.servings + 1 })} hint="One person more" />
          </View>
          <T kind="small">Cooking time on weekdays</T>
          <Choice options={COOK} value={feed.settings.cook_minutes} disabled={busy} onPick={(v) => save({ cook_minutes: v })} />
          <T kind="small">Ideas for</T>
          <Choice options={[["Dinner", "dinner_only"], ["Lunch and dinner", "lunch_and_dinner"]]} value={feed.settings.meals} disabled={busy}
            onPick={(v) => save({ meals: v })} />
          {saved && <Text style={{ color: color.mint }} accessibilityLiveRegion="polite">✓ Saved</Text>}
        </Fold>
      )}

      {approved && (
        <Fold icon="away" title="Going away?" sub={feed.awayUntil ? `Away until ${niceDay(feed.awayUntil)}` : "Pause ideas and keep your streak"}>
          {feed.awayUntil ? (
            <>
              <T>{feed.awayFrom ? `Away from ${niceDay(feed.awayFrom)}` : `Away until ${niceDay(feed.awayUntil)}`}, back on {niceDay(plusDays(feed.awayUntil, 1))}. No ideas or reminders while you're away, and your streak waits for you.</T>
              <View style={{ alignItems: "flex-start", marginTop: space(2) }}>
                <Action label={feed.awayFrom ? "Cancel this trip" : "I'm back"} disabled={busy} onPress={() => feed.away("back").catch(() => {})} />
              </View>
            </>
          ) : (
            <>
              <T kind="small">Pronto stops ideas and reminders while you're away, and your streak is paused.</T>
              {backOn ? (
                <View style={{ marginTop: space(2), gap: space(2) }} accessibilityLabel="Choose the day you're back">
                  <T kind="small">I'm back on</T>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: space(2) }}>
                    <Action kind="plain" label="− 1 day" disabled={backOn <= plusDays(null, 1)} onPress={() => setBackOn(plusDays(backOn, -1))} />
                    <T style={{ flex: 1, textAlign: "center", fontWeight: "700" }}>{niceDay(backOn)}</T>
                    <Action kind="plain" label="+ 1 day" onPress={() => setBackOn(plusDays(backOn, 1))} />
                  </View>
                  <View style={{ flexDirection: "row", gap: space(2) }}>
                    <View style={{ flex: 1 }}><Action kind="plain" label="+ 1 week" onPress={() => setBackOn(plusDays(backOn, 7))} /></View>
                    <View style={{ flex: 1 }}><Action kind="strong" label="Save" disabled={busy}
                      onPress={() => feed.away(lastDayBefore(backOn)).then(() => setBackOn(null)).catch(() => {})} /></View>
                  </View>
                  <View style={{ alignItems: "flex-start" }}><Action kind="quiet" label="Cancel" onPress={() => setBackOn(null)} /></View>
                </View>
              ) : (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space(2), marginTop: space(2) }}>
                  <Action label="The weekend" hint={`Saturday and Sunday, back on ${niceDay(weekend().back)}`} disabled={busy} onPress={() => { const w = weekend(); feed.away(lastDayBefore(w.back), w.from).catch(() => {}); }} />
                  <Action label="1 week" hint={`Back on ${niceDay(plusDays(null, 7))}`} disabled={busy} onPress={() => feed.away(lastDayBefore(plusDays(null, 7))).catch(() => {})} />
                  <Action label="Choose the day I'm back" disabled={busy} onPress={() => setBackOn(plusDays(null, 3))} />
                </View>
              )}
            </>
          )}
        </Fold>
      )}

      {GROUPS.map(([title, rows]) => (
        <Fold key={title} icon="help" title="Allergies, diet and help" sub="Ask Pronto in the chat">
          <View>
            {rows.map(([label, words], n) => (
              <View key={label} style={n > 0 && s.divider}><Row label={label} disabled={busy} onPress={() => ask(words)} /></View>
            ))}
          </View>
        </Fold>
      ))}

      <Fold icon="week" title="Your week and streak" sub={feed.weekOn ? "On" : "Off"}>
        <View style={{ gap: space(3) }}>
          <T kind="small">
            {feed.weekOn
              ? "On. You see your numbers and streak here, and Pronto adds a short summary on Sunday evening."
              : "Off. No weekly numbers or streak, and no Sunday summary."}
          </T>
          <View style={{ alignItems: "flex-start" }}>
            <Action kind="quiet" label={feed.weekOn ? "Turn off" : "Turn on"} disabled={busy} onPress={() => feed.setWeek(!feed.weekOn).catch(() => {})} />
          </View>
        </View>
      </Fold>

      {approved && (
        <Fold icon="bell" title="Notifications" sub="Dinner ideas and the weekly email">
          <View style={{ gap: space(3) }}>
            <PushPrompt where="profile" />
            {feed.email && (
              <View style={[s.divider, { paddingTop: space(3), gap: space(3) }]}>
                <T kind="heading">Weekly email</T>
                <T kind="small">
                  {feed.email.mode === "off"
                    ? "Off. Pronto won't email you."
                    : feed.email.mode === "on"
                      ? `Every week. On Sunday evening, an email${feed.email.address ? ` to ${feed.email.address}` : ""} with the foods to use up that week.`
                      : `Only when needed. If Pronto can't send you notifications, or you haven't used it for 3 days, it emails you${feed.email.address ? ` at ${feed.email.address}` : ""} on Sunday evening with the foods to use up that week.`}
                </T>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space(2) }}>
                  {feed.email.mode !== "on" && <Action kind="quiet" label="Every week" disabled={busy} onPress={() => feed.setEmail("on").catch(() => {})} />}
                  {feed.email.mode !== "auto" && <Action kind="quiet" label="Only when needed" disabled={busy} onPress={() => feed.setEmail("auto").catch(() => {})} />}
                  {feed.email.mode !== "off" && <Action kind="quiet" label="Turn off" disabled={busy} onPress={() => feed.setEmail("off").catch(() => {})} />}
                </View>
              </View>
            )}
          </View>
        </Fold>
      )}

      {approved && <Fold icon="idea" title="Ideas to make Pronto better" sub="Tell Martin what would help"><IdeaBox /></Fold>}

      {approved && <Fold icon="star" title="Tell a friend" sub="Share the sign-up link"><TellAFriend /></Fold>}

      <Fold icon="lock" title="Privacy and my data" sub="See, download or delete it">
        <View style={{ gap: space(3) }}>
          <Row label="How Pronto uses your data" hint="Shows a short summary" onPress={() => setPrivacy(true)} />
          <Row label="Show the tour again" hint="Three quick steps on how Pronto works" onPress={() => { feed.tourAgain().then(() => router.navigate("/pronto")).catch(() => {}); }} />
          <T kind="small">A file with everything Pronto holds about you: your answers, fridge list, meals and Pronto's messages to you. It's made when you ask and goes only to this device.</T>
          <View style={{ alignItems: "flex-start" }}>
            <Action label={download === "busy" ? "Preparing your file…" : "Download my data"} disabled={download === "busy"} onPress={downloadData} />
          </View>
          {download === "done" && <T kind="small">Downloaded. Check your downloads folder.</T>}
          {download && download !== "busy" && download !== "done" && <T kind="small" style={{ color: color.danger }}>{download}</T>}
        </View>
      </Fold>

      <View style={{ marginTop: space(8), gap: space(3), alignItems: "flex-start" }}>
        <Text style={s.group}>Leaving</Text>
        <Action kind="danger" label="Leave and delete my data" disabled={busy} onPress={() => ask("I want to leave the pilot and delete my data")} />
        {!devMode && <Action kind="quiet" label="Sign out on this device" onPress={() => supabase.auth.signOut().then(() => router.navigate("/pronto"))} />}
      </View>
      <Modal visible={privacy} transparent animationType="slide" onRequestClose={() => setPrivacy(false)}>
        <Pressable style={s.scrim} onPress={() => setPrivacy(false)} accessibilityLabel="Close" />
        <View style={[s.sheet, glow.panel]} accessibilityViewIsModal>
          <T kind="title">Your data, in short</T>
          <View style={{ gap: space(3), marginTop: space(4) }}>
            <T>• An AI service (Anthropic's Claude) reads your receipts and messages so Pronto can reply, and the date on any pack photo you take (the photo isn't kept).</T>
            <T>• Your messages aren't stored: only what kind of request each was.</T>
            <T>• Problem reports and ideas you send us are kept for 30 days so we can fix and improve Pronto, then deleted.</T>
            <T>• Receipt photos are deleted within 48 hours. Your fridge list is kept until 60 days after the pilot ends.</T>
            <T>• Allergies and diet are saved only with your consent, encrypted.</T>
            <T>• Download a copy any time below, or leave and delete everything.</T>
          </View>
          <View style={{ gap: space(3), marginTop: space(6) }}>
            <Action kind="strong" label="Read the full privacy notice" onPress={() => Linking.openURL(NOTICE)} />
            <Action kind="quiet" label="Close" onPress={() => setPrivacy(false)} />
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

// Tell a friend (Martin, 1 Dec: "maybe you just share a link"): the public
// sign-up form, nothing else. Nothing about the person is sent or kept; Martin
// still approves each sign-up, so the pilot stays small.
const SIGNUP_URL = "https://tally.so/r/Eqk4l4";
function TellAFriend() {
  const [note, setNote] = useState("");
  const share = async () => {
    const text = "I'm trying Tavola: you send your supermarket receipts and it suggests meals from what's in your fridge. Sign up here:";
    const nav = (globalThis as any).navigator;
    try {
      if (nav?.share) { await nav.share({ title: "Tavola", text, url: SIGNUP_URL }); return; }
      await nav?.clipboard?.writeText(`${text} ${SIGNUP_URL}`);
      setNote("Link copied. Paste it in a message to your friend.");
    } catch {
      setNote(`Send them this link: ${SIGNUP_URL}`);
    }
  };
  return (
    <View style={{ gap: space(2) }}>
      <T kind="small">The pilot is small, so Martin approves each person who signs up.</T>
      <Row label="Share the sign-up link" hint="Opens your phone's share menu" onPress={share} />
      {!!note && <View accessibilityLiveRegion="polite"><T kind="small">{note}</T></View>}
    </View>
  );
}

// Ideas to make Pronto better (Martin, 16-18 November): any time, one box.
// Sent to Martin and kept 30 days; Martin picks which ones to build, and the
// person hears from Pronto when theirs is in the app.
function IdeaBox() {
  const [idea, setIdea] = useState("");
  const [state, setState] = useState<"" | "busy" | "sent" | string>("");
  const send = () => {
    setState("busy");
    call("idea", { idea }).then(() => { setIdea(""); setState("sent"); })
      .catch((e) => setState(e instanceof Error ? e.message : "It didn't send. Try again."));
  };
  return (
    <View style={{ marginTop: space(8) }}>
      <Text style={s.group}>Ideas to make Pronto better</Text>
      <View style={[s.list, glow.panel, { padding: space(4), gap: space(3) }]}>
        {state === "sent" ? (
          <>
            <T>Thank you! Martin reads every idea. If yours gets built, Pronto will tell you.</T>
            <View style={{ alignItems: "flex-start" }}><Action kind="quiet" label="Send another idea" onPress={() => setState("")} /></View>
          </>
        ) : (
          <>
            <T kind="small">What would make Pronto more useful for you? Something broken goes in the Report tab instead.</T>
            <TextInput value={idea} onChangeText={setIdea} multiline maxLength={1000} placeholder="For example: let me plan meals for the whole week"
              placeholderTextColor={color.muted} accessibilityLabel="Your idea" style={s.ideaBox} />
            {!!state && state !== "busy" && <T kind="small" style={{ color: color.danger }}>{state}</T>}
            <View style={{ alignItems: "flex-start" }}>
              <Action label={state === "busy" ? "Sending…" : "Send idea"} disabled={state === "busy" || idea.trim().length < 3} onPress={send} />
            </View>
          </>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  savedRow: { flexDirection: "row", gap: space(3), marginVertical: space(3) },
  savedBox: { flex: 1, borderRadius: radius.m, padding: space(3), gap: 2 },
  header: { flexDirection: "row", alignItems: "center", gap: space(4) },
  me: { width: 56, height: 56, borderRadius: 28, backgroundColor: color.mint, alignItems: "center", justifyContent: "center" },
  fold: { marginTop: space(3), backgroundColor: "#FFFFFF", borderRadius: radius.l, borderWidth: 1, borderColor: color.edge, overflow: "hidden" },
  foldHead: { flexDirection: "row", alignItems: "center", gap: space(3), minHeight: 64, paddingHorizontal: space(4), paddingVertical: space(3) },
  foldIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: color.leaf, alignItems: "center", justifyContent: "center" },
  foldTitle: { fontFamily: font.bodyBold, fontSize: size.m, color: color.text },
  foldSub: { fontFamily: font.body, fontSize: size.xs, color: color.muted, marginTop: 2 },
  foldBody: { paddingHorizontal: space(4), paddingBottom: space(4), gap: space(2) },
  ideaBox: {
    minHeight: 90, borderRadius: radius.m, borderWidth: 1, borderColor: color.edgeStrong, backgroundColor: color.glass,
    padding: space(3), color: color.text, fontFamily: font.body, fontSize: size.m, textAlignVertical: "top",
  },
  mealRow: { flexDirection: "row", alignItems: "center", gap: space(2), paddingVertical: space(1) },
  mealName: { fontFamily: font.bodyBold, fontSize: size.m, color: color.text },
  scrim: { flex: 1, backgroundColor: "rgba(18,32,26,0.45)" },
  sheet: {
    position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: color.deep, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl,
    borderWidth: 1, borderColor: color.edge, padding: space(6), paddingBottom: space(10), width: "100%", maxWidth: 620, alignSelf: "center",
  },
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
