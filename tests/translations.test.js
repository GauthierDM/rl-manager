// @ts-check
// Chaque texte affiché par t("…"), tr("…") ou data-i18n a sa traduction dans locales/fr.js. Lancer : node tests/translations.test.js
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { CLUB_EVENT_TEXT } from "../src/ui/market/clubEventText.js";
import { FR } from "../src/shared/i18n/locales/fr.js";

const root = new URL("../", import.meta.url);
const read = (/** @type {string} */ f) => readFileSync(new URL(f, root), "utf8");
const sources = readdirSync(new URL("src/", root), { recursive: true }).map((f) => `src/${String(f).replaceAll("\\", "/")}`)
  .filter((f) => f.endsWith(".js") && !f.includes("/i18n/"));

/** @type {string[]} */
const missing = [];
const check = (/** @type {string} */ key, /** @type {string} */ file) => {
  if (!(key in FR)) missing.push(`${file} : ${key}`);
};

for (const file of sources) {
  // Textes entiers entre guillemets, premier argument de t ou tr (les clés calculées ne sont pas vérifiables ici).
  for (const [, literal] of read(file).matchAll(/(?<![\w.$])tr?\(\s*("(?:[^"\\]|\\.)*")\s*[,)]/g)) check(JSON.parse(literal), file);
  // Refus renvoyés par les règles du jeu, traduits par tr à l'affichage.
  for (const [, literal] of read(file).matchAll(/\berror: ("(?:[^"\\]|\\.)*")/g)) check(JSON.parse(literal), file);
  // Tables de libellés (…_LABEL, …_HELP, TALKS) et réponses (result = "…"), traduites par une clé calculée.
  for (const [, body] of read(file).matchAll(/const (?:[A-Z]+_(?:LABEL|HELP)|TALKS) = (?:\/\*\*.*?\*\/ \()?\{([^}]*)\}/g)) {
    for (const [, literal] of body.matchAll(/: ("(?:[^"\\]|\\.)*")/g)) check(JSON.parse(literal), file);
  }
  for (const [, literal] of read(file).matchAll(/\bresult = (?:[^";]*\? )?("(?:[^"\\]|\\.)*")/g)) check(JSON.parse(literal), file);
  // Textes en listes : messages, réseaux, commentaires, étapes du guide.
  if (/inbox\.js|commentary\.js/.test(file)) for (const [, literal] of read(file).matchAll(/("[A-Z{][^"]*[ !.?][^"]*")/g)) check(JSON.parse(literal), file);
  for (const [, literal] of read(file).matchAll(/\{ text: ("[^"]*")/g)) check(JSON.parse(literal), file);
  // Règles affichées telles quelles ({ label, help } des défis, succès, difficultés).
  if (file.endsWith("careerRules.js")) for (const [, literal] of read(file).matchAll(/\b(?:label|help): ("(?:[^"\\]|\\.)*")/g)) check(JSON.parse(literal), file);
  for (const [, literal] of read(file).matchAll(/throw new Error\(("(?:[^"\\]|\\.)*")\)/g)) if (/saveFile|saveSlots|main\.js/.test(file)) check(JSON.parse(literal), file);
  // t(condition ? "a" : "b")
  for (const [, a, b] of read(file).matchAll(/(?<![\w.$])t\([^"()?]*\? ("(?:[^"\\]|\\.)*") : ("(?:[^"\\]|\\.)*")[,)]/g)) {
    check(JSON.parse(a), file);
    check(JSON.parse(b), file);
  }
}
for (const text of Object.values(CLUB_EVENT_TEXT)) check(text, "clubEventText.js");
for (const [, text] of read("index.html").matchAll(/data-i18n(?:="")?>([^<]+)</g)) check(text.trim(), "index.html");

assert.deepEqual([...new Set(missing)], [], "textes sans traduction française");
console.log("OK : tous les textes affichés sont traduits.");
