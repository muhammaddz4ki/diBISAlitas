// Label resmi 150 kelas ADE20K (untuk DINOv2 Semantic Segmentation) & 1000 kelas ImageNet (untuk DINOv2 Linear Classifier).
export const ADE20K_LABELS_ID: string[] = ["dinding", "gedung", "langit", "lantai", "pohon", "langit-langit", "jalan", "kasur", "jendela", "rumput", "lemari", "trotoar", "orang", "tanah", "pintu", "meja", "gunung", "tanaman", "tirai", "kursi", "mobil", "air", "lukisan", "sofa", "rak", "rumah", "laut", "cermin", "karpet", "lapangan", "kursi santai", "tempat duduk", "pagar", "meja kerja", "batu", "lemari pakaian", "lampu", "bak mandi", "pegangan tangga", "bantal kursi", "alas tiang", "kotak", "pilar tiang", "papan tanda", "laci", "meja kasir", "pasir", "wastafel", "gedung tinggi", "perapian", "kulkas", "tribun", "jalur setapak", "tangga", "landasan", "lemari kaca", "meja biliar", "bantal", "pintu kasa", "tangga", "sungai", "jembatan", "rak buku", "tirai jendela", "meja tamu", "toilet", "bunga", "buku", "bukit", "bangku", "meja dapur", "kompor", "pohon palem", "meja dapur", "komputer", "kursi putar", "perahu", "meja bar", "mesin gim", "gubuk", "bus", "handuk", "lampu", "truk", "menara", "lampu gantung", "kanopi", "tiang lampu", "stan", "televisi", "pesawat", "jalan tanah", "pakaian", "tiang", "tanah", "pegangan tangga", "eskalator", "bangku kecil", "botol", "lemari makan", "poster", "panggung", "mobil van", "kapal", "air mancur", "ban berjalan", "kanopi", "mesin cuci", "mainan", "kolam renang", "bangku", "tong", "keranjang", "air terjun", "tenda", "tas", "sepeda motor", "buaian", "oven", "bola", "makanan", "undakan", "tangki", "papan toko", "microwave", "pot", "hewan", "sepeda", "danau", "mesin cuci piring", "layar", "selimut", "patung", "tudung", "lampu dinding", "vas bunga", "lampu lalu lintas", "nampan", "tempat sampah", "kipas angin", "dermaga", "layar monitor", "piring", "monitor", "papan pengumuman", "pancuran", "pemanas", "gelas kaca", "jam", "bendera"];

export const ADE20K_LABELS_EN: string[] = [
  "wall", "building", "sky", "floor", "tree", "ceiling", "road", "bed", "window", "grass",
  "cabinet", "sidewalk", "person", "ground", "door", "table", "mountain", "plant", "curtain", "chair",
  "car", "water", "painting", "sofa", "shelf", "house", "sea", "mirror", "rug", "field",
  "armchair", "seat", "fence", "desk", "rock", "wardrobe", "lamp", "bathtub", "railing", "cushion",
  "pedestal", "box", "pillar", "signboard", "chest of drawers", "counter", "sand", "sink", "skyscraper", "fireplace",
  "refrigerator", "grandstand", "path", "stairs", "runway", "case", "pool table", "pillow", "screen door", "stairway",
  "river", "bridge", "bookcase", "blind", "coffee table", "toilet", "flower", "book", "hill", "bench",
  "countertop", "stove", "palm tree", "kitchen island", "computer", "swivel chair", "boat", "bar", "arcade machine", "hovel",
  "bus", "towel", "light", "truck", "tower", "chandelier", "awning", "streetlight", "booth", "television",
  "airplane", "dirt track", "clothes", "pole", "soil", "bannister", "escalator", "ottoman", "bottle", "buffet",
  "poster", "stage", "van", "ship", "fountain", "conveyor belt", "canopy", "washer", "plaything", "swimming pool",
  "stool", "barrel", "basket", "waterfall", "tent", "bag", "motorbike", "cradle", "oven", "ball",
  "food", "step", "tank", "trade name", "microwave", "pot", "animal", "bicycle", "lake", "dishwasher",
  "screen", "blanket", "sculpture", "hood", "sconce", "vase", "traffic light", "tray", "trash can", "fan",
  "pier", "crt screen", "plate", "monitor", "bulletin board", "shower", "radiator", "glass", "clock", "flag",
];

const IMAGENET_ID_TO_EN: Record<string, string> = {
  "tempat sampah": "trash can",
  "tas ransel": "backpack",
  kursi: "chair",
  botol: "bottle",
  sepeda: "bicycle",
  "rak buku": "bookcase",
  kardus: "carton",
  ponsel: "phone",
  cangkir: "cup",
  tongkat: "stick",
  "meja kerja": "desk",
  komputer: "computer",
  "jam tangan": "watch",
  "meja makan": "dining table",
  "kipas angin": "fan",
  "kursi lipat": "folding chair",
  helm: "helmet",
  kasur: "bed",
  "mesin kopi": "coffee maker",
  pengering: "hair dryer",
  sepatu: "shoe",
  "sepeda motor": "motorbike",
  kemasan: "package",
  tisu: "tissue",
  "bangku taman": "park bench",
  "meteran parkir": "parking meter",
  "botol kecil": "pill bottle",
  bantal: "pillow",
  "kantong plastik": "plastic bag",
  "botol minuman": "bottle",
  "pot tanaman": "flowerpot",
  kulkas: "refrigerator",
  "kursi goyang": "rocking chair",
  layar: "screen",
  "keranjang belanja": "shopping basket",
  "troli belanja": "shopping cart",
  "pintu geser": "sliding door",
  kacamata: "glasses",
  "kacamata hitam": "sunglasses",
  televisi: "television",
  pemanggang: "toaster",
  "pintu putar": "turnstile",
  payung: "umbrella",
  "vas bunga": "vase",
  "jam dinding": "wall clock",
  dompet: "wallet",
  wastafel: "sink",
  "botol air": "water bottle",
  teko: "teapot",
  "layar web": "screen",
  "rambu jalan": "street sign",
  "lampu lalu lintas": "traffic light",
  buku: "book",
  gelas: "glass",
  jam: "clock",
};

export function translateImageNetLabelToEn(label: string): string {
  return IMAGENET_ID_TO_EN[label] ?? label;
}

// Kelas permukaan/latar yang diabaikan saat memilih nama objek halangan utama (kecuali dinding dekat)
export const ADE20K_PASSABLE_IDS = new Set<number>([
  2,  // langit
  3,  // lantai
  5,  // langit-langit
  6,  // jalan
  9,  // rumput
  11, // trotoar
  13, // tanah
  28, // karpet
  29, // lapangan
  46, // pasir
  52, // jalur setapak
  91, // jalan tanah
  94, // tanah
]);

export const IMAGENET_LABELS_ID: string[] = ["tench", "goldfish", "great white shark", "tiger shark", "hammerhead", "electric ray", "stingray", "cock", "hen", "ostrich", "brambling", "goldfinch", "house finch", "junco", "indigo bunting", "robin", "bulbul", "jay", "magpie", "chickadee", "water ouzel", "kite", "bald eagle", "vulture", "great grey owl", "European fire salamander", "common newt", "eft", "spotted salamander", "axolotl", "bullfrog", "tree frog", "tailed frog", "loggerhead", "leatherback turtle", "mud turtle", "terrapin", "box turtle", "banded gecko", "common iguana", "American chameleon", "whiptail", "agama", "frilled lizard", "alligator lizard", "Gila monster", "green lizard", "African chameleon", "Komodo dragon", "African crocodile", "American alligator", "triceratops", "thunder snake", "ringneck snake", "hognose snake", "green snake", "king snake", "garter snake", "water snake", "vine snake", "night snake", "boa constrictor", "rock python", "Indian cobra", "green mamba", "sea snake", "horned viper", "diamondback", "sidewinder", "trilobite", "harvestman", "scorpion", "black and gold garden spider", "barn spider", "garden spider", "black widow", "tarantula", "wolf spider", "tick", "centipede", "black grouse", "ptarmigan", "ruffed grouse", "prairie chicken", "peacock", "quail", "partridge", "African grey", "macaw", "sulphur-crested cockatoo", "lorikeet", "coucal", "bee eater", "hornbill", "hummingbird", "jacamar", "toucan", "drake", "red-breasted merganser", "goose", "black swan", "tusker", "echidna", "platypus", "wallaby", "koala", "wombat", "jellyfish", "sea anemone", "brain coral", "flatworm", "nematode", "conch", "snail", "slug", "sea slug", "chiton", "chambered nautilus", "Dungeness crab", "rock crab", "fiddler crab", "king crab", "American lobster", "spiny lobster", "crayfish", "hermit crab", "isopod", "white stork", "black stork", "spoonbill", "flamingo", "little blue heron", "American egret", "bittern", "crane", "limpkin", "European gallinule", "American coot", "bustard", "ruddy turnstone", "red-backed sandpiper", "redshank", "dowitcher", "oystercatcher", "pelican", "king penguin", "albatross", "grey whale", "killer whale", "dugong", "sea lion", "Chihuahua", "Japanese spaniel", "Maltese dog", "Pekinese", "Shih-Tzu", "Blenheim spaniel", "papillon", "toy terrier", "Rhodesian ridgeback", "Afghan hound", "basset", "beagle", "bloodhound", "bluetick", "black-and-tan coonhound", "Walker hound", "English foxhound", "redbone", "borzoi", "Irish wolfhound", "Italian greyhound", "whippet", "Ibizan hound", "Norwegian elkhound", "otterhound", "Saluki", "Scottish deerhound", "Weimaraner", "Staffordshire bullterrier", "American Staffordshire terrier", "Bedlington terrier", "Border terrier", "Kerry blue terrier", "Irish terrier", "Norfolk terrier", "Norwich terrier", "Yorkshire terrier", "wire-haired fox terrier", "Lakeland terrier", "Sealyham terrier", "Airedale", "cairn", "Australian terrier", "Dandie Dinmont", "Boston bull", "miniature schnauzer", "giant schnauzer", "standard schnauzer", "Scotch terrier", "Tibetan terrier", "silky terrier", "soft-coated wheaten terrier", "West Highland white terrier", "Lhasa", "flat-coated retriever", "curly-coated retriever", "golden retriever", "Labrador retriever", "Chesapeake Bay retriever", "German short-haired pointer", "vizsla", "English setter", "Irish setter", "Gordon setter", "Brittany spaniel", "clumber", "English springer", "Welsh springer spaniel", "cocker spaniel", "Sussex spaniel", "Irish water spaniel", "kuvasz", "schipperke", "groenendael", "malinois", "briard", "kelpie", "komondor", "Old English sheepdog", "Shetland sheepdog", "collie", "Border collie", "Bouvier des Flandres", "Rottweiler", "German shepherd", "Doberman", "miniature pinscher", "Greater Swiss Mountain dog", "Bernese mountain dog", "Appenzeller", "EntleBucher", "boxer", "bull mastiff", "Tibetan mastiff", "French bulldog", "Great Dane", "Saint Bernard", "Eskimo dog", "malamute", "Siberian husky", "dalmatian", "affenpinscher", "basenji", "pug", "Leonberg", "Newfoundland", "Great Pyrenees", "Samoyed", "Pomeranian", "chow", "keeshond", "Brabancon griffon", "Pembroke", "Cardigan", "toy poodle", "miniature poodle", "standard poodle", "Mexican hairless", "timber wolf", "white wolf", "red wolf", "coyote", "dingo", "dhole", "African hunting dog", "hyena", "red fox", "kit fox", "Arctic fox", "grey fox", "tabby", "tiger cat", "Persian cat", "Siamese cat", "Egyptian cat", "cougar", "lynx", "leopard", "snow leopard", "jaguar", "lion", "tiger", "cheetah", "brown bear", "American black bear", "ice bear", "sloth bear", "mongoose", "meerkat", "tiger beetle", "ladybug", "ground beetle", "long-horned beetle", "leaf beetle", "dung beetle", "rhinoceros beetle", "weevil", "fly", "bee", "ant", "grasshopper", "cricket", "walking stick", "cockroach", "mantis", "cicada", "leafhopper", "lacewing", "dragonfly", "damselfly", "admiral", "ringlet", "monarch", "cabbage butterfly", "sulphur butterfly", "lycaenid", "starfish", "sea urchin", "sea cucumber", "wood rabbit", "hare", "Angora", "hamster", "porcupine", "fox squirrel", "marmot", "beaver", "guinea pig", "sorrel", "zebra", "hog", "wild boar", "warthog", "hippopotamus", "ox", "water buffalo", "bison", "ram", "bighorn", "ibex", "hartebeest", "impala", "gazelle", "Arabian camel", "llama", "weasel", "mink", "polecat", "black-footed ferret", "otter", "skunk", "badger", "armadillo", "three-toed sloth", "orangutan", "gorilla", "chimpanzee", "gibbon", "siamang", "guenon", "patas", "baboon", "macaque", "langur", "colobus", "proboscis monkey", "marmoset", "capuchin", "howler monkey", "titi", "spider monkey", "squirrel monkey", "Madagascar cat", "indri", "Indian elephant", "African elephant", "lesser panda", "giant panda", "barracouta", "eel", "coho", "rock beauty", "anemone fish", "sturgeon", "gar", "lionfish", "puffer", "abacus", "abaya", "academic gown", "accordion", "acoustic guitar", "aircraft carrier", "airliner", "airship", "altar", "ambulance", "amphibian", "jam", "apiary", "apron", "tempat sampah", "assault rifle", "tas ransel", "bakery", "balance beam", "balloon", "ballpoint", "Band Aid", "banjo", "bannister", "barbell", "kursi", "barbershop", "barn", "barometer", "barrel", "barrow", "baseball", "basketball", "bassinet", "bassoon", "bathing cap", "bath towel", "bathtub", "beach wagon", "beacon", "beaker", "bearskin", "botol", "beer glass", "bell cote", "bib", "sepeda", "bikini", "binder", "binoculars", "birdhouse", "boathouse", "bobsled", "bolo tie", "bonnet", "rak buku", "bookshop", "bottlecap", "bow", "bow tie", "brass", "brassiere", "breakwater", "breastplate", "broom", "bucket", "buckle", "bulletproof vest", "bullet train", "butcher shop", "cab", "caldron", "candle", "cannon", "canoe", "can opener", "cardigan", "car mirror", "carousel", "carpenter's kit", "kardus", "car wheel", "cash machine", "cassette", "cassette player", "castle", "catamaran", "CD player", "cello", "ponsel", "chain", "chainlink fence", "chain mail", "chain saw", "chest", "chiffonier", "chime", "china cabinet", "Christmas stocking", "church", "cinema", "cleaver", "cliff dwelling", "cloak", "clog", "cocktail shaker", "cangkir", "coffeepot", "coil", "combination lock", "keyboard", "confectionery", "container ship", "convertible", "corkscrew", "cornet", "cowboy boot", "cowboy hat", "cradle", "crane", "helm", "kotak kayu", "crib", "Crock Pot", "croquet ball", "tongkat", "cuirass", "dam", "meja kerja", "komputer", "dial telephone", "diaper", "digital clock", "jam tangan", "meja makan", "dishrag", "dishwasher", "disk brake", "dock", "dogsled", "dome", "doormat", "drilling platform", "drum", "drumstick", "dumbbell", "Dutch oven", "kipas angin", "electric guitar", "electric locomotive", "entertainment center", "amplop", "mesin kopi", "face powder", "feather boa", "file", "fireboat", "fire engine", "fire screen", "flagpole", "flute", "kursi lipat", "helm", "forklift", "fountain", "fountain pen", "kasur", "freight car", "French horn", "frying pan", "fur coat", "garbage truck", "gasmask", "gas pump", "goblet", "go-kart", "golf ball", "golfcart", "gondola", "gong", "gown", "grand piano", "greenhouse", "grille", "grocery store", "guillotine", "hair slide", "hair spray", "half track", "hammer", "hamper", "pengering", "hand-held computer", "handkerchief", "hard disc", "harmonica", "harp", "harvester", "hatchet", "holster", "home theater", "honeycomb", "hook", "hoopskirt", "horizontal bar", "horse cart", "hourglass", "ponsel", "iron", "jack-o'-lantern", "jean", "jeep", "jersey", "jigsaw puzzle", "jinrikisha", "joystick", "kimono", "knee pad", "knot", "lab coat", "ladle", "lampshade", "laptop", "lawn mower", "lens cap", "letter opener", "library", "lifeboat", "lighter", "limousine", "liner", "lipstick", "sepatu", "lotion", "loudspeaker", "loupe", "lumbermill", "magnetic compass", "mailbag", "mailbox", "maillot", "maillot", "manhole cover", "maraca", "marimba", "mask", "matchstick", "maypole", "maze", "measuring cup", "medicine chest", "megalith", "microphone", "microwave", "military uniform", "milk can", "minibus", "miniskirt", "minivan", "missile", "mitten", "mixing bowl", "mobile home", "Model T", "modem", "monastery", "monitor", "sepeda motor", "mortar", "mortarboard", "mosque", "mosquito net", "sepeda motor", "sepeda", "mountain tent", "mouse", "mousetrap", "moving van", "muzzle", "nail", "neck brace", "necklace", "nipple", "laptop", "obelisk", "oboe", "ocarina", "odometer", "oil filter", "organ", "oscilloscope", "overskirt", "oxcart", "oxygen mask", "kemasan", "paddle", "paddlewheel", "padlock", "paintbrush", "pajama", "palace", "panpipe", "tisu", "parachute", "parallel bars", "bangku taman", "meteran parkir", "passenger car", "patio", "pay-phone", "pedestal", "pencil box", "pencil sharpener", "perfume", "Petri dish", "photocopier", "pick", "pickelhaube", "picket fence", "pickup", "pier", "piggy bank", "botol kecil", "bantal", "ping-pong ball", "pinwheel", "pirate", "pitcher", "plane", "planetarium", "kantong plastik", "plate rack", "plow", "plunger", "Polaroid camera", "pole", "police van", "poncho", "pool table", "botol minuman", "pot tanaman", "potter's wheel", "power drill", "prayer rug", "printer", "prison", "projectile", "projector", "puck", "punching bag", "dompet", "quill", "quilt", "racer", "racket", "radiator", "radio", "radio telescope", "rain barrel", "recreational vehicle", "reel", "reflex camera", "kulkas", "remote", "restaurant", "revolver", "rifle", "kursi goyang", "rotisserie", "rubber eraser", "rugby ball", "rule", "sepatu", "safe", "safety pin", "saltshaker", "sandal", "sarong", "sax", "scabbard", "scale", "school bus", "schooner", "scoreboard", "layar", "screw", "screwdriver", "seat belt", "sewing machine", "shield", "shoe shop", "shoji", "keranjang belanja", "troli belanja", "shovel", "shower cap", "shower curtain", "ski", "ski mask", "sleeping bag", "slide rule", "pintu geser", "slot", "snorkel", "snowmobile", "snowplow", "soap dispenser", "soccer ball", "sock", "solar dish", "sombrero", "soup bowl", "space bar", "space heater", "space shuttle", "spatula", "speedboat", "spider web", "spindle", "sports car", "spotlight", "stage", "steam locomotive", "steel arch bridge", "steel drum", "stethoscope", "stole", "stone wall", "stopwatch", "stove", "strainer", "streetcar", "stretcher", "sofa", "stupa", "submarine", "suit", "sundial", "kacamata", "kacamata hitam", "sunscreen", "suspension bridge", "swab", "sweatshirt", "swimming trunks", "swing", "switch", "syringe", "table lamp", "tank", "tape player", "teapot", "teddy", "televisi", "tennis ball", "thatch", "theater curtain", "thimble", "thresher", "throne", "tile roof", "pemanggang", "tobacco shop", "toilet", "torch", "totem pole", "tow truck", "toyshop", "tractor", "trailer truck", "tray", "trench coat", "tricycle", "trimaran", "tripod", "triumphal arch", "trolleybus", "trombone", "tub", "pintu putar", "typewriter keyboard", "payung", "unicycle", "upright", "vacuum", "vas bunga", "vault", "velvet", "vending machine", "vestment", "viaduct", "violin", "volleyball", "waffle iron", "jam dinding", "dompet", "wardrobe", "warplane", "wastafel", "washer", "botol air", "teko", "water tower", "whiskey jug", "whistle", "wig", "window screen", "window shade", "Windsor tie", "botol", "wing", "wok", "wooden spoon", "wool", "worm fence", "wreck", "yawl", "yurt", "layar web", "comic book", "crossword puzzle", "rambu jalan", "lampu lalu lintas", "buku", "menu", "plate", "guacamole", "consomme", "hot pot", "trifle", "ice cream", "ice lolly", "French loaf", "bagel", "pretzel", "cheeseburger", "hotdog", "mashed potato", "head cabbage", "broccoli", "cauliflower", "zucchini", "spaghetti squash", "acorn squash", "butternut squash", "cucumber", "artichoke", "bell pepper", "cardoon", "mushroom", "Granny Smith", "strawberry", "orange", "lemon", "fig", "pineapple", "banana", "jackfruit", "custard apple", "pomegranate", "hay", "carbonara", "chocolate sauce", "dough", "meat loaf", "pizza", "potpie", "burrito", "red wine", "espresso", "gelas", "eggnog", "alp", "bubble", "cliff", "coral reef", "geyser", "lakeside", "promontory", "sandbar", "seashore", "valley", "volcano", "ballplayer", "groom", "scuba diver", "rapeseed", "daisy", "yellow lady's slipper", "corn", "acorn", "hip", "buckeye", "coral fungus", "agaric", "gyromitra", "stinkhorn", "earthstar", "hen-of-the-woods", "bolete", "ear", "tisu"];
