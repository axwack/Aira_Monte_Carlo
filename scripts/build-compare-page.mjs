#!/usr/bin/env node
/**
 * Fills the table rows in public/compare.html from src/compare/peerData.json.
 *
 * The peer file holds 19 percentile points per group (5th, 10th ... 95th) and
 * index 9 is the median. The numbers are never copied by hand: publish the
 * page with `node scripts/build-compare-page.mjs` and `src/comparePage.test.js`
 * fails if the page and the file disagree.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PEERS = JSON.parse(fs.readFileSync(path.join(ROOT, "src/compare/peerData.json"), "utf8"));
const PAGE = path.join(ROOT, "public/compare.html");

const MEDIAN = 9; // 5th, 10th ... 95th -> index 9 is the 50th percentile
const BANDS = [[25, 34], [35, 44], [45, 54], [55, 64], [65, 74], [75, null]];
const bandLabel = ([from, to]) => (to == null ? `${from} and older` : `${from} to ${to}`);
const money = (v) => `$${Math.round(v).toLocaleString("en-US")}`;
const group = (household, [from, to]) =>
  PEERS.find((g) => g.household === household && g.from === from && (g.to ?? null) === to);

export function peerRows() {
  return BANDS.map((band) => {
    const couple = group("couple", band);
    const single = group("single", band);
    if (!couple || !single) throw new Error(`no peer group for ${bandLabel(band)}`);
    return `      <tr><th scope="row">${bandLabel(band)}</th>`
      + `<td>${money(couple.netWorth[MEDIAN])}</td>`
      + `<td>${money(couple.retirement[MEDIAN])}</td>`
      + `<td>${money(single.netWorth[MEDIAN])}</td>`
      + `<td>${money(single.retirement[MEDIAN])}</td></tr>`;
  }).join("\n");
}

const START = "<!-- peer-rows:start -->";
const END = "<!-- peer-rows:end -->";

export function fillPage(html) {
  const a = html.indexOf(START), b = html.indexOf(END);
  if (a < 0 || b < 0 || b < a) throw new Error("compare.html is missing the peer-rows markers");
  return html.slice(0, a + START.length) + "\n" + peerRows() + "\n" + html.slice(b);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const html = fs.readFileSync(PAGE, "utf8");
  fs.writeFileSync(PAGE, fillPage(html));
  console.log(`compare.html: ${BANDS.length} rows from src/compare/peerData.json (index ${MEDIAN})`);
}
