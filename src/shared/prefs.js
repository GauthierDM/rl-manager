// Réglages d'affichage gardés dans ce navigateur (pas dans la carrière) : son, animations, taille du texte, couleurs, vitesse.
const KEY = "rlManager.prefs";
export const PREF_DEFAULTS = { volume: 40, motion: "auto", text: 100, palette: "default", speed: 1, matchLayout: 2 };

function read() {
  try {
    return { ...PREF_DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return { ...PREF_DEFAULTS };
  }
}
let prefs = typeof localStorage === "undefined" ? { ...PREF_DEFAULTS } : read();

export const getPrefs = () => prefs;
export function setPref(key, value) {
  prefs = { ...prefs, [key]: value };
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* stockage bloqué : le réglage vaut pour cette visite */
  }
  applyPrefs();
  dispatchEvent(new Event("prefs"));
}

/** Couleurs des deux équipes en match : bleu et orange, ou une paire que les daltoniens distinguent mieux. */
export const sideColors = () => (prefs.palette === "colorblind" ? ["#56b4e9", "#f0e442"] : ["#3d8bfd", "#ff8a1f"]);
export const reducedMotion = () => prefs.motion === "reduced" || (prefs.motion === "auto" && matchMedia("(prefers-reduced-motion: reduce)").matches);

/** Pose les réglages sur la page (attributs lus par styles/career.css). */
export function applyPrefs() {
  const root = document.documentElement;
  // Texte agrandi : taille fixe, et les pages défilent. Sinon la taille suit la fenêtre sur ordinateur (ui/components/fit.js).
  root.style.fontSize = prefs.text > 100 ? `${prefs.text}%` : "";
  root.style.setProperty("--text-scale", String(Math.min(1, prefs.text / 100)));
  root.dataset.motion = reducedMotion() ? "reduced" : "full";
  root.dataset.palette = prefs.palette;
  const [a, b] = sideColors();
  root.style.setProperty("--side-a", a);
  root.style.setProperty("--side-b", b);
}
