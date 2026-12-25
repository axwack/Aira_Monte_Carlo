/**
 * siteSeo.test.js — the crawlable files and the page titles, as a test.
 *
 * Before 2026-12-25 /robots.txt and /sitemap.xml both returned the home page's
 * HTML, so search engines got neither. The title said "AiRA Freedom Financial",
 * which does not say what the site is. These pin the fix.
 */
import fs from "fs";
import path from "path";

const pub = (f) => fs.readFileSync(path.join(__dirname, "..", "public", f), "utf8");
const TITLE = "Free Retirement Calculator With Monte Carlo Simulation | AiRA";

test("robots.txt allows crawling and points at the sitemap", () => {
  const r = pub("robots.txt");
  expect(r).toMatch(/User-agent:\s*\*/i);
  expect(r).toMatch(/Allow:\s*\//i);
  expect(r).toMatch(/Sitemap:\s*https:\/\/aira\.tiredtoretire\.com\/sitemap\.xml/);
});

test("sitemap.xml lists the six public pages and parses as XML", () => {
  const x = pub("sitemap.xml");
  const locs = [...x.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  expect(locs.map((u) => u.replace("https://aira.tiredtoretire.com", "")))
    .toEqual(["/", "/compare", "/pricing", "/methodology", "/verification", "/contribute"]);
  expect(x.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
  expect(x.trim().endsWith("</urlset>")).toBe(true);
});

test("the home page title says what the site is, and the social titles match", () => {
  const h = pub("index.html");
  expect(h).toContain(`<title>${TITLE}</title>`);
  expect(h).toContain(`<meta property="og:title" content="${TITLE}" />`);
  expect(h).toContain(`<meta name="twitter:title" content="${TITLE}" />`);
  expect(h).not.toContain("<title>AiRA Freedom Financial</title>");
});

test("the pricing page no longer offers credits for the report and links /compare", () => {
  const p = pub("pricing.html");
  expect(p).toContain("$9 once. Credits do not open it.");
  expect(p).not.toMatch(/250 credits/);
  expect(p).toContain('href="/compare"');
  expect(p).toMatch(/How Do You Compare\?/);
});
