import { clampLevel } from "@/features/kids/tuning";

export const KID_CORE = [
  "panda",
  "cat",
  "grey_cat",
  "dog",
  "duck",
  "dino",
  "boy",
  "girl",
  "popcorn",
  "film",
  "heart",
  "play",
].map((name) => `/kids/kid_${name}.png`);

export const KID_PANDA = "/kids/kid_panda.png";
export const KID_HEART = "/kids/kid_heart.png";
export const KID_GREY_CAT = "/kids/kid_grey_cat.png";
export const KID_DUCK = "/kids/kid_duck.png";
export const KID_DOG = "/kids/kid_dog.png";
export const KID_POPCORN = "/kids/kid_popcorn.png";
export const KID_GIRL = "/kids/kid_girl.png";
export const KID_DINO = "/kids/kid_dino.png";
export const KID_BOY = "/kids/kid_boy.png";
export const KID_ROCKET = "/kids/kid_rocket.png";
export const KID_MASCOT = "/kids/mascot.png";

export const KID_ANIMALS_PACK = [
  "apple",
  "bananas",
  "basketball",
  "bear",
  "blocks",
  "bunny",
  "car",
  "castle",
  "chick",
  "cloud",
  "cow",
  "crown",
  "dino",
  "dog",
  "gift",
  "giraffe",
  "grapes",
  "heart",
  "lion",
  "panda",
  "penguin",
  "rocket",
  "sheep",
  "star",
  "strawberry",
  "sun",
  "tree",
].map((name) => `/kids/kid_animals_${name}.webp`);

export const KID_TOYS_PACK = [
  "ball",
  "bear",
  "blocks",
  "book",
  "bunny",
  "car",
  "cat",
  "crown",
  "diamond",
  "dog",
  "drum",
  "duck",
  "fire_engine",
  "gift",
  "hat",
  "helicopter",
  "key",
  "medal",
  "palette",
  "panda",
  "pencil",
  "penguin",
  "plane",
  "puzzle_cube",
  "rocket",
  "spinning_top",
  "star",
  "star_blue",
  "star_purple",
  "train",
  "trophy",
  "truck",
  "wand",
  "xylophone",
].map((name) => `/kids/kid_toys_${name}.webp`);

export const KID_PEOPLE_PACK = [
  "astronaut",
  "boy_cap",
  "boy_headphones",
  "boy_jump",
  "boy_laptop",
  "boy_shades",
  "cat",
  "detective",
  "dog",
  "elephant",
  "girl",
  "girl_headphones",
  "lion",
  "panda",
  "wizard",
].map((name) => `/kids/kid_people_${name}.webp`);

export const KID_MIX_PACK = [
  "apple",
  "balloon",
  "bananas",
  "basketball",
  "boy",
  "bus",
  "car",
  "cat",
  "chick",
  "dino",
  "dog",
  "elephant",
  "football",
  "gift",
  "girl",
  "grapes",
  "helicopter",
  "lion",
  "lollipop",
  "panda",
  "penguin",
  "plane",
  "rocket",
  "strawberry",
  "train",
  "unicorn",
].map((name) => `/kids/kid_mix_${name}.webp`);

export const KID_PACKS = [
  KID_ANIMALS_PACK,
  KID_TOYS_PACK,
  KID_PEOPLE_PACK,
  KID_MIX_PACK,
];

export function kidPackIndex(level: number): number {
  return (Math.max(1, clampLevel(level)) * 3) % KID_PACKS.length;
}

export function kidPackAt(index: number): string[] {
  const at = ((index % KID_PACKS.length) + KID_PACKS.length) % KID_PACKS.length;
  return KID_PACKS[at];
}

export function kidPackFor(level: number): string[] {
  return kidPackAt(kidPackIndex(level));
}

export const KID_PUZZLE_PICTURES = Array.from(
  { length: 100 },
  (_, at) => `/puzzle/p${String(at + 1).padStart(3, "0")}.webp`,
);

export function puzzlePictureAt(level: number): string {
  return KID_PUZZLE_PICTURES[(clampLevel(level) - 1) % KID_PUZZLE_PICTURES.length];
}

export const KID_DRAW_STAMPS = [
  "/kids/kid_panda.png",
  "/kids/kid_cat.png",
  "/kids/kid_dog.png",
  "/kids/kid_duck.png",
  "/kids/kid_dino.png",
  "/kids/kid_heart.png",
  "/kids/kid_mix_rocket.webp",
  "/kids/kid_mix_unicorn.webp",
  "/kids/kid_mix_lion.webp",
  "/kids/kid_mix_penguin.webp",
  "/kids/kid_mix_elephant.webp",
  "/kids/kid_mix_train.webp",
  "/kids/kid_mix_car.webp",
  "/kids/kid_people_wizard.webp",
  "/kids/kid_people_astronaut.webp",
  "/kids/kid_animals_bear.webp",
];

export const KID_ANIMAL_NAMES: Record<string, string> = {
  panda: "Panda",
  cat: "Cat",
  grey_cat: "Grey cat",
  dog: "Dog",
  duck: "Duck",
  dino: "Dino",
  popcorn: "Popcorn",
  heart: "Heart",
  lion: "Lion",
  elephant: "Elephant",
  penguin: "Penguin",
  bunny: "Bunny",
  chick: "Chick",
  cow: "Cow",
  sheep: "Sheep",
  giraffe: "Giraffe",
  bear: "Bear",
  unicorn: "Unicorn",
  frog: "Frog",
};
