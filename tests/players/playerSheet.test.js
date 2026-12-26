// @ts-check
// Fiche joueur (ui/playerSheet.js) : chaque joueur, coach, agent libre et retraité a une fiche complète,
// les pseudos sont cliquables, le bouton Négocier suit l'état du mercato, et chaque texte a sa traduction.
// Lancer depuis la racine du projet : node sim/testPlayerSheet.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld } from "../../src/infra/persistence/careerStore.js";
import { runSeason, applySeason, startCareer, windowIsOpen } from "../../src/app/career.js";
import { PLAYER_PHOTOS } from "../../src/ui/components/playerPhotos.js";
import { seasonYear } from "../../src/domain/history/honours.js";
import { playerNameHTML, playerNameByIdHTML } from "../../src/ui/components/flag.js";
import { playerSheetHTML, findPerson } from "../../src/ui/players/playerSheet.js";
import { canTarget } from "../../src/ui/market/marketView.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));

state.career = /** @type {any} */ ({
  season: 1, userTeamId: state.teams[0].id, budgets: Object.fromEntries(state.teams.map((t) => [t.id, t.budget])),
  worlds: {}, history: [], seenSeason: true, prospects: [], retired: {},
});
snapshotWorld(state.career);
startCareer();

/** Fiche sans trou : nom présent, aucune valeur manquante affichée. */
function checkSheet(/** @type {string} */ id, /** @type {string} */ label) {
  const html = playerSheetHTML(id);
  const name = findPerson(id)?.person.name;
  assert.ok(html.length > 200, `${label} ${id} : fiche vide`);
  assert.ok(html.includes(String(name).replace(/&/g, "&amp;").replace(/</g, "&lt;")), `${label} ${id} : nom absent`);
  assert.ok(!/undefined|NaN|\[object/.test(html), `${label} ${id} : valeur manquante dans la fiche`);
  return html;
}

// Avant la première saison : tous les joueurs et coachs.
for (const id of Object.keys(state.players)) checkSheet(id, "début");

// Pseudo cliquable (data-player-id), sauf dans le titre de la fiche.
const atow = state.players["eu-atow"];
assert.match(playerNameHTML(atow), /data-player-id="eu-atow"/);
assert.doesNotMatch(playerNameHTML(atow, { link: false }), /data-player-id/);
assert.match(playerNameByIdHTML("eu-atow"), /class="player-link"/);
assert.equal(playerNameByIdHTML("inconnu"), "inconnu", "id inconnu : texte seul");

// Bouton Négocier : fenêtre de pré-saison ouverte, un joueur d'une autre équipe est ciblable, pas un des siens.
assert.ok(windowIsOpen(), "fenêtre de pré-saison ouverte");
const user = state.teams[0];
const other = state.teams.find((t) => t.id !== user.id && t.playerIds.length);
assert.ok(other);
assert.ok(canTarget(state.players[other.playerIds[0]]), "joueur d'une autre équipe ciblable");
assert.ok(!canTarget(state.players[user.playerIds[0]]), "son propre joueur n'est pas une cible");
assert.match(playerSheetHTML(other.playerIds[0]), /data-ps-action="negotiate"/);
assert.doesNotMatch(playerSheetHTML(user.playerIds[0]), /data-ps-action="negotiate"/);

// Photo libre : Vatira a sa photo et son crédit ; un autre joueur a l'avatar.
assert.ok(PLAYER_PHOTOS["eu-vatira"], "photo de Vatira listée");
assert.match(playerSheetHTML("eu-vatira"), /photos\/eu-vatira\.jpg/);
assert.match(playerSheetHTML("eu-atow"), /class="ps-avatar"><player-face[^>]*data-id="eu-atow"/);
for (const [id, photo] of Object.entries(PLAYER_PHOTOS)) {
  assert.ok(state.players[id], `photo pour un joueur inconnu : ${id}`);
  assert.ok(photo.author && photo.license && photo.source.startsWith("https://"), `crédit incomplet : ${id}`);
}

// Deux saisons jouées (première année : CAREER_FIRST_YEAR, data/honours.js) : historique, agents libres, retraités.
for (let s = 0; s < 2; s++) {
  // Fenêtres bloquantes de l'utilisateur ignorées : seule la fiche est testée ici.
  if (state.career.market) state.career.market = null;
  applySeason(runSeason(state.career.season));
}
let withHistory = 0;
for (const id of Object.keys(state.players)) if (checkSheet(id, "saison 3").includes(`<td>${seasonYear(1)}</td>`)) withHistory++;
assert.ok(withHistory > 100, `historique des saisons affiché (${withHistory} joueurs)`);
// Un retraité continue de vieillir : dix saisons plus tard, sa fiche et son portrait ont dix ans de plus.
const goneId = Object.keys(state.career.retired).find((id) => findPerson(id)?.retired);
assert.ok(goneId, "un retraité après deux saisons");
const agesOf = () => [/(\d+) y\.o\./, /data-age="(\d+)"/].map((re) => Number(re.exec(playerSheetHTML(goneId))?.[1]));
const [sheetAge, faceAge] = agesOf();
assert.equal(sheetAge, faceAge, "même âge sur la fiche et le portrait");
state.career.season += 10;
assert.deepEqual(agesOf(), [sheetAge + 10, sheetAge + 10], "dix ans de plus");
state.career.season -= 10;
for (const p of state.career.prospects ?? []) checkSheet(p.id, "agent libre");
for (const c of /** @type {any[]} */ (state.career.coachPool ?? [])) checkSheet(c.id, "coach libre");
const retiredIds = Object.keys(state.career.retired ?? {});
assert.ok(retiredIds.length, "des retraités après deux saisons");
// Un retraité devenu coach a sa fiche de coach ; les autres ont la fiche réduite de retraité.
for (const id of retiredIds.filter((x) => !findPerson(x)?.person.stats)) assert.match(checkSheet(id, "retraité"), /Retired/);

// Traductions : chaque texte de la fiche a sa ligne dans core/locales/fr.js.
const src = readFileSync(new URL("../../src/ui/players/playerSheet.js", import.meta.url), "utf8");
const fr = readFileSync(new URL("../../src/shared/i18n/locales/fr.js", import.meta.url), "utf8");
const keys = [...src.matchAll(/\bt\("([^"]+)"/g)].map((m) => m[1]);
const labels = [...src.matchAll(/:\s*"([A-Z][A-Za-z ]+)"/g)].map((m) => m[1]); // STAT_LABEL et moral
for (const k of new Set([...keys, ...labels, "Happy", "Settled", "Unhappy", "Negotiate", "Recruit"])) {
  assert.ok(fr.includes(`"${k}":`), `traduction manquante : ${k}`);
}

console.log(`Fiche joueur OK (${Object.keys(state.players).length} joueurs, ${retiredIds.length} retraités, ${withHistory} avec historique)`);
