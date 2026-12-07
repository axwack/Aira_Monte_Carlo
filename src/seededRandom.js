/**
 * Seeded RNG option for Monte Carlo runs.
 * Default behaviour unchanged: if no seed provided, uses Math.random.
 * Usage: const rng = makeSeededRandom(seed); rng() returns [0,1).
 * Algorithm: mulberry32 — fast, good enough for MC, reproducible.
 */
export function mulberry32(a) {
  return function() {
    let t = (a += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeSeededRandom(seed) {
  if (seed === undefined || seed === null || seed === '') {
    return Math.random;
  }
  const s = typeof seed === 'number' ? seed : Number(seed);
  if (!Number.isFinite(s)) return Math.random;
  return mulberry32(Math.trunc(s) >>> 0);
}

/** Helper for tests: run a thunk with a seeded RNG and restore Math.random after. */
export function withSeededRandom(seed, fn) {
  const original = Math.random;
  try {
    Math.random = makeSeededRandom(seed);
    return fn();
  } finally {
    Math.random = original;
  }
}
