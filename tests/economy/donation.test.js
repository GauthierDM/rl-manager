// @ts-check
// Don à un roster sans org (Gauthier 04/12/2026) : roulette côté IA, souvent 0, plus probable pour un joueur fort, sans plafond.
import assert from "node:assert/strict";
import { donationChance, rollDonation } from "../../src/domain/economy/donation.js";
import { statsForOvr } from "../../src/domain/players/players.js";
import { AMATEUR_DONATION } from "../../src/domain/rules/economy.js";
import { transferFee } from "../../src/domain/market/marketShared.js";

const player = (/** @type {number} */ ovr) => /** @type {any} */ ({ region: "EU", age: 22, potential: ovr, stats: statsForOvr(() => 0.5, ovr, 20) });
const weak = player(62);
const star = player(88);
assert.ok(donationChance(star) > donationChance(weak), "plus de chance pour un joueur fort");
assert.ok(donationChance(star) <= AMATEUR_DONATION.maxChance && donationChance(weak) >= AMATEUR_DONATION.minChance);

const rolls = Array.from({ length: 20000 }, () => rollDonation(star, 1e9, Math.random));
const zeros = rolls.filter((x) => x === 0).length;
assert.ok(zeros > rolls.length / 2, `le plus souvent 0 (${zeros} sur ${rolls.length})`);
const gifts = rolls.filter((x) => x > 0);
assert.ok(gifts.length > 0 && Math.max(...gifts) > 3 * (gifts.reduce((a, b) => a + b, 0) / gifts.length), "pas de plafond : de gros dons rares");
// Montant moyen : la valeur marchande du joueur (transferFee), pas son salaire (il n'en a pas).
const meanGift = gifts.reduce((a, b) => a + b, 0) / gifts.length;
assert.ok(Math.abs(meanGift - transferFee(star)) < transferFee(star) * 0.15, `don moyen ~ valeur (${meanGift.toFixed(0)} pour ${transferFee(star)})`);
assert.ok(transferFee(star) > transferFee(weak), "un joueur fort vaut plus");
assert.equal(rollDonation(star, 0, () => 0), 0, "jamais plus que la caisse de l'acheteur");
assert.ok(rollDonation(star, 50, () => 0.001) <= 50);

console.log("donation OK");
