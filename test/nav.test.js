import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { GROUPS, TOOLS } from "../src/catalog.js";
import { buildSite } from "../scripts/build.js";

const PAGES = [
  ...TOOLS.map((tool) => [tool.path, tool.path === "/" ? "index.html" : `${tool.path.slice(1)}index.html`]),
  ["/about", "about.html"],
  ["/privacy", "privacy.html"],
];

function jsonLdBlocks(html) {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((match) => JSON.parse(match[1]));
}

function collectJsonLdTypes(node, types = []) {
  if (Array.isArray(node)) {
    for (const item of node) collectJsonLdTypes(item, types);
    return types;
  }
  if (node && typeof node === "object") {
    const type = node["@type"];
    if (Array.isArray(type)) types.push(...type);
    else if (typeof type === "string") types.push(type);
    for (const value of Object.values(node)) collectJsonLdTypes(value, types);
  }
  return types;
}

async function htmlFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await htmlFiles(full));
    else if (entry.name.endsWith(".html")) files.push(full);
  }
  return files;
}

test("every page has All calculators, search, and five open groups", async () => {
  const outDir = await mkdtemp(path.join(tmpdir(), "diy-nav-"));
  await buildSite({ outDir, siteUrl: "https://calc.example" });
  assert.equal(PAGES.length, 43);

  for (const [urlPath, file] of PAGES) {
    const html = await readFile(path.join(outDir, file), "utf8");
    assert.match(html, /class="all-calc-toggle[^"]*"[^>]*>All calculators/, urlPath);
    assert.equal(/>Tools</.test(html), false, urlPath);
    assert.equal(html.includes("tools-toggle"), false, urlPath);
    assert.match(html, /id="header-search"/, urlPath);
    assert.match(html, /placeholder="Search calculators"/, urlPath);
    assert.match(html, /id="all-calc-panel"/, urlPath);
    assert.match(html, /id="panel-search"/, urlPath);
    assert.equal((html.match(/<section class="nav-group">/g) || []).length, 5, urlPath);
    assert.equal(html.includes("<details class=\"nav-group\""), false, urlPath);
    for (const group of GROUPS) assert.ok(html.includes(`<h2>${group.name.replace(/&/g, "&amp;")}</h2>`), `${urlPath} ${group.name}`);
    const panel = html.match(/<nav class="all-calc-groups"[\s\S]*?<\/nav>/);
    assert.ok(panel, urlPath);
    assert.equal((panel[0].match(/data-nav-tool="/g) || []).length, 41, urlPath);
    assert.equal(html.includes('aria-current="page"'), urlPath !== "/about" && urlPath !== "/privacy" ? true : html.includes('aria-current="page"'), urlPath);
    if (TOOLS.some((tool) => tool.path === urlPath)) {
      assert.match(html, /aria-current="page"/, urlPath);
    }
    assert.equal(html.includes("googletagmanager.com/gtag/js"), false, urlPath);
    assert.match(html, /src="\/analytics\.js"/, urlPath);
    const inlineScripts = [...html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)];
    for (const match of inlineScripts) {
      assert.match(match[1], /type="application\/ld\+json"/, `${urlPath} inline script`);
    }
    const blocks = jsonLdBlocks(html);
    if (urlPath === "/about" || urlPath === "/privacy") {
      assert.equal(blocks.length, 0, urlPath);
    } else {
      assert.equal(blocks.length, 1, urlPath);
      const graph = blocks[0]["@graph"];
      assert.ok(Array.isArray(graph), urlPath);
      const types = graph.map((node) => node["@type"]);
      assert.ok(types.includes("BreadcrumbList"), urlPath);
      assert.ok(types.includes("WebApplication"), urlPath);
      assert.equal(types.includes("FAQPage"), false, urlPath);
      assert.equal(types.includes("HowTo"), false, urlPath);
      const tool = TOOLS.find((item) => item.path === urlPath);
      assert.match(html, /<section class="faq"><h2>Common questions<\/h2>/, urlPath);
      assert.ok(html.includes(`<h3>${tool.faqs[0].q.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")}</h3>`), urlPath);
    }
  }

  const analytics = await readFile(path.join(outDir, "analytics.js"), "utf8");
  assert.match(analytics, /G-CNM8XWJQTW/);
  assert.match(analytics, /googletagmanager\.com\/gtag\/js\?id=/);
  assert.match(analytics, /DOMContentLoaded/);
  assert.match(analytics, /setTimeout\(startAnalytics, 0\)/);
  assert.match(analytics, /gtag\("consent", "default"/);
  assert.match(analytics, /ad_storage: "denied"/);
  assert.match(analytics, /ad_user_data: "denied"/);
  assert.match(analytics, /ad_personalization: "denied"/);
  assert.match(analytics, /analytics_storage: "granted"/);
  assert.match(analytics, /allow_google_signals", false/);
  assert.match(analytics, /allow_ad_personalization_signals", false/);
  assert.match(analytics, /send_page_view: false/);
  assert.match(analytics, /gtag\("set", "send_page_view", false\)/);
  assert.match(analytics, /page_location/);
  assert.match(analytics, /url\.origin \+ url\.pathname/);
  assert.match(analytics, /gtag\("set", "page_location"/);
  assert.match(analytics, /site_language: "en"/);
  assert.equal(/\blanguage\s*:/.test(analytics), false);
  for (const eventName of ["tool_calculate", "unit_toggle", "copy_summary", "copy_link", "print_result", "share_tool", "nav_search_select", "nav_menu_select"]) {
    const app = await readFile(path.join(outDir, "app.js"), "utf8");
    assert.ok(app.includes(`"${eventName}"`) || analytics.includes(eventName), eventName);
  }

  const headers = await readFile(path.join(outDir, "_headers"), "utf8");
  assert.match(headers, /Referrer-Policy: strict-origin\n/);
  assert.equal(headers.includes("unsafe-inline"), false);
  assert.match(headers, /script-src 'self' https:\/\/www\.googletagmanager\.com https:\/\/static\.cloudflareinsights\.com/);
  assert.match(headers, /connect-src 'self' blob: https:\/\/www\.google-analytics\.com https:\/\/\*\.google-analytics\.com https:\/\/\*\.analytics\.google\.com https:\/\/www\.googletagmanager\.com https:\/\/www\.google\.com https:\/\/cloudflareinsights\.com/);
  assert.match(headers, /img-src 'self' data: blob: https:\/\/www\.google-analytics\.com/);
  assert.match(headers, /X-Frame-Options: DENY/);
  assert.match(headers, /Strict-Transport-Security:/);

  const privacy = await readFile(path.join(outDir, "privacy.html"), "utf8");
  assert.match(privacy, /All math runs in the browser/);
  assert.match(privacy, /Google Analytics 4/);
  assert.match(privacy, /_ga/);
  assert.equal(/completely (does not|do not) use (any )?cookies/i.test(privacy), false);
  assert.match(privacy, /anonymous visit statistics/);
});

test("built HTML has no FAQPage or HowTo JSON-LD and keeps WebApplication JSON-LD", async () => {
  const outDir = await mkdtemp(path.join(tmpdir(), "diy-jsonld-"));
  await buildSite({ outDir, siteUrl: "https://calc.example" });
  const files = await htmlFiles(outDir);
  assert.ok(files.length >= PAGES.length, `expected built HTML pages, got ${files.length}`);

  for (const file of files) {
    const html = await readFile(file, "utf8");
    const rel = path.relative(outDir, file);
    const blocks = jsonLdBlocks(html);
    for (const block of blocks) {
      const types = collectJsonLdTypes(block);
      assert.equal(types.includes("FAQPage"), false, rel);
      assert.equal(types.includes("HowTo"), false, rel);
    }
    for (const match of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      assert.equal(match[1].includes("FAQPage"), false, rel);
      assert.equal(match[1].includes("HowTo"), false, rel);
    }
  }

  for (const tool of TOOLS) {
    const file = tool.path === "/" ? "index.html" : `${tool.path.slice(1)}index.html`;
    const html = await readFile(path.join(outDir, file), "utf8");
    const types = jsonLdBlocks(html).flatMap((block) => collectJsonLdTypes(block));
    assert.ok(types.includes("WebApplication"), tool.path);
    assert.ok(types.includes("BreadcrumbList"), tool.path);
    assert.match(html, /<section class="faq"><h2>Common questions<\/h2>/, tool.path);
    assert.ok(html.includes(tool.faqs[0].q) || html.includes(tool.faqs[0].q.replace(/&/g, "&amp;")), tool.path);
  }
});
