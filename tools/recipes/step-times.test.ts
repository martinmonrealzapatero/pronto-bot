// node --experimental-strip-types tools/recipes/step-times.test.ts
import assert from "node:assert/strict";
import { stepParts, stepSummary, stepTimes } from "../../tavola-app/src/lib/step-times.ts";
const t = (text: string, parts?: any) => stepTimes(text, "Title", parts).map((c) => c.phases.map((p) => `${p.label} ${p.seconds}`));
assert.deepEqual(t("Heat half the oil in a pan on medium heat for 1 minute. Add the chicken and cook for about 5-6 minutes, turning now and then, until golden and no longer pink inside (cut a large piece open to check). Times are estimates. Add the garlic for the last 30 seconds and stir so it doesn't burn."),
  [["Heat half the oil 60", "Add the chicken and cook 300", "Add the garlic 30"]]);
assert.deepEqual(t("Simmer 20 minutes; add the peas for the last 3 minutes."), [["Simmer 1020", "Add the peas 180"]]);
assert.deepEqual(t("Fry for about 4 minutes per side."), [["Title: first side 240", "Turn it: other side 240"]]);
assert.deepEqual(t("Follow the packet for the time; it is usually about 10-12 minutes (check the packet)."), [["Title 600"]]);
assert.deepEqual(t("Simmer for 8 minutes, stirring every 2 minutes."), [["Simmer 480"]]);
assert.deepEqual(t("Toast for 30 seconds to 1 minute."), [["Toast 30"]]);
assert.deepEqual(t("Roast for 1 hour 30 minutes."), [["Roast 5400"]]);
assert.deepEqual(t("Then stir in the rice for 1 minute."), [["Stir in the rice 60"]]);
assert.deepEqual(t("Chop the onion."), []);
// Two places run side by side.
assert.deepEqual(t("x", [{ place: "pot", text: "Boil the pasta for 9 minutes." }, { place: "pan", text: "Fry the garlic for 1 minute. Add the tomatoes and cook for 5 minutes." }]),
  [["Boil the pasta 540"], ["Fry the garlic 60", "Add the tomatoes and cook 300"]]);
assert.equal(stepSummary("long text", "Cook the chicken"), "Cook the chicken");
const l = (text: string) => stepParts(text).flatMap((p) => p.lines.map((x) => x.text));
const chicken = "Heat half the oil in a pan on medium heat for 1 minute. Add the chicken and cook for about 5-6 minutes, turning now and then, until golden and no longer pink inside (cut a large piece open to check). Times are estimates. Add the garlic for the last 30 seconds and stir so it doesn't burn.";
assert.equal(l(chicken).length, 3);
assert.match(l(chicken)[1], /Times are estimates\.$/);
assert.deepEqual(stepTimes(chicken)[0].phases.map((p) => p.part), [1, 2, 3]);
assert.deepEqual(l("Fry for 6-7 minutes, until the juices run clear. Cut the biggest piece open to check."), ["Fry for 6-7 minutes, until the juices run clear. Cut the biggest piece open to check."]);
assert.deepEqual(l("Fry the onion 5 minutes, add the tomatoes for 5 minutes."), ["Fry the onion 5 minutes.", "Add the tomatoes for 5 minutes."]);
console.log("step-times: all passed");
