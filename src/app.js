import { initBatch1 } from "./batch1-app.js";
import { toolById } from "./catalog.js";
import { evaluate, summaryText } from "./calculate.js";
import {
  LIMIT_BAD,
  LIMIT_POSITIVE,
  M3_PER_YD3,
  INTEGER_HINT,
  LENGTH_HINT,
  MONEY_HINT,
  NUMBER_HINT,
  PERCENT_HINT,
  PITCH_HINT,
  RATE_HINT,
  FT_TO_M,
  fieldText,
  formatCanonical,
  kgPerCubicMeter,
  parseCanonical,
  storeNumber,
  unitLabel,
} from "./engines.js";

const EMPTY_RESULT = "Enter your measurements to see the result.";
const UNIT_KEY = "home-diy:v1:unit";
const toolKey = (id) => `home-diy:v1:${id}`;
let calcTrackTimer = 0;

function track(name, extra) {
  if (typeof window.diyTrack === "function") window.diyTrack(name, extra);
}

function trackCalculate() {
  window.clearTimeout(calcTrackTimer);
  calcTrackTimer = window.setTimeout(() => track("tool_calculate"), 800);
}

const tool = toolById(document.body.dataset.tool || "");
let unit = "us";
let edited = "tons";
let cleared = false;
let suppressErrors = false;
let noteTimer = 0;

function storageGet(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function storageSet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode can refuse storage */
  }
}

function storageRemove(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

function canonText(value) {
  if (value == null || value === "" || !Number.isFinite(Number(value))) return "";
  return String(storeNumber(Number(value)));
}

function hintFor(kind) {
  if (kind === "ft" || kind === "in") return LENGTH_HINT;
  if (kind === "integer") return INTEGER_HINT;
  if (kind === "money") return MONEY_HINT;
  if (kind === "rate") return RATE_HINT;
  if (kind === "percent") return PERCENT_HINT;
  if (kind === "pitch") return PITCH_HINT;
  return NUMBER_HINT;
}

function showActionNote(message, hold) {
  const note = document.getElementById("action-note");
  if (!note) return;
  note.replaceChildren();
  note.textContent = message;
  window.clearTimeout(noteTimer);
  if (hold) noteTimer = window.setTimeout(() => { note.textContent = ""; }, hold);
}

function showCopyFallback(text) {
  const note = document.getElementById("action-note");
  if (!note) return;
  window.clearTimeout(noteTimer);
  note.replaceChildren();
  const prompt = document.createElement("p");
  prompt.textContent = "Press Ctrl+C / long-press to copy";
  const box = document.createElement("textarea");
  box.className = "copy-fallback";
  box.readOnly = true;
  box.value = text;
  note.append(prompt, box);
  box.focus();
  box.select();
}

function withBusy(button, label, action) {
  const previous = button.textContent;
  button.disabled = true;
  button.textContent = label;
  requestAnimationFrame(() => {
    Promise.resolve()
      .then(action)
      .catch(() => {
        const note = document.getElementById("action-note");
        if (note) note.textContent = "That action did not finish. Try it again.";
      })
      .finally(() => {
        button.disabled = false;
        button.textContent = previous;
        updateCaps();
      });
  });
}

function setPressed() {
  const us = document.getElementById("unit-us");
  const metric = document.getElementById("unit-metric");
  if (!us || !metric) return;
  us.setAttribute("aria-pressed", unit === "us" ? "true" : "false");
  metric.setAttribute("aria-pressed", unit === "metric" ? "true" : "false");
}

function refreshUnitTags() {
  document.querySelectorAll("[data-unit-kind]").forEach((node) => {
    const label = unitLabel(node.dataset.unitKind, unit);
    node.textContent = label ? `(${label})` : "";
  });
  document.querySelectorAll("select[data-field='bag'] option").forEach((option) => {
    const size = Number(option.value);
    const liters = (size * M3_PER_YD3 * 1000) / 27;
    option.textContent = unit === "metric"
      ? `${size} cu ft (${Math.round(liters * 10) / 10} L)`
      : `${size} cu ft`;
  });
  document.querySelectorAll("[data-label-us]").forEach((node) => {
    node.textContent = unit === "metric" ? node.dataset.labelMetric : node.dataset.labelUs;
  });
  document.querySelectorAll("[data-hint-us]").forEach((node) => {
    node.textContent = unit === "metric" ? node.dataset.hintMetric : node.dataset.hintUs;
  });
  document.querySelectorAll("[data-kind='density']").forEach((input) => {
    const hint = input.closest("label")?.querySelector(".hint");
    const tons = Number(input.dataset.canonical);
    if (!hint || !Number.isFinite(tons)) return;
    const kg = kgPerCubicMeter(tons).toLocaleString("en-US");
    hint.textContent = unit === "metric"
      ? `Starting value ${kg} kg/m³ (${tons} tons per cubic yard). Check the product or supplier. Their number can differ.`
      : `Starting value ${tons} tons per cubic yard (${kg} kg/m³). Check the product or supplier. Their number can differ.`;
  });
}

function snapWainscotStock(input) {
  if (!input || tool?.id !== "wainscot" || input.id !== "piece") return;
  const canon = Number(input.dataset.canonical);
  if (!Number.isFinite(canon)) return;
  const metricFeet = 2.4 / FT_TO_M;
  const untouched = !input.dataset.typed || (input.dataset.typedUnit === "us" && input.dataset.typed === "8");
  if (unit === "metric" && untouched && Math.abs(canon - 8) < 1e-6) {
    input.dataset.canonical = String(storeNumber(metricFeet));
    input.dataset.typed = "2.4";
    input.dataset.typedUnit = "metric";
  } else if (unit === "us" && Math.abs(canon - metricFeet) < 1e-4) {
    input.dataset.canonical = "8";
    input.dataset.typed = "8";
    input.dataset.typedUnit = "us";
  }
}

function clearTyped(input) {
  if (!input) return;
  delete input.dataset.typed;
  delete input.dataset.typedUnit;
}

function showValue(input) {
  snapWainscotStock(input);
  if (!input || input.dataset.kind === "select" || input.dataset.kind === "check") return;
  if (input.dataset.canonical == null || input.dataset.canonical === "") {
    input.value = "";
    return;
  }
  input.value = fieldText(input.dataset.typed, input.dataset.typedUnit, unit, input.dataset.canonical, input.dataset.kind);
}

function markParse(input) {
  if (!input || input.type === "checkbox" || input.dataset.kind === "check" || input.dataset.kind === "select") return;
  const optional = input.dataset.optional === "1";
  const allowZero = input.dataset.allowZero === "1";
  const text = input.value.trim();
  const field = input.closest(".field") || input.closest("label");
  const error = field ? field.querySelector(".field-error") : null;
  if (!text) {
    delete input.dataset.canonical;
    if (optional) {
      input.dataset.invalid = "0";
      input.removeAttribute("aria-invalid");
      if (error) error.textContent = "";
      if (field) field.classList.remove("is-error");
      return;
    }
    input.dataset.invalid = "1";
    input.dataset.message = allowZero ? "Enter a number. Use 0 when there is none." : hintFor(input.dataset.kind);
    return;
  }
  const parsed = parseCanonical(text, input.dataset.kind, unit);
  if (!parsed.ok) {
    input.dataset.invalid = "1";
    delete input.dataset.canonical;
    input.dataset.message = parsed.reason === "integer" ? INTEGER_HINT : hintFor(input.dataset.kind);
    return;
  }
  if (!allowZero && input.dataset.kind !== "money" && input.dataset.kind !== "pitch" && parsed.value <= 0) {
    input.dataset.invalid = "1";
    delete input.dataset.canonical;
    input.dataset.message = input.dataset.kind === "integer" ? INTEGER_HINT : LIMIT_POSITIVE;
    return;
  }
  input.dataset.invalid = "0";
  input.dataset.canonical = String(storeNumber(parsed.value));
  input.dataset.typed = text;
  input.dataset.typedUnit = unit;
  delete input.dataset.message;
}

function bindInput(input) {
  if (input.dataset.bound === "1") return;
  input.dataset.bound = "1";
  const eventName = input.dataset.kind === "select" || input.dataset.kind === "check" ? "change" : "input";
  const touch = () => {
    cleared = false;
    suppressErrors = false;
  };
  input.addEventListener(eventName, () => {
    touch();
    if (input.id === "yards") edited = "yards";
    if (input.id === "tons") edited = "tons";
    if (input.dataset.kind === "select") input.dataset.canonical = input.value;
    else if (input.dataset.kind !== "check") markParse(input);
    refresh();
    trackCalculate();
  });
  if (eventName === "input") {
    input.addEventListener("blur", () => {
      suppressErrors = false;
      markParse(input);
      refresh();
    });
  }
}

function readAreas() {
  return [...document.querySelectorAll("#areas .area")].map((area) => {
    const shape = area.querySelector("[data-part='shape']").value;
    const take = (part) => {
      const input = area.querySelector(`[data-part='${part}']`);
      if (!input || input.closest(".dim").hidden || input.dataset.invalid === "1") return null;
      const value = Number(input.dataset.canonical);
      return Number.isFinite(value) ? value : null;
    };
    const record = { shape };
    if (shape === "rect") {
      record.lengthFt = take("length");
      record.widthFt = take("width");
    } else if (shape === "circle") {
      record.diameterFt = take("diameter");
    } else if (shape === "triangle") {
      record.baseFt = take("base");
      record.heightFt = take("height");
    } else {
      record.areaFt2 = take("area");
    }
    return record;
  });
}

function readBoxes() {
  return [...document.querySelectorAll("#boxes .repeat")].map((row) => {
    const length = row.querySelector("[data-part='length']");
    const width = row.querySelector("[data-part='width']");
    const height = row.querySelector("[data-part='height']");
    const box = { heightIn: Number(height.dataset.canonical) };
    if (length.dataset.kind === "in") box.lengthFt = Number(length.dataset.canonical) / 12;
    else box.lengthFt = Number(length.dataset.canonical);
    if (width.dataset.kind === "in") box.widthFt = Number(width.dataset.canonical) / 12;
    else box.widthFt = Number(width.dataset.canonical);
    return box;
  });
}

function readRows() {
  const mode = document.getElementById("rows")?.dataset.mode;
  return [...document.querySelectorAll("#rows .repeat")].map((row) => {
    if (mode === "linear") {
      const count = row.querySelector("[data-part='count']");
      const length = row.querySelector("[data-part='length']");
      return { count: Number(count.dataset.canonical), lengthFt: Number(length.dataset.canonical) };
    }
    const thickness = row.querySelector("[data-part='thickness']");
    const width = row.querySelector("[data-part='width']");
    const length = row.querySelector("[data-part='length']");
    const count = row.querySelector("[data-part='count']");
    return {
      thicknessIn: Number(thickness.dataset.canonical),
      widthIn: Number(width.dataset.canonical),
      lengthFt: Number(length.dataset.canonical),
      count: Number(count.dataset.canonical),
    };
  });
}

function parseErrors() {
  return [...document.querySelectorAll("[data-invalid='1']")].map((input) => ({
    field: input.id,
    message: input.dataset.message || LIMIT_BAD,
  }));
}

function clearFieldErrors() {
  document.querySelectorAll(".field, label").forEach((field) => field.classList.remove("is-error"));
  document.querySelectorAll(".field-error").forEach((node) => {
    node.textContent = "";
  });
  document.querySelectorAll("[aria-invalid]").forEach((input) => input.removeAttribute("aria-invalid"));
}

function showErrors(errors) {
  clearFieldErrors();
  const list = document.getElementById("result-list");
  list.replaceChildren();
  const seen = new Set();
  for (const error of errors) {
    if (seen.has(error.message)) continue;
    seen.add(error.message);
    const item = document.createElement("p");
    item.className = "error";
    const name = fieldName(error.field);
    item.textContent = name ? `${name}: ${error.message}` : error.message;
    list.append(item);
    const field = error.field ? document.getElementById(error.field) : null;
    if (!field) continue;
    field.setAttribute("aria-invalid", "true");
    const wrap = field.closest(".field") || field.closest("label");
    if (!wrap) continue;
    wrap.classList.add("is-error");
    const slot = wrap.querySelector(".field-error");
    if (slot) slot.textContent = error.message;
  }
  const formula = document.getElementById("formula");
  if (formula) formula.textContent = "";
}

function fieldName(id) {
  if (!id) return "";
  const el = document.getElementById(id);
  const raw = el?.closest("label")?.querySelector(".name")?.textContent || "";
  return raw.replace(/\s+/g, " ").trim();
}

function showResult(result) {
  clearFieldErrors();
  const list = document.getElementById("result-list");
  list.replaceChildren();
  let groupWrap = null;
  let groupName = "";
  for (const line of result.lines) {
    if (line.lead) {
      const formula = document.createElement("p");
      formula.className = "formula";
      formula.textContent = line.text;
      list.append(formula);
      continue;
    }
    if (line.group !== groupName) {
      groupName = line.group || "";
      if (groupName) {
        groupWrap = document.createElement("div");
        groupWrap.className = "result-group";
        const heading = document.createElement("h3");
        heading.textContent = groupName;
        groupWrap.append(heading);
        list.append(groupWrap);
      } else groupWrap = null;
    }
    const article = document.createElement("article");
    article.className = line.hero ? "stat hero" : (line.emphasis ? "stat emphasis" : "stat");
    if (line.tile) article.classList.add("tile");
    const value = document.createElement("p");
    value.className = "stat-value";
    value.textContent = line.value;
    const label = document.createElement("p");
    label.className = "stat-label";
    label.textContent = line.label;
    article.append(value, label);
    if (line.note) {
      const note = document.createElement("p");
      note.className = "hint";
      note.textContent = line.note;
      article.append(note);
    }
    (groupWrap || list).append(article);
  }
  const formula = document.getElementById("formula");
  if (formula) formula.textContent = result.formula || "";
  if (tool.id === "tons" && result.raw) {
    const yards = document.getElementById("yards");
    const tons = document.getElementById("tons");
    if (edited === "yards" && tons && document.activeElement !== tons) {
      tons.dataset.canonical = String(result.raw.shortTons);
      tons.dataset.invalid = "0";
      showValue(tons);
    }
    if (edited !== "yards" && yards && document.activeElement !== yards) {
      yards.dataset.canonical = String(result.raw.yd3);
      yards.dataset.invalid = "0";
      showValue(yards);
    }
  }
}

function projectFromDom() {
  const input = { unit };
  if (document.getElementById("areas")) input.areas = readAreas();
  if (document.getElementById("boxes")) input.boxes = readBoxes();
  if (document.getElementById("rows")) input.rows = readRows();
  for (const field of tool.fields) {
    const el = document.getElementById(field.id);
    if (!el || field.key === "project") continue;
    if (field.kind === "check") {
      input[field.key] = el.checked;
      continue;
    }
    if (field.kind === "select") {
      input[field.key] = field.id === "floorType" ? el.value : Number(el.value);
      continue;
    }
    if (el.dataset.optional === "1" && !el.value.trim()) continue;
    if (el.dataset.invalid === "1" || el.dataset.canonical == null || el.dataset.canonical === "") continue;
    input[field.key] = Number(el.dataset.canonical);
  }
  if (tool.id === "tons") input.edited = edited;
  return input;
}

function pageUrl() {
  const params = new URLSearchParams();
  params.set("unit", unit);
  document.querySelectorAll("#areas .area").forEach((area) => {
    const shape = area.querySelector("[data-part='shape']").value;
    const parts = [shape];
    for (const part of ["length", "width", "diameter", "base", "height", "area"]) {
      const input = area.querySelector(`[data-part='${part}']`);
      if (!input || input.closest(".dim").hidden) continue;
      parts.push(canonText(input.dataset.canonical));
    }
    params.append("a", parts.join(","));
  });
  document.querySelectorAll("#boxes .repeat").forEach((row) => {
    const length = row.querySelector("[data-part='length']");
    const width = row.querySelector("[data-part='width']");
    const height = row.querySelector("[data-part='height']");
    const lengthCanon = length.dataset.kind === "in"
      ? Number(length.dataset.canonical) / 12
      : Number(length.dataset.canonical);
    const widthCanon = width.dataset.kind === "in"
      ? Number(width.dataset.canonical) / 12
      : Number(width.dataset.canonical);
    params.append("b", [canonText(lengthCanon), canonText(widthCanon), canonText(height.dataset.canonical)].join(","));
  });
  const mode = document.getElementById("rows")?.dataset.mode;
  document.querySelectorAll("#rows .repeat").forEach((row) => {
    if (mode === "linear") {
      params.append("r", [
        canonText(row.querySelector("[data-part='count']").dataset.canonical),
        canonText(row.querySelector("[data-part='length']").dataset.canonical),
      ].join(","));
      return;
    }
    params.append("r", ["thickness", "width", "length", "count"].map((part) => (
      canonText(row.querySelector(`[data-part='${part}']`).dataset.canonical)
    )).join(","));
  });
  for (const field of tool.fields) {
    const el = document.getElementById(field.id);
    if (!el) continue;
    if (field.kind === "check") {
      params.set(field.id, el.checked ? "1" : "0");
      continue;
    }
    if (field.kind === "select") {
      params.set(field.id, el.value);
      continue;
    }
    if (el.dataset.canonical) params.set(field.id, canonText(el.dataset.canonical));
  }
  if (tool.id === "tons") params.set("edited", edited);
  if (cleared) {
    const blank = new URLSearchParams();
    blank.set("unit", unit);
    blank.set("cleared", "1");
    const blankQuery = blank.toString();
    const blankPath = `${location.pathname}?${blankQuery}`;
    history.replaceState(null, "", blankPath);
    return `${location.origin}${blankPath}`;
  }
  const query = params.toString();
  const path = `${location.pathname}${query ? `?${query}` : ""}`;
  history.replaceState(null, "", path);
  return `${location.origin}${path}`;
}

function shareHref(url, summary) {
  const bare = `${location.origin}${location.pathname}`;
  const description = tool.description || tool.name;
  const image = document.querySelector('meta[property="og:image"]')?.content || "";
  const pin = document.getElementById("share-pinterest");
  const facebook = document.getElementById("share-facebook");
  const reddit = document.getElementById("share-reddit");
  if (pin) {
    pin.href = `https://www.pinterest.com/pin/create/button/?url=${encodeURIComponent(bare)}&media=${encodeURIComponent(image)}&description=${encodeURIComponent(description)}`;
  }
  if (facebook) facebook.href = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(bare)}`;
  if (reddit) reddit.href = `https://www.reddit.com/submit?url=${encodeURIComponent(bare)}&title=${encodeURIComponent(tool.title)}`;
  return summary;
}

let lastSummary = "";

function showQuiet() {
  clearFieldErrors();
  const list = document.getElementById("result-list");
  if (list) {
    list.replaceChildren();
    const note = document.createElement("p");
    note.className = "hint";
    note.textContent = EMPTY_RESULT;
    list.append(note);
  }
  const formula = document.getElementById("formula");
  if (formula) formula.textContent = "";
  const bar = document.getElementById("result-bar");
  const text = document.getElementById("result-bar-text");
  if (bar && text) {
    text.textContent = EMPTY_RESULT;
    bar.hidden = false;
    bar.classList.add("is-shown");
  }
}

function updateCaps() {
  const pairs = [
    ["#areas .area", "add-area", "area-cap"],
    ["#boxes .repeat", "add-box", "box-cap"],
    ["#rows .repeat", "add-row", "row-cap"],
  ];
  for (const [selector, buttonId, noteId] of pairs) {
    const count = document.querySelectorAll(selector).length;
    const button = document.getElementById(buttonId);
    const note = document.getElementById(noteId);
    if (button) button.disabled = count >= 20;
    if (note) note.hidden = count < 20;
  }
}

function updatePrint(url) {
  const box = document.getElementById("print-summary");
  if (!box) return;
  const bits = [];
  document.querySelectorAll("#calculator input, #calculator select").forEach((el) => {
    if (el.closest("[hidden]")) return;
    const wrap = el.closest("label");
    const name = wrap?.querySelector(".name")?.textContent?.replace(/\s+/g, " ").trim()
      || el.getAttribute("aria-label")
      || el.id;
    if (el.type === "hidden" && el.dataset.part === "shape") {
      const labels = { rect: "Rectangle", circle: "Circle", triangle: "Triangle", area: "Area" };
      bits.push(`Shape: ${labels[el.value] || el.value}`);
      return;
    }
    if (el.type === "checkbox") {
      bits.push(`${name}: ${el.checked ? "yes" : "no"}`);
      return;
    }
    if (!String(el.value || "").trim()) return;
    let value = el.tagName === "SELECT" ? (el.selectedOptions[0]?.textContent || el.value) : el.value;
    if (el.id === "waste" && !value.includes("%")) value = `${value}%`;
    bits.push(`${name}: ${value}`);
  });
  box.textContent = `${bits.join(" · ")}\n${url || location.href}`;
}

function barLabel(line) {
  if (!line) return "";
  if (/(cu |sq |ft\b|yd|m²|m³|ton)/i.test(line.value)) return `${line.label}: ${line.value}`;
  return `${line.value} ${line.label}`;
}

function updateBar(result) {
  const bar = document.getElementById("result-bar");
  const text = document.getElementById("result-bar-text");
  if (!bar || !text) return;
  const main = result?.lines?.find((line) => line.bar)
    || result?.lines?.find((line) => line.hero)
    || result?.lines?.find((line) => line.emphasis)
    || result?.lines?.find((line) => line.label);
  if (!main) {
    bar.hidden = true;
    bar.classList.remove("is-shown");
    text.textContent = "";
    return;
  }
  text.textContent = main.barText || barLabel(main);
  bar.hidden = false;
  bar.classList.add("is-shown");
}

function placeBar() {
  const bar = document.getElementById("result-bar");
  const viewport = window.visualViewport;
  if (!bar || !viewport) return;
  bar.style.top = `${viewport.offsetTop}px`;
}

function remember() {
  storageSet(toolKey(tool.id), snapshot());
  storageSet(UNIT_KEY, unit);
}

function refresh() {
  if (!tool) return;
  setPressed();
  refreshUnitTags();
  updateCaps();
  const errors = parseErrors();
  if (suppressErrors && (cleared || errors.length)) {
    showQuiet();
    const url = pageUrl();
    lastSummary = "";
    updatePrint(url);
    bareShare();
    remember();
    return;
  }
  if (errors.length) {
    showErrors(errors);
    lastSummary = "";
    const url = pageUrl();
    updatePrint(url);
    updateBar(null);
    bareShare();
    remember();
    return;
  }
  const result = evaluate(tool.id, projectFromDom());
  if (!result.ok) {
    if (suppressErrors) showQuiet();
    else {
      showErrors(result.errors);
      updateBar(null);
    }
    lastSummary = "";
    const url = pageUrl();
    updatePrint(url);
    bareShare();
    remember();
    return;
  }
  showResult(result);
  updateBar(result);
  const url = pageUrl();
  lastSummary = summaryText(tool.name, result.lines, url);
  shareHref(url, lastSummary);
  updatePrint(url);
  remember();
}

function snapshot() {
  return {
    unit,
    edited,
    cleared,
    areas: [...document.querySelectorAll("#areas .area")].map((area) => {
      const shape = area.querySelector("[data-part='shape']").value;
      const record = { shape };
      for (const part of ["length", "width", "diameter", "base", "height", "area"]) {
        const input = area.querySelector(`[data-part='${part}']`);
        if (!input || input.closest(".dim").hidden) continue;
        record[part] = input.dataset.canonical || "";
      }
      return record;
    }),
    typed: {
      areas: [...document.querySelectorAll("#areas .area")].map((area) => {
        const record = {};
        area.querySelectorAll("[data-part]").forEach((input) => {
          if (input.dataset.typed) record[input.dataset.part] = input.dataset.typed;
        });
        return record;
      }),
      fields: Object.fromEntries(tool.fields.map((field) => {
        const el = document.getElementById(field.id);
        return [field.id, el?.dataset.typed || ""];
      })),
    },
    typedUnits: {
      areas: [...document.querySelectorAll("#areas .area")].map((area) => {
        const record = {};
        area.querySelectorAll("[data-part]").forEach((input) => {
          if (input.dataset.typedUnit) record[input.dataset.part] = input.dataset.typedUnit;
        });
        return record;
      }),
      fields: Object.fromEntries(tool.fields.map((field) => {
        const el = document.getElementById(field.id);
        return [field.id, el?.dataset.typedUnit || ""];
      })),
    },
    boxes: [...document.querySelectorAll("#boxes .repeat")].map((row) => ({
      length: row.querySelector("[data-part='length']").dataset.canonical || "",
      width: row.querySelector("[data-part='width']").dataset.canonical || "",
      height: row.querySelector("[data-part='height']").dataset.canonical || "",
    })),
    rows: [...document.querySelectorAll("#rows .repeat")].map((row) => {
      const record = {};
      row.querySelectorAll("[data-part]").forEach((input) => {
        record[input.dataset.part] = input.dataset.canonical || "";
      });
      return record;
    }),
    fields: Object.fromEntries(tool.fields.map((field) => {
      const el = document.getElementById(field.id);
      if (!el) return [field.id, ""];
      if (field.kind === "check") return [field.id, el.checked];
      if (field.kind === "select") return [field.id, el.value];
      return [field.id, el.dataset.canonical || ""];
    })),
  };
}

function setShape(area) {
  const shape = area.querySelector("[data-part='shape']").value;
  area.dataset.shape = shape;
  area.querySelectorAll(".dim").forEach((dim) => {
    dim.hidden = dim.dataset.shape !== shape;
  });
  area.querySelectorAll("[data-shape-choice]").forEach((button) => {
    button.setAttribute("aria-pressed", button.dataset.shapeChoice === shape ? "true" : "false");
  });
}

function renumber(selector, label) {
  document.querySelectorAll(selector).forEach((node, index) => {
    const legend = node.querySelector("legend");
    if (legend) legend.textContent = `${label} ${index + 1}`;
    node.querySelectorAll("input").forEach((input) => {
      const part = input.dataset.part;
      if (part) input.id = `${label.toLowerCase()}-${index}-${part}`;
    });
  });
}

function wireArea(area) {
  area.querySelectorAll("input[data-kind]").forEach(bindInput);
  area.querySelectorAll("[data-shape-choice]").forEach((button) => {
    if (button.dataset.boundShape === "1") return;
    button.dataset.boundShape = "1";
    button.addEventListener("click", () => {
      const shape = area.querySelector("[data-part='shape']");
      shape.value = button.dataset.shapeChoice;
      setShape(area);
      refresh();
    });
  });
  const remove = area.querySelector(".remove");
  if (remove) {
    remove.addEventListener("click", () => withBusy(remove, "Removing…", () => {
      area.remove();
      renumber("#areas .area", "Area");
      refresh();
    }));
  }
  setShape(area);
}

function wireRepeat(row, kind) {
  row.querySelectorAll("input").forEach(bindInput);
  const remove = row.querySelector(".remove");
  if (remove) {
    remove.addEventListener("click", () => withBusy(remove, "Removing…", () => {
      row.remove();
      renumber(kind === "box" ? "#boxes .repeat" : "#rows .repeat", kind === "box" ? "Box" : "Row");
      refresh();
    }));
  }
}

function addFromTemplate(templateId, hostId, wire, label) {
  const host = document.getElementById(hostId);
  if (!host || host.querySelectorAll(".area, .repeat").length >= 20) {
    updateCaps();
    return;
  }
  const fragment = document.getElementById(templateId).content.cloneNode(true);
  const node = fragment.querySelector(".area, .repeat");
  host.append(node);
  wire(node);
  renumber(`#${hostId} .area, #${hostId} .repeat`, label);
  refresh();
}

function applyField(field, value) {
  const el = document.getElementById(field.id);
  if (!el) return;
  if (field.kind === "check") {
    el.checked = value === true || value === "1" || value === 1;
    return;
  }
  if (field.kind === "select") {
    el.value = value;
    el.dataset.canonical = String(value);
    return;
  }
  clearTyped(el);
  if (value === "" || value == null) {
    el.value = "";
    delete el.dataset.canonical;
    el.dataset.invalid = field.optional ? "0" : "1";
    el.dataset.message = LIMIT_POSITIVE;
    return;
  }
  el.dataset.canonical = String(value);
  el.dataset.invalid = "0";
  showValue(el);
}

function applyAreas(areas) {
  const host = document.getElementById("areas");
  if (!host) return;
  host.replaceChildren();
  for (const area of areas) {
    const fragment = document.getElementById("area-template").content.cloneNode(true);
    const node = fragment.querySelector(".area");
    host.append(node);
    const shape = node.querySelector("[data-part='shape']");
    shape.value = area.shape || "rect";
    const map = {
      length: area.length ?? area.lengthFt,
      width: area.width ?? area.widthFt,
      diameter: area.diameter ?? area.diameterFt,
      base: area.base ?? area.baseFt,
      height: area.height ?? area.heightFt,
      area: area.area ?? area.areaFt2,
    };
    for (const [part, value] of Object.entries(map)) {
      const input = node.querySelector(`[data-part='${part}']`);
      if (!input || value == null || value === "") continue;
      input.dataset.canonical = String(value);
      input.dataset.invalid = "0";
    }
    wireArea(node);
  }
  renumber("#areas .area", "Area");
  document.querySelectorAll("#areas [data-canonical]").forEach(showValue);
}

function applyBoxes(boxes) {
  const host = document.getElementById("boxes");
  if (!host) return;
  host.replaceChildren();
  for (const box of boxes) {
    const fragment = document.getElementById("box-template").content.cloneNode(true);
    const node = fragment.querySelector(".repeat");
    host.append(node);
    const length = node.querySelector("[data-part='length']");
    const width = node.querySelector("[data-part='width']");
    const height = node.querySelector("[data-part='height']");
    length.dataset.canonical = String(box.length);
    width.dataset.canonical = String(box.width);
    height.dataset.canonical = String(box.height);
    wireRepeat(node, "box");
  }
  renumber("#boxes .repeat", "Box");
  document.querySelectorAll("#boxes [data-canonical]").forEach(showValue);
}

function applyRows(rows) {
  const host = document.getElementById("rows");
  if (!host) return;
  host.replaceChildren();
  for (const row of rows) {
    const fragment = document.getElementById("row-template").content.cloneNode(true);
    const node = fragment.querySelector(".repeat");
    host.append(node);
    node.querySelectorAll("[data-part]").forEach((input) => {
      const value = row[input.dataset.part];
      if (value == null || value === "") return;
      input.dataset.canonical = String(value);
      input.dataset.invalid = "0";
    });
    wireRepeat(node, "row");
  }
  renumber("#rows .repeat", "Row");
  document.querySelectorAll("#rows [data-canonical]").forEach(showValue);
}

function defaultSnapshot() {
  const areas = (tool.areas?.initial || []).map((area) => ({
    shape: area.shape,
    length: area.lengthFt,
    width: area.widthFt,
    diameter: area.diameterFt,
    base: area.baseFt,
    height: area.heightFt,
    area: area.areaFt2,
  }));
  const boxes = (tool.boxes?.initial || []).map((box) => ({
    length: box.lengthIn != null ? box.lengthIn : box.lengthFt,
    width: box.widthIn != null ? box.widthIn : box.widthFt,
    height: box.heightIn,
  }));
  const rows = (tool.rows?.initial || []).map((row) => (
    tool.rows.mode === "linear"
      ? { count: row.count, length: row.lengthFt }
      : { thickness: row.thicknessIn, width: row.widthIn, length: row.lengthFt, count: row.count }
  ));
  const fields = {};
  for (const field of tool.fields) fields[field.id] = field.value;
  return { areas, boxes, rows, fields, edited: "tons" };
}

function urlSnapshot() {
  const params = new URLSearchParams(location.search);
  const known = ["unit", "a", "b", "r", "edited", "cleared", ...tool.fields.map((field) => field.id)];
  const driven = [...params.keys()].some((key) => known.includes(key));
  if (!driven) return null;
  if (params.get("cleared") === "1") {
    const empty = emptySnapshot();
    if (params.get("unit") === "metric" || params.get("unit") === "us") empty.unit = params.get("unit");
    empty.cleared = true;
    return empty;
  }
  const base = defaultSnapshot();
  if (params.getAll("a").length && tool.areas) {
    base.areas = params.getAll("a").map((item) => {
      const [shape, ...nums] = item.split(",");
      if (shape === "circle") return { shape, diameter: nums[0] };
      if (shape === "triangle") return { shape, base: nums[0], height: nums[1] };
      if (shape === "area") return { shape, area: nums[0] };
      return { shape: "rect", length: nums[0], width: nums[1] };
    });
  }
  if (params.getAll("b").length && tool.boxes) {
    base.boxes = params.getAll("b").map((item) => {
      const [length, width, height] = item.split(",");
      const lengthValue = tool.boxes.lengthKind === "in" ? Number(length) * 12 : length;
      const widthValue = tool.boxes.widthKind === "in" ? Number(width) * 12 : width;
      return { length: lengthValue, width: widthValue, height };
    });
  }
  if (params.getAll("r").length && tool.rows) {
    base.rows = params.getAll("r").map((item) => {
      const nums = item.split(",");
      if (tool.rows.mode === "linear") return { count: nums[0], length: nums[1] };
      return { thickness: nums[0], width: nums[1], length: nums[2], count: nums[3] };
    });
  }
  for (const field of tool.fields) {
    if (!params.has(field.id)) continue;
    const value = params.get(field.id);
    if (field.kind === "check") base.fields[field.id] = value === "1";
    else base.fields[field.id] = value;
  }
  if (params.get("edited") === "yards") base.edited = "yards";
  if (params.get("unit") === "metric" || params.get("unit") === "us") base.unit = params.get("unit");
  return base;
}

function applySnapshot(state) {
  if (state.cleared) {
    cleared = true;
    suppressErrors = true;
  }
  if (state.unit === "metric" || state.unit === "us") unit = state.unit;
  if (state.edited === "yards" || state.edited === "tons") edited = state.edited;
  setPressed();
  refreshUnitTags();
  if (state.areas) applyAreas(state.areas);
  if (state.boxes) applyBoxes(state.boxes);
  if (state.rows) applyRows(state.rows);
  for (const field of tool.fields) {
    if (Object.prototype.hasOwnProperty.call(state.fields || {}, field.id)) {
      applyField(field, state.fields[field.id]);
    }
  }
  const project = document.getElementById("project");
  const name = document.querySelector("label[for='thickness'] .name");
  if (project && name) name.textContent = project.value === "spread" ? "Depth" : "Bed height";
}

function emptySnapshot() {
  const state = defaultSnapshot();
  state.areas = (state.areas.length ? state.areas : [{ shape: "rect" }]).slice(0, 1).map((area) => ({
    shape: area.shape || "rect",
  }));
  state.boxes = state.boxes.slice(0, 1).map(() => ({ length: "", width: "", height: "" }));
  state.rows = state.rows.slice(0, 1).map((row) => Object.fromEntries(Object.keys(row).map((key) => [key, ""])));
  for (const field of tool.fields) {
    if (field.kind === "select") continue;
    if (field.kind === "check") state.fields[field.id] = false;
    else state.fields[field.id] = "";
  }
  state.cleared = true;
  return state;
}

function catalogEntries() {
  const seen = new Set();
  const items = [];
  document.querySelectorAll("[data-tool-name]").forEach((node) => {
    if (node.closest("#search-results")) return;
    const name = node.dataset.toolName;
    if (!name || seen.has(name)) return;
    const link = node.matches("a") ? node : node.querySelector("a");
    if (!link) return;
    seen.add(name);
    items.push({
      name,
      href: link.getAttribute("href"),
      blurb: node.dataset.blurb || "",
      keywords: node.dataset.keywords || "",
    });
  });
  return items;
}

function filterTools(query) {
  const q = query.trim().toLowerCase();
  const matches = catalogEntries().filter((item) => {
    const hay = `${item.name} ${item.keywords} ${item.blurb}`.toLowerCase();
    return !q || hay.includes(q);
  });
  document.querySelectorAll("[data-tool-name]").forEach((node) => {
    if (node.closest("#search-results")) return;
    const hay = `${node.dataset.toolName} ${node.dataset.keywords || ""} ${node.dataset.blurb || ""}`.toLowerCase();
    node.hidden = Boolean(q) && !hay.includes(q);
  });
  document.querySelectorAll("details.group").forEach((group) => {
    const visible = [...group.querySelectorAll("[data-tool-name]")].some((node) => !node.hidden);
    group.hidden = Boolean(q) && !visible;
    if (q && visible) group.open = true;
    if (!q) group.open = false;
  });
  const live = document.getElementById("search-live");
  const list = document.getElementById("search-results");
  const count = document.getElementById("search-count");
  const empty = document.getElementById("search-empty");
  if (live && list && count && empty) {
    live.hidden = !q;
    list.replaceChildren();
    if (!q) {
      count.textContent = "";
      empty.hidden = true;
    } else if (!matches.length) {
      count.textContent = "0 calculators";
      empty.textContent = `No calculators match "${query.trim()}".`;
      empty.hidden = false;
    } else {
      empty.hidden = true;
      count.textContent = `${matches.length} calculator${matches.length === 1 ? "" : "s"}`;
      for (const item of matches) {
        const li = document.createElement("li");
        const anchor = document.createElement("a");
        anchor.href = item.href;
        anchor.textContent = item.name;
        li.append(anchor);
        if (item.blurb) {
          const blurb = document.createElement("span");
          blurb.className = "blurb";
          blurb.textContent = ` ${item.blurb}`;
          li.append(blurb);
        }
        list.append(li);
      }
    }
  }
}

function navItems() {
  return [...document.querySelectorAll("#all-calc-panel [data-nav-name]")].map((link) => ({
    name: link.dataset.navName,
    group: link.dataset.navGroup || "",
    href: link.getAttribute("href"),
    keywords: link.dataset.keywords || "",
    blurb: link.dataset.blurb || "",
    link,
  }));
}

function navScore(item, q) {
  if (!q) return 1;
  const name = item.name.toLowerCase();
  const keywords = `${item.keywords} ${item.blurb}`.toLowerCase();
  const group = item.group.toLowerCase();
  if (name === q || name.startsWith(q)) return 4;
  if (name.includes(q)) return 3;
  if (keywords.includes(q)) return 2;
  if (group.includes(q)) return 1;
  return 0;
}

function matchNav(query) {
  const q = query.trim().toLowerCase();
  return navItems()
    .map((item) => ({ item, score: navScore(item, q) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name))
    .map((entry) => entry.item);
}

function renderSearchDrop(query) {
  const panel = document.getElementById("header-search-panel");
  const list = document.getElementById("header-search-results");
  const empty = document.getElementById("header-search-empty");
  if (!panel || !list || !empty) return [];
  const q = query.trim();
  list.replaceChildren();
  if (!q) {
    panel.hidden = true;
    empty.hidden = true;
    return [];
  }
  const matches = matchNav(q);
  panel.hidden = false;
  empty.hidden = matches.length > 0;
  matches.forEach((item, index) => {
    const li = document.createElement("li");
    const anchor = document.createElement("a");
    anchor.href = item.href;
    anchor.setAttribute("role", "option");
    anchor.dataset.navSelect = "search";
    if (index === 0) anchor.setAttribute("aria-selected", "true");
    anchor.textContent = `${item.name} · ${item.group}`;
    li.append(anchor);
    list.append(li);
  });
  return [...list.querySelectorAll("a")];
}

function filterPanel(query) {
  const q = query.trim().toLowerCase();
  const empty = document.getElementById("panel-search-empty");
  let visible = 0;
  document.querySelectorAll("#all-calc-panel .nav-group").forEach((group) => {
    let groupVisible = 0;
    group.querySelectorAll("[data-nav-name]").forEach((link) => {
      const item = {
        name: link.dataset.navName,
        group: link.dataset.navGroup || "",
        keywords: link.dataset.keywords || "",
        blurb: link.dataset.blurb || "",
      };
      const show = !q || navScore(item, q) > 0;
      link.parentElement.hidden = !show;
      if (show) groupVisible += 1;
    });
    group.hidden = Boolean(q) && groupVisible === 0;
    visible += groupVisible;
  });
  if (empty) empty.hidden = !q || visible > 0;
}

function desktopNav() {
  return window.matchMedia("(min-width: 960px)").matches;
}

function setMenuOpen(open) {
  const toggle = document.querySelector(".all-calc-toggle");
  const panel = document.getElementById("all-calc-panel");
  if (!toggle || !panel) return;
  toggle.setAttribute("aria-expanded", open ? "true" : "false");
  panel.hidden = !open;
  if (open && window.matchMedia("(max-width: 959px)").matches) {
    document.getElementById("panel-search")?.focus();
  }
}

function moveSearchActive(delta) {
  const links = [...document.querySelectorAll("#header-search-results a")];
  if (!links.length) return;
  const current = links.findIndex((link) => link.getAttribute("aria-selected") === "true");
  const next = Math.max(0, Math.min(links.length - 1, (current < 0 ? 0 : current) + delta));
  links.forEach((link, index) => link.setAttribute("aria-selected", index === next ? "true" : "false"));
  links[next].scrollIntoView({ block: "nearest" });
}

function initNav() {
  const toggle = document.querySelector(".all-calc-toggle");
  const panel = document.getElementById("all-calc-panel");
  const headerSearch = document.getElementById("header-search");
  const panelSearch = document.getElementById("panel-search");
  if (toggle && panel) {
    toggle.addEventListener("click", () => {
      setMenuOpen(toggle.getAttribute("aria-expanded") !== "true");
    });
  }
  if (headerSearch) {
    headerSearch.addEventListener("input", () => renderSearchDrop(headerSearch.value));
    headerSearch.addEventListener("focus", () => {
      if (headerSearch.value.trim()) renderSearchDrop(headerSearch.value);
    });
    headerSearch.addEventListener("keydown", (event) => {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        moveSearchActive(1);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        moveSearchActive(-1);
      } else if (event.key === "Enter") {
        const active = document.querySelector("#header-search-results a[aria-selected='true']")
          || document.querySelector("#header-search-results a");
        if (!active) return;
        event.preventDefault();
        track("nav_search_select", { target_tool: active.getAttribute("href") });
        window.location.href = active.href;
      } else if (event.key === "Escape") {
        const drop = document.getElementById("header-search-panel");
        if (drop) drop.hidden = true;
      }
    });
  }
  if (panelSearch) {
    panelSearch.addEventListener("input", () => filterPanel(panelSearch.value));
    panelSearch.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      const first = [...document.querySelectorAll("#all-calc-panel [data-nav-name]")].find((link) => !link.parentElement.hidden);
      if (!first) return;
      event.preventDefault();
      track("nav_search_select", { target_tool: first.getAttribute("href") });
      window.location.href = first.href;
    });
  }
  let swallowMenuClick = false;
  const outsideDesktopMenu = (target) => (
    desktopNav()
    && panel
    && !panel.hidden
    && target
    && !target.closest("#all-calc-panel")
    && !target.closest(".all-calc-toggle")
  );
  const swallowOutsideMenuEvent = (event) => {
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
  };
  document.addEventListener("pointerdown", (event) => {
    swallowMenuClick = false;
    if (!outsideDesktopMenu(event.target)) return;
    if (event.target.closest(".header-search")) {
      setMenuOpen(false);
      return;
    }
    swallowMenuClick = true;
    swallowOutsideMenuEvent(event);
    setMenuOpen(false);
  }, true);
  document.addEventListener("click", (event) => {
    if (swallowMenuClick) {
      swallowMenuClick = false;
      swallowOutsideMenuEvent(event);
      return;
    }
    if (outsideDesktopMenu(event.target) && !event.target.closest(".header-search")) {
      swallowOutsideMenuEvent(event);
      setMenuOpen(false);
      return;
    }
    const searchLink = event.target.closest("#header-search-results a");
    if (searchLink) {
      track("nav_search_select", { target_tool: searchLink.getAttribute("href") });
      return;
    }
    const menuLink = event.target.closest("#all-calc-panel [data-nav-name]");
    if (menuLink) {
      const fromSearch = Boolean(panelSearch && panelSearch.value.trim());
      track(fromSearch ? "nav_search_select" : "nav_menu_select", { target_tool: menuLink.getAttribute("href") });
      return;
    }
    const drop = document.getElementById("header-search-panel");
    if (drop && !event.target.closest(".header-search")) drop.hidden = true;
    if (panel && !panel.hidden && !event.target.closest("#all-calc-panel") && !event.target.closest(".all-calc-toggle")) {
      setMenuOpen(false);
    }
  }, true);
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const drop = document.getElementById("header-search-panel");
    if (drop) drop.hidden = true;
    if (panel && !panel.hidden) setMenuOpen(false);
  });
}

function initChrome() {
  initNav();
  document.querySelectorAll("[data-tool-search]").forEach((input) => {
    input.addEventListener("input", () => filterTools(input.value));
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      const live = [...document.querySelectorAll("#search-results a")].filter((link) => !link.closest("[hidden]"));
      if (live.length === 1) {
        event.preventDefault();
        window.location.href = live[0].href;
      }
    });
  });
  document.addEventListener("focusin", (event) => {
    if (event.target.matches("input, select, textarea")) document.body.classList.add("input-focus");
    placeBar();
  });
  document.addEventListener("focusout", () => {
    document.body.classList.remove("input-focus");
    placeBar();
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", placeBar);
    window.visualViewport.addEventListener("scroll", placeBar);
  }
  const details = document.getElementById("result-details");
  if (details) {
    details.addEventListener("click", (event) => {
      event.preventDefault();
      document.getElementById("results")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }
  const us = document.getElementById("unit-us");
  const metric = document.getElementById("unit-metric");
  if (us && metric && tool) {
    us.addEventListener("click", () => {
      if (tool?.batch1) return;
      if (unit === "us") return;
      unit = "us";
      setPressed();
      refreshUnitTags();
      document.querySelectorAll("[data-canonical]").forEach(showValue);
      refresh();
      track("unit_toggle", { unit: "us" });
    });
    metric.addEventListener("click", () => {
      if (tool?.batch1) return;
      if (unit === "metric") return;
      unit = "metric";
      setPressed();
      refreshUnitTags();
      document.querySelectorAll("[data-canonical]").forEach(showValue);
      refresh();
      track("unit_toggle", { unit: "metric" });
    });
  }
}

function adoptVisibleValues() {
  document.querySelectorAll("input[data-kind]").forEach((input) => {
    if (input.type === "checkbox" || input.dataset.kind === "check" || input.dataset.kind === "select") return;
    if (!input.value.trim()) return;
    const shown = input.dataset.canonical == null || input.dataset.canonical === ""
      ? ""
      : formatCanonical(Number(input.dataset.canonical), input.dataset.kind, unit);
    if (input.value.trim() !== String(shown)) markParse(input);
  });
}

function clearDimensions() {
  const ids = new Set(["length", "width", "height", "perimeter", "span", "run", "wall", "area"]);
  document.querySelectorAll("#areas .area input[data-part], #boxes .repeat input[data-part], #rows .repeat input[data-part]").forEach((input) => {
    if (input.dataset.part === "shape") return;
    input.value = "";
    delete input.dataset.canonical;
    delete input.dataset.typed;
    delete input.dataset.typedUnit;
    input.dataset.invalid = "0";
    input.removeAttribute("aria-invalid");
  });
  for (const field of tool.fields) {
    if (!ids.has(field.id)) continue;
    const el = document.getElementById(field.id);
    if (!el || el.type === "checkbox") continue;
    el.value = "";
    delete el.dataset.canonical;
    delete el.dataset.typed;
    delete el.dataset.typedUnit;
    el.dataset.invalid = "0";
    el.removeAttribute("aria-invalid");
  }
  cleared = false;
  suppressErrors = true;
}

function restoreTyped(saved) {
  if (!saved?.typed) return;
  document.querySelectorAll("#areas .area").forEach((area, index) => {
    const typed = saved.typed.areas?.[index];
    const typedUnits = saved.typedUnits?.areas?.[index];
    const canon = saved.areas?.[index];
    if (!typed || !canon) return;
    for (const [part, text] of Object.entries(typed)) {
      const input = area.querySelector(`[data-part='${part}']`);
      const typedUnit = typedUnits?.[part];
      if (!input || !text || typedUnit !== unit) continue;
      if (String(input.dataset.canonical ?? "") !== String(canon[part] ?? "")) continue;
      input.dataset.typed = text;
      input.dataset.typedUnit = typedUnit;
      input.value = text;
    }
  });
  for (const [id, text] of Object.entries(saved.typed.fields || {})) {
    const input = document.getElementById(id);
    const typedUnit = saved.typedUnits?.fields?.[id];
    if (!input || !text || typedUnit !== unit) continue;
    if (String(input.dataset.canonical ?? "") !== String(saved.fields?.[id] ?? "")) continue;
    input.dataset.typed = text;
    input.dataset.typedUnit = typedUnit;
    input.value = text;
  }
}

function bareShare() {
  const url = `${location.origin}${location.pathname}`;
  shareHref(url, url);
}

function initCalculator() {
  document.querySelectorAll("#areas .area").forEach(wireArea);
  document.querySelectorAll("#boxes .repeat").forEach((row) => wireRepeat(row, "box"));
  document.querySelectorAll("#rows .repeat").forEach((row) => wireRepeat(row, "row"));
  for (const field of tool.fields) {
    const el = document.getElementById(field.id);
    if (el) bindInput(el);
  }
  adoptVisibleValues();
  const urlState = urlSnapshot();
  const saved = storageGet(toolKey(tool.id));
  const savedUnit = storageGet(UNIT_KEY);
  if (urlState) applySnapshot(urlState);
  else if (saved) applySnapshot(saved);
  else if (savedUnit === "metric" || savedUnit === "us") {
    unit = savedUnit;
    setPressed();
    refreshUnitTags();
    document.querySelectorAll("[data-canonical]").forEach(showValue);
  }
  restoreTyped(saved);
  const project = document.getElementById("project");
  if (project) {
    project.addEventListener("change", () => {
      const name = document.querySelector("label[for='thickness'] .name");
      if (name) name.textContent = project.value === "spread" ? "Depth" : "Bed height";
    });
  }
  const addArea = document.getElementById("add-area");
  if (addArea) {
    addArea.addEventListener("click", () => {
      if (document.querySelectorAll("#areas .area").length >= 20) {
        updateCaps();
        return;
      }
      withBusy(addArea, "Adding…", () => {
        addFromTemplate("area-template", "areas", wireArea, "Area");
      });
    });
  }
  const addBox = document.getElementById("add-box");
  if (addBox) {
    addBox.addEventListener("click", () => {
      if (document.querySelectorAll("#boxes .repeat").length >= 20) {
        updateCaps();
        return;
      }
      withBusy(addBox, "Adding…", () => {
        addFromTemplate("box-template", "boxes", (node) => wireRepeat(node, "box"), "Box");
      });
    });
  }
  const addRow = document.getElementById("add-row");
  if (addRow) {
    addRow.addEventListener("click", () => {
      if (document.querySelectorAll("#rows .repeat").length >= 20) {
        updateCaps();
        return;
      }
      withBusy(addRow, "Adding…", () => {
        addFromTemplate("row-template", "rows", (node) => wireRepeat(node, "row"), "Row");
      });
    });
  }
  const clear = document.getElementById("clear");
  if (clear) {
    clear.addEventListener("click", () => withBusy(clear, "Clearing…", () => {
      clearDimensions();
      refresh();
    }));
  }
  const reset = document.getElementById("reset");
  if (reset) {
    reset.addEventListener("click", () => withBusy(reset, "Resetting…", () => {
      const active = document.activeElement;
      if (active && typeof active.blur === "function" && active.closest("#calculator")) active.blur();
      cleared = false;
      suppressErrors = false;
      storageRemove(toolKey(tool.id));
      applySnapshot(defaultSnapshot());
      document.querySelectorAll("#calculator input[data-kind], #calculator select[data-kind]").forEach((input) => {
        if (input.dataset.kind === "select" || input.dataset.kind === "check") return;
        clearTyped(input);
        showValue(input);
      });
      refresh();
    }));
  }
  const copyResult = document.getElementById("copy-result");
  if (copyResult) {
    copyResult.addEventListener("click", () => {
      if (!lastSummary) {
        showActionNote(document.getElementById("result-list")?.textContent?.includes(EMPTY_RESULT)
          ? ""
          : "Fix the red field first.");
        bareShare();
        return;
      }
      withBusy(copyResult, "Copying…", async () => {
        await copyText(lastSummary);
        track("copy_summary");
      });
    });
  }
  const copyLink = document.getElementById("copy-link");
  if (copyLink) {
    copyLink.addEventListener("click", () => withBusy(copyLink, "Copying…", async () => {
      await copyText(pageUrl());
      track("copy_link");
    }));
  }
  const copyTool = document.getElementById("copy-tool");
  if (copyTool) {
    copyTool.addEventListener("click", () => withBusy(copyTool, "Copying…", async () => {
      await copyText(`${location.origin}${location.pathname}`);
      track("share_tool");
    }));
  }
  const printButton = document.getElementById("print-page");
  if (printButton) {
    printButton.addEventListener("click", () => withBusy(printButton, "Printing…", () => {
      track("print_result");
      window.print();
    }));
  }
  ["share-pinterest", "share-facebook", "share-reddit"].forEach((id) => {
    const link = document.getElementById(id);
    if (link) link.addEventListener("click", () => track("share_tool"));
  });
  const nativeShare = document.getElementById("native-share");
  if (nativeShare) {
    if (navigator.share) {
      nativeShare.hidden = false;
      nativeShare.addEventListener("click", () => withBusy(nativeShare, "Sharing…", async () => {
        if (!lastSummary) {
          showActionNote("Fix the red field first.");
          bareShare();
          return;
        }
        try {
          await navigator.share({ title: tool.title, text: lastSummary, url: pageUrl() });
          track("share_tool");
        } catch (error) {
          if (error && error.name === "AbortError") return;
          throw error;
        }
      }));
    } else {
      nativeShare.hidden = true;
    }
  }
  refresh();
}

async function copyText(text) {
  try {
    if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error("copy");
    await navigator.clipboard.writeText(text);
    showActionNote("Copied", 4000);
  } catch {
    showCopyFallback(text);
  }
}

initChrome();
if (tool?.batch1) initBatch1(tool);
else if (tool) initCalculator();
