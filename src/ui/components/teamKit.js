// @ts-check
// Couleurs du maillot de chaque club, portées par les portraits (ui/components/face.js) : [maillot, bandes et col].
// Clubs avec un vrai logo : couleurs relevées sur ce logo. Les autres prennent celles de leur logo généré.
import { state } from "../../app/state.js";
import { generatedLogoColors } from "./logo.js";

/** @type {Record<string, [string, string]>} clé : fichier du logo (team.logo, sinon id de l'équipe) */
const KITS = {
  "karmine-corp": ["#1e6fd9", "#ffffff"], "team-vitality": ["#16161a", "#f5e000"], "gentle-mates": ["#f4f4f4", "#1b1b1e"], "all-gamers-global": ["#d71618", "#ffffff"],
  "ninjas-in-pyjamas": ["#17181a", "#d9ff00"], "manchester-city-esports": ["#6aabdc", "#01255b"], "team-heretics": ["#0c0c0e", "#dba511"], "geekay-esports": ["#1c3464", "#f6e800"],
  big: ["#17181c", "#ffffff"], "radosin-corp": ["#1a1a28", "#e7b433"], "ogc-fc": ["#26272b", "#c3c3c3"], "wlt-gaming": ["#fdd587", "#2a2118"],
  "frites-esports-club": ["#fee935", "#fd0f22"], "fut-esports": ["#f4193a", "#ffffff"], "geng-mobil1-racing": ["#101114", "#fe000b"], "shopify-rebellion": ["#1f2126", "#b6d832"],
  "spacestation-gaming": ["#121315", "#f3b21e"], nrg: ["#f07c1e", "#17181a"], m80: ["#1c2024", "#daff00"], wassup: ["#95d8e2", "#101820"],
  "next2nu-esports": ["#3da747", "#ffffff"], "passion-fc": ["#101012", "#fefefe"], "team-silenced": ["#2b2d33", "#ffffff"], "team-falcons": ["#00a45e", "#ffffff"],
  "twisted-minds": ["#17121a", "#fa4b69"], "5head": ["#3a3560", "#ffffff"], "team-x": ["#2830fe", "#ffffff"], nihil: ["#396aae", "#ffffff"],
  furia: ["#111113", "#ffffff"], "faze-clan": ["#e4002b", "#17171a"], "pcs-stride": ["#be1c10", "#ffffff"], mibr: ["#1c2c54", "#d2d4d5"],
  "true-neutral": ["#8b9098", "#ffffff"], "t18-esports": ["#1a1f1a", "#a1f401"], "bs-competition": ["#1798d3", "#000203"], dreamstation: ["#5a4a9c", "#ffffff"],
  exodreams: ["#1b1418", "#ff016e"], "finishers-esports": ["#2f4c79", "#7fc0cf"], atypical: ["#f2f2f4", "#6b4fd0"], dynasty: ["#19181a", "#c5963d"],
  totem: ["#0f1511", "#00b240"], pwr: ["#141416", "#ffe900"], wildcard: ["#fd263b", "#21acf9"], "canterbury-bankstown-bulldogs": ["#0384b6", "#ffffff"],
  "nokar-esports": ["#f2f2f2", "#c4322b"], "take-flyte": ["#fd387c", "#ffffff"], bgns: ["#1c1c1c", "#fefefe"], "the-beasts-from-beyond": ["#324c50", "#f4f4f4"],
  "wolves-esports": ["#f1b414", "#0d0a0a"], "kinotrope-gaming": ["#f4f4f4", "#de1e15"], "3cats": ["#ec8a50", "#ffffff"], "god-speed": ["#17171a", "#f0d656"],
  "jungle-juicers": ["#0b2440", "#f4f4f4"], nimmt55: ["#f46f00", "#111821"], "bearclaw-gaming": ["#15191a", "#32ec00"], inarizaki: ["#100f10", "#eaeaea"],
  gracesblaze: ["#0059fc", "#ffffff"], pioneers: ["#f4f4f4", "#a8943e"], "five-fears": ["#40434c", "#ffffff"], "btf-esports": ["#fe34ef", "#17131a"],
  "scr-esports": ["#142e51", "#ec4539"], "the-punishers": ["#f99014", "#17171a"], "white-rabbit-gaming": ["#f4f4f4", "#c41f2b"], synthesis: ["#8451e7", "#ffffff"],
  "marine-region": ["#0f1626", "#fdfdfd"], "team-hsk": ["#2a3f5c", "#ffffff"], "la-masia": ["#17141a", "#b57a42"], "midwest-mafia": ["#ff7212", "#17171a"],
  unity: ["#40a0d9", "#ffffff"], "rising-esports": ["#fa0203", "#ffffff"],
  "pxr-team": ["#ff143c", "#ffffff"], "team-finland": ["#ffffff", "#003580"], overlooked: ["#17171a", "#8a1fc0"],
  // Structures qui peuvent arriver en cours de carrière
  "100-thieves": ["#d81f2a", "#ffffff"], "al-qadsiah": ["#c8102e", "#f2c230"], astralis: ["#e2001a", "#ffffff"], blg: ["#7cc7f2", "#ffffff"], cloud9: ["#00a9e5", "#ffffff"], dignitas: ["#ffd400", "#17171a"],
  edg: ["#17171a", "#ffffff"], "eintracht-frankfurt": ["#17171a", "#e1000f"], endpoint: ["#5a2bd0", "#ffffff"], fnatic: ["#ff5900", "#17171a"], g2: ["#17171a", "#ee3d23"], gameward: ["#1b2a5e", "#ffffff"],
  guild: ["#17171a", "#d8b45a"], "ldlc-ol": ["#0f2f6b", "#e2001a"], loud: ["#13e800", "#0d120d"], mouz: ["#e4002b", "#17171a"], "movistar-koi": ["#7a5cff", "#ffffff"], optic: ["#17201a", "#92c83e"],
  pain: ["#17171a", "#e4002b"], "sk-gaming": ["#1f3fa8", "#ffffff"], solary: ["#f26a1b", "#ffffff"], sprout: ["#1d2b22", "#7ed957"], t1: ["#e2012d", "#ffffff"], "team-bds": ["#17171a", "#e6007e"],
  "team-go": ["#1a1f3c", "#ffffff"], "team-liquid": ["#0a2240", "#ffffff"], "team-one": ["#f5c400", "#17171a"], "unicorns-of-love": ["#ff5fa8", "#ffffff"],
};

/**
 * Maillot d'une équipe. Une org retirée ou une partie aux clubs inventés joue avec les couleurs de son logo généré.
 * @param {any} team
 * @returns {{ primary: string, secondary: string }}
 */
export function kitOf(team) {
  const real = team.withdrawn || state.career?.invented || team.customLogo ? null : KITS[team.logo ?? team.id];
  const [primary, secondary] = real ?? generatedLogoColors(team);
  return { primary: team.customLogo && team.color ? team.color : primary, secondary };
}

/** Couleur du club qui se voit sur le fond sombre du jeu : la première du maillot, ou la deuxième si elle est trop sombre. */
export function kitAccent(/** @type {any} */ team) {
  const { primary, secondary } = kitOf(team);
  const n = parseInt(primary.slice(1), 16);
  return Math.max(n >> 16, (n >> 8) & 255, n & 255) < 110 ? secondary : primary;
}
