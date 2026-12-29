// @ts-check
// Antenne (Gauthier, 28/12/2026) : la seule deuxième académie possible, dans une région à développer, bien plus chère que la première.
// Elle est rangée dans career.outpost et suit les règles de l'académie (inAcademy, academyCore.js), avec ses limites : 3 jeunes de sa
// région, qui signent au club ou sont prêtés à un club de leur région ; pas de vente, pas de déménagement, pas d'appel sur blessure.
import { state } from "../../app/state.js";
import { ACADEMY } from "../rules/economy.js";
import { REGIONS } from "../rules/constants.js";
import { isOrg } from "../players/players.js";
import { academyPrices, budgetOf, userTeam } from "./academyCore.js";

/** Régions à développer : les plus faibles de la saison, celles à prix réduit. */
export function weakRegions() {
  const prices = academyPrices();
  return REGIONS.filter((r) => (prices[r]?.founding ?? 1) < 1);
}

/** Régions où une antenne peut ouvrir : à développer, hors de la sienne et de celle de l'académie. */
export function outpostRegions() {
  const home = userTeam()?.region;
  return weakRegions().filter((r) => r !== home && r !== (state.career.academy?.region ?? home));
}

/** Pourquoi l'antenne ne peut pas ouvrir, ou null. Une fois ouverte, elle le reste même si sa région progresse. */
export function outpostRefusal() {
  const { academy, outpost, season } = state.career, O = ACADEMY.outpost;
  if (outpost) return "Your second academy is already open.";
  if (!academy) return "Found the academy first.";
  if (!isOrg(userTeam())) return "A team without an org cannot found an academy.";
  if (season - academy.founded < O.after) return "Your academy must be 3 seasons old before you open a second one.";
  if (!outpostRegions().length) return "No region needs a second academy right now.";
  return budgetOf() < O.foundingCost ? `The second academy costs ${O.foundingCost}K to open.` : null;
}

/** Ouvre l'antenne dans une région à développer. */
export function openOutpost(/** @type {string} */ region) {
  const refusal = outpostRefusal();
  if (refusal) return { error: refusal };
  if (!outpostRegions().includes(region)) return { error: "Unknown region." };
  const { career } = state;
  career.budgets[career.userTeamId] -= ACADEMY.outpost.foundingCost;
  career.outpost = { founded: career.season, region, players: [], coach: null, left: [] };
  delete career.outpostRegion;
  return {};
}
