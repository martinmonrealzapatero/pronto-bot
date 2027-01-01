import { assertEquals } from "jsr:@std/assert@1.0.13";
import { dishRoles } from "../_shared/dish-roles.ts";

const idea = (minutes: number, foods: [string, number | null][], cookedBefore = false) =>
  ({ minutes, foods: foods.map(([name, days]) => ({ name, days })), cookedBefore });

Deno.test("the food going off soonest makes the big photo, the quickest sits next to it", () => {
  const { roles, order } = dishRoles([idea(10, [["eggs", 5]]), idea(20, [["chicken", 0], ["lettuce", 2]]), idea(30, [["lentils", null]])]);
  assertEquals(roles, [{ role: "fast" }, { role: "use", food: "chicken", days: 0 }, { role: "new" }]);
  assertEquals(order, [1, 0, 2]);
});

Deno.test("nothing going off soon: Pronto's first idea leads with no label", () => {
  const { roles, order } = dishRoles([idea(15, [["pasta", null]]), idea(10, [["eggs", 6]], true), idea(25, [["rice", 30]], true)]);
  assertEquals(roles, [{ role: null }, { role: "fast" }, { role: null }]);
  assertEquals(order, [0, 1, 2]);
});

Deno.test("not quicker than the big one: no fastest label", () => {
  const { roles } = dishRoles([idea(10, [["chicken", 1]]), idea(20, []), idea(30, [])]);
  assertEquals(roles, [{ role: "use", food: "chicken", days: 1 }, { role: "new" }, { role: null }]);
});

Deno.test("the big photo: a dish with its own photo first, unless something goes off today", () => {
  const idea = (pictured: boolean, days: number | null) => ({ minutes: 20, cookedBefore: false, pictured, foods: [{ name: "x", days }] });
  assertEquals(dishRoles([idea(false, 1), idea(true, 2)]).order[0], 1);
  assertEquals(dishRoles([idea(false, 0), idea(true, 2)]).order[0], 0);
  assertEquals(dishRoles([idea(false, 1), idea(false, 2)]).order[0], 0);
  assertEquals(dishRoles([idea(false, null), idea(true, null)]).order[0], 1);
});

Deno.test("Quick: the big photo is a quick dish, the slower ones say so (1 Jan)", () => {
  const r = dishRoles([{ minutes: 15, foods: [{ name: "salmon", days: 0 }], cookedBefore: false, pictured: true, longer: true }, { minutes: 9, foods: [], cookedBefore: false }, { minutes: 20, foods: [], cookedBefore: false, longer: true }]);
  assertEquals([r.order[0], r.roles.map((x) => x.role)], [1, ["long", null, "long"]]);
  // None is quick: nothing says "a bit longer", and the usual jobs stand.
  assertEquals(dishRoles([{ minutes: 15, foods: [{ name: "salmon", days: 0 }], cookedBefore: false, longer: true }]).roles[0].role, "use");
});
Deno.test("Light: a dish that isn't as light says which button it missed (1 Jan)", () => {
  const r = dishRoles([{ minutes: 10, foods: [], cookedBefore: false }, { minutes: 15, foods: [], cookedBefore: false, longer: true, lean: "light" }]);
  assertEquals(r.roles[1], { role: "long", food: "light" });
});
Deno.test("Surprise me: the surprise is the big photo and says so; the others don't claim to be one (1 Jan)", () => {
  const r = dishRoles([{ minutes: 10, foods: [{ name: "fish", days: 0 }], cookedBefore: false }, { minutes: 25, foods: [], cookedBefore: false, surprise: true }, { minutes: 15, foods: [], cookedBefore: false, longer: true, lean: "light" }]);
  assertEquals([r.order[0], r.roles.map((x) => x.role)], [1, [null, "surprise", "long"]]);
});
