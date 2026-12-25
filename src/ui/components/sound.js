// Sons du match, fabriqués par le navigateur (Web Audio) : aucun fichier à télécharger, aucun droit à gérer.
// Le volume vient des réglages (shared/prefs.js) ; à 0, rien n'est joué.
import { getPrefs } from "../../shared/prefs.js";

let ctx = null;
let master = null;
let crowd = null;

function audio() {
  const Audio = globalThis.AudioContext;
  if (!Audio || getPrefs().volume <= 0) return null;
  if (!ctx) {
    ctx = new Audio();
    master = ctx.createGain();
    master.connect(ctx.destination);
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  master.gain.value = (getPrefs().volume / 100) ** 2 * 0.6;
  return ctx;
}

/** Bruit blanc filtré : foule, explosion. */
function noise(c, seconds) {
  const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buffer;
  return src;
}

function burst(c, { type = "bandpass", freq = 800, q = 0.7, gain = 0.5, attack = 0.02, length = 1 }) {
  const src = noise(c, length);
  const filter = c.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, c.currentTime);
  g.gain.exponentialRampToValueAtTime(gain, c.currentTime + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + length);
  src.connect(filter).connect(g).connect(master);
  src.start();
}

function tone(c, freq, start, length, gain = 0.25, type = "triangle") {
  const osc = c.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  const g = c.createGain();
  const at = c.currentTime + start;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(g).connect(master);
  osc.start(at);
  osc.stop(at + length + 0.05);
}

const SOUNDS = {
  goal: (c) => {
    burst(c, { type: "lowpass", freq: 220, gain: 0.9, length: 0.7 });
    burst(c, { freq: 1100, gain: 0.5, attack: 0.25, length: 2.2 });
  },
  save: (c) => burst(c, { freq: 1500, gain: 0.18, attack: 0.08, length: 0.6 }),
  demo: (c) => burst(c, { type: "lowpass", freq: 320, gain: 0.5, length: 0.35 }),
  horn: (c) => [0, 0.45].forEach((at) => [233, 311].forEach((f) => tone(c, f, at, 0.4, 0.2, "sawtooth"))),
  title: (c) => [523, 659, 784, 1047].forEach((f, i) => tone(c, f, i * 0.16, 0.7)),
};

/** Joue un son : goal, save, demo, horn (fin de manche), title (cérémonie). */
export function playSound(name) {
  const c = audio();
  if (c) SOUNDS[name]?.(c);
}

/** Rumeur du public pendant le match. */
export function startCrowd() {
  const c = audio();
  if (!c || crowd) return;
  const src = noise(c, 4);
  src.loop = true;
  const filter = c.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = 500;
  filter.Q.value = 0.4;
  const g = c.createGain();
  g.gain.value = 0.05;
  src.connect(filter).connect(g).connect(master);
  src.start();
  crowd = src;
}
export function stopCrowd() {
  crowd?.stop();
  crowd = null;
}
