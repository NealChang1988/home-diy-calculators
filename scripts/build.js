import { mkdir, readFile, writeFile, cp } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  DISCLAIMER,
  EMAIL,
  FEATURED,
  GROUPS,
  HOW,
  SAVE_NOTE,
  SITE_NAME,
  STAY_NOTE,
  TOOLS,
  exampleResult,
  toolById,
} from "../src/catalog.js";
import { batch1CalculatorHtml, backlinkHtml } from "../src/batch1-ui.js";
import { formatCanonical, unitLabel } from "../src/engines.js";
import { faviconSvg, iconPng, ogPng } from "./png.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function normalizeSiteUrl(raw) {
  const value = raw || "https://diyhomecalcs.com";
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("SITE_URL must be an absolute http(s) URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("SITE_URL must be http or https");
  if (url.username || url.password) throw new Error("SITE_URL must not include a password");
  if (url.pathname !== "/" && url.pathname !== "") throw new Error("SITE_URL must be an origin without a path");
  if (url.search || url.hash) throw new Error("SITE_URL must not include a query or hash");
  return url.origin;
}

export function noindexRequested(value = process.env.NOINDEX) {
  return value === "1" || value === "true" || value === "TRUE";
}

function unitTag(kind) {
  const label = unitLabel(kind, "us");
  if (!label) return "";
  return `<span class="unit-tag" data-unit-kind="${esc(kind)}">(${esc(label)})</span>`;
}

function esc(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function outputFile(urlPath) {
  if (urlPath === "/") return "index.html";
  if (urlPath.endsWith("/")) return `${urlPath.slice(1)}index.html`;
  return `${urlPath.slice(1)}.html`;
}

const ICONS = [
  `<svg viewBox="0 0 24 24" aria-hidden="true" width="28" height="28"><path fill="currentColor" d="M3 17.2V21h3.8l11-11-3.8-3.8-11 11zM20.7 7.1a1 1 0 0 0 0-1.4l-2.4-2.4a1 1 0 0 0-1.4 0l-1.8 1.8 3.8 3.8 1.8-1.8z"/></svg>`,
  `<svg viewBox="0 0 24 24" aria-hidden="true" width="28" height="28"><path fill="currentColor" d="M5 5h14v2H5V5zm0 6h14v2H5v-2zm0 6h9v2H5v-2z"/></svg>`,
  `<svg viewBox="0 0 24 24" aria-hidden="true" width="28" height="28"><path fill="currentColor" d="M16 1H4a2 2 0 0 0-2 2v14h2V3h12V1zm3 4H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 16H8V7h11v14z"/></svg>`,
];

const SHAPE_LABELS = {
  rect: "Rectangle",
  circle: "Circle",
  triangle: "Triangle",
  area: "Area only",
};

function toolLink(item) {
  return `<li data-tool-name="${esc(item.name)}" data-keywords="${esc(item.keywords)}" data-blurb="${esc(item.blurb)}"><a href="${item.path}">${esc(item.name)}</a> <span class="blurb">${esc(item.blurb)}</span></li>`;
}

function catalogHtml(mode) {
  const groups = GROUPS.map((group) => {
    const items = TOOLS.filter((item) => item.group === group.id && (mode === "all" || !FEATURED.includes(item.id)));
    if (!items.length) return "";
    return `<details class="group"><summary>${esc(group.name)}</summary><ul>${items.map(toolLink).join("")}</ul></details>`;
  }).join("");
  return `<div class="catalog">${groups}<p data-search-empty hidden>No matching calculator.</p></div>`;
}

function featuredHtml() {
  const links = FEATURED.map((id) => {
    const item = toolById(id);
    return `<a href="${item.path}" data-tool-name="${esc(item.name)}" data-keywords="${esc(item.keywords)}" data-blurb="${esc(item.blurb)}">${esc(item.name)}</a>`;
  }).join("");
  return `<div class="featured-scroll"><div class="featured">${links}</div><span class="more-hint" aria-hidden="true">›</span></div>`;
}

function navCatalogHtml(currentPath) {
  return GROUPS.map((group) => {
    const items = TOOLS.filter((item) => item.group === group.id);
    const links = items.map((item) => {
      const current = item.path === currentPath ? ' aria-current="page"' : "";
      return `<li><a href="${item.path}" data-nav-tool="${esc(item.id)}" data-nav-name="${esc(item.name)}" data-nav-group="${esc(group.name)}" data-keywords="${esc(item.keywords)}" data-blurb="${esc(item.blurb)}"${current}>${esc(item.name)}</a></li>`;
    }).join("");
    return `<section class="nav-group"><h2>${esc(group.name)}</h2><ul>${links}</ul></section>`;
  }).join("");
}

function headerHtml({ calculator, currentPath }) {
  const units = calculator ? `<div class="unit-switch" role="group" aria-label="Units">
      <button type="button" id="unit-us" aria-pressed="true">US units</button>
      <button type="button" id="unit-metric" aria-pressed="false">Metric</button>
    </div>` : "";
  return `<header class="site-header">
    <a class="wordmark" href="/">Home DIY Calculators</a>
    <div class="header-search">
      <label class="visually-hidden" for="header-search">Search calculators</label>
      <input id="header-search" data-nav-search type="search" placeholder="Search calculators" autocomplete="off" enterkeyhint="search">
      <div id="header-search-panel" class="search-drop" hidden>
        <ul id="header-search-results" role="listbox"></ul>
        <p id="header-search-empty" hidden>No matching calculator</p>
      </div>
    </div>
    <button type="button" class="all-calc-toggle secondary" aria-expanded="false" aria-controls="all-calc-panel">All calculators <span class="caret" aria-hidden="true">▾</span></button>
    ${units}
  </header>
  <div id="all-calc-panel" class="all-calc-panel" hidden>
    <div class="panel-search">
      <label class="visually-hidden" for="panel-search">Search calculators</label>
      <input id="panel-search" data-nav-search type="search" placeholder="Search calculators" autocomplete="off" enterkeyhint="search">
      <p id="panel-search-empty" hidden>No matching calculator</p>
    </div>
    <nav class="all-calc-groups" aria-label="All calculators">${navCatalogHtml(currentPath)}</nav>
  </div>`;
}

function jsonLdScript(data) {
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`;
}

function breadcrumbLd(origin, items) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: `${origin}${item.path}`,
    })),
  };
}

function toolJsonLd(tool, origin) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebApplication",
        name: tool.name,
        url: `${origin}${tool.path}`,
        description: tool.description,
        applicationCategory: "UtilitiesApplication",
        operatingSystem: "Any",
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      },
      breadcrumbLd(origin, [
        { name: "Home", path: "/" },
        { name: tool.name, path: tool.path },
      ]),
    ],
  };
}

function pageJsonLd(origin, name, path, description) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        name,
        url: `${origin}${path}`,
        description,
      },
      breadcrumbLd(origin, [
        { name: "Home", path: "/" },
        { name, path },
      ]),
    ],
  };
}

function footerHtml() {
  return `<footer class="site-footer">
    <nav aria-label="Site">
      <a href="/about">About</a>
      <a href="/privacy">Privacy Policy</a>
      <a href="mailto:${EMAIL}">Contact</a>
    </nav>
    <p class="install-hint">To keep this calculator on your phone, add it to your home screen from the browser menu.</p>
  </footer>`;
}

function howHtml() {
  const items = HOW.map((sentence, index) => `<li>${ICONS[index]}<p>${esc(sentence)}</p></li>`).join("");
  return `<section class="how" aria-labelledby="how-title"><h2 id="how-title">How to use it</h2><ol>${items}</ol></section>`;
}

function exampleHtml(before, after) {
  return `<section class="example"><h2>Example</h2><table><thead><tr><th>Before</th><th>After</th></tr></thead><tbody><tr><td>${esc(before)}</td><td>${esc(after)}</td></tr></tbody></table></section>`;
}

function faqHtml(faqs) {
  const blocks = faqs.map((item) => `<h3>${esc(item.q)}</h3><p>${esc(item.a)}</p>`).join("");
  return `<section class="faq"><h2>Common questions</h2>${blocks}</section>`;
}

function relatedHtml(ids) {
  const items = ids.map((id) => toolById(id)).filter(Boolean);
  return `<section class="related"><h2>Related calculators</h2><ul>${items.map((item) => `<li><a href="${item.path}">${esc(item.name)}</a> <span class="blurb">${esc(item.blurb)}</span></li>`).join("")}</ul></section>`;
}

function fieldHtml(field) {
  const hint = field.hint
    ? `<span class="hint"${field.hintMetric ? ` data-hint-us="${esc(field.hint)}" data-hint-metric="${esc(field.hintMetric)}"` : ""}>${esc(field.hint)}</span>`
    : "";
  if (field.kind === "check") {
    return `<label class="check"><input id="${esc(field.id)}" data-field="${esc(field.id)}" data-kind="check" type="checkbox"${field.value ? " checked" : ""}><span>${esc(field.label)}</span></label>`;
  }
  if (field.kind === "select") {
    const options = field.options.map((option) => {
      const selected = String(option.value) === String(field.value) ? " selected" : "";
      return `<option value="${esc(option.value)}"${selected}>${esc(option.label)}</option>`;
    }).join("");
    return `<label class="field" for="${esc(field.id)}"><span class="name">${esc(field.label)}</span><select id="${esc(field.id)}" data-field="${esc(field.id)}" data-kind="select" data-canonical="${esc(field.value)}">${options}</select>${hint}<span class="field-error"></span></label>`;
  }
  const optional = field.optional ? " data-optional=\"1\"" : "";
  const zero = field.allowZero ? " data-allow-zero=\"1\"" : "";
  const hasValue = field.value !== "" && field.value != null;
  const canonical = hasValue ? ` data-canonical="${esc(field.value)}"` : "";
  const display = field.display != null ? field.display : (hasValue ? formatCanonical(field.value, field.kind, "us") : "");
  const mode = field.kind === "ft" || field.kind === "in" ? "text" : "decimal";
  const stem = field.labelMetric
    ? `<span class="stem" data-label-us="${esc(field.label)}" data-label-metric="${esc(field.labelMetric)}">${esc(field.label)}</span>`
    : esc(field.label);
  return `<label class="field" for="${esc(field.id)}"><span class="name">${stem} ${unitTag(field.kind)}</span><input id="${esc(field.id)}" data-field="${esc(field.id)}" data-kind="${esc(field.kind)}"${optional}${zero}${canonical} value="${esc(display)}" inputmode="${mode}" autocomplete="off">${hint}<span class="field-error"></span></label>`;
}

function dimInput({ part, label, kind, value, active, id }) {
  const hidden = active ? "" : " hidden";
  const has = value != null && value !== "";
  const canonical = has ? ` data-canonical="${esc(value)}"` : "";
  const display = has ? formatCanonical(value, kind, "us") : "";
  return `<label class="dim field" data-shape="${part === "length" || part === "width" ? "rect" : part === "diameter" ? "circle" : part === "base" || part === "height" ? "triangle" : "area"}"${hidden}><span class="name">${esc(label)} ${unitTag(kind)}</span><input id="${esc(id)}" data-part="${part}" data-kind="${kind}"${canonical} value="${esc(display)}" inputmode="text" autocomplete="off"><span class="field-error"></span></label>`;
}

function areaBlock(area, index, shapes) {
  const active = area.shape || "rect";
  const chips = shapes.map((shape) => `<button type="button" class="chip" data-shape-choice="${shape}" aria-pressed="${shape === active ? "true" : "false"}">${SHAPE_LABELS[shape]}</button>`).join("");
  return `<fieldset class="area" data-shape="${esc(active)}">
    <legend>Area ${index + 1}</legend>
    <div class="shape-chips" role="radiogroup" aria-label="Shape">${chips}</div>
    <input type="hidden" data-part="shape" value="${esc(active)}">
    <div class="pair">
      ${dimInput({ part: "length", label: "Length", kind: "ft", value: area.lengthFt, active: active === "rect", id: `area-${index}-length` })}
      ${dimInput({ part: "width", label: "Width", kind: "ft", value: area.widthFt, active: active === "rect", id: `area-${index}-width` })}
    </div>
    ${dimInput({ part: "diameter", label: "Diameter", kind: "ft", value: area.diameterFt, active: active === "circle", id: `area-${index}-diameter` })}
    <div class="pair">
      ${dimInput({ part: "base", label: "Base", kind: "ft", value: area.baseFt, active: active === "triangle", id: `area-${index}-base` })}
      ${dimInput({ part: "height", label: "Height", kind: "ft", value: area.heightFt, active: active === "triangle", id: `area-${index}-height` })}
    </div>
    ${dimInput({ part: "area", label: "Area", kind: "area", value: area.areaFt2, active: active === "area", id: `area-${index}-area` })}
    <button type="button" class="remove secondary">Remove</button>
  </fieldset>`;
}

function areaTemplate(shapes) {
  const blank = { shape: "rect" };
  return `<template id="area-template">${areaBlock(blank, 0, shapes).replaceAll("Area 1", "Area")}</template>`;
}

function boxBlock(box, index, spec) {
  const lengthKind = spec.lengthKind;
  const widthKind = spec.widthKind;
  const lengthValue = lengthKind === "in" ? box.lengthIn : box.lengthFt;
  const widthValue = widthKind === "in" ? box.widthIn : box.widthFt;
  return `<fieldset class="repeat">
    <legend>Box ${index + 1}</legend>
    <div class="pair">
      <label class="field"><span class="name">Length ${unitTag(lengthKind)}</span><input id="box-${index}-length" data-part="length" data-kind="${lengthKind}" data-canonical="${esc(lengthValue)}" value="${esc(formatCanonical(lengthValue, lengthKind, "us"))}" inputmode="text" autocomplete="off"><span class="field-error"></span></label>
      <label class="field"><span class="name">Width ${unitTag(widthKind)}</span><input id="box-${index}-width" data-part="width" data-kind="${widthKind}" data-canonical="${esc(widthValue)}" value="${esc(formatCanonical(widthValue, widthKind, "us"))}" inputmode="text" autocomplete="off"><span class="field-error"></span></label>
    </div>
    <label class="field"><span class="name">Height ${unitTag(spec.heightKind)}</span><input id="box-${index}-height" data-part="height" data-kind="${spec.heightKind}" data-canonical="${esc(box.heightIn)}" value="${esc(formatCanonical(box.heightIn, spec.heightKind, "us"))}" inputmode="text" autocomplete="off"><span class="field-error"></span></label>
    <button type="button" class="remove secondary">Remove</button>
  </fieldset>`;
}

function rowBlock(row, index, mode) {
  if (mode === "linear") {
    const display = row.display || formatCanonical(row.lengthFt, "ft", "us");
    return `<fieldset class="repeat"><legend>Row ${index + 1}</legend>
      <label class="field"><span class="name">Pieces</span><input id="row-${index}-count" data-part="count" data-kind="integer" data-canonical="${esc(row.count)}" value="${esc(row.count)}" inputmode="numeric" autocomplete="off"><span class="field-error"></span></label>
      <label class="field"><span class="name">Length ${unitTag("ft")}</span><input id="row-${index}-length" data-part="length" data-kind="ft" data-canonical="${esc(row.lengthFt)}" value="${esc(display)}" inputmode="text" autocomplete="off"><span class="field-error"></span></label>
      <button type="button" class="remove secondary">Remove</button>
    </fieldset>`;
  }
  return `<fieldset class="repeat"><legend>Row ${index + 1}</legend>
    <label class="field"><span class="name">Thickness ${unitTag("in")}</span><input id="row-${index}-thickness" data-part="thickness" data-kind="in" data-canonical="${esc(row.thicknessIn)}" value="${esc(formatCanonical(row.thicknessIn, "in", "us"))}" inputmode="decimal" autocomplete="off"><span class="field-error"></span></label>
    <label class="field"><span class="name">Width ${unitTag("in")}</span><input id="row-${index}-width" data-part="width" data-kind="in" data-canonical="${esc(row.widthIn)}" value="${esc(formatCanonical(row.widthIn, "in", "us"))}" inputmode="decimal" autocomplete="off"><span class="field-error"></span></label>
    <label class="field"><span class="name">Length ${unitTag("ft")}</span><input id="row-${index}-length" data-part="length" data-kind="ft" data-canonical="${esc(row.lengthFt)}" value="${esc(formatCanonical(row.lengthFt, "ft", "us"))}" inputmode="text" autocomplete="off"><span class="field-error"></span></label>
    <label class="field"><span class="name">Pieces</span><input id="row-${index}-count" data-part="count" data-kind="integer" data-canonical="${esc(row.count)}" value="${esc(row.count)}" inputmode="numeric" autocomplete="off"><span class="field-error"></span></label>
    <button type="button" class="remove secondary">Remove</button>
  </fieldset>`;
}

function blankBox(spec) {
  return boxBlock({ lengthFt: "", widthFt: "", lengthIn: "", widthIn: "", heightIn: "" }, 0, spec)
    .replaceAll('data-canonical=""', "")
    .replaceAll('value=""', 'value=""');
}

const DIAGRAM = `<figure class="diagram">
    <svg role="img" aria-label="Diagram of length, width, and depth." viewBox="0 0 160 100" width="160" height="100">
      <title>Length, width, and depth</title>
      <polygon points="30,40 110,40 130,25 50,25" fill="#fffdf8" stroke="#8c3a2f" stroke-width="2"/>
      <polygon points="30,40 30,75 110,75 110,40" fill="#f6f1e8" stroke="#8c3a2f" stroke-width="2"/>
      <polygon points="110,40 130,25 130,60 110,75" fill="#e6d9c8" stroke="#8c3a2f" stroke-width="2"/>
      <text x="70" y="92" text-anchor="middle" font-size="11" fill="#241c18">length × width × depth</text>
    </svg>
  </figure>`;

const BATTEN_DIAGRAM = `<figure class="diagram batten-diagram">
    <svg role="img" aria-label="Top view of vertical boards with a gap between them." viewBox="0 0 640 180" width="640">
      <title>Boards and the gap between them</title>
      <rect x="24" y="48" width="36" height="96" fill="#8c3a2f"/>
      <rect x="150" y="48" width="36" height="96" fill="#8c3a2f"/>
      <rect x="276" y="48" width="36" height="96" fill="#8c3a2f"/>
      <rect x="402" y="48" width="36" height="96" fill="#8c3a2f"/>
      <line x1="64" y1="36" x2="146" y2="36" stroke="#241c18" stroke-width="4"/>
      <text x="105" y="28" text-anchor="middle" font-size="48" fill="#241c18">gap</text>
    </svg>
  </figure>`;

function fieldGroups(fields) {
  const price = [];
  const material = [];
  const basic = [];
  for (const field of fields) {
    if (field.kind === "money") price.push(field);
    else if (field.kind === "density" || field.id === "bag" || field.id === "sandDensity" || field.id === "baseDensity") material.push(field);
    else basic.push(field);
  }
  const pairs = new Set(["length", "width", "doors", "doorArea", "windows", "windowArea", "pieceL", "pieceW", "tileL", "tileW", "span", "run", "paverL", "paverW"]);
  let html = `<div class="fields">`;
  for (let i = 0; i < basic.length; i += 1) {
    const field = basic[i];
    const next = basic[i + 1];
    if (next && pairs.has(field.id) && pairs.has(next.id)) {
      html += `<div class="pair">${fieldHtml(field)}${fieldHtml(next)}</div>`;
      i += 1;
    } else html += fieldHtml(field);
  }
  html += `</div>`;
  if (material.length) {
    html += `<details class="fold"><summary>Material settings</summary>${material.map(fieldHtml).join("")}</details>`;
  }
  if (price.length) {
    html += `<details class="fold"><summary>Cost estimate (optional)</summary>${price.map(fieldHtml).join("")}</details>`;
  }
  return html;
}

function paverSections(tool) {
  const byId = Object.fromEntries(tool.fields.map((field) => [field.id, field]));
  const row = (ids) => ids.filter((id) => byId[id]).map((id) => fieldHtml(byId[id])).join("");
  const material = ["bag", "baseDensity", "sandDensity"].map((id) => byId[id]).filter(Boolean);
  const price = tool.fields.filter((field) => field.kind === "money");
  return `<h3 class="step">2 Paver size</h3>
    <div class="fields">${row(["paverL", "paverW", "waste"])}</div>
    <h3 class="step">3 Base and sand</h3>
    <div class="fields">${row(["baseIn", "sandIn"])}</div>
    ${material.length ? `<details class="fold"><summary>Material settings</summary><p class="hint">Base gravel starts at 1.4 tons per cubic yard and bedding sand at 1.35. These are typical values. Check the product or supplier.</p>${material.map(fieldHtml).join("")}</details>` : ""}
    ${price.length ? `<details class="fold"><summary>Cost estimate (optional)</summary>${price.map(fieldHtml).join("")}</details>` : ""}`;
}

function statsHtml(lines) {
  let html = "";
  let group = "";
  for (const line of lines) {
    if (line.group && line.group !== group) {
      if (group) html += `</div>`;
      group = line.group;
      html += `<div class="result-group"><h3>${esc(group)}</h3>`;
    }
    if (!line.group && group) {
      html += `</div>`;
      group = "";
    }
    if (line.lead) {
      html += `<p class="formula">${esc(line.text)}</p>`;
      continue;
    }
    const cls = line.hero ? "stat hero" : (line.emphasis ? "stat emphasis" : "stat");
    html += `<article class="${cls}${line.tile ? " tile" : ""}"><p class="stat-value">${esc(line.value)}</p><p class="stat-label">${esc(line.label)}</p></article>`;
  }
  if (group) html += `</div>`;
  return html;
}

function calculatorHtml(tool, result) {
  const areas = tool.areas ? `<div id="areas">${tool.areas.initial.map((area, index) => areaBlock(area, index, tool.areas.shapes)).join("")}</div>
    <p class="row-actions"><button type="button" id="add-area" class="secondary">Add area</button></p>
    <p id="area-cap" class="hint" hidden>You can add up to 20 areas.</p>
    ${areaTemplate(tool.areas.shapes)}` : "";
  const boxes = tool.boxes ? `<div id="boxes">${tool.boxes.initial.map((box, index) => boxBlock(box, index, tool.boxes)).join("")}</div>
    <p class="row-actions"><button type="button" id="add-box" class="secondary">Add box</button></p>
    <p id="box-cap" class="hint" hidden>You can add up to 20 boxes.</p>
    <template id="box-template">${blankBox(tool.boxes)}</template>` : "";
  const rows = tool.rows ? `<div id="rows" data-mode="${tool.rows.mode}">${tool.rows.initial.map((row, index) => rowBlock(row, index, tool.rows.mode)).join("")}</div>
    <p class="row-actions"><button type="button" id="add-row" class="secondary">Add row</button></p>
    <p id="row-cap" class="hint" hidden>You can add up to 20 rows.</p>
    <template id="row-template">${rowBlock(tool.rows.mode === "linear" ? { count: "", lengthFt: "" } : { thicknessIn: "", widthIn: "", lengthFt: "", count: "" }, 0, tool.rows.mode)}</template>` : "";
  const stats = result.ok ? statsHtml(result.lines) : "";
  const diagram = tool.areas && tool.fields.some((field) => field.id === "thickness" || field.id === "baseIn") ? DIAGRAM : "";
  const batten = tool.id === "batten" ? BATTEN_DIAGRAM : "";
  const same = result.sameMaterial ? `<p class="hint same-material">These are the same material in different units. Order by one of them, not all.</p>` : "";
  return `<div id="result-bar" class="result-bar" hidden>
    <p id="result-bar-text"></p>
    <a href="#results" id="result-details">See details</a>
  </div>
  <p class="purpose">${esc(tool.purpose)}</p>
  <div class="layout">
    <section class="tool" id="calculator" aria-label="${esc(tool.name)}">
      <p class="stay">${esc(STAY_NOTE)}</p>
      ${tool.id === "paver" ? `<h3 class="step">1 Shape</h3>` : ""}
      ${areas}
      ${boxes}
      ${rows}
      ${tool.id === "paver" ? paverSections(tool) : fieldGroups(tool.fields)}
      ${tool.limits ? `<p class="limits">${esc(tool.limits)}</p>` : ""}
    </section>
    <section class="results" id="results" aria-live="polite">
      <div class="result-head">
        <h2>Result</h2>
        <p class="row-actions">
          <button type="button" id="clear" class="secondary">Clear</button>
          <button type="button" id="reset" class="secondary">Reset to defaults</button>
        </p>
      </div>
      <p id="print-summary" class="print-only"></p>
      ${diagram}
      <div id="result-list">${stats}</div>
      ${batten}
      ${same}
      <p id="formula" class="formula">${esc(result.formula || "")}</p>
      ${tool.defaultsNote ? `<p class="defaults">${esc(tool.defaultsNote)}</p>` : ""}
      <p class="disclaimer">${esc(DISCLAIMER)}</p>
      <p class="save-note">${esc(SAVE_NOTE)}</p>
      <div class="actions">
        <div class="action-group">
          <h3 class="action-title">Take your results</h3>
          <div class="action-row take-row">
            <button type="button" id="copy-result">Copy result</button>
            <button type="button" id="copy-link" class="secondary">Copy link</button>
            <button type="button" id="print-page" class="secondary">Print</button>
            <button type="button" id="native-share" class="secondary" hidden>Send result</button>
          </div>
        </div>
        <div class="action-group">
          <h3 class="action-title">Share this calculator</h3>
          <div class="action-row share-row">
            <button type="button" id="copy-tool" class="secondary">Copy tool link</button>
            <a class="as-button secondary" id="share-pinterest" href="https://www.pinterest.com/pin/create/button/" target="_blank" rel="noopener">Pinterest</a>
            <a class="as-button secondary" id="share-facebook" href="https://www.facebook.com/sharer/sharer.php" target="_blank" rel="noopener">Facebook</a>
            <a class="as-button secondary" id="share-reddit" href="https://www.reddit.com/submit" target="_blank" rel="noopener">Reddit</a>
          </div>
        </div>
      </div>
      <p id="action-note" class="hint"></p>
    </section>
  </div>
  ${howHtml()}
  ${exampleHtml(tool.before, tool.after)}
  ${faqHtml(tool.faqs)}`;
}

function documentHtml({
  title, description, canonical, body, toolId, ogImage, noindex, home, jsonLd,
}) {
  const robots = noindex ? `<meta name="robots" content="noindex">` : "";
  const structured = jsonLd ? jsonLdScript(jsonLd) : "";
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <link rel="canonical" href="${esc(canonical)}">
  ${robots}
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:image" content="${esc(ogImage)}">
  <meta property="og:url" content="${esc(canonical)}">
  <meta property="og:type" content="website">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="manifest" href="/manifest.webmanifest">
  <meta name="theme-color" content="#8c3a2f">
  <link rel="stylesheet" href="/styles.css">
  ${structured}
  <script src="/analytics.js"></script>
</head>
<body${toolId ? ` data-tool="${esc(toolId)}"` : ""}${home ? ' class="home"' : ""}${TOOLS.find((tool) => tool.id === toolId)?.batch1 ? ' class="batch1"' : ""}>
  <div class="wrap">
    ${body}
  </div>
  <script type="module" src="/app.js"></script>
</body>
</html>
`;
}

function infoPage({ title, description, purpose, sections, currentPath }) {
  return `${headerHtml({ calculator: false, currentPath })}
    <main>
      <h1>${esc(title)}</h1>
      <p class="purpose">${esc(purpose)}</p>
      <section class="plain-card"><p class="stay">${esc(STAY_NOTE)}</p>${sections}<p class="disclaimer">${esc(DISCLAIMER)}</p></section>
      ${relatedHtml(["paver", "mulch", "gravel", "paint"])}
    </main>
    ${footerHtml()}`;
}

const CSP = "default-src 'self'; script-src 'self' https://www.googletagmanager.com https://static.cloudflareinsights.com; style-src 'self'; img-src 'self' data: blob: https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://www.google.com; font-src 'self'; connect-src 'self' blob: https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://www.google.com https://cloudflareinsights.com; form-action 'none'; base-uri 'self'; frame-ancestors 'none'; object-src 'none'";

export async function buildSite({ outDir = path.join(root, "dist"), siteUrl, noindex } = {}) {
  const explicit = siteUrl || process.env.SITE_URL;
  if (!explicit) console.warn("SITE_URL is not set. Using https://diyhomecalcs.com for canonical, sitemap, and og:image URLs.");
  const origin = normalizeSiteUrl(explicit);
  const blockIndex = noindex ?? noindexRequested();
  await mkdir(outDir, { recursive: true });
  await mkdir(path.join(outDir, "og"), { recursive: true });

  for (const [index, tool] of TOOLS.entries()) {
    const result = exampleResult(tool);
    if (!result.ok) throw new Error(`Example failed for ${tool.id}: ${JSON.stringify(result.errors)}`);
    const home = tool.id === "paver";
    const finder = home ? `<div class="finder"><label class="field" for="tool-search"><span class="name">Search calculators</span><input id="tool-search" data-tool-search type="search" placeholder="Search calculators"></label><div id="search-live" hidden><ul id="search-results"></ul><p id="search-count" aria-live="polite"></p><p id="search-empty" hidden>No calculators match.</p></div>${featuredHtml()}</div>` : "";
    const catalog = home ? `<h2>All calculators</h2>${catalogHtml("rest")}` : "";
    const body = `${headerHtml({ calculator: true, currentPath: tool.path })}
      <main>
        ${finder}
        <h1>${esc(tool.name)}</h1>
        ${tool.batch1 ? batch1CalculatorHtml(tool, result) : calculatorHtml(tool, result)}
        ${catalog}
        ${relatedHtml(tool.related)}
        ${backlinkHtml(tool)}
      </main>
      ${footerHtml()}`;
    const file = outputFile(tool.path);
    await mkdir(path.dirname(path.join(outDir, file)), { recursive: true });
    const html = documentHtml({
      title: tool.title,
      description: tool.description,
      canonical: `${origin}${tool.path}`,
      body,
      toolId: tool.id,
      ogImage: `${origin}/og/${tool.id}.png`,
      noindex: blockIndex,
      home,
      jsonLd: toolJsonLd(tool, origin),
    });
    await writeFile(path.join(outDir, file), html);
    await writeFile(path.join(outDir, "og", `${tool.id}.png`), ogPng(tool.name, tool.blurb, index));
  }

  const about = documentHtml({
    title: "About",
    description: "Home DIY Material Calculators estimates how much material to buy. The math runs in your browser.",
    canonical: `${origin}/about`,
    ogImage: `${origin}/og/about.png`,
    noindex: blockIndex,
    jsonLd: null,
    body: infoPage({
      title: "About",
      purpose: "This site estimates how much material to buy for yard and home projects.",
      currentPath: "/about",
      sections: `<p>Each calculator starts with a filled-in example. Change the measurements and the quantity updates on this device. Prices are whatever you type. The pages do not include store prices.</p><p>The estimates are quantities only: volume, area, pieces, bags, tons, rolls, and board feet.</p>`,
    }),
  });
  const privacy = documentHtml({
    title: "Privacy Policy",
    description: "Numbers you type stay in your browser. This site uses Google Analytics 4 for anonymous visit counts.",
    canonical: `${origin}/privacy`,
    ogImage: `${origin}/og/privacy.png`,
    noindex: blockIndex,
    jsonLd: null,
    body: infoPage({
      title: "Privacy Policy",
      purpose: "Your measurements stay on this device.",
      currentPath: "/privacy",
      sections: `<p>All math runs in the browser. Inputs are not sent to a server, and this site has no account, no form, and no analytics that read what you type.</p><p>The last measurements and the US or metric choice are saved in this browser so you do not have to re-enter them. You can clear that saved copy with Reset to defaults.</p><p>This site uses Google Analytics 4 for anonymous visit statistics. Ad personalization and Google Signals are turned off. GA4 stores analytics cookies in the browser, such as _ga.</p><p>The site may later show third-party ads such as Google AdSense. Those providers may set cookies to serve ads, measure them, and limit how often you see the same ad. That advertising would be separate from the numbers you type into a calculator.</p><p>Questions: <a href="mailto:${EMAIL}">${EMAIL}</a>.</p>`,
    }),
  });
  await writeFile(path.join(outDir, "about.html"), about);
  await writeFile(path.join(outDir, "privacy.html"), privacy);
  await writeFile(path.join(outDir, "og", "about.png"), ogPng("About", "How these calculators work", 33));
  await writeFile(path.join(outDir, "og", "privacy.png"), ogPng("Privacy", "What stays in this browser", 34));

  const notFound = documentHtml({
    title: "Page not found",
    description: "That page is not on this site. Open a calculator from the home page.",
    canonical: `${origin}/404.html`,
    ogImage: `${origin}/og/about.png`,
    noindex: true,
    body: `${headerHtml({ calculator: false, currentPath: "/404.html" })}
      <main>
        <h1>Page not found</h1>
        <p class="purpose">That address is not a calculator on this site.</p>
        <p class="stay">${esc(STAY_NOTE)}</p>
        <p class="disclaimer">${esc(DISCLAIMER)}</p>
        ${relatedHtml(["paver", "mulch", "gravel", "paint"])}
      </main>
      ${footerHtml()}`,
  });
  await writeFile(path.join(outDir, "404.html"), notFound);

  await cp(path.join(root, "src", "app.js"), path.join(outDir, "app.js"));
  await cp(path.join(root, "src", "analytics.js"), path.join(outDir, "analytics.js"));
  await cp(path.join(root, "src", "engines.js"), path.join(outDir, "engines.js"));
  await cp(path.join(root, "src", "calculate.js"), path.join(outDir, "calculate.js"));
  await cp(path.join(root, "src", "catalog.js"), path.join(outDir, "catalog.js"));
  await cp(path.join(root, "src", "batch1.js"), path.join(outDir, "batch1.js"));
  await cp(path.join(root, "src", "batch1-app.js"), path.join(outDir, "batch1-app.js"));
  await cp(path.join(root, "src", "batch1-catalog.js"), path.join(outDir, "batch1-catalog.js"));
  await cp(path.join(root, "src", "styles.css"), path.join(outDir, "styles.css"));
  await writeFile(path.join(outDir, "favicon.svg"), faviconSvg);
  await writeFile(path.join(outDir, "favicon-32.png"), iconPng(32));
  await writeFile(path.join(outDir, "apple-touch-icon.png"), iconPng(180));
  await writeFile(path.join(outDir, "icon-192.png"), iconPng(192));
  await writeFile(path.join(outDir, "icon-512.png"), iconPng(512));
  await writeFile(path.join(outDir, "manifest.webmanifest"), JSON.stringify({
    name: SITE_NAME,
    short_name: "DIY Calculators",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f6f1e8",
    theme_color: "#8c3a2f",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  }, null, 2));
  const headerLines = [
    "/*",
    `  Content-Security-Policy: ${CSP}`,
    "  X-Content-Type-Options: nosniff",
    "  X-Frame-Options: DENY",
    "  Referrer-Policy: strict-origin",
    "  Permissions-Policy: camera=(), microphone=(), geolocation=()",
    "  Strict-Transport-Security: max-age=31536000; includeSubDomains",
  ];
  if (blockIndex) headerLines.push("  X-Robots-Tag: noindex, nofollow");
  await writeFile(path.join(outDir, "_headers"), `${headerLines.join("\n")}\n`);
  await writeFile(
    path.join(outDir, "robots.txt"),
    blockIndex
      ? "User-agent: *\nDisallow: /\n"
      : `User-agent: *\nAllow: /\n\nUser-agent: OAI-SearchBot\nAllow: /\n\nUser-agent: ChatGPT-User\nAllow: /\n\nUser-agent: PerplexityBot\nAllow: /\n\nUser-agent: Claude-SearchBot\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`,
  );
  const lastmod = "2027-01-02";
  const touched = new Set([
    "/",
    "/gravel-driveway-calculator/",
    "/roofing-calculator/",
    "/drywall-calculator/",
    "/paint-calculator/",
    "/cubic-feet-calculator/",
    "/plywood-calculator/",
    "/compost-calculator/",
    ...TOOLS.filter((tool) => tool.batch1).map((tool) => tool.path),
  ]);
  const urls = [
    ...TOOLS.map((tool) => ({ loc: `${origin}${tool.path}`, path: tool.path })),
    { loc: `${origin}/about`, path: "/about" },
    { loc: `${origin}/privacy`, path: "/privacy" },
  ];
  await writeFile(path.join(outDir, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((item) => `  <url><loc>${item.loc}</loc>${touched.has(item.path) ? `<lastmod>${lastmod}</lastmod>` : ""}</url>`).join("\n")}
</urlset>
`);
  return { outDir, origin, noindex: blockIndex };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  buildSite().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
