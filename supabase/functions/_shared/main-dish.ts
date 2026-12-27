// Lunch and dinner are a savoury main dish: no dessert, drink, snack or breakfast cereal
// (the cookbook already held to that, base-recipes.ts; the AI's own ideas didn't).
// Pure: tested in tests/main-dish.test.ts. This only ever takes ideas away; allergies, diet
// and food safety are checked before it and don't depend on it.
export type DishFood = { name: string; food_group: string };

// Sweet things, breakfast cereal, fruit, snacks and drinks: a dish of only these isn't dinner.
const NOT_DINNER = /\b(chocolate|cocoa|cacao|nutella|biscuits?|cookies?|shortbread|wafers?|brownies?|(?<!fish |crab |potato |rice )cakes?|cupcakes?|muffins?|croissants?|brioches?|pastries|panettone|pandoro|tiramisu|panna cotta|pudding|custard|ice cream|gelato|sorbet|sweets|cand(?:y|ies)|marshmallows?|jam|marmalade|honey|syrup|sugar|corn ?flakes|cereals?|granola|muesli|oats|oatmeal|porridge|protein bars?|cereal bars?|(?:peanut|almond|hazelnut) (?:butter|spread|cream)|nuts|peanuts|almonds|hazelnuts|walnuts|pistachios|cashews|raisins|crisps|popcorn|crackers|taralli|breadsticks|bananas?|strawberr(?:y|ies)|raspberr(?:y|ies)|blueberr(?:y|ies)|blackberr(?:y|ies)|kiwis?|apples?|pears?|oranges?|clementines?|mandarins?|grapes?|melons?|watermelons?|mangos?|mangoes|pineapples?|peach(?:es)?|plums?|cherr(?:y|ies)(?! tomato)|figs?|apricots?|juice|smoothies?|cola|lemonade|beer|wine|coffee|tea)\b/i;
// Goes with anything, so it doesn't make a dish savoury by itself.
const PLAIN = /\b(bread|toast|rolls?|baguette|tortillas?|wraps?|flatbreads?|piadin[ae]|pitas?|butter|milk|cream|yogh?urts?|skyr|kefir|mascarpone|flour|lemons?|limes?|drink|water|salt|pepper|oil|cinnamon|vanilla)\b/i;
const SAVOURY = /\b(chicken|turkey|beef|pork|ham|bacon|sausages?|fish|salmon|tuna|prawns?|crab|cheese|garlic|onions?|tomato(?:es)?|bell peppers?|mustard|sauce|soup|curry|savou?ry)\b/i;

const makesADinner = (f: DishFood) => SAVOURY.test(f.name) || (f.food_group !== "drink" && !NOT_DINNER.test(f.name) && !PLAIN.test(f.name));

// kind comes from the AI (meals.ts SCHEMA); foods are the ones the dish uses from their list.
export function isMainDish(kind: string, foods: DishFood[]): boolean {
  if (kind === "dessert" || kind === "porridge") return false;
  const real = foods.filter(makesADinner);
  // Banana pancakes are breakfast; cabbage pancakes are dinner.
  if (kind === "pancakes") return real.some((f) => !/\beggs?\b/i.test(f.name));
  return real.length > 0 || !foods.some((f) => f.food_group === "drink" || NOT_DINNER.test(f.name));
}

// They asked for something sweet, a snack or breakfast food: then it is fine at any hour.
const WANTS = /(?<!\b(?:no|not|nothing|without|less|non) (?:too |very |a |any )?)\b(sweet(?! (?:potato|corn|and sour|chilli|chili|pepper))|desserts?|puddings?|cakes?|cookies|chocolate|cocoa|pancakes?|waffles?|cr[eê]pes?|french toast|porridge|oats|oatmeal|cereal|granola|muesli|breakfast|brunch|snacks?|smoothies?|drinks?|dolce|colazione|merenda)\b/i;
export const wantsSweetOrBreakfast = (request: string, askedFoods: DishFood[] = []): boolean =>
  WANTS.test(request) || askedFoods.some((f) => f.food_group === "drink" || (NOT_DINNER.test(f.name) && !SAVOURY.test(f.name)));
