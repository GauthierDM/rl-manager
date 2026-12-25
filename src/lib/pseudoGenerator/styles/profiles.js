import { pick, chance, randInt } from "../random.js";
import { clean, capitalize, cutWord, devowel, doubleLast, isVowel } from "../text.js";
import { STYLES } from "./styles.js";

const ESPORT_SUFFIXES = ["zy", "x", "ox", "ex", "in", "oo", "s", "er"];
const PLATFORM_SUFFIXES = ["FPS", "TV", "FN", "VLR"];
const NUMBERS = ["99", "04", "07", "10", "7", "23", "77", "777"];
const ADULT_NUMBERS = ["69", "420"];
const LEET = { a: "4", e: "3", o: "0", i: "1", s: "5" };

function leetOne(rng, word, letters = "aeois") {
  const spots = [...word].map((c, i) => i).filter((i) => i > 0 && letters.includes(word[i].toLowerCase()));
  if (!spots.length) return word;
  const at = pick(rng, spots);
  return word.slice(0, at) + LEET[word[at].toLowerCase()] + word.slice(at + 1);
}

function crossVowel(rng, name, letters = "XXXVYZ") {
  const at = [...name].findIndex((c, i) => i > 0 && i < name.length - 1 && isVowel(c));
  if (at < 0) return name.toUpperCase();
  const letter = name[at].toLowerCase() === "u" ? "V" : pick(rng, [...letters]);
  return (name.slice(0, at) + letter + name.slice(at + 1)).toUpperCase();
}

const crossConsonant = (name) => name.replace(/(?<=.)[cksz](?=.)/i, "x");

function addSuffix(rng, name) {
  const suffix = pick(rng, ESPORT_SUFFIXES);
  const base = isVowel(suffix[0]) || suffix === "zy" ? name.replace(/[aeiouy]+$/i, "") : name;
  return base + suffix;
}

function stretch(rng, name) {
  const at = [...name].findIndex((c, i) => i > 0 && isVowel(c));
  if (at < 0 || name.at(-1) === name.at(-2)) return name;
  if (chance(rng, 0.15)) return name.slice(0, at) + name[at].repeat(3) + name.slice(at + 1);
  return at > 1 && chance(rng, 0.4) ? name.slice(0, at + 1) + name[at] : doubleLast(name);
}

export function flipName(rng, name, canShorten = true) {
  const word = capitalize(clean(name).toLowerCase());
  const base = word.length > 7 ? cutWord(rng, word) : word;
  const r = rng();
  if (r < 0.35) return crossVowel(rng, base, canShorten ? undefined : "XXXV");
  if (canShorten && r < 0.5) return devowel(base).toUpperCase();
  if (r < 0.75) return addSuffix(rng, base);
  if (r < 0.9) return stretch(rng, base);
  return capitalize(crossConsonant(base));
}

function proShape(rng) {
  const start = pick(rng, ["B", "D", "F", "G", "J", "K", "L", "M", "N", "R", "S", "T", "V", "Z", "Ch", "Kr", "Tr", "Sh"]);
  const name = start + pick(rng, ["a", "e", "i", "o", "y"]) + pick(rng, ["ker", "vy", "zer", "ps", "ro", "xen", "wo", "nyx", "ry", "tix", "mo", "von", "kyo"]);
  const r = rng();
  if (r < 0.7) return name;
  if (r < 0.85) return !name.endsWith("o") ? name : name.slice(0, -1) + name.at(-1).toUpperCase() + name.at(-1);
  return leetOne(rng, name.toLowerCase(), "eoi");
}

const nameOf = (ctx) => (ctx.usedName = pick(ctx.rng, ctx.firstNames));
const shortName = (ctx) => {
  const name = capitalize(clean(nameOf(ctx)).toLowerCase());
  return name.length > 6 ? cutWord(ctx.rng, name) : name;
};
const other = (rng, words, taken) => pick(rng, words.filter((w) => w !== taken));
const numberOf = ({ rng, safe }) => pick(rng, safe ? NUMBERS : [...NUMBERS, ...ADULT_NUMBERS]);

const UGLY = /^[^aeiouy0134]+$|(.)\1{3}|([^aeiou])\2\2|[aeiou]{4}|[aeiou]{3}$|ss$/i;

function pro(ctx) {
  const { rng, ownName } = ctx;
  if (ownName) return flipName(rng, nameOf(ctx));
  const name = proName(ctx);
  return UGLY.test(name) ? "" : name;
}

function proName(ctx) {
  const { rng, region, animeNames } = ctx;
  const long = (name) => (name.length > 3 ? name : "");
  const short = (name) => (name.length < 7 ? name : "");
  const r = rng();
  return r < 0.35 ? long(flipName(rng, nameOf(ctx), false))
    : r < 0.45 ? pick(rng, region.shorts)
    : r < 0.52 ? pick(rng, animeNames)
    : r < 0.67 ? proShape(rng)
    : r < 0.78 ? short(STYLES.inventedName(ctx))
    : r < 0.85 ? STYLES.gamerWord(ctx)
    : long(STYLES.cutFirstName({ ...ctx, firstNames: [nameOf(ctx)] }));
}

function classic(ctx) {
  const { rng, region, ownName } = ctx;
  const head = pick(rng, region.heads);
  const tail = other(rng, region.tails, head);
  const bodies = [() => head + shortName(ctx), () => shortName(ctx) + tail, () => pick(rng, region.prefixes) + shortName(ctx)];
  const body = ownName || chance(rng, 0.35) ? pick(rng, bodies)() : head + tail;
  const text = chance(rng, 0.15) ? leetOne(rng, body) : body;
  const r = rng();
  if (r < 0.1) return `xX_${text}_Xx`;
  if (r < 0.55) return text + pick(rng, ["", "", "_"]) + numberOf(ctx);
  if (r < 0.72) return `${text}_${pick(rng, region.tags)}`;
  if (r < 0.78) return `${text}#${randInt(rng, 1000, 9999)}`;
  return text;
}

function mobile(ctx) {
  const { rng, region, animeNames } = ctx;
  const tag = pick(rng, region.tags);
  const left = pick(rng, [`【${tag}】`, `【${tag}】`, `${tag}⚡`, "⚡", "♛", "☠️"]);
  const right = pick(rng, ["", "⚡", "♛", "☠️", "ッ", pick(rng, region.marks)]);
  const word = pick(rng, pick(rng, [animeNames, region.tails]));
  const name = flipName(rng, nameOf(ctx));
  return left + pick(rng, [`${name}_${word}`, name + word, name, name + pick(rng, PLATFORM_SUFFIXES)]) + right;
}

function anime(ctx) {
  const { rng, animeNames } = ctx;
  const name = flipName(rng, nameOf(ctx));
  const root = pick(rng, animeNames);
  return pick(rng, [`${name}_${root}`, `${root}_${name}`, root + name, `${name}x${root}`]);
}

function meme(ctx) {
  const { rng, region, ownName } = ctx;
  const { words, heads, tails } = pick(rng, region.humour);
  const head = pick(rng, heads);
  const text = ownName
    ? pick(rng, [head + shortName(ctx), shortName(ctx) + pick(rng, tails)])
    : chance(rng, 0.3) ? pick(rng, words) : head + other(rng, tails, head);
  return chance(rng, 0.35) ? text + numberOf(ctx) : text;
}

export const PROFILES = {
  pro: { label: "Pro / Esport", make: pro, min: 3, max: 8, pattern: /^[A-Za-z0-9]+$/ },
  console: { label: "Console / Classique", make: classic, min: 6, max: 16 },
  mobile: { label: "Mobile / Tryhard", make: mobile, min: 6, max: 20 },
  anime: { label: "Fusion Anime + Prénom", make: anime, min: 5, max: 16 },
  meme: { label: "Humour / Meme", make: meme, min: 5, max: 18 },
};
