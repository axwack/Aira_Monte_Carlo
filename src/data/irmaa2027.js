import { IRMAA_2026 } from "./irmaa2026.js";

// Same shape and meaning as IRMAA_2026: `m` is the MAGI floor of each tier (MFJ),
// `f` the ANNUAL surcharge for a two-person household, Part B plus Part D.
// Source: CMS fact sheet "2027 Medicare Parts A & B Premiums and Deductibles"
// (17 Nov 2026), https://www.cms.gov/newsroom/fact-sheets/2027-medicare-parts-b-premiums-deductibles
//   Part B surcharge / person / month: 83.70, 209.40, 335.00, 460.60, 502.40
//   Part D surcharge / person / month: 15.40,  39.70,  64.00,  88.30,  96.40
//   summed and doubled over 12 months: 2,378.40 / 5,978.40 / 9,576 / 13,173.60 / 14,371.20
// Single-filer thresholds are half the MFJ ones (112k/141k/177k/212k), with the
// top tier fixed at $500,000 single / $750,000 MFJ, so no separate single table.
export const IRMAA_2027 = [
  { m: 224000, f: 2378.4 },
  { m: 282000, f: 5978.4 },
  { m: 354000, f: 9576 },
  { m: 424000, f: 13173.6 },
  { m: 750000, f: 14371.2 },
];

// The published table to start from for a plan year, and the year it is
// denominated in. 2027 and later inflate forward from the 2027 table;
// earlier years use the 2026 table. (2026 -> 2027 is the real published step.)
export function irmaaTableFor(yr) {
  return yr >= 2027
    ? { rows: IRMAA_2027, baseYear: 2027 }
    : { rows: IRMAA_2026, baseYear: 2026 };
}
