// @ts-check
// Lance chaque fichier *.test.js dans son propre processus Node (les tests remplissent l'état global),
// plusieurs à la fois, puis affiche le bilan. Usage : npm test, ou node tests/runAll.js [filtre] (ex. : node tests/runAll.js market).
// Le hasard est fixé par TEST_SEED (tests/seed.js, 1 par défaut) : TEST_SEED=7 npm test essaie un autre tirage.
import { readdirSync, statSync } from "node:fs";
import { execFile } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const testsDir = path.dirname(fileURLToPath(import.meta.url));
const seedModule = new URL("./seed.js", import.meta.url).href;
const filter = process.argv[2] ?? "";
/** La moitié des cœurs : le PC reste utilisable pendant les tests. TEST_WORKERS=2 npm test en prend moins (jeu lancé à côté). */
const WORKERS = Number(process.env.TEST_WORKERS) || Math.max(1, Math.floor(os.cpus().length / 2));

/** @returns {string[]} */
function findTests(/** @type {string} */ dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? findTests(full) : name.endsWith(".test.js") ? [full] : [];
  });
}

/** @type {string[]} */ const failed = [];

/** @returns {Promise<void>} */
function runTest(/** @type {string} */ file) {
  const label = path.relative(testsDir, file).replaceAll("\\", "/");
  const started = Date.now();
  return new Promise((resolve) => {
    execFile(process.execPath, ["--import", seedModule, file], { encoding: "utf8", maxBuffer: 1 << 26 }, (error, stdout, stderr) => {
      const seconds = ((Date.now() - started) / 1000).toFixed(1);
      if (!error) console.log(`OK    ${label} (${seconds} s)`);
      else {
        failed.push(label);
        console.log(`ÉCHEC ${label} (${seconds} s)\n${(stderr || stdout).trim().split("\n").slice(0, 12).join("\n")}\n`);
      }
      resolve();
    });
  });
}

const files = findTests(testsDir).filter((f) => f.includes(filter)).sort();
// perf.test.js mesure des durées : seul, après les autres. simulation.test.js, le plus long, part en premier.
const isPerf = (/** @type {string} */ f) => f.endsWith("perf.test.js");
const queue = files.filter((f) => !isPerf(f)).sort((a, b) => Number(b.endsWith("simulation.test.js")) - Number(a.endsWith("simulation.test.js")));
await Promise.all(Array.from({ length: WORKERS }, async () => {
  for (let file = queue.shift(); file; file = queue.shift()) await runTest(file);
}));
for (const file of files.filter(isPerf)) await runTest(file);

console.log(`\n${files.length - failed.length}/${files.length} fichiers de test passent (TEST_SEED=${process.env.TEST_SEED ?? 1}).`);
if (failed.length) process.exit(1);
