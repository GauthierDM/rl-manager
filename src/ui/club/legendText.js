// Pourquoi ce joueur est une légende du club, en une phrase (domain/history/clubLegends.js).
import { t } from "../../shared/i18n/i18n.js";
import { seasonYear } from "../../domain/history/honours.js";

const TEXT = {
  games: (r) => t("{n} games for the club", { n: Math.round(r.value) }),
  worlds: (r) => (r.value === 1 ? t("one world title won here") : t("{n} world titles won here", { n: r.value })),
  majors: (r) => (r.value === 0 ? "" : r.value === 1 ? t("one Major won here") : t("{n} Majors won here", { n: r.value })),
  bestSeason: (r) => t(r.beaten ? "one of the best seasons in the club's history ({note} in {year})" : "the best season rating in the club's history ({note} in {year})", { note: r.value.toFixed(2), year: seasonYear(r.season) }),
  totalGoals: (r) => t("the club's top scorer ({n} goals)", { n: Math.round(r.value) }),
  totalSaves: (r) => t("the club's record for saves ({n})", { n: Math.round(r.value) }),
  awards: (r) => t("{n} individual award(s)", { n: r.value }),
  seasons: (r) => t("{n} seasons of loyalty", { n: r.value }),
};

/** Les deux raisons les plus fortes, en une phrase. La fidélité passe après les autres : les manches la disent déjà. */
export function legendReason(legend) {
  const loyalty = (r) => Number(r.key === "seasons");
  const [a, b] = [...legend.reasons].sort((x, y) => loyalty(x) - loyalty(y)).map((r) => TEXT[r.key](r)).filter(Boolean);
  const text = b ? t("{a} and {b}", { a, b }) : a ?? "";
  return text ? `${text[0].toUpperCase()}${text.slice(1)}.` : "";
}
