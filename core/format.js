// Échappe le HTML pour éviter qu'un nom d'équipe casse la page.
export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Ordinal : 1st, 2nd, 3rd, 4th...
export const ordinal = (n) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

// Plus petite puissance de 2 >= n.
export const nextPow2 = (n) => {
  let p = 1;
  while (p < n) p *= 2;
  return p;
};

// "Top N" selon la place : 1 -> Top 1 (winner), 5 -> Top 8, etc.
export const topText = (place) => (place === 1 ? "Top 1 (winner)" : `Top ${nextPow2(place)}`);

// Tri par points (objet id -> points), puis par rating.
export const sortByPoints = (list, points) =>
  [...list].sort((a, b) => points[b.id] - points[a.id] || b.rating - a.rating);