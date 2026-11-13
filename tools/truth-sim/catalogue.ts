// Foods the simulated people buy. Each product has the receipt text, the
// name Pronto will hold (the stub reads receipts exactly), its group and
// storage, a price, how many portions a pack gives, and how long it really
// keeps (true life, in days).
export type Product = {
  key: string; it: string; en: string; group: string; storage: string; price: number;
  portions: number; life: number; staple?: string;
};

const P = (key: string, it: string, en: string, group: string, storage: string, price: number, portions: number, life: number, staple = ""): Product =>
  ({ key, it, en, group, storage, price, portions, life, staple });

export const CATALOGUE: Product[] = [
  P("chicken", "PETTO POLLO 400G", "Chicken breast", "raw_meat", "fridge", 5.4, 3, 3),
  P("mince", "MACINATO MANZO 500G", "Minced beef", "raw_meat", "fridge", 5.2, 4, 2),
  P("salmon", "SALMONE 2 FILETTI", "Salmon fillets", "raw_meat", "fridge", 6.9, 2, 2),
  P("sausage", "SALSICCIA 400G", "Sausages", "raw_meat", "fridge", 4.2, 3, 4),
  P("cod", "MERLUZZO 400G", "Cod", "raw_meat", "fridge", 5.9, 2, 2),
  P("ham", "PROSCIUTTO COTTO 150G", "Cooked ham", "cured_meat", "fridge", 2.4, 4, 5, "cured_meat"),
  P("freshpasta", "TORTELLINI FRESCHI 250G", "Fresh tortellini", "fresh_pasta", "fridge", 2.9, 2, 8),
  P("lasagne_ready", "LASAGNE PRONTE 400G", "Ready lasagne", "chilled_ready", "fridge", 4.5, 2, 4),
  P("hummus", "HUMMUS 200G", "Hummus", "chilled_ready", "fridge", 2.2, 4, 6),
  P("salad", "INSALATA MISTA 250G", "Mixed salad", "leafy", "fridge", 1.5, 3, 4),
  P("spinach", "SPINACI 300G", "Spinach", "leafy", "fridge", 1.6, 3, 4),
  P("rocket", "RUCOLA 125G", "Rocket", "leafy", "fridge", 1.4, 2, 4),
  P("courgette", "ZUCCHINE 500G", "Courgettes", "fruit_veg_hardy", "fridge", 1.5, 4, 7),
  P("peppers", "PEPERONI 500G", "Peppers", "fruit_veg_hardy", "fridge", 2.0, 4, 9),
  P("tomatoes", "POMODORI 500G", "Tomatoes", "fruit_veg_hardy", "fridge", 1.9, 4, 7),
  P("carrots", "CAROTE 1KG", "Carrots", "fruit_veg_hardy", "fridge", 1.1, 8, 21),
  P("broccoli", "BROCCOLI 500G", "Broccoli", "fruit_veg_hardy", "fridge", 1.8, 3, 6),
  P("potatoes", "PATATE 1,5KG", "Potatoes", "fruit_veg_hardy", "counter", 2.0, 8, 25),
  P("onions", "CIPOLLE 1KG", "Onions", "fruit_veg_hardy", "counter", 1.1, 8, 30),
  P("apples", "MELE 1KG", "Apples", "fruit_veg_hardy", "counter", 1.9, 6, 20, "fruit"),
  P("bananas", "BANANE 1KG", "Bananas", "fruit_veg_hardy", "counter", 1.6, 6, 6, "fruit"),
  P("mushrooms", "FUNGHI CHAMPIGNON 250G", "Mushrooms", "fruit_veg_hardy", "fridge", 1.8, 2, 5),
  P("frozenpeas", "PISELLI SURGELATI 1KG", "Frozen peas", "steam_veg", "freezer", 1.9, 8, 180),
  P("milk", "LATTE PS 1L", "Milk", "dairy", "fridge", 1.2, 5, 7, "milk"),
  P("yoghurt", "YOGURT BIANCO X4", "Yoghurt", "dairy", "fridge", 1.5, 4, 14, "yoghurt_or_skyr"),
  P("mozzarella", "MOZZARELLA 125G", "Mozzarella", "dairy", "fridge", 1.0, 2, 5, "cheese"),
  P("parmesan", "PARMIGIANO 200G", "Parmesan", "dairy", "fridge", 3.9, 8, 40, "cheese"),
  P("ricotta", "RICOTTA 250G", "Ricotta", "dairy", "fridge", 1.5, 3, 5),
  P("butter", "BURRO 250G", "Butter", "dairy", "fridge", 2.4, 10, 45),
  P("eggs", "UOVA X6", "Eggs", "eggs", "fridge", 2.1, 6, 21, "eggs"),
  P("bread", "PANE 500G", "Bread", "bread", "counter", 1.9, 6, 3, "bread_or_toast"),
  P("toastbread", "PANE IN CASSETTA", "Sliced bread", "bread", "pantry", 1.4, 10, 10, "bread_or_toast"),
  P("pasta", "PENNE 500G", "Penne", "pantry", "pantry", 0.99, 6, 300),
  P("rice", "RISO 1KG", "Rice", "pantry", "pantry", 1.9, 12, 300),
  P("passata", "PASSATA POMODORO", "Tomato passata", "pantry", "pantry", 0.8, 4, 300),
  P("chickpeas", "CECI LATTA", "Chickpeas", "pantry", "pantry", 0.79, 2, 300),
  P("tuna", "TONNO X3", "Tinned tuna", "pantry", "pantry", 2.9, 3, 500),
  P("cereal", "CEREALI 375G", "Cereal", "pantry", "pantry", 2.3, 8, 120, "cereal_or_oats"),
  P("oats", "FIOCCHI AVENA 500G", "Oats", "pantry", "pantry", 1.5, 10, 200, "cereal_or_oats"),
  P("jam", "MARMELLATA", "Jam", "pantry", "pantry", 2.2, 15, 120, "spreads"),
  P("juice", "SUCCO ARANCIA 1L", "Orange juice", "drink", "fridge", 1.6, 4, 7),
  P("beer", "BIRRA X6", "Beer", "drink", "pantry", 4.9, 6, 200),
  P("pizza_frozen", "PIZZA SURGELATA X2", "Frozen pizza", "steam_veg", "freezer", 3.9, 2, 120),
  P("feta", "FETA 200G", "Feta", "dairy", "fridge", 1.9, 3, 10),
  P("tofu", "TOFU 250G", "Tofu", "chilled_ready", "fridge", 2.1, 2, 6),
  P("kiwi", "KIWI 500G", "Kiwi", "fruit_veg_hardy", "counter", 1.8, 5, 8, "fruit"),
  P("pesto", "PESTO GENOVESE", "Pesto", "pantry", "pantry", 2.3, 4, 200),
  P("leftover", "", "Leftovers", "chilled_ready", "fridge", 0, 3, 3),
];

export const BY_KEY: Record<string, Product> = Object.fromEntries(CATALOGUE.map((p) => [p.key, p]));
export const BY_NAME: Record<string, Product> = Object.fromEntries(CATALOGUE.map((p) => [p.en.toLowerCase(), p]));
