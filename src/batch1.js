/**
 * Batch 1 calculators: asphalt, roof pitch, concrete block, gallery wall,
 * pond volume, studs, cutting list, and potting mix.
 * Canonical length is feet unless a field is stored in inches.
 */

import {
  FT_TO_M,
  IN_TO_CM,
  KG_PER_LB,
  ceilCount,
  formatFixed,
  formatInt,
  formatTrim,
  roundTo,
} from "./engines.js";

export const MATERIAL_NOTE = "Estimate for rough material planning only. Before starting work, check the measurements on site and confirm specifications with your material supplier.";
export const COUNT_NOTE = "This calculator counts materials only. It does not check structural safety.";
export const PITCH_NOTE = "This tool converts geometric measurements only. It does not provide structural, load-bearing, or building code guidance.";
export const EXAMPLE_DENSITY = "Example value — replace with your product label";
export const SAVE_NOTE_BATCH1 = "Your settings are saved on this device.";
export const CU_IN_PER_FT3 = 1728;
export const US_GAL_CU_IN = 231;
export const L_PER_FT3 = 28.316846592;
export const US_DRY_QT_CU_IN = 2150.42 / 32;
export const L_CU_IN = 61.0237;
export const LB_FT3_TO_KG_M3 = 16.01846337396;
export const MAX_WASTE_BATCH1 = 30;
export const MAX_FRAMES = 20;
export const MAX_PART_TYPES = 50;
export const MAX_PIECES = 200;
export const MAX_PONDS = 20;
export const MAX_POT_GROUPS = 10;
export const MAX_DEPTH_READINGS = 5;

export const BATCH1_IDS = [
  "asphalt",
  "roof-pitch",
  "concrete-block",
  "gallery-wall",
  "pond-volume",
  "stud",
  "cutting-list",
  "potting-mix",
];

function fail(errors) {
  return { ok: false, errors, lines: [], summary: "", formula: "" };
}

function finish(lines, formula, extra = {}) {
  return {
    ok: true,
    errors: [],
    lines,
    summary: lines.filter((line) => line.label).map((line) => `${line.label}: ${line.value}`).join("\n"),
    formula,
    ...extra,
  };
}

function pushError(errors, field, message) {
  errors.push({ field, message });
  return null;
}

function unitOf(input) {
  return input.unit === "metric" ? "metric" : "us";
}

function requirePositive(errors, field, value, label) {
  if (value == null || !Number.isFinite(value) || !(value > 0)) {
    return pushError(errors, field, `Enter ${label} greater than 0.`);
  }
  if (value > 1e7) return pushError(errors, field, `Enter a smaller ${label}.`);
  return value;
}

function requireNonNeg(errors, field, value, label) {
  if (value == null || !Number.isFinite(value) || value < 0) {
    return pushError(errors, field, `Enter ${label} of 0 or more.`);
  }
  return value;
}

function requireWaste30(errors, pct) {
  if (pct == null || !Number.isFinite(pct) || pct < 0 || pct > MAX_WASTE_BATCH1) {
    return pushError(errors, "waste", "Enter Extra (%) from 0 to 30.");
  }
  return pct;
}

function areaText(ft2, unit) {
  if (unit === "metric") return `${formatTrim(ft2 * FT_TO_M * FT_TO_M, 2)} m²`;
  return `${formatTrim(ft2, 2)} sq ft`;
}

function cuFtText(ft3, unit) {
  if (unit === "metric") return `${formatTrim(ft3 * L_PER_FT3 / 1000, 3)} m³`;
  return `${formatTrim(ft3, 3)} cu ft`;
}

function lengthText(ft, unit, dp = 3) {
  if (unit === "metric") return `${formatTrim(ft * FT_TO_M, dp)} m`;
  return `${formatTrim(ft, dp)} ft`;
}

function inchText(inches, unit, dp = 2) {
  if (unit === "metric") return `${formatTrim(inches * IN_TO_CM, dp)} cm`;
  return `${formatTrim(inches, dp)} in`;
}

function gcd(a, b) {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y > 1e-9) {
    const next = x % y;
    x = y;
    y = next;
  }
  return x || 1;
}

function simplifyRatio(rise, run) {
  const scale = 1000;
  const a = Math.round(rise * scale);
  const b = Math.round(run * scale);
  const g = gcd(a, b);
  return { rise: a / g, run: b / g };
}

function rectArea(area) {
  return area.lengthFt * area.widthFt;
}

function circleArea(diameterFt) {
  return Math.PI * (diameterFt / 2) ** 2;
}

function ovalArea(majorFt, minorFt) {
  return Math.PI * (majorFt / 2) * (minorFt / 2);
}

export function asphaltVolume({ areas, thicknessIn, densityLbFt3, wastePct }) {
  const areaFt2 = areas.reduce((sum, area) => sum + rectArea(area), 0);
  const factor = 1 + (wastePct || 0) / 100;
  const ft3 = areaFt2 * (thicknessIn / 12) * factor;
  const yd3 = ft3 / 27;
  const pounds = ft3 * densityLbFt3;
  const shortTons = pounds / 2000;
  const metricTonnes = (pounds * KG_PER_LB) / 1000;
  return { areaFt2, ft3, yd3, pounds, shortTons, metricTonnes };
}

export function runAsphalt(input) {
  const errors = [];
  const unit = unitOf(input);
  const areas = Array.isArray(input.areas) ? input.areas : [];
  if (!areas.length) pushError(errors, "areas", "Add an area. A rectangle needs a length and a width.");
  if (areas.length > 20) pushError(errors, "areas", "You can add up to 20 areas. Remove one to add another.");
  const clean = [];
  areas.slice(0, 20).forEach((area, index) => {
    const lengthFt = requirePositive(errors, `area-${index}-length`, area.lengthFt, "a length");
    const widthFt = requirePositive(errors, `area-${index}-width`, area.widthFt, "a width");
    if (lengthFt && widthFt) clean.push({ lengthFt, widthFt });
  });
  const thickness = requirePositive(errors, "thickness", input.thicknessIn, "a compacted thickness");
  if (thickness && thickness > 36) pushError(errors, "thickness", "Enter a compacted thickness up to 36 in (91 cm).");
  const density = requirePositive(errors, "density", input.densityLbFt3, "a density");
  if (density && (density < 50 || density > 250)) {
    pushError(errors, "density", "Enter a density from 50 to 250 lb/cu ft. Example value — replace with your product label.");
  }
  const waste = requireWaste30(errors, input.wastePct ?? 0);
  if (errors.length || !clean.length) return fail(errors);
  const vol = asphaltVolume({ areas: clean, thicknessIn: thickness, densityLbFt3: density, wastePct: waste });
  const lines = [
    { label: "Area", value: areaText(vol.areaFt2, unit) },
    { label: "Volume", value: cuFtText(vol.ft3, unit), emphasis: true },
    { label: "Cubic yards", value: unit === "metric" ? `${formatFixed(vol.yd3, 3)} cu yd (US order unit)` : `${formatFixed(vol.yd3, 3)} cu yd` },
    {
      label: "Weight",
      value: unit === "metric"
        ? `${formatTrim(vol.pounds * KG_PER_LB, 1)} kg`
        : `${formatTrim(vol.pounds, 0)} lb`,
      emphasis: true,
    },
    {
      label: unit === "metric" ? "Metric tonnes" : "US short tons",
      value: unit === "metric"
        ? `${formatFixed(vol.metricTonnes, 2)} metric tonnes`
        : `${formatFixed(vol.shortTons, 2)} US short tons`,
      emphasis: true,
      bar: true,
    },
  ];
  if (unit === "us") {
    lines.push({ label: "Metric tonnes", value: `${formatFixed(vol.metricTonnes, 2)} metric tonnes` });
  } else {
    lines.push({ label: "US short tons", value: `${formatFixed(vol.shortTons, 2)} US short tons (US order unit)` });
  }
  const formula = unit === "metric"
    ? `${formatTrim(vol.areaFt2 * FT_TO_M * FT_TO_M, 2)} m² × ${formatTrim(thickness * 2.54, 2)} cm = ${formatTrim(vol.ft3 * L_PER_FT3 / 1000, 3)} m³. Weight = that volume × ${formatTrim(density * LB_FT3_TO_KG_M3, 1)} kg/m³ = ${formatTrim(vol.pounds * KG_PER_LB, 1)} kg = ${formatFixed(vol.metricTonnes, 2)} metric tonnes.`
    : `${formatTrim(vol.areaFt2, 2)} sq ft × ${formatTrim(thickness, 2)} in ÷ 12 = ${formatTrim(vol.ft3, 3)} cu ft. ${formatTrim(vol.ft3, 3)} ÷ 27 = ${formatFixed(vol.yd3, 3)} cu yd. ${formatTrim(vol.ft3, 3)} × ${formatTrim(density, 2)} = ${formatTrim(vol.pounds, 0)} lb. ${formatTrim(vol.pounds, 0)} ÷ 2,000 = ${formatFixed(vol.shortTons, 2)} US short tons.`;
  return finish(lines, formula, { vol, materialNote: MATERIAL_NOTE });
}

export function pitchFromRiseRun(riseFt, runFt) {
  const pitch12 = (riseFt / runFt) * 12;
  const percent = (riseFt / runFt) * 100;
  const angle = Math.atan(riseFt / runFt) * (180 / Math.PI);
  const slopeFt = Math.hypot(riseFt, runFt);
  const ratio = simplifyRatio(riseFt, runFt);
  return { riseFt, runFt, pitch12, percent, angle, slopeFt, ratio };
}

export function runRoofPitch(input) {
  const errors = [];
  const unit = unitOf(input);
  const mode = input.mode || "rise-run";
  let riseFt = input.riseFt;
  let runFt = input.runFt;
  if (input.useSpan) {
    const span = requirePositive(errors, "span", input.spanFt, "a total span");
    if (span) runFt = span / 2;
  }
  if (mode === "rise-run") {
    if (riseFt == null || !Number.isFinite(riseFt) || riseFt < 0) {
      pushError(errors, "rise", "Enter a rise of 0 or more.");
    }
    if (runFt == null || !Number.isFinite(runFt) || !(runFt > 0)) {
      pushError(errors, input.useSpan ? "span" : "run", "Enter a run greater than 0. A run of 0 cannot make a slope.");
    } else if (runFt > 1000000) {
      pushError(errors, input.useSpan ? "span" : "run", "Enter a run of 1,000,000 ft or less.");
    }
  } else if (mode === "angle") {
    const angle = input.angleDeg;
    if (angle == null || !Number.isFinite(angle) || angle < 0) {
      pushError(errors, "angle", "Enter an angle of 0° or more.");
    } else if (angle >= 90) {
      pushError(errors, "angle", "Enter an angle less than 90°. A 90° angle is a vertical face, not a slope.");
    }
    if (runFt == null || !Number.isFinite(runFt) || !(runFt > 0)) {
      pushError(errors, input.useSpan ? "span" : "run", "Enter a run greater than 0. A run of 0 cannot make a slope.");
    } else if (runFt > 1000000) {
      pushError(errors, input.useSpan ? "span" : "run", "Enter a run of 1,000,000 ft or less.");
    }
    if (!errors.length) riseFt = Math.tan(angle * Math.PI / 180) * runFt;
  } else if (mode === "percent") {
    const percent = input.percentGrade;
    if (percent == null || !Number.isFinite(percent) || percent < 0) {
      pushError(errors, "percent", "Enter a percent grade of 0 or more.");
    }
    if (runFt == null || !Number.isFinite(runFt) || !(runFt > 0)) {
      pushError(errors, input.useSpan ? "span" : "run", "Enter a run greater than 0. A run of 0 cannot make a slope.");
    } else if (runFt > 1000000) {
      pushError(errors, input.useSpan ? "span" : "run", "Enter a run of 1,000,000 ft or less.");
    }
    if (!errors.length) riseFt = (percent / 100) * runFt;
  } else if (mode === "ratio") {
    const ratioRise = input.ratioRise;
    const ratioRun = input.ratioRun;
    if (ratioRise == null || !Number.isFinite(ratioRise) || ratioRise < 0) {
      pushError(errors, "ratioRise", "Enter a pitch-ratio rise of 0 or more.");
    }
    if (ratioRun == null || !Number.isFinite(ratioRun) || !(ratioRun > 0)) {
      pushError(errors, "ratioRun", "Enter a pitch-ratio run greater than 0.");
    }
    if (runFt == null || !Number.isFinite(runFt) || !(runFt > 0)) {
      pushError(errors, input.useSpan ? "span" : "run", "Enter a run greater than 0. A run of 0 cannot make a slope.");
    } else if (runFt > 1000000) {
      pushError(errors, input.useSpan ? "span" : "run", "Enter a run of 1,000,000 ft or less.");
    }
    if (!errors.length) riseFt = (ratioRise / ratioRun) * runFt;
  } else {
    pushError(errors, "mode", "Choose Rise and run, Angle, Percent grade, or Pitch ratio.");
  }
  if (errors.length) return fail(errors);
  const pitch = pitchFromRiseRun(riseFt, runFt);
  if (!(pitch.angle < 90) || pitch.angle < 0) {
    return fail([{ field: "angle", message: "Enter an angle less than 90°. A 90° angle is a vertical face, not a slope." }]);
  }
  const pitchLabel = `${formatTrim(pitch.pitch12, 2)}:12`;
  const ratioLabel = Number.isInteger(pitch.ratio.rise) && Number.isInteger(pitch.ratio.run)
    ? `${pitch.ratio.rise}:${pitch.ratio.run}`
    : `${formatTrim(pitch.ratio.rise, 2)}:${formatTrim(pitch.ratio.run, 2)}`;
  const slopeWork = unit === "metric"
    ? `√(${formatTrim(riseFt * FT_TO_M, 4)}² + ${formatTrim(runFt * FT_TO_M, 4)}²) = ${formatFixed(pitch.slopeFt * FT_TO_M, 2)} m`
    : `√(${formatTrim(riseFt, 3)}² + ${formatTrim(runFt, 3)}²) = ${formatFixed(pitch.slopeFt, 2)} ft`;
  const lines = [
    { label: "Pitch per 12", value: pitchLabel, emphasis: true, bar: true },
    { label: "Ratio", value: ratioLabel },
    { label: "Percent grade", value: `${formatFixed(pitch.percent, 2)}%` },
    { label: "Angle", value: `${formatFixed(pitch.angle, 2)}°`, emphasis: true },
    { label: "Rise", value: input.riseLabel || lengthText(riseFt, unit, 4) },
    { label: "Run", value: input.runLabel || lengthText(runFt, unit, 4) },
    { label: "Slope length", value: unit === "metric" ? `${formatFixed(pitch.slopeFt * FT_TO_M, 2)} m` : `${formatFixed(pitch.slopeFt, 2)} ft`, emphasis: true },
    { label: "Slope calculation", value: slopeWork },
  ];
  if (unit === "metric") {
    lines.push({ label: "Rise per 100 run", value: `${formatFixed(pitch.percent, 2)} cm per 100 cm` });
  }
  const riseText = input.riseLabel || lengthText(riseFt, unit, 4);
  const runText = input.runLabel || lengthText(runFt, unit, 4);
  const formula = unit === "metric"
    ? `Pitch per 12 = ${riseText} ÷ ${runText} × 12 = ${pitchLabel}. Percent grade = ${formatFixed(pitch.percent, 2)}%. Angle = ${formatFixed(pitch.angle, 2)}°. Slope length = ${slopeWork}. Rise per 100 run = ${formatFixed(pitch.percent, 2)}.`
    : `Pitch per 12 = ${riseText} ÷ ${runText} × 12 = ${pitchLabel}. Percent grade = ${formatFixed(pitch.percent, 2)}%. Angle = ${formatFixed(pitch.angle, 2)}°. Slope length = ${slopeWork}.`;
  return finish(lines, formula, {
    pitch,
    pitchNote: PITCH_NOTE,
    diagram: roofDiagram(pitch, unit, riseText, runText),
  });
}

function roofDiagram(pitch, unit, riseText, runText) {
  const rise = unit === "metric" ? pitch.riseFt * FT_TO_M : pitch.riseFt;
  const run = unit === "metric" ? pitch.runFt * FT_TO_M : pitch.runFt;
  const slope = unit === "metric" ? pitch.slopeFt * FT_TO_M : pitch.slopeFt;
  const u = unit === "metric" ? "m" : "ft";
  const max = Math.max(run, rise, 0.001);
  const scale = 180 / max;
  const x0 = 56;
  const y0 = 210;
  const x1 = x0 + run * scale;
  const y1 = y0 - rise * scale;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  let nx = -dy / len;
  let ny = dx / len;
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2;
  if (nx * (x1 - mx) + ny * (y0 - my) > 0) {
    nx = -nx;
    ny = -ny;
  }
  const slopeLabel = `slope ${formatTrim(slope, 2)} ${u}`;
  const textW = slopeLabel.length * 7.4;
  const textH = 16;
  let offset = 22;
  let lx = mx;
  let ly = my;
  for (let step = 0; step < 12; step += 1) {
    lx = mx + nx * offset;
    ly = my + ny * offset;
    const left = lx - textW / 2;
    const right = lx + textW / 2;
    const top = ly - textH;
    const bottom = ly + 4;
    const corners = [[left, top], [right, top], [left, bottom], [right, bottom], [lx, ly]];
    const clear = corners.every(([px, py]) => ((px - x0) * nx + (py - y0) * ny) >= 10);
    if (clear && left > 8 && top > 8) break;
    offset += 6;
  }
  return `<svg class="pitch-svg" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Right triangle of rise, run, and slope length." viewBox="0 0 420 270" width="420" height="270">
    <title>Rise, run, and slope length</title>
    <polygon points="${x0},${y0} ${x1},${y0} ${x1},${y1}" fill="#fffdf8" stroke="#8c3a2f" stroke-width="3"/>
    <text x="${(x0 + x1) / 2}" y="${y0 + 24}" text-anchor="middle" font-size="14" fill="#241c18">run ${runText || `${formatTrim(run, 2)} ${u}`}</text>
    <text x="${x1 + 12}" y="${(y0 + y1) / 2}" font-size="14" fill="#241c18">rise ${riseText || `${formatTrim(rise, 2)} ${u}`}</text>
    <text x="${lx}" y="${ly}" text-anchor="middle" font-size="14" fill="#8a5a12">${slopeLabel}</text>
  </svg>`;
}

export function runConcreteBlock(input) {
  const errors = [];
  const unit = unitOf(input);
  const length = requirePositive(errors, "length", input.lengthFt, "a wall length");
  const height = requirePositive(errors, "height", input.heightFt, "a wall height");
  const blockL = requirePositive(errors, "blockL", input.blockLIn, "a block length");
  const blockH = requirePositive(errors, "blockH", input.blockHIn, "a block height");
  const openings = Array.isArray(input.openings) ? input.openings : [];
  let openingFt2 = 0;
  openings.forEach((opening, index) => {
    const w = requirePositive(errors, `opening-${index}-width`, opening.widthFt, "an opening width");
    const h = requirePositive(errors, `opening-${index}-height`, opening.heightFt, "an opening height");
    if (w && h) openingFt2 += w * h;
  });
  const waste = requireWaste30(errors, input.wastePct ?? 0);
  if (errors.length) return fail(errors);
  const wallFt2 = length * height;
  if (openingFt2 > wallFt2 + 1e-9) {
    return fail([{ field: "opening-0-width", message: "The openings are larger than the wall. Enter smaller openings or a larger wall." }]);
  }
  const net = wallFt2 - openingFt2;
  const face = (blockL * blockH) / 144;
  const raw = net / face;
  const withWaste = raw * (1 + waste / 100);
  const blocks = ceilCount(withWaste);
  const perCourse = ceilCount((length * 12) / blockL);
  const courses = ceilCount((height * 12) / blockH);
  const lines = [
    { label: "Wall area", value: areaText(wallFt2, unit) },
    { label: "Opening area", value: areaText(openingFt2, unit) },
    { label: "Net area", value: areaText(net, unit) },
    { label: "Block face", value: areaText(face, unit) },
    { label: "Blocks before extra", value: formatTrim(raw, 2) },
    { label: "Blocks", value: formatInt(blocks), emphasis: true, bar: true },
    { label: "Blocks per course", value: formatInt(perCourse) },
    { label: "Courses", value: formatInt(courses) },
  ];
  const formula = unit === "metric"
    ? `${formatTrim(length * FT_TO_M, 3)} m × ${formatTrim(height * FT_TO_M, 3)} m = ${formatTrim(wallFt2 * FT_TO_M * FT_TO_M, 2)} m². Openings ${formatTrim(openingFt2 * FT_TO_M * FT_TO_M, 2)} m² leave ${formatTrim(net * FT_TO_M * FT_TO_M, 2)} m². ${formatTrim(net * FT_TO_M * FT_TO_M, 2)} ÷ ${formatTrim(face * FT_TO_M * FT_TO_M, 3)} = ${formatTrim(raw, 2)}, plus ${formatTrim(waste, 2)}% = ${formatInt(blocks)} blocks.`
    : `${formatTrim(length, 2)} × ${formatTrim(height, 2)} = ${formatTrim(wallFt2, 2)} sq ft. ${formatTrim(wallFt2, 2)} − ${formatTrim(openingFt2, 2)} = ${formatTrim(net, 2)} sq ft. ${formatTrim(net, 2)} ÷ ${formatTrim(face, 3)} = ${formatTrim(raw, 2)}, plus ${formatTrim(waste, 2)}% = ${formatInt(blocks)} blocks.`;
  return finish(lines, formula, { materialNote: MATERIAL_NOTE, countNote: COUNT_NOTE, blocks, perCourse, courses });
}

export function galleryLayout({ wallWIn, wallHIn, cols, rows, frames, gapIn, centerIn, dropIn }) {
  const list = frames && frames.length
    ? frames
    : Array.from({ length: cols * rows }, (_, index) => ({
      w: 16,
      h: 20,
      col: index % cols,
      row: Math.floor(index / cols),
    }));
  const usedCols = cols;
  const usedRows = rows;
  const colW = Array.from({ length: usedCols }, (_, col) => Math.max(...list.filter((frame) => (frame.col ?? 0) === col).map((frame) => frame.w), 0));
  const rowH = Array.from({ length: usedRows }, (_, row) => Math.max(...list.filter((frame) => (frame.row ?? 0) === row).map((frame) => frame.h), 0));
  const groupW = colW.reduce((sum, value) => sum + value, 0) + Math.max(0, usedCols - 1) * gapIn;
  const groupH = rowH.reduce((sum, value) => sum + value, 0) + Math.max(0, usedRows - 1) * gapIn;
  const left = (wallWIn - groupW) / 2;
  const groupTop = centerIn + groupH / 2;
  const placed = list.map((frame, index) => {
    const col = frame.col ?? (index % usedCols);
    const row = frame.row ?? Math.floor(index / usedCols);
    const x = frame.x != null ? frame.x : left + colW.slice(0, col).reduce((sum, value) => sum + value, 0) + col * gapIn;
    const top = frame.top != null ? frame.top : groupTop - rowH.slice(0, row).reduce((sum, value) => sum + value, 0) - row * gapIn;
    const nail = top - dropIn;
    const out = x < -1e-6 || top > wallHIn + 1e-6 || x + frame.w > wallWIn + 1e-6 || top - frame.h < -1e-6;
    return { ...frame, index, col, row, x, top, nail, out, bottom: top - frame.h };
  });
  return { groupW, groupH, left, right: wallWIn - left - groupW, groupTop, placed, overflow: placed.some((frame) => frame.out) };
}

export function runGalleryWall(input) {
  const errors = [];
  const unit = unitOf(input);
  const wallW = requirePositive(errors, "wallW", input.wallWIn, "a wall width");
  const wallH = requirePositive(errors, "wallH", input.wallHIn, "a wall height");
  const cols = requirePositive(errors, "cols", input.cols, "a column count");
  const rows = requirePositive(errors, "rows", input.rows, "a row count");
  const gap = requireNonNeg(errors, "gap", input.gapIn ?? 0, "a gap");
  const center = requirePositive(errors, "center", input.centerIn, "a group-center height");
  const drop = requireNonNeg(errors, "drop", input.dropIn ?? 0, "a hook drop");
  const frames = Array.isArray(input.frames) ? input.frames : [];
  if (frames.length > MAX_FRAMES) pushError(errors, "frames", "Maximum 20 frames. Remove a frame before adding another.");
  if (cols && rows && cols * rows > MAX_FRAMES) {
    pushError(errors, "cols", "Maximum 20 frames. Reduce columns or rows so columns × rows is 20 or fewer.");
  }
  frames.forEach((frame, index) => {
    requirePositive(errors, `frame-${index}-w`, frame.w, "a frame width");
    requirePositive(errors, `frame-${index}-h`, frame.h, "a frame height");
  });
  if (errors.length) return fail(errors);
  const layout = galleryLayout({
    wallWIn: wallW,
    wallHIn: wallH,
    cols,
    rows,
    frames: frames.length ? frames : null,
    gapIn: gap,
    centerIn: center,
    dropIn: drop,
  });
  const lines = [
    { label: "Frames", value: formatInt(layout.placed.length), emphasis: true },
    { label: "Group width", value: inchText(layout.groupW, unit) },
    { label: "Group height", value: inchText(layout.groupH, unit) },
    { label: "Left margin", value: inchText(layout.left, unit) },
    { label: "Right margin", value: inchText(layout.right, unit) },
    { label: "Group top", value: inchText(layout.groupTop, unit), emphasis: true },
    { label: "Top-row nail height", value: inchText(layout.placed[0]?.nail ?? 0, unit), emphasis: true, bar: true },
  ];
  if (layout.overflow) {
    return fail([{ field: "frameW", message: "One or more frames sit outside the wall. Reduce the frame size or move the frames back onto the wall." }]);
  }
  const formula = unit === "metric"
    ? `Group width = ${formatTrim(layout.groupW * 2.54, 2)} cm. Group height = ${formatTrim(layout.groupH * 2.54, 2)} cm. Side margins = (${formatTrim(wallW * 2.54, 2)} − ${formatTrim(layout.groupW * 2.54, 2)}) ÷ 2 = ${formatTrim(layout.left * 2.54, 2)} cm. Group top = ${formatTrim(center * 2.54, 2)} + ${formatTrim(layout.groupH * 2.54, 2)} ÷ 2 = ${formatTrim(layout.groupTop * 2.54, 2)} cm. Nail height = ${formatTrim((layout.placed[0]?.nail ?? 0) * 2.54, 2)} cm.`
    : `Group width = ${formatTrim(cols, 0)} × frame width + gaps = ${formatTrim(layout.groupW, 2)} in. Group height = ${formatTrim(layout.groupH, 2)} in. Side margins = (${formatTrim(wallW, 2)} − ${formatTrim(layout.groupW, 2)}) ÷ 2 = ${formatTrim(layout.left, 2)} in. Group top = ${formatTrim(center, 2)} + ${formatTrim(layout.groupH, 2)} ÷ 2 = ${formatTrim(layout.groupTop, 2)} in. Nail height = ${formatTrim(layout.placed[0]?.top ?? 0, 2)} − ${formatTrim(drop, 2)} = ${formatTrim(layout.placed[0]?.nail ?? 0, 2)} in.`;
  return finish(lines, formula, {
    layout,
    diagram: galleryDiagram(wallW, wallH, layout, unit),
    positions: layout.placed,
  });
}

function galleryDiagram(wallW, wallH, layout, unit) {
  const pad = 24;
  const scale = Math.min(280 / wallW, 220 / wallH);
  const w = wallW * scale + pad * 2;
  const h = wallH * scale + pad * 2;
  const frames = layout.placed.map((frame, index) => {
    const x = pad + frame.x * scale;
    const y = pad + (wallH - frame.top) * scale;
    const fill = frame.out ? "#f4d6d0" : "#fffdf8";
    return `<rect data-frame="${index}" x="${x}" y="${y}" width="${frame.w * scale}" height="${frame.h * scale}" fill="${fill}" stroke="#8c3a2f" stroke-width="2"/>
      <text x="${x + 4}" y="${y + 14}" font-size="11" fill="#241c18">${index + 1}</text>`;
  }).join("");
  return `<svg class="gallery-svg" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Gallery wall frame positions." viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" data-scale="${scale}" data-pad="${pad}" data-wall-h="${wallH}">
    <title>Gallery wall layout</title>
    <rect x="${pad}" y="${pad}" width="${wallW * scale}" height="${wallH * scale}" fill="#f6f1e8" stroke="#241c18" stroke-width="2"/>
    ${frames}
  </svg>`;
}

function pondArea(pond) {
  if (pond.shape === "circle") return circleArea(pond.diameterFt);
  if (pond.shape === "oval") return ovalArea(pond.majorFt, pond.minorFt);
  return pond.lengthFt * pond.widthFt;
}

function pondDepth(pond) {
  if (pond.depthMode === "readings") {
    const readings = (pond.readings || []).filter((value) => Number.isFinite(value) && value > 0);
    if (!readings.length) return NaN;
    return readings.reduce((sum, value) => sum + value, 0) / readings.length;
  }
  return pond.depthFt;
}

export function runPondVolume(input) {
  const errors = [];
  const unit = unitOf(input);
  const ponds = Array.isArray(input.ponds) ? input.ponds : [];
  if (!ponds.length) pushError(errors, "ponds", "Add a pond. Enter the shape and the depth.");
  if (ponds.length > MAX_PONDS) pushError(errors, "ponds", "You can add up to 20 ponds.");
  let ft3 = 0;
  const parts = [];
  ponds.slice(0, MAX_PONDS).forEach((pond, index) => {
    const id = `pond-${index}`;
    let area = null;
    if (pond.shape === "circle") {
      const diameter = requirePositive(errors, `${id}-diameter`, pond.diameterFt, "a diameter");
      if (diameter) area = circleArea(diameter);
    } else if (pond.shape === "oval") {
      const major = requirePositive(errors, `${id}-major`, pond.majorFt, "a major axis");
      const minor = requirePositive(errors, `${id}-minor`, pond.minorFt, "a minor axis");
      if (major && minor) area = ovalArea(major, minor);
    } else {
      const length = requirePositive(errors, `${id}-length`, pond.lengthFt, "a length");
      const width = requirePositive(errors, `${id}-width`, pond.widthFt, "a width");
      if (length && width) area = length * width;
    }
    let depth = null;
    if (pond.depthMode === "readings") {
      const readings = Array.isArray(pond.readings) ? pond.readings : [];
      if (!readings.length) pushError(errors, `${id}-reading-0`, "Enter at least one depth reading.");
      if (readings.length > MAX_DEPTH_READINGS) pushError(errors, `${id}-reading-0`, "Use at most 5 depth readings.");
      readings.slice(0, MAX_DEPTH_READINGS).forEach((value, readingIndex) => {
        requirePositive(errors, `${id}-reading-${readingIndex}`, value, "a depth reading");
      });
      depth = pondDepth(pond);
    } else {
      depth = requirePositive(errors, `${id}-depth`, pond.depthFt, "an average depth");
    }
    if (area && depth) {
      const volume = area * depth;
      ft3 += volume;
      parts.push({ area, depth, volume });
    }
  });
  if (errors.length) return fail(errors);
  const gallons = ft3 * CU_IN_PER_FT3 / US_GAL_CU_IN;
  const liters = ft3 * L_PER_FT3;
  const lines = [
    { label: "Volume", value: cuFtText(ft3, unit), emphasis: true },
    {
      label: unit === "metric" ? "Liters" : "US gallons",
      value: unit === "metric" ? `${formatFixed(liters, 2)} L` : `${formatFixed(gallons, 2)} US gallons`,
      emphasis: true,
      bar: true,
    },
  ];
  if (unit === "us") lines.push({ label: "Liters", value: `${formatFixed(liters, 2)} L` });
  if (parts.length === 1) {
    lines.splice(0, 0, { label: "Average depth", value: lengthText(parts[0].depth, unit) });
    lines.splice(0, 0, { label: "Surface area", value: areaText(parts[0].area, unit) });
  }
  const formula = unit === "metric"
    ? `${parts.length === 1 ? `${formatTrim(parts[0].area * FT_TO_M * FT_TO_M, 2)} m² × ${formatTrim(parts[0].depth * FT_TO_M, 3)} m = ` : ""}${formatTrim(ft3 * L_PER_FT3 / 1000, 3)} m³ = ${formatFixed(liters, 2)} L.`
    : `${parts.length === 1 ? `${formatTrim(parts[0].area, 2)} sq ft × ${formatTrim(parts[0].depth, 2)} ft = ` : ""}${formatTrim(ft3, 3)} cu ft. ${formatTrim(ft3, 3)} × 1,728 ÷ 231 = ${formatFixed(gallons, 2)} US gallons. ${formatTrim(ft3, 3)} × 28.316846592 = ${formatFixed(liters, 2)} L.`;
  return finish(lines, formula, { ft3, gallons, liters });
}

export function runStud(input) {
  const errors = [];
  const unit = unitOf(input);
  const length = requirePositive(errors, "length", input.lengthFt, "a wall length");
  const height = requirePositive(errors, "height", input.heightFt, "a wall height");
  const spacing = requirePositive(errors, "spacing", input.spacingIn, "an on-center spacing");
  if (spacing && ![12, 16, 24].some((value) => Math.abs(spacing - value) < 1e-6) && (spacing < 8 || spacing > 48)) {
    pushError(errors, "spacing", "Enter an on-center spacing from 8 to 48 in. Common choices are 12, 16, and 24 in.");
  }
  const extra = requireNonNeg(errors, "extra", input.extraStuds ?? 0, "an extra stud count");
  const plates = requirePositive(errors, "plates", input.plateLayers, "a plate-layer count");
  const board = requirePositive(errors, "boardL", input.boardFt, "a plate board length");
  const waste = requireWaste30(errors, input.wastePct ?? 0);
  if (errors.length) return fail(errors);
  const lengthIn = length * 12;
  const baseStuds = Math.ceil(lengthIn / spacing - 1e-9) + 1 + extra;
  const studs = ceilCount(baseStuds * (1 + waste / 100));
  const plateFt = length * plates;
  const plateNeed = plateFt * (1 + waste / 100);
  const boards = ceilCount(plateNeed / board);
  const lines = [
    { label: "Wall length", value: unit === "metric" ? lengthText(length, unit) : `${formatTrim(lengthIn, 2)} in` },
    { label: "Studs before extra", value: formatInt(baseStuds) },
    { label: "Studs", value: formatInt(studs), emphasis: true, bar: true },
    { label: "Plate length", value: unit === "metric" ? lengthText(plateFt, unit) : `${formatTrim(plateFt, 2)} ft` },
    { label: "Plate boards", value: formatInt(boards), emphasis: true },
    { label: "Wall height", value: lengthText(height, unit) },
  ];
  const formula = unit === "metric"
    ? `Studs = ceiling of ${formatTrim(length * FT_TO_M, 3)} m ÷ ${formatTrim(spacing * 2.54, 2)} cm spacing, plus 1, plus ${formatTrim(extra, 0)} extra = ${formatInt(baseStuds)}, plus ${formatTrim(waste, 2)}% = ${formatInt(studs)}. Plate boards = ${formatTrim(length * FT_TO_M, 3)} × ${formatTrim(plates, 0)} ÷ ${formatTrim(board * FT_TO_M, 3)} = ${formatInt(boards)}.`
    : `Studs = ceiling of ${formatTrim(lengthIn, 2)} ÷ ${formatTrim(spacing, 2)} + 1 + ${formatTrim(extra, 0)} = ${formatInt(baseStuds)}, plus ${formatTrim(waste, 2)}% = ${formatInt(studs)}. Plate length = ${formatTrim(length, 2)} × ${formatTrim(plates, 0)} = ${formatTrim(plateFt, 2)} ft. ${formatTrim(plateNeed, 2)} ÷ ${formatTrim(board, 2)} = ${formatInt(boards)} boards.`;
  return finish(lines, formula, { materialNote: MATERIAL_NOTE, countNote: COUNT_NOTE, studs, boards });
}

function fitsSheet(piece, sheetW, sheetH, rotate) {
  const a = piece.w <= sheetW + 1e-9 && piece.h <= sheetH + 1e-9;
  const b = rotate && piece.h <= sheetW + 1e-9 && piece.w <= sheetH + 1e-9;
  return a || b;
}

function orient(piece, sheetW, sheetH, rotate) {
  if (piece.w <= sheetW + 1e-9 && piece.h <= sheetH + 1e-9) return { w: piece.w, h: piece.h, rotated: false };
  if (rotate && piece.h <= sheetW + 1e-9 && piece.w <= sheetH + 1e-9) return { w: piece.h, h: piece.w, rotated: true };
  return null;
}

export function packSheets({ sheetW, sheetH, kerf, trim, rotate, pieces }) {
  const usableW = sheetW - 2 * trim;
  const usableH = sheetH - 2 * trim;
  const remaining = pieces.map((piece, index) => ({ ...piece, index }));
  const oversized = remaining.filter((piece) => !fitsSheet(piece, usableW, usableH, rotate));
  const packable = remaining.filter((piece) => fitsSheet(piece, usableW, usableH, rotate));
  packable.sort((a, b) => b.h - a.h || b.w - a.w || a.index - b.index);
  const sheets = [];
  const cuts = [];
  while (packable.length) {
    const placed = [];
    let x = trim;
    let y = trim;
    let rowH = 0;
    const leftover = [];
    for (const piece of packable) {
      const fit = orient(piece, usableW, usableH, rotate);
      if (!fit) {
        leftover.push(piece);
        continue;
      }
      const needW = fit.w + (placed.length && x > trim ? kerf : 0);
      if (x + (x > trim ? kerf : 0) + fit.w > sheetW - trim + 1e-9) {
        y += rowH + kerf;
        x = trim;
        rowH = 0;
      }
      if (y + fit.h > sheetH - trim + 1e-9) {
        leftover.push(piece);
        continue;
      }
      if (x > trim) x += kerf;
      placed.push({
        ...piece,
        x,
        y,
        w: fit.w,
        h: fit.h,
        rotated: fit.rotated,
      });
      cuts.push({
        sheet: sheets.length + 1,
        piece: piece.index + 1,
        x,
        y,
        w: fit.w,
        h: fit.h,
      });
      x += fit.w;
      rowH = Math.max(rowH, fit.h);
    }
    if (!placed.length) break;
    const usedRight = Math.max(...placed.map((item) => item.x + item.w));
    const usedBottom = Math.max(...placed.map((item) => item.y + item.h));
    const offcuts = [];
    if (sheetW - trim - usedRight > 0.01) offcuts.push({ w: sheetW - trim - usedRight, h: usableH, note: "right strip" });
    if (sheetH - trim - usedBottom > 0.01) offcuts.push({ w: usableW, h: sheetH - trim - usedBottom, note: "bottom strip" });
    sheets.push({ placed, offcuts, usedRight, usedBottom });
    packable.length = 0;
    packable.push(...leftover);
  }
  return { sheets, oversized, cuts, usableW, usableH };
}

export function runCuttingList(input) {
  const errors = [];
  const unit = unitOf(input);
  const sheetW = requirePositive(errors, "sheetW", input.sheetWIn, "a sheet width");
  const sheetH = requirePositive(errors, "sheetH", input.sheetHIn, "a sheet height");
  const kerf = requireNonNeg(errors, "kerf", input.kerfIn ?? 0, "a kerf");
  const trim = requireNonNeg(errors, "trim", input.trimIn ?? 0, "an edge trim");
  const parts = Array.isArray(input.parts) ? input.parts : [];
  if (!parts.length) pushError(errors, "parts", "Add at least one part.");
  if (parts.length > MAX_PART_TYPES) pushError(errors, "parts", "You can add up to 50 part types.");
  let total = 0;
  const pieces = [];
  parts.slice(0, MAX_PART_TYPES).forEach((part, index) => {
    const w = requirePositive(errors, `part-${index}-w`, part.w, "a part width");
    const h = requirePositive(errors, `part-${index}-h`, part.h, "a part height");
    const count = requirePositive(errors, `part-${index}-count`, part.count, "a piece count");
    if (count && Math.abs(count - Math.round(count)) > 1e-9) {
      pushError(errors, `part-${index}-count`, "Enter a whole number of pieces.");
    }
    if (w && h && count) {
      total += Math.round(count);
      for (let i = 0; i < Math.round(count); i += 1) pieces.push({ w, h, type: index + 1 });
    }
  });
  if (total > MAX_PIECES) pushError(errors, "parts", "You can cut up to 200 pieces in one list.");
  if (errors.length) return fail(errors);
  if (trim * 2 >= sheetW || trim * 2 >= sheetH) {
    return fail([{ field: "trim", message: "Edge trim is too large for this sheet." }]);
  }
  const packed = packSheets({
    sheetW,
    sheetH,
    kerf,
    trim,
    rotate: Boolean(input.rotate),
    pieces,
  });
  const blocked = packed.oversized.length > 0;
  const lines = [
    { label: "Pieces", value: formatInt(total) },
    { label: "Sheets", value: formatInt(packed.sheets.length), emphasis: true, bar: true },
    { label: "Pieces on sheet 1", value: formatInt(packed.sheets[0]?.placed.length || 0) },
  ];
  if (packed.sheets[1]) lines.push({ label: "Pieces on sheet 2", value: formatInt(packed.sheets[1].placed.length) });
  if (blocked) {
    lines.push({ label: "Warning", value: "One or more pieces are larger than the sheet. Cut export is blocked until those pieces fit." });
  }
  packed.sheets.forEach((sheet, index) => {
    const off = sheet.offcuts.map((item) => `${inchText(item.w, unit)} × ${inchText(item.h, unit)}`).join("; ") || "none";
    lines.push({ label: `Sheet ${index + 1} offcuts`, value: off });
  });
  const formula = cuttingFormula({
    packed,
    sheetW,
    sheetH,
    kerf,
    trim,
    total,
    unit,
  });
  return finish(lines, formula, {
    packed,
    blocked,
    diagrams: packed.sheets.map((sheet, index) => cuttingDiagram(sheetW, sheetH, sheet, index, unit)),
    exportDiagram: cuttingExportSvg(sheetW, sheetH, packed.sheets, unit),
    materialNote: MATERIAL_NOTE,
  });
}

function cuttingFormula({ packed, sheetW, sheetH, kerf, trim, total, unit }) {
  const metric = unit === "metric";
  const u = metric ? "cm" : "in";
  const n = (inches, dp = 3) => formatTrim(metric ? inches * 2.54 : inches, dp);
  const sheet = packed.sheets[0];
  if (!sheet || !sheet.placed.length) {
    return `${formatInt(total)} pieces need ${formatInt(packed.sheets.length)} sheets.`;
  }
  const rows = [];
  for (const piece of [...sheet.placed].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const row = rows.find((item) => Math.abs(item.y - piece.y) < 1e-6);
    if (row) row.pieces.push(piece);
    else rows.push({ y: piece.y, pieces: [piece] });
  }
  const first = rows[0].pieces;
  const sameW = first.every((piece) => Math.abs(piece.w - first[0].w) < 1e-6);
  const widthSum = first.reduce((sum, piece) => sum + piece.w, 0) + Math.max(0, first.length - 1) * kerf;
  const widthExpr = sameW
    ? `${first.length} × ${n(first[0].w)} + ${Math.max(0, first.length - 1)} × ${n(kerf)}`
    : `${first.map((piece) => n(piece.w)).join(" + ")}${first.length > 1 ? ` + ${first.length - 1} × ${n(kerf)}` : ""}`;
  const rowHs = rows.map((row) => Math.max(...row.pieces.map((piece) => piece.h)));
  const sameH = rowHs.every((height) => Math.abs(height - rowHs[0]) < 1e-6);
  const heightSum = rowHs.reduce((sum, height) => sum + height, 0) + Math.max(0, rows.length - 1) * kerf;
  const heightExpr = sameH
    ? `${rows.length} × ${n(rowHs[0])} + ${Math.max(0, rows.length - 1)} × ${n(kerf)}`
    : `${rowHs.map((height) => n(height)).join(" + ")}${rows.length > 1 ? ` + ${rows.length - 1} × ${n(kerf)}` : ""}`;
  const usableW = sheetW - 2 * trim;
  const usableH = sheetH - 2 * trim;
  const perSheet = sheet.placed.length;
  const sheets = packed.sheets.length;
  const widthLimit = trim > 0
    ? `${n(widthSum)} ${u} ≤ ${n(usableW)} ${u}`
    : `${n(widthSum)} ${u} ≤ ${n(sheetW)} ${u}`;
  const heightLimit = trim > 0
    ? `${n(heightSum)} ${u} ≤ ${n(usableH)} ${u}`
    : `${n(heightSum)} ${u} ≤ ${n(sheetH)} ${u}`;
  return `Width: ${widthExpr} = ${widthLimit}; Height: ${heightExpr} = ${heightLimit} → ${formatInt(perSheet)} pieces/sheet → ceil(${formatInt(total)} ÷ ${formatInt(perSheet)}) = ${formatInt(sheets)} sheet${sheets === 1 ? "" : "s"}`;
}

function cuttingDiagram(sheetW, sheetH, sheet, index, unit) {
  const pad = 16;
  const scale = Math.min(320 / sheetW, 180 / sheetH);
  const w = sheetW * scale + pad * 2;
  const h = sheetH * scale + pad * 2;
  const parts = sheet.placed.map((piece, pieceIndex) => {
    const x = pad + piece.x * scale;
    const y = pad + piece.y * scale;
    return `<rect x="${x}" y="${y}" width="${piece.w * scale}" height="${piece.h * scale}" fill="#fffdf8" stroke="#8c3a2f" stroke-width="1.5"/>
      <text x="${x + 3}" y="${y + 12}" font-size="10" fill="#241c18">${pieceIndex + 1}</text>`;
  }).join("");
  return `<svg class="cut-svg" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Sheet ${index + 1} cutting layout." viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
    <title>Sheet ${index + 1}</title>
    <rect x="${pad}" y="${pad}" width="${sheetW * scale}" height="${sheetH * scale}" fill="#f6f1e8" stroke="#241c18" stroke-width="2"/>
    ${parts}
  </svg>`;
}

function cuttingExportSvg(sheetW, sheetH, sheets, unit) {
  const blocks = sheets.map((sheet, index) => {
    const svg = cuttingDiagram(sheetW, sheetH, sheet, index, unit);
    const inner = svg.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
    const view = svg.match(/viewBox="0 0 ([^"]+)"/);
    const [, size] = view || [null, "360 220"];
    const [w, h] = size.split(" ").map(Number);
    const y = 28 + index * (h + 36);
    return `<g transform="translate(0 ${y})"><text x="16" y="-8" font-size="16" fill="#241c18">Sheet ${index + 1}</text>${inner}</g>`;
  });
  const first = cuttingDiagram(sheetW, sheetH, sheets[0] || { placed: [] }, 0, unit);
  const view = first.match(/viewBox="0 0 ([^"]+)"/);
  const [, size] = view || [null, "360 220"];
  const [w, h] = size.split(" ").map(Number);
  const totalH = 28 + sheets.length * (h + 36);
  return `<svg class="cut-export" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${totalH}" width="${w}" height="${totalH}">${blocks.join("")}</svg>`;
}

function potVolumeCuIn(group) {
  const qty = group.qty || 1;
  if (group.shape === "cylinder") {
    const r = group.diameterIn / 2;
    return Math.PI * r * r * group.depthIn * qty;
  }
  if (group.shape === "tapered") {
    const R = group.topDiameterIn / 2;
    const r = group.bottomDiameterIn / 2;
    return (Math.PI * group.depthIn / 3) * (R * R + R * r + r * r) * qty;
  }
  return group.lengthIn * group.widthIn * group.depthIn * qty;
}

export function runPottingMix(input) {
  const errors = [];
  const unit = unitOf(input);
  const groups = Array.isArray(input.groups) ? input.groups : [];
  if (!groups.length) pushError(errors, "groups", "Add a pot or planter group.");
  if (groups.length > MAX_POT_GROUPS) pushError(errors, "groups", "You can add up to 10 pot groups.");
  let cuIn = 0;
  groups.slice(0, MAX_POT_GROUPS).forEach((group, index) => {
    const id = `pot-${index}`;
    const qty = requirePositive(errors, `${id}-qty`, group.qty, "a quantity");
    const depth = requirePositive(errors, `${id}-depth`, group.depthIn, "a fill depth");
    if (group.shape === "cylinder") {
      requirePositive(errors, `${id}-diameter`, group.diameterIn, "a diameter");
    } else if (group.shape === "tapered") {
      requirePositive(errors, `${id}-top`, group.topDiameterIn, "a top diameter");
      requirePositive(errors, `${id}-bottom`, group.bottomDiameterIn, "a bottom diameter");
    } else {
      requirePositive(errors, `${id}-length`, group.lengthIn, "a length");
      requirePositive(errors, `${id}-width`, group.widthIn, "a width");
    }
    if (qty && depth) cuIn += potVolumeCuIn({ ...group, qty, depthIn: depth });
  });
  const existing = requireNonNeg(errors, "existing", input.existingCuIn ?? 0, "an existing soil volume");
  const bag = requirePositive(errors, "bag", input.bagFt3, "a bag size");
  const waste = requireWaste30(errors, input.wastePct ?? 0);
  const parts = Array.isArray(input.mix) ? input.mix.filter((part) => part.on !== false) : [];
  const ratioSum = parts.reduce((sum, part) => sum + (Number(part.ratio) || 0), 0);
  if (parts.length && !(ratioSum > 0)) pushError(errors, "mix", "Enter a mix ratio greater than 0, or turn the parts off.");
  if (existing != null && existing > cuIn + 1e-9) {
    pushError(errors, "existing", "Existing soil is larger than the pot volume. Enter a smaller deduction.");
  }
  if (errors.length) return fail(errors);
  const netIn = cuIn - existing;
  const withWaste = netIn * (1 + waste / 100);
  const ft3 = withWaste / CU_IN_PER_FT3;
  const quarts = withWaste / US_DRY_QT_CU_IN;
  const liters = withWaste / L_CU_IN;
  const bags = ceilCount(ft3 / bag);
  const lines = [
    { label: "Fill volume", value: unit === "metric" ? `${formatFixed(netIn / L_CU_IN, 2)} L` : `${formatTrim(netIn, 1)} cu in` },
    { label: "Volume", value: unit === "metric" ? `${formatFixed(liters, 2)} L` : `${formatFixed(ft3, 2)} cu ft`, emphasis: true },
    { label: "US dry quarts", value: `${formatFixed(quarts, 2)} US dry qt` },
    { label: "Liters", value: `${formatFixed(liters, 2)} L` },
    { label: "Bags", value: formatInt(bags), emphasis: true, bar: true },
  ];
  if (parts.length && ratioSum > 0) {
    parts.forEach((part) => {
      const share = withWaste * (Number(part.ratio) / ratioSum);
      lines.push({
        label: part.name || "Mix part",
        value: unit === "metric"
          ? `${formatFixed(share / L_CU_IN, 2)} L`
          : `${formatTrim(share, 0)} cu in (${formatFixed(share / CU_IN_PER_FT3, 2)} cu ft)`,
      });
    });
  }
  const formula = unit === "metric"
    ? `${formatFixed(cuIn / L_CU_IN, 2)} L − ${formatFixed(existing / L_CU_IN, 2)} L = ${formatFixed(netIn / L_CU_IN, 2)} L, plus ${formatTrim(waste, 2)}% = ${formatFixed(liters, 2)} L. Bags = that volume ÷ the bag size, rounded up = ${formatInt(bags)}.`
    : `${formatTrim(cuIn, 1)} cu in − ${formatTrim(existing, 1)} = ${formatTrim(netIn, 1)} cu in. ${formatTrim(withWaste, 1)} ÷ 1,728 = ${formatFixed(ft3, 2)} cu ft. ${formatFixed(ft3, 2)} ÷ ${formatTrim(bag, 2)} = ${formatInt(bags)} bags.`;
  return finish(lines, formula, { materialNote: MATERIAL_NOTE, ft3, bags, liters });
}

export function evaluateBatch1(id, input = {}) {
  try {
    if (id === "asphalt") return runAsphalt(input);
    if (id === "roof-pitch") return runRoofPitch(input);
    if (id === "concrete-block") return runConcreteBlock(input);
    if (id === "gallery-wall") return runGalleryWall(input);
    if (id === "pond-volume") return runPondVolume(input);
    if (id === "stud") return runStud(input);
    if (id === "cutting-list") return runCuttingList(input);
    if (id === "potting-mix") return runPottingMix(input);
    return fail([{ field: "tool", message: "This calculator is not available." }]);
  } catch {
    return fail([{ field: "tool", message: "Check the highlighted fields and enter a number in range." }]);
  }
}

export function defaultFrames(cols = 3, rows = 2, w = 16, h = 20) {
  return Array.from({ length: cols * rows }, (_, index) => ({
    w,
    h,
    col: index % cols,
    row: Math.floor(index / cols),
  }));
}

export { roundTo };
