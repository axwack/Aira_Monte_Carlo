/**
 * Yearly limits, checked by hand against the official page linked on each row.
 * Free and the same for everyone, so no AI is involved. Update every November:
 * add the new year, re-read each source, then change LIMITS_CHECKED_ON.
 */
export const LIMITS_CHECKED_ON = "2026-12-24";
export const LIMITS_YEARS = [2026, 2027];

const IRS_PLANS = "https://www.irs.gov/newsroom/401k-limit-increases-to-25500-for-2027-ira-limit-remains-7500";
const IRS_NOTICE = "https://www.irs.gov/pub/irs-drop/n-26-66.pdf";
const IRS_TAX = "https://www.irs.gov/pub/irs-drop/rp-26-35.pdf";
const IRS_HSA = "https://www.irs.gov/pub/irs-drop/rp-26-24.pdf";
const SSA = "https://www.federalregister.gov/documents/2026/10/26/2026-21796/cost-of-living-increase-and-other-determinations-for-2027";

const CMS = "https://www.cms.gov/newsroom/fact-sheets/2027-medicare-parts-b-premiums-deductibles";

/** `values` follow LIMITS_YEARS. */
export const LIMITS = [
  { group: "Saving", rows: [
    { label: "401(k) Or 403(b)", values: ["$24,500", "$25,500"], source: ["IRS", IRS_PLANS] },
    { label: "Extra At 50 Or Older", values: ["$8,000", "$8,500"], source: ["IRS", IRS_PLANS] },
    { label: "Extra At Ages 60 To 63, Instead", values: ["$11,250", "$11,750"], source: ["IRS", IRS_NOTICE] },
    { label: "IRA", values: ["$7,500", "$7,500"], source: ["IRS", IRS_PLANS] },
    { label: "IRA Extra At 50 Or Older", values: ["$1,100", "$1,100"], source: ["IRS", IRS_PLANS] },
    { label: "HSA, Self-Only", values: ["$4,400", "$4,500"], source: ["IRS", IRS_HSA] },
    { label: "HSA, Family", values: ["$8,750", "$9,000"], source: ["IRS", IRS_HSA] },
  ] },
  { group: "Taxes", rows: [
    { label: "Standard Deduction, Single", values: ["$16,100", "$16,600"], source: ["IRS", IRS_TAX] },
    { label: "Standard Deduction, Joint", values: ["$32,200", "$33,200"], source: ["IRS", IRS_TAX] },
    { label: "0% Capital Gains Up To, Single", values: ["$49,450", "$51,050"], source: ["IRS", IRS_TAX] },
    { label: "0% Capital Gains Up To, Joint", values: ["$98,900", "$102,100"], source: ["IRS", IRS_TAX] },
    { label: "Charitable Gift From An IRA", values: ["$111,000", "$114,000"], source: ["IRS", IRS_NOTICE] },
  ] },
  { group: "Social Security", rows: [
    { label: "Yearly Raise (COLA)", values: ["2.8%", "3.6%"], source: ["SSA", SSA] },
    { label: "Earnings Limit Before Full Retirement Age", values: ["$24,480", "$25,560"], source: ["SSA", SSA] },
    { label: "Earnings Taxed Up To", values: ["$184,500", "$192,300"], source: ["SSA", SSA] },
  ] },
  { group: "Medicare", rows: [
    { label: "Part B Monthly Premium", values: ["$202.90", "$209.40"], source: ["CMS", CMS] },
    { label: "Income Where Surcharges Start, Single", values: ["$109,000", "$112,000"], source: ["CMS", CMS] },
    { label: "Income Where Surcharges Start, Joint", values: ["$218,000", "$224,000"], source: ["CMS", CMS] },
  ] },
];
