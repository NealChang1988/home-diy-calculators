import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { evaluate, lineValue } from "../src/calculate.js";
import { exampleInput, TOOLS } from "../src/catalog.js";
import { BATCH1_IDS, COUNT_NOTE, MATERIAL_NOTE, PITCH_NOTE } from "../src/batch1.js";
import { guideWordCount } from "../src/batch1-catalog.js";
import { buildSite } from "../scripts/build.js";

const NEW = TOOLS.filter((tool) => BATCH1_IDS.includes(tool.id));

test("batch 1 worked examples match the published numbers", () => {
  const asphalt = evaluate("asphalt", exampleInput(NEW.find((tool) => tool.id === "asphalt")));
  assert.equal(lineValue(asphalt, "Area"), "324 sq ft");
  assert.equal(lineValue(asphalt, "Volume"), "54 cu ft");
  assert.equal(lineValue(asphalt, "Cubic yards"), "2.000 cu yd");
  assert.equal(lineValue(asphalt, "Weight"), "8,100 lb");
  assert.equal(lineValue(asphalt, "US short tons"), "4.05 US short tons");

  const pitch = evaluate("roof-pitch", exampleInput(NEW.find((tool) => tool.id === "roof-pitch")));
  assert.equal(lineValue(pitch, "Pitch per 12"), "6:12");
  assert.equal(lineValue(pitch, "Ratio"), "1:2");
  assert.equal(lineValue(pitch, "Percent grade"), "50.00%");
  assert.equal(lineValue(pitch, "Angle"), "26.57°");
  assert.equal(lineValue(pitch, "Slope length"), "13.42 ft");
  const inches = evaluate("roof-pitch", {
    mode: "rise-run",
    riseFt: 0.5,
    runFt: 12,
    riseLabel: "6 in",
    runLabel: "12 ft",
  });
  assert.equal(lineValue(inches, "Pitch per 12"), "0.5:12");
  assert.equal(lineValue(inches, "Percent grade"), "4.17%");
  assert.equal(lineValue(inches, "Angle"), "2.39°");
  assert.equal(lineValue(inches, "Slope length"), "12.01 ft");
  assert.equal(lineValue(inches, "Rise"), "6 in");
  assert.equal(lineValue(inches, "Run"), "12 ft");
  assert.match(inches.formula, /6 in ÷ 12 ft/);
  assert.match(inches.diagram, /rise 6 in/);
  assert.match(inches.diagram, /run 12 ft/);
  const metricPitch = evaluate("roof-pitch", { ...exampleInput(NEW.find((tool) => tool.id === "roof-pitch")), unit: "metric" });
  assert.equal(lineValue(metricPitch, "Rise"), "1.8288 m");
  assert.equal(lineValue(metricPitch, "Run"), "3.6576 m");
  assert.equal(lineValue(metricPitch, "Slope length"), "4.09 m");

  const block = evaluate("concrete-block", exampleInput(NEW.find((tool) => tool.id === "concrete-block")));
  assert.equal(lineValue(block, "Wall area"), "128 sq ft");
  assert.equal(lineValue(block, "Net area"), "96 sq ft");
  assert.equal(lineValue(block, "Blocks"), "108");
  assert.equal(lineValue(block, "Blocks per course"), "12");
  assert.equal(lineValue(block, "Courses"), "12");

  const gallery = evaluate("gallery-wall", exampleInput(NEW.find((tool) => tool.id === "gallery-wall")));
  assert.equal(lineValue(gallery, "Group width"), "54 in");
  assert.equal(lineValue(gallery, "Group height"), "43 in");
  assert.equal(lineValue(gallery, "Left margin"), "33 in");
  assert.equal(lineValue(gallery, "Group top"), "81.5 in");
  assert.equal(lineValue(gallery, "Top-row nail height"), "77.5 in");
  const resized = evaluate("gallery-wall", {
    wallWIn: 120, wallHIn: 96, cols: 3, rows: 2, gapIn: 3, centerIn: 60, dropIn: 4,
    frames: Array.from({ length: 6 }, (_, index) => ({ w: 14, h: 12, col: index % 3, row: Math.floor(index / 3) })),
  });
  assert.equal(lineValue(resized, "Group width"), "48 in");
  assert.equal(lineValue(resized, "Group height"), "27 in");
  const tooWide = evaluate("gallery-wall", {
    wallWIn: 120, wallHIn: 96, cols: 3, rows: 2, gapIn: 3, centerIn: 60, dropIn: 4,
    frames: Array.from({ length: 6 }, (_, index) => ({ w: 50, h: 20, col: index % 3, row: Math.floor(index / 3) })),
  });
  assert.equal(tooWide.ok, false);
  assert.match(tooWide.errors[0].message, /outside the wall/);

  const pond = evaluate("pond-volume", exampleInput(NEW.find((tool) => tool.id === "pond-volume")));
  assert.equal(lineValue(pond, "Volume"), "96 cu ft");
  assert.equal(lineValue(pond, "US gallons"), "718.13 US gallons");
  assert.equal(lineValue(pond, "Liters"), "2,718.42 L");

  const stud = evaluate("stud", exampleInput(NEW.find((tool) => tool.id === "stud")));
  assert.equal(lineValue(stud, "Wall length"), "144 in");
  assert.equal(lineValue(stud, "Studs"), "10");
  assert.equal(lineValue(stud, "Plate length"), "36 ft");
  assert.equal(lineValue(stud, "Plate boards"), "5");

  const cut = evaluate("cutting-list", exampleInput(NEW.find((tool) => tool.id === "cutting-list")));
  assert.equal(lineValue(cut, "Sheets"), "2");
  assert.equal(lineValue(cut, "Pieces on sheet 1"), "6");
  assert.equal(lineValue(cut, "Pieces on sheet 2"), "2");
  assert.match(cut.formula, /Width: 3 × 30 \+ 2 × 0\.125 = 90\.25 in ≤ 96 in/);
  assert.match(cut.formula, /Height: 2 × 23 \+ 1 × 0\.125 = 46\.125 in ≤ 48 in/);
  assert.match(cut.formula, /6 pieces\/sheet → ceil\(8 ÷ 6\) = 2 sheets/);

  const pot = evaluate("potting-mix", exampleInput(NEW.find((tool) => tool.id === "potting-mix")));
  assert.equal(lineValue(pot, "Fill volume"), "3,200 cu in");
  assert.equal(lineValue(pot, "Volume"), "1.85 cu ft");
  assert.equal(lineValue(pot, "Liters"), "52.44 L");
  assert.equal(lineValue(pot, "Bags"), "2");
  assert.match(lineValue(pot, "Base mix"), /1,600 cu in/);
  assert.match(lineValue(pot, "Compost"), /800 cu in/);
});

test("US to metric to US keeps the same physical batch 1 results", () => {
  for (const tool of NEW) {
    const input = exampleInput(tool);
    const us = evaluate(tool.id, { ...input, unit: "us" });
    const metric = evaluate(tool.id, { ...input, unit: "metric" });
    const back = evaluate(tool.id, { ...input, unit: "us" });
    assert.equal(us.ok, true, tool.id);
    assert.equal(metric.ok, true, tool.id);
    assert.deepEqual(back.lines.map((line) => line.value), us.lines.map((line) => line.value), tool.id);
    if (tool.id === "concrete-block") assert.equal(lineValue(metric, "Blocks"), lineValue(us, "Blocks"));
    if (tool.id === "stud") assert.equal(lineValue(metric, "Studs"), lineValue(us, "Studs"));
    if (tool.id === "cutting-list") assert.equal(lineValue(metric, "Sheets"), lineValue(us, "Sheets"));
    if (tool.id === "potting-mix") assert.equal(lineValue(metric, "Bags"), lineValue(us, "Bags"));
    if (tool.id === "gallery-wall") assert.equal(lineValue(metric, "Frames"), lineValue(us, "Frames"));
  }
});

test("batch 1 validation blocks stale output", () => {
  assert.equal(evaluate("roof-pitch", { mode: "rise-run", riseFt: 6, runFt: 0 }).ok, false);
  assert.match(evaluate("roof-pitch", { mode: "rise-run", riseFt: 6, runFt: 0 }).errors[0].message, /run greater than 0/);
  assert.equal(evaluate("roof-pitch", { mode: "angle", angleDeg: 90, runFt: 12 }).ok, false);
  assert.match(evaluate("roof-pitch", { mode: "angle", angleDeg: 90, runFt: 12 }).errors[0].message, /less than 90/);
  assert.equal(evaluate("concrete-block", {
    lengthFt: 16, heightFt: 8, blockLIn: 16, blockHIn: 8, wastePct: 0,
    openings: [{ widthFt: 20, heightFt: 10 }],
  }).ok, false);
  const oversized = evaluate("cutting-list", {
    sheetWIn: 96, sheetHIn: 48, kerfIn: 0.125, trimIn: 0, rotate: false,
    parts: [{ w: 50, h: 50, count: 1 }],
  });
  assert.equal(oversized.ok, true);
  assert.equal(oversized.blocked, true);
  assert.equal(evaluate("cutting-list", {
    sheetWIn: 96, sheetHIn: 48, kerfIn: 0.125, trimIn: 0, rotate: false,
    parts: [{ w: 10, h: 10, count: 201 }],
  }).ok, false);
  assert.equal(evaluate("gallery-wall", {
    wallWIn: 120, wallHIn: 96, cols: 3, rows: 2, gapIn: 3, centerIn: 60, dropIn: 4,
    frames: Array.from({ length: 21 }, () => ({ w: 16, h: 20 })),
  }).ok, false);
  const tooMany = evaluate("gallery-wall", {
    wallWIn: 120, wallHIn: 96, cols: 7, rows: 3, gapIn: 3, centerIn: 60, dropIn: 4,
    frames: Array.from({ length: 6 }, () => ({ w: 16, h: 20 })),
  });
  assert.equal(tooMany.ok, false);
  assert.match(tooMany.errors[0].message, /Maximum 20 frames/);
  assert.equal(evaluate("roof-pitch", { mode: "rise-run", riseFt: 6, runFt: 1000001 }).ok, false);
  assert.match(evaluate("roof-pitch", { mode: "rise-run", riseFt: 6, runFt: 1000001 }).errors[0].message, /1,000,000/);
  const soil = evaluate("potting-mix", {
    groups: [{ shape: "rect", lengthIn: 20, widthIn: 10, depthIn: 8, qty: 2 }],
    existingCuIn: 4000, bagFt3: 1, wastePct: 0,
    mix: [{ name: "Base mix", ratio: 2, on: true }],
  });
  assert.equal(soil.ok, false);
  assert.match(soil.errors[0].message, /Existing soil is larger/);
});

test("batch 1 pages keep safety notes, word count, sitemap, and CSP", async () => {
  const outDir = await mkdtemp(path.join(tmpdir(), "diy-batch1-"));
  await buildSite({ outDir, siteUrl: "https://calc.example" });
  const sitemap = await readFile(path.join(outDir, "sitemap.xml"), "utf8");
  const locs = [...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)].map((match) => match[1]);
  assert.equal(locs.length, 43);
  assert.equal(new Set(locs).size, 43);
  for (const tool of NEW) {
    assert.ok(locs.includes(`https://calc.example${tool.path}`), tool.path);
    assert.ok(guideWordCount(tool.id) >= 800, `${tool.id} words ${guideWordCount(tool.id)}`);
    const html = await readFile(path.join(outDir, `${tool.path.slice(1)}index.html`), "utf8");
    assert.match(html, /<html lang="en">/);
    assert.match(html, /Before you measure/);
    assert.match(html, /Formula &amp; settings table/);
    assert.match(html, /Worked hand-calculation example/);
    assert.match(html, /<strong>Before:<\/strong>/);
    assert.match(html, /<strong>After:<\/strong>/);
    assert.match(html, /id="formula"[^>]*>[^<]*\d/);
    assert.match(html, /How to use the result/);
    assert.match(html, /Common mistakes/);
    assert.equal(html.includes("<details"), false, tool.path);
    assert.equal(html.includes("FAQPage"), false, tool.path);
    assert.equal(html.includes("HowTo"), false, tool.path);
    assert.match(html, /WebApplication/);
    if (tool.id === "roof-pitch") assert.ok(html.includes(PITCH_NOTE));
    else assert.ok(html.includes(MATERIAL_NOTE));
    if (tool.id === "concrete-block" || tool.id === "stud") assert.ok(html.includes(COUNT_NOTE));
    const text = html.replace(/<[^>]+>/g, " ");
    const words = text.trim().split(/\s+/).filter(Boolean);
    assert.ok(words.length >= 800, `${tool.path} visible words ${words.length}`);
  }
  const roof = await readFile(path.join(outDir, "roof-pitch-calculator", "index.html"), "utf8");
  assert.equal(/safe pitch|unsafe|minimum pitch|roofing material/i.test(roof), false);
  const headers = await readFile(path.join(outDir, "_headers"), "utf8");
  assert.equal(headers.includes("unsafe-inline"), false);
  const robots = await readFile(path.join(outDir, "robots.txt"), "utf8");
  for (const bot of ["OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "Claude-SearchBot"]) {
    assert.ok(robots.includes(bot), bot);
  }
  const home = await readFile(path.join(outDir, "index.html"), "utf8");
  assert.match(home, /<title>Paver Calculator – Pavers, Base Gravel &amp; Sand<\/title>/);
  assert.match(home, /Asphalt Calculator/);
  const driveway = await readFile(path.join(outDir, "gravel-driveway-calculator", "index.html"), "utf8");
  assert.match(driveway, /href="\/asphalt-calculator\/"/);
  const pot = await readFile(path.join(outDir, "potting-mix-calculator", "index.html"), "utf8");
  assert.equal(pot.includes('hidden">'), false);
  assert.match(pot, /class="pair pot-taper" hidden>/);
  assert.equal(pot.includes('id="download-png"'), false);
  const asphalt = await readFile(path.join(outDir, "asphalt-calculator", "index.html"), "utf8");
  assert.equal(asphalt.includes('id="download-png"'), false);
  const gallery = await readFile(path.join(outDir, "gallery-wall-layout", "index.html"), "utf8");
  assert.match(gallery, /id="download-png"/);
  const cut = await readFile(path.join(outDir, "cutting-list-calculator", "index.html"), "utf8");
  assert.match(cut, /id="download-png"/);
  const pond = await readFile(path.join(outDir, "pond-volume-calculator", "index.html"), "utf8");
  assert.match(pond, /Average depth/);
  assert.equal(pond.includes('data-part="readings-mode" type="checkbox" checked'), false);
  const roofSvg = await readFile(path.join(outDir, "roof-pitch-calculator", "index.html"), "utf8");
  assert.match(roofSvg, /slope 13\.42 ft/);
  const pitch = evaluate("roof-pitch", exampleInput(NEW.find((tool) => tool.id === "roof-pitch")));
  assert.match(pitch.formula, /6 ft ÷ 12 ft/);
  assert.match(pitch.diagram, /slope 13\.42 ft/);
});

test("plain build defaults to diyhomecalcs.com and never writes loopback URLs", async () => {
  const outDir = await mkdtemp(path.join(tmpdir(), "diy-default-url-"));
  const previous = process.env.SITE_URL;
  delete process.env.SITE_URL;
  try {
    await buildSite({ outDir });
  } finally {
    if (previous == null) delete process.env.SITE_URL;
    else process.env.SITE_URL = previous;
  }
  const home = await readFile(path.join(outDir, "index.html"), "utf8");
  assert.match(home, /https:\/\/diyhomecalcs\.com\//);
  assert.equal(home.includes("127.0.0.1"), false);
  assert.equal(home.includes("localhost"), false);
});
