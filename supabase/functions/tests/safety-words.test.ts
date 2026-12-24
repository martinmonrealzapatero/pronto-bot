// The allergen and diet word lists (safety.ts), food by food: what must be
// blocked, what must stay, in English and Italian. Add a row when a food is
// found missing or blocked by mistake.
import { assert, assertEquals } from "jsr:@std/assert@1.0.13";
import { ALLERGEN_KEYS, allergenWords, DIET_KEYS, dietWords, isBlocked, NOT_THAT } from "../_shared/safety.ts";
import { plainTitle } from "../_shared/meals.ts";

const wordsFor = (key: string) => ALLERGEN_KEYS.includes(key) ? allergenWords(key) : dietWords(key);
const wrong = (key: string, foods: string, blocked: boolean) =>
  foods.split(";").map((f) => f.trim()).filter((f) => isBlocked(f, wordsFor(key)) !== blocked);

const MUST_BLOCK: Record<string, string> = {
  gluten: `Tagliatelle; Fresh tagliatelle; Linguine; Rigatoni; Penne; Pennette; Orecchiette; Pici; Trofie; Paccheri; Conchiglie; Lasagna;
    Pizzoccheri; Fregola; Ramen; Croissant; Cornetto; Brioche; Baguette; Ciabatta; Pita; Naan; Bagels; Burger bun; Tortilla wraps; Hummus wrap with peppers;
    Wrap italiano; Pan carrè; Grissini; Taralli; Pasta sfoglia; Puff pastry; Pancakes; Crêpes; Muffin; Panettone; Savoiardi; Muesli; Porridge; Kamut;
    Bulgur; Gyoza; Schnitzel; Cotoletta; Arancini; Supplì; Bruschetta; Panini; Tramezzini; Quiche; Tabbouleh; Pizza dough; Pizza base; Fish fingers;
    Bastoncini di pesce; Hoisin sauce; Worcestershire sauce; Birre artigianali; Veggie burger; Vegetable lasagne; Seitan`,
  eggs: `Uova; Tuorli; Maionese; Aïoli; Hollandaise; Tagliatelle; Cappelletti; Meringhe; Zabaione; Tiramisù; Crema pasticcera; Pancakes; Crepes;
    French toast; Frittata; Omelette; Shakshuka; Tortilla española; Quiche; Panettone; Cotoletta; Caesar dressing; Pad thai; Ice cream`,
  fish: `Swordfish; Pesce spada; Monkfish; Coda di rospo; Rana pescatrice; Sole; Dover sole; Plaice; Rombo; Cernia; Ricciola; Orata; Orate fresche; Eel;
    Tilapia; Pangasio; Persico; Char; Char with lemon; Trote; Sarde; Alici; Baccalà; Bottarga; Roe; Taramasalata; Puttanesca; Vitello tonnato; Sushi;
    Worcestershire sauce; Thai red curry; Fish cakes`,
  crustaceans: `Gamberetti; King prawns; Scampi; Mazzancolle; Aragosta; Astici; Granchi; Granseola; Canocchie; Krill; Bisque; Paella; Frutti di mare;
    Insalata di mare; Seafood mix; Crabmeat; Surimi`,
  peanuts: `Peanut butter; Arachidi; Noccioline; Satay sauce; Pad thai; Massaman curry; Monkey nuts; Mixed nuts; Bamba; Kung pao`,
  tree_nuts: `Almonds; Marzapane; Amaretti; Torrone; Gianduja; Baklava; Noce; Noci; Pinoli; Pine nuts; Chestnuts; Castagne; Pesto alla genovese;
    Muesli; Korma; Cantucci; Frutta secca`,
  soy: `Soybeans; Soya mince; Salsa di soia; Tamari; Teriyaki; Miso; Edamame; Tofu; Hoisin; Ponzu; Natto; Sukiyaki; Burger di soia; Stir-fry`,
  milk: `Paneer; Manchego; Gruyère; Gruyere; Comté; Toma; Halloumi; Tzatziki; Mango lassi; Ghee; Crème fraîche; Bocconcini; Burrata; Feta; Brie; Formaggi misti;
    Purè; Purè di patate; Mashed potato; Sausage mash and gravy; Carbonara; Cacio e pepe; Lasagne; Pizza; Risotto; Croissant; Milkshake; Goat milk;
    Milk chocolate; Coconut milk chocolate; Peanut butter cookies; Coconut milk and butter; Melanzane alla parmigiana; Classic lassi; Gelato`,
  sesame: `Tahina; Hummus; Houmous; Halva; Za'atar; Zaatar; Gomasio; Baba ganoush; Falafel; Furikake; Semi di sesamo; Burger bun`,
  celery: `Sedano rapa; Celeriac; Vegetable stock; Stock cube; Dado; Brodo; Minestra; Ragù; Ragu; Bolognese; Caponata; Zuppe pronte; Beef stew`,
  mustard: `Dijon; Senape; Mostarda; Piccalilli; Vinaigrette; Curry powder; Mayonnaise; Gherkins`,
  sulphites: `White wine; Vini rossi; Prosecco; Marsala; Port; Balsamic; Aceto di mele; Raisins; Uvetta; Prunes; Dried figs; Dried mango; Candied peel; Cider`,
  lupin: `Lupini; Farina di lupini; Lupin flour`,
  molluscs: `Cozze; Vongole; Calamari; Totani; Seppie; Polipetti; Capesante; Fasolari; Telline; Cannolicchi; Snails; Lumache; Cockles; Whelks; Abalone;
    Oyster sauce; Frutti di mare; Paella; Nero di seppia`,
  vegetarian: `Pollo; Salame; Hamburger; Cheeseburger; Bistecca; Speck; Carbonara; Amatriciana; Tortellini in brodo; Gelatine; Duck; Venison; 'Nduja; Roast beef;
    Pâté; Ribs; Swordfish; Prawns; Mussels; Fish sauce; Lasagne`,
  vegan: `Honey; Miele; Eggs; Milk; Paneer; Ghee; Hollandaise; Chicken; Anchovies; Croissant`,
  pescatarian: `Chicken; Vitello; Prosciutto; Salsicce; Würstel; Ragù; Rabbit; Steak; Kebab`,
  halal: `Prosciutto; Salsiccia; Lonza; Guanciale; Chorizo; Pepperoni; Red wine; Birre; Prosecco; Mirin; Rum; Tiramisù; Gelatine; Coq au vin`,
  kosher: `Bacon; Salame; Lardo; Prawns; Lobster; Cozze; Calamari; Oysters`,
};

const MUST_NOT_BLOCK: Record<string, string> = {
  gluten: `Rice; Potatoes; Patate; Cauliflower; Melagrana; Melograno; Breadfruit; Parsnip; Pastinaca; Insalata cappuccia; Cornetti verdi; Gallette di riso;
    Peanut butter; Butternut squash; Zucca a dadi; Spaghetti squash; Wrap the fish in paper; Crumbled feta; Polenta taragna; Un filo d'olio`,
  eggs: `Eggplant; Egg plant; Aubergine; Rice pudding; Barely simmering water; Rice; Spinaci surgelati`,
  fish: `Charred peppers; Char the peppers; Insalata colorata; Patate dorate; Decorate with basil; Heroes; Solely rice; Pomodori secchi al sole;
    Asparagi di mare; Sale di mare; Carpaccio di zucchine; Lenticchie di Castelluccio`,
  crustaceans: `Crabapple; Crabapples; Asparagi di mare`,
  peanuts: `Pine nuts; Coconut; Nutmeg; Peas; Butternut squash`,
  tree_nuts: `Nutmeg; Coconut; Coconut milk; Butternut squash; Noce moscata; Noce di cocco; Pesca noce; Pesche noci; Water chestnuts; Chestnut mushrooms;
    Olive denocciolate; Champignon; Peanut butter`,
  soy: `Tamarind; Tamarillo; Green beans; Butter beans`,
  milk: `Coconut milk; Latte di cocco; Oat milk; Peanut butter; Burro di arachidi; Butternut squash; Butter beans; Butterhead lettuce; Tomato; Tomatoes; Melagrana;
    Pomegranate; Cantaloupe; Melone cantalupo; Classic salad; Flatten the chicken; Tofu (bean curd); Pizza dough; Spinaci surgelati; Pannocchie; Pure honey;
    Tomato puree; Mash the beans`,
  sesame: `Rice; Potatoes; Chickpeas`,
  celery: `Fennel; Tomato`,
  mustard: `Rice; Carrots; Currants`,
  sulphites: `Portion of rice; Portobello mushrooms; Grapes; Blackcurrants; Self-raising flour; Winter squash; Braising beef`,
  lupin: `Beans; Lentils`,
  molluscs: `Oyster mushrooms; Tortellini; Conchiglie; Scalloped potatoes; Asparagi di mare`,
  vegetarian: `Beef tomatoes; Beefsteak tomato; Lamb's lettuce; Cipollotti; Erba cipollina; Gallinella; Cauliflower steak; Kidney beans; Slivered almonds;
    Horseradish; Gooseberries; Veggie burger; Burger bun; Aglio tritato; Speckled beans; Champignon affettati; Peperoni gialli; Pere coscia; Pâté di olive`,
  vegan: `Honeydew melon; Coconut milk; Tofu; Rice; Eggplant; Lentils`,
  pescatarian: `Salmon steak; Tuna steak; Cod loin; Pollock; Carpaccio di polpo; Spiedini di gamberi; Prawns`,
  halal: `Rump steak; Calamari; Ginger; Peperoni; Drumsticks; Portion of rice; Liquorice; For the sake of time`,
  kosher: `Beef; Champagne; Salmon; Peperoni rossi`,
};

for (const key of [...ALLERGEN_KEYS, ...DIET_KEYS]) {
  Deno.test(`safety words: ${key}, foods that must be blocked`, () => assertEquals(wrong(key, MUST_BLOCK[key], true), []));
  Deno.test(`safety words: ${key}, foods that must stay`, () => assertEquals(wrong(key, MUST_NOT_BLOCK[key], false), []));
}

// Plain fruit and veg stay for everyone (celery, the nut and soy foods aside).
Deno.test("safety words: plain fruit and veg are never blocked", () => {
  const plain = `onion;garlic;potato;carrot;tomato;courgette;cucumber;pumpkin;butternut squash;aubergine;eggplant;peppers;broccoli;cauliflower;cabbage;kale;
    spinach;chard;rocket;lettuce;radicchio;fennel;asparagus;artichoke hearts;green beans;peas;sweetcorn;mushrooms;kidney beans;chickpeas;lentils;rice;quinoa;
    apple;pear;peach;nectarine;plum;apricot;cherries;strawberries;blackcurrants;gooseberries;grapes;banana;pineapple;mango;kiwi;pomegranate;figs;melon;
    cantaloupe;orange;lemon;avocado;olives;cipolle;cipollotti;aglio;patate;patate a pasta gialla;carote;pomodori;pomodori cuore di bue;zucchine;zucca a dadi;melanzane;
    peperoni;cavolfiore;cavolo cappuccio;verza;bietole;rucola;lattuga;valeriana;gallinella;finocchi;carciofi;fagiolini;cornetti verdi;piselli surgelati;
    pannocchie;funghi;champignon;ceci;lenticchie;riso;mele;pere;pesche noci;prugne;fragole;uva;melagrana;arance;olive denocciolate`;
  for (const key of [...ALLERGEN_KEYS, ...DIET_KEYS]) assertEquals(wrong(key, plain, false), [], key);
});

// "Gluten-free pasta" isn't told apart from pasta: it stays blocked, on the safe side.
Deno.test("safety words: a free-from label doesn't unblock a food", () => {
  assertEquals(wrong("gluten", "Gluten-free pasta; Pasta senza glutine", true), []);
  assertEquals(wrong("milk", "Lactose-free milk; Latte senza lattosio", true), []);
});

Deno.test("isBlocked: accents, hyphens and line breaks", () => {
  for (const f of ["Crème fraîche", "Creme fraiche", "CRÈME-FRAÎCHE", "Cre\u0300me frai\u0302che"]) assertEquals(isBlocked(f, ["creme fraiche"]), true);
  assertEquals(isBlocked("Purè", ["purè"]), true);
  assertEquals(isBlocked("Pure honey", ["purè"]), false);
  assertEquals(isBlocked("Stir-fry sauce with soy-sauce", ["soy sauce"]), true);
  // Two foods in a list are not one food: "coconut" and "milk" is milk.
  for (const f of ["coconut\nmilk", "- coconut\n- milk", "coconut ; milk", "coconut, milk", "coconut - milk"]) assertEquals(isBlocked(f, allergenWords("milk")), true);
});

// An exception under a word no list uses does nothing, so it's a typing mistake.
Deno.test("NOT_THAT: every word is on a list, in lower case", () => {
  const all = new Set([...ALLERGEN_KEYS, ...DIET_KEYS].flatMap(wordsFor));
  for (const [word, phrases] of Object.entries(NOT_THAT)) {
    assert(all.has(word), `${word} is on no list`);
    for (const p of phrases) assert(p === p.toLowerCase(), p);
  }
});

Deno.test("plainTitle: \"Gluten-free\" stays only for someone who avoids gluten", () => {
  assertEquals(plainTitle("Gluten-free Rice Bowl", allergenWords("milk")), "Rice Bowl");
  assertEquals(plainTitle("Gluten-free Rice Bowl", allergenWords("gluten")), "Gluten-free Rice Bowl");
});
