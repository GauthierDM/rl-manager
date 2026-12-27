// Couleur d'une note : même niveau que le chiffre affiché (Gauthier, 27/12/2026).
import assert from "node:assert/strict";
import { ratingPill, tierClass } from "../../src/ui/components/teamLink.js";

const EXPECTED = { 99: "elite", 90: "elite", 89: "strong", 85: "strong", 84: "good", 81: "good", 80: "fair", 75: "fair", 74: "low", 59: "low" };
for (const [value, tier] of Object.entries(EXPECTED)) assert.equal(tierClass(Number(value)), `tier-${tier}`, `note ${value}`);
assert.equal(ratingPill(74.6), `<span class="ovr tier-fair">75</span>`, "74,6 s'affiche 75 et prend la couleur de 75");
assert.equal(ratingPill(null), `<span class="dim">-</span>`);
console.log("OK : couleurs des notes.");
