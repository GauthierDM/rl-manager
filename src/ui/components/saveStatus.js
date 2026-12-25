// État de la sauvegarde : bandeau « Non sauvegardé » tant que la carrière n'est pas en ligne, et choix entre deux versions
// quand un autre onglet ou appareil a joué la même carrière (infra/supabase/careerSync.js).
import { $ } from "../../shared/dom.js";
import { getLang, t } from "../../shared/i18n/i18n.js";
import { seasonYear } from "../../domain/history/honours.js";

/** @param {{ onRetry: () => void, onKeepMine: () => void }} actions */
export function initSaveStatus({ onRetry, onKeepMine }) {
  $("save-status").addEventListener("click", (e) => {
    const act = e.target.closest("button[data-save]")?.dataset.save;
    if (act === "retry") onRetry();
    if (act === "keep") onKeepMine();
    if (act === "reload") location.reload();
  });
}

const button = (act, label) => `<button type="button" class="btn btn--quiet" data-save="${act}">${t(label)}</button>`;

/** @param {import("../../infra/supabase/saveQueue.js").SaveStatus} status */
export function showSaveStatus(status) {
  const bar = $("save-status");
  if (status === "saving") return; // le bandeau garde son message jusqu'au résultat de l'essai
  bar.hidden = status === "saved";
  if (status === "retrying") {
    bar.innerHTML = `<p><b>${t("Not saved.")}</b> ${t("The game tries again on its own. A copy is kept in this browser.")}</p>${button("retry", "Try now")}`;
  }
  if (status === "blocked") {
    bar.innerHTML = `<p><b>${t("Not saved.")}</b> ${t("This career was also played in another tab or on another device.")}</p>
      ${button("reload", "Load the other version")}${button("keep", "Keep this version")}`;
  }
}

const describe = (payload) => {
  const at = payload?.saveMeta?.at;
  const when = at ? new Date(at).toLocaleString(getLang()) : t("unknown date");
  return payload?.userTeamId ? t("Season {year}, saved on {date}", { year: seasonYear(payload.season), date: when }) : t("No career, saved on {date}", { date: when });
};

/**
 * Au chargement : la copie de ce navigateur n'a pas été envoyée et la version en ligne a changé depuis.
 * @returns {Promise<"cloud" | "local">}
 */
export function chooseSave({ cloud, local }) {
  const dialog = document.createElement("dialog");
  dialog.className = "release-dialog";
  dialog.addEventListener("cancel", (e) => e.preventDefault()); // il faut choisir
  dialog.innerHTML = `<form method="dialog">
    <h2>${t("Two versions of your career")}</h2>
    <p>${t("This browser holds a version that was never sent online, and the online version has changed since. Which one do you keep? The other one is lost.")}</p>
    <p><b>${t("Online")}</b> : ${describe(cloud)}<br><b>${t("This browser")}</b> : ${describe(local)}</p>
    <div class="release-actions">
      <button value="cloud" class="btn btn--secondary">${t("Keep the online version")}</button>
      <button value="local" class="btn btn--secondary">${t("Keep this browser’s version")}</button>
    </div>
  </form>`;
  document.body.append(dialog);
  return new Promise((resolve) => {
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(dialog.returnValue === "local" ? "local" : "cloud");
    });
    dialog.showModal();
  });
}
