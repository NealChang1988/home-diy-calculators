import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { DISCLAIMER, EMAIL, SAVE_NOTE } from "../src/catalog.js";
import { buildSite } from "../scripts/build.js";

const PAGES = [
  ["/", "Paver Calculator – Pavers, Base Gravel & Sand", "index.html"],
  ["/mulch-calculator/", "Mulch Calculator – Cubic Yards & Bags", "mulch-calculator/index.html"],
  ["/gravel-calculator/", "Gravel Calculator – Cubic Yards, Tons & Bags", "gravel-calculator/index.html"],
  ["/paver-base-calculator/", "Paver Base Calculator – Gravel Base in Yards, Tons & Bags", "paver-base-calculator/index.html"],
  ["/paver-sand-calculator/", "Paver Sand Calculator – Bedding Sand in Bags & Tons", "paver-sand-calculator/index.html"],
  ["/pea-gravel-calculator/", "Pea Gravel Calculator – Yards, Tons & Bags", "pea-gravel-calculator/index.html"],
  ["/gravel-driveway-calculator/", "Gravel Driveway Calculator – How Much Gravel You Need", "gravel-driveway-calculator/index.html"],
  ["/asphalt-calculator/", "Asphalt Calculator – Estimate Asphalt Volume and Tons", "asphalt-calculator/index.html"],
  ["/rock-calculator/", "Rock Calculator – River Rock & Landscape Rock in Yards and Tons", "rock-calculator/index.html"],
  ["/sand-calculator/", "Sand Calculator – Cubic Yards, Tons & Bags", "sand-calculator/index.html"],
  ["/soil-calculator/", "Soil Calculator – Topsoil, Fill Dirt & Raised Beds", "soil-calculator/index.html"],
  ["/compost-calculator/", "Compost Calculator – Cubic Yards & Bags", "compost-calculator/index.html"],
  ["/pond-volume-calculator/", "Pond Volume Calculator – Estimate Water Volume from Pond Dimensions", "pond-volume-calculator/index.html"],
  ["/potting-mix-calculator/", "Potting Mix Calculator – Measure Soil Mix for Pots and Planters", "potting-mix-calculator/index.html"],
  ["/cubic-yard-calculator/", "Cubic Yard Calculator – Feet, Inches or Meters to Yards", "cubic-yard-calculator/index.html"],
  ["/cubic-feet-calculator/", "Cubic Feet Calculator – Volume in ft³, yd³ & m³", "cubic-feet-calculator/index.html"],
  ["/tons-to-cubic-yards/", "Tons to Cubic Yards Converter – Gravel, Sand & Soil", "tons-to-cubic-yards/index.html"],
  ["/sod-calculator/", "Sod Calculator – Square Feet, Pieces & Pallets", "sod-calculator/index.html"],
  ["/grass-seed-calculator/", "Grass Seed Calculator – Pounds of Seed for Your Lawn", "grass-seed-calculator/index.html"],
  ["/fence-calculator/", "Fence Calculator – Posts, Rails & Pickets", "fence-calculator/index.html"],
  ["/deck-board-calculator/", "Deck Board Calculator – How Many Decking Boards You Need", "deck-board-calculator/index.html"],
  ["/roofing-calculator/", "Roofing Calculator – Roof Squares & Shingle Bundles", "roofing-calculator/index.html"],
  ["/roof-pitch-calculator/", "Roof Pitch Calculator – Convert Rise and Run to Angle and Slope Length", "roof-pitch-calculator/index.html"],
  ["/siding-calculator/", "Siding Calculator – Square Feet & Squares of Siding", "siding-calculator/index.html"],
  ["/board-foot-calculator/", "Board Foot Calculator – Lumber Board Feet & Cost", "board-foot-calculator/index.html"],
  ["/plywood-calculator/", "Plywood Calculator – How Many Sheets You Need", "plywood-calculator/index.html"],
  ["/cutting-list-calculator/", "Cutting List Calculator – Plan Sheet Cuts and Offcuts", "cutting-list-calculator/index.html"],
  ["/linear-feet-calculator/", "Linear Feet Calculator – Total Length & Cost", "linear-feet-calculator/index.html"],
  ["/paint-calculator/", "Paint Calculator – Gallons of Paint for a Room", "paint-calculator/index.html"],
  ["/tile-calculator/", "Tile Calculator – Tiles & Boxes Needed", "tile-calculator/index.html"],
  ["/wallpaper-calculator/", "Wallpaper Calculator – How Many Rolls You Need", "wallpaper-calculator/index.html"],
  ["/drywall-calculator/", "Drywall Calculator – Sheets for Walls & Ceilings", "drywall-calculator/index.html"],
  ["/concrete-block-calculator/", "Concrete Block Calculator – Count Blocks for a Wall", "concrete-block-calculator/index.html"],
  ["/stud-calculator/", "Stud Calculator – Estimate Wall Framing Lumber", "stud-calculator/index.html"],
  ["/gallery-wall-layout/", "Gallery Wall Layout – Plan Frame Spacing and Hanging Positions", "gallery-wall-layout/index.html"],
  ["/flooring-calculator/", "Flooring Calculator – Boxes of Laminate, Vinyl or Hardwood", "flooring-calculator/index.html"],
  ["/carpet-calculator/", "Carpet Calculator – Square Feet & Square Yards", "carpet-calculator/index.html"],
  ["/insulation-calculator/", "Insulation Calculator – Rolls or Bags Needed", "insulation-calculator/index.html"],
  ["/wainscoting-calculator/", "Wainscoting Calculator – Panels, Sheets & Trim", "wainscoting-calculator/index.html"],
  ["/board-and-batten-calculator/", "Board and Batten Calculator – Spacing & Boards", "board-and-batten-calculator/index.html"],
  ["/baseboard-calculator/", "Baseboard Calculator – Linear Feet & Pieces", "baseboard-calculator/index.html"],
  ["/about", "About", "about.html"],
  ["/privacy", "Privacy Policy", "privacy.html"],
];

const BANNED = [
  /load-bearing/i,
  /load bearing/i,
  /footings?/i,
  /building code/i,
  /code compliance/i,
  /r-value/i,
  /r value/i,
  /\bjoists?\b/i,
  /\bstructural(ly)?\b/i,
  /span rating/i,
  /beam spacing/i,
  /post spacing/i,
];

function fileFor(urlPath) {
  return PAGES.find((page) => page[0] === urlPath)[2];
}

test("every page exists, titles match, and the shared page pieces are present", async () => {
  const outDir = await mkdtemp(path.join(tmpdir(), "diy-site-"));
  await buildSite({ outDir, siteUrl: "https://calc.example" });
  const sitemap = await readFile(path.join(outDir, "sitemap.xml"), "utf8");
  const locs = [...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)].map((match) => match[1]);
  assert.deepEqual(locs, PAGES.map(([urlPath]) => `https://calc.example${urlPath}`));
    assert.equal(locs.length, 43);

  for (const [urlPath, title, file] of PAGES) {
    const html = await readFile(path.join(outDir, file), "utf8");
    const encoded = title.replace(/&/g, "&amp;").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    assert.match(html, new RegExp(`<title>${encoded}</title>`), title);
    assert.match(html, /<html lang="en">/);
    assert.equal(html.includes("hreflang"), false, title);
    assert.equal(html.includes("<form"), false, title);
    if (urlPath.includes("asphalt") || urlPath.includes("pond-volume") || urlPath.includes("potting-mix") || urlPath.includes("roof-pitch") || urlPath.includes("cutting-list") || urlPath.includes("concrete-block") || urlPath.includes("stud-calculator") || urlPath.includes("gallery-wall")) {
      assert.ok(html.includes("Before you measure"), title);
      assert.ok(html.includes("Take it with you"), title);
      assert.ok(html.includes("Share this tool"), title);
    } else {
      assert.ok(html.includes(DISCLAIMER), title);
    }
    assert.ok(html.includes(`mailto:${EMAIL}`), title);
    assert.match(html, new RegExp(`property="og:title" content="${encoded}"`));
    assert.match(html, /property="og:description" content="[^"]+"/);
    assert.match(html, /property="og:image" content="https:\/\/calc\.example\/og\/[^"]+\.png"/);
    assert.match(html, new RegExp(`rel="canonical" href="https://calc\\.example${urlPath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`));
    const related = html.match(/<section class="related">[\s\S]*?<\/section>/);
    assert.ok(related, title);
    const links = related[0].match(/<a href="/g) || [];
    assert.ok(links.length >= 3 && links.length <= 5, `${title} related ${links.length}`);
    const safetyOk = html
      .replaceAll("This tool converts geometric measurements only. It does not provide structural, load-bearing, or building code guidance.", "")
      .replaceAll("This calculator counts materials only. It does not check structural safety.", "");
    for (const pattern of BANNED) assert.equal(pattern.test(safetyOk), false, `${title} ${pattern}`);
    assert.equal(html.includes("NaN"), false, title);
    assert.equal(html.includes("Infinity"), false, title);
  }

  const home = await readFile(path.join(outDir, "index.html"), "utf8");
  assert.ok(home.includes(SAVE_NOTE));
  assert.match(home, /id="clear"[^>]*>Clear</);
  assert.match(home, /id="reset"[^>]*>Reset to defaults</);
  assert.match(home, /id="copy-result"[^>]*>Copy result</);
  assert.match(home, /id="print-page"[^>]*>Print</);
  assert.match(home, />Pinterest</);
  assert.match(home, />Facebook</);
  assert.match(home, />Reddit</);
  assert.match(home, /id="native-share"/);
  assert.ok(home.includes(">951<"));
  assert.equal((home.match(/<a href="\/[^"]*" data-tool-name=/g) || []).length, 6);
  assert.equal((home.match(/<details class="group">/g) || []).length, 5);
  assert.equal(home.includes("<details class=\"group\" open"), false);
  assert.match(home, /id="tool-search"/);
  assert.match(home, /rel="manifest" href="\/manifest\.webmanifest"/);
  assert.match(home, /How to use it/);
  assert.match(home, /<th>Before<\/th><th>After<\/th>/);
  assert.match(home, /Common questions/);
  assert.equal(/beforeinstallprompt/.test(await readFile(path.join(outDir, "app.js"), "utf8")), false);
  assert.match(home, /id="search-live"/);
  assert.match(home, /No calculators match/);
  assert.match(home, /id="result-bar"/);
  assert.match(home, /id="print-summary"/);
  assert.match(home, /id="area-cap"/);
  assert.match(home, /id="native-share"[^>]*hidden/);
  assert.match(home, /id="share-pinterest"[^>]*target="_blank"[^>]*rel="noopener"/);
  const css = await readFile(path.join(outDir, "styles.css"), "utf8");
  assert.match(css, /\[hidden\]\s*\{\s*display:\s*none\s*!important/);
  for (const file of ["about.html", "privacy.html"]) {
    const page = await readFile(path.join(outDir, file), "utf8");
    assert.equal(page.includes("How to use it"), false, file);
    assert.equal(page.includes("951 pavers"), false, file);
    assert.equal(page.includes('id="calculator"'), false, file);
  }

  const headers = await readFile(path.join(outDir, "_headers"), "utf8");
  assert.match(headers, /form-action 'none'/);
  assert.equal(headers.includes("X-Robots-Tag"), false);
  const robots = await readFile(path.join(outDir, "robots.txt"), "utf8");
  assert.match(robots, /Allow: \//);
  assert.match(robots, /Sitemap: https:\/\/calc\.example\/sitemap\.xml/);
  assert.equal(robots.includes("Disallow: /"), false);
  const manifest = JSON.parse(await readFile(path.join(outDir, "manifest.webmanifest"), "utf8"));
  assert.equal(manifest.name, "Home DIY Material Calculators");
  assert.ok(manifest.icons.some((icon) => icon.sizes === "192x192"));
  assert.ok(manifest.icons.some((icon) => icon.sizes === "512x512"));
  const og = await readFile(path.join(outDir, "og", "paver.png"));
  assert.equal(og.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(og.readUInt32BE(16), 1200);
  assert.equal(og.readUInt32BE(20), 630);
  const icon = await readFile(path.join(outDir, "favicon-32.png"));
  assert.equal(icon.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal((await readFile(path.join(outDir, "ads.txt"), "utf8").catch(() => "")), "");
  void fileFor;
});

test("NOINDEX=1 bakes the noindex meta, robots disallow, and header", async () => {
  const outDir = await mkdtemp(path.join(tmpdir(), "diy-noindex-"));
  await buildSite({ outDir, siteUrl: "https://preview.example", noindex: true });
  const home = await readFile(path.join(outDir, "index.html"), "utf8");
  assert.match(home, /<meta name="robots" content="noindex">/);
  const robots = await readFile(path.join(outDir, "robots.txt"), "utf8");
  assert.match(robots, /Disallow: \/\n/);
  assert.equal(robots.includes("Allow: /"), false);
  const headers = await readFile(path.join(outDir, "_headers"), "utf8");
  assert.match(headers, /X-Robots-Tag: noindex, nofollow/);
  assert.match(headers, /form-action 'none'/);
});
