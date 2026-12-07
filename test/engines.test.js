import assert from "node:assert/strict";
import { test } from "node:test";
import { evaluate, lineValue, summaryText } from "../src/calculate.js";
import { exampleInput, exampleResult, TOOLS } from "../src/catalog.js";
import {
  FT_TO_M,
  areaEngine,
  ceilCount,
  fieldText,
  formatCanonical,
  lengthEngine,
  parseCanonical,
  parseLength,
  parseNumber,
  parsePitch,
  round6,
  storeNumber,
  stripNoise,
  volumeEngine,
} from "../src/engines.js";

const rect = (lengthFt, widthFt) => ({ shape: "rect", lengthFt, widthFt });

test("parser accepts feet-inch forms, metric, thousands, and decimal commas", () => {
  const expected = 12.5;
  for (const sample of ["12' 6\"", "12'6\"", "12 ft 6 in", "12ft6in", "12 feet 6 inches", "12.5", "150 in", "3.81 m", "381 cm"]) {
    const parsed = parseLength(sample, "ft");
    assert.equal(parsed.ok, true, sample);
    assert.ok(Math.abs(parsed.feet - expected) < 1e-9, `${sample} -> ${parsed.feet}`);
  }
  assert.equal(parseNumber("1,000").value, 1000);
  assert.equal(parseNumber("1,000.5").value, 1000.5);
  assert.equal(parseNumber("12,500").value, 12500);
  assert.equal(parseNumber("3,5").value, 3.5);
  assert.equal(parseNumber(".5").value, 0.5);
  assert.equal(parseCanonical(".5", "ft", "us").value, 0.5);
  assert.equal(parseNumber("3,50").value, 3.5);
  assert.equal(parseLength("3,5", "ft").feet, 3.5);
  assert.equal(parseLength("1,000", "ft").feet, 1000);
  assert.ok(Math.abs(parseLength("380 cm", "ft").feet - parseLength("3.8 m", "ft").feet) < 1e-9);
  assert.equal(parseLength("").ok, false);
  assert.equal(parseLength("abc").ok, false);
  assert.equal(parseLength("0", "ft").feet, 0);
  assert.ok(parseLength("-4", "ft").feet < 0);
});

test("counts round to 6 decimals before ceiling", () => {
  assert.equal(round6(900 * 1.1), 990);
  assert.equal(ceilCount(900 * 1.1), 990);
  assert.equal(ceilCount(864 * 1.1), 951);
  assert.equal(ceilCount(10), 10);
  assert.equal(ceilCount(6.666666666), 7);
});

test("volume, area, and length engines", () => {
  const gravel = volumeEngine({ areaFt2: 200, thicknessIn: 3, densityTons: 1.4, bagFt3: 0.5 });
  assert.equal(gravel.ft3, 50);
  assert.ok(Math.abs(gravel.yd3 - 50 / 27) < 1e-12);
  assert.equal(gravel.bags, 100);
  const sod = areaEngine({ areaFt2: 1000, wastePct: 5, coverageFt2: (16 * 24) / 144 });
  assert.equal(sod.count, 394);
  const trim = lengthEngine({ lengthFt: 49 * 1.1, wastePct: 0, pieceFt: 8 });
  assert.equal(trim.count, 7);
});

test("paver examples A and B", () => {
  const example = evaluate("paver", {
    areas: [rect(12, 16)],
    paverLIn: 4,
    paverWIn: 8,
    wastePct: 10,
    baseIn: 4,
    sandIn: 1,
    bagFt3: 0.5,
    baseDensity: 1.4,
    sandDensity: 1.35,
  });
  assert.equal(example.ok, true);
  assert.equal(example.lines[0].label, "Pavers");
  assert.equal(example.lines[0].value, "951");
  assert.equal(example.lines[1].text, "192 sq ft × 4.5 pavers per sq ft = 864, plus 10% for cuts");
  assert.equal(example.lines[2].label, "Area");
  assert.equal(lineValue(example, "Area"), "192 sq ft");
  assert.equal(lineValue(example, "Pavers"), "951");
  assert.equal(lineValue(example, "Base volume"), "64 cu ft");
  assert.equal(lineValue(example, "Base yards"), "2.370 cu yd");
  assert.equal(lineValue(example, "Base bags"), "128");
  assert.equal(lineValue(example, "Base weight"), "3.32 tons");
  assert.equal(lineValue(example, "Sand volume"), "16 cu ft");
  assert.equal(lineValue(example, "Sand yards"), "0.593 cu yd");
  assert.equal(lineValue(example, "Sand bags"), "32");
  assert.equal(lineValue(example, "Sand weight"), "0.80 tons");

  const feetInches = evaluate("paver", {
    areas: [rect(parseLength("12' 6\"").feet, 16)],
    paverLIn: 4,
    paverWIn: 8,
    wastePct: 10,
    baseIn: 4,
    sandIn: 1,
    bagFt3: 0.5,
    baseDensity: 1.4,
    sandDensity: 1.35,
  });
  assert.equal(lineValue(feetInches, "Pavers"), "990");
  assert.equal(lineValue(feetInches, "Area"), "200 sq ft");
});

test("mulch, gravel, and the metric gravel example", () => {
  const mulch = evaluate("mulch", {
    areas: [rect(20, 4)],
    thicknessIn: 3,
    wastePct: 0,
    bagFt3: 2,
  });
  assert.equal(lineValue(mulch, "Volume"), "20 cu ft");
  assert.equal(lineValue(mulch, "Yards"), "0.741 cu yd");
  assert.equal(lineValue(mulch, "Bags (2 cu ft)"), "10");
  assert.equal(lineValue(mulch, "Bags (3 cu ft)"), "7");

  const circle = evaluate("mulch", {
    areas: [{ shape: "circle", diameterFt: 6 }],
    thicknessIn: 3,
    wastePct: 0,
    bagFt3: 2,
  });
  assert.equal(lineValue(circle, "Volume"), "7.069 cu ft");
  assert.equal(lineValue(circle, "Yards"), "0.262 cu yd");
  assert.equal(lineValue(circle, "Bags (2 cu ft)"), "4");

  const gravel = evaluate("gravel", {
    areas: [rect(10, 20)],
    thicknessIn: 3,
    wastePct: 0,
    density: 1.4,
    bagFt3: 0.5,
  });
  assert.equal(lineValue(gravel, "Volume"), "50 cu ft");
  assert.equal(lineValue(gravel, "Yards"), "1.852 cu yd");
  assert.equal(lineValue(gravel, "Weight"), "2.59 tons");
  assert.equal(lineValue(gravel, "Bags (0.5 cu ft)"), "100");

  const metric = evaluate("gravel", {
    unit: "metric",
    areas: [rect(3 / FT_TO_M, 6 / FT_TO_M)],
    thicknessIn: 8 / 2.54,
    wastePct: 0,
    density: 1.4,
    bagFt3: 0.5,
  });
  assert.equal(lineValue(metric, "Volume"), "1.44 m³");
  assert.equal(lineValue(metric, "Yards"), "1.883 cu yd (US order unit)");
  assert.equal(lineValue(metric, "Weight"), "2.39 metric tons");
  assert.equal(lineValue(metric, "Bags (14.2 L, 0.5 cu ft US order unit)"), "102");

  const switched = evaluate("gravel", {
    unit: "metric",
    areas: [rect(10, 20)],
    thicknessIn: 3,
    wastePct: 0,
    density: 1.4,
    bagFt3: 0.5,
  });
  assert.equal(lineValue(switched, "Bags (14.2 L, 0.5 cu ft US order unit)"), lineValue(gravel, "Bags (0.5 cu ft)"));
  assert.equal(lineValue(switched, "Yards").replace(" (US order unit)", ""), lineValue(gravel, "Yards"));
  assert.match(lineValue(switched, "Yards"), /\(US order unit\)/);
  assert.match(lineValue(switched, "Weight"), /metric tons/);
  assert.notEqual(lineValue(switched, "Weight"), lineValue(gravel, "Weight"));
});

test("every other worked example from the spec", () => {
  const base = evaluate("paver-base", { areas: [rect(12, 16)], thicknessIn: 4, wastePct: 0, density: 1.4, bagFt3: 0.5 });
  assert.equal(lineValue(base, "Volume"), "64 cu ft");
  assert.equal(lineValue(base, "Yards"), "2.370 cu yd");
  assert.equal(lineValue(base, "Bags (0.5 cu ft)"), "128");
  assert.equal(lineValue(base, "Weight"), "3.32 tons");

  const sandBed = evaluate("paver-sand", { areas: [rect(12, 16)], thicknessIn: 1, wastePct: 0, density: 1.35, bagFt3: 0.5 });
  assert.equal(lineValue(sandBed, "Volume"), "16 cu ft");
  assert.equal(lineValue(sandBed, "Yards"), "0.593 cu yd");
  assert.equal(lineValue(sandBed, "Bags (0.5 cu ft)"), "32");
  assert.equal(lineValue(sandBed, "Weight"), "0.80 tons");

  const pea = evaluate("pea-gravel", {
    areas: [{ shape: "circle", diameterFt: 10 }],
    thicknessIn: 4,
    wastePct: 0,
    density: 1.4,
    bagFt3: 0.5,
  });
  assert.equal(lineValue(pea, "Volume"), "26.18 cu ft");
  assert.equal(lineValue(pea, "Yards"), "0.970 cu yd");
  assert.equal(lineValue(pea, "Weight"), "1.36 tons");
  assert.equal(lineValue(pea, "Bags (0.5 cu ft)"), "53");

  const drive = evaluate("driveway", { areas: [rect(12, 50)], thicknessIn: 4, wastePct: 0, density: 1.4, bagFt3: 0.5 });
  assert.equal(lineValue(drive, "Volume"), "200 cu ft");
  assert.equal(lineValue(drive, "Yards"), "7.407 cu yd");
  assert.equal(lineValue(drive, "Weight"), "10.37 tons");

  const rock = evaluate("rock", { areas: [rect(30, 3)], thicknessIn: 2, wastePct: 0, density: 1.4, bagFt3: 0.5 });
  assert.equal(lineValue(rock, "Volume"), "15 cu ft");
  assert.equal(lineValue(rock, "Yards"), "0.556 cu yd");
  assert.equal(lineValue(rock, "Weight"), "0.78 tons");

  const sand = evaluate("sand", { areas: [rect(6, 6)], thicknessIn: 6, wastePct: 0, density: 1.35, bagFt3: 0.5 });
  assert.equal(lineValue(sand, "Volume"), "18 cu ft");
  assert.equal(lineValue(sand, "Yards"), "0.667 cu yd");
  assert.equal(lineValue(sand, "Bags (0.5 cu ft)"), "36");
  assert.equal(lineValue(sand, "Weight"), "0.90 tons");

  const soil = evaluate("soil", { areas: [rect(8, 4)], thicknessIn: 12, wastePct: 0, density: 1.1, bagFt3: 1.5 });
  assert.equal(lineValue(soil, "Volume"), "32 cu ft");
  assert.equal(lineValue(soil, "Yards"), "1.185 cu yd");
  assert.equal(lineValue(soil, "Weight"), "1.30 tons");
  assert.equal(lineValue(soil, "Bags (1.5 cu ft)"), "22");
  assert.equal(lineValue(soil, "Bags (1 cu ft)"), "32");
  assert.equal(lineValue(soil, "Bags (2 cu ft)"), "16");

  const compost = evaluate("compost", {
    areas: [{ shape: "area", areaFt2: 500 }],
    thicknessIn: 1,
    wastePct: 0,
    bagFt3: 1,
  });
  assert.equal(lineValue(compost, "Volume"), "41.667 cu ft");
  assert.equal(lineValue(compost, "Yards"), "1.543 cu yd");
  assert.equal(lineValue(compost, "Bags (1 cu ft)"), "42");

  const yards = evaluate("cubic-yard", { boxes: [{ lengthFt: 15, widthFt: 10, heightIn: 6 }] });
  assert.equal(lineValue(yards, "Volume"), "75 cu ft");
  assert.equal(lineValue(yards, "Yards"), "2.778 cu yd");
  assert.equal(lineValue(yards, "Cubic meters"), "2.124 m³");

  const box = evaluate("cubic-feet", { boxes: [{ lengthFt: 2, widthFt: 1.5, heightIn: 12 }] });
  assert.equal(lineValue(box, "Volume"), "3 cu ft");
  const room = evaluate("cubic-feet", { boxes: [{ lengthFt: 10, widthFt: 12, heightIn: 96 }] });
  assert.equal(lineValue(room, "Volume"), "960 cu ft");

  const tons = evaluate("tons", { shortTons: 5, density: 1.4, edited: "tons" });
  assert.equal(lineValue(tons, "Yards"), "3.571 cu yd");
  const back = evaluate("tons", { yd3: 5 / 1.4, density: 1.4, edited: "yards" });
  assert.equal(lineValue(back, "Weight"), "5 tons");

  const sod = evaluate("sod", { areaFt2: 1000, wastePct: 5, pieceLIn: 16, pieceWIn: 24, palletFt2: 450 });
  assert.equal(lineValue(sod, "Area with extra"), "1,050 sq ft");
  assert.equal(lineValue(sod, "Pieces"), "394");
  assert.equal(lineValue(sod, "Pallets"), "3");

  const seed = evaluate("seed", { areaFt2: 2500, rateLb: 5 });
  assert.equal(lineValue(seed, "Seed"), "12.5 lb");

  const fence = evaluate("fence", { lengthFt: 100, spacingFt: 8, picketIn: 5.5, gapIn: 0, rails: 2 });
  assert.equal(lineValue(fence, "Sections"), "13");
  assert.equal(lineValue(fence, "Posts"), "14");
  assert.equal(lineValue(fence, "Rails"), "26");
  assert.equal(lineValue(fence, "Pickets"), "219");

  const deck = evaluate("deck", { spanFt: 12, runFt: 16, boardIn: 5.5, gapIn: 0.125, boardFt: 16, wastePct: 10 });
  assert.equal(lineValue(deck, "Rows"), "26");
  assert.equal(lineValue(deck, "Boards before extra"), "26");
  assert.equal(lineValue(deck, "Boards to buy"), "29");

  const roof = evaluate("roof", { lengthFt: 40, widthFt: 30, pitch: 6, wastePct: 10, bundlesPerSquare: 3 });
  assert.equal(lineValue(roof, "Pitch factor"), "1.118");
  assert.equal(lineValue(roof, "Roof area"), "1,341.6 sq ft");
  assert.equal(lineValue(roof, "With extra"), "1,475.8 sq ft");
  assert.equal(lineValue(roof, "Squares"), "14.76");
  assert.equal(lineValue(roof, "Bundles"), "45");

  const siding = evaluate("siding", {
    perimeterFt: 140,
    heightFt: 9,
    doors: 2,
    windows: 8,
    doorFt2: 20,
    windowFt2: 15,
    wastePct: 10,
  });
  assert.equal(lineValue(siding, "Wall area"), "1,100 sq ft");
  assert.equal(lineValue(siding, "With extra"), "1,210 sq ft");
  assert.equal(lineValue(siding, "Squares"), "12.1");

  const lumber = evaluate("board-foot", { rows: [{ thicknessIn: 2, widthIn: 6, lengthFt: 8, count: 10 }] });
  assert.equal(lineValue(lumber, "Board feet"), "80");

  const plywood = evaluate("plywood", { lengthFt: 12, widthFt: 16, wastePct: 10, sheetFt2: 32 });
  assert.equal(lineValue(plywood, "Sheets"), "7");

  const linear = evaluate("linear", { rows: [{ count: 6, lengthFt: 8 }, { count: 4, lengthFt: 2.5 }] });
  assert.equal(lineValue(linear, "Total length"), "58 linear ft");

  const paint = evaluate("paint", {
    lengthFt: 12,
    widthFt: 14,
    heightFt: 8,
    doors: 1,
    windows: 2,
    doorFt2: 20,
    windowFt2: 15,
    coats: 2,
    coverageFt2: 350,
  });
  assert.equal(lineValue(paint, "Wall area"), "366 sq ft");
  assert.equal(lineValue(paint, "Gallons"), "2.091 gallons");
  assert.equal(lineValue(paint, "To buy"), "2 gallons + 1 quart (or 3 gallons)");

  const tile = evaluate("tile", { lengthFt: 10, widthFt: 12, tileLIn: 12, tileWIn: 24, wastePct: 10, perBox: 8 });
  assert.equal(lineValue(tile, "Tiles"), "66");
  assert.equal(lineValue(tile, "Boxes"), "9");

  const paper = evaluate("wallpaper", { perimeterFt: 52, heightFt: 8, rollWidthIn: 20.5, rollLengthFt: 33, repeatIn: 0 });
  assert.equal(lineValue(paper, "Strips"), "31");
  assert.equal(lineValue(paper, "Strips per roll"), "4");
  assert.equal(lineValue(paper, "Rolls"), "8");
  const matched = evaluate("wallpaper", { perimeterFt: 52, heightFt: 8, rollWidthIn: 20.5, rollLengthFt: 33, repeatIn: 21 });
  assert.equal(lineValue(matched, "Strips per roll"), "3");
  assert.equal(lineValue(matched, "Rolls"), "11");

  const drywall = evaluate("drywall", { lengthFt: 12, widthFt: 14, heightFt: 8, ceiling: true, wastePct: 10 });
  assert.equal(lineValue(drywall, "Area"), "584 sq ft");
  assert.equal(lineValue(drywall, "With extra"), "642.4 sq ft");
  assert.equal(lineValue(drywall, "4×8 sheets"), "21");
  assert.equal(lineValue(drywall, "4×12 sheets"), "14");

  const floor = evaluate("flooring", { lengthFt: 15, widthFt: 20, wastePct: 10, perBox: 22.5 });
  assert.equal(lineValue(floor, "Boxes"), "15");

  const carpet = evaluate("carpet", { lengthFt: 12, widthFt: 15, wastePct: 10 });
  assert.equal(lineValue(carpet, "Area"), "180 sq ft");
  assert.equal(lineValue(carpet, "Square yards"), "20 sq yd");
  assert.equal(lineValue(carpet, "With extra"), "22 sq yd");

  const insulation = evaluate("insulation", { areaFt2: 435, wastePct: 0, perPack: 40 });
  assert.equal(lineValue(insulation, "Packages"), "11");

  const wainscot = evaluate("wainscot", { lengthFt: 46, doorFt: 3, panelIn: 36, wastePct: 10, stickFt: 8 });
  assert.equal(lineValue(wainscot, "Length after the door"), "43 ft");
  assert.equal(lineValue(wainscot, "Panels"), "11");
  assert.equal(lineValue(wainscot, "Sheets"), "6");
  assert.equal(lineValue(wainscot, "Top pieces"), "6");

  const batten = evaluate("batten", {
    wallIn: 144,
    heightFt: 8,
    battenIn: 3.5,
    gapIn: 16,
    rails: 1,
    boardFt: 8,
    wastePct: 10,
  });
  assert.equal(lineValue(batten, "Boards"), "9");
  assert.equal(lineValue(batten, "Gap"), "14.0625 in (14 1/16 in)");
  assert.equal(lineValue(batten, "Total length"), "84 ft");
  assert.equal(lineValue(batten, "With extra"), "92.4 ft");
  assert.equal(lineValue(batten, "Boards to buy"), "12");

  const baseboard = evaluate("baseboard", { lengthFt: 12, widthFt: 14, doorFt: 3, wastePct: 10 });
  assert.equal(lineValue(baseboard, "Length after the door"), "49 ft");
  assert.equal(lineValue(baseboard, "With extra"), "53.9 ft");
  assert.equal(lineValue(baseboard, "8 ft pieces"), "7");
  assert.equal(lineValue(baseboard, "16 ft pieces"), "4");
});

test("one non-default case per tool, plus invalid input", () => {
  assert.equal(lineValue(evaluate("paver", {
    areas: [rect(10, 10)], paverLIn: 6, paverWIn: 6, wastePct: 0, baseIn: 4, sandIn: 1, bagFt3: 0.5, baseDensity: 1.4, sandDensity: 1.35,
  }), "Pavers"), "400");

  assert.equal(lineValue(evaluate("mulch", { areas: [rect(10, 10)], thicknessIn: 2, wastePct: 0, bagFt3: 2 }), "Bags (2 cu ft)"), "9");
  assert.equal(lineValue(evaluate("gravel", { areas: [rect(8, 8)], thicknessIn: 2, wastePct: 0, density: 1.4, bagFt3: 0.5 }), "Bags (0.5 cu ft)"), "22");
  assert.equal(lineValue(evaluate("paver-base", { areas: [rect(10, 10)], thicknessIn: 6, wastePct: 0, density: 1.4, bagFt3: 0.5 }), "Yards"), "1.852 cu yd");
  assert.equal(lineValue(evaluate("paver-sand", { areas: [rect(10, 8)], thicknessIn: 2, wastePct: 0, density: 1.35, bagFt3: 0.5 }), "Bags (0.5 cu ft)"), "27");
  assert.equal(lineValue(evaluate("pea-gravel", {
    areas: [{ shape: "circle", diameterFt: 8 }], thicknessIn: 2, wastePct: 0, density: 1.4, bagFt3: 0.5,
  }), "Bags (0.5 cu ft)"), "17");
  assert.equal(lineValue(evaluate("driveway", { areas: [rect(10, 20)], thicknessIn: 2, wastePct: 0, density: 1.4, bagFt3: 0.5 }), "Weight"), "1.73 tons");
  assert.equal(lineValue(evaluate("rock", { areas: [rect(10, 10)], thicknessIn: 3, wastePct: 0, density: 1.4, bagFt3: 0.5 }), "Weight"), "1.30 tons");
  assert.equal(lineValue(evaluate("sand", { areas: [rect(10, 10)], thicknessIn: 3, wastePct: 0, density: 1.35, bagFt3: 0.5 }), "Weight"), "1.25 tons");
  assert.equal(lineValue(evaluate("soil", { areas: [rect(4, 4)], thicknessIn: 6, wastePct: 0, density: 1.1, bagFt3: 1.5 }), "Bags (1.5 cu ft)"), "6");
  assert.equal(lineValue(evaluate("compost", { areas: [{ shape: "area", areaFt2: 120 }], thicknessIn: 2, wastePct: 0, bagFt3: 1 }), "Bags (1 cu ft)"), "20");
  assert.equal(lineValue(evaluate("cubic-yard", { boxes: [{ lengthFt: 10, widthFt: 10, heightIn: 12 }] }), "Yards"), "3.704 cu yd");
  assert.equal(lineValue(evaluate("cubic-feet", { boxes: [{ lengthFt: 4, widthFt: 2, heightIn: 24 }] }), "Volume"), "16 cu ft");
  assert.equal(lineValue(evaluate("tons", { shortTons: 2.8, density: 1.4 }), "Yards"), "2.000 cu yd");
  assert.equal(lineValue(evaluate("sod", { areaFt2: 200, wastePct: 0, pieceLIn: 16, pieceWIn: 24, palletFt2: 450 }), "Pieces"), "75");
  assert.equal(lineValue(evaluate("seed", { areaFt2: 1000, rateLb: 4 }), "Seed"), "4 lb");
  assert.equal(lineValue(evaluate("fence", { lengthFt: 80, spacingFt: 8, picketIn: 6, gapIn: 0, rails: 2 }), "Posts"), "11");
  assert.equal(lineValue(evaluate("deck", { spanFt: 10, runFt: 8, boardIn: 5.5, gapIn: 0.5, boardFt: 8, wastePct: 0 }), "Boards to buy"), "20");
  assert.equal(lineValue(evaluate("roof", { lengthFt: 20, widthFt: 10, pitch: 0, wastePct: 0, bundlesPerSquare: 3 }), "Bundles"), "6");
  assert.equal(lineValue(evaluate("siding", {
    perimeterFt: 40, heightFt: 8, doors: 0, windows: 0, doorFt2: 20, windowFt2: 15, wastePct: 0,
  }), "Squares"), "3.2");
  assert.equal(lineValue(evaluate("board-foot", { rows: [{ thicknessIn: 1, widthIn: 12, lengthFt: 10, count: 1 }] }), "Board feet"), "10");
  assert.equal(lineValue(evaluate("plywood", { lengthFt: 8, widthFt: 8, wastePct: 0, sheetFt2: 32 }), "Sheets"), "2");
  assert.equal(lineValue(evaluate("linear", { rows: [{ count: 2, lengthFt: 10 }] }), "Total length"), "20 linear ft");
  assert.equal(lineValue(evaluate("paint", {
    lengthFt: 10, widthFt: 10, heightFt: 8, doors: 0, windows: 0, doorFt2: 20, windowFt2: 15, coats: 1, coverageFt2: 350,
  }), "To buy"), "1 gallon");
  assert.equal(lineValue(evaluate("tile", { lengthFt: 8, widthFt: 8, tileLIn: 12, tileWIn: 12, wastePct: 0, perBox: 8 }), "Boxes"), "8");
  assert.equal(lineValue(evaluate("wallpaper", { perimeterFt: 40, heightFt: 8, rollWidthIn: 20.5, rollLengthFt: 33, repeatIn: 0 }), "Rolls"), "6");
  assert.equal(lineValue(evaluate("drywall", { lengthFt: 10, widthFt: 10, heightFt: 8, ceiling: false, wastePct: 0 }), "4×8 sheets"), "10");
  assert.equal(lineValue(evaluate("flooring", { lengthFt: 10, widthFt: 10, wastePct: 0, perBox: 20 }), "Boxes"), "5");
  assert.equal(lineValue(evaluate("carpet", { lengthFt: 9, widthFt: 9, wastePct: 0 }), "Square yards"), "9 sq yd");
  assert.equal(lineValue(evaluate("insulation", { areaFt2: 100, wastePct: 0, perPack: 25 }), "Packages"), "4");
  assert.equal(lineValue(evaluate("wainscot", { lengthFt: 16, doorFt: 0, panelIn: 36, wastePct: 0, stickFt: 8 }), "Sheets"), "2");
  assert.equal(lineValue(evaluate("batten", {
    wallIn: 72, heightFt: 8, battenIn: 3.5, gapIn: 16, rails: 0, boardFt: 8, wastePct: 0,
  }), "Boards to buy"), "5");
  assert.equal(lineValue(evaluate("baseboard", { lengthFt: 10, widthFt: 10, doorFt: 0, wastePct: 0 }), "8 ft pieces"), "5");

  const bad = evaluate("gravel", { areas: [rect(0, 10)], thicknessIn: -1, wastePct: 80, density: 9, bagFt3: 0.5 });
  assert.equal(bad.ok, false);
  assert.equal(JSON.stringify(bad).includes("NaN"), false);
  assert.equal(JSON.stringify(bad).includes("Infinity"), false);
  const empty = evaluate("mulch", { areas: [], thicknessIn: 3, wastePct: 0, bagFt3: 2 });
  assert.equal(empty.ok, false);
  const text = evaluate("paver", {
    areas: [{ shape: "rect", lengthFt: Number.NaN, widthFt: 16 }],
    paverLIn: 4, paverWIn: 8, wastePct: 10, baseIn: 4, sandIn: 1, bagFt3: 0.5, baseDensity: 1.4, sandDensity: 1.35,
  });
  assert.equal(text.ok, false);
  assert.equal(JSON.stringify(text).includes("NaN"), false);
});

test("several areas add, and a triangle is half the rectangle", () => {
  const both = evaluate("gravel", {
    areas: [rect(10, 10), rect(10, 10)],
    thicknessIn: 3,
    wastePct: 0,
    density: 1.4,
    bagFt3: 0.5,
  });
  const one = evaluate("gravel", {
    areas: [rect(10, 20)],
    thicknessIn: 3,
    wastePct: 0,
    density: 1.4,
    bagFt3: 0.5,
  });
  assert.equal(lineValue(both, "Volume"), lineValue(one, "Volume"));
  const triangle = evaluate("mulch", {
    areas: [{ shape: "triangle", baseFt: 20, heightFt: 8 }],
    thicknessIn: 3,
    wastePct: 0,
    bagFt3: 2,
  });
  const half = evaluate("mulch", { areas: [rect(10, 8)], thicknessIn: 3, wastePct: 0, bagFt3: 2 });
  assert.equal(lineValue(triangle, "Volume"), lineValue(half, "Volume"));
});

test("8 cm reloads as 8 after canonical rounding", () => {
  const parsed = parseCanonical("8", "in", "metric");
  assert.equal(parsed.ok, true);
  const stored = String(stripNoise(parsed.value));
  assert.equal(formatCanonical(Number(stored), "in", "metric"), "8");
  assert.equal(formatCanonical(parsed.value, "in", "metric"), "8");
});

test("a taller board-and-batten wall counts sticks per board", () => {
  const example = evaluate("batten", {
    wallIn: 144,
    heightFt: 8,
    battenIn: 3.5,
    gapIn: 16,
    rails: 1,
    boardFt: 8,
    wastePct: 10,
  });
  assert.equal(lineValue(example, "Boards to buy"), "12");
  assert.equal(lineValue(example, "Note"), "");
  const tall = evaluate("batten", {
    wallIn: 144,
    heightFt: 10,
    battenIn: 3.5,
    gapIn: 16,
    rails: 1,
    boardFt: 8,
    wastePct: 0,
  });
  assert.equal(tall.ok, true);
  assert.equal(lineValue(tall, "Boards"), "9");
  assert.equal(lineValue(tall, "Boards to buy"), "20");
  assert.equal(lineValue(tall, "Note"), "Your wall is taller than one 8 ft board. Choose a longer board length or plan a joint.");
});

test("US and metric displays keep the same paver count", () => {
  const input = {
    areas: [rect(12, 16)],
    paverLIn: 4,
    paverWIn: 8,
    wastePct: 10,
    baseIn: 4,
    sandIn: 1,
    bagFt3: 0.5,
    baseDensity: 1.4,
    sandDensity: 1.35,
  };
  const us = evaluate("paver", { ...input, unit: "us" });
  const metric = evaluate("paver", { ...input, unit: "metric" });
  assert.equal(lineValue(us, "Pavers"), lineValue(metric, "Pavers"));
  assert.equal(lineValue(us, "Base bags"), lineValue(metric, "Base bags"));
  assert.match(lineValue(metric, "Area"), /m²/);
  assert.match(lineValue(metric, "Base weight"), /metric tons/);
  assert.match(lineValue(us, "Base weight"), /tons/);
  assert.equal(us.lines[0].label, "Pavers");
  assert.equal(metric.lines[0].value, us.lines[0].value);
  assert.match(metric.lines[1].text, /m² × .+ pavers per m² = .+ plus .+% for cuts/);
  assert.equal(metric.lines[2].label, "Area");
  assert.equal(lineValue(us, "Base yards"), "2.370 cu yd");
  assert.equal(lineValue(metric, "Base yards"), "2.370 cu yd (US order unit)");
  assert.equal(lineValue(metric, "Base yards").replace(" (US order unit)", ""), lineValue(us, "Base yards"));
});

test("full-precision lengths do not add a bag or a paver", () => {
  const mulch = evaluate("mulch", {
    areas: [rect(storeNumber(parseLength("4' 8\"").feet), 12)],
    thicknessIn: 3,
    wastePct: 0,
    bagFt3: 2,
  });
  assert.equal(mulch.ok, true);
  assert.equal(lineValue(mulch, "Bags (2 cu ft)"), "7");

  const paver = (length) => evaluate("paver", {
    areas: [rect(storeNumber(parseLength(length).feet), 12)],
    paverLIn: 4,
    paverWIn: 8,
    wastePct: 0,
    baseIn: 4,
    sandIn: 1,
    bagFt3: 0.5,
    baseDensity: 1.4,
    sandDensity: 1.35,
  });
  assert.equal(lineValue(paver("2' 8\""), "Pavers"), "144");
  assert.equal(lineValue(paver("10' 8\""), "Pavers"), "576");
  const home = evaluate("paver", {
    areas: [rect(storeNumber(parseLength("12' 6\"").feet), 16)],
    paverLIn: 4,
    paverWIn: 8,
    wastePct: 10,
    baseIn: 4,
    sandIn: 1,
    bagFt3: 0.5,
    baseDensity: 1.4,
    sandDensity: 1.35,
  });
  assert.equal(lineValue(home, "Pavers"), "990");

  const tile = evaluate("tile", {
    lengthFt: storeNumber(parseLength("10' 8\"").feet),
    widthFt: 12,
    tileLIn: 12,
    tileWIn: 12,
    wastePct: 0,
    perBox: 8,
  });
  assert.equal(lineValue(tile, "Tiles"), "128");
  assert.equal(lineValue(tile, "Boxes"), "16");

  const gravel = evaluate("gravel", {
    areas: [rect(25, storeNumber(parseLength("12' 4\"").feet))],
    thicknessIn: 4,
    density: 1.4,
    bagFt3: 0.5,
    wastePct: 0,
  });
  assert.equal(gravel.ok, true, JSON.stringify(gravel.errors));
  assert.equal(lineValue(gravel, "Volume"), "102.778 cu ft");
  const over = evaluate("mulch", { areas: [rect(10, 10)], thicknessIn: 3, wastePct: 60, bagFt3: 2 });
  assert.equal(over.ok, false);
  assert.match(over.errors[0].message, /Extra \(%\)/);
  const pitch = evaluate("roof", { lengthFt: 10, widthFt: 10, pitch: 30, wastePct: 0, bundlesPerSquare: 3 });
  assert.equal(pitch.errors[0].message, "Enter a pitch from 0 to 24.");
  const flat = evaluate("roof", { lengthFt: 10, widthFt: 10, pitch: 0, wastePct: 0, bundlesPerSquare: 3 });
  assert.equal(flat.ok, true);
});

test("a space between two numbers is feet and inches, not one glued number", () => {
  assert.equal(parseLength("12 6").feet, 12.5);
  assert.equal(parseLength("12  6").feet, 12.5);
  assert.equal(parseLength("1 000").feet, 1000);
  assert.equal(parseNumber("1 000").value, 1000);
  const home = evaluate("paver", {
    areas: [rect(parseLength("12 6").feet, 16)],
    paverLIn: 4,
    paverWIn: 8,
    wastePct: 10,
    baseIn: 4,
    sandIn: 1,
    bagFt3: 0.5,
    baseDensity: 1.4,
    sandDensity: 1.35,
  });
  assert.equal(lineValue(home, "Pavers"), "990");
  assert.notEqual(lineValue(home, "Pavers"), "9980");
});

test("common price, percent, pitch, and mixed-fraction spellings parse", () => {
  assert.equal(parseNumber("$4.50").value, 4.5);
  assert.equal(parseNumber("10%").value, 10);
  assert.equal(parsePitch("6/12").value, 6);
  assert.equal(parseLength("12 1/2").feet, 12.5);
  assert.equal(parseCanonical("1.5", "integer", "us").ok, false);
  assert.equal(parseCanonical("2.5", "integer", "us").ok, false);
  assert.equal(parseCanonical("8", "integer", "us").value, 8);
  const roof = evaluate("roof", {
    lengthFt: 40,
    widthFt: 30,
    pitch: parsePitch("6/12").value,
    wastePct: 10,
    bundlesPerSquare: 3,
  });
  assert.equal(roof.ok, true, JSON.stringify(roof.errors));
  assert.equal(lineValue(roof, "Bundles"), lineValue(evaluate("roof", {
    lengthFt: 40, widthFt: 30, pitch: 6, wastePct: 10, bundlesPerSquare: 3,
  }), "Bundles"));
});

test("full-width digits and one-half parse, and a bare space is not a number", () => {
  assert.equal(parseLength("１２").feet, 12);
  assert.equal(parseLength("１２．５").feet, 12.5);
  assert.equal(parseLength("12 ½").feet, 12.5);
  assert.equal(parseNumber("１２").value, 12);
  assert.equal(parseNumber("１２．５").value, 12.5);
  assert.equal(parseNumber("12 ½").value, 12.5);
  assert.equal(parseCanonical("１２", "integer", "us").value, 12);
  assert.equal(parseCanonical("12 ½", "integer", "us").ok, false);
  assert.equal(parseNumber("12 6").ok, false);
  assert.equal(parseLength("12 6").feet, 12.5);
  assert.equal(parseNumber("1,000").value, 1000);
  assert.equal(parseNumber("3,5").value, 3.5);
  assert.equal(parseNumber("abc").ok, false);
  const home = evaluate("paver", {
    areas: [rect(parseLength("12 6").feet, 16)],
    paverLIn: 4,
    paverWIn: 8,
    wastePct: 10,
    baseIn: 4,
    sandIn: 1,
    bagFt3: 0.5,
    baseDensity: 1.4,
    sandDensity: 1.35,
  });
  assert.equal(lineValue(home, "Pavers"), "990");
  assert.equal(fieldText("12 6", "us", "us", 12.5, "ft"), "12 6");
  assert.equal(fieldText("12 6", "us", "metric", 12.5, "ft"), formatCanonical(12.5, "ft", "metric"));
});

test("copy text skips unlabeled lines and metric results name their units", () => {
  for (const tool of TOOLS) {
    const result = exampleResult(tool);
    const text = summaryText(tool.name, result.lines, `https://example.test${tool.path}`);
    assert.equal(text.includes("undefined"), false, tool.id);
    assert.equal(result.ok, true, tool.id);
  }
  const paver = exampleResult(TOOLS[0]);
  const copied = summaryText("Paver Calculator", paver.lines, "https://example.test/");
  const rows = copied.split("\n");
  assert.equal(rows[1], "Pavers: 951");
  assert.equal(rows[2], "Area: 192 sq ft");
  const mulch = evaluate("mulch", { ...exampleInput(TOOLS.find((tool) => tool.id === "mulch")), unit: "metric" });
  assert.equal(lineValue(mulch, "Bags (56.6 L, 2 cu ft US order unit)"), "10");
  assert.equal(lineValue(mulch, "Bags (85 L, 3 cu ft US order unit)"), "7");
  const yard = evaluate("cubic-yard", { ...exampleInput(TOOLS.find((tool) => tool.id === "cubic-yard")), unit: "metric" });
  assert.match(lineValue(yard, "Volume"), /m³/);
  const paint = evaluate("paint", { ...exampleInput(TOOLS.find((tool) => tool.id === "paint")), unit: "metric" });
  assert.equal(paint.lines.some((line) => line.label === "Gallons"), false);
  assert.equal(paint.lines.filter((line) => line.label === "To buy").length, 1);
  assert.equal(paint.lines.filter((line) => /liter/i.test(`${line.label} ${line.value}`)).length, 1);
  for (const tool of TOOLS) {
    const result = evaluate(tool.id, { ...exampleInput(tool), unit: "metric" });
    if (!result.ok) continue;
    const body = result.lines.map((line) => `${line.label} ${line.value}`).join("\n");
    const bareFeet = body.split("\n").filter((line) => !line.includes("US order unit")).join("\n");
    assert.equal(/cu ft/.test(bareFeet), false, `${tool.id} ${body}`);
    assert.equal(/\bGallons\b/.test(body), false, tool.id);
    assert.equal(/(^|\s)in(\s|$)/.test(body), false, `${tool.id} ${body}`);
  }
});

test("metric result cards avoid imperial unit words, except labelled order units", () => {
  const forbidden = (text) => {
    const stripped = text.split("\n").filter((line) => !line.includes("US order unit")).join("\n");
    const hits = [];
    if (/sq ft/i.test(stripped)) hits.push("sq ft");
    if (/gallons?/i.test(stripped)) hits.push("gallons");
    if (/\bft\b/i.test(stripped)) hits.push("ft");
    if (/\binches\b/i.test(stripped)) hits.push("inches");
    if (/\(\s*in\s*\)/i.test(stripped)) hits.push("(in)");
    return hits;
  };
  for (const tool of TOOLS) {
    const result = evaluate(tool.id, { ...exampleInput(tool), unit: "metric" });
    assert.equal(result.ok, true, tool.id);
    const card = [
      ...result.lines.map((line) => line.lead ? line.text : `${line.label || ""} ${line.value || ""} ${line.note || ""} ${line.barText || ""}`),
      result.formula,
    ].join("\n");
    assert.deepEqual(forbidden(card), [], `${tool.id}\n${card}`);
  }
});

test("piece counts cover the labelled length, and carpet metric formula matches the area", () => {
  const lengthOf = (label) => {
    const match = String(label).match(/(\d+(?:\.\d+)?)\s*m/);
    return match ? Number(match[1]) : null;
  };
  const amountOf = (value) => Number(String(value).replace(/[^\d.]/g, ""));
  const repro = evaluate("baseboard", {
    unit: "metric",
    lengthFt: 4 / FT_TO_M,
    widthFt: 3.7 / FT_TO_M,
    doorFt: 0.9 / FT_TO_M,
    wastePct: 0,
  });
  const shortStock = repro.lines.find((line) => line.label === "2.4 m pieces");
  assert.ok(shortStock, repro.lines.map((line) => line.label).join(", "));
  assert.ok(Number(shortStock.value) >= 7, shortStock.value);
  assert.ok(Number(shortStock.value) * 2.4 >= amountOf(lineValue(repro, "With extra")));
  const trimNeed = (46 - 3) * FT_TO_M * 1.1;
  const wain = evaluate("wainscot", {
    unit: "metric",
    lengthFt: 46,
    doorFt: 3,
    panelIn: 36,
    wastePct: 10,
    stickFt: 2.4 / FT_TO_M,
  });
  const top = wain.lines.find((line) => line.label.startsWith("Top pieces"));
  const labelled = lengthOf(top.label);
  assert.equal(labelled, 2.4);
  assert.ok(Number(top.value) * labelled >= trimNeed - 1e-6, `${top.value} × ${labelled} vs ${trimNeed}`);
  for (const unit of ["us", "metric"]) {
    for (const id of ["baseboard", "wainscot", "batten", "linear"]) {
      const tool = TOOLS.find((item) => item.id === id);
      const input = { ...exampleInput(tool), unit };
      if (id === "wainscot" && unit === "metric") input.stickFt = 2.4 / FT_TO_M;
      const result = evaluate(id, input);
      assert.equal(result.ok, true, id);
      if (id === "baseboard" || id === "wainscot") {
        const needLine = result.lines.find((line) => line.label === "With extra")
          || result.lines.find((line) => line.label === "Length after the door");
        let need = amountOf(needLine.value);
        if (id === "wainscot") need *= 1 + (input.wastePct || 0) / 100;
        for (const line of result.lines) {
          const stock = lengthOf(line.label) ?? (unit === "us" ? Number((line.label.match(/(\d+(?:\.\d+)?)\s*ft/) || [])[1]) : null);
          if (!stock || !/pieces/.test(line.label)) continue;
          assert.ok(Number(line.value) * stock + 1e-6 >= need, `${id} ${unit} ${line.label} ${line.value} × ${stock} < ${need}`);
        }
      }
      if (id === "batten") {
        const board = Number(formatCanonical(input.boardFt, "ft", unit));
        const need = amountOf(lineValue(result, "With extra"));
        assert.ok(Number(lineValue(result, "Boards to buy")) * board + 1e-2 >= need, `${unit} batten ${board} vs ${need}`);
      }
      if (id === "linear") {
        let covered = 0;
        for (const row of input.rows) covered += Number(row.count) * Number(formatCanonical(row.lengthFt, "ft", unit));
        const total = amountOf(lineValue(result, "Total length"));
        assert.ok(covered + 0.05 >= total, `${unit} linear ${covered} vs ${total}`);
      }
    }
  }
  const carpet = evaluate("carpet", { ...exampleInput(TOOLS.find((tool) => tool.id === "carpet")), unit: "metric" });
  assert.match(carpet.formula, /Square metres = length × width/);
  assert.match(carpet.formula, /US order unit/);
  const lengthShown = Number(formatCanonical(12, "ft", "metric"));
  const widthShown = Number(formatCanonical(15, "ft", "metric"));
  const areaShown = amountOf(lineValue(carpet, "Area"));
  assert.ok(Math.abs(lengthShown * widthShown - areaShown) < 0.01, `${lengthShown} × ${widthShown} vs ${areaShown}`);
  for (const tool of TOOLS) {
    const result = evaluate(tool.id, { ...exampleInput(tool), unit: "metric" });
    const formula = result.formula || "";
    const cleaned = formula.split(/(?<=\.)\s+/).filter((sentence) => !sentence.includes("US order unit")).join(" ");
    assert.equal(/sq ft|gallons?|\bft\b|inches|square yards/i.test(cleaned), false, `${tool.id} ${formula}`);
  }
});
