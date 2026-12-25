// @ts-check
// Aucune fonction exportée sans être appelée : c'est ainsi que la pop-up de fin de mercato était restée débranchée.
// Lancer : node tests/unusedExports.test.js
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const root = new URL("../", import.meta.url);
const list = (/** @type {string} */ dir) => readdirSync(new URL(dir, root), { recursive: true }).map((f) => dir + String(f).replaceAll("\\", "/")).filter((f) => f.endsWith(".js"));
const text = Object.fromEntries([...list("src/"), ...list("tests/"), ...list("tools/")].map((f) => [f, readFileSync(new URL(f, root), "utf8")]));
const unused = [];
for (const f of list("src/")) {
  if (f.includes("/lib/")) continue; // copies de dépôts à part, avec leur propre interface
  for (const [, name] of text[f].matchAll(/^export (?:async )?(?:function|const|let|class) (\w+)/gm)) {
    const word = new RegExp(`\\b${name}\\b`, "g");
    const own = text[f].match(word)?.length ?? 0;
    if (own < 2 && !Object.keys(text).some((g) => g !== f && text[g].search(word) >= 0)) unused.push(`${f} : ${name}`);
  }
}
assert.deepEqual(unused, [], "exportés mais jamais utilisés");
console.log("OK : aucun export inutilisé.");
