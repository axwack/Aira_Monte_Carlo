import { SP500 } from "./expectedReturn.js";

//#C0018
export const SAMPLE_START_YEAR = 1928;

export const SAMPLE_END_YEAR = 2025;

/*#C0122*/
export function resolveSampleRange(p) {
  const lo = Number(p?.mcRangeStart);
  const hi = Number(p?.mcRangeEnd);
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return null;
  const start = Math.max(0, Math.round(lo) - SAMPLE_START_YEAR);
  const end   = Math.min(SP500.length - 1, Math.round(hi) - SAMPLE_START_YEAR);
  if (end <= start) return null;                 // degenerate → full history
  if (start === 0 && end === SP500.length - 1) return null;  // full → fast path
  return { start, count: end - start + 1, lo: SAMPLE_START_YEAR + start, hi: SAMPLE_START_YEAR + end };
}

export const MC_PATHS = 3000;            //#C0013
export const MC_PATHS_LABEL = MC_PATHS.toLocaleString();      //#C0015
//#C0017
export const MC_PATH_MIN = 500;
export const MC_PATH_MAX = 20000;
