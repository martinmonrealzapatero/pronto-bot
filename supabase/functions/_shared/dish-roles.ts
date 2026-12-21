// Each of the 3 ideas gets a job on the ideas screen (Martin, 21 Dec: design 5.8):
// "use it up" (the big photo), "fastest" and "something new". Decided in code from
// what is already known about the ideas; no model call, nothing stored.

export type RoleIdea = {
  minutes: number;
  foods: { name: string; days: number | null }[]; // their foods it uses, days left
  cookedBefore: boolean; // they have cooked a dish of this name before
};
export type Role = { role: "use" | "fast" | "new" | null; food?: string; days?: number };

// Foods going off within this many days make an idea "use it up".
export const USE_WITHIN = 2;

// Roles in the ideas' order, and the order to show them in (the big photo first).
export function dishRoles(ideas: RoleIdea[]): { roles: Role[]; order: number[] } {
  const roles: Role[] = ideas.map(() => ({ role: null }));
  const left = ideas.map((_, i) => i);
  const take = (i: number) => left.splice(left.indexOf(i), 1);

  // Use it up: the idea with the food that goes off soonest.
  let use = -1, useFood: { name: string; days: number } | null = null;
  ideas.forEach((o, i) => {
    for (const f of o.foods) {
      if (f.days === null || f.days > USE_WITHIN) continue;
      if (!useFood || f.days < useFood.days) { use = i; useFood = { name: f.name, days: f.days }; }
    }
  });
  if (use >= 0 && useFood) {
    roles[use] = { role: "use", food: (useFood as { name: string }).name, days: (useFood as { days: number }).days };
    take(use);
  }
  // Without one, Pronto's first idea is the big photo, with no label.
  const hero = use >= 0 ? use : 0;
  if (use < 0) take(0);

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
  const order = [hero, ...ideas.map((_, i) => i).filter((i) => i !== hero)];
  // Fastest sits next to the big photo, then the rest.
  order.sort((a, b) => (a === hero ? -1 : b === hero ? 1 : (roles[a].role === "fast" ? -1 : 0) - (roles[b].role === "fast" ? -1 : 0)));
  return { roles, order };
}
