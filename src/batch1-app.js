import { evaluate } from "./calculate.js";
import { defaultFrames } from "./batch1.js";
import {
  IN_TO_CM,
  fieldText,
  formatCanonical,
  formatTrim,
  parseCanonical,
  parseLength,
  storeNumber,
  unitLabel,
} from "./engines.js";

const UNIT_KEY = "home-diy:v1:unit";

export function initBatch1(tool) {
  let unit = "us";
  try {
    const saved = JSON.parse(localStorage.getItem(UNIT_KEY) || "null");
    if (saved === "metric" || saved === "us") unit = saved;
  } catch {
    /* private mode */
  }
  let lastSummary = "";
  let exportReady = false;
  let lastExportSvg = "";
  let heldPitch = null;
  let holdExactPitch = false;
  const toolKey = `home-diy:v1:${tool.id}`;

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
      /* private mode */
    }
  }
  function track(name, extra) {
    if (typeof window.diyTrack === "function") window.diyTrack(name, extra);
  }

  function setPressed() {
    document.getElementById("unit-us")?.setAttribute("aria-pressed", unit === "us" ? "true" : "false");
    document.getElementById("unit-metric")?.setAttribute("aria-pressed", unit === "metric" ? "true" : "false");
  }

  function refreshUnitTags() {
    document.querySelectorAll("[data-unit-kind]").forEach((node) => {
      const label = unitLabel(node.dataset.unitKind, unit);
      node.textContent = label ? `(${label})` : "";
    });
    const riseUnit = document.getElementById("rise-unit");
    const runUnit = document.getElementById("run-unit");
    const shared = document.getElementById("run-shared-unit");
    if (riseUnit) {
      const opts = [["ft", "ft"], ["in", "in"], ["mm", "mm"], ["cm", "cm"], ["m", "m"]];
      [riseUnit, runUnit, shared].forEach((select) => {
        if (!select) return;
        const current = select.value || (unit === "metric" ? "m" : "ft");
        if (select.options.length !== opts.length) {
          select.innerHTML = opts.map(([value, label]) => `<option value="${value}">${label}</option>`).join("");
        }
        select.value = [...select.options].some((option) => option.value === current) ? current : (unit === "metric" ? "m" : "ft");
      });
    }
  }

  function pickedUnit(input) {
    if (!input) return unit === "metric" ? "m" : "ft";
    const select = document.getElementById(input.id === "rise" ? "rise-unit" : input.id === "run" ? "run-unit" : "run-shared-unit");
    return select?.value || (unit === "metric" ? "m" : "ft");
  }

  function feetFromPicked(text, picked) {
    const parsed = parseLength(text, picked || "ft");
    if (!parsed.ok) return parsed;
    return { ok: true, value: storeNumber(parsed.feet) };
  }

  function labelFromPicked(input) {
    if (!input || !input.value.trim()) return "";
    return `${input.value.trim()} ${pickedUnit(input)}`;
  }

  function labelFeetInUnit(feet, picked) {
    const shown = picked === "in" ? feet * 12
      : picked === "mm" ? feet * 304.8
      : picked === "cm" ? feet * 30.48
      : picked === "m" ? feet * 0.3048
      : feet;
    return `${formatTrim(shown, 3)} ${picked}`;
  }

  function recalculatedRiseFt(mode, runFt) {
    if (!(runFt > 0)) return null;
    if (mode === "angle") {
      const angle = num("angle");
      if (angle == null || angle < 0 || angle >= 90) return null;
      return Math.tan(angle * Math.PI / 180) * runFt;
    }
    if (mode === "percent") {
      const percent = num("percent");
      if (percent == null || percent < 0) return null;
      return (percent / 100) * runFt;
    }
    if (mode === "ratio") {
      const ratioRise = num("ratioRise");
      const ratioRun = num("ratioRun");
      if (ratioRise == null || !(ratioRun > 0)) return null;
      return (ratioRise / ratioRun) * runFt;
    }
    return null;
  }

  function showValue(input) {
    if (!input || input.dataset.kind === "select" || input.type === "checkbox") return;
    if (input.dataset.canonical == null || input.dataset.canonical === "") {
      input.value = "";
      return;
    }
    if (input.id === "rise" || input.id === "run" || input.id === "run-shared") {
      const picked = pickedUnit(input);
      if (input.dataset.typed && input.dataset.typedUnit === picked) {
        input.value = input.dataset.typed;
        return;
      }
      const feet = Number(input.dataset.canonical);
      const shown = picked === "in" ? feet * 12
        : picked === "mm" ? feet * 304.8
        : picked === "cm" ? feet * 30.48
        : picked === "m" ? feet * 0.3048
        : feet;
      input.value = String(storeNumber(shown));
      return;
    }
    input.value = fieldText(input.dataset.typed, input.dataset.typedUnit, unit, input.dataset.canonical, input.dataset.kind);
  }

  function markParse(input) {
    if (!input || input.type === "checkbox" || input.dataset.kind === "select") return;
    const text = input.value.trim();
    const field = input.closest(".field") || input.closest("label");
    const error = field ? field.querySelector(".field-error") : null;
    if (!text) {
      delete input.dataset.canonical;
      input.dataset.invalid = input.dataset.allowZero === "1" ? "0" : "1";
      input.dataset.message = "Enter a number.";
      return;
    }
    let kind = input.dataset.kind;
    let parseUnit = unit;
    let parsed;
    if (input.id === "rise" || input.id === "run" || input.id === "run-shared") {
      parsed = feetFromPicked(text, pickedUnit(input));
    } else {
      parsed = parseCanonical(text, kind, parseUnit);
    }
    if (!parsed.ok) {
      input.dataset.invalid = "1";
      delete input.dataset.canonical;
      input.dataset.message = "Use a number such as 12, 12 ft 6 in, or 3.8 m.";
      return;
    }
    input.dataset.invalid = "0";
    input.dataset.canonical = String(storeNumber(parsed.value));
    input.dataset.typed = text;
    input.dataset.typedUnit = (input.id === "rise" || input.id === "run" || input.id === "run-shared") ? pickedUnit(input) : unit;
    if (error) error.textContent = "";
  }

  function num(id) {
    const el = document.getElementById(id);
    if (!el) return null;
    if (el.dataset.invalid === "1" || el.dataset.canonical == null || el.dataset.canonical === "") return null;
    return Number(el.dataset.canonical);
  }

  function readInput() {
    const input = { unit };
    if (tool.id === "asphalt") {
      input.areas = [...document.querySelectorAll("#areas .area")].map((area) => ({
        lengthFt: Number(area.querySelector("[data-part='length']").dataset.canonical),
        widthFt: Number(area.querySelector("[data-part='width']").dataset.canonical),
      }));
      input.thicknessIn = num("thickness");
      input.densityLbFt3 = num("density");
      input.wastePct = num("waste") ?? 0;
    }
    if (tool.id === "roof-pitch") {
      input.mode = document.getElementById("mode").value;
      input.useSpan = document.getElementById("use-span").checked;
      input.spanFt = num("span");
      input.riseFt = num("rise");
      input.runFt = input.mode === "rise-run" ? num("run") : num("run-shared");
      input.angleDeg = num("angle");
      input.percentGrade = num("percent");
      input.ratioRise = num("ratioRise");
      input.ratioRun = num("ratioRun");
      const riseEl = document.getElementById("rise");
      const runEl = input.mode === "rise-run" ? document.getElementById("run") : document.getElementById("run-shared");
      input.riseLabel = labelFromPicked(riseEl);
      input.runLabel = labelFromPicked(runEl);
      if (holdExactPitch && heldPitch && input.mode !== "rise-run") {
        input.mode = "rise-run";
        input.riseFt = heldPitch.riseFt;
        input.runFt = heldPitch.runFt;
        input.riseLabel = heldPitch.riseLabel;
        input.runLabel = heldPitch.runLabel;
      } else if (input.mode !== "rise-run") {
        const riseFt = recalculatedRiseFt(input.mode, input.runFt);
        if (riseFt != null) input.riseLabel = labelFeetInUnit(riseFt, pickedUnit(runEl));
      }
    }
    if (tool.id === "concrete-block") {
      input.lengthFt = num("length");
      input.heightFt = num("height");
      input.blockLIn = num("blockL");
      input.blockHIn = num("blockH");
      input.wastePct = num("waste") ?? 0;
      input.openings = [...document.querySelectorAll("#openings .repeat")].map((row) => ({
        widthFt: Number(row.querySelector("[data-part='width']").dataset.canonical),
        heightFt: Number(row.querySelector("[data-part='height']").dataset.canonical),
      }));
    }
    if (tool.id === "gallery-wall") {
      input.wallWIn = num("wallW");
      input.wallHIn = num("wallH");
      input.cols = num("cols");
      input.rows = num("rows");
      input.gapIn = num("gap") ?? 0;
      input.centerIn = num("center");
      input.dropIn = num("drop") ?? 0;
      const frames = [...document.querySelectorAll("#frames .repeat")].map((row, index) => ({
        w: Number(row.querySelector("[data-part='w']").dataset.canonical),
        h: Number(row.querySelector("[data-part='h']").dataset.canonical),
        x: row.dataset.x ? Number(row.dataset.x) : undefined,
        top: row.dataset.top ? Number(row.dataset.top) : undefined,
        col: index % (num("cols") || 1),
        row: Math.floor(index / (num("cols") || 1)),
      }));
      input.frames = frames.length ? frames : defaultFrames(input.cols || 3, input.rows || 2, num("frameW") || 16, num("frameH") || 20);
    }
    if (tool.id === "pond-volume") {
      input.ponds = [...document.querySelectorAll("#ponds .pond")].map((pond) => {
        const shape = pond.querySelector("[data-part='shape']").value;
        const readingsMode = pond.querySelector("[data-part='readings-mode']").checked;
        return {
          shape,
          lengthFt: Number(pond.querySelector("[data-part='length']")?.dataset.canonical),
          widthFt: Number(pond.querySelector("[data-part='width']")?.dataset.canonical),
          diameterFt: Number(pond.querySelector("[data-part='diameter']")?.dataset.canonical),
          majorFt: Number(pond.querySelector("[data-part='major']")?.dataset.canonical),
          minorFt: Number(pond.querySelector("[data-part='minor']")?.dataset.canonical),
          depthMode: readingsMode ? "readings" : "direct",
          depthFt: Number(pond.querySelector("[data-part='depth']")?.dataset.canonical),
          readings: [...pond.querySelectorAll("[data-part='reading']")].map((el) => Number(el.dataset.canonical)).filter((value) => Number.isFinite(value)),
        };
      });
    }
    if (tool.id === "stud") {
      input.lengthFt = num("length");
      input.heightFt = num("height");
      input.spacingIn = Number(document.getElementById("spacing").value);
      input.extraStuds = num("extra") ?? 0;
      input.plateLayers = num("plates");
      input.boardFt = num("boardL");
      input.wastePct = num("waste") ?? 0;
    }
    if (tool.id === "cutting-list") {
      input.sheetWIn = num("sheetW");
      input.sheetHIn = num("sheetH");
      input.kerfIn = num("kerf") ?? 0;
      input.trimIn = num("trim") ?? 0;
      input.rotate = document.getElementById("rotate").checked;
      input.parts = [...document.querySelectorAll("#parts .repeat")].map((row) => ({
        w: Number(row.querySelector("[data-part='w']").dataset.canonical),
        h: Number(row.querySelector("[data-part='h']").dataset.canonical),
        count: Number(row.querySelector("[data-part='count']").dataset.canonical),
      }));
    }
    if (tool.id === "potting-mix") {
      input.groups = [...document.querySelectorAll("#pots .pot")].map((pot) => ({
        shape: pot.querySelector("[data-part='shape']").value,
        lengthIn: Number(pot.querySelector("[data-part='length']")?.dataset.canonical),
        widthIn: Number(pot.querySelector("[data-part='width']")?.dataset.canonical),
        diameterIn: Number(pot.querySelector("[data-part='diameter']")?.dataset.canonical),
        topDiameterIn: Number(pot.querySelector("[data-part='top']")?.dataset.canonical),
        bottomDiameterIn: Number(pot.querySelector("[data-part='bottom']")?.dataset.canonical),
        depthIn: Number(pot.querySelector("[data-part='depth']")?.dataset.canonical),
        qty: Number(pot.querySelector("[data-part='qty']")?.dataset.canonical),
      }));
      input.existingCuIn = num("existing") ?? 0;
      input.bagFt3 = num("bag");
      input.wastePct = num("waste") ?? 0;
      input.mix = [...document.querySelectorAll("#mix .repeat")].map((row) => ({
        name: row.querySelector("[data-part='name']").value,
        ratio: Number(row.querySelector("[data-part='ratio']").dataset.canonical),
        on: row.querySelector("[data-part='on']").checked,
      }));
    }
    return input;
  }

  function showErrors(errors) {
    document.querySelectorAll(".field-error").forEach((node) => { node.textContent = ""; });
    document.querySelectorAll(".is-error").forEach((node) => node.classList.remove("is-error"));
    const list = document.getElementById("result-list");
    list.replaceChildren();
    document.querySelectorAll("#results .diagram-scroll").forEach((node) => { node.hidden = true; });
    const stage = document.getElementById("gallery-stage");
    if (stage) stage.replaceChildren();
    for (const error of errors) {
      const field = error.field ? document.getElementById(error.field) : null;
      const wrap = field?.closest(".field") || field?.closest("label");
      if (wrap) {
        wrap.classList.add("is-error");
        const slot = wrap.querySelector(".field-error");
        if (slot) slot.textContent = error.message;
      } else {
        const item = document.createElement("p");
        item.className = "error";
        item.textContent = error.message;
        list.append(item);
      }
    }
    document.getElementById("formula").textContent = "";
    setExportReady(false);
  }

  function showResult(result) {
    const list = document.getElementById("result-list");
    list.replaceChildren();
    for (const line of result.lines) {
      const article = document.createElement("article");
      article.className = line.emphasis ? "stat emphasis" : "stat";
      const value = document.createElement("p");
      value.className = "stat-value";
      value.textContent = line.value;
      const label = document.createElement("p");
      label.className = "stat-label";
      label.textContent = line.label;
      article.append(value, label);
      list.append(article);
    }
    document.getElementById("formula").textContent = result.formula || "";
    const stage = document.getElementById("gallery-stage");
    if (stage && result.diagram) stage.innerHTML = result.diagram;
    const results = document.getElementById("results");
    results.querySelectorAll(".diagram-scroll").forEach((node) => {
      if (!node.classList.contains("live")) node.hidden = true;
    });
    results.querySelectorAll(".diagram-scroll.live").forEach((node) => node.remove());
    if (result.diagram && tool.id === "roof-pitch") {
      const wrap = document.createElement("div");
      wrap.className = "diagram-scroll live";
      wrap.innerHTML = result.diagram;
      list.before(wrap);
    }
    if (result.diagrams) {
      result.diagrams.forEach((svg) => {
        const wrap = document.createElement("div");
        wrap.className = "diagram-scroll live";
        wrap.innerHTML = svg;
        list.before(wrap);
      });
    }
    const table = document.getElementById("layout-table");
    if (table) {
      table.replaceChildren();
      if (result.positions) {
        const show = (inches) => unit === "metric" ? `${formatTrim(inches * IN_TO_CM, 2)} cm` : `${formatTrim(inches, 2)} in`;
        const rows = result.positions.map((frame, index) => `<tr><td>${index + 1}</td><td>${show(frame.x)}</td><td>${show(frame.top)}</td><td>${show(frame.w)}</td><td>${show(frame.h)}</td><td>${show(frame.nail)}</td></tr>`).join("");
        table.innerHTML = `<div class="table-scroll"><table><thead><tr><th>Frame</th><th>Left</th><th>Top</th><th>Width</th><th>Height</th><th>Nail</th></tr></thead><tbody>${rows}</tbody></table></div>`;
      }
    }
    lastSummary = [tool.name, result.summary, result.formula, `${location.origin}${location.pathname}`].join("\n");
    lastExportSvg = result.exportDiagram || result.diagram || "";
    setExportReady(!result.blocked);
  }

  function setExportReady(ready) {
    exportReady = Boolean(ready);
    ["download-csv", "download-png", "copy-result"].forEach((id) => {
      const button = document.getElementById(id);
      if (button) button.disabled = !exportReady;
    });
  }

  function refresh() {
    setPressed();
    refreshUnitTags();
    const invalid = [...document.querySelectorAll("#calculator [data-invalid='1']")];
    if (invalid.length) {
      showErrors(invalid.map((input) => ({ field: input.id, message: input.dataset.message || "Check this field." })));
      lastSummary = "";
      return;
    }
    const result = evaluate(tool.id, readInput());
    if (!result.ok) {
      showErrors(result.errors);
      lastSummary = "";
      return;
    }
    showResult(result);
    if (tool.id === "roof-pitch" && result.pitch) {
      heldPitch = {
        riseFt: result.pitch.riseFt,
        runFt: result.pitch.runFt,
        riseLabel: result.lines.find((line) => line.label === "Rise")?.value || "",
        runLabel: result.lines.find((line) => line.label === "Run")?.value || "",
      };
    }
    const bare = `${location.origin}${location.pathname}`;
    const pin = document.getElementById("share-pinterest");
    const facebook = document.getElementById("share-facebook");
    const reddit = document.getElementById("share-reddit");
    const image = document.querySelector('meta[property="og:image"]')?.content || "";
    if (pin) pin.href = `https://www.pinterest.com/pin/create/button/?url=${encodeURIComponent(bare)}&media=${encodeURIComponent(image)}&description=${encodeURIComponent(tool.description || tool.name)}`;
    if (facebook) facebook.href = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(bare)}`;
    if (reddit) reddit.href = `https://www.reddit.com/submit?url=${encodeURIComponent(bare)}&title=${encodeURIComponent(tool.title)}`;
    storageSet(toolKey, { unit });
    storageSet(UNIT_KEY, unit);
    track("calculate_materials");
  }

  function bind(root = document) {
    root.querySelectorAll("#calculator input, #calculator select").forEach((input) => {
      if (input.dataset.bound === "1") return;
      input.dataset.bound = "1";
      const eventName = input.tagName === "SELECT" || input.type === "checkbox" ? "change" : "input";
      input.addEventListener(eventName, () => {
        if (input.id === "rise-unit" || input.id === "run-unit" || input.id === "run-shared-unit") {
          const target = document.getElementById(input.id === "rise-unit" ? "rise" : input.id === "run-unit" ? "run" : "run-shared");
          if (target) {
            delete target.dataset.typed;
            markParse(target);
          }
          holdExactPitch = false;
        } else if (input.type !== "checkbox" && input.tagName !== "SELECT") {
          markParse(input);
          if (["rise", "run", "run-shared", "angle", "percent", "ratioRise", "ratioRun", "span"].includes(input.id)) holdExactPitch = false;
        }
        if (tool.id === "gallery-wall" && (input.id === "frameW" || input.id === "frameH")) syncGalleryFrames();
        refresh();
      });
    });
  }

  function loadExample() {
    window.location.href = location.pathname;
  }

  document.getElementById("unit-us")?.addEventListener("click", () => {
    unit = "us";
    ["rise-unit", "run-unit", "run-shared-unit"].forEach((id) => {
      const select = document.getElementById(id);
      if (select) select.value = "ft";
    });
    refreshUnitTags();
    document.querySelectorAll("#calculator input[data-canonical]").forEach((input) => {
      delete input.dataset.typed;
      delete input.dataset.typedUnit;
      showValue(input);
    });
    refresh();
    track("switch_units", { unit: "us" });
  });
  document.getElementById("unit-metric")?.addEventListener("click", () => {
    unit = "metric";
    ["rise-unit", "run-unit", "run-shared-unit"].forEach((id) => {
      const select = document.getElementById(id);
      if (select) select.value = "m";
    });
    refreshUnitTags();
    document.querySelectorAll("#calculator input[data-canonical]").forEach((input) => {
      delete input.dataset.typed;
      delete input.dataset.typedUnit;
      showValue(input);
    });
    refresh();
    track("switch_units", { unit: "metric" });
  });

  document.querySelectorAll("[data-mode]").forEach((button) => {
    button.addEventListener("click", () => {
      if (heldPitch) holdExactPitch = true;
      document.getElementById("mode").value = button.dataset.mode;
      document.querySelectorAll("[data-mode]").forEach((chip) => chip.setAttribute("aria-pressed", chip === button ? "true" : "false"));
      document.querySelectorAll("[data-mode-fields]").forEach((block) => {
        block.hidden = !block.dataset.modeFields.split(" ").includes(button.dataset.mode);
      });
      if (heldPitch && button.dataset.mode === "angle") {
        const angle = document.getElementById("angle");
        const degrees = Math.atan(heldPitch.riseFt / heldPitch.runFt) * (180 / Math.PI);
        angle.dataset.canonical = String(storeNumber(degrees));
        angle.dataset.invalid = "0";
        angle.value = formatCanonical(degrees, "deg", unit) || degrees.toFixed(2);
      }
      refresh();
    });
  });
  document.getElementById("use-span")?.addEventListener("change", () => {
    document.getElementById("span-wrap").hidden = !document.getElementById("use-span").checked;
    refresh();
  });
  document.getElementById("waste-10")?.addEventListener("click", () => {
    const waste = document.getElementById("waste");
    waste.value = "10";
    markParse(waste);
    refresh();
  });
  document.getElementById("load-example")?.addEventListener("click", () => {
    track("load_example");
    loadExample();
  });
  document.getElementById("reset")?.addEventListener("click", () => {
    track("reset_defaults");
    try { localStorage.removeItem(toolKey); } catch { /* ignore */ }
    loadExample();
  });
  document.getElementById("clear")?.addEventListener("click", () => {
    document.querySelectorAll("#calculator input[data-kind]").forEach((input) => {
      if (input.type === "checkbox") return;
      input.value = "";
      delete input.dataset.canonical;
      delete input.dataset.typed;
      delete input.dataset.typedUnit;
      input.dataset.invalid = "0";
      input.removeAttribute("aria-invalid");
    });
    document.querySelectorAll(".field-error").forEach((node) => { node.textContent = ""; });
    document.querySelectorAll(".is-error").forEach((node) => node.classList.remove("is-error"));
    document.getElementById("result-list").textContent = "Enter your measurements to see the result.";
    document.getElementById("formula").textContent = "";
    document.querySelectorAll("#results .diagram-scroll").forEach((node) => { node.hidden = true; });
    const note = document.getElementById("action-note");
    if (note) note.textContent = "";
    lastSummary = "";
    holdExactPitch = false;
    setExportReady(false);
  });
  document.getElementById("copy-result")?.addEventListener("click", async () => {
    if (!exportReady || !lastSummary || document.getElementById("copy-result").disabled) return;
    try {
      await navigator.clipboard.writeText(lastSummary);
      document.getElementById("action-note").textContent = "Copied";
    } catch {
      document.getElementById("action-note").textContent = "Press Ctrl+C / long-press to copy";
    }
    track("copy_shopping_list");
    track("copy_result");
  });
  document.getElementById("copy-tool")?.addEventListener("click", async () => {
    const url = `${location.origin}${location.pathname}`;
    try {
      await navigator.clipboard.writeText(url);
      document.getElementById("action-note").textContent = "Copied";
    } catch {
      document.getElementById("action-note").textContent = url;
    }
    track("copy_tool_url");
  });
  document.getElementById("print-page")?.addEventListener("click", () => {
    track("print_result");
    window.print();
  });
  const nativeShare = document.getElementById("native-share");
  if (nativeShare) {
    if (navigator.share) {
      nativeShare.hidden = false;
      nativeShare.addEventListener("click", async () => {
        if (!lastSummary) return;
        try {
          await navigator.share({ title: tool.title, text: lastSummary, url: `${location.origin}${location.pathname}?unit=${unit}` });
          track("share_tool");
        } catch (error) {
          if (error && error.name === "AbortError") return;
        }
      });
    } else nativeShare.hidden = true;
  }
  ["share-pinterest", "share-facebook", "share-reddit"].forEach((id) => {
    document.getElementById(id)?.addEventListener("click", () => track("share_tool"));
  });

  function downloadBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    URL.revokeObjectURL(url);
  }

  document.getElementById("download-csv")?.addEventListener("click", () => {
    if (!exportReady || !lastSummary) return;
    const csv = lastSummary.replace(/\n/g, ",");
    downloadBlob(new Blob([csv], { type: "text/csv" }), `${tool.id}.csv`);
  });
  document.getElementById("download-png")?.addEventListener("click", () => {
    if (!exportReady) return;
    const svg = lastExportSvg
      ? new DOMParser().parseFromString(lastExportSvg, "image/svg+xml").documentElement
      : document.querySelector("#gallery-stage svg, #results svg.live, #results .diagram-scroll:not([hidden]) svg");
    if (!svg) return;
    if (!svg.getAttribute("xmlns")) svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    const view = (svg.getAttribute("viewBox") || "0 0 420 270").split(/\s+/).map(Number);
    const width = Math.max(1, view[2] || 420);
    const height = Math.max(1, view[3] || 270);
    const xml = new XMLSerializer().serializeToString(svg);
    const image = new Image();
    const blob = new Blob([xml], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(width * 2);
      canvas.height = Math.round(height * 2);
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#f6f1e8";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((png) => {
        if (png) downloadBlob(png, `${tool.id}.png`);
        URL.revokeObjectURL(url);
      });
    };
    image.src = url;
  });

  document.getElementById("add-area")?.addEventListener("click", () => {
    const host = document.getElementById("areas");
    if (host.querySelectorAll(".area").length >= 20) return;
    const node = host.querySelector(".area").cloneNode(true);
    node.querySelectorAll("input[data-kind]").forEach((input) => {
      input.value = "";
      delete input.dataset.canonical;
      delete input.dataset.bound;
    });
    host.append(node);
    bind(node);
    refresh();
  });
  document.getElementById("add-opening")?.addEventListener("click", () => {
    const host = document.getElementById("openings");
    const node = host.querySelector(".repeat").cloneNode(true);
    node.querySelectorAll("input[data-kind]").forEach((input) => {
      input.value = "";
      delete input.dataset.canonical;
      delete input.dataset.bound;
    });
    host.append(node);
    bind(node);
  });
  document.getElementById("add-part")?.addEventListener("click", () => {
    const host = document.getElementById("parts");
    if (host.querySelectorAll(".repeat").length >= 50) return;
    const node = host.querySelector(".repeat").cloneNode(true);
    node.querySelectorAll("input[data-kind]").forEach((input) => {
      input.value = "";
      delete input.dataset.canonical;
      delete input.dataset.bound;
    });
    host.append(node);
    bind(node);
  });
  document.getElementById("add-pond")?.addEventListener("click", () => {
    const host = document.getElementById("ponds");
    if (host.querySelectorAll(".pond").length >= 20) return;
    const node = host.querySelector(".pond").cloneNode(true);
    node.querySelectorAll("input[data-kind]").forEach((input) => {
      input.value = "";
      delete input.dataset.canonical;
      delete input.dataset.bound;
    });
    host.append(node);
    bind(node);
    wirePond(node);
  });
  document.getElementById("add-pot")?.addEventListener("click", () => {
    const host = document.getElementById("pots");
    if (host.querySelectorAll(".pot").length >= 10) return;
    const node = host.querySelector(".pot").cloneNode(true);
    node.querySelectorAll("input[data-kind]").forEach((input) => {
      input.value = "";
      delete input.dataset.canonical;
      delete input.dataset.bound;
    });
    host.append(node);
    bind(node);
    wirePot(node);
  });
  document.getElementById("add-frame")?.addEventListener("click", () => {
    track("adjust_layout");
    addFrame();
  });

  function addFrame(andRefresh = true) {
    const host = document.getElementById("frames");
    if (!host || host.querySelectorAll(".repeat").length >= 20) return;
    const index = host.querySelectorAll(".repeat").length;
    const width = document.getElementById("frameW")?.dataset.canonical || "16";
    const height = document.getElementById("frameH")?.dataset.canonical || "20";
    const fieldset = document.createElement("fieldset");
    fieldset.className = "repeat";
    fieldset.innerHTML = `<legend>Frame ${index + 1}</legend>
      <label class="field"><span class="name">Width <span class="unit-tag" data-unit-kind="in">(in)</span></span><input data-part="w" data-kind="in" data-canonical="${width}" value="${width}"><span class="field-error"></span></label>
      <label class="field"><span class="name">Height <span class="unit-tag" data-unit-kind="in">(in)</span></span><input data-part="h" data-kind="in" data-canonical="${height}" value="${height}"><span class="field-error"></span></label>`;
    host.append(fieldset);
    bind(fieldset);
    if (unit === "metric") fieldset.querySelectorAll("input[data-canonical]").forEach(showValue);
    if (andRefresh) refresh();
  }

  function syncGalleryFrames() {
    const width = num("frameW");
    const height = num("frameH");
    if (!(width > 0) || !(height > 0)) return;
    document.querySelectorAll("#frames .repeat").forEach((row) => {
      const w = row.querySelector("[data-part='w']");
      const h = row.querySelector("[data-part='h']");
      w.dataset.canonical = String(width);
      h.dataset.canonical = String(height);
      w.dataset.invalid = "0";
      h.dataset.invalid = "0";
      delete w.dataset.typed;
      delete h.dataset.typed;
      showValue(w);
      showValue(h);
      delete row.dataset.x;
      delete row.dataset.top;
    });
  }

  function syncGalleryGrid() {
    if (tool.id !== "gallery-wall") return;
    const cols = num("cols");
    const rows = num("rows");
    if (!cols || !rows || cols * rows > 20) return;
    const host = document.getElementById("frames");
    const count = Math.round(cols * rows);
    while (host.querySelectorAll(".repeat").length > count) host.querySelector(".repeat:last-child").remove();
    while (host.querySelectorAll(".repeat").length < count) addFrame(false);
    host.querySelectorAll(".repeat").forEach((row) => {
      delete row.dataset.x;
      delete row.dataset.top;
    });
  }

  function wirePond(pond) {
    pond.querySelectorAll("[data-pond-shape]").forEach((button) => {
      button.addEventListener("click", () => {
        pond.querySelector("[data-part='shape']").value = button.dataset.pondShape;
        pond.dataset.shape = button.dataset.pondShape;
        pond.querySelectorAll("[data-pond-shape]").forEach((chip) => chip.setAttribute("aria-pressed", chip === button ? "true" : "false"));
        pond.querySelector(".pond-rect").hidden = button.dataset.pondShape !== "rect";
        pond.querySelector(".pond-circle").hidden = button.dataset.pondShape !== "circle";
        pond.querySelector(".pond-oval").hidden = button.dataset.pondShape !== "oval";
        refresh();
      });
    });
    pond.querySelector("[data-part='readings-mode']")?.addEventListener("change", (event) => {
      pond.querySelector(".pond-readings").hidden = !event.target.checked;
      pond.querySelector(".pond-depth").hidden = event.target.checked;
      refresh();
    });
    pond.querySelector(".add-reading")?.addEventListener("click", () => {
      const host = pond.querySelector(".pond-readings");
      if (host.querySelectorAll("[data-part='reading']").length >= 5) return;
      const label = document.createElement("label");
      label.className = "field";
      label.innerHTML = `<span class="name">Depth reading</span><input data-part="reading" data-kind="ft" inputmode="decimal"><span class="field-error"></span>`;
      host.append(label);
      bind(label);
    });
  }

  function wirePot(pot) {
    pot.querySelectorAll("[data-pot-shape]").forEach((button) => {
      button.addEventListener("click", () => {
        pot.querySelector("[data-part='shape']").value = button.dataset.potShape;
        pot.querySelectorAll("[data-pot-shape]").forEach((chip) => chip.setAttribute("aria-pressed", chip === button ? "true" : "false"));
        pot.querySelector(".pot-rect").hidden = button.dataset.potShape !== "rect";
        pot.querySelector(".pot-cyl").hidden = button.dataset.potShape !== "cylinder";
        pot.querySelector(".pot-taper").hidden = button.dataset.potShape !== "tapered";
        refresh();
      });
    });
  }

  document.querySelectorAll("#ponds .pond").forEach(wirePond);
  document.querySelectorAll("#pots .pot").forEach(wirePot);
  document.querySelectorAll("#calculator .remove").forEach((button) => {
    button.addEventListener("click", () => {
      button.closest(".area, .repeat, .pond, .pot")?.remove();
      refresh();
    });
  });

  if (tool.id === "gallery-wall") {
    for (let i = 0; i < 6; i += 1) addFrame(false);
    ["cols", "rows"].forEach((id) => {
      document.getElementById(id)?.addEventListener("change", () => {
        syncGalleryGrid();
        refresh();
      });
      document.getElementById(id)?.addEventListener("input", () => {
        syncGalleryGrid();
        refresh();
      });
    });
    const stage = document.getElementById("gallery-stage");
    let drag = null;
    stage?.addEventListener("pointerdown", (event) => {
      const rect = event.target.closest("rect[data-frame]");
      const svg = stage.querySelector("svg");
      if (!rect || !svg) return;
      const frames = [...document.querySelectorAll("#frames .repeat")];
      const row = frames[Number(rect.dataset.frame)];
      if (!row) return;
      const scale = Number(svg.dataset.scale) || 1;
      drag = {
        row,
        startX: event.clientX,
        startY: event.clientY,
        originX: row.dataset.x ? Number(row.dataset.x) : Number(rect.getAttribute("x")),
        originTop: row.dataset.top ? Number(row.dataset.top) : null,
        scale,
        wallH: Number(svg.dataset.wallH) || 96,
        pad: Number(svg.dataset.pad) || 24,
        rectY: Number(rect.getAttribute("y")),
        rectH: Number(rect.getAttribute("height")),
      };
      if (drag.originTop == null) drag.originTop = drag.wallH - (drag.rectY - drag.pad) / scale;
      if (!row.dataset.x) drag.originX = (Number(rect.getAttribute("x")) - drag.pad) / scale;
      rect.setPointerCapture?.(event.pointerId);
      track("adjust_layout");
    });
    window.addEventListener("pointermove", (event) => {
      if (!drag) return;
      const dx = (event.clientX - drag.startX) / drag.scale;
      const dy = (event.clientY - drag.startY) / drag.scale;
      drag.row.dataset.x = String(drag.originX + dx);
      drag.row.dataset.top = String(drag.originTop - dy);
    });
    window.addEventListener("pointerup", () => {
      if (!drag) return;
      drag = null;
      refresh();
    });
  }

  if (tool.id === "roof-pitch") {
    ["rise-unit", "run-unit", "run-shared-unit"].forEach((id) => {
      const select = document.getElementById(id);
      if (select) select.value = unit === "metric" ? "m" : "ft";
    });
  }
  refreshUnitTags();
  document.querySelectorAll("#calculator input[data-kind]").forEach((input) => {
    if (input.dataset.canonical) showValue(input);
    else if (input.value.trim()) markParse(input);
  });
  bind();
  refresh();
}
