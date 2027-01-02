import { BATCH1_GUIDES } from "./batch1-catalog.js";
import { COUNT_NOTE, EXAMPLE_DENSITY, MATERIAL_NOTE, PITCH_NOTE, SAVE_NOTE_BATCH1 } from "./batch1.js";
import { formatCanonical } from "./engines.js";

function esc(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function unitTag(kind) {
  const labels = { ft: "ft", in: "in", lbft3: "lb/cu ft", in3: "cu in", deg: "°", number: "", integer: "", percent: "%" };
  const label = labels[kind] || "";
  return label ? `<span class="unit-tag" data-unit-kind="${esc(kind)}">(${esc(label)})</span>` : "";
}

function field(id, label, kind, value, extra = "") {
  const display = value === "" || value == null ? "" : formatCanonical(value, kind, "us");
  const canonical = value === "" || value == null ? "" : ` data-canonical="${esc(value)}"`;
  return `<label class="field" for="${esc(id)}"><span class="name">${esc(label)} ${unitTag(kind)}</span><input id="${esc(id)}" data-field="${esc(id)}" data-kind="${esc(kind)}"${canonical} value="${esc(display)}" inputmode="decimal" autocomplete="off">${extra}<span class="field-error"></span></label>`;
}

function wasteField() {
  return `<div class="waste-row">${field("waste", "Extra (%)", "percent", 0, `<span class="hint">From 0 to 30%. Use 0 if you do not want extra material.</span>`)}<button type="button" class="secondary" id="waste-10">10%</button></div>`;
}

function statsHtml(lines) {
  return (lines || []).map((line) => {
    const cls = line.emphasis ? "stat emphasis" : "stat";
    return `<article class="${cls}"><p class="stat-value">${esc(line.value)}</p><p class="stat-label">${esc(line.label)}</p></article>`;
  }).join("");
}

function notesHtml(tool) {
  const notes = [];
  if (tool.id === "roof-pitch") notes.push(`<p class="disclaimer safety-note">${esc(PITCH_NOTE)}</p>`);
  else notes.push(`<p class="disclaimer safety-note">${esc(MATERIAL_NOTE)}</p>`);
  if (tool.id === "concrete-block" || tool.id === "stud") {
    notes.push(`<p class="disclaimer safety-note">${esc(COUNT_NOTE)}</p>`);
  }
  return notes.join("");
}

function asphaltForm() {
  return `<div id="areas">
    <fieldset class="area" data-shape="rect">
      <legend>Area 1</legend>
      <input type="hidden" data-part="shape" value="rect">
      <div class="pair">
        ${field("area-0-length", "Length", "ft", 36).replace('data-field="area-0-length"', 'data-part="length"')}
        ${field("area-0-width", "Width", "ft", 9).replace('data-field="area-0-width"', 'data-part="width"')}
      </div>
      <button type="button" class="remove secondary">Remove</button>
    </fieldset>
  </div>
  <p class="row-actions"><button type="button" id="add-area" class="secondary">Add area</button></p>
  ${field("thickness", "Compacted thickness", "in", 2)}
  ${field("density", "Density", "lbft3", 150, `<span class="hint">${esc(EXAMPLE_DENSITY)}</span>`)}
  ${wasteField()}`;
}

function roofForm() {
  return `<div class="mode-row" role="radiogroup" aria-label="Pitch mode">
    <button type="button" class="chip" data-mode="rise-run" aria-pressed="true">Rise and run</button>
    <button type="button" class="chip" data-mode="angle" aria-pressed="false">Angle</button>
    <button type="button" class="chip" data-mode="percent" aria-pressed="false">Percent grade</button>
    <button type="button" class="chip" data-mode="ratio" aria-pressed="false">Pitch ratio</button>
  </div>
  <input type="hidden" id="mode" data-field="mode" value="rise-run">
  <div class="pair" data-mode-fields="rise-run">
    <label class="field" for="rise"><span class="name">Rise</span>
      <span class="unit-pick"><input id="rise" data-field="rise" data-kind="ft" data-canonical="6" value="6" inputmode="decimal"><select id="rise-unit" aria-label="Rise unit"><option value="ft">ft</option><option value="in">in</option><option value="mm">mm</option><option value="cm">cm</option><option value="m">m</option></select></span>
      <span class="field-error"></span></label>
    <label class="field" for="run"><span class="name">Run</span>
      <span class="unit-pick"><input id="run" data-field="run" data-kind="ft" data-canonical="12" value="12" inputmode="decimal"><select id="run-unit" aria-label="Run unit"><option value="ft">ft</option><option value="in">in</option><option value="mm">mm</option><option value="cm">cm</option><option value="m">m</option></select></span>
      <span class="field-error"></span></label>
  </div>
  <div data-mode-fields="angle" hidden>${field("angle", "Angle", "deg", 26.57)}</div>
  <div data-mode-fields="percent" hidden>${field("percent", "Percent grade", "number", 50)}</div>
  <div class="pair" data-mode-fields="ratio" hidden>
    ${field("ratioRise", "Ratio rise", "number", 6)}
    ${field("ratioRun", "Ratio run", "number", 12)}
  </div>
  <div data-mode-fields="angle percent ratio" hidden>
    <label class="field" for="run-shared"><span class="name">Run</span>
      <span class="unit-pick"><input id="run-shared" data-field="run" data-kind="ft" data-canonical="12" value="12" inputmode="decimal"><select id="run-shared-unit" aria-label="Run unit"><option value="ft">ft</option><option value="in">in</option><option value="mm">mm</option><option value="cm">cm</option><option value="m">m</option></select></span>
      <span class="field-error"></span></label>
  </div>
  <label class="check"><input id="use-span" data-field="use-span" type="checkbox"><span>Total span</span></label>
  <div id="span-wrap" hidden>${field("span", "Total span", "ft", 24)}</div>`;
}

function blockForm(tool) {
  return `${tool.fields.filter((item) => item.id !== "waste").map((item) => field(item.id, item.label, item.kind, item.value, item.hint ? `<span class="hint">${esc(item.hint)}</span>` : "")).join("")}
  <div id="openings">
    <fieldset class="repeat">
      <legend>Opening 1</legend>
      ${field("opening-0-width", "Opening width", "ft", 4).replace('data-field="opening-0-width"', 'data-part="width"')}
      ${field("opening-0-height", "Opening height", "ft", 8).replace('data-field="opening-0-height"', 'data-part="height"')}
      <button type="button" class="remove secondary">Remove</button>
    </fieldset>
  </div>
  <p class="row-actions"><button type="button" id="add-opening" class="secondary">Add opening</button></p>
  ${wasteField()}`;
}

function galleryForm() {
  return `<div class="pair">${field("wallW", "Wall width", "in", 120)}${field("wallH", "Wall height", "in", 96)}</div>
  <div class="pair">${field("cols", "Columns", "integer", 3)}${field("rows", "Rows", "integer", 2)}</div>
  <div class="pair">${field("frameW", "Frame width", "in", 16)}${field("frameH", "Frame height", "in", 20)}</div>
  ${field("gap", "Gap", "in", 3)}
  ${field("center", "Group center from floor", "in", 60)}
  ${field("drop", "Top-to-wire/hook drop", "in", 4)}
  <div id="frames"></div>
  <p class="row-actions"><button type="button" id="add-frame" class="secondary">Add frame</button></p>
  <div id="gallery-stage" class="diagram-scroll"></div>`;
}

function pondForm() {
  return `<div id="ponds">
    <fieldset class="repeat pond" data-shape="rect">
      <legend>Pond 1</legend>
      <div class="shape-chips" role="radiogroup" aria-label="Pond shape">
        <button type="button" class="chip" data-pond-shape="rect" aria-pressed="true">Rectangular</button>
        <button type="button" class="chip" data-pond-shape="circle" aria-pressed="false">Circular</button>
        <button type="button" class="chip" data-pond-shape="oval" aria-pressed="false">Oval</button>
      </div>
      <input type="hidden" data-part="shape" value="rect">
      <div class="pair pond-rect">${field("pond-0-length", "Length", "ft", 8).replace('data-field="pond-0-length"', 'data-part="length"')}${field("pond-0-width", "Width", "ft", 6).replace('data-field="pond-0-width"', 'data-part="width"')}</div>
      <div class="pond-circle" hidden>${field("pond-0-diameter", "Diameter", "ft", 8).replace('data-field="pond-0-diameter"', 'data-part="diameter"')}</div>
      <div class="pair pond-oval" hidden>${field("pond-0-major", "Major axis", "ft", 8).replace('data-field="pond-0-major"', 'data-part="major"')}${field("pond-0-minor", "Minor axis", "ft", 6).replace('data-field="pond-0-minor"', 'data-part="minor"')}</div>
      <label class="check"><input data-part="readings-mode" type="checkbox"><span>Use depth readings</span></label>
      <div class="pond-depth">${field("pond-0-depth", "Average depth", "ft", 2).replace('data-field="pond-0-depth"', 'data-part="depth"')}</div>
      <div class="pond-readings" hidden>
        ${field("pond-0-reading-0", "Depth reading 1", "ft", 1.5).replace('data-field="pond-0-reading-0"', 'data-part="reading"')}
        ${field("pond-0-reading-1", "Depth reading 2", "ft", 2).replace('data-field="pond-0-reading-1"', 'data-part="reading"')}
        ${field("pond-0-reading-2", "Depth reading 3", "ft", 2.5).replace('data-field="pond-0-reading-2"', 'data-part="reading"')}
      </div>
      <p class="row-actions"><button type="button" class="secondary add-reading">Add reading</button></p>
      <button type="button" class="remove secondary">Remove</button>
    </fieldset>
  </div>
  <p class="row-actions"><button type="button" id="add-pond" class="secondary">Add pond</button></p>
  <p class="hint">US gallons use 231 cubic inches, not imperial gallons.</p>`;
}

function studForm(tool) {
  return tool.fields.map((item) => {
    if (item.id === "waste") return wasteField();
    if (item.kind === "select") {
      const options = item.options.map((option) => `<option value="${option.value}"${String(option.value) === String(item.value) ? " selected" : ""}>${esc(option.label)}</option>`).join("");
      return `<label class="field" for="${item.id}"><span class="name">${esc(item.label)}</span><select id="${item.id}" data-field="${item.id}" data-kind="select" data-canonical="${item.value}">${options}</select><span class="field-error"></span></label>`;
    }
    return field(item.id, item.label, item.kind, item.value, item.hint ? `<span class="hint">${esc(item.hint)}</span>` : "");
  }).join("");
}

function cuttingForm() {
  return `<div class="pair">${field("sheetW", "Sheet width", "in", 96)}${field("sheetH", "Sheet height", "in", 48)}</div>
  <div class="pair">${field("kerf", "Kerf", "in", 0.125)}${field("trim", "Edge trim", "in", 0)}</div>
  <label class="check"><input id="rotate" data-field="rotate" type="checkbox"><span>Allow 90° rotation</span></label>
  <div id="parts">
    <fieldset class="repeat">
      <legend>Part 1</legend>
      ${field("part-0-w", "Width", "in", 30).replace('data-field="part-0-w"', 'data-part="w"')}
      ${field("part-0-h", "Height", "in", 23).replace('data-field="part-0-h"', 'data-part="h"')}
      ${field("part-0-count", "Pieces", "integer", 8).replace('data-field="part-0-count"', 'data-part="count"')}
      <button type="button" class="remove secondary">Remove</button>
    </fieldset>
  </div>
  <p class="row-actions"><button type="button" id="add-part" class="secondary">Add part</button></p>`;
}

function pottingForm() {
  return `<div id="pots">
    <fieldset class="repeat pot" data-shape="rect">
      <legend>Pot group 1</legend>
      <div class="shape-chips" role="radiogroup" aria-label="Pot shape">
        <button type="button" class="chip" data-pot-shape="rect" aria-pressed="true">Rectangular planter</button>
        <button type="button" class="chip" data-pot-shape="cylinder" aria-pressed="false">Cylindrical pot</button>
        <button type="button" class="chip" data-pot-shape="tapered" aria-pressed="false">Tapered pot</button>
      </div>
      <input type="hidden" data-part="shape" value="rect">
      <div class="pair pot-rect">${field("pot-0-length", "Length", "in", 20).replace('data-field="pot-0-length"', 'data-part="length"')}${field("pot-0-width", "Width", "in", 10).replace('data-field="pot-0-width"', 'data-part="width"')}</div>
      <div class="pot-cyl" hidden>${field("pot-0-diameter", "Diameter", "in", 12).replace('data-field="pot-0-diameter"', 'data-part="diameter"')}</div>
      <div class="pair pot-taper" hidden>${field("pot-0-top", "Top diameter", "in", 12).replace('data-field="pot-0-top"', 'data-part="top"')}${field("pot-0-bottom", "Bottom diameter", "in", 8).replace('data-field="pot-0-bottom"', 'data-part="bottom"')}</div>
      ${field("pot-0-depth", "Fill depth", "in", 8).replace('data-field="pot-0-depth"', 'data-part="depth"')}
      ${field("pot-0-qty", "Quantity", "integer", 2).replace('data-field="pot-0-qty"', 'data-part="qty"')}
      <button type="button" class="remove secondary">Remove</button>
    </fieldset>
  </div>
  <p class="row-actions"><button type="button" id="add-pot" class="secondary">Add pot group</button></p>
  ${field("existing", "Existing soil to deduct", "in3", 0)}
  <div id="mix">
    <fieldset class="repeat"><legend>Base mix</legend><label class="check"><input data-part="on" type="checkbox" checked><span>Use this part</span></label>${field("mix-0-ratio", "Ratio", "number", 2).replace('data-field="mix-0-ratio"', 'data-part="ratio"')}<input type="hidden" data-part="name" value="Base mix"></fieldset>
    <fieldset class="repeat"><legend>Compost</legend><label class="check"><input data-part="on" type="checkbox" checked><span>Use this part</span></label>${field("mix-1-ratio", "Ratio", "number", 1).replace('data-field="mix-1-ratio"', 'data-part="ratio"')}<input type="hidden" data-part="name" value="Compost"></fieldset>
    <fieldset class="repeat"><legend>Perlite</legend><label class="check"><input data-part="on" type="checkbox" checked><span>Use this part</span></label>${field("mix-2-ratio", "Ratio", "number", 1).replace('data-field="mix-2-ratio"', 'data-part="ratio"')}<input type="hidden" data-part="name" value="Perlite"></fieldset>
  </div>
  <p class="hint">The mix ratio is a pre-mix volume ratio.</p>
  ${field("bag", "Bag size", "number", 1, `<span class="hint">${esc(EXAMPLE_DENSITY)}</span>`)}
  ${wasteField()}`;
}

function formHtml(tool) {
  if (tool.id === "asphalt") return asphaltForm();
  if (tool.id === "roof-pitch") return roofForm();
  if (tool.id === "concrete-block") return blockForm(tool);
  if (tool.id === "gallery-wall") return galleryForm();
  if (tool.id === "pond-volume") return pondForm();
  if (tool.id === "stud") return studForm(tool);
  if (tool.id === "cutting-list") return cuttingForm();
  return pottingForm();
}

function guideHtml(tool) {
  const guide = BATCH1_GUIDES[tool.id];
  const paras = (items) => items.map((text) => `<p>${esc(text)}</p>`).join("");
  const rows = guide.formulaRows.map(([name, rule]) => `<tr><th>${esc(name)}</th><td>${esc(rule)}</td></tr>`).join("");
  const faqs = tool.faqs.map((item) => `<h3>${esc(item.q)}</h3><p>${esc(item.a)}</p>`).join("");
  return `<section class="guide" id="before-measure"><h2>Before you measure</h2>${paras(guide.before)}</section>
  <section class="guide" id="formula-settings"><h2>Formula &amp; settings table</h2><div class="table-scroll"><table><thead><tr><th>Setting</th><th>How it is used</th></tr></thead><tbody>${rows}</tbody></table></div></section>
  <section class="guide" id="worked-example"><h2>Worked hand-calculation example</h2><p><strong>Before:</strong> ${esc(tool.before)}</p><p><strong>After:</strong> ${esc(tool.after)}</p>${paras(guide.example)}</section>
  <section class="guide" id="how-result"><h2>How to use the result</h2>${paras(guide.how)}</section>
  <section class="guide" id="common-mistakes"><h2>Common mistakes</h2>${paras(guide.mistakes)}${paras(guide.extra)}</section>
  <section class="faq"><h2>Common questions</h2>${faqs}</section>`;
}

export function batch1CalculatorHtml(tool, result) {
  const guide = BATCH1_GUIDES[tool.id];
  const diagram = result.diagram ? `<div class="diagram-scroll">${result.diagram}</div>` : "";
  const sheets = (result.diagrams || []).map((svg) => `<div class="diagram-scroll">${svg}</div>`).join("");
  return `<div id="result-bar" class="result-bar" hidden>
    <p id="result-bar-text"></p>
    <a href="#results" id="result-details">See details</a>
  </div>
  <p class="purpose">${esc(guide.intro)}</p>
  <div class="layout">
    <section class="tool" id="calculator" aria-label="${esc(tool.name)}">
      <p class="stay">Your numbers stay in this browser. Nothing you type is uploaded.</p>
      ${formHtml(tool)}
    </section>
    <section class="results" id="results" aria-live="polite">
      <div class="result-head">
        <h2>Result</h2>
        <p class="row-actions">
          <button type="button" id="load-example" class="secondary">Load example</button>
          <button type="button" id="clear" class="secondary">Clear and start over</button>
          <button type="button" id="reset" class="secondary">Reset defaults</button>
        </p>
      </div>
      <p id="print-summary" class="print-only"></p>
      ${diagram}${sheets}
      <div id="result-list">${statsHtml(result.lines)}</div>
      <div id="layout-table"></div>
      ${notesHtml(tool)}
      <p id="formula" class="formula">${esc(result.formula || "")}</p>
      <p class="save-note">${esc(SAVE_NOTE_BATCH1)}</p>
      <div class="actions">
        <div class="action-group">
          <h3 class="action-title">Take it with you</h3>
          <div class="action-row take-row">
            <button type="button" id="copy-result">Copy shopping list</button>
            ${tool.id === "roof-pitch" || tool.id === "gallery-wall" || tool.id === "cutting-list" ? `<button type="button" id="download-png" class="secondary">Download PNG</button>` : ""}
            <button type="button" id="download-csv" class="secondary">Download CSV</button>
            <button type="button" id="print-page" class="secondary">Print</button>
            <button type="button" id="native-share" class="secondary" hidden>Send result</button>
          </div>
        </div>
        <div class="action-group">
          <h3 class="action-title">Share this tool</h3>
          <div class="action-row share-row">
            <button type="button" id="copy-tool" class="secondary">Copy tool URL</button>
            <a class="as-button secondary" id="share-pinterest" href="https://www.pinterest.com/pin/create/button/" target="_blank" rel="noopener">Pinterest</a>
            <a class="as-button secondary" id="share-facebook" href="https://www.facebook.com/sharer/sharer.php" target="_blank" rel="noopener">Facebook</a>
            <a class="as-button secondary" id="share-reddit" href="https://www.reddit.com/submit" target="_blank" rel="noopener">Reddit</a>
          </div>
        </div>
      </div>
      <p id="action-note" class="hint"></p>
    </section>
  </div>
  ${guideHtml(tool)}`;
}

export function backlinkHtml(tool) {
  if (!tool.backlinks || !tool.backlinks.length) return "";
  const links = tool.backlinks.map((item) => `<a href="${esc(item.href)}">${esc(item.name)}</a>`).join(", ");
  return `<p class="backlinks">Related planning tool${tool.backlinks.length > 1 ? "s" : ""}: ${links}.</p>`;
}
