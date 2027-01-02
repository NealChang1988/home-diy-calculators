import {
  FT2_TO_M2,
  FT_TO_M,
  IN_TO_CM,
  KG_PER_LB,
  L_PER_GAL,
  M3_PER_YD3,
  LIMIT_DENSITY,
  LIMIT_LENGTH,
  LIMIT_POSITIVE,
  LIMIT_WASTE,
  MAX_AREAS,
  MAX_SIDE_FT,
  areaEngine,
  battenLayout,
  boardFeet,
  ceilCount,
  checkDensity,
  checkSide,
  checkThickness,
  checkWaste,
  deckBoards,
  displayArea,
  displayCuFt,
  displayFeet,
  displayTons,
  displayYd,
  fenceCounts,
  formatCanonical,
  formatFixed,
  formatInches,
  formatInt,
  formatMoney,
  formatTrim,
  lengthEngine,
  metricTonsFromShort,
  paintGallons,
  roofCover,
  sumAreas,
  volumeEngine,
  wallpaperRolls,
} from "./engines.js";
import { BATCH1_IDS, evaluateBatch1 } from "./batch1.js";

function fail(errors) {
  return { ok: false, errors, lines: [], summary: "", formula: "" };
}

function finish(lines, formula) {
  return {
    ok: true,
    errors: [],
    lines,
    summary: lines.filter((line) => line.label).map((line) => `${line.label}: ${line.value}`).join("\n"),
    formula,
  };
}

function pushError(errors, field, message) {
  errors.push({ field, message });
  return null;
}

function requireSide(errors, field, feet) {
  if (feet == null || !Number.isFinite(feet)) return pushError(errors, field, LIMIT_LENGTH);
  const message = checkSide(feet);
  if (message) return pushError(errors, field, message);
  return feet;
}

function requireThickness(errors, field, inches, capped = true) {
  if (inches == null || !Number.isFinite(inches)) {
    return pushError(errors, field, capped ? "Enter a depth greater than 0 and at most 36 in (91 cm)." : LIMIT_LENGTH);
  }
  const message = checkThickness(inches, { capped });
  if (message) return pushError(errors, field, message);
  return inches;
}

function requireWaste(errors, pct) {
  if (pct == null || !Number.isFinite(pct)) return pushError(errors, "waste", LIMIT_WASTE);
  const message = checkWaste(pct);
  if (message) return pushError(errors, "waste", message);
  return pct;
}

function requireDensity(errors, value, field = "density") {
  if (value == null || !Number.isFinite(value)) return pushError(errors, field, LIMIT_DENSITY);
  const message = checkDensity(value);
  if (message) return pushError(errors, field, message);
  return value;
}

function requirePositive(errors, field, value, label) {
  if (value == null || !Number.isFinite(value) || !(value > 0)) {
    return pushError(errors, field, `Enter ${label} greater than 0.`);
  }
  if (value > 1e7) return pushError(errors, field, `Enter a smaller ${label}.`);
  return value;
}

function requireRange(errors, field, value, min, max, label) {
  if (value == null || !Number.isFinite(value) || value < min || value > max) {
    return pushError(errors, field, `Enter ${label} from ${min} to ${max}.`);
  }
  return value;
}

function optionalPrice(errors, field, value) {
  if (value == null || value === "") return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return pushError(errors, field, "Enter a price of 0 or more in US dollars, or leave the price blank.");
  }
  return value;
}

function readAreas(input, errors) {
  const areas = Array.isArray(input.areas) ? input.areas : [];
  if (!areas.length) {
    pushError(errors, "areas", "Add an area. A rectangle needs a length and a width.");
    return [];
  }
  if (areas.length > MAX_AREAS) {
    pushError(errors, "areas", "You can add up to 20 areas. Remove one to add another.");
  }
  const clean = [];
  areas.slice(0, MAX_AREAS).forEach((area, index) => {
    const id = `area-${index}`;
    if (area.shape === "circle") {
      const diameterFt = requireSide(errors, `${id}-diameter`, area.diameterFt);
      if (diameterFt) clean.push({ shape: "circle", diameterFt });
      return;
    }
    if (area.shape === "triangle") {
      const baseFt = requireSide(errors, `${id}-base`, area.baseFt);
      const heightFt = requireSide(errors, `${id}-height`, area.heightFt);
      if (baseFt && heightFt) clean.push({ shape: "triangle", baseFt, heightFt });
      return;
    }
    if (area.shape === "area") {
      const areaFt2 = requirePositive(errors, `${id}-area`, area.areaFt2, "an area");
      if (areaFt2 && areaFt2 > MAX_SIDE_FT * MAX_SIDE_FT) {
        pushError(errors, `${id}-area`, LIMIT_LENGTH);
        return;
      }
      if (areaFt2) clean.push({ shape: "area", areaFt2 });
      return;
    }
    const lengthFt = requireSide(errors, `${id}-length`, area.lengthFt);
    const widthFt = requireSide(errors, `${id}-width`, area.widthFt);
    if (lengthFt && widthFt) clean.push({ shape: "rect", lengthFt, widthFt });
  });
  return clean;
}

function priceLines(errors, input, parts) {
  const lines = [];
  const bagPrice = optionalPrice(errors, "priceBag", input.priceBag);
  const yardPrice = optionalPrice(errors, "priceYard", input.priceYard);
  const tonPrice = optionalPrice(errors, "priceTon", input.priceTon);
  const eachPrice = optionalPrice(errors, "priceEach", input.priceEach);
  if (bagPrice != null && parts.bags != null) {
    lines.push({ label: "Bag cost", value: formatMoney(bagPrice * parts.bags), note: "Uses your price per bag." });
  }
  if (yardPrice != null && parts.yd3 != null) {
    lines.push({ label: "Bulk cost", value: formatMoney(yardPrice * parts.yd3), note: "Uses your price per cubic yard." });
  }
  if (tonPrice != null && parts.tons != null) {
    lines.push({ label: "Cost by weight", value: formatMoney(tonPrice * parts.tons), note: "Uses your price per ton." });
  }
  if (eachPrice != null && parts.count != null) {
    lines.push({ label: "Cost", value: formatMoney(eachPrice * parts.count), note: "Uses your price." });
  }
  return lines;
}

function bagLabel(size, unit) {
  const cu = `${formatTrim(size, 2)} cu ft`;
  if (unit !== "metric") return `Bags (${cu})`;
  const liters = Math.round(((size * M3_PER_YD3 * 1000) / 27) * 10) / 10;
  return `Bags (${formatTrim(liters, 1)} L, ${cu} US order unit)`;
}

function materialLines(unit, areaFt2, vol, options) {
  const lines = [
    { label: "Area", value: displayArea(areaFt2, unit) },
    { label: "Volume", value: displayCuFt(vol.ft3, unit) },
    { label: "Yards", value: unit === "metric" ? `${displayYd(vol.yd3)} (US order unit)` : displayYd(vol.yd3), emphasis: true },
  ];
  if (options.tons) {
    lines.push({ label: "Weight", value: displayTons(vol.yd3, options.density, unit), emphasis: true });
  }
  if (options.bags && vol.bags != null) {
    lines.push({
      label: bagLabel(options.bagFt3, unit),
      value: formatInt(vol.bags),
      emphasis: true,
    });
  }
  for (const size of options.compareBags || []) {
    if (Math.abs(size - options.bagFt3) < 1e-9) continue;
    lines.push({
      label: bagLabel(size, unit),
      value: formatInt(ceilCount(vol.ft3 / size)),
    });
  }
  return lines;
}

function runVolume(input, options) {
  const errors = [];
  const unit = input.unit === "metric" ? "metric" : "us";
  const areas = readAreas(input, errors);
  const thickness = requireThickness(errors, "thickness", input.thicknessIn, options.capThickness !== false);
  const waste = requireWaste(errors, input.wastePct ?? 0);
  const density = options.tons ? requireDensity(errors, input.density) : null;
  const bagFt3 = options.bags ? requirePositive(errors, "bag", input.bagFt3, "a bag size") : null;
  if (errors.length || !areas.length) return fail(errors);
  const areaFt2 = sumAreas(areas);
  const vol = volumeEngine({
    areaFt2,
    thicknessIn: thickness,
    wastePct: waste,
    densityTons: options.tons ? density : null,
    bagFt3: options.bags ? bagFt3 : null,
  });
  const lines = materialLines(unit, areaFt2, vol, {
    tons: options.tons,
    bags: options.bags,
    density,
    bagFt3,
    compareBags: options.compareBags || [],
  });
  const priced = priceLines(errors, input, { bags: vol.bags, yd3: vol.yd3, tons: vol.tons });
  if (errors.length) return fail(errors);
  lines.push(...priced);
  const done = finish(lines, unit === "metric" && options.formulaMetric ? options.formulaMetric : options.formula);
  if (options.tons || options.bags) done.sameMaterial = true;
  return done;
}

function runPaver(input) {
  const errors = [];
  const unit = input.unit === "metric" ? "metric" : "us";
  const areas = readAreas(input, errors);
  const paverL = requireThickness(errors, "paverL", input.paverLIn, true);
  const paverW = requireThickness(errors, "paverW", input.paverWIn, true);
  const waste = requireWaste(errors, input.wastePct ?? 0);
  const baseIn = requireThickness(errors, "baseIn", input.baseIn, true);
  const sandIn = requireThickness(errors, "sandIn", input.sandIn, true);
  const bagFt3 = requirePositive(errors, "bag", input.bagFt3, "a bag size");
  const baseDensity = requireDensity(errors, input.baseDensity, "baseDensity");
  const sandDensity = requireDensity(errors, input.sandDensity, "sandDensity");
  if (errors.length || !areas.length) return fail(errors);
  const areaFt2 = sumAreas(areas);
  const paverFt2 = (paverL * paverW) / 144;
  if (!(paverFt2 > 0)) return fail([{ field: "paverL", message: LIMIT_POSITIVE }]);
  const counted = areaEngine({ areaFt2, wastePct: waste, coverageFt2: paverFt2 });
  const base = volumeEngine({ areaFt2, thicknessIn: baseIn, densityTons: baseDensity, bagFt3 });
  const sand = volumeEngine({ areaFt2, thicknessIn: sandIn, densityTons: sandDensity, bagFt3 });
  const each = 1 / paverFt2;
  const beforeExtra = areaFt2 * each;
  const rate = unit === "metric" ? each / FT2_TO_M2 : each;
  const rateUnit = unit === "metric" ? "m²" : "sq ft";
  const lead = `${displayArea(areaFt2, unit)} × ${formatTrim(rate, 2)} pavers per ${rateUnit} = ${formatTrim(beforeExtra, 0)}, plus ${formatTrim(waste, 2)}% for cuts`;
  const lines = [
    { label: "Pavers", value: formatInt(counted.count), hero: true },
    { lead: true, text: lead },
    { label: "Area", value: displayArea(areaFt2, unit) },
    { group: "Base gravel", label: "Base volume", value: displayCuFt(base.ft3, unit) },
    { group: "Base gravel", label: "Base yards", value: unit === "metric" ? `${displayYd(base.yd3)} (US order unit)` : displayYd(base.yd3) },
    { group: "Base gravel", label: "Base bags", value: formatInt(base.bags) },
    { group: "Base gravel", label: "Base weight", value: displayTons(base.yd3, baseDensity, unit) },
    { group: "Sand", label: "Sand volume", value: displayCuFt(sand.ft3, unit) },
    { group: "Sand", label: "Sand yards", value: unit === "metric" ? `${displayYd(sand.yd3)} (US order unit)` : displayYd(sand.yd3) },
    { group: "Sand", label: "Sand bags", value: formatInt(sand.bags) },
    { group: "Sand", label: "Sand weight", value: displayTons(sand.yd3, sandDensity, unit) },
  ];
  const priced = priceLines(errors, input, { bags: base.bags + sand.bags, yd3: base.yd3 + sand.yd3 });
  if (errors.length) return fail(errors);
  lines.push(...priced);
  const done = finish(lines, unit === "metric"
    ? "Pavers = area ÷ one paver, plus your extra percent, rounded up. Base and sand = area × depth."
    : "Pavers = area ÷ one paver, plus your extra percent, rounded up. Base and sand = area × depth ÷ 12.");
  done.sameMaterial = true;
  return done;
}

function runCubic(input, { cap = true } = {}) {
  const errors = [];
  const unit = input.unit === "metric" ? "metric" : "us";
  const boxes = Array.isArray(input.boxes) ? input.boxes : [];
  if (!boxes.length) pushError(errors, "boxes", "Enter a length, width, and height.");
  if (boxes.length > MAX_AREAS) pushError(errors, "boxes", "You can add up to 20 boxes. Remove one to add another.");
  let ft3 = 0;
  boxes.slice(0, MAX_AREAS).forEach((box, index) => {
    const length = cap
      ? requireSide(errors, `box-${index}-length`, box.lengthFt)
      : requireSide(errors, `box-${index}-length`, box.lengthFt);
    const width = requireSide(errors, `box-${index}-width`, box.widthFt);
    const height = requireThickness(errors, `box-${index}-height`, box.heightIn, cap);
    if (length && width && height) ft3 += length * width * (height / 12);
  });
  if (errors.length) return fail(errors);
  const yd3 = ft3 / 27;
  const lines = [
    { label: "Volume", value: displayCuFt(ft3, unit), emphasis: true },
    { label: "Yards", value: unit === "metric" ? `${displayYd(yd3)} (US order unit)` : displayYd(yd3), emphasis: true, bar: true },
    { label: "Cubic meters", value: `${formatFixed(yd3 * 0.764555, 3)} m³`, emphasis: true },
  ];
  return finish(lines, unit === "metric"
    ? "Cubic metres = length × width × height. The yards line is a US order unit. Cubic metres = cubic yards × 0.764555."
    : "Cubic feet = length × width × height. Cubic yards = cubic feet ÷ 27. Cubic meters = cubic yards × 0.764555.");
}

function runTons(input) {
  const errors = [];
  const unit = input.unit === "metric" ? "metric" : "us";
  const density = requireDensity(errors, input.density);
  let shortTons = null;
  let yd3 = null;
  if (input.edited === "yards") {
    yd3 = requirePositive(errors, "yards", input.yd3, "a volume in cubic yards");
    if (yd3 && density) shortTons = yd3 * density;
  } else {
    shortTons = requirePositive(errors, "tons", input.shortTons, "a weight");
    if (shortTons && shortTons > 100000) pushError(errors, "tons", "Enter a weight up to 100,000 tons.");
    if (shortTons && density) yd3 = shortTons / density;
  }
  if (errors.length || shortTons == null || yd3 == null) return fail(errors);
  const lines = [
    { label: "Weight", value: unit === "metric" ? `${formatFixed(metricTonsFromShort(shortTons), 2)} metric tons` : `${formatTrim(shortTons, 3)} tons`, emphasis: true },
    { label: "Yards", value: unit === "metric" ? `${displayYd(yd3)} (US order unit)` : displayYd(yd3), emphasis: true, bar: true },
    { label: "Cubic meters", value: `${formatFixed(yd3 * 0.764555, 3)} m³` },
  ];
  if (unit === "metric") {
    lines.splice(1, 0, { label: "Short tons", value: `${formatTrim(shortTons, 3)} tons` });
  } else {
    lines.push({ label: "Metric tons", value: `${formatFixed(metricTonsFromShort(shortTons), 2)} metric tons` });
  }
  const done = finish(lines, unit === "metric"
    ? "Metric tons ÷ density gives cubic metres. The yards line is a US order unit. The other direction multiplies those two numbers."
    : "Cubic yards = short tons ÷ density (tons per cubic yard). The other direction multiplies those two numbers.");
  done.raw = { shortTons, yd3 };
  return done;
}

function runSod(input) {
  const errors = [];
  const unit = input.unit === "metric" ? "metric" : "us";
  const area = requirePositive(errors, "area", input.areaFt2, "an area");
  const waste = requireWaste(errors, input.wastePct ?? 0);
  const pieceL = requirePositive(errors, "pieceL", input.pieceLIn, "a piece length");
  const pieceW = requirePositive(errors, "pieceW", input.pieceWIn, "a piece width");
  const pallet = requirePositive(errors, "pallet", input.palletFt2, "a pallet size");
  if (pieceL && pieceL / 12 > MAX_SIDE_FT) pushError(errors, "pieceL", LIMIT_LENGTH);
  if (pieceW && pieceW / 12 > MAX_SIDE_FT) pushError(errors, "pieceW", LIMIT_LENGTH);
  if (errors.length) return fail(errors);
  const coverage = (pieceL * pieceW) / 144;
  const counted = areaEngine({ areaFt2: area, wastePct: waste, coverageFt2: coverage });
  const pallets = ceilCount(counted.neededFt2 / pallet);
  const lines = [
    { label: "Area with extra", value: displayArea(counted.neededFt2, unit) },
    { label: "Pieces", value: formatInt(counted.count), emphasis: true },
    { label: "Pallets", value: formatInt(pallets), emphasis: true },
  ];
  const priced = priceLines(errors, input, { count: counted.count, yd3: counted.neededFt2 / 9 });
  if (errors.length) return fail(errors);
  lines.push(...priced);
  return finish(lines, "Pieces = area with your extra percent ÷ the area of one piece, rounded up. Pallets use the pallet size you enter.");
}

function runSeed(input) {
  const errors = [];
  const unit = input.unit === "metric" ? "metric" : "us";
  const area = requirePositive(errors, "area", input.areaFt2, "an area");
  const rate = requirePositive(errors, "rate", input.rateLb, "the pounds per 1,000 sq ft printed on the bag");
  const bag = input.bagLb == null || input.bagLb === "" ? null : requirePositive(errors, "bagLb", input.bagLb, "a bag weight");
  if (errors.length) return fail(errors);
  const pounds = (area / 1000) * rate;
  const lines = [
    { label: "Area", value: displayArea(area, unit) },
    {
      label: "Seed",
      value: unit === "metric" ? `${formatFixed(pounds * KG_PER_LB, 2)} kg` : `${formatTrim(pounds, 2)} lb`,
      emphasis: true,
    },
  ];
  if (bag) lines.push({ label: "Bags", value: formatInt(ceilCount(pounds / bag)), emphasis: true });
  return finish(lines, unit === "metric"
    ? "Seed weight = area × the rate on the bag. This page does not choose a seed or a rate."
    : "Pounds = area ÷ 1,000 × the rate on the bag. This page does not choose a seed or a rate.");
}

function runFence(input) {
  const errors = [];
  const unit = input.unit === "metric" ? "metric" : "us";
  const length = requireSide(errors, "length", input.lengthFt);
  const spacing = requireSide(errors, "spacing", input.spacingFt);
  const picket = requirePositive(errors, "picket", input.picketIn, "a picket width");
  const gap = input.gapIn == null ? 0 : input.gapIn;
  if (!Number.isFinite(gap) || gap < 0 || gap > 36) pushError(errors, "gap", "Enter a gap from 0 to 36 in.");
  const railsEach = requireRange(errors, "rails", input.rails, 1, 6, "rails per section as a whole number");
  if (errors.length) return fail(errors);
  if (Math.abs(railsEach - Math.round(railsEach)) > 1e-6) {
    return fail([{ field: "rails", message: "Enter a whole number of rails per section, from 1 to 6." }]);
  }
  const counts = fenceCounts({
    lengthFt: length,
    spacingFt: spacing,
    picketIn: picket,
    gapIn: gap,
    railsPerSection: railsEach,
  });
  const lines = [
    { label: "Run", value: displayFeet(length, unit) },
    { label: "Sections", value: formatInt(counts.sections) },
    { label: "Posts", value: formatInt(counts.posts), emphasis: true },
    { label: "Rails", value: formatInt(counts.rails), emphasis: true },
    { label: "Pickets", value: formatInt(counts.pickets), emphasis: true },
  ];
  return finish(lines, "Sections = run ÷ the distance you entered, rounded up. Posts = sections + 1. Pickets = run ÷ (picket width + gap), rounded up.");
}

function runDeck(input) {
  const errors = [];
  const span = requireSide(errors, "span", input.spanFt);
  const run = requireSide(errors, "run", input.runFt);
  const board = requirePositive(errors, "boardW", input.boardIn, "a board width");
  const gap = input.gapIn == null ? 0 : input.gapIn;
  if (!Number.isFinite(gap) || gap < 0 || gap > 12) pushError(errors, "gap", "Enter a gap from 0 to 12 in.");
  const boardLen = requireSide(errors, "boardL", input.boardFt);
  const waste = requireWaste(errors, input.wastePct ?? 0);
  if (errors.length) return fail(errors);
  const deck = deckBoards({ spanFt: span, runFt: run, boardIn: board, gapIn: gap, boardFt: boardLen, wastePct: waste });
  const lines = [
    { label: "Rows", value: formatInt(deck.rows) },
    { label: "Boards before extra", value: formatInt(deck.raw) },
    { label: "Boards to buy", value: formatInt(deck.count), emphasis: true },
  ];
  const priced = priceLines(errors, input, { count: deck.count });
  if (errors.length) return fail(errors);
  lines.push(...priced);
  return finish(lines, "Rows = the width to cover ÷ (board width + gap), rounded up. Boards = rows × boards along the run, plus your extra percent, rounded up. This counts deck boards only.");
}

function runRoof(input) {
  const errors = [];
  const unit = input.unit === "metric" ? "metric" : "us";
  const length = requireSide(errors, "length", input.lengthFt);
  const width = requireSide(errors, "width", input.widthFt);
  const pitch = requireRange(errors, "pitch", input.pitch, 0, 24, "a pitch");
  const waste = requireWaste(errors, input.wastePct ?? 0);
  const perSquare = requirePositive(errors, "bundles", input.bundlesPerSquare, "bundles per square");
  if (perSquare && perSquare > 20) pushError(errors, "bundles", "Enter bundles per square from above 0 up to 20.");
  if (errors.length) return fail(errors);
  const roof = roofCover({
    planFt2: length * width,
    pitch,
    wastePct: waste,
    bundlesPerSquare: perSquare,
  });
  const areaText = unit === "metric"
    ? `${formatFixed(roof.area * FT2_TO_M2, 1)} m²`
    : `${formatFixed(roof.area, 1)} sq ft`;
  const wasteText = unit === "metric"
    ? `${formatFixed(roof.withWaste * FT2_TO_M2, 1)} m²`
    : `${formatFixed(roof.withWaste, 1)} sq ft`;
  const lines = [
    { label: "Pitch factor", value: formatFixed(roof.factor, 3) },
    { label: "Roof area", value: areaText },
    { label: "With extra", value: wasteText },
    { label: "Squares", value: formatFixed(roof.squares, 2), emphasis: true },
    { label: "Bundles", value: formatInt(roof.bundles), emphasis: true },
  ];
  return finish(lines, unit === "metric"
    ? "Roof area = plan length × plan width × √(1 + (pitch ÷ 12)²). One square is 9.29 m². Bundles = squares × bundles per square, rounded up."
    : "Roof area = plan length × plan width × √(1 + (pitch ÷ 12)²). One square is 100 sq ft. Bundles = squares × bundles per square, rounded up.");
}

function runSiding(input) {
  const errors = [];
  const unit = input.unit === "metric" ? "metric" : "us";
  const perimeter = requireSide(errors, "perimeter", input.perimeterFt);
  const height = requireSide(errors, "height", input.heightFt);
  const doors = requireRange(errors, "doors", input.doors, 0, 40, "a door count");
  const windows = requireRange(errors, "windows", input.windows, 0, 80, "a window count");
  const doorArea = requireRange(errors, "doorArea", input.doorFt2, 0, 200, "the area of one door");
  const windowArea = requireRange(errors, "windowArea", input.windowFt2, 0, 200, "the area of one window");
  const waste = requireWaste(errors, input.wastePct ?? 0);
  const coverage = input.coverageFt2 == null || input.coverageFt2 === ""
    ? null
    : requirePositive(errors, "coverage", input.coverageFt2, "the coverage on the box");
  if (errors.length) return fail(errors);
  const gross = perimeter * height;
  const openings = doors * doorArea + windows * windowArea;
  const net = gross - openings;
  if (!(net > 0)) {
    return fail([{ field: "doors", message: "The openings are larger than the walls. Enter fewer openings or a larger wall." }]);
  }
  const withWaste = net * (1 + waste / 100);
  const lines = [
    { label: "Wall area", value: displayArea(net, unit) },
    { label: "With extra", value: displayArea(withWaste, unit), emphasis: true },
    { label: "Squares", value: formatTrim(withWaste / 100, 2), emphasis: true },
  ];
  if (coverage) lines.push({ label: "Boxes", value: formatInt(ceilCount(withWaste / coverage)), emphasis: true });
  return finish(lines, unit === "metric"
    ? "Wall area = perimeter × height − openings. Squares = that area, plus your extra percent, ÷ 9.29 m²."
    : "Wall area = perimeter × height − openings. Squares = that area, plus your extra percent, ÷ 100.");
}

function runBoardFoot(input) {
  const errors = [];
  const unit = input.unit === "metric" ? "metric" : "us";
  const rows = Array.isArray(input.rows) ? input.rows : [];
  if (!rows.length) pushError(errors, "rows", "Enter a thickness, width, length, and piece count.");
  if (rows.length > MAX_AREAS) pushError(errors, "rows", "You can add up to 20 sizes. Remove one to add another.");
  let total = 0;
  rows.slice(0, MAX_AREAS).forEach((row, index) => {
    const thickness = requirePositive(errors, `row-${index}-thickness`, row.thicknessIn, "a thickness");
    const width = requirePositive(errors, `row-${index}-width`, row.widthIn, "a width");
    const length = requireSide(errors, `row-${index}-length`, row.lengthFt);
    const count = requirePositive(errors, `row-${index}-count`, row.count, "a piece count");
    if (thickness && thickness > 36) pushError(errors, `row-${index}-thickness`, "Enter a thickness up to 36 in.");
    if (width && width > 48) pushError(errors, `row-${index}-width`, "Enter a width up to 48 in.");
    if (thickness && width && length && count) total += boardFeet({ thicknessIn: thickness, widthIn: width, lengthFt: length, count }).total;
  });
  const price = optionalPrice(errors, "priceEach", input.priceEach);
  if (errors.length) return fail(errors);
  const lines = [{ label: "Board feet", value: formatTrim(total, 2), emphasis: true }];
  if (price != null) lines.push({ label: "Cost", value: formatMoney(price * total), note: unit === "metric" ? "Uses your price per board foot, converted from the metric sizes." : "Uses your price per board foot." });
  return finish(lines, unit === "metric"
    ? "Board feet = thickness (cm) × width (cm) × length (m) × pieces, converted with the standard board-foot rule."
    : "Board feet = thickness (in) × width (in) × length (ft) × pieces ÷ 12.");
}

function runPlywood(input) {
  const errors = [];
  const unit = input.unit === "metric" ? "metric" : "us";
  const length = requireSide(errors, "length", input.lengthFt);
  const width = requireSide(errors, "width", input.widthFt);
  const waste = requireWaste(errors, input.wastePct ?? 0);
  const sheet = requirePositive(errors, "sheet", input.sheetFt2, "a sheet size");
  if (errors.length) return fail(errors);
  const area = length * width;
  const counted = areaEngine({ areaFt2: area, wastePct: waste, coverageFt2: sheet });
  const lines = [
    { label: "Area", value: displayArea(area, unit) },
    { label: "With extra", value: displayArea(counted.neededFt2, unit) },
    { label: "Sheets", value: formatInt(counted.count), emphasis: true },
  ];
  return finish(lines, "Sheets = area, plus your extra percent, ÷ the sheet area, rounded up.");
}

function runLinear(input) {
  const errors = [];
  const unit = input.unit === "metric" ? "metric" : "us";
  const rows = Array.isArray(input.rows) ? input.rows : [];
  if (!rows.length) pushError(errors, "rows", "Enter a piece count and a length.");
  if (rows.length > MAX_AREAS) pushError(errors, "rows", "You can add up to 20 rows. Remove one to add another.");
  let total = 0;
  rows.slice(0, MAX_AREAS).forEach((row, index) => {
    const count = requirePositive(errors, `row-${index}-count`, row.count, "a piece count");
    const length = requireSide(errors, `row-${index}-length`, row.lengthFt);
    if (count && length) total += count * length;
  });
  const price = optionalPrice(errors, "priceEach", input.priceEach);
  if (errors.length) return fail(errors);
  const lines = [{
    label: "Total length",
    value: unit === "metric" ? `${formatTrim(total * FT_TO_M, 2)} m` : `${formatTrim(total, 2)} linear ft`,
    emphasis: true,
  }];
  if (price != null) lines.push({ label: "Cost", value: formatMoney(price * total), note: unit === "metric" ? "Uses your price per metre." : "Uses your price per linear foot." });
  return finish(lines, "Total length = each piece count × that length, added together.");
}

function runPaint(input) {
  const errors = [];
  const unit = input.unit === "metric" ? "metric" : "us";
  const length = requireSide(errors, "length", input.lengthFt);
  const width = requireSide(errors, "width", input.widthFt);
  const height = requireSide(errors, "height", input.heightFt);
  const doors = requireRange(errors, "doors", input.doors, 0, 20, "a door count");
  const windows = requireRange(errors, "windows", input.windows, 0, 40, "a window count");
  const doorArea = requireRange(errors, "doorArea", input.doorFt2, 0, 80, "the area of one door");
  const windowArea = requireRange(errors, "windowArea", input.windowFt2, 0, 80, "the area of one window");
  const coats = requireRange(errors, "coats", input.coats, 1, 5, "a coat count");
  const coverage = requirePositive(errors, "coverage", input.coverageFt2, "the coverage on the can");
  if (errors.length) return fail(errors);
  const gross = 2 * (length + width) * height;
  const net = gross - doors * doorArea - windows * windowArea;
  if (!(net > 0)) {
    return fail([{ field: "doors", message: "The openings are larger than the walls. Enter fewer openings or a larger room." }]);
  }
  const paint = paintGallons(net, coats, coverage);
  const lines = unit === "metric"
    ? [
      { label: "Wall area", value: displayArea(net, unit) },
      { label: "To buy", value: `${formatInt(ceilCount(paint.gallons * L_PER_GAL))} liters`, emphasis: true },
    ]
    : [
      { label: "Wall area", value: displayArea(net, unit) },
      { label: "Gallons", value: `${formatFixed(paint.gallons, 3)} gallons` },
      { label: "To buy", value: paintLabel(paint), emphasis: true },
    ];
  return finish(lines, unit === "metric"
    ? "Wall area = the room perimeter × wall height, minus doors and windows. Liters = wall area × coats ÷ the coverage on the can."
    : "Wall area = the room perimeter × wall height, minus doors and windows. Gallons = wall area × coats ÷ the coverage on the can.");
}

function paintLabel(paint) {
  if (paint.quarts === 0) return `${formatInt(paint.buy)} gallon${paint.buy === 1 ? "" : "s"}`;
  const whole = `${formatInt(paint.whole)} gallon${paint.whole === 1 ? "" : "s"}`;
  const quarts = `${formatInt(paint.quarts)} quart${paint.quarts === 1 ? "" : "s"}`;
  return `${whole} + ${quarts} (or ${formatInt(paint.buy)} gallons)`;
}

function runTile(input) {
  const errors = [];
  const unit = input.unit === "metric" ? "metric" : "us";
  const length = requireSide(errors, "length", input.lengthFt);
  const width = requireSide(errors, "width", input.widthFt);
  const tileL = requirePositive(errors, "tileL", input.tileLIn, "a tile length");
  const tileW = requirePositive(errors, "tileW", input.tileWIn, "a tile width");
  const waste = requireWaste(errors, input.wastePct ?? 0);
  const perBox = requirePositive(errors, "perBox", input.perBox, "how many tiles are in a box");
  if (errors.length) return fail(errors);
  const area = length * width;
  const tileFt2 = (tileL * tileW) / 144;
  const tiles = areaEngine({ areaFt2: area, wastePct: waste, coverageFt2: tileFt2 }).count;
  const boxes = ceilCount(tiles / perBox);
  const lines = [
    { label: "Area", value: displayArea(area, unit) },
    { label: "Tiles", value: formatInt(tiles), emphasis: true },
    { label: "Boxes", value: formatInt(boxes), emphasis: true },
  ];
  return finish(lines, "Tiles = area ÷ one tile, plus your extra percent, rounded up. Boxes = tiles ÷ tiles per box, rounded up. Grout joints are not subtracted.");
}

function runWallpaper(input) {
  const errors = [];
  const perimeter = requireSide(errors, "perimeter", input.perimeterFt);
  const height = requireSide(errors, "height", input.heightFt);
  const rollW = requirePositive(errors, "rollW", input.rollWidthIn, "a roll width");
  const rollL = requireSide(errors, "rollL", input.rollLengthFt);
  const repeat = input.repeatIn == null ? 0 : input.repeatIn;
  if (!Number.isFinite(repeat) || repeat < 0 || repeat > 120) {
    pushError(errors, "repeat", "Enter a pattern repeat from 0 to 120 in. Use 0 when the roll has no pattern match.");
  }
  if (errors.length) return fail(errors);
  const paper = wallpaperRolls({
    perimeterFt: perimeter,
    heightFt: height,
    rollWidthIn: rollW,
    rollLengthFt: rollL,
    repeatIn: repeat,
  });
  if (!(paper.perRoll > 0)) {
    return fail([{ field: "rollL", message: "This roll is shorter than one strip. Enter a longer roll or a shorter wall." }]);
  }
  const lines = [
    { label: "Strips", value: formatInt(paper.strips) },
    { label: "Strips per roll", value: formatInt(paper.perRoll) },
    { label: "Rolls", value: formatInt(paper.rolls), emphasis: true },
  ];
  return finish(lines, "Strips = the room perimeter ÷ the roll width, rounded up. Doors and windows are not removed, so the count stays on the safe side. A pattern repeat makes each strip longer.");
}

function runDrywall(input) {
  const errors = [];
  const unit = input.unit === "metric" ? "metric" : "us";
  const length = requireSide(errors, "length", input.lengthFt);
  const width = requireSide(errors, "width", input.widthFt);
  const height = requireSide(errors, "height", input.heightFt);
  const waste = requireWaste(errors, input.wastePct ?? 0);
  if (errors.length) return fail(errors);
  const walls = 2 * (length + width) * height;
  const area = walls + (input.ceiling ? length * width : 0);
  const withWaste = area * (1 + waste / 100);
  const lines = [
    { label: "Area", value: displayArea(area, unit) },
    { label: "With extra", value: displayArea(withWaste, unit) },
    { label: "4×8 sheets", value: formatInt(ceilCount(withWaste / 32)), emphasis: true },
    { label: "4×12 sheets", value: formatInt(ceilCount(withWaste / 48)), emphasis: true },
  ];
  return finish(lines, "Area = the wall perimeter × height, plus the ceiling when that box is checked. Sheets = that area, plus your extra percent, ÷ the sheet area, rounded up.");
}

function runFlooring(input) {
  const errors = [];
  const unit = input.unit === "metric" ? "metric" : "us";
  const length = requireSide(errors, "length", input.lengthFt);
  const width = requireSide(errors, "width", input.widthFt);
  const waste = requireWaste(errors, input.wastePct ?? 0);
  const perBox = requirePositive(errors, "perBox", input.perBox, "the square feet printed on the box");
  if (errors.length) return fail(errors);
  const area = length * width;
  const needed = area * (1 + waste / 100);
  const boxes = ceilCount(needed / perBox);
  const names = { laminate: "Laminate boxes", vinyl: "Vinyl boxes", hardwood: "Hardwood boxes" };
  const lines = [
    { label: "Area", value: displayArea(area, unit) },
    { label: "With extra", value: displayArea(needed, unit) },
    { label: names[input.floorType] || "Boxes", value: formatInt(boxes), emphasis: true },
  ];
  return finish(lines, "Boxes = area, plus your extra percent, ÷ the coverage printed on the box, rounded up.");
}

function runCarpet(input) {
  const errors = [];
  const unit = input.unit === "metric" ? "metric" : "us";
  const length = requireSide(errors, "length", input.lengthFt);
  const width = requireSide(errors, "width", input.widthFt);
  const waste = requireWaste(errors, input.wastePct ?? 0);
  if (errors.length) return fail(errors);
  const area = length * width;
  const needed = area * (1 + waste / 100);
  const lines = [
    { label: "Area", value: unit === "metric" ? `${formatTrim(Number(formatCanonical(length, "ft", "metric")) * Number(formatCanonical(width, "ft", "metric")), 2)} m²` : `${formatTrim(area, 2)} sq ft` },
    { label: "Square yards", value: unit === "metric" ? `${formatTrim(area / 9, 2)} sq yd (US order unit)` : `${formatTrim(area / 9, 2)} sq yd` },
    { label: "With extra", value: unit === "metric" ? displayArea(needed, unit) : `${formatTrim(needed / 9, 2)} sq yd`, emphasis: true },
  ];
  return finish(lines, unit === "metric"
    ? "Square metres = length × width. The extra percent is added to that area. Square yards = square metres ÷ 0.836127 (US order unit). Seams are not laid out."
    : "Square yards = length × width ÷ 9. The extra percent is added to that area. Seams are not laid out.");
}

function runInsulation(input) {
  const errors = [];
  const unit = input.unit === "metric" ? "metric" : "us";
  const area = requirePositive(errors, "area", input.areaFt2, "an area");
  const waste = requireWaste(errors, input.wastePct ?? 0);
  const perPack = requirePositive(errors, "perPack", input.perPack, "the coverage printed on the package");
  if (errors.length) return fail(errors);
  const needed = area * (1 + waste / 100);
  const packs = ceilCount(needed / perPack);
  const lines = [
    { label: "Area", value: displayArea(area, unit) },
    { label: "Packages", value: formatInt(packs), emphasis: true },
  ];
  return finish(lines, "Packages = area, plus your extra percent, ÷ the coverage printed on the package, rounded up.");
}

function runWainscot(input) {
  const errors = [];
  const unit = input.unit === "metric" ? "metric" : "us";
  const length = requireSide(errors, "length", input.lengthFt);
  const door = input.doorFt == null ? 0 : input.doorFt;
  if (!Number.isFinite(door) || door < 0) pushError(errors, "door", "Enter a door width of 0 or more.");
  if (door > length) pushError(errors, "door", "The door is wider than the wall. Enter a shorter door width.");
  const panelH = requirePositive(errors, "panelH", input.panelIn, "a panel height");
  if (panelH && panelH > 96) pushError(errors, "panelH", "Enter a panel height up to 96 in, the long side of a 4×8 sheet.");
  const waste = requireWaste(errors, input.wastePct ?? 0);
  const stick = requireSide(errors, "piece", input.stickFt);
  if (errors.length) return fail(errors);
  const open = length - door;
  const panels = ceilCount((open * 12) / 48);
  const perSheet = Math.floor(96 / panelH);
  if (!(perSheet > 0)) return fail([{ field: "panelH", message: "Enter a panel height that fits on a 4×8 sheet." }]);
  const sheets = ceilCount(panels / perSheet);
  const shownM = unit === "metric" ? Number(formatTrim(stick * FT_TO_M, 3)) : null;
  const pieceFt = unit === "metric" ? shownM / FT_TO_M : stick;
  const trim = lengthEngine({ lengthFt: open, wastePct: waste, pieceFt });
  const pieceLength = unit === "metric" ? ` (${formatTrim(shownM, 3)} m)` : "";
  const lines = [
    { label: "Length after the door", value: displayFeet(open, unit) },
    { label: "Panels", value: formatInt(panels), emphasis: true },
    { label: "Sheets", value: formatInt(sheets), emphasis: true },
    { label: "Top trim", value: displayFeet(open, unit) },
    { label: `Top pieces${pieceLength}`, value: formatInt(trim.count), emphasis: true },
    { label: "Base trim", value: displayFeet(open, unit) },
    { label: `Base pieces${pieceLength}`, value: formatInt(trim.count) },
  ];
  return finish(lines, unit === "metric"
    ? "Panels = the length after the door ÷ 1.219 m, rounded up. Each sheet is 1.219 m by 2.438 m and is cut across the panel height. Trim pieces = that length, plus your extra percent, ÷ the piece length, rounded up."
    : "Panels = the length after the door ÷ 4 ft, rounded up. Each 4×8 sheet is cut across the panel height. Trim pieces = that length, plus your extra percent, ÷ the piece length, rounded up.");
}

function runBatten(input) {
  const errors = [];
  const unit = input.unit === "metric" ? "metric" : "us";
  const wall = requirePositive(errors, "wall", input.wallIn, "a wall width");
  if (wall && wall / 12 > MAX_SIDE_FT) pushError(errors, "wall", LIMIT_LENGTH);
  const height = requireSide(errors, "height", input.heightFt);
  const batten = requirePositive(errors, "batten", input.battenIn, "a board width");
  const gap = input.gapIn == null ? 0 : input.gapIn;
  if (!Number.isFinite(gap) || gap < 0 || gap > 48) pushError(errors, "gap", "Enter a gap from 0 to 48 in.");
  const rails = requireRange(errors, "rails", input.rails, 0, 6, "how many horizontal boards");
  const board = requireSide(errors, "boardL", input.boardFt);
  const waste = requireWaste(errors, input.wastePct ?? 0);
  if (errors.length) return fail(errors);
  const layout = battenLayout({
    wallIn: wall,
    battenIn: batten,
    gapIn: gap,
    heightFt: height,
    rails,
    wastePct: waste,
    boardFt: board,
  });
  if (layout.gap < -1e-6) {
    return fail([{ field: "batten", message: "These boards are wider than the wall. Enter a narrower board or a wider wall." }]);
  }
  const lines = [
    { label: "Boards", value: formatInt(layout.count), emphasis: true, tile: true },
    { label: "Gap", value: unit === "metric" ? `${formatTrim(layout.gap * IN_TO_CM, 2)} cm` : formatInches(layout.gap), tile: true },
    { label: "Total length", value: unit === "metric" ? `${formatTrim(layout.lengthFt * FT_TO_M, 2)} m` : `${formatTrim(layout.lengthFt, 2)} ft` },
    { label: "With extra", value: unit === "metric" ? `${formatTrim(layout.withWaste * FT_TO_M, 2)} m` : `${formatTrim(layout.withWaste, 2)} ft` },
    { label: "Boards to buy", value: formatInt(layout.boards), emphasis: true },
  ];
  if (layout.tall) {
    const boardLabel = unit === "metric"
      ? `${formatTrim(board * FT_TO_M, 2)} m`
      : `${formatTrim(board, 2)} ft`;
    lines.push({
      label: "Note",
      value: `Your wall is taller than one ${boardLabel} board. Choose a longer board length or plan a joint.`,
    });
  }
  return finish(lines, "Boards are placed at both ends. The count is the smallest number whose gap is no wider than the gap you entered. Horizontal boards are added at the wall width, then your extra percent is applied. When the wall is taller than one board, each vertical board uses enough board lengths to cover the height.");
}

function runBaseboard(input) {
  const errors = [];
  const unit = input.unit === "metric" ? "metric" : "us";
  const length = requireSide(errors, "length", input.lengthFt);
  const width = requireSide(errors, "width", input.widthFt);
  const door = input.doorFt == null ? 0 : input.doorFt;
  if (!Number.isFinite(door) || door < 0) pushError(errors, "door", "Enter a door width of 0 or more.");
  const waste = requireWaste(errors, input.wastePct ?? 0);
  if (errors.length) return fail(errors);
  const perimeter = 2 * (length + width);
  if (door > perimeter) return fail([{ field: "door", message: "The door is wider than the room. Enter a shorter door width." }]);
  const open = perimeter - door;
  const needed = open * (1 + waste / 100);
  const stocks = unit === "metric"
    ? [2.4, 3.6, 4.8].map((meters) => ({ feet: meters / FT_TO_M, lengthLabel: `${formatTrim(meters, 1)} m` }))
    : [8, 12, 16].map((feet) => ({ feet, lengthLabel: `${formatTrim(feet, 0)} ft` }));
  const pieceLine = (stock, emphasize) => {
    const count = formatInt(ceilCount(needed / stock.feet));
    return {
      label: `${stock.lengthLabel} pieces`,
      value: count,
      ...(emphasize ? { emphasis: true, bar: true, barText: `${count} pieces (${stock.lengthLabel})` } : {}),
    };
  };
  const lines = [
    { label: "Length after the door", value: displayFeet(open, unit) },
    { label: "With extra", value: unit === "metric" ? `${formatTrim(needed * FT_TO_M, 2)} m` : `${formatTrim(needed, 2)} ft`, emphasis: true },
    ...stocks.map((stock, index) => pieceLine(stock, index === 0)),
  ];
  return finish(lines, "Length after the door = the room perimeter − the door width. Pieces = that length, plus your extra percent, ÷ the piece length, rounded up.");
}

const VOLUME_METRIC = "Cubic metres = area × depth. A centimetre depth is divided by 100. Bags = that volume ÷ the bag size, rounded up. The yards line is a US order unit.";
const VOLUME_METRIC_TONS = "Cubic metres = area × depth. A centimetre depth is divided by 100. Weight uses the density you enter. Bags = that volume ÷ the bag size, rounded up. The yards line is a US order unit.";
const VOLUME = {
  mulch: { tons: false, bags: true, compareBags: [2, 3], formula: "Cubic feet = area × depth in inches ÷ 12. Cubic yards = cubic feet ÷ 27. Bags = cubic feet ÷ bag size, rounded up.", formulaMetric: VOLUME_METRIC },
  gravel: { tons: true, bags: true, formula: "Cubic feet = area × depth in inches ÷ 12. Tons = cubic yards × density. Bags = cubic feet ÷ bag size, rounded up.", formulaMetric: VOLUME_METRIC_TONS },
  "paver-base": { tons: true, bags: true, formula: "Base gravel = area × depth in inches ÷ 12. Tons = cubic yards × density. Bags = cubic feet ÷ bag size, rounded up.", formulaMetric: "Base gravel, as cubic metres, = area × depth. A centimetre depth is divided by 100. Weight uses the density you enter. The yards line is a US order unit." },
  "paver-sand": { tons: true, bags: true, formula: "Bedding sand = area × depth in inches ÷ 12. Tons = cubic yards × density. Bags = cubic feet ÷ bag size, rounded up.", formulaMetric: "Bedding sand, as cubic metres, = area × depth. A centimetre depth is divided by 100. Weight uses the density you enter. The yards line is a US order unit." },
  "pea-gravel": { tons: true, bags: true, formula: "Circle area = π × radius². Volume = area × depth in inches ÷ 12.", formulaMetric: "Circle area = π × radius². Cubic metres = area × depth. A centimetre depth is divided by 100." },
  driveway: { tons: true, bags: true, formula: "This is one layer: cubic feet = area × the depth you enter ÷ 12. Tons = cubic yards × density.", formulaMetric: "This is one layer: cubic metres = area × depth. A centimetre depth is divided by 100. Weight uses the density you enter. The yards line is a US order unit." },
  rock: { tons: true, bags: true, formula: "Cubic feet = area × depth in inches ÷ 12. Tons = cubic yards × density.", formulaMetric: VOLUME_METRIC_TONS },
  sand: { tons: true, bags: true, formula: "Cubic feet = area × depth in inches ÷ 12. Tons = cubic yards × density. Bags = cubic feet ÷ bag size, rounded up.", formulaMetric: VOLUME_METRIC_TONS },
  soil: { tons: true, bags: true, compareBags: [1.5, 1, 2], formula: "A raised bed is length × width × height. Spread soil uses the same steps with the depth you enter.", formulaMetric: "A raised bed is length × width × height. Spread soil uses the same steps with the depth you enter. Volume is shown as cubic metres." },
  compost: { tons: false, bags: true, formula: "Cubic feet = area × depth in inches ÷ 12. Bags = cubic feet ÷ bag size, rounded up.", formulaMetric: VOLUME_METRIC },
};

export function evaluate(id, input = {}) {
  try {
    if (id === "paver") return runPaver(input);
    if (VOLUME[id]) return runVolume(input, VOLUME[id]);
    if (id === "cubic-yard") return runCubic(input, { cap: true });
    if (id === "cubic-feet") return runCubic(input, { cap: false });
    if (id === "tons") return runTons(input);
    if (id === "sod") return runSod(input);
    if (id === "seed") return runSeed(input);
    if (id === "fence") return runFence(input);
    if (id === "deck") return runDeck(input);
    if (id === "roof") return runRoof(input);
    if (id === "siding") return runSiding(input);
    if (id === "board-foot") return runBoardFoot(input);
    if (id === "plywood") return runPlywood(input);
    if (id === "linear") return runLinear(input);
    if (id === "paint") return runPaint(input);
    if (id === "tile") return runTile(input);
    if (id === "wallpaper") return runWallpaper(input);
    if (id === "drywall") return runDrywall(input);
    if (id === "flooring") return runFlooring(input);
    if (id === "carpet") return runCarpet(input);
    if (id === "insulation") return runInsulation(input);
    if (id === "wainscot") return runWainscot(input);
    if (id === "batten") return runBatten(input);
    if (id === "baseboard") return runBaseboard(input);
    if (BATCH1_IDS.includes(id)) return evaluateBatch1(id, input);
    return fail([{ field: "tool", message: "This calculator is not available." }]);
  } catch {
    return fail([{ field: "tool", message: "Check the highlighted fields and enter a number in range." }]);
  }
}

export function summaryText(name, lines, url) {
  const out = [name];
  for (const line of lines || []) {
    if (!line.label || line.value == null || line.value === "") continue;
    out.push(`${line.label}: ${line.value}`);
  }
  out.push("");
  out.push(url);
  return out.join("\n");
}

export function lineValue(result, label) {
  const line = result.lines.find((item) => item.label === label);
  return line ? line.value : "";
}
