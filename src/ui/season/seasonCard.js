// Carte de saison à collectionner (1080 × 1512), dessinée dans le navigateur : fin de saison, panthéon et téléchargement.
import { t, tr } from "../../shared/i18n/i18n.js";
import { ordinal, topText } from "../../shared/format.js";
import { state, teamById } from "../../app/state.js";
import { seasonYear } from "../../domain/history/honours.js";
import { findPerson } from "../../domain/history/people.js";
import { seasonRecap } from "../../domain/history/seasonRecap.js";
import { generatedLogoSrc, hasLogoImage } from "../components/logo.js";
import { faceSource, faceThen } from "../components/face.js";

const W = 1080, H = 1512;
const COLORS = { top: "#1c4686", bottom: "#0b2348", dark: "#07162e", ink: "#eef2f8", soft: "#c3cde0", lime: "#c8f02e", limeInk: "#05092a" };
const TITLE = "Bricolage Grotesque", BODY = "Albert Sans";

const image = (src) => new Promise((ok) => {
  if (!src) return ok(null);
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = () => ok(null);
  img.src = src;
});

async function logoOf(team) {
  const file = team.logo ?? team.id;
  const real = !team.withdrawn && !state.career.invented && hasLogoImage(file);
  return (await image(team.customLogo ?? (real ? `assets/logos/${file}.png` : generatedLogoSrc(team)))) ?? image(generatedLogoSrc(team));
}

/** Dessine la carte d'une saison de career.history. @returns {Promise<HTMLCanvasElement>} */
export async function drawSeasonCard(season) {
  const team = teamById(season.userTeamId ?? state.career.userTeamId);
  const recap = seasonRecap(season, team, state.teams);
  await Promise.all([document.fonts?.load(`800 60px "${TITLE}"`), document.fonts?.load(`600 30px "${BODY}"`)]).catch(() => {});
  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const c = canvas.getContext("2d");
  const text = (value, x, y, size, { color = COLORS.ink, font = BODY, weight = 600, max = W - 120, align = "left" } = {}) => {
    c.font = `${weight} ${size}px "${font}", sans-serif`;
    c.fillStyle = color;
    c.textAlign = align;
    c.fillText(value, x, y, max);
  };
  c.beginPath();
  c.roundRect(0, 0, W, H, 60);
  c.clip();
  const sky = c.createLinearGradient(0, 0, 0, 1000);
  sky.addColorStop(0, COLORS.top);
  sky.addColorStop(1, COLORS.bottom);
  c.fillStyle = sky;
  c.fillRect(0, 0, W, H);

  // Trio : le meilleur devant, au milieu.
  const faces = await Promise.all(recap.mates.map((m) => image(faceSource(findPerson(m.id)?.person, faceThen(season, m.id)))));
  const spots = [[190, 700], [-110, 600], [590, 600]];
  for (const i of [1, 2, 0]) if (faces[i]) c.drawImage(faces[i], spots[i][0], 1000 - spots[i][1], spots[i][1], spots[i][1]);

  // Les autres qui ont joué (remplaçants, partis en cours de saison, coach) : une rangée de petits portraits sous l'en-tête.
  const others = await Promise.all(recap.mates.slice(3).map((m) => image(faceSource(findPerson(m.id)?.person, faceThen(season, m.id)))));
  const slot = Math.min(190, (W - 112) / Math.max(1, others.length));
  others.forEach((face, i) => {
    const x = W / 2 + (i - (others.length - 1) / 2) * slot, size = Math.min(130, slot);
    if (face) c.drawImage(face, x - size / 2, 180, size, size);
    text(findPerson(recap.mates[i + 3].id)?.person?.name ?? "", x, 180 + size + 28, 24, { align: "center", max: slot - 10 });
  });

  const logo = await logoOf(team);
  if (logo) {
    const k = Math.min(120 / logo.width, 120 / logo.height);
    c.drawImage(logo, 56 + (120 - logo.width * k) / 2, 48 + (120 - logo.height * k) / 2, logo.width * k, logo.height * k);
  }
  text(team.name, 204, 104, 58, { font: TITLE, weight: 800, max: 600 });
  text(`RLCS ${seasonYear(season.season)}`, 204, 154, 34, { color: COLORS.soft });
  if (recap.rank) text(ordinal(recap.rank), W - 56, 136, 104, { font: TITLE, weight: 800, align: "right", max: 240 });

  c.fillStyle = COLORS.lime;
  c.fillRect(0, 1000, W, 286);
  // Ancienne saison dont les points n'ont pas été gardés : la place seule, sinon le meilleur tournoi.
  const headline = recap.rank ? t(recap.points == null ? "{rank} in {region}" : "{rank} in {region}, {n} points", { rank: ordinal(recap.rank), region: team.region, n: recap.points ?? 0 })
    : recap.best?.range ? `${topText(recap.best.range)}, ${tr(recap.best.name)}` : "";
  text(headline, 56, 1088, 74, { font: TITLE, weight: 800, color: COLORS.limeInk });
  const step = (W - 112) / recap.events.length;
  recap.events.forEach((e, i) => {
    const x = 56 + step * (i + 0.5);
    text(e.range ? topText(e.range) : "–", x, 1192, 30, { font: TITLE, weight: 800, color: COLORS.limeInk, align: "center", max: step - 8 });
    text(tr(e.name), x, 1234, 23, { color: COLORS.limeInk, align: "center", max: step - 8 });
  });

  c.fillStyle = COLORS.dark;
  c.fillRect(0, 1286, W, H - 1286);
  const star = recap.mates[0];
  const facts = [
    [recap.goals, t("goals")], [recap.games, t("games")], ...(star ? [[star.note.toFixed(2), findPerson(star.id)?.person?.name ?? ""]] : []),
    ...(recap.board ? [[`${recap.board.to} %`, t("board trust")]] : []),
  ];
  facts.forEach(([value, label], i) => {
    const x = 56 + (i * (W - 112)) / facts.length;
    text(String(value), x, 1384, 74, { font: TITLE, weight: 800, max: 230 });
    text(label, x, 1434, 30, { color: COLORS.soft, max: 230 });
  });
  return canvas;
}

const toBlob = (/** @type {HTMLCanvasElement} */ canvas) => /** @type {Promise<Blob | null>} */ (new Promise((ok) => canvas.toBlob(ok, "image/png")));

/** Télécharge la carte d'une saison en image. */
export async function downloadSeasonCard(season) {
  const blob = await toBlob(await drawSeasonCard(season));
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement("a"), { href: url, download: `rl-manager-${seasonYear(season.season)}.png` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
