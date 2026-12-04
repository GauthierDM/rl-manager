// @ts-check
// Offre sous la prétention : chance cachée d'accord, qui baisse avec la bassesse de l'offre (Gauthier 04/12/2026).
import assert from "node:assert/strict";
import { lowOfferAcceptChance, acceptsOffer } from "../../src/domain/market/lowOffer.js";

assert.equal(lowOfferAcceptChance(100, 100), 1, "à sa demande : il signe");
assert.equal(lowOfferAcceptChance(120, 100), 1, "au-dessus : il signe");
const chances = [0.99, 0.95, 0.85, 0.7, 0.6, 0.5, 0.3].map((r) => lowOfferAcceptChance(r * 100, 100));
for (let i = 1; i < chances.length; i++) assert.ok(chances[i] <= chances[i - 1], "plus l'offre est basse, moins il accepte");
assert.ok(chances[0] > 0.4 && chances[0] <= 0.5, "juste sous sa demande : un peu moins d'une chance sur deux");
assert.ok(chances[3] > 0 && chances[3] < 0.1, "70 % : rare");
assert.equal(chances[5], 0, "50 % : jamais");
assert.equal(chances[6], 0, "sous 50 % : jamais");

assert.ok(acceptsOffer(90, 100, () => 0), "tirage réussi : il accepte sous sa demande");
assert.ok(!acceptsOffer(90, 100, () => 0.99), "tirage raté : pas d'accord direct");
assert.ok(acceptsOffer(100, 100, () => 0.99), "à sa demande : toujours");

console.log("lowOffer OK");
