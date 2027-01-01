// Each of the 3 ideas gets a job on the ideas screen (Martin, 21 Dec: design 5.8):
// "use it up" (the big photo), "fastest" and "something new". Decided in code from
// what is already known about the ideas; no model call, nothing stored.

export type RoleIdea = {
  minutes: number;
  foods: { name: string; days: number | null }[]; // their foods it uses, days left
  cookedBefore: boolean; // they have cooked a dish of this name before
  pictured?: boolean; // a photo of that very dish exists
  longer?: boolean; // not quite the button they tapped (Quick: over the limit)
  surprise?: boolean; // Surprise me: a real one
  lean?: string; // which button, if it wasn't Quick
};
export type Role = { role: "use" | "fast" | "new" | "long" | "surprise" | null; food?: string; days?: number };

// Foods going off within this many days make an idea "use it up".
export const USE_WITHIN = 2;

// Roles in the ideas' order, and the order to show them in (the big photo first).
export function dishRoles(ideas: RoleIdea[]): { roles: Role[]; order: number[] } {
  const roles: Role[] = ideas.map(() => ({ role: null }));
  const left = ideas.map((_, i) => i);
  const take = (i: number) => left.splice(left.indexOf(i), 1);

  // They asked for quick: the big photo is a quick one, and the others say they take a bit longer (Martin, 1 Jan).
  // Surprise me: the big photo is the surprise.
  const quick = ideas.some((o) => o.longer) && ideas.some((o) => !o.longer), treat = ideas.some((o) => o.surprise);
  const late = (o: RoleIdea) => quick && !!o.longer || treat && !o.surprise;

  // Use it up: the idea with the food that goes off soonest.
  let use = -1, useFood: { name: string; days: number } | null = null;
  // The big photo should be the dish itself (Martin, 27 Dec): one with its own photo goes first,
  // unless something else goes off today.
  const soonest = (only: (o: RoleIdea) => boolean) => ideas.forEach((o, i) => {
    if (!only(o) || late(o)) return;
    for (const f of o.foods) {
      if (f.days === null || f.days > USE_WITHIN) continue;
      if (!useFood || f.days < useFood.days) { use = i; useFood = { name: f.name, days: f.days }; }
    }
  });
  if (!ideas.some((o) => !o.pictured && o.foods.some((f) => f.days !== null && f.days <= 0))) soonest((o) => !!o.pictured);
  if (use < 0) soonest(() => true);
  if (use >= 0 && useFood) {
    roles[use] = { role: "use", food: (useFood as { name: string }).name, days: (useFood as { days: number }).days };
    take(use);
  }
  // Without one, Pronto's first idea is the big photo, with no label.
  const first = ideas.findIndex((o) => !late(o));
  const hero = use >= 0 ? use : Math.max(first, ideas.findIndex((o) => !!o.pictured && !late(o)));
  if (use < 0) take(hero);

  for (const i of [...left]) if (quick && ideas[i].longer) { roles[i] = { role: "long", ...(ideas[i].lean ? { food: ideas[i].lean } : {}) }; take(i); }
  // Fastest: the quickest of the others, if it really is quicker than the big one.
  if (left.length) {
    const fast = left.reduce((a, b) => (ideas[b].minutes < ideas[a].minutes ? b : a));
    if (ideas[fast].minutes < ideas[hero].minutes) {
      roles[fast] = { role: "fast" };
      take(fast);
    }
  }
  // Something new: a dish they haven't cooked before.
  for (const i of [...left]) {
    if (!ideas[i].cookedBefore) { roles[i] = { role: "new" }; take(i); break; }
  }
  if (treat) ideas.forEach((o, i) => { if (o.surprise) roles[i] = { role: "surprise" }; else if (roles[i].role !== "long") roles[i] = { role: null }; });
  const order = [hero, ...ideas.map((_, i) => i).filter((i) => i !== hero)];
  // Fastest sits next to the big photo, then the rest.
  order.sort((a, b) => (a === hero ? -1 : b === hero ? 1 : (roles[a].role === "fast" ? -1 : 0) - (roles[b].role === "fast" ? -1 : 0)));
  return { roles, order };
}
