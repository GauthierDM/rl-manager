// @ts-check
// Chargé avant chaque test (tests/runAll.js) : Math.random devient reproductible.
// TEST_SEED choisit la graine (1 par défaut) : la même graine rejoue exactement le même échec.
let a = Number(process.env.TEST_SEED ?? 1) >>> 0;

/** Générateur mulberry32. */
Math.random = () => {
  a = (a + 0x6d2b79f5) >>> 0;
  let x = Math.imul(a ^ (a >>> 15), a | 1);
  x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
};
