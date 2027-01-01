// A month calendar for use-by dates (Martin, 15 Dec: "just a calendar"):
// ‹ › to change month, today with a green ring, the current date filled
// (red while it's past and still Pronto's guess), or Pronto's guess dashed.
// Shared by the food details sheet and the dates asked while dishes load.
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ringRound } from "./ui";
import { color, font, space, radius } from "./theme";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parse = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };

export function Calendar({ marked, markStyle = "filled", past = false, selected, onPick, cell = 42 }: {
  marked?: string | null;          // the date to show (YYYY-MM-DD)
  markStyle?: "filled" | "dashed"; // filled: the food's date; dashed: Pronto's guess
  past?: boolean;                  // filled red instead of green
  selected?: string | null;        // a day picked but not saved yet
  onPick: (day: string) => void;
  cell?: number;
}) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const start = marked ? parse(marked) : today;
  const [month, setMonth] = useState(new Date(start.getFullYear(), start.getMonth(), 1));
  const lead = (month.getDay() + 6) % 7;
  const dim = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = [...Array(lead).fill(null), ...Array.from({ length: dim }, (_, n) => new Date(month.getFullYear(), month.getMonth(), n + 1))];
  const go = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  return (
    <View style={s.box}>
      <View style={s.head}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous month" onPress={() => go(-1)} style={({ focused }: any) => [s.nav, ringRound(focused)]}>
          <Text style={s.navText}>‹</Text>
        </Pressable>
        <Text style={s.month} accessibilityRole="header">{`${MONTHS[month.getMonth()]} ${month.getFullYear()}`}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Next month" onPress={() => go(1)} style={({ focused }: any) => [s.nav, ringRound(focused)]}>
          <Text style={s.navText}>›</Text>
        </Pressable>
      </View>
      <View style={s.row} importantForAccessibility="no">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, n) => <Text key={n} style={s.dow}>{d}</Text>)}
      </View>
      <View style={s.grid}>
        {cells.map((d, n) => {
          if (!d) return <View key={`b${n}`} style={{ width: `${100 / 7}%`, height: cell }} />;
          const day = iso(d);
          const isToday = d.getTime() === today.getTime();
          const isMark = day === marked, isSel = day === selected;
          // Once a new day is picked, the old date shows as a dashed ring only.
          const fill = isSel || (isMark && markStyle === "filled" && !selected);
          const bg = isSel ? "#0F5C36" : fill ? (past ? color.today : "#0F5C36") : "transparent";
          return (
            <View key={day} style={{ width: `${100 / 7}%`, alignItems: "center", height: cell + 2 }}>
              <Pressable accessibilityRole="button"
                accessibilityLabel={`${DOW[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}${isToday ? ", today" : ""}${isMark ? (markStyle === "dashed" ? ", Pronto's guess" : ", use by") : ""}`}
                accessibilityState={{ selected: isSel }} onPress={() => onPick(day)}
                style={({ focused }: any) => [{ width: cell, height: cell, borderRadius: cell / 2, alignItems: "center", justifyContent: "center", backgroundColor: bg,
                  borderWidth: fill ? 0 : isToday ? 2 : isMark ? 2 : 0, borderColor: isToday ? "#5FA77A" : "#9AA69F", borderStyle: !fill && isMark && !isToday ? "dashed" : "solid" }, ringRound(focused)]}>
                <Text style={[s.day, (isToday || isMark || isSel) && { fontFamily: font.bodyBold }, fill && { color: "#FFFFFF" }]}>{d.getDate()}</Text>
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  box: { borderRadius: 24, backgroundColor: "#F3F8F5", paddingHorizontal: space(2), paddingTop: space(2), paddingBottom: space(3) },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  nav: { width: 44, height: 44, borderRadius: radius.btn, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF" },
  navText: { fontFamily: font.bodyBold, fontSize: 24, lineHeight: 26, color: "#0B4A30", marginTop: -3 },
  month: { fontFamily: font.bodyBold, fontSize: 16, color: color.text },
  row: { flexDirection: "row", paddingTop: space(2), paddingBottom: space(1) },
  dow: { width: `${100 / 7}%`, textAlign: "center", fontFamily: font.bodyBold, fontSize: 11, color: "#6B7871" },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  day: { fontFamily: font.body, fontSize: 15, color: color.text },
});
