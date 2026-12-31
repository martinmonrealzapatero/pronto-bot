// The allergen and diet filter, in code (build brief: never only in the
// prompt). It turns a person's ticked allergens, diet, "Other" list and
// dislikes into words to block, in English and Italian, and checks food
// names against them. It errs on the side of blocking: a food is kept only
// if nothing matches. Claude is never told anyone's allergies.
import { sql } from "./db.ts";
import { decrypt } from "./crypto.ts";
import { exclusionsList } from "./exclusions.ts";
import { blockedByAny, dislikeWords, likesLittleHeat } from "./dislikes.ts";

// The 14 EU allergens. Filled pasta is listed under gluten, eggs and milk,
// because it usually contains all three.
// How to write a word (see isBlocked): no accents, unless the accent is what tells
// two foods apart; long words match anywhere, so a stem covers the plurals (tagliatell);
// words of 4 letters or fewer match whole, so add their Italian plurals. Keep the
// first word of each list: it stands for the allergen elsewhere (allergenWords(key)[0]).
// A food that only looks like it holds a word goes in NOT_THAT below.
const ALLERGENS: Record<string, string[]> = {
  gluten: [
    "wheat", "frumento", "grano", "flour", "farina", "pasta", "bread", "pane", "piadin", "couscous", "cous cous", "cuscus", "kuskus",
    "barley", "orzo", "orzotto", "rye", "segale", "spelt", "farro", "semolin", "semola", "raviol", "margherit",
    "pizz", "pizza", "pizzett", "focacc", "cracker", "biscuit", "biscott", "breadcrumb", "pangrattato", "beer", "birra", "birre",
    "cereal", "oat", "avena", "fusill", "penna", "farfall", "tortiglion", "spaghet", "lasagn", "toast",
    // Grains and flakes.
    "kamut", "triticale", "freekeh", "farik", "einkorn", "emmer", "durum", "grunkern", "graham", "bran", "crusca", "wholemeal",
    "whole meal", "wholegrain bread", "multigrain", "oatmeal", "oatmilk", "oatcake", "oaty", "porridge", "muesli", "granola", "flapjack",
    "weetabix",
    "cornflake", "corn flake", "rice krispies", "special k", "cheerios", "tabboule", "tabule", "tabbule", "taboule", "burghul",
    "bulghur", "injera", "fregola", "fregula",
    // Pasta shapes and noodles.
    "tortell", "gnocch", "gnocco", "gnudi", "tagliatell", "tagliolin", "tagliarin", "taglierini", "tajarin", "linguin", "rigaton",
    "macaron", "maccaron", "maccheron", "macaroni", "mac and cheese", "mac n cheese", "mac & cheese", "mac 'n' cheese", "orecchiett",
    "pappardell", "cannellon", "manicotti", "pici", "trofie", "bucatin", "perciatell", "conchigli", "pasta shells", "paccher",
    "calamarat", "vermicell", "agnolott", "agnolin", "anolin", "cappellett", "cappellacc", "culurgion", "culingion", "pansott",
    "pansoti", "casoncell", "casunzie", "marubin", "mezzelune", "fagottin", "caramelle ripiene", "passatell", "pizzocch", "penne",
    "pennett", "pennon", "bavett", "bigol", "busiat", "campanelle", "candele", "capellin", "capelli d", "angel hair", "casarecc",
    "caserecce", "cavatapp", "cavatell", "cellentan", "chiffer", "chitarra", "ciriole", "corzett", "croxett", "ditali", "ditalin",
    "ditalon", "eliche", "elicoidal", "fettucc", "fettucin", "filei", "fileja", "filini", "strascinat", "garganell", "gemelli",
    "gigli", "gomiti", "gramigna", "lagane", "lorighittas", "lumacon", "lumach", "mafald", "malfatti", "malloreddus", "maltagliat",
    "mezze maniche", "mezze penne", "millerighe", "risoni", "anellett", "anellin", "anelli sicilian", "stelline", "stellette",
    "quadrucc", "quadrett", "tempestin", "puntine rigate", "paglia e fieno", "radiator", "rotelle", "rotini", "ruote", "sagne",
    "scialatiell", "sedani rigati", "sedanin", "stringozz", "strangozz", "strangolapret", "strozzapret", "testarol", "torchiett",
    "torcett", "torciglion", "trenett", "troccol", "tubetti", "tubettin", "vesuviott", "ziti", "zite", "zita", "zitoni", "acini di pepe",
    "spatzle", "spaetzle", "spatzli", "noodle", "udon", "soba", "ramen", "somen", "lo mein", "chow mein", "yakisoba", "hokkien",
    "crumbed", "pastina",
    // Breads and flatbreads.
    "panin", "pagnott", "michett", "rosett", "filoncin", "pancarre", "pan carre", "bauletto", "pan di", "pan brioche", "panbrioche", "panfocacc",
    "carasau", "guttiau", "schiaccia", "pinsa", "pinse", "puccia", "panuozz", "crescentin", "tigell", "torta",
    "torte",
    "tortano", "tortilla", "taco", "burrito", "enchilad", "fajita", "quesadill", "chimichang", "empanad", "wrap", "pita", "pitta", "pitte",
    "pide", "naan", "nan", "chapati", "chapatti", "roti", "paratha", "puri", "poori", "kulcha", "bhatura", "lavash", "lahmacun",
    "manakish", "manaeesh", "msemen", "fougasse", "pretzel", "bretzel", "brezel", "bagel", "bun", "ciabatt", "baguette", "brioche",
    "challah", "matzo", "matza", "sourdough", "dough", "impasto per", "impasto pizza", "pizza base", "base pizza", "base per pizza",
    "lievito madre", "pasta madre", "bruschett",
    "crostin", "crouton", "croutes", "tramezzin", "sandwich", "blt", "smorrebrod", "tartine", "tartina", "canape", "crispbread", "wasa",
    "ryvita", "knackebrod", "rusk", "melba", "grissin", "breadstick", "frisell", "fresell", "freselle", "tarall", "crumpet", "scone",
    "loaf", "loaves", "bread roll", "soft roll", "white roll", "dinner roll", "crusty roll", "burger roll", "hot dog", "hotdog",
    "corn dog", "calzon", "panzerott", "stromboli", "sfincion", "casatiell", "erbazzon", "scaccia", "croque", "rarebit", "panzanell",
    "pappa al pomodoro", "ribollita", "fattoush", "salmorejo", "gazpacho", "migas", "caesar", "banh mi", "stuffing", "crumbs",
    "mollica", "tuna melt", "stuffed crust", "pizza crust", "pie crust", "rustici", "rustico lecc",
    // Pastry, cakes and sweets.
    "pastry", "pastries", "pasticc", "shortcrust", "filo", "phyllo", "fillo", "sfoglia", "sfogliat", "millefogli", "brisee", "brise",
    "frolla", "frollin", "vol au vent", "strudel", "danish", "eclair", "profiterol", "choux", "bigne", "beignet", "donut", "doughnut",
    "bombolon", "krapfen", "churro", "cake", "cupcake", "cheesecake", "pancake", "plumcake", "mooncake", "shortcake", "fruitcake",
    "hotcake", "teacake", "brownie", "blondie", "muffin", "sponge", "lingue di gatto", "lingua di gatto", "madeleine", "financier", "palmier",
    "tart", "tartlet", "tartelett",
    "tarte tatin", "tarte au", "tarte flamb", "flammkuchen", "kuchen", "tortin", "crostat", "pie", "quiche", "crumble", "cobbler", "trifle",
    "flour:pudding", "gingerbread", "ginger nut", "gingernut", "lebkuchen", "stollen", "speculoos", "spekulatius", "biscoff", "digestive",
    "hobnob", "oreo", "cookie", "shortbread", "wafer", "cialda", "cialde", "crepe", "crespell", "galette", "waffle", "gaufre", "blini",
    "pain au", "pain de", "pain perdu", "pain aux", "croissant", "cornett", "panetton", "pandoro", "pandori", "colomba", "savoiard",
    "ladyfinger", "pavesin", "amaretti", "cantucc", "baci di dama", "canestrell", "krumir", "sbrisolon", "ciambell", "maritozz",
    "merendin", "buondi", "girella", "pan di stelle", "mulino bianco", "kinder", "kit kat", "kitkat", "twix", "maltesers", "tiramis",
    "zuppa inglese", "cannol", "cassata", "pastiera", "zeppol", "struffol", "chiacchier", "castagnol", "cenci di", "baba", "zuccott",
    "semifredd", "clafoutis", "baklava", "baclava", "kadaif", "kataifi", "kunafa", "knafeh", "kanafeh", "basbousa", "maamoul", "samosa",
    "gulab jamun", "liquorice", "licorice", "liquirizi", "cereal bar", "crema pasticcera", "custard cream", "tiffin", "eccles",
    "parkin", "canederl", "spring roll", "swiss roll", "cinnamon roll", "involtini primavera", "egg roll", "sausage roll",
    // Usually made with wheat, though the name doesn't say so.
    "soy sauce", "soya sauce", "soysauce", "salsa di soia", "salsa soia", "salsa alla soia", "shoyu", "kikkoman", "teriyaki", "hoisin",
    "ponzu", "yakitori", "sukiyaki", "bulgogi", "black bean sauce", "bean paste", "doubanjiang", "gochujang", "doenjang", "ssamjang",
    "tteok", "miso", "kecap", "ketjap", "oyster sauce", "worcester", "seitan", "bulgur", "malt", "malto", "malted", "malteser",
    "ovaltine", "ovomaltin", "horlicks", "marmite", "vegemite", "bovril", "yeast extract", "panko",
    "stock cube", "bouillon", "dado", "dadi", "brodo granulare", "cubetti brodo", "gravy", "roux", "bechamel", "besciamel", "white sauce",
    "salsa bianca", "cheese sauce", "mornay", "veloute", "chowder", "gumbo", "stroganoff", "lager", "ale", "stout", "pilsner", "pils",
    "weizen", "weiss", "ipa", "guinness", "radler", "shandy",
    // Breaded, battered, floured or bound with crumbs.
    "surimi", "crab stick", "crabstick", "polpett", "meatball", "meatloaf", "burger", "falafel", "kebab", "doner", "gyro", "gyros",
    "shawarma", "panat", "breaded", "batter", "pastella", "tempura", "schnitzel", "cotolett", "milanese", "cutlet", "katsu", "karaage",
    "cordon bleu", "kiev", "wellington", "in crosta", "en croute", "fish finger", "fishfinger", "fish stick", "fishcake", "fish cake",
    "crabcake", "bastoncin", "sofficin", "goujon", "nugget", "popcorn chicken", "scotch egg", "fried chicken", "pollo fritto", "fritto misto",
    "pesce fritto", "calamari fritt", "fried calamari", "fried squid", "fried fish", "fish and chips", "fish & chips", "fish n chips",
    "frittura", "frittell", "fritter", "onion ring", "anelli di cipoll", "arancin", "suppli", "crocchett", "croquette", "ascolan",
    "wonton", "won ton", "gyoza", "jiaozi", "potsticker", "pot sticker", "dumpling", "dim sum", "siu mai", "shumai", "xiao long", "bao",
    "baozi", "mantou", "momo", "manti", "pierog", "pelmeni", "maultasch", "knodel", "knoedel", "okonomiyak", "takoyak", "toad in the hole",
    "yorkshire", "haggis", "black pudding", "white pudding", "cumberland sausage", "lincolnshire sausage", "chipolata", "bangers",
    "moussaka", "pastitsio", "timball", "gratin", "souffl", "latke", "kibbe", "scaloppine al", "piccata", "parmigiana", "pasty",
    // More regional, foreign and brand names.
    "pancarr", "filone", "filoni", "sfilatin", "ciriol", "coppia ferrarese", "pan goccioli", "saccottin", "tegolin", "fette tostate", "abbracci",
    "gocciole", "macine", "reginett", "tripolin", "sedani", "pipe rigate", "pipett", "pumpernickel", "schmarrn", "migliaccio", "gateau",
    "florentines", "paris brest", "biova", "pane arabo", "piada", "cassone", "cassoni", "pizzelle", "ferratell", "bocconott", "cartellat",
    "mostacciol", "roccoc", "dei morti", "spongata", "buccellat", "cuccidat", "gubana", "presnitz", "pandolce", "pangiallo", "zelten",
    "crostoli", "frappe di", "bugie di", "camille", "brioss", "nastrine", "saiwa", "loacker", "baiocchi", "galletta", "gallette", "tonnarell",
    "perciat", "cicatell", "cecatell", "capunti", "stroncatur", "struncatur", "tacconell", "umbricell", "umbrichell", "pincinell", "schiaffon",
    "fideo", "fideua", "rotellin", "stellin", "pennin", "corallin", "avemarie", "ave marie", "peperini", "scarpinocc", "plin", "cjarson",
    "cjalson", "scrippell", "vincisgrass", "bap", "barm", "bloomer", "ficelle", "batard", "farl", "zwieback", "semmel", "brotchen", "lefse",
    "babka", "bundt", "lamington", "turnover", "fig roll", "jammie dodger", "brandy snap", "rocky road", "mille feuille", "millefeuille",
    "dampfnudel", "schupfnudel", "popover", "dutch baby", "borek", "burek", "spanakopit", "tiropit", "khachapuri", "cheese straw", "pastilla",
    "bisteeya", "sambusa", "sambousek", "fatayer", "gozleme", "yufka", "khinkali", "varenik", "khobz", "jalebi", "suji", "sooji", "upma",
    "coxinha", "milanesa", "reuben", "sloppy joe", "slider", "spag bol", "chop suey", "general tso", "kung pao", "kung po", "gong bao", "mapo",
    "dan dan", "gyudon", "donburi", "nikujaga", "yakiniku", "char siu", "bibimbap", "japchae", "peking", "nasi goreng", "mie goreng",
    "mee goreng", "bami goreng", "char kway", "adobo", "lomo saltado", "unagi", "tsuyu", "sushi", "poke", "stir fry", "stir fried", "stir fries",
    "fried rice", "cantonese", "pancit", "lumpia", "egg foo young", "korean fried chicken", "pollo alle mandorle", "ravioli cinesi",
    "bread sauce", "english breakfast", "full english", "pasta al forno", "ice cream cone", "cono gelato", "fisherman", "meuniere", "mugnaia",
    "rissole",
    "in carrozza", "cinnamon swirl", "benedict", "croston", "pancotto", "fritto di", "fiori di zucca fritt", "spotted dick", "roly poly", "panfort",
    "panpepat", "diplomatic", "arctic roll", "lemon drizzle", "victoria sandwich", "bakewell", "linzer", "croquembouche", "cannoncin",
    "delizia al limone", "delizie al limone", "saint honore", "st honore", "sacher", "foresta nera", "black forest", "girelle", "graffe",
    "battenberg", "yule log",
    "custard slice", "vanilla slice", "cream puff", "cream horn", "cream slice", "rav", "brodo a dadi", "impanat", "hamburger",
    "sbriciolat", "croquet", "korokke", "kugel", "blintz", "monte cristo", "schmarr", "crumb cake", "muffuletta", "manitoba", "fried green",
    "hushpupp", "johnnycake", "chicken fried", "country fried", "hoagie", "po boy", "po' boy", "menchi", "kakiage", "tsukemen", "maftoul",
    "moghrabieh", "knish", "rugelach", "hamantasch", "kolach", "crescia", "poutine", "melonpan", "puffs", "casserole", "bostock", "lemon bar",
    "fricasse", "tetrazzin", "asian noodle", "abura", "in blanket", "club",
    // From the second independent check.
    "scaloppin", "scallopin", "ossobuc", "osso buc", "far 00",
  ],
  eggs: [
    "egg", "eggy", "eggnog", "uova", "uovo", "albume", "albumi", "tuorl", "yolk", "huevo", "mayonnais", "maiones", "mayo", "carbonar",
    "frittat", "omelet", "raviol", "margherit", "surimi", "crab stick", "crabstick", "polpett", "meatball", "meatloaf",
    // Sauces.
    "aioli", "alioli", "hollandais", "salsa olandese", "bearnais", "tartare sauce", "tartar sauce", "salsa tartara",
    "remoulade", "thousand island", "salsa rosa", "cocktail sauce", "salsa cocktail", "prawn cocktail", "shrimp cocktail",
    "cocktail di gamber", "burger sauce", "caesar", "ranch dress", "coleslaw", "insalata russa", "russian salad", "insalata capricciosa",
    "tonnat", "avgolemono",
    // Egg pasta, noodles and dumplings.
    "fresh pasta", "pasta fresca", "filled pasta", "stuffed pasta", "pasta ripiena", "caramelle ripiene", "tortell", "tagliatell",
    "tagliolin", "tagliarin", "taglierini", "tajarin", "fettucc", "fettucin", "pappardell", "lasagn", "quadrucc", "maltagliat", "garganell",
    "chitarra", "cannellon", "agnolott", "agnolin", "cappellett", "cappellacc", "anolin", "pansott", "pansoti", "casoncell", "casunzie",
    "marubin", "mezzelune", "fagottin", "passatell", "bigol", "paglia e fieno", "strangolapret", "gnudi", "malfatti",
    "gnocchi alla romana", "spatzle", "spaetzle", "spatzli", "canederl", "knodel", "knoedel", "maultasch", "pierog", "pelmeni", "wonton",
    "won ton", "egg roll", "ramen", "chow mein", "lo mein",
    // Dishes with egg in them or in the coating.
    "quiche", "souffl", "shakshuk", "shakshouk", "menemen", "cilbir", "kuku", "tortilla espanol", "tortilla spagnol", "spanish tortilla",
    "tortilla de patat", "tortilla di patat", "potato tortilla", "tamago", "gyeran", "chawanmushi", "oyakodon", "katsudon", "bibimbap",
    "okonomiyak", "takoyak", "nasi goreng", "pad thai", "gado", "fried rice", "cantonese", "benedict", "croque madame", "nicoise", "cobb",
    "kedgeree", "khachapuri", "pasqualina", "casatiell", "erbazzon", "moussaka", "pastitsio", "timball", "cotolett", "schnitzel",
    "milanese", "katsu", "cordon bleu", "kiev", "breaded", "panat", "batter", "pastella", "tempura", "fritter", "frittell", "fritto misto",
    "arancin", "suppli", "crocchett", "croquette", "ascolan", "fishcake", "fish cake", "crabcake", "crab cake", "toad in the hole",
    "yorkshire", "latke", "club sandwich", "tramezzin", "blt", "stracciatella alla romana", "stracciatella soup", "quorn",
    // Sweets, cakes and pastries.
    "meringu", "meringh", "meringat", "pavlova", "macaron", "macaroon", "zabai", "zabagl", "sabayon", "tiramis", "custard", "crema pasticc",
    "crema fresca",
    "creme brul", "creme caramel", "creme anglais", "creme patiss", "crema catalan", "flan", "mousse", "semifredd", "bavares", "bavarois",
    "ice cream", "gelato", "gelati", "lemon curd", "advocaat", "zuppa inglese", "trifle", "pudding", "clafoutis", "french toast",
    "pain perdu", "pancake", "crepe", "crespell", "galette", "waffle", "gaufre", "blini", "brioche", "croissant", "cornett", "challah",
    "panetton", "pandoro", "pandori", "colomba", "savoiard", "ladyfinger", "pavesin", "cake", "cupcake", "cheesecake", "plumcake",
    "mooncake", "shortcake", "fruitcake", "hotcake", "muffin", "brownie", "blondie", "banana bread", "zucchini bread", "sponge", "pan di spagna",
    "genoise", "torta", "torte",
    "madeleine", "financier", "donut", "doughnut", "bombolon", "krapfen", "ciambell", "bigne", "eclair", "profiterol", "choux", "beignet",
    "churro", "zeppol", "struffol", "chiacchier", "castagnol", "cannol", "cassata", "pastiera", "sfogliatell", "maritozz", "baba",
    "zuccott", "crostat", "tart", "tartelett", "tortin", "frolla", "frollin", "pasticc", "merendin", "buondi", "girella", "danish",
    "cookie", "biscuit", "biscott", "cantucc", "amaretti", "ricciarell", "canestrell", "baci di dama", "lebkuchen", "kuchen", "nougat",
    "torron", "pasteis de nata", "pastel de nata", "scone",
    // More regional, foreign and brand names.
    "schmarrn", "salad cream", "ovett", "oeuf", "migliaccio", "tonnarell", "sformat", "gateau", "gatto di patate", "gribiche", "rouille",
    "dijonnaise", "coronation", "diplomatic", "crema inglese", "nizzard", "natilla", "eton mess", "baked alaska", "ile flottante",
    "floating island", "chiffon", "angel food", "babka", "bundt", "lamington", "swiss roll", "roulade", "popover", "dutch baby", "mille feuille",
    "millefeuille", "millefogli", "banoffee", "pumpkin pie", "key lime", "egg foo young", "english breakfast", "full english", "vincisgrass",
    "scrippell",
    "milanesa", "coxinha", "khinkali", "varenik", "scarpinocc", "plin", "paris brest", "florentines", "bocconott", "pizzelle", "ferratell",
    "crostoli", "frappe di", "gubana", "pandolce", "dei morti", "roccoc", "mostacciol", "torcett", "gocciole", "abbracci", "macine", "tegolin",
    "nastrine", "camille", "saccottin", "pan goccioli", "brioss",
    "in carrozza", "chicken parm", "fiori di zucca fritt", "arctic roll", "lemon drizzle", "victoria sandwich", "bakewell", "linzer",
    "croquembouche", "cannoncin", "delizia al limone", "delizie al limone", "saint honore", "st honore", "sacher", "foresta nera",
    "black forest", "girelle", "graffe", "battenberg", "yule log",
    "pie", "cream pie", "custard slice", "vanilla slice", "cream puff", "cream horn", "cream slice", "cream bun", "rice cakes", "rav", "cannoli",
    "pasta al forno",
    "sbriciolat", "croquet", "korokke", "kugel", "blintz", "monte cristo", "schmarr", "crumb cake", "muffuletta", "uov", "strapazzat",
    "scrambled", "lemon bar", "bostock", "occhio di bue", "alla bismarck", "matzo ball", "knish", "rugelach", "hushpupp", "loco moco",
    "florentine", "tetrazzin", "tortino",
    "vov", "club",
  ],
  fish: [
    "fish", "pesce", "pesci", "salmon", "tuna", "tonn", "tonno", "tonni", "cod", "merluzz", "anchov", "acciug", "sardin", "trout", "trota",
    "trote", "branzin", "orata", "orate", "sea bass",
    // Compound names, because fish is matched as a whole word.
    "swordfish", "monkfish", "catfish", "codfish", "stockfish", "whitefish", "rockfish", "redfish", "bluefish", "butterfish", "flatfish",
    "dogfish", "lumpfish", "anglerfish", "kingfish", "scorpionfish", "needlefish", "sailfish", "tilefish", "triggerfish", "parrotfish",
    "fishcake", "fishfinger", "fishburger", "fishball", "tunafish", "fishy",
    // Species.
    "alici", "boqueron", "bream", "bass", "seabass", "spigol", "sgombr", "mackerel", "mackarel", "lanzard", "nasell", "hake", "sogliol", "sole",
    "platess", "plaice", "haddock", "eglefin", "halibut", "ippogloss", "herring", "aringa", "aringhe", "kipper", "bloater", "matjes",
    "rollmop", "pollock", "pollack", "pollak", "coley", "saithe", "whiting", "ling", "turbot", "rombo", "brill", "flounder", "limanda",
    "passera di mare", "dab fillet", "skate", "razza chiodat", "ali di razza", "filetti di razza", "ray wing", "rospo", "pescatric", "cernia",
    "cernie", "grouper", "dentice", "dentici", "snapper", "mullet", "trigli", "cefalo", "cefali", "muggin", "ombrin", "corvina", "ricciola",
    "ricciole", "amberjack", "yellowtail", "hamachi", "lampuga", "lampughe", "mahi", "spada", "marlin", "sugarell", "palamit", "bonito",
    "sarde", "pilchard", "sprat", "whitebait", "bianchetti", "latterini", "smelt", "shad", "eel", "anguill", "capiton", "conger",
    "grongo", "gronghi", "murena", "moray", "aguglia", "aguglie", "garfish", "carp", "carpa", "carpe", "perch", "persico", "luccio", "lucci",
    "zander", "pike", "tench", "tinca", "char", "salmerin", "coregon", "lavarell", "storion", "sturgeon", "tilapia", "pangas", "basa",
    "barramundi", "escolar", "john dory", "pesce san pietro", "san pietro fillet", "gurnard", "gallinella di mare", "gallinelle di mare",
    "scorfan", "tracina", "weever", "mormora", "mormore", "sarago", "saragh", "pagello", "pagelli", "pagro", "pagri", "occhiata", "palomb",
    "huss", "shark", "squalo", "verdesca", "smeriglio", "gattuccio", "spinarol", "orange roughy", "wolffish", "ventresca",
    // Cured, tinned, roe.
    "baccal", "stoccafiss", "stocco di", "bacalao", "bacalhau", "brandade", "lutefisk", "gravlax", "gravad", "gravla", "lox", "bottarg",
    "caviar", "caviale", "roe", "tobiko", "masago", "ikura", "mentaiko", "tarama", "surimi", "crab stick", "crabstick", "mosciame", "musciame",
    // Sauces and dishes made with fish.
    "nam pla", "nuoc", "colatura", "garum", "worcester", "caesar", "puttanesc", "tapenade", "bagna cauda", "bagnacauda", "bagna caoda",
    "salsa verde", "tonnat", "dashi", "katsuobushi", "furikake", "okonomiyak", "takoyak", "kimchi", "pad thai", "tom yum", "tom kha",
    "som tam", "papaya salad", "larb", "green curry", "red curry", "yellow curry", "thai curry", "panang", "massaman", "pho", "bun cha",
    "banh mi", "miso soup", "zuppa di miso", "sushi", "sashimi", "nigiri", "maki", "hosomaki", "uramaki", "futomaki", "temaki", "chirashi", "poke",
    "onigiri", "california roll", "ceviche", "tiradito", "escabeche", "in saor", "seafood", "di mare", "misto mare", "mare e monti",
    "monti e mare", "scoglio", "pescator", "paella", "fritto misto", "paranza", "bouillabaisse", "cacciucc", "brodett", "caldeirada",
    "cioppino", "kedgeree", "cullen skink", "gefilte", "fruits de mer", "fruit de mer", "nicoise", "omega 3",
    "pizza napol",
    // More regional, foreign and brand names.
    "lompo", "fisherman", "fishermen", "lattume", "alalunga", "albacore", "skipjack", "yellowfin", "bluefin", "ahi", "pinna gialla",
    "pinne gialle", "alletterat", "tombarell", "leccia", "pezzogna", "sciabola", "filetti di passera", "passera fresca", "molva", "hoki",
    "toothfish", "sablefish", "milkfish", "saltfish", "croaker", "barracud", "pomfret", "snoek", "grayling", "temolo", "burbot", "missoltin",
    "missultin", "cavedan", "loup de mer", "dorade", "daurade", "rouget", "maquereau", "cabillaud", "saumon", "atun", "trucha", "lubina",
    "lachs", "fisch", "seelachs", "forelle", "anchoiade", "pissaladier", "fumet", "bourride", "unagi", "anago", "saba", "maguro", "negitoro",
    "tekka", "kamaboko", "naruto", "chikuwa", "tataki", "nizzard", "sfincion", "burrida", "buridda", "ciuppin", "ciambott", "guazzett",
    "acqua pazza", "livornese", "mugnaia", "meuniere", "marisc", "fideua", "gado gado", "nasi goreng", "green papaya", "bun bo",
    "insalata di mare", "xo sauce", "laksa",
    "ton", "anciov", "laks", "san pietro", "alla marinara", "pescato del", "pescado", "pescad", "poisson", "bento", "omakase", "sild", "torsk",
    "carlofortin", "arbroath", "finnan", "patum",
    // From the second independent check.
    "bastoncin", "bastonc",
  ],
  crustaceans: [
    "shrimp", "prawn", "gamber", "crab", "crabmeat", "crabcake", "crabstick", "granchi", "lobster", "astice", "astici", "aragost", "scampi",
    "scampo", "shellfish", "mazzancoll", "langoust", "langostin", "crayfish", "crawfish", "yabby", "yabbies", "canocchi", "cannocchi",
    "cicale di mare",
    "cicala di mare", "pannocchie di mare", "mantis", "granseol", "grancevol", "granciporr", "moeche", "moleche", "krill", "crostace",
    "crustacean", "camaron", "gambas", "carabiner", "barnacle", "percebe", "balmain bug", "moreton bay bug", "surimi", "ebi",
    // Dishes and pastes made with them.
    "bisque", "paella", "seafood", "di mare", "misto mare", "mare e monti", "monti e mare", "scoglio", "pescator", "fritto misto", "paranza",
    "zuppa di pesce", "bouillabaisse", "cacciucc", "brodett", "cioppino", "fruits de mer", "fruit de mer", "thermidor", "gumbo", "jambalaya",
    "etouffee", "tom yum", "har gow", "siu mai", "shumai", "belacan", "terasi", "trasi", "laksa", "nasi goreng", "pad thai", "summer roll",
    "green curry", "red curry", "yellow curry", "thai curry", "panang", "massaman", "kimchi", "som tam", "papaya salad", "xo sauce", "sushi",
    "uramaki", "california roll", "krupuk", "kroepoek", "nuvole di drago",
    // More regional, foreign and brand names.
    "langosta", "bogavante", "magnosa", "cigala", "crevette", "homard", "ecreviss", "garnelen", "krabben", "kani", "amaebi", "marisc", "fideua",
    "busara", "guazzett", "surf and turf", "surf & turf", "surf n turf", "ciuppin", "buridda", "insalata di mare", "chirashi", "seafood boil",
    "alla marinara", "har gau", "singapore noodle", "ceviche", "ebi fry",
  ],
  // Dishes usually made with peanuts count too (found in testing, 11 November:
  // a satay answer reached a simulated peanut-allergic person).
  peanuts: [
    "peanut", "arachid", "groundnut", "satay", "sate", "gado gado", "gado", "kung pao", "kung po", "gong bao", "pad thai", "nocciolin",
    "spagnolett", "monkey nut", "bamba", "massaman", "mafe", "maafe", "dan dan", "kare kare", "cacahue", "reese", "snickers", "mole",
    "trail mix", "mixed nut", "salted nut", "roasted nut", "nut mix", "bombay mix", "frutta secca", "summer roll", "nuts",
    // More regional, foreign and brand names.
    "bang bang", "pb&j", "pbj", "butterfinger", "nutter butter", "rojak", "pecel", "torta barozzi", "arachis",
    "m&m",
  ],
  tree_nuts: [
    "almond", "mandorl", "hazelnut", "nocciol", "walnut", "noci", "noce", "cashew", "anacard", "pistachio", "pistacch", "pistacc",
    "pecan", "macadamia", "brazil nut", "pesto", "nutella", "nut", "filbert", "cobnut", "pinol", "pignoli", "chestnut", "castagne",
    "castagna", "castagnacc", "marroni", "marron glac", "pinenut", "amande", "noisette",
    // Sweets, sauces and dishes made with them.
    "marzipan", "marzapan", "pasta reale", "martorana", "frangipan", "pralin", "gianduj", "giandui", "nougat", "torron", "amarett",
    "ricciarell", "cantucc", "baci di dama", "bacio perugina", "baci perugina", "brutti ma buoni", "panfort", "panpepat", "pampepat",
    "sbrisolon", "croccantin", "torta caprese", "cassata", "colomba", "macaron", "financier", "dacquois", "bakewell", "linzer", "stollen",
    "lebkuchen", "battenberg", "simnel", "christmas cake", "christmas pudding", "carrot cake", "ferrero", "rocher", "raffaello",
    "toblerone", "kinder bueno", "crema spalmabil", "baklava", "baclava", "maamoul", "orzata", "orgeat", "muesli", "granola", "dukka", "duqqa",
    "korma", "pasanda", "kulfi", "romesco", "picada", "tarator", "muhammara", "satsivi", "pkhali", "ajo blanco", "waldorf",
    "frutta secca", "trail mix", "mole",
    // More regional, foreign and brand names.
    "florentines", "paris brest", "joconde", "bostock", "pithivier", "galette des rois", "nocino", "frangelico", "disaronno", "della nonna",
    "strudel", "pangiallo", "pandolce", "spongata", "gubana", "presnitz", "mostacciol", "roccoc", "dei morti", "biancomangiare",
    "bianco mangiare", "trapanes", "fesenjan", "fesenjoon", "halwa", "barfi", "burfi", "badam", "shahi", "navratan", "malai kofta", "turron",
    "almendra", "avellana", "haselnuss", "walnuss", "pignon", "noix", "coronation", "zelten", "cuccidat", "buccellat", "opera cake", "chikki",
    "cerkez", "circassian",
    "noc", "amandin", "almondin", "skordalia", "snack mix", "rugelach",
  ],
  soy: [
    "soy", "soya", "soia", "soja", "tofu", "edamame", "miso", "tempeh", "soymilk", "soysauce", "soybean", "soyabean", "valsoia",
    "yosoi", "sojasun", "bean curd", "tamari", "shoyu", "teriyaki", "hoisin", "natto", "okara", "ponzu", "yuba", "seitan", "kikkoman",
    "black bean sauce", "bean paste", "doubanjiang", "douchi", "doenjang", "gochujang", "ssamjang", "tteok", "oyster sauce", "kecap",
    "ketjap", "tsuyu", "textured vegetable", "tvp", "vegan burger", "veggie burger", "vegetarian burger", "plant burger", "burger vegetal",
    "vegan mince", "veggie mince", "vegan sausage", "vegan nugget", "surimi", "nutella", "crema spalmabil", "lecithin", "lecitin",
    // Dishes seasoned with soy sauce.
    "sukiyaki", "bulgogi", "yakisoba", "yakitori", "yakiniku", "yaki udon", "gyudon", "oyakodon", "katsudon", "nikujaga", "donburi", "unagi",
    "ramen",
    "sushi", "maki", "nigiri", "hosomaki", "uramaki", "futomaki", "poke", "onigiri", "gyoza", "wonton", "won ton", "potsticker", "pot sticker",
    "dumpling",
    "siu mai", "shumai", "spring roll", "involtini primavera", "char siu", "chow mein", "lo mein", "chop suey", "kung pao", "kung po", "gong bao",
    "mapo", "dan dan", "general tso", "peking", "bibimbap", "japchae", "kimbap", "gimbap", "pad thai", "pad see ew", "nasi goreng",
    "mie goreng", "mee goreng", "bami goreng", "adobo", "lomo saltado", "fried rice", "cantonese", "stir fry", "stir fried", "stir fries",
    "sweet and sour",
    // More regional, foreign and brand names.
    "inari", "aburaage", "abura age", "agedashi", "vegetarian mince", "plant mince", "plant based mince", "meat free", "meatless",
    "meat substitute", "cotoletta vegetal", "cotolette vegetal", "macinato vegetal", "polpette vegetal", "affettato vegetal", "wurstel vegetal",
    "panna vegetal", "udon", "soba", "somen", "tonkatsu", "tonkotsu", "okonomiyak", "takoyak", "tataki", "galbi", "kalbi", "jajang", "korean",
    "oden", "teppanyaki", "lumpia", "pancit", "char kway", "hor fun", "mongolian", "szechuan", "sichuan", "egg foo young", "foo yung", "moo shu",
    "hot and sour", "orange chicken", "pollo alle mandorle", "ravioli cinesi", "ravioli al vapore", "involtini vietnamit", "pho", "chirashi",
    "tempura", "katsu",
    "tof", "tofurk", "asian", "yudofu", "mabo", "impossible burger", "tare sauce",
  ],
  milk: [
    "milk", "milky", "milkshake", "latte", "cheese", "formagg", "butter", "burro", "cream", "cremos", "panna", "yoghurt", "yogurt", "yogourt",
    "yog", "skyr",
    "mozzarell", "mozz", "parmigian", "parmesan", "parm", "reggiano", "grana", "ricott", "mascarpon", "pecorin", "gorgonzol", "stracchin",
    "besciamel", "bechamel", "pesto", "raviol", "margherit", "biancapra", "goat", "dairy", "lattosio", "lactose", "latticin",
    "whey", "casein", "ghee", "curd", "kefir", "quark", "ayran", "lassi", "raita", "tzatzik", "tsatsik", "tzatzichi", "cacik", "labneh", "labne",
    "smetana", "creme fraiche", "crema di latte", "crema fresca", "crema chantilly", "chantilly",
    // Cheeses named without the word cheese.
    "feta", "brie", "camembert", "cheddar", "emment", "gouda", "edam", "fontina", "fontal", "asiago", "provol", "scamorz", "taleggio",
    "burrat", "stracciatell", "crescenza", "robiol", "philadelphia", "philly", "primo sale", "primosale", "fiocchi di latte", "jocca",
    "cottage", "spalmabil", "caciott", "caciocavall", "cacio", "halloumi", "haloumi", "hellim", "squacqueron", "paneer", "bocconcin", "bufala",
    "ciliegine di", "ovoline", "treccia", "fiordilatte", "manchego", "gruyer", "groviera", "gruviera", "roquefort", "stilton",
    "raclette", "comte", "reblochon", "munster", "muenster", "havarti", "jarlsberg", "mimolette", "pepper jack", "monterey jack", "colby",
    "queso", "queijo", "cotija", "oaxaca", "toma", "tome", "tomme", "tomin", "montasio", "bitto", "casera", "certos", "bagoss", "galbanin",
    "sottilett",
    "babybel", "kiri", "boursin", "bel paese", "belpaese", "caprin", "quartirol", "piave", "castelmagno", "raschera", "murazzano", "roccaverano",
    "seirass", "salva cremasco", "silter", "strachitunt", "puzzone", "vezzena", "monte veronese", "morlacco", "spressa", "latteria",
    "formadi", "canestrat", "piacentinu", "ragusan", "vastedda", "fiore sardo", "marzolin", "casatella", "giuncata", "raviggiol", "bra duro",
    "bra tenero", "wensleydale", "red leicester", "gloucester", "caerphilly", "cheshire", "lancashire", "dolcelatte", "epoisses", "livarot",
    "pont l'eveque", "morbier", "cantal", "beaufort", "chaource", "vacherin", "brillat", "saint nectaire", "ossau", "bleu d", "cambozola",
    "limburger", "appenzell", "tete de moine", "sbrinz", "leerdam", "maasdam", "danish blue", "danablu", "mahon", "idiazabal", "cabrales",
    "tetilla", "kasseri", "kefalotyri", "graviera", "mizithra", "manouri", "kashkaval", "sulguni", "port salut", "saint agur", "st agur",
    "fourme d", "petit suisse", "fromage", "trentingrana", "biraghi", "exquisa", "osella", "kashk",
    // Sauces and dishes made with milk, cream, butter or cheese.
    "white sauce", "salsa bianca", "mornay", "alfredo", "carbonar", "alla vodka", "vodka sauce", "boscaiol", "norcina", "fondue", "fondut",
    "gratin", "dauphinois", "scalloped potato", "tartiflett", "aligot", "souffl", "quiche", "croque", "rarebit", "stroganoff", "chowder",
    "bisque", "moussaka",
    "pastitsio", "lasagn", "cannellon", "timball", "pizz", "milk:pizza", "pizzett", "calzon", "panzerott", "sofficin", "cordon bleu", "kiev",
    "sorrentin", "caprese", "caesar", "ranch dress", "nacho", "quesadill", "enchilad", "burrito", "saganaki", "spanakopit", "tiropit", "borek",
    "burek", "khachapuri", "risott", "taragna", "polenta concia", "pizzocch", "passatell", "tortell", "agnolott", "agnolin", "cappellett",
    "cappellacc", "anolin", "pansott", "pansoti", "casoncell", "casunzie", "marubin", "mezzelune", "fagottin", "culurgion", "culingion",
    "caramelle ripiene", "filled pasta", "stuffed pasta", "pasta ripiena", "gnudi", "malfatti", "strangolapret", "gnocchi alla romana",
    "canederl", "arancin", "suppli", "crocchett", "croquette", "naan", "tikka masala", "makhani", "korma", "malai", "kulfi", "rasmalai",
    "kheer", "gulab jamun", "tandoori", "biryani", "mashed potato", "mash",
    "purè", "puré di", "purée di patat", "pure'", "pure di patat", "pure patat", "puree di patat", "pommes puree", "potato puree",
    "colcannon", "yorkshire", "polpett", "meatball", "alla bismarck",
    // Sweets, cakes and drinks.
    "chocolate", "cioccolat", "nutella", "gianduj", "giandui", "kinder", "ferrero", "rocher", "raffaello", "toblerone", "lindt", "lindor",
    "galak", "kitkat", "kit kat", "twix", "snickers", "mars bar", "maltesers", "malteser", "smarties", "crema spalmabil", "crema alla nocciol",
    "toffee", "fudge", "salted caramel", "caramel sauce", "caramel ice", "creme caramel", "creme brul", "creme anglais", "creme patiss",
    "crema catalan", "crema pasticc", "custard", "dulce de leche", "leche", "budin", "pudding", "rice pudding", "chia pudding", "flan", "mousse",
    "ganache",
    "frosting", "bavares", "bavarois", "blancmange", "semifredd", "tiramis", "gelato", "gelati", "gelateria", "magnum", "viennetta", "frappe",
    "sherbet", "affogato", "cappuccin", "macchiato", "caffelatte", "flat white", "mocha", "cortado", "bailey", "eggnog", "lemon curd",
    "zuppa inglese", "trifle", "clafoutis", "french toast", "pain perdu", "pain au", "pancake", "crepe", "crespell", "galette", "waffle",
    "gaufre", "blini", "brioche", "croissant", "cornett", "danish", "panetton", "pandoro", "pandori", "colomba", "cake", "cupcake",
    "plumcake", "shortcake", "hotcake", "teacake", "muffin", "brownie", "blondie", "sponge", "scone", "crumpet", "torta", "torte", "madeleine",
    "financier", "donut",
    "doughnut", "bombolon", "krapfen", "ciambell", "bigne", "eclair", "profiterol", "choux", "beignet", "zeppol", "cannol", "cassata",
    "pastiera", "sfogliatell", "maritozz", "baba", "zuccott", "crostat", "tart", "tartelett", "tortin", "pie", "pastry", "pastries",
    "pasta sfoglia", "sfogliat", "millefogli", "frolla", "frollin", "brisee", "shortcrust", "pasticc", "merendin", "buondi", "girella", "cookie",
    "biscuit", "biscott", "shortbread", "canestrell", "krumir", "sbrisolon", "crumble", "cobbler", "stollen", "baklava", "baclava",
    "kunafa", "knafeh", "kanafeh", "protein shake", "protein bar", "proteine in polvere", "infant formula",
    // More regional, foreign and brand names.
    "latticell", "lattosat", "edamer", "purea di patat", "gjetost", "brunost", "yakult", "actimel", "danett", "danone", "activia", "ovaltine",
    "ovomaltin", "horlicks", "fage", "chobani", "zymil", "parmalat", "vallelata", "nonno nanni", "tilsit", "esrom", "vasterbott", "akkawi",
    "nabulsi", "shanklish", "peynir", "bryndza", "oscypek", "liptauer", "twarog", "neufchatel", "coulommiers", "crottin", "valencay",
    "sainte maure", "chabichou", "rocamadour", "langres", "maroilles", "saint marcellin", "saint felicien", "saint paulin", "saint andre",
    "salers", "etorki", "vache qui rit", "laughing cow", "yarg", "stinking bishop", "shropshire blue", "cathedral city", "dairylea", "kerrygold",
    "lurpak", "bettelmatt", "macagn", "maccagn", "testun", "casolet", "schiz", "stelvio", "graukase", "stravecchio", "di malga", "ravaggiol",
    "burrin", "butirr", "tuma", "casu", "casizolu", "maiorchin", "podolic", "provolett", "paglierin", "azeitao", "cheesy", "choc", "creme",
    "beurre", "hollandais", "bearnais", "amatrician", "gricia", "alla norma", "pasta al forno", "parmentier", "shepherd", "fisherman",
    "gatto di patate", "gateau", "sformat", "meuniere", "mugnaia", "piccata", "valdostan", "alla bava", "salsa aurora", "pink sauce", "vellutat",
    "veloute", "bread sauce", "parsley sauce", "posset", "syllabub", "fool", "eton mess", "sundae", "parfait", "banoffee", "key lime", "pralin",
    "cajeta", "brigadeir", "alfajor", "natilla", "shrikhand", "rabri", "barfi", "burfi", "khoya", "payasam", "halwa", "palak", "shahi",
    "pasanda", "rogan josh", "haydari", "iskender", "cilbir", "gyro", "gyros", "fatteh", "mansaf", "paprikash", "pierog", "varenik", "syrniki",
    "elote", "esquites", "reuben", "tuna melt", "patty melt", "poutine", "loaded fries", "proteine", "protein powder", "vincisgrass",
    "scrippell", "scarpinocc", "plin", "biancomangiare", "migliaccio", "schmarrn", "millefeuille", "mille feuille", "diplomatic", "babka",
    "bundt", "rocky road", "turnover", "florentines", "paris brest", "coxinha", "crema di fungh", "tegolin", "saccottin", "nastrine", "brioss",
    "gocciole", "abbracci", "macine", "baiocchi", "loacker", "gubana", "pandolce", "toad in the hole", "fish pie",
    "in carrozza", "benedict", "spinach dip", "artichoke dip", "ranch dip", "milkybar", "cadbury", "bounty bar", "m&m", "caramel slice",
    "caramel bar", "arctic roll", "lemon drizzle", "victoria sandwich", "bakewell", "linzer", "croquembouche", "cannoncin", "delizia al limone",
    "delizie al limone", "saint honore", "st honore", "sacher", "foresta nera", "black forest", "girelle", "graffe", "battenberg", "yule log",
    "pasta bake", "potato bake", "gnocchi bake", "macaroni bake", "broccoli bake", "cauliflower bake", "courgette bake", "zucchini bake",
    "aubergine bake", "eggplant bake", "vegetable bake", "veggie bake", "veg bake", "chicken bake", "tuna bake", "spinach bake", "leek bake",
    "ham bake", "sausage bake", "baked pasta", "baked ziti", "baked rigatoni", "baked penne", "baked gnocchi", "baked macaroni",
    "baked tortellini", "baked spaghetti", "gnocchi al forno", "ziti al forno", "maccheroni al forno", "rigatoni al forno", "penne al forno",
    "tortellini al forno", "anelletti al forno", "butter chicken", "butter cup", "cashew butter", "garlic butter", "milk bar", "milk bread",
    "milk roll", "cream pie", "cream cake", "latte macchiato", "rav", "moz",
    "sbriciolat", "croquet", "korokke", "kugel", "blintz", "monte cristo", "schmarr", "crumb cake", "muffuletta", "casserole", "loaded",
    "tetrazzin", "florentine", "fiorentina", "rockefeller", "thermidor", "newburg", "a la king", "vichyssoise", "duchess", "saltimbocc",
    "kasesp", "spatzle", "spaetzle", "lemon bar", "bostock", "rugelach", "hollandaise", "beurre blanc", "creamer", "whipped",
    "vol au vent",
    // From the second independent check.
    "butterscotch", "greek salad", "insalata greca", "horiatiki", "ranch dress", "ranch sauce", "ranch dip", "salsa ranch",
  ],
  sesame: [
    "sesam", "tahin", "hummus", "humus", "houmous", "houmus", "hommus", "humous", "halva", "helva", "zaatar", "za'atar", "za atar", "zahtar",
    "gomasi", "gomashi", "goma", "baba gan", "baba ghan", "babagan", "babaghan", "mutabal", "moutabal", "falafel", "dukka", "duqqa",
    "furikake", "tarator", "shawarma", "simit", "pasteli", "bagel", "burger bun", "hamburger bun", "burger roll", "cheeseburger",
    "seeded bread", "seeded roll", "multiseed", "multi seed", "mixed seed", "semi misti", "ai semi", "wakame", "seaweed salad", "sushi",
    "uramaki", "california roll", "poke", "tataki", "teriyaki", "hoisin", "bibimbap", "bulgogi", "japchae", "kimbap", "gimbap", "namul",
    "ssamjang", "dan dan", "gyoza", "mole",
    // More regional, foreign and brand names.
    "benne", "tantanmen", "prawn toast", "shrimp toast", "bang bang", "maki", "hosomaki", "chirashi", "korean", "brioche bun", "mezze platter",
    "meze",
    "asian", "everything seasoning", "everything spice", "shichimi", "togarashi",
  ],
  celery: [
    "celery", "sedano", "sedani", "celeriac", "celeri", "minestr", "soffritt", "broth", "brodo", "brodi", "brodett", "soup", "zuppa", "zuppe",
    // Stock, and dishes usually built on stock or a soffritto.
    "stock", "bouillon", "consomme", "dado", "dadi", "cubetti brodo", "knorr", "gravy", "demi glace", "jus", "ragu", "bolognes", "bolognais",
    "mirepoix", "waldorf", "caponat", "lasagn", "risott", "stew", "casserole", "pot roast", "stufato", "stufati", "spezzatin", "brasat", "stracott",
    "ossobuc", "osso buco", "bollito misto", "goulash", "gulasch", "cacciator", "sugo alla genovese", "sugo di carne", "cottage pie",
    "shepherd", "chowder", "bisque", "gumbo", "jambalaya", "vellutat", "veloute", "ramen", "pho", "ribollita", "acquacotta",
    "pasta e fagioli", "pasta fagioli", "pasta e ceci", "pasta and beans", "passatell", "canederl", "ascolan", "stuffing", "crudite",
    "pinzimonio", "giardiniera", "bloody mary", "celery salt", "cajun", "old bay", "vegemite", "marmite", "remoulade",
    // More regional, foreign and brand names.
    "passata di verdur", "bouillabaiss", "cacciucc", "coq au vin", "bourguignon", "coronation", "pot au feu", "eintopf", "cassoulet", "hotpot",
    "hot pot", "borscht", "harira", "pilaf", "pilau", "paella", "pot pie", "vegetable sticks", "veggie sticks", "insalata di mare",
    "insalata di polpo", "in umido", "cannellon", "pasta al forno", "arancin", "suppli", "trippa", "vaccinara", "in salmi", "ragout", "sofrito",
    "etouffee", "creole", "spag bol", "vincisgrass", "acqua pazza", "lobster roll", "aromat", "jota", "fumet",
    "fond brun", "fond de", "tuna salad", "chicken salad", "egg salad", "seafood salad", "cocido", "puchero", "sancocho", "buffalo", "tetrazzin",
  ],
  mustard: [
    "mustard", "senape", "senapi", "dijon", "digione", "mostard", "moutarde", "piccalill", "vinaigrett", "french dressing", "salad dressing",
    "curry", "currywurst", "vindaloo", "sambar", "rasam", "achar", "achaar", "chutney", "pickle", "gherkin", "cornichon", "cetriolin",
    "sottacet", "giardiniera", "mayonnais", "maiones", "mayo", "remoulade", "tartare sauce", "tartar sauce", "salsa tartara",
    "thousand island", "salsa rosa", "burger sauce", "cocktail sauce", "coleslaw", "potato salad", "insalata russa", "russian salad",
    "caesar", "rarebit", "stroganoff", "hot dog", "hotdog", "corn dog", "cheeseburger", "barbecue sauce", "salsa barbecue", "bbq", "deviled",
    "devilled",
    // More regional, foreign and brand names.
    "salad cream", "gribiche", "coronation", "madras", "jalfrezi", "balti", "bhuna", "dopiaza", "kasundi", "rouladen", "pastrami", "corned beef",
    "cuban sandwich", "cubano", "reuben", "ranch dress", "wasabi", "cumberland sauce", "diane", "dijonnaise", "senf", "mostaza",
    "italian dressing",
    "curri", "tikka", "tadka", "tarka", "bratwurst", "scotch egg",
    // From the second independent check.
    "poupon", "colman",
  ],
  sulphites: [
    "wine", "vino", "vini", "vinegar", "aceto", "aceti", "sulphite", "sulfite", "solfit", "metabisul", "dried apricot", "albicocche secche",
    // Wines and drinks.
    "prosecco", "champagne", "spumante", "cava", "franciacorta", "marsala", "sherry", "madeira", "port", "vermouth", "vermut", "martini",
    "vin santo", "vinsanto", "vin brule", "mulled", "gluhwein", "sangria", "spritz", "aperol", "campari", "cider", "sidro", "chianti", "barolo",
    "barbera", "barbaresco", "nebbiolo", "lambrusco", "pinot", "chardonnay", "sauvignon", "merlot", "cabernet", "riesling", "vermentino",
    "moscato", "montepulciano", "primitivo", "nero d'avola", "amarone", "valpolicella", "brunello", "sangiovese", "verdicchio", "falanghina",
    "trebbiano", "syrah", "shiraz", "malbec", "rioja", "beaujolais", "passito", "coq au vin", "bourguignon", "fondue", "marinier",
    // Vinegar and pickles.
    "balsamic", "vinaigrett", "salad dressing", "sottacet", "pickle", "gherkin", "cornichon", "cetriolin", "giardiniera", "agrodolce",
    "sweet and sour", "in saor", "escabeche", "caponat", "bearnais", "worcester", "sushi", "dijon", "mostard", "chutney", "sauerkraut",
    "crauti", "horseradish", "rafano", "cren",
    // Dried and candied fruit, potato flakes, and shellfish kept white with sulphites.
    "raisin", "sultan", "currant", "uvett", "uva pass", "uva sultanin", "uva secca", "prune", "prugne secche", "prugna secca",
    "dried fig", "fichi secchi", "fico secco", "dried mango", "mango secco", "mango essiccat", "mango disidratat", "dried fruit",
    "dried cranberr", "dried pineapple", "dried papaya", "dried apple", "dried pear", "dried peach", "dried banana", "banana chip",
    "dried coconut", "desiccated coconut", "cocco rape", "cocco essiccat", "cocco disidratat", "sun dried", "sundried", "dried tomato",
    "pomodori secchi", "pomodoro secco", "frutta secca", "frutta essiccat", "frutta disidratat", "candied", "candit", "glace cherr",
    "maraschino", "mincemeat", "mince pie", "panetton", "colomba", "stollen", "fruit cake", "fruitcake", "christmas pudding",
    "christmas cake", "plum pudding", "hot cross bun", "eccles", "teacake", "panfort", "pastiera", "cassata", "strudel", "muesli",
    "trail mix", "instant mash", "potato flakes", "fiocchi di patate", "shrimp", "prawn", "gamber", "scampi", "mazzancoll",
    // More regional, foreign and brand names.
    "vin", "essiccat", "disidratat", "dehydrated", "crystallised", "crystallized", "mirtilli rossi secch", "bacche di goji", "goji", "chablis",
    "sancerre", "bordeaux", "burgundy", "grenache", "tempranillo", "zinfandel", "gewurz", "montalcino", "soave", "gavi", "arneis", "aglianico",
    "negroamaro", "cannonau", "teroldego", "lagrein", "ribolla", "recioto", "ripasso", "asti spumante", "sauternes", "cremant", "champagn",
    "bellini", "grape juice", "succo d'uva", "succo di uva", "mosto", "cordial", "langoust", "aragost", "lobster", "pandolce", "zelten",
    "spongata", "pangiallo", "gubana", "florentines", "coronation", "in agrodolce", "wasabi", "choucroute", "kirsch",
    "dried blackcurrant",
    "bordelaise", "beurre blanc", "chasseur",
    // From the second independent check.
    "solforos", "metabisulf", "metabisolf",
  ],
  lupin: ["lupin", "tirmus", "termis", "altramuc", "altramuz", "tremoco", "altramus", "mopur"],
  molluscs: [
    "mussel", "cozze", "cozza", "clam", "vongol", "squid", "calamar", "octop", "polpo", "polpi", "oyster", "ostric", "scallop", "capesant",
    "cappesant", "capasant", "cappasant", "canestrell", "cuttlefish", "seppi", "sepia", "totan", "moscardin", "polip", "mitili", "peoci",
    "folpi", "folpett",
    "snail", "lumach", "escargot", "chiocciol", "bovolett", "cockle", "whelk", "winkle", "abalone", "fasolar", "telline", "tellina", "cannolicch",
    "razor shell", "razor clam", "limpet", "patelle", "conch", "murici", "murex", "bulot", "coquille", "st jacques", "saint jacques",
    "geoduck", "tartufi di mare", "mollus", "cefalopod", "cephalopod", "pulpo", "chipiron", "tako", "ika", "hotate",
    // Dishes and sauces made with them.
    "squid ink", "cuttlefish ink", "black ink", "al nero di", "seafood", "di mare", "misto mare", "mare e monti", "monti e mare", "scoglio",
    "pescator", "paella", "fritto misto", "paranza", "zuppa di pesce", "bouillabaisse", "cacciucc", "brodett", "cioppino", "marinier",
    "fruits de mer", "fruit de mer", "xo sauce", "takoyak", "clamato",
    // More regional, foreign and brand names.
    "arsell", "impepat", "marisc", "guazzett", "fideua", "ciuppin", "buridda", "livornese", "alla luciana", "quahog", "littleneck",
    "cherrystone", "steamers", "garusol", "bombolett", "moules", "palourde", "huitre", "encornet", "poulpe", "almeja", "mejillon", "muscheln",
    "insalata di mare", "laksa",
    "san giacomo", "conchiglie gratin",
    "alla marinara", "al nero", "rabas", "navajas", "chirlas", "soute di", "ceviche",
  ],
};

// Form option text (lower case) to allergen key.
const ALLERGY_OPTIONS: Record<string, string> = {
  "gluten": "gluten", "eggs": "eggs", "fish": "fish", "crustaceans (shellfish)": "crustaceans", "shellfish": "crustaceans",
  "peanuts": "peanuts", "tree nuts": "tree_nuts", "soy": "soy", "milk or lactose": "milk", "sesame": "sesame",
  "celery": "celery", "mustard": "mustard", "sulphites": "sulphites", "lupin": "lupin", "molluscs": "molluscs",
};

const MEAT = [
  "arrosto", "arrosti", "petto pol", "sal milano",
  "chicken", "pollo", "polli", "beef", "roastbeef", "manzo", "scottona", "pork", "maial", "ham", "prosciutt", "prosc", "salami", "bacon", "pancett",
  "guancial", "sausage", "salsicc", "mince", "trita", "macinat", "tartare", "veal", "vitell", "lamb", "agnell",
  "turkey", "tacchin", "meat", "carne", "carni", "bolognes", "bolognais", "meat:ragu", "wings", "speck", "mortadell", "bresaol", "lard", "lardo",
  "strutto", "sugna",
  "rabbit", "conigl", "pork rib", "spare rib", "sparerib", "short rib", "ribs", "costin", "puntine", "spuntatur", "rosticcian", "rostincian",
  "frankfurt",
  "wurst", "wuerstel", "hot dog", "hotdog", "corn dog", "bratwurst", "chorizo", "nduja", "coppa", "capocoll", "duck", "duckling", "anatr",
  "meatball", "meatloaf",
  "polpett", "arrosticin", "bistecc", "rosbif", "simmenthal", "manzotin", "meat:burger", "galletto", "abbacchi",
  // Birds and game.
  "pollastr", "poussin", "cappone", "capponi", "capon", "gallina", "galline", "guinea fowl", "faraona", "goose", "oca", "oche", "quail",
  "quagli", "pigeon", "piccion", "partridge", "pernic", "pheasant", "fagian", "venison", "cervo", "capriol", "deer", "elk", "reindeer",
  "boar", "cinghial", "hare", "lepre", "horse", "asino", "ostrich", "struzzo", "kangaroo", "bison", "capretto", "goat curry", "goat stew",
  "mutton", "montone", "hogget",
  // Cuts and dishes.
  "bovin", "suino", "suina", "suini", "steak", "sirloin", "ribeye", "rib eye", "entrecote", "rump", "brisket", "tenderloin", "loin", "shank",
  "shin of", "chops", "escalope", "cutlet", "drumstick", "angus", "chianina", "fasson", "wagyu", "kobe", "picanha", "asado", "churrasc",
  "chateaubriand", "tournedos", "fesa", "girello", "scamone", "controfilett", "biancostato", "lombat", "tagliata di", "straccett", "scaloppin",
  "cotolett", "schnitzel", "milanese", "saltimbocc", "involtini di carne", "braciol", "costolett", "costat", "paillard", "fettine panat",
  "cosce", "coscia", "cosciott", "sovracosc", "alette", "arrosto di", "arrosto mist", "arrosto aff", "arrosto cotto",
  "spiedin", "kebab", "doner", "gyro", "gyros", "shawarma", "souvlaki", "kofta", "kofte", "kefta", "yakitori", "karaage", "katsu", "nugget",
  "spezzatin", "stufato", "stufati", "brasat", "stracott", "ossobuc", "osso buco", "bollito misto", "stinco", "stinchi", "goulash", "gulasch",
  "bourguignon", "coq au vin",
  "stroganoff", "wellington", "peposo", "irish stew", "shepherd", "cottage pie", "hotpot", "cornish past", "toad in the hole", "cassoulet",
  "chili con", "chilli con", "carnitas", "barbacoa", "birria", "al pastor", "empanad", "feijoad", "jambalaya", "gumbo", "moussaka", "pastitsio",
  "kibbe", "lahmacun", "keema", "rogan josh", "vindaloo", "char siu", "bulgogi", "peking", "general tso", "gyoza", "wonton", "won ton",
  "potsticker", "pot sticker", "siu mai", "shumai", "xiao long", "dan dan", "pho", "ramen", "blanquette", "carbonar", "amatrician", "gricia",
  "norcina", "boscaiol", "meat:lasagn", "tortellin", "cappellett", "agnolott", "agnolin", "anolin", "marubin", "casoncell",
  "maultasch", "arancin", "suppli", "ascolan", "cordon bleu", "kiev", "lorraine", "blt", "club sandwich", "capricciosa", "pizza diavola",
  "pizza alla diavola", "hawaiian", "pepperoni", "casatiell",
  // Cured meats, offal, gelatine.
  "salame", "salamell", "salamin", "salum", "cold cut", "charcuterie", "affettati mist", "affettato mist", "crudo di parma", "san daniele",
  "serrano", "jamon", "iberic", "gammon", "culatell", "rigatino", "lonza", "lonzin", "arista", "porchett", "porcell", "cotechin", "zampon",
  "luganeg", "nduia", "spianata", "soppress", "ventricin", "finocchion", "ciauscol", "cacciator", "kielbas", "merguez", "chipolat", "bangers",
  "andouill", "boudin", "black pudding", "white pudding", "sanguinacc", "haggis", "pastrami", "corned", "jerky", "biltong", "sfilacci",
  "carpaccio", "pate", "foie gras", "terrine", "rillette", "liver", "fegat", "kidney", "rognon", "sweetbread", "animelle", "tripe", "trippa",
  "lampredott", "oxtail", "ox tongue", "beef tongue", "lingua salmistrat", "vaccinara", "offal", "frattagli", "coratell", "cervella",
  "nervett", "midollo", "bone marrow", "bone broth", "ciccioli", "crackling", "dripping", "suet", "tallow", "gelatin", "marshmallow", "aspic",
  "haribo", "gummy", "panna cotta", "pannacotta",
  // More regional, foreign and brand names.
  "bombett", "guanci", "guance", "fiorentina", "t bone", "porterhouse", "trotter", "musetto", "mocetta", "motzetta", "lardell", "slinzega",
  "brisaola", "fiocchetto", "strolghin", "culacc", "coppiett", "mazzafegat", "capicoll", "sopress", "sobrasad", "sobrassad", "salcicc",
  "cervellat", "luganic", "zampin", "gnumaredd", "torcinell", "allo spiedo", "suckling", "spam", "luncheon", "kassler", "leberkas", "jambon",
  "lomo", "salchich", "fuet", "morcill", "longaniza", "butifarra", "chistorr", "linguica", "cervelat", "saucisson", "saucisse", "magret",
  "poulet", "canard", "boeuf", "veau", "agneau", "lapin", "gigot", "fleisch", "schwein", "cerdo", "ternera", "cordero", "pavo", "conejo",
  "goat meat", "kid goat", "fowl", "grouse", "frog leg", "rane", "pecora", "puledr", "daino", "camoscio", "filet mignon", "roast dinner",
  "sunday roast", "pot roast", "mixed grill", "grigliata mist", "grigliata di carn", "slider", "sloppy joe", "reuben", "cobb", "wiener",
  "pigs", "scotch broth", "scotch egg", "mulligatawny", "cock a leekie", "adobo", "lechon", "sisig", "tocino", "kare kare", "lumpia", "bun bo",
  "bun cha", "banh mi", "larb", "rendang", "tonkotsu", "gyudon", "oyakodon", "katsudon", "nikujaga", "yakiniku", "sukiyaki", "galbi", "kalbi",
  "samgyeop", "paprikash", "cevap", "pljeskavic", "sarma", "bigos", "pelmeni", "khinkali", "shashlik", "koobideh", "adana", "iskender",
  "sucuk", "sujuk", "pastirma", "basturma", "ghormeh", "fesenjan", "fesenjoon", "mansaf", "nihari", "haleem", "seekh", "bobotie", "boerewors",
  "suya", "picadillo", "ropa vieja", "mofongo", "tamale", "pozole", "cochinit", "pibil", "chili dog", "anticucho", "milanesa", "choripan",
  "matambre", "vitel ton", "coxinha", "spag bol", "rissole", "stovies", "vincisgrass", "tagliere", "antipasto mist", "antipasto italian",
  "consomme", "demi glace", "jus", "gravy", "jello", "jell o", "jelly bab", "jelly bean", "wine gum", "gommos", "gummi", "full english",
  "english breakfast", "sartu",
  "benedict",
  "hamburger",
  "club", "cotica", "cotiche", "cotenn", "zampett",
  "spek", "mignon", "ossibuch", "fricasse", "cassoeula", "cassoela", "cassouela", "chasseur", "rollatin", "valdostan", "sugo alla genovese",
  "finanziera", "milza", "tetrazzin", "a la king", "scalopp", "muffuletta", "monte cristo", "big mac", "buffalo wing", "buffalo chicken",
];
const PORK = ["sal milano", 
  "pork", "maial", "suino", "suina", "suini", "ham", "prosciutt", "prosc", "salami", "salame", "salamell", "salamin", "salum", "bacon", "pancett",
  "guancial", "speck", "mortadell", "coppa", "capocoll", "lard", "lardo", "strutto", "sugna", "wurst", "wuerstel", "frankfurt", "hot dog",
  "hotdog", "corn dog", "pork rib", "spare rib", "sparerib", "ribs", "costin", "puntine", "spuntatur", "rosticcian", "rostincian", "sausage",
  "salsicc",
  "luganeg", "chorizo", "nduja", "nduia", "porchett", "porcell", "lonza", "lonzin", "arista", "cotechin", "zampon", "culatell", "rigatino",
  "crudo di parma", "san daniele", "serrano", "jamon", "iberic", "gammon", "pepperoni", "spianata", "soppress", "ventricin", "finocchion",
  "ciauscol", "kielbas", "chipolat", "bangers", "andouill", "boudin", "black pudding", "white pudding", "sanguinacc", "ciccioli", "crackling",
  "cold cut", "charcuterie", "affettati mist", "affettato mist",
  // Dishes and sweets usually made with pork or its gelatine.
  "carbonar", "amatrician", "gricia", "norcina", "boscaiol", "meat:ragu", "bolognes", "bolognais", "meat:lasagn", "tortellin", "cappellett", "polpett",
  "meatball", "arancin", "suppli", "ascolan", "casatiell", "cassoulet", "feijoad", "carnitas", "al pastor", "tonkatsu", "char siu", "gyoza",
  "wonton", "won ton", "potsticker", "pot sticker", "siu mai", "shumai", "xiao long", "dan dan", "ramen", "toad in the hole", "scotch egg",
  "cordon bleu", "saltimbocc", "lorraine", "croque", "blt", "capricciosa", "pizza diavola", "pizza alla diavola", "hawaiian", "gelatin",
  "marshmallow", "aspic", "haribo", "gummy", "panna cotta", "pannacotta",
  // More regional, foreign and brand names.
  "boar", "cinghial", "suckling", "pigs", "spam", "luncheon", "kassler", "leberkas", "schwein", "cerdo", "jambon", "lechon", "sisig", "tocino",
  "salchich", "fuet", "morcill", "longaniza", "butifarra", "chistorr", "linguica", "cervelat", "saucisson", "saucisse", "bombett", "guance",
  "guanci", "fiocchetto", "strolghin", "culacc", "coppiett", "mazzafegat", "capicoll", "sopress", "sobrasad", "sobrassad", "salcicc",
  "cervellat", "luganic", "zampin", "lardell", "tonkotsu", "katsudon", "mofongo", "pozole", "cochinit", "pibil", "tamale", "bigos", "sarma",
  "bun cha", "banh mi", "lumpia", "spag bol", "vincisgrass", "tagliere", "antipasto mist", "antipasto italian", "scratching", "chicharr",
  "cobb", "full english", "english breakfast", "choucroute", "haggis", "jello", "jell o", "jelly bab", "jelly bean", "wine gum", "gommos",
  "gummi",
  "benedict",
  "cotica", "cotiche", "cotenn", "zampett",
  "spek", "valdostan", "cassoeula", "cassoela", "cassouela", "muffuletta", "monte cristo",
];
const ALCOHOL = [
  "wine", "vino", "vini", "beer", "birra", "birre", "rum", "liqueur", "liquor", "alcol", "alcohol", "prosecco", "champagne", "spumante", "cava",
  "franciacorta", "marsala", "sherry", "madeira", "port", "vermouth", "vermut", "martini", "vin santo", "vinsanto", "vin brule", "mulled",
  "gluhwein", "sangria", "spritz", "aperol", "campari", "cider", "sidro", "mead", "vodka", "gin", "whisky", "whiskey", "bourbon", "tequila",
  "mezcal", "brandy", "cognac", "armagnac", "calvados", "grappa", "limoncell", "amaretto", "sambuca", "bailey", "kahlua",
  "cointreau", "triple sec", "curacao", "grand marnier", "maraschino", "alchermes", "absinthe", "pastis", "ouzo", "raki", "amaro", "sake",
  "mirin", "soju", "shaoxing", "lager", "ale", "stout", "pilsner", "pils", "ipa", "guinness", "radler", "shandy", "negroni", "mojito", "daiquiri",
  "margarita", "chianti", "barolo", "barbera", "nebbiolo", "lambrusco", "pinot", "chardonnay", "sauvignon", "merlot", "cabernet", "riesling",
  "vermentino", "moscato", "montepulciano", "primitivo", "amarone", "valpolicella", "brunello", "sangiovese", "syrah", "malbec", "rioja",
  "passito", "coq au vin", "bourguignon", "marinier", "tiramis", "zuppa inglese", "zabai", "zabagl", "baba", "eggnog", "advocaat",
  // More regional, foreign and brand names.
  "vin", "kirsch", "bellini", "nocino", "frangelico", "disaronno", "drambuie", "chartreuse", "jagermeister", "ratafia", "pernod", "genepi",
  "genepy", "mirto", "fernet", "cynar", "averna", "rhum", "boozy", "drunken", "ubriac", "trifle", "fondue", "christmas pudding",
  "black forest", "chablis", "sancerre", "bordeaux", "burgundy", "grenache", "tempranillo", "zinfandel", "gewurz", "montalcino", "soave",
  "gavi", "arneis", "aglianico", "negroamaro", "cannonau", "teroldego", "lagrein", "ribolla", "recioto", "sauternes", "cremant", "champagn",
  "trebbiano", "verdicchio", "falanghina", "nero d'avola", "barbaresco", "shiraz", "beaujolais", "alcopop",
  "vov",
  "flambe", "bordelaise", "beurre blanc", "chasseur", "irish coffee", "pina colada",
];

// Kosher beyond pork and shellfish: the other animals and fish that aren't, and
// dishes whose name means meat with dairy.
const NOT_KOSHER = [
  "rabbit", "conigl", "hare", "lepre", "horse", "puledr", "frog leg", "eel", "anguill", "unagi", "capiton", "catfish", "pesce gatto", "monkfish",
  "rospo", "pescatric", "shark", "squalo", "verdesca", "palomb", "smeriglio", "skate wing",
  "cheeseburger", "cheese burger", "cheesesteak", "philly", "patty melt", "reuben", "butter chicken", "chicken parm", "veal parm", "parmigiana di poll", "parmigiana di vitell",
  "pollo alla parmigian", "chicken alfredo", "chicken kiev", "tikka masala", "chicken korma", "stroganoff", "moussaka", "pastitsio",
  "cottage pie", "shepherd", "chilli cheese dog", "carne e formagg", "ham and cheese",
];

// Diet options: kosher is simplified to pork, shellfish and the names above (a
// pilot limit): meat and dairy listed as separate foods are not told apart.
const DIETS: Record<string, string[]> = {
  vegetarian: [...MEAT, ...ALLERGENS.fish, ...ALLERGENS.crustaceans, ...ALLERGENS.molluscs],
  vegan: [
    ...MEAT, ...ALLERGENS.fish, ...ALLERGENS.crustaceans, ...ALLERGENS.molluscs, ...ALLERGENS.milk, ...ALLERGENS.eggs,
    "isinglass", "honey", "miele", "propoli", "mead", "idromele", "beeswax", "royal jelly", "pappa reale",
  ],
  pescatarian: MEAT,
  halal: [...PORK, ...ALCOHOL],
  kosher: [...PORK, ...ALLERGENS.crustaceans, ...ALLERGENS.molluscs, ...NOT_KOSHER],
};

// Foods that hold a blocked word but are something else: butternut squash is
// not butter, coconut milk is not milk. For the word on the left, the phrases
// on the right don't count; the rest of the text still does ("coconut milk and
// butter"). A phrase may only be here if no reading of it holds the food: when
// in doubt, leave it out and let the food be blocked. How to write one:
// - It must be true for every list that uses the word. If it is only true for
//   one, that list writes the word with a label ("meat:burger": a veggie burger
//   is no meat, but gluten still blocks it).
// - It counts only where it starts a word, and is a stem ("mash a" would also
//   pass over "mash and gravy"): end it with a space to mean the whole word.
// - ^ in front: only at the start of a food name. $ behind: only at its end (a
//   size or weight may follow). "Pesche noci" are nectarines; "Yogurt pesca
//   noci" may well be walnuts.
export const NOT_THAT: Record<string, string[]> = {
  arrosto: ["patate arrosto", "verdure arrosto", "verdura arrosto", "zucca arrosto", "zucchine arrosto", "peperoni arrosto", "cavolfiore arrosto", "cavolfiori arrosto", "carote arrosto", "melanzane arrosto", "funghi arrosto", "finocchi arrosto", "pomodori arrosto", "pomodorini arrosto", "cipolle arrosto", "ceci arrosto", "castagne arrosto", "radicchio arrosto", "broccoli arrosto", "carciofi arrosto", "mais arrosto", "barbabietole arrosto", "asparagi arrosto", "porri arrosto", "pesce arrosto", "branzino arrosto", "orata arrosto", "salmone arrosto", "merluzzo arrosto", "tonno arrosto", "trota arrosto", "gamberi arrosto", "polpo arrosto", "patate novelle arrosto", "patate dolci arrosto"],
  arrosti: ["pomodori arrosti", "pomodorini arrosti", "peperoni arrosti", "ceci arrosti", "funghi arrosti", "finocchi arrosti", "carciofi arrosti", "cavolfiori arrosti", "broccoli arrosti", "porri arrosti", "gamberi arrosti"],
  butter: ["butternut", "^butter beans", "butterbean", "butterhead", "buttercup squash", "butterfly", "butterflied", "peanut butter", "cocoa butter"],
  burro: ["burro di arachid", "burro d'arachid", "burro di cacao"],
  milk: ["coconut milk", "oat milk", "soy milk", "soya milk", "almond milk", "rice milk"],
  latte: [
    "latte di cocco", "latte di mandorla", "^latte mandorla$", "latte di soia", "^latte soia$", "latte di riso", "latte di avena", "latte d'avena",
    "^latte avena$", "platter", "flatten",
  ],
  cream: ["coconut cream", "cream of coconut", "creamed coconut", "cream of tartar"],
  curd: ["bean curd", "soy curd"],
  lassi: ["classi", "glassi"],
  gelato: ["surgelat", "congelat", "decongelat", "scongelat"],
  gelati: ["surgelat", "congelat", "decongelat", "scongelat", "gelatin"],
  semola: ["zucchero semolat"],
  tamari: ["tamarin", "tamarill"],
  grana: ["melagran", "melogran", "pomegranat", "granat"],
  "milk:pizza": ["^pizza dough$", "^pizza base$", "^base pizza$", "^pasta pizza$", "^impasto pizza$", "^pasta per pizza$", "^impasto per pizza$"],
  bocconcin: ["bocconcini di poll", "bocconcini di tacchin", "bocconcini di vitell", "bocconcini di manzo"],
  pasta: ["patate a pasta gialla", "patate a pasta bianca"],
  bread: ["breadfruit"],
  pastina: ["pastinac"],
  schiaccia: ["patate schiacciat", "patata schiacciat", "patate novelle schiacciat"],
  suppli: ["supplie", "supplic"],
  grano: ["melogran", "melagran", "granoturco", "grano turco"],
  "flour:pudding": ["^rice pudding"],
  dadi: ["zucca a dadi"],
  cornett: ["^cornetti verdi$"],
  milanese: ["risotto alla milanese"],
  filo: ["filo d'olio", "filo di olio"],
  baba: ["baba gan", "baba ghan"],
  manti: ["romanti", "semanti", "diamanti", "amanti", "mantis"],
  batter: ["battery", "batteria"],
  conch: ["conchigliett", "conchiglion", "conchiglie rigate"],
  scallop: ["scalloped", "scallopin"],
  oyster: ["oyster mushroom"],
  chestnut: ["water chestnut", "chestnut mushrooms"],
  noce: ["^pesca noce$", "^pesche noce$", "noce moscata", "noce di cocco", "noce di vitell", "noce di manzo", "noce di prosciutt", "noce di burro"],
  noci: ["^pesche noci$", "noci moscate", "noci di cocco"],
  nocciol: ["denocciolat", "snocciolat"],
  pignon: ["champignon"],
  orata: ["dorata", "colorata", "decorata", "elaborata", "evaporata", "perforata", "incorporata"],
  orate: ["dorate", "colorate", "decorate", "elaborate", "evaporate", "perforate", "incorporate", "corporate", "commemorate"],
  sarde: ["sardegna"],
  alici: ["calici", "salici"],
  carpa: ["carpacc"],
  carpe: ["carpenter"],
  brill: ["brillian", "brillant"],
  "di mare": ["asparagi di mare", "asparago di mare", "finocchio di mare", "finocchi di mare", "sale di mare"],
  raisin: ["raising", "braising"],
  inari: ["culinari", "ordinari", "originari", "straordinari"],
  astici: ["elastici", "fantastici"],
  averna: ["taverna"],
  currant: ["blackcurrant", "redcurrant", "whitecurrant", "black currant", "red currant", "white currant"],
  lamb: ["lamb's lettuce", "lambs lettuce", "lambs' lettuce"],
  steak: [
    "beefsteak tomato", "tuna steak", "salmon steak", "swordfish steak", "cod steak", "hake steak", "halibut steak", "fish steak", "tofu steaks",
    "cauliflower steaks",
  ],
  loin: ["cod loin", "tuna loin", "salmon loin", "haddock loin", "hake loin", "swordfish loin"],
  carpaccio: [
    "carpaccio di tonno", "carpaccio di salmon", "carpaccio di polpo", "carpaccio di pesce", "carpaccio di spada", "carpaccio di zucchin",
    "carpaccio di barbabietol", "carpaccio di fungh", "carpaccio di finocch",
  ],
  "meat:burger": [
    "^burger bun$", "^burger buns$", "veggie burger", "vegan burger", "vegetarian burger", "plant burger", "lentil burger", "chickpea burger", "tofu burger",
    "fish burger", "salmon burger", "burger vegetal", "burger vegan", "burger soia", "burger di soia", "burger di verdur", "burger di cec",
    "burger di lenticch", "burger di legum", "burger di salmon", "burger di pesce", "burger di tonno",
  ],
  "meat:ragu": ["ragu di lenticchi", "ragu di verdur", "ragu di soia", "ragu vegetal", "lentil ragu"],
  spiedin: ["spiedini di verdur", "spiedini di gamber", "spiedini di pesce", "spiedini di tofu", "spiedini di frutt", "spiedini di calamar"],
  "meat:lasagn": [
    "lasagne sheet", "lasagna sheet", "vegetable lasagn", "veggie lasagn", "vegetarian lasagn", "vegan lasagn", "lasagne vegetarian",
    "lasagne alle verdur",
  ],
  capon: ["caponat"],
  tripe: ["stripe"],
  cantal: ["cantaloup", "cantalup"],
  serrano: ["serrano chil"],
  pigeon: ["pigeon peas"],
  katsu: ["katsuobushi"],
  moscato: ["uva moscat"],
  sake: ["sake of "],
  angus: ["langust"],
  puccia: ["cappuccia"],
  sole: ["al sole", "del sole"],
  nuts: ["pine nuts", "brazil nuts", "cashew nuts", "pecan nuts", "macadamia nuts", "tree nuts"],
  pollo: ["cipollott", "pollock"],
  polli: ["cipollin"],
  luccio: ["castelluccio"],
  lucci: ["castellucci"],
  gallina: ["gallinacc"],
  galline: ["gallinell"],
  coscia: ["pere coscia", "pera coscia"],
  goose: ["gooseberr"],
  horse: ["horseradish", "horse radish"],
  quail: ["quail egg", "quail's egg", "quails' egg", "quails egg"],
  arista: ["barista", "baristi"],
  alette: ["galette", "palette"],
  trita: ["aglio tritat", "cipolla tritat", "cipolle tritat", "prezzemolo tritat", "basilico tritat"],
  speck: ["speckled"],
  kidney: ["kidney bean"],
  liver: ["sliver", "deliver"],
  pate: ["pate di oliv", "pate d'oliv", "pate oliv", "pate di fungh", "pate di pomodor", "pate di carciof", "pate vegetal", "olive pate"],
  liquor: ["liquorice"],
  sformat: ["trasformat", "transformat"],
  frosting: ["defrosting"],
  anellin: ["canellin"],
  "fish pie": ["fish piec"],
  gallette: ["gallette di riso", "gallette riso", "gallette di mais", "gallette mais"],
  // Cooking verbs, only where they open a step.
  crumble: ["crumbled", "^crumble the ", "^crumble in the ", "^crumble over the "],
  mash: ["^mash the ", "and mash the "],
  wrap: ["^wrap the ", "^wrap each "],
  char: ["^char the "],
  "stir fry": ["^stir fry the "],
  amaro: ["cacao amaro", "cioccolato amaro", "calamar"],
  honey: ["honeydew"],
};

export type Blocklist = string[];

// The groups the person can add or remove in chat, by key.
export const ALLERGEN_KEYS = Object.keys(ALLERGENS);
export const DIET_KEYS = Object.keys(DIETS);
export const ALLERGEN_LABEL: Record<string, string> = {
  gluten: "gluten", eggs: "eggs", fish: "fish", crustaceans: "crustaceans (shellfish)", peanuts: "peanuts",
  tree_nuts: "tree nuts", soy: "soy", milk: "milk or lactose", sesame: "sesame", celery: "celery", mustard: "mustard",
  sulphites: "sulphites", lupin: "lupin", molluscs: "molluscs",
};

// A ticked form option ("Milk or lactose") or a key added in chat ("milk").
export function allergenKey(ticked: string): string | null {
  const t = ticked.toLowerCase().trim();
  return ALLERGY_OPTIONS[t] ?? (ALLERGENS[t] ? t : null);
}

export const allergenWords = (key: string): string[] => ALLERGENS[key] ?? [];
export const dietWords = (key: string): string[] => DIETS[key] ?? [];

// An allergy typed as food instead of ticked ("nuts", "gluten", "egg allergy") gets the same
// strict list as the tick. "Milk", "eggs" or "fish" alone can be a plain dislike; with a word
// like allergy they count as the allergy.
const ALLERGY_WORD = /\ball?[eé]rg\w*|\bintoll?eran\w*|\bco?eliac\w*|\bcel[ií]ac\w*/;
const TYPED_ALLERGY: [RegExp, string[], boolean][] = [
  [/\b(?:tree )?nuts?\b|\bfrutta secca\b|\bfrutta a guscio\b|\bfrutos secos\b|\bnueces\b/, ["tree_nuts", "peanuts"], true],
  [/\b(?:wal|hazel|pea|chest|cashew |pine |brazil |macadamia |pecan )nuts?\b|\bnoc[ei]\b|\bnocciol\w*|\bmandorl\w*|\balmonds?\b|\balmendras?\b|\bavellanas?\b|\bcashews?\b|\banacardi?\w*|\bpistac\w*|\bpecans?\b/, ["tree_nuts"], false],
  [/\bpeanuts?\b|\bground ?nuts?\b|\barachidi\b|\bcacahuetes?\b|\bman[ií](?![\p{L}])/u, ["peanuts"], true],
  [/\bgluten(?:[- ]free)?\b|\bglutine\b|\bwheat\b|\bfrumento\b|\btrigo\b|\bco?eliac\w*|\bcel[ií]ac\w*/, ["gluten"], true],
  [/\blactose\b|\blattosio\b|\blactosa\b|\bdairy(?: products?)?\b|\blatticini\b|\bl[aá]cteos\b/, ["milk"], true],
  [/\bmilk\b|\blatte\b|\bleche\b|\bcheeses?\b|\bformaggi\w*|\bqueso\b|\bbutter\b/, ["milk"], false],
  [/\beggs?\b|\buov[ao]\b|\bhuevos?\b/, ["eggs"], false],
  [/\bsesame\b|\bsesamo\b|\bs[eé]samo\b/, ["sesame"], true],
  [/\bsoya?\b|\bsoia\b|\bsoja\b/, ["soy"], true],
  [/\bshellfish\b|\bcrustaceans?\b|\bcrostacei\b|\bcrust[aá]ceos\b|\bseafood\b|\bmariscos?\b|\bfrutti di mare\b|\bmollus[ck]s?\b|\bmolluschi\b|\bmoluscos\b/, ["crustaceans", "molluscs"], true],
  [/\bprawns?\b|\bshrimps?\b|\bgamber\w*|\bgambas?\b|\bcrabs?\b|\blobsters?\b/, ["crustaceans"], false],
  [/\bmussels?\b|\bclams?\b|\boysters?\b|\bsquid\b|\boctopus\b|\bcozze\b|\bvongole\b/, ["molluscs"], false],
  [/\bfish\b|\bpesce\b|\bpescado\b/, ["fish"], false],
  [/\bcelery\b|\bsedano\b|\bapio\b/, ["celery"], false], [/\bmustard\b|\bsenape\b|\bmostaza\b/, ["mustard"], false],
  [/\bsul(?:ph|f)it\w*|\bsolfiti\b/, ["sulphites"], true], [/\blupins?\b|\blupini\b/, ["lupin"], true],
];
export function typedAllergies(saved: string): string[] {
  const out = new Set<string>();
  let list = false; // "allergic to eggs, milk and nuts": the foods after the first count too
  for (const part of saved.toLowerCase().split(/,|;|\n|&|\band\b|\s[ey]\s/).map((w) => w.trim())) {
    if (!part || part.startsWith("type:")) continue;
    if (/\ball?[eé]rgic\w* (?:to|a)\b/.test(part)) list = true;
    const said = list || ALLERGY_WORD.test(part);
    // Without a word like allergy, only the bare name counts: "soy sauce" is a dislike of soy sauce.
    const bare = part.replace(/\(.*?\)/g, " ").replace(/^(?:i )?(?:hate |dislike |no |any |all |don['’]?t (?:eat |like )|can['’]?t (?:eat |have ))+/, "").replace(/[.!]+$/, "").trim();
    for (const [re, keys, alone] of TYPED_ALLERGY) {
      if (said ? re.test(part) : alone && re.exec(bare)?.[0].length === bare.length) for (const k of keys) out.add(k);
    }
  }
  return [...out];
}
// The allergens whose food is named in a text, whatever is said about it.
export const allergensIn = (text: string): string[] => [...new Set(TYPED_ALLERGY.flatMap(([re, keys]) => re.test(text.toLowerCase()) ? keys : []))];
// "severe strawberry allergy", "allergia alle fragole": the food itself is what's blocked.
export const withoutAllergyWords = (saved: string) => saved
  .replace(/\(.*?\)/g, " ").replace(/\b(?:severe|serious|mild|strong|grave|forte)\b(?=[^,;]*(?:ll?[eé]rg|intoll?eran))/gi, " ")
  .replace(/(?:\b(?:i['’]?m|i am|sono|soy)\s+)?(?:\ball?[eé]rg\w*|\bintoll?eran\w*)(?:\s+(?:to|a la|a las|a los|al|ai|agli|alle|alla|allo|all['’]|a)\b)?/gi, " ").replace(/ +/g, " ");

// Everything this person must not be offered, as lower-case words.
export async function blocklist(participantId: string): Promise<Blocklist> {
  const [s] = await sql`
    select consent_allergy, allergies, consent_diet, diet_pattern, dislikes
    from signups where participant_id = ${participantId}`;
  if (!s) return [];
  const words: string[] = [];

  if (s.consent_allergy) {
    const ticked: string[] = JSON.parse((await decrypt(s.allergies)) ?? "[]");
    for (const t of ticked) words.push(...(ALLERGENS[allergenKey(t) ?? ""] ?? []));
  }
  if (s.consent_diet) {
    const ticked: string[] = JSON.parse((await decrypt(s.diet_pattern)) ?? "[]");
    for (const t of ticked) words.push(...(DIETS[t.toLowerCase()] ?? []));
  }
  // "Other" answers, already turned into ingredients at sign-up.
  const typed = await exclusionsList(participantId);
  // Dislikes stay in code too: split into phrases, never sent to the AI.
  const dislikes = (await decrypt(s.dislikes)) ?? "";
  // Typed words count with and without their accents ("jalapeño", "jalapeno").
  words.push(...typed, ...typed.map(plain));
  // Foods told to Pronto in the chat get their other names too, as typed dislikes do: "red bell
  // peppers" also means a "Pepper Skillet" (Martin, 28 Dec). This only ever adds words.
  words.push(...typed.flatMap((w) => dislikeWords(w)));
  // Types of food (type:fish) and typed foods with their other names (dislikes.ts, 24 Dec).
  words.push(...dislikeWords(withoutAllergyWords(dislikes)));
  for (const k of typedAllergies(dislikes)) words.push(...(ALLERGENS[k] ?? []));

  return [...new Set(words.map((w) => w.toLowerCase().trim()).filter(Boolean))];
}

// "A little spice is fine": spicy dishes stay possible but come up less (dislikes.ts).
export async function littleHeat(participantId: string): Promise<boolean> {
  const [s] = await sql`select dislikes from signups where participant_id = ${participantId}`;
  return likesLittleHeat((await decrypt(s?.dislikes)) ?? "");
}

// Text as the filter reads it: lower case, accents off ("Gruyère" is "gruyere"),
// "stir-fry" and "sea_bass" as two words. Line breaks and " - " stay, so foods
// in a list are never joined into one name.
const plain = (text: string): string =>
  text.toLowerCase().replace(/ß/g, "ss").replace(/ø/g, "o").replace(/æ/g, "ae").replace(/œ/g, "oe").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[’‘`´]/g, "'").replace(/(?<=\S)[-_‐‑–](?=\S)/g, " ").replace(/[^\S\n]+/g, " ");

// Receipts shorten words: "SPAGH.N5", "FETTE BISCOT.", "FILETTI MERLU". A cut word
// is one of 4 letters or more, in capitals or before a full stop (in a short text:
// recipe steps end in full stops too), or 3 letters with both ("DAD.VEG"). It is
// blocked if a word on the list begins with it, except for the finished words here,
// which only look cut ("PORRI", leeks, begins porridge). Checked on every receipt
// line and food name in the repository.
const FINISHED = new Set(`
  acq acqua agli alba alle altra aran aranc aver baby ban barba bell bia bian bianca bianche bianco bio blue bologna bosc bott brown buca caffe
  campane capo casa cassa cav cec cet cetrioli chard cherry chest chia cil con cook core corn corta costa cotta crema cub dolce done dop erba ess
  fag fatto fili fill fin fino finoc finocch finocchi finocchio fior fiore fra fre free fres fritte from fruit gala gate ginger gran gre ground
  king lady lam lamp latte lava lavare lim limo limon live long longan made martin mel melon menta mille mir monte most nat need ner noci occhi
  orecchie page palm panetto paprika parma part pasqua paste pat pep pepe peper pepper per pesca pez pezzo picc pick pine plate plum pom porr
  porri pre primi primo prot protein punti qua rad radi rame rare riccio ris riso roast rock ros rose rosti sacco sale salt sand semi short snap
  some sott sottile sour spezzati spi spin spina steam stelle sugar sweet tagli taglia taglio tell test tra vaccina ver verd verde verdi vine well
  white whole yellow zuc zucc
`.trim().split(/\s+/));
type Token = { word: string; cut: boolean };
// Recipes are long and in ordinary sentences: a quick look first keeps them fast.
const mayBeCut = (text: string) => /\p{Lu}{4}|\p{Lu}{3}\.|\p{L}{4}\.\S/u.test(text) || (text.length < 120 && /\p{L}{4}\./u.test(text));
function tokens(text: string): Token[] {
  const short = text.length < 120 && text.trim().split(/\s+/).length <= 12;
  return [...text.normalize("NFC").matchAll(/\p{L}+(\.(?=(\S?)))?/gu)].map((m) => {
    const letters = m[1] ? m[0].slice(0, -1) : m[0];
    const word = plain(letters);
    const stopped = !!m[1] && (short || /[\p{L}\p{N}]/u.test(m[2] ?? ""));
    const capitals = letters === letters.toUpperCase();
    return { word, cut: (word.length >= 4 ? stopped || capitals : word.length === 3 && !!m[1] && capitals) && !FINISHED.has(word) };
  });
}

// Each word made ready once per list, and dropped with the list (it can hold typed
// words). Short words (4 letters or fewer) match whole, with an optional s.
type Matcher = { accented: boolean; word: string; parts: string[]; whole: RegExp | null; not: RegExp | null };
const ready = new WeakMap<Blocklist, { n: number; strict: Matcher[]; dislikes: string[] }>();
const escape = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const NAME_START = "(?<=^\\s*|[;,.:|(\\n]\\s*)";
const NAME_END = "(?=\\s*(?:$|[;,.:|)\\n\\d]|(?:al )?kg\\b))";
const phrase = (p: string) =>
  (p.startsWith("^") ? NAME_START : "(?<!\\p{L})") + escape(p.replace(/^\^|\$$/g, "")) + (p.endsWith("$") ? NAME_END : "");
function matcher(w: string): Matcher {
  const except = Object.hasOwn(NOT_THAT, w) ? NOT_THAT[w] : null;
  const written = (except && w.includes(":") ? w.slice(w.indexOf(":") + 1) : w).toLowerCase().normalize("NFC");
  // A word written with an accent is matched as written: "purè" is mashed potato, "pure" isn't.
  const accented = /[à-ÿ]/.test(written);
  const word = accented ? written : plain(written);
  return {
    accented, word, parts: accented ? [] : word.trim().split(" "),
    whole: word.length <= 4 ? new RegExp(`(?<!\\p{L})${escape(word)}s?(?!\\p{L})`, "u") : null,
    not: except ? new RegExp(except.map(phrase).join("|"), "gu") : null,
  };
}
// "ALBICOC. SECCHE" for "albicocche secche": each part in turn, at least one of them cut.
const startsCut = (list: Token[], m: Matcher): boolean =>
  m.parts.length > 0 && list.some((_, i) => {
    let cut = false;
    return m.parts.every((part, n) => {
      const t = list[i + n];
      if (!t) return false;
      if (t.word === part || (n === m.parts.length - 1 && part.length > 4 && t.word.startsWith(part))) return true;
      return t.cut && part.startsWith(t.word) && (cut = true);
    }) && cut;
  });

// True if the text names something on the blocklist. Short words (4
// letters or fewer) must match as whole words, so "ham" blocks "ham" and
// "hams" but not "champagne"; longer words match anywhere. Accents don't
// matter, shortened receipt words count, and the phrases in NOT_THAT are
// passed over. Words marked "~" are dislikes, matched by dislikes.ts (olives, not
// olive oil). Join separate foods with " ; ", so they never read as one.
export function isBlocked(text: string, words: Blocklist): boolean {
  const asWritten = ` ${text.toLowerCase().normalize("NFC")} `;
  let list = ready.get(words);
  if (list?.n !== words.length) ready.set(words, list = { n: words.length, strict: words.filter((w) => !w.startsWith("~")).map(matcher), dislikes: words.filter((w) => w.startsWith("~")) });
  if (list!.dislikes.length && blockedByAny(text.normalize("NFC"), list!.dislikes)) return true;
  if (!list!.strict.length) return false;
  const read = ` ${plain(text)} `;
  const cut = mayBeCut(text) ? tokens(text) : [];
  const hasCut = cut.some((t) => t.cut);
  return list!.strict.some((m) => {
    if (hasCut && startsCut(cut, m)) return true;
    const t = m.accented ? asWritten : read;
    if (!t.includes(m.word)) return false;
    const left = m.not ? t.replace(m.not, "|") : t;
    return m.whole ? m.whole.test(left) : left.includes(m.word);
  });
}
