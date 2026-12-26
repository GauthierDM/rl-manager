// Bilan de saison en image (1080 × 1350), dessiné dans le navigateur et téléchargé en PNG.
import { t, tr } from "../../shared/i18n/i18n.js";
import { state, teamById } from "../../app/state.js";
import { seasonYear } from "../../domain/history/honours.js";
import { generatedLogoSrc, hasLogoImage } from "../components/logo.js";
import { topText } from "../../shared/format.js";
import { placeRange } from "../../domain/competition/placeRange.js";

const COLORS = { bg: "#0b1220", panel: "#142036", ink: "#eef2f8", muted: "#93a1b8", accent: "#c8f02e" };
const image = (src) => new Promise((ok) => {
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = () => ok(null);
  img.src = src;
});

const placeOf = (event, id) => (event?.ranking?.indexOf(id) ?? -1) + 1;
/** Faits affichés : { label, value }. */
export function posterFacts(season, teamId) {
  const opens = season.splits.flatMap((s) => s.opens ?? []).map((o) => placeOf(o, teamId)).filter(Boolean);
  const place = (kind, n) => (n ? topText(placeRange(kind, n)) : t("Not qualified"));
  const mates = Object.entries(season.players).filter(([, s]) => s.games >= 10 && s.teamIds?.includes(teamId)).sort(([, a], [, b]) => b.score / b.games - a.score / a.games);
  const [bestId, best] = mates[0] ?? [];
  return [
    { label: t("Best Open"), value: opens.length ? place("open", Math.min(...opens)) : "-" },
    ...season.splits.map((s) => ({ label: tr(s.major?.name ?? ""), value: place("major", placeOf(s.major, teamId)) })),
    { label: t("World Championship"), value: place("worlds", placeOf(season.worlds, teamId)) },
    { label: t("Points"), value: String(season.totals[teamId] ?? 0) },
    { label: t("Player of the season"), value: bestId ? `${state.players[bestId]?.name ?? state.career.retired?.[bestId]?.name ?? "-"} (${(best.score / best.games).toFixed(2)})` : "-" },
  ];
}

export async function seasonPoster(season) {
  const teamId = season.userTeamId ?? state.career.userTeamId;
  const team = teamById(teamId);
  await document.fonts?.ready;
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const c = canvas.getContext("2d");
  c.fillStyle = COLORS.bg;
  c.fillRect(0, 0, 1080, 1350);
  c.fillStyle = COLORS.accent;
  c.fillRect(0, 0, 1080, 14);
  const file = team.logo ?? team.id;
  const real = !team.withdrawn && !state.career.invented && hasLogoImage(file);
  const logo = (await image(team.customLogo ?? (real ? `assets/logos/${file}.png` : generatedLogoSrc(team)))) ?? (await image(generatedLogoSrc(team)));
  if (logo) {
    const k = Math.min(260 / logo.width, 260 / logo.height);
    c.drawImage(logo, 80 + (260 - logo.width * k) / 2, 90 + (260 - logo.height * k) / 2, logo.width * k, logo.height * k);
  }
  const text = (value, x, y, size, { color = COLORS.ink, font = "Saira Condensed", weight = 800, max = 920, align = "left" } = {}) => {
    c.font = `${weight} ${size}px "${font}", sans-serif`;
    c.fillStyle = color;
    c.textAlign = align;
    c.fillText(value, x, y, max);
  };
  text(String(seasonYear(season.season)), 390, 210, 130, { color: COLORS.accent, max: 610 });
  text(team.name.toUpperCase(), 390, 310, 76, { max: 610 });
  const facts = posterFacts(season, teamId);
  facts.forEach((f, i) => {
    const y = 420 + i * 132;
    c.fillStyle = COLORS.panel;
    c.fillRect(80, y, 920, 112);
    text(f.label, 116, y + 70, 36, { color: COLORS.muted, font: "Albert Sans", weight: 600, max: 420 });
    text(f.value, 964, y + 76, 58, { align: "right", max: 460 });
  });
  text("RL MANAGER", 80, 1300, 34, { color: COLORS.muted });
  return new Promise((ok) => canvas.toBlob(ok, "image/png"));
}
