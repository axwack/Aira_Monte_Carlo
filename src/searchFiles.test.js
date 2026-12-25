import fs from "fs";
import path from "path";

const pub = (f) => path.join(__dirname, "../public", f);
const read = (f) => fs.readFileSync(pub(f), "utf8");
const SITE = "https://aira.tiredtoretire.com";

test("the sitemap lists exactly the public pages, each with a matching canonical address", () => {
  const urls = [...read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const pages = fs.readdirSync(pub(".")).filter((f) => f.endsWith(".html"));
  expect(urls.sort()).toEqual(pages.map((f) => `${SITE}/${f === "index.html" ? "" : f.replace(".html", "")}`).sort());
  for (const f of pages) {
    const canonical = read(f).match(/<link\s+rel="canonical"\s+href="([^"]+)"/)[1];
    expect(urls).toContain(canonical);
    expect(read(f)).not.toMatch(/noindex/);
  }
});

test("robots.txt lets crawlers in and points to the sitemap", () => {
  expect(read("robots.txt")).toContain(`Sitemap: ${SITE}/sitemap.xml`);
  expect(read("robots.txt")).not.toMatch(/^Disallow: \/\s*$/m);
});

test("the home page says what AiRA is, even without JavaScript", () => {
  expect(read("index.html")).toMatch(/<title>Free Retirement Calculator/);
  expect(read("index.html").match(/<noscript>(.*?)<\/noscript>/s)[1]).toMatch(/<h1>.*Retirement Calculator/s);
});
