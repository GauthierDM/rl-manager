// @ts-check
// Lance chaque fichier *.test.js dans son propre processus Node (les tests remplissent l'état global),
// puis affiche le bilan. Usage : npm test, ou node tests/runAll.js [filtre] (ex. : node tests/runAll.js market).
import { readdirSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const testsDir = path.dirname(fileURLToPath(import.meta.url));
const filter = process.argv[2] ?? "";

/** @returns {string[]} */
function findTests(/** @type {string} */ dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? findTests(full) : name.endsWith(".test.js") ? [full] : [];
  });
}

const files = findTests(testsDir).filter((f) => f.includes(filter)).sort();
/** @type {string[]} */ const failed = [];
for (const file of files) {
  const label = path.relative(testsDir, file).replaceAll("\\", "/");
  const started = Date.now();
  const run = spawnSync(process.execPath, [file], { encoding: "utf8" });
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  if (run.status === 0) console.log(`OK    ${label} (${seconds} s)`);
  else {
    failed.push(label);
    console.log(`ÉCHEC ${label} (${seconds} s)\n${(run.stderr || run.stdout).trim().split("\n").slice(0, 12).join("\n")}\n`);
  }
}
console.log(`\n${files.length - failed.length}/${files.length} fichiers de test passent.`);
if (failed.length) process.exit(1);
