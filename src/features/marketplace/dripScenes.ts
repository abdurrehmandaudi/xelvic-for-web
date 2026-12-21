import type { DripCharacter } from "./types";

// Art direction only. The shelf API supplies the actual inventory, artwork and prices.
const lighting = {
  pulse: ["#73dfff", "#071e39"],
  blossom: ["#ffafca", "#522037"],
  forest: ["#8bf3b1", "#092f28"],
  courtyard: ["#ffe4ab", "#4c2b1b"],
  skyline: ["#ffb598", "#301a38"],
  palace: ["#ffa665", "#441426"],
  stadium: ["#72e9ff", "#071e36"],
  maple: ["#ff914e", "#3a1427"],
  cosmos: ["#d0aaff", "#211044"],
  crimson: ["#ff5265", "#360916"],
  heaven: ["#ffdf93", "#4c3320"],
  desert: ["#ffc474", "#431e14"],
  neon: ["#dd98ff", "#170d35"],
  coast: ["#8bffea", "#092f3d"],
  moonflower: ["#d1baff", "#311b4f"],
  summer: ["#ffe389", "#18375b"],
  temple: ["#94caff", "#10203a"],
  tunnel: ["#ffdb58", "#241907"],
  sky: ["#ccf1ff", "#22315b"],
  midnight: ["#85b7ff", "#080f23"],
  teddy: ["#ff9abf", "#622139"],
  noir: ["#ff739e", "#290a26"],
} as const;

type Effect = "laser" | "petal" | "leaf" | "glint" | "confetti" | "embers" | "rain" | "heart" | "orbit" | "plus" | "sand" | "snow" | "wings";
type Preset = [background: keyof typeof lighting, title: string, effect: Effect];

const figures: Record<string, Preset> = {
  classic: ["pulse", "Pulse", "laser"],
  shizuka: ["blossom", "Cherry Blossom", "petal"],
  gian: ["summer", "Summer Days", "leaf"],
  merida: ["forest", "Wildwood", "leaf"],
  hijabigirl: ["courtyard", "Ivory Garden", "petal"],
  miyabhai: ["courtyard", "Golden Courtyard", "glint"],
  shinchan: ["summer", "Playtime", "confetti"],
  panditjii: ["palace", "Marigold", "embers"],
  desikudi: ["palace", "Rose Palace", "petal"],
  hypeboy: ["neon", "Street Lights", "rain"],
  simplegirl: ["skyline", "Peach Sunset", "petal"],
  cutegirl: ["teddy", "Bubblegum", "heart"],
  footballplayer: ["stadium", "Match Night", "confetti"],
  pandax: ["tunnel", "Fast Lane", "laser"],
  naruto: ["maple", "Maple Storm", "leaf"],
  goku: ["maple", "Solar Flare", "embers"],
  professionalboy: ["skyline", "After Hours", "glint"],
  alienx: ["cosmos", "Deep Space", "orbit"],
  ninjahattori: ["temple", "Moonlit Dojo", "leaf"],
  missdoctor: ["coast", "Sea Glass", "plus"],
  mrdoctor: ["coast", "Clear Skies", "plus"],
  fuwaminato: ["neon", "Violet District", "laser"],
  shadowking: ["crimson", "Crimson Throne", "embers"],
  pardhanji: ["palace", "Royal Court", "glint"],
  curlydiva: ["skyline", "Golden Hour", "glint"],
  shadowvibe: ["midnight", "Midnight", "rain"],
  starrybella: ["noir", "Rose Noir", "glint"],
  godofheaven: ["heaven", "Celestial", "glint"],
  bloodybelle: ["crimson", "Velvet Rose", "petal"],
  bloodreaper: ["crimson", "Blood Moon", "embers"],
  amethyst: ["cosmos", "Astral Magic", "orbit"],
  heer: ["courtyard", "Jasmine", "petal"],
  sandwhisper: ["desert", "Sunstone", "sand"],
  aureliawinters: ["temple", "Winter Sky", "snow"],
  kingleo: ["heaven", "Sun King", "glint"],
  shadowstrike: ["desert", "Dust Storm", "sand"],
  sara: ["forest", "Rainforest", "rain"],
  violetvixen: ["neon", "Neon Rush", "laser"],
  emilia: ["moonflower", "Moonflower", "wings"],
  jerry: ["summer", "Sunbeam", "confetti"],
  foxy: ["forest", "Woodland", "leaf"],
  doraemon: ["sky", "Sky High", "orbit"],
  rider: ["tunnel", "Overdrive", "laser"],
  nobita: ["summer", "School Days", "leaf"],
  tom: ["midnight", "After Dark", "glint"],
  yumi: ["sky", "Anime Blue", "wings"],
  ren: ["midnight", "Alone", "glint"],
  bubu: ["teddy", "Teddy", "heart"],
  nya: ["noir", "Cat Girl", "petal"],
};

function preset(value: string) {
  // Uploaded names may include spaces, emoji, or a different case than the key.
  const id = value.toLowerCase().replace(/[^a-z0-9]/g, "");
  return Object.hasOwn(figures, id) ? figures[id] : undefined;
}

export function dripScene(row: Pick<DripCharacter, "key" | "name">) {
  const [background, title, effect] = preset(row.key) ?? preset(row.name) ?? figures.classic;
  const [color, shade] = lighting[background];
  return { title, effect, color, shade, image: `/drip/stage/${background}.jpg` };
}
