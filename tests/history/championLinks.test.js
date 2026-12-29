// @ts-check
// Run with: & "C:\Program Files\nodejs\node.exe" sim/testChampionLinks.js
// Palmarès « World champions » : drapeau et pseudo cliquable (fiche joueur) pour chaque joueur et coach,
// y compris retraités et joueurs devenus coachs (bug du 01/12/2026).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { snapshotWorld, playerName } from "../../src/infra/persistence/careerStore.js";
import { championHistory } from "../../src/domain/history/honours.js";
import { REAL_WORLD_CHAMPIONS } from "../../src/domain/history/worldChampions.js";
import { findPerson, findPersonByName } from "../../src/domain/history/people.js";
import { personRefHTML } from "../../src/ui/components/flag.js";
import { playerSheetHTML } from "../../src/ui/players/playerSheet.js";
import { honoursView, playersView, timelineView } from "../../src/ui/club/historyView.js";
import { coachFromRetired } from "../../src/domain/clubs/coaches.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
state.career = /** @type {any} */ ({
  season: 2, userTeamId: state.teams[0].id, budgets: {}, worlds: {}, history: [], prospects: [], retired: {}, coachPool: [],
});
snapshotWorld(state.career);
const career = /** @type {any} */ (state.career);

const hasFlag = (/** @type {string} */ html) => /<img class="flag" src="assets\/flags\/[a-z-]+\.svg"/.test(html);
const linkTo = (/** @type {string} */ html, /** @type {string} */ id) => html.includes(`data-player-id="${id}"`);
const idOf = (/** @type {string} */ name) => /** @type {string} */ (findPersonByName(name)?.person.id);

/** Retraite d'un joueur comme sim/offseason.js (fiche retirée de l'effectif, entrée dans career.retired). */
function retire(/** @type {string} */ id, { keepNationality = true } = {}) {
  const p = /** @type {any} */ (state.players[id]);
  const team = state.teams.find((x) => x.playerIds.includes(id));
  career.retired[id] = { name: p.name, age: p.age, teamName: team?.name ?? "", teamId: team?.id ?? null, region: team?.region ?? "EU", season: 1, ...(keepNationality ? { nationality: p.nationality } : {}) };
  if (team) team.playerIds = team.playerIds.filter((x) => x !== id);
  delete state.players[id];
  return p;
}

// 1. Titres réels : chaque nom a son drapeau ; ceux présents dans le jeu sont cliquables.
const realRows = championHistory([], (x) => x, playerName, String).filter((c) => c.careerSeason == null);
assert.equal(realRows.length, REAL_WORLD_CHAMPIONS.length);
let linked = 0;
for (const row of realRows) {
  for (const ref of [...row.players, ...(row.coach ? [row.coach] : [])]) {
    const html = personRefHTML(ref);
    assert.ok(hasFlag(html), `drapeau de ${ref.name}`);
    const found = findPersonByName(ref.name);
    if (found) {
      assert.ok(linkTo(html, found.person.id), `${ref.name} cliquable`);
      linked++;
    }
  }
}
assert.ok(linked >= 10, `champions réels du jeu cliquables (${linked})`);

// 2. Champion réel retraité (M0nkey M00n) : drapeau et fiche de retraité.
const monkeyId = idOf("M0nkey M00n");
assert.ok(monkeyId, "M0nkey M00n est dans le jeu");
retire(monkeyId);
const monkey = personRefHTML({ id: null, name: "M0nkey M00n" });
assert.ok(hasFlag(monkey) && linkTo(monkey, monkeyId), "retraité : drapeau et lien");
assert.match(playerSheetHTML(monkeyId), /Retired/);

// 3. Retraité devenu coach (dralii) : trouvé comme coach libre, drapeau et fiche de coach.
const draliiId = idOf("dralii");
const dralii = retire(draliiId);
career.coachPool.push(coachFromRetired(Math.random, { ...dralii, age: dralii.age + 1 }, 0.5));
const draliiHTML = personRefHTML({ id: null, name: "dralii" });
assert.ok(hasFlag(draliiHTML) && linkTo(draliiHTML, draliiId), "devenu coach : drapeau et lien");
assert.equal(findPerson(draliiId)?.retired, false, "le coach passe avant l'entrée de retraité");
assert.match(playerSheetHTML(draliiId), /Coach/);

// 4. Titre de carrière : titulaires, banc et coach par id, même après retraite (ancienne sauvegarde sans nationalité).
const champ = state.teams.find((x) => x.playerIds.length >= 4 && x.coachId);
assert.ok(champ);
const [a, b, c, bench] = champ.playerIds;
const coachId = /** @type {string} */ (champ.coachId);
career.history.push({ season: 1, champion: champ.id, worlds: { ranking: [champ.id, state.teams[1].id] }, championSquad: { name: champ.name, starters: [a, b, c], subbedIn: [], bench: [bench], coach: coachId } });
retire(a, { keepNationality: false });
const row = championHistory(career.history, (x) => x, playerName, String).find((x) => x.careerSeason === 1);
assert.ok(row);
for (const ref of [...row.players, ...(row.bench ?? []), /** @type {any} */ (row.coach)]) {
  assert.ok(ref.id, `id gardé pour ${ref.name}`);
  const html = personRefHTML(ref);
  assert.ok(hasFlag(html) && linkTo(html, ref.id), `titre de carrière : ${ref.name}`);
}

// 5. Panthéon : liens présents dans les vues, aucune valeur manquante.
career.history[0].splits = [];
const line = timelineView().html;
for (const id of [a, coachId]) assert.ok(linkTo(line, id), `lien ${id} dans la frise`);
const stars = playersView().html;
for (const id of [monkeyId, draliiId]) assert.ok(linkTo(stars, id), `lien ${id} parmi les joueurs titrés`);
for (const html of [line, stars, honoursView().html]) assert.ok(!/undefined|NaN|\[object/.test(html), "aucune valeur manquante");

console.log(`OK palmarès cliquable (${linked} champions réels dans le jeu)`);
