// A real photo for each dish idea (21 Dec 2026). Every cookbook recipe has its
// own photo in the public "photos" bucket (dishes/<photo_key>/{l,m,s}.jpg).
// An idea gets a recipe's photo only when it is the same kind of dish and every
// food you'd see in that recipe is also in the idea, so the photo never shows a
// food the person isn't cooking (Martin, 20 Dec). Ideas made before 2 Dec have no kind and get none.
// Otherwise: null, and the app
// keeps its photo for the kind of dish. Code only, no model call.

export type PhotoRecipe = { id: string; title: string; kind: string; foods: string[]; photo_key: string };
export type PhotoIdea = { title: string; kind?: string; base?: string; words: string };

// Foods that don't show in a photo, or hardly change how it looks (cooked
// onion, garlic, herbs, sauces and seasonings).
const HIDDEN = new Set([
  "garlic", "onion", "soy_sauce", "vinegar", "sugar", "honey", "flour", "butter", "lemon", "mustard",
  "mayonnaise", "milk", "white_wine", "tomato_paste", "breadcrumbs", "parsley", "basil", "cream",
]);

// The words that name a cookbook food in an idea's title or its foods.
const SAY: Record<string, string> = {
  stock: "broth|brodo|soup|stock|stew|ramen|pho",
  eggs: "egg|omelet|frittata|tortilla", rice: "rice|risotto", potato: "potato|patat",
  chicken_breast: "chicken", chicken_thighs: "chicken", turkey: "turkey", minced_beef: "beef|mince|keema|kofta",
  beef_steak: "beef|steak", pork_loin: "pork", sausage: "sausage|salsiccia", ham: "ham|prosciutto cotto",
  bread: "bread|toast|bruschetta|crouton|ciabatta|baguette", sliced_bread: "bread|toast|sandwich",
  flatbread: "flatbread|piadina|pitta|pita|wrap|tortilla|naan", dry_pasta: "pasta|spaghetti|penne|fusilli|rigatoni|linguine|farfalle|orecchiette|macaroni|noodle|udon",
  fresh_pasta: "pasta|tagliatelle|fettuccine|pappardelle", filled_pasta: "tortellini|ravioli|cappelletti|agnolotti",
  cherry_tomato: "tomato", chopped_tomatoes: "tomato|passata|pelati", passata: "tomato|passata",
  bell_pepper: "pepper", courgette: "courgette|zucchin", aubergine: "aubergine|eggplant|melanzan",
  salad_leaves: "salad|lettuce|leaves|rocket|arugula|spinach", rocket: "rocket|arugula|rucola", green_beans: "green bean",
  beans: "bean|borlotti|cannellini|fagioli", chickpeas: "chickpea|ceci|hummus|falafel", lentils: "lentil|dal|dhal",
  white_fish: "fish|cod|hake|sea bass|bream|merluzzo|haddock|pollock|plaice", tuna_tin: "tuna", smoked_salmon: "smoked salmon",
  prawns: "prawn|shrimp|gamber", mushroom: "mushroom|funghi|champignon", yogurt: "yog", greek_yogurt: "yog",
  parmesan: "parmesan|parmigiano|grana|cheese", hard_cheese: "cheese|grana|parmesan|parmigiano|pecorino|cheddar|emmental|gruyere|comte|asiago|provolone|manchego",
  soft_cheese: "cheese|stracchino|philadelphia|crescenza|robiola|squacquerone", pecorino: "pecorino", mozzarella: "mozzarella|burrata|fior di latte",
  ricotta: "ricotta", feta: "feta", gorgonzola: "gorgonzola", mascarpone: "mascarpone", brie: "brie|camembert",
  pastry: "pastry|puff|tart|pie|quiche|sfoglia", pizza_dough: "pizza|focaccia|dough", burger: "burger", gnocchi: "gnocchi",
  couscous: "couscous", oats: "oat|porridge|granola", olives: "olive", pumpkin: "pumpkin|squash|zucca",
  strawberries: "strawberr", kiwi: "kiwi", banana: "banana", apple: "apple", orange: "orange", avocado: "avocado|guacamole",
  pesto: "pesto", jam: "jam|marmalade|confettura", cabbage: "cabbage|cavolo|slaw|kimchi|sauerkraut",
  tofu: "tofu", tempeh: "tempeh", seitan: "seitan", kale: "kale|cavolo nero", chard: "chard|bietol", squid: "squid|calamar", meatballs: "meatball|polpett",
  whole_chicken: "chicken", tuna_steak: "tuna", pork_ribs: "rib", meat_skewers: "skewer|spiedin", frankfurter: "frankfurt|wurstel|hot dog",
  scamorza: "scamorza|provola", brussels_sprouts: "sprout", sweetcorn: "corn", surimi: "surimi|crab stick", endive: "endive|escarole|chicory",
  cauliflower: "cauliflower|cavolfiore", broccoli: "broccoli", spinach: "spinach|spinaci",
};
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
function words(food: string): RegExp {
  const say = SAY[food] ?? food.replace(/_/g, " ").replace(/(es|s)$/, "");
  return new RegExp(`\\b(${say})`, "i");
}

// Picks a photo for each idea shown together; no two ideas get the same photo.
export function dishPhotos(ideas: PhotoIdea[], book: PhotoRecipe[]): (string | null)[] {
  const used = new Set<string>();
  return ideas.map((idea) => {
    const text = norm(`${idea.title} ; ${idea.words}`);
    const title = new Set(norm(idea.title).split(/\W+/).filter((w) => w.length > 3));
    let best: PhotoRecipe | null = null, score = 0;
    for (const r of book) {
      if (!r.photo_key || used.has(r.photo_key) || !idea.kind || r.kind !== idea.kind) continue;
      const seen = r.foods.filter((f) => !HIDDEN.has(f));
      if (!seen.length || !seen.every((f) => words(f).test(text))) continue;
      const named = norm(r.title).split(/\W+/).some((w) => w.length > 3 && title.has(w));
      // More matching foods wins; then the recipe the idea was built on; then a shared name.
      const s = seen.length * 10 + (r.id === idea.base ? 5 : 0) + (named ? 2 : 0);
      if (s > score) { best = r; score = s; }
    }
    if (best) used.add(best.photo_key);
    return best?.photo_key ?? null;
  });
}
