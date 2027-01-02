/**
 * Shared math for every calculator: length parsing, rounding, and the
 * three quantity engines (volume, area, length).
 * Canonical length is feet. Canonical thickness is inches.
 */

export const FT_TO_M = 0.3048;
export const IN_TO_CM = 2.54;
export const FT2_TO_M2 = FT_TO_M * FT_TO_M;
export const M3_PER_YD3 = 0.764555;
export const KG_PER_LB = 0.45359237;
export const LB_PER_SHORT_TON = 2000;
export const L_PER_GAL = 3.785411784;
export const MAX_SIDE_FT = 10000;
export const MAX_THICKNESS_IN = 36;
export const MAX_WASTE_PCT = 50;
export const MIN_DENSITY = 0.1;
export const MAX_DENSITY = 5;
export const MAX_AREAS = 20;

export const LIMIT_LENGTH = "Enter a length greater than 0 and at most 10,000 ft (3,048 m). You can type 12 ft 6 in or 3.8 m.";
export const LIMIT_THICKNESS = "Enter a depth greater than 0 and at most 36 in (91 cm).";
export const LIMIT_WASTE = "Enter Extra (%) from 0 to 50.";
export const LIMIT_DENSITY = "Enter a density from 0.1 to 5 tons per cubic yard. Check the product or supplier. Their number can differ.";
export const LIMIT_POSITIVE = "Enter a number greater than 0.";
export const LIMIT_BAD = "Use a number such as 12, 1,000, 3,5, 12 ft 6 in, or 3.8 m.";
export const LENGTH_HINT = `Type a length like 12, 12.5, or 12' 6".`;
export const INTEGER_HINT = "Type a whole number like 8.";
export const NUMBER_HINT = "Type a number like 10.";
export const MONEY_HINT = "Type a price like $4.50.";
export const RATE_HINT = "Type a rate like 5.";
export const PERCENT_HINT = "Type an Extra (%) from 0 to 50.";
export const PITCH_HINT = "Enter a pitch from 0 to 24.";

/** Round half away from zero to 6 decimal places, then take the next whole number. */
export function round6(n) {
  return Math.round(n * 1e6) / 1e6;
}

export function ceilCount(n) {
  if (!Number.isFinite(n)) return NaN;
  const rounded = round6(n);
  if (rounded <= 0) return 0;
  const whole = Math.round(rounded);
  if (Math.abs(rounded - whole) < 1e-9) return whole;
  return Math.ceil(rounded);
}

export function roundTo(n, dp) {
  const p = 10 ** dp;
  const rounded = Math.round(n * p) / p;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function formatFixed(n, dp) {
  const rounded = roundTo(n, dp);
  return rounded.toLocaleString("en-US", {
    minimumFractionDigits: dp,
    maximumFractionDigits: dp,
  });
}

export function formatTrim(n, dp) {
  const rounded = roundTo(n, dp);
  return rounded.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: dp,
  });
}

export function formatInt(n) {
  return Math.round(n).toLocaleString("en-US");
}

export function formatMoney(n) {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

/**
 * Parse a written number.
 * "1,000" is one thousand. "3,5" is 3.5 when the comma is not a thousands group.
 */
/** Full-width digits and ． become half-width. ½ is one half. */
export function normalizeWritten(input) {
  return String(input ?? "")
    .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/．/g, ".")
    .replace(/½/g, " 1/2")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseNumber(input) {
  if (typeof input === "number") {
    if (!Number.isFinite(input)) return { ok: false, reason: "invalid" };
    return { ok: true, value: input };
  }
  let raw = normalizeWritten(input);
  if (!raw) return { ok: false, reason: "empty" };
  raw = raw.replace(/^\$/, "").replace(/%$/, "").trim();
  const mixed = raw.match(/^([+-]?\d+)\s+(\d+)\s*\/\s*(\d+)$/);
  if (mixed) {
    const whole = Number(mixed[1]);
    const num = Number(mixed[2]);
    const den = Number(mixed[3]);
    if (!den) return { ok: false, reason: "invalid" };
    return { ok: true, value: whole + num / den };
  }
  const slash = raw.match(/^([+-]?\d+)\s*\/\s*(\d+)$/);
  if (slash) {
    const den = Number(slash[2]);
    if (!den) return { ok: false, reason: "invalid" };
    return { ok: true, value: Number(slash[1]) / den };
  }
  const spaced = raw.match(/^([+-]?\d+)\s+(\d+)$/);
  if (spaced && spaced[2].length !== 3) return { ok: false, reason: "invalid" };
  if (/^[+-]?\d{1,3}(?: \d{3})+(?:\.\d+)?$/.test(raw)) raw = raw.replace(/ /g, "");
  raw = raw.replace(/\s+/g, "");
  let sign = 1;
  if (raw.startsWith("+")) raw = raw.slice(1);
  else if (raw.startsWith("-")) {
    sign = -1;
    raw = raw.slice(1);
  }
  if (!raw) return { ok: false, reason: "invalid" };
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(raw)) {
    return { ok: true, value: sign * Number(raw.replace(/,/g, "")) };
  }
  if (/^\d+,\d+$/.test(raw)) {
    const frac = raw.slice(raw.lastIndexOf(",") + 1);
    if (frac.length !== 3) {
      return { ok: true, value: sign * Number(raw.replace(",", ".")) };
    }
  }
  if (/^\d+\.\d+$/.test(raw) || /^\d+$/.test(raw) || /^\.\d+$/.test(raw)) {
    return { ok: true, value: sign * Number(raw) };
  }
  return { ok: false, reason: "invalid" };
}

function unitToFeet(value, unit) {
  switch (unit) {
    case "ft":
      return value;
    case "in":
      return value / 12;
    case "yd":
      return value * 3;
    case "m":
      return value / FT_TO_M;
    case "cm":
      return value / (FT_TO_M * 100);
    case "mm":
      return value / (FT_TO_M * 1000);
    default:
      return value;
  }
}

/**
 * Parse a length into feet.
 * defaultUnit is used when the text has no unit: "ft", "in", "m", "cm", or "yd".
 */
export function parseLength(input, defaultUnit = "ft") {
  if (typeof input === "number") {
    if (!Number.isFinite(input)) return { ok: false, reason: "invalid" };
    return { ok: true, feet: unitToFeet(input, defaultUnit) };
  }
  let raw = normalizeWritten(input).toLowerCase();
  if (!raw) return { ok: false, reason: "empty" };
  raw = raw
    .replace(/[′’]/g, "'")
    .replace(/[″”]/g, '"')
    .replace(/inches\b/g, "in")
    .replace(/inch\b/g, "in")
    .replace(/feet\b/g, "ft")
    .replace(/foot\b/g, "ft")
    .replace(/\s+/g, " ")
    .trim();

  const mixed = raw.match(/^([+-]?\d+)\s+(\d+)\s*\/\s*(\d+)\s*(mm|cm|m|yd|ft|in|'|")?$/);
  if (mixed) {
    const whole = parseNumber(mixed[1]);
    const num = parseNumber(mixed[2]);
    const den = parseNumber(mixed[3]);
    if (!whole.ok || !num.ok || !den.ok || !den.value) return { ok: false, reason: "invalid" };
    const value = whole.value + num.value / den.value;
    const mark = mixed[4];
    if (!mark) return { ok: true, feet: unitToFeet(value, defaultUnit) };
    if (mark === "'") return { ok: true, feet: value };
    if (mark === '"') return { ok: true, feet: value / 12 };
    return { ok: true, feet: unitToFeet(value, mark) };
  }
  const bareFeetInches = raw.match(/^([+-]?\d+)\s+(\d+)$/);
  if (bareFeetInches && bareFeetInches[2].length !== 3) {
    const feet = parseNumber(bareFeetInches[1]);
    const inches = parseNumber(bareFeetInches[2]);
    if (!feet.ok || !inches.ok) return { ok: false, reason: "invalid" };
    return { ok: true, feet: feet.value + inches.value / 12 };
  }

  const feetInches = raw.match(/^([+-]?[\d.,]+)\s*(?:'|ft)\s*([+-]?[\d.,]+)\s*(?:"|in)?$/);
  if (feetInches) {
    const feet = parseNumber(feetInches[1]);
    const inches = parseNumber(feetInches[2]);
    if (!feet.ok || !inches.ok) return { ok: false, reason: "invalid" };
    return { ok: true, feet: feet.value + inches.value / 12 };
  }
  const feetOnly = raw.match(/^([+-]?[\d.,]+)\s*(?:'|ft)$/);
  if (feetOnly) {
    const feet = parseNumber(feetOnly[1]);
    if (!feet.ok) return { ok: false, reason: "invalid" };
    return { ok: true, feet: feet.value };
  }
  const inchesOnly = raw.match(/^([+-]?[\d.,]+)\s*(?:"|in)$/);
  if (inchesOnly) {
    const inches = parseNumber(inchesOnly[1]);
    if (!inches.ok) return { ok: false, reason: "invalid" };
    return { ok: true, feet: inches.value / 12 };
  }
  const withUnit = raw.match(/^([+-]?[\d.,]+)\s*(mm|cm|m|yd|ft|in)$/);
  if (withUnit) {
    const n = parseNumber(withUnit[1]);
    if (!n.ok) return { ok: false, reason: "invalid" };
    return { ok: true, feet: unitToFeet(n.value, withUnit[2]) };
  }
  const plain = parseNumber(raw);
  if (!plain.ok) return plain.reason ? { ok: false, reason: plain.reason } : { ok: false, reason: "invalid" };
  return { ok: true, feet: unitToFeet(plain.value, defaultUnit) };
}

export function kgPerCubicMeter(tonsPerYd3) {
  return Math.round((tonsPerYd3 * LB_PER_SHORT_TON * KG_PER_LB) / M3_PER_YD3);
}

export function shapeAreaFt2(area) {
  switch (area.shape) {
    case "rect":
      return area.lengthFt * area.widthFt;
    case "circle":
      return Math.PI * (area.diameterFt / 2) ** 2;
    case "triangle":
      return (area.baseFt * area.heightFt) / 2;
    case "area":
      return area.areaFt2;
    default:
      return NaN;
  }
}

export function sumAreas(areas) {
  return areas.reduce((total, area) => total + shapeAreaFt2(area), 0);
}

/** Engine V: area and thickness to volume, bags, and tons. */
export function volumeEngine({ areaFt2, thicknessIn, wastePct = 0, densityTons = null, bagFt3 = null }) {
  const factor = 1 + (wastePct || 0) / 100;
  const ft3 = areaFt2 * (thicknessIn / 12) * factor;
  const yd3 = ft3 / 27;
  const m3 = yd3 * M3_PER_YD3;
  const tons = densityTons == null ? null : yd3 * densityTons;
  const metricTons = densityTons == null ? null : (m3 * kgPerCubicMeter(densityTons)) / 1000;
  const bags = bagFt3 ? ceilCount(ft3 / bagFt3) : null;
  return { ft3, yd3, m3, tons, metricTons, bags, kgPerM3: densityTons == null ? null : kgPerCubicMeter(densityTons) };
}

/** Engine A: area to a whole-number count. */
export function areaEngine({ areaFt2, wastePct = 0, coverageFt2 }) {
  const needed = areaFt2 * (1 + (wastePct || 0) / 100);
  return { neededFt2: needed, count: ceilCount(needed / coverageFt2) };
}

/** Engine L: a run of length to a whole-number piece count. */
export function lengthEngine({ lengthFt, wastePct = 0, pieceFt }) {
  const needed = lengthFt * (1 + (wastePct || 0) / 100);
  return { neededFt: needed, count: ceilCount(needed / pieceFt) };
}

export function boardFeet({ thicknessIn, widthIn, lengthFt, count = 1 }) {
  const each = (thicknessIn * widthIn * lengthFt) / 12;
  return { each, total: each * count };
}

export function fenceCounts({ lengthFt, spacingFt, picketIn, gapIn, railsPerSection }) {
  const sections = ceilCount(lengthFt / spacingFt);
  const posts = sections + 1;
  const rails = sections * railsPerSection;
  const pickets = ceilCount((lengthFt * 12) / (picketIn + gapIn));
  return { sections, posts, rails, pickets };
}

export function deckBoards({ spanFt, runFt, boardIn, gapIn, boardFt, wastePct }) {
  const rows = ceilCount((spanFt * 12) / (boardIn + gapIn));
  const perRow = ceilCount(runFt / boardFt);
  const raw = rows * perRow;
  const count = ceilCount(raw * (1 + wastePct / 100));
  return { rows, perRow, raw, count };
}

export function roofCover({ planFt2, pitch, wastePct, bundlesPerSquare }) {
  const factor = Math.sqrt(1 + (pitch / 12) ** 2);
  const area = planFt2 * factor;
  const withWaste = area * (1 + wastePct / 100);
  const squares = withWaste / 100;
  const bundles = ceilCount(squares * bundlesPerSquare);
  return { factor, area, withWaste, squares, bundles };
}

export function battenLayout({ wallIn, battenIn, gapIn, heightFt, rails, wastePct, boardFt }) {
  const count = Math.max(1, ceilCount((wallIn + gapIn) / (battenIn + gapIn)));
  const gap = count <= 1 ? 0 : (wallIn - count * battenIn) / (count - 1);
  const lengthFt = count * heightFt + rails * (wallIn / 12);
  const withWaste = lengthFt * (1 + wastePct / 100);
  const tall = heightFt > boardFt + 1e-9;
  let boards;
  if (tall) {
    const perVertical = ceilCount(heightFt / boardFt);
    const perRail = ceilCount((wallIn / 12) / boardFt);
    boards = ceilCount((count * perVertical + rails * perRail) * (1 + wastePct / 100));
  } else {
    boards = ceilCount(withWaste / boardFt);
  }
  return { count, gap, lengthFt, withWaste, boards, tall };
}

export function wallpaperRolls({ perimeterFt, heightFt, rollWidthIn, rollLengthFt, repeatIn }) {
  const heightIn = heightFt * 12;
  const stripIn = heightIn + (repeatIn > 0 ? repeatIn : 0);
  const rollIn = rollLengthFt * 12;
  const perRoll = Math.floor(rollIn / stripIn);
  const strips = ceilCount((perimeterFt * 12) / rollWidthIn);
  const rolls = perRoll > 0 ? ceilCount(strips / perRoll) : NaN;
  return { stripIn, perRoll, strips, rolls };
}

export function paintGallons(wallFt2, coats, coverageFt2) {
  const gallons = (wallFt2 * coats) / coverageFt2;
  const buy = ceilCount(gallons);
  const rounded = round6(gallons);
  let whole = Math.floor(rounded + 1e-9);
  let quarts = ceilCount((rounded - whole) * 4);
  if (quarts >= 4) {
    whole += Math.floor(quarts / 4);
    quarts %= 4;
  }
  return { gallons, buy, whole, quarts };
}

const SIXTEENTHS = [
  [0, ""],
  [1, "1/16"],
  [2, "1/8"],
  [3, "3/16"],
  [4, "1/4"],
  [5, "5/16"],
  [6, "3/8"],
  [7, "7/16"],
  [8, "1/2"],
  [9, "9/16"],
  [10, "5/8"],
  [11, "11/16"],
  [12, "3/4"],
  [13, "13/16"],
  [14, "7/8"],
  [15, "15/16"],
];

export function formatInches(inches) {
  const sign = inches < 0 ? "-" : "";
  let abs = Math.abs(inches);
  let whole = Math.floor(abs + 1e-9);
  let sixteenths = Math.round((abs - whole) * 16);
  if (sixteenths === 16) {
    whole += 1;
    sixteenths = 0;
  }
  const frac = SIXTEENTHS[sixteenths][1];
  const decimal = formatTrim(Math.abs(inches), 4);
  if (!frac) return `${sign}${decimal} in`;
  const mixed = whole ? `${whole} ${frac}` : frac;
  return `${sign}${decimal} in (${sign}${mixed} in)`;
}

export function checkSide(feet) {
  if (!(feet > 0)) return LIMIT_POSITIVE;
  if (feet > MAX_SIDE_FT + 1e-9) return LIMIT_LENGTH;
  return "";
}

export function checkThickness(inches, { capped = true } = {}) {
  if (!(inches > 0)) return LIMIT_POSITIVE;
  if (capped && inches > MAX_THICKNESS_IN + 1e-6) return LIMIT_THICKNESS;
  if (!capped && inches / 12 > MAX_SIDE_FT + 1e-9) return LIMIT_LENGTH;
  return "";
}

export function checkWaste(pct) {
  if (!Number.isFinite(pct) || pct < 0 || pct > MAX_WASTE_PCT) return LIMIT_WASTE;
  return "";
}

export function checkDensity(value) {
  if (!Number.isFinite(value) || value < MIN_DENSITY - 1e-9 || value > MAX_DENSITY + 1e-9) return LIMIT_DENSITY;
  return "";
}

export function displayArea(ft2, unit) {
  if (unit === "metric") return `${formatTrim(ft2 * FT2_TO_M2, 2)} m²`;
  return `${formatTrim(ft2, 2)} sq ft`;
}

export function displayFeet(ft, unit) {
  if (unit === "metric") return `${formatTrim(ft * FT_TO_M, 3)} m`;
  return `${formatTrim(ft, 3)} ft`;
}

export function displayCuFt(ft3, unit) {
  if (unit === "metric") return `${formatTrim((ft3 / 27) * M3_PER_YD3, 3)} m³`;
  return `${formatTrim(ft3, 3)} cu ft`;
}

export function displayYd(yd3) {
  return `${formatFixed(yd3, 3)} cu yd`;
}

export function displayTons(yd3, density, unit) {
  if (unit === "metric") {
    const m3 = yd3 * M3_PER_YD3;
    const tons = (m3 * kgPerCubicMeter(density)) / 1000;
    return `${formatFixed(tons, 2)} metric tons`;
  }
  return `${formatFixed(yd3 * density, 2)} tons`;
}

export function metricTonsFromShort(shortTons) {
  return (shortTons * LB_PER_SHORT_TON * KG_PER_LB) / 1000;
}

export function shortTonsFromMetric(metricTons) {
  return (metricTons * 1000) / (LB_PER_SHORT_TON * KG_PER_LB);
}

/** Full-precision value used for math and saved state. Display rounding is separate. */
export function storeNumber(n) {
  if (!Number.isFinite(n)) return n;
  if (n === 0) return 0;
  const stored = Number(n.toPrecision(12));
  return Object.is(stored, -0) ? 0 : stored;
}

export function parsePitch(text) {
  const raw = String(text ?? "").trim();
  if (!raw) return { ok: false, reason: "empty" };
  const slash = raw.match(/^(\d+(?:\.\d+)?)\s*\/\s*12$/);
  if (slash) return { ok: true, value: Number(slash[1]) };
  return parseNumber(raw);
}

/** Drop binary noise so a typed 8 cm still displays as 8 after save and reload. */
export function stripNoise(n) {
  if (!Number.isFinite(n)) return n;
  if (n === 0) return 0;
  const tol = Math.max(Math.abs(n) * 1e-5, 1e-6);
  for (let dp = 0; dp <= 6; dp += 1) {
    const factor = 10 ** dp;
    const rounded = Math.round(n * factor) / factor;
    if (Math.abs(rounded - n) <= tol) return Object.is(rounded, -0) ? 0 : rounded;
  }
  const sig = Number(n.toPrecision(6));
  return Object.is(sig, -0) ? 0 : sig;
}

function trimPlain(n) {
  if (!Number.isFinite(n)) return "";
  return String(stripNoise(n));
}

/** Visible text for a canonical value in the active unit system. */
/** Keep the characters the user typed when they are still the value on screen. */
export function fieldText(typed, typedUnit, unit, canonical, kind) {
  if (typed && typedUnit === unit) return String(typed);
  return formatCanonical(Number(canonical), kind, unit);
}

export function formatCanonical(value, kind, unit) {
  if (value == null || value === "") return "";
  const n = Number(value);
  if (!Number.isFinite(n)) return "";
  if (unit !== "metric") {
    if (kind === "yd3" || kind === "ton") return trimPlain(roundTo(n, 3));
    return trimPlain(n);
  }
  switch (kind) {
    case "ft":
      return trimPlain(n * FT_TO_M);
    case "in":
      return trimPlain(n * IN_TO_CM);
    case "area":
    case "coverage":
      return trimPlain(n * FT2_TO_M2);
    case "galCoverage":
      return trimPlain((n * FT2_TO_M2) / L_PER_GAL);
    case "density":
      return String(kgPerCubicMeter(n));
    case "lbft3":
      return trimPlain(n * 16.01846337396);
    case "in3":
      return trimPlain(n / 61.0237);
    case "rate":
      return trimPlain(((n * KG_PER_LB) / (1000 * FT2_TO_M2)) * 100);
    case "yd3":
      return trimPlain(n * M3_PER_YD3);
    case "ton":
      return trimPlain(metricTonsFromShort(n));
    case "priceYard":
      return trimPlain(n / M3_PER_YD3);
    default:
      return trimPlain(n);
  }
}

export function unitLabel(kind, unit) {
  const metric = unit === "metric";
  switch (kind) {
    case "ft":
      return metric ? "m" : "ft";
    case "in":
      return metric ? "cm" : "in";
    case "area":
    case "coverage":
      return metric ? "m²" : "sq ft";
    case "galCoverage":
      return metric ? "m²/L" : "sq ft/gal";
    case "density":
      return metric ? "kg/m³" : "tons/yd³";
    case "lbft3":
      return metric ? "kg/m³" : "lb/cu ft";
    case "in3":
      return metric ? "L" : "cu in";
    case "deg":
      return "°";
    case "rate":
      return metric ? "kg/100 m²" : "lb/1,000 sq ft";
    case "yd3":
      return metric ? "m³" : "cu yd";
    case "ton":
      return metric ? "metric tons" : "tons";
    case "priceYard":
      return metric ? "USD/m³" : "USD/cu yd";
    case "money":
      return "USD";
    default:
      return "";
  }
}

/** Read a field into its canonical unit. Explicit units in the text win. */
export function parseCanonical(text, kind, unit) {
  const raw = String(text ?? "").trim();
  if (!raw) return { ok: false, reason: "empty" };
  if (kind === "ft" || kind === "in") {
    const fallback = unit === "metric" ? (kind === "in" ? "cm" : "m") : kind;
    const parsed = parseLength(raw, fallback);
    if (!parsed.ok) return parsed;
    return { ok: true, value: storeNumber(kind === "in" ? parsed.feet * 12 : parsed.feet) };
  }
  if (kind === "pitch") return parsePitch(raw);
  if (kind === "integer") {
    const parsed = parseNumber(raw);
    if (!parsed.ok) return { ok: false, reason: parsed.reason === "empty" ? "empty" : "integer" };
    if (Math.abs(parsed.value - Math.round(parsed.value)) > 1e-9) return { ok: false, reason: "integer" };
    return { ok: true, value: parsed.value };
  }
  const parsed = parseNumber(raw);
  if (!parsed.ok) return parsed;
  let value = parsed.value;
  if (unit === "metric") {
    if (kind === "area" || kind === "coverage") value /= FT2_TO_M2;
    else if (kind === "galCoverage") value = (value * L_PER_GAL) / FT2_TO_M2;
    else if (kind === "density") value = (value * M3_PER_YD3) / (LB_PER_SHORT_TON * KG_PER_LB);
    else if (kind === "lbft3") value /= 16.01846337396;
    else if (kind === "in3") value *= 61.0237;
    else if (kind === "rate") value = ((value / 100) * 1000 * FT2_TO_M2) / KG_PER_LB;
    else if (kind === "yd3") value /= M3_PER_YD3;
    else if (kind === "ton") value = shortTonsFromMetric(value);
    else if (kind === "priceYard") value *= M3_PER_YD3;
  }
  return { ok: true, value };
}
