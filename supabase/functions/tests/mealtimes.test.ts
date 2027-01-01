import { assertEquals as eq } from "jsr:@std/assert@1.0.13";
import { cleanTimes, daysOf, mergeTimes, rowsOf, sendFrom, slotsFor, weekday } from "../_shared/mealtimes.ts";

Deno.test("which meals: from the days at home", () => {
  eq(slotsFor([0], []), "lunch_only"); eq(slotsFor([], [0]), "dinner_only"); eq(slotsFor([], []), "dinner_only"); eq(slotsFor([1], [2]), "lunch_and_dinner");
});
Deno.test("days: only the ones they said, every day when they never said", () => {
  eq(daysOf("dinner", "dinner_only", { evenings: [1, 3] }), [1, 3]);
  eq(daysOf("lunch", "dinner_only", { lunches: [1] }), []);
  eq(daysOf("dinner", "lunch_only", { evenings: [1] }), []);
  eq(daysOf("lunch", "lunch_and_dinner", { lunches: [] }).length, 7);
  eq(daysOf("dinner", "dinner_only", null).length, 7);
});
Deno.test("rows: Friday dinner is weekend, Sunday dinner and Friday lunch are weekdays", () => {
  eq(rowsOf("lunch_and_dinner", { lunches: [4], evenings: [4] }), { lunch: ["weekdays"], dinner: ["weekends"] });
  eq(rowsOf("lunch_and_dinner", { lunches: [6], evenings: [6] }), { lunch: ["weekends"], dinner: ["weekdays"] });
  eq(rowsOf("dinner_only", { evenings: [0, 5] }), { lunch: [], dinner: ["weekdays", "weekends"] });
});
Deno.test("times: half hours in range or varies, the rest dropped", () => {
  eq(cleanTimes({ lunch: { weekdays: "13:30", weekends: "13:15" }, dinner: { weekdays: "varies", weekends: "17:00" }, other: 1 }), { lunch: { weekdays: "13:30" }, dinner: { weekdays: "varies" } });
  eq(cleanTimes(null), {}); eq(cleanTimes("x"), {});
  eq(mergeTimes({ dinner: { weekdays: "20:00", weekends: "21:00" } }, { dinner: { weekdays: "19:30" } }), { dinner: { weekdays: "19:30", weekends: "21:00" } });
});
Deno.test("notification: mealtime minus cooking minus half an hour", () => {
  const a = { lunches: [0], evenings: [0, 4], times: { lunch: { weekdays: "13:30" }, dinner: { weekdays: "20:30", weekends: "varies" } } };
  eq(sendFrom("dinner", 0, "lunch_and_dinner", a, 30), 19 * 60 + 30);
  eq(sendFrom("dinner", 4, "lunch_and_dinner", a, 30), 18 * 60 + 30); // varies: as before
  eq(sendFrom("dinner", 1, "lunch_and_dinner", a, 30), null); // not at home
  eq(sendFrom("lunch", 0, "lunch_and_dinner", a, 30), 12 * 60 + 30);
  eq(sendFrom("lunch", 0, "dinner_only", a, 30), null);
  eq(sendFrom("lunch", 2, "lunch_and_dinner", null, 30), 11 * 60 + 30);
  eq(sendFrom("lunch", 0, "lunch_only", { lunches: [0], times: { lunch: { weekdays: "11:00" } } }, 60), 10 * 60); // never before 10:00
  eq(sendFrom("dinner", 0, "dinner_only", { times: { dinner: { weekdays: "23:00" } } }, 15), 21 * 60); // nor too late
});
Deno.test("weekday: Monday is 0", () => { eq(weekday("2027-01-01"), 4); eq(weekday("2027-01-03"), 6); eq(weekday("2027-01-04"), 0); });
