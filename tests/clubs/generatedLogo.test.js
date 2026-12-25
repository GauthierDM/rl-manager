// @ts-check
// Logos générés (lib/logoGenerator) pour les équipes sans vrai logo et les nouvelles structures.
// Lancer depuis la racine du projet : node sim/testGeneratedLogo.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { state } from "../../src/app/state.js";
import { buildBaseData } from "../../src/infra/persistence/loader.js";
import { NEW_ORGS } from "../../src/domain/rules/economy.js";
import { logoHTML, hasLogoImage, generatedLogoSeed, generatedLogoSrc } from "../../src/ui/components/logo.js";

const readJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), "utf8"));
buildBaseData(readJson("teams.json"), readJson("stats.json"), readJson("careers.json"));
const teams = /** @type {any[]} */ (state.teams);

// 1. Équipe sans vrai logo : logo généré, stable d'un appel à l'autre.
const plain = teams.find((t) => !hasLogoImage(t.logo ?? t.id));
assert.ok(plain, "au moins une équipe sans vrai logo");
const html = logoHTML(plain);
assert.ok(html.includes("logo--generated") && html.includes("data:image/svg+xml"), "logo généré affiché");
assert.equal(logoHTML(plain), html, "même logo à chaque affichage");

// 2. Toutes les équipes : un logo, sans erreur ; les logos générés sont tous différents.
const sources = new Set(teams.filter((t) => !hasLogoImage(t.logo ?? t.id)).map((t) => generatedLogoSrc(t)));
assert.equal(sources.size, teams.filter((t) => !hasLogoImage(t.logo ?? t.id)).length, "un logo différent par équipe");
// Sans le titre du SVG ni les id tirés de la graine : deux équipes ne montrent jamais le même dessin.
const drawing = (/** @type {any} */ t) => decodeURIComponent(generatedLogoSrc(t)).replace(/<title>.*?<\/title>/, "").replace(/lg[a-z0-9]+-/g, "");
const generated = teams.filter((t) => !hasLogoImage(t.logo ?? t.id));
assert.equal(new Set(generated.map(drawing)).size, generated.length, "un dessin différent par équipe");
// Logos choisis par Gauthier (LOGO_CHOICES dans logo.js) : leurs équipes doivent garder la même graine.
assert.ok(["sigmawolfgang", "nagatomo-ninjas", "bigger-dawgs", "pirate-token"].every((id) => generated.some((t) => generatedLogoSeed(t) === id)), "les quatre équipes choisies existent");
for (const t of teams) assert.ok(logoHTML(t).startsWith('<span class="logo'), `logo de ${t.name}`);

// 3. Vrai logo : l'image logos/<id>.png reste, le logo généré sert de secours si le fichier manque (dépôt sans logos/).
const real = teams.find((t) => hasLogoImage(t.logo ?? t.id));
assert.ok(real && logoHTML(real).includes(`src="assets/logos/${real.logo ?? real.id}.png"`) && logoHTML(real).includes("data-fallback="), "vrai logo + secours");

// 4. Nouvelle structure sans fichier de logo : même logo généré dans toutes les régions (graine = clé de l'org).
// Toutes les nouvelles orgs ont aujourd'hui un logo : une org fictive sans fichier sert de témoin.
const missing = /** @type {{ key: string, name: string, logo?: string }[]} */ (NEW_ORGS.orgs).find((o) => !hasLogoImage(o.logo ?? o.key)) ?? { key: "nova-org", name: "Nova Org", logo: undefined };
assert.ok(!hasLogoImage(missing.logo ?? missing.key), "une nouvelle org sans fichier de logo");
const inEu = { id: `${missing.key}-eu`, name: missing.name, region: "EU", logo: missing.logo ?? missing.key, color: null };
const inNa = { ...inEu, id: `${missing.key}-na`, region: "NA" };
assert.equal(generatedLogoSeed(inEu), generatedLogoSeed(inNa));
assert.equal(generatedLogoSrc(inEu), generatedLogoSrc(inNa), "même logo quelle que soit la région");
assert.ok(logoHTML(inEu).includes("logo--generated"));

// 5. Org retirée : logo généré propre au nom de remplacement, différent du logo de l'équipe.
const withdrawn = { ...plain, withdrawn: true, name: "Nova Rising" };
assert.notEqual(generatedLogoSrc(withdrawn), generatedLogoSrc(plain), "autre logo pendant le retrait");

// 6. Pas d'équipe (bracket à compléter) : rien, sans planter.
assert.equal(logoHTML(undefined), "");

console.log(`testGeneratedLogo OK (${sources.size} équipes avec un logo généré sur ${teams.length})`);
