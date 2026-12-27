// Comparateur : deux joueurs côte à côte, stat par stat. Ouvert depuis la fiche joueur.
import { esc, formatMoney } from "../../shared/format.js";
import { t } from "../../shared/i18n/i18n.js";
import { state, teamById } from "../../app/state.js";
import { overall } from "../../infra/persistence/loader.js";
import { STATS, REACTIVITY_STAT } from "../../domain/rules/constants.js";
import { POSITIONS } from "../../domain/rules/playerRules.js";
import { positionOf } from "../../domain/players/positions.js";
import { transferFee } from "../../domain/market/transfers.js";
import { findPerson } from "../../domain/history/people.js";
import { playerNameHTML } from "../components/flag.js";
import { potPill, potSort } from "../components/potential.js";
import { formHTML } from "../club/teamLifeView.js";
import { faceHTML } from "../components/face.js";
import { playerOption } from "../components/dropdown.js";
import { ratingPill } from "../components/teamLink.js";

const STAT_LABEL = { mechanics: "Mechanics", gameSpeed: "Game speed", attack: "Attack", defense: "Defense", goalkeeping: "Goalkeeping", mental: "Mental", pressure: "Pressure", reactivity: "Reactivity" };
let dialog = null;

/** Une ligne : les deux valeurs, la meilleure mise en avant. better : 1 si le plus grand gagne, −1 si le plus petit. */
function row(label, a, b, { text = (v) => Math.round(v), better = 1 } = {}) {
  const diff = (a - b) * better;
  return `<tr><td class="num${diff > 0 ? " is-best" : ""}">${text(a, 0)}</td><th scope="row">${label}</th><td class="num${diff < 0 ? " is-best" : ""}">${text(b, 1)}</td></tr>`;
}

export function compareHTML(idA, idB) {
  const [a, b] = [idA, idB].map((id) => findPerson(id)?.person);
  if (!a || !b) return "";
  const people = [a, b];
  const stats = [...STATS, REACTIVITY_STAT].filter((k, i, all) => all.indexOf(k) === i && a.stats?.[k] != null && b.stats?.[k] != null);
  const head = (p) => `<th><div class="face-center">${faceHTML(p, "m")}</div><b>${playerNameHTML(p, { link: false })}</b><small>${esc(teamById(p.teamId)?.name ?? t("Free agent"))} · ${t(POSITIONS.short[positionOf(p)])}</small></th>`;
  return `<table class="compare"><thead><tr>${head(a)}<td></td>${head(b)}</tr></thead><tbody>
    ${row("OVR", overall(a), overall(b), { text: ratingPill })}
    ${row(t("Potential"), potSort(a), potSort(b), { text: (_, i) => potPill(people[i]) })}
    ${row(t("Age"), a.age, b.age, { better: -1 })}
    ${stats.map((k) => row(t(STAT_LABEL[k]), a.stats[k], b.stats[k])).join("")}
    ${row(t("Market value ($K)"), transferFee(a), transferFee(b), { text: (v) => esc(formatMoney(v)), better: 0 })}
    ${row(t("Salary per season ($K)"), a.contract?.salary ?? 0, b.contract?.salary ?? 0, { better: -1 })}
    <tr><td>${formHTML(a)}</td><th scope="row">${t("Form")}</th><td>${formHTML(b)}</td></tr>
  </tbody></table>`;
}

/** Joueurs proposés en face : les siens, les suivis, puis les meilleurs du monde au même poste. */
function choices(p) {
  const mine = teamById(state.career.userTeamId)?.playerIds ?? [];
  const watched = (state.career.watchlist ?? []).map((w) => w.id);
  const top = Object.values(state.players).filter((x) => x.role !== "coach" && positionOf(x) === positionOf(p)).sort((a, b) => overall(b) - overall(a)).slice(0, 20).map((x) => x.id);
  return [...new Set([...mine, ...watched, ...top])].filter((id) => id !== p.id && findPerson(id)?.person?.role !== "coach" && findPerson(id));
}

export function openCompare(id) {
  const p = findPerson(id)?.person;
  if (!p) return;
  const list = choices(p);
  if (!list.length) return;
  dialog ??= document.body.appendChild(document.createElement("dialog"));
  const d = dialog;
  d.className = "team-dialog compare-dialog";
  const draw = (other) => {
    const options = list.map((x) => playerOption({ ...findPerson(x).person, id: x }, { selected: x === other })).join("");
    d.innerHTML = `<header class="ps-head"><h2>${t("Compare")}</h2><button type="button" class="btn btn--quiet ts-close" data-close aria-label="${t("Close")}">✕</button></header>
      <label class="compare-pick">${t("Compare {name} with", { name: esc(p.name) })} <select data-compare>${options}</select></label>${compareHTML(id, other)}`;
  };
  d.onclick = (e) => (e.target === d || e.target.closest("[data-close]")) && d.close();
  d.onchange = (e) => {
    if (!e.target.matches("[data-compare]")) return;
    draw(e.target.value);
    d.querySelector("[data-compare]").focus();
  };
  draw(list[0]);
  if (!d.open) d.showModal();
}
