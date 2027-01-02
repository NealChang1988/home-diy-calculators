import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { buildSite } from "../scripts/build.js";

const CHROME = [
  process.env.CHROME_PATH,
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
].find((candidate) => candidate && existsSync(candidate));

function serve(root) {
  const server = createServer((req, res) => {
    const url = new URL(req.url || "/", "http://127.0.0.1");
    let pathname = decodeURIComponent(url.pathname);
    if (pathname.endsWith("/")) pathname += "index.html";
    const filePath = path.normalize(path.join(root, pathname));
    const file = [filePath, `${filePath}.html`].find((candidate) => existsSync(candidate) && candidate.startsWith(root));
    if (!file) {
      res.writeHead(404);
      res.end("not found");
      return;
    }
    readFile(file).then((body) => {
      const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8" };
      res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" });
      res.end(body);
    }).catch(() => {
      res.writeHead(404);
      res.end("not found");
    });
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

async function waitJson(url) {
  for (let i = 0; i < 50; i += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) return await response.json();
    } catch {
      /* chrome still starting */
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function cdp(ws) {
  let next = 0;
  const pending = new Map();
  ws.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(JSON.stringify(message.error)));
      else resolve(message.result);
    }
  });
  return {
    send(method, params = {}) {
      const id = ++next;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });
    },
  };
}

async function evaluate(client, expression) {
  const result = await client.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  return result.result.value;
}

async function goto(client, url, ready) {
  await client.send("Page.navigate", { url });
  for (let i = 0; i < 50; i += 1) {
    const done = await evaluate(client, `document.readyState === "complete" && !!(${ready})`);
    if (done) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Page did not load: ${url}`);
}

test("batch 1 QA regressions for gallery, roof pitch, table, and clear", { timeout: 180000 }, async () => {
  assert.ok(CHROME, "Chrome is required for the batch 1 UI check");
  const outDir = await mkdtemp(path.join(tmpdir(), "diy-batch1-ui-"));
  const profile = await mkdtemp(path.join(tmpdir(), "diy-chrome-"));
  await buildSite({ outDir, siteUrl: "http://127.0.0.1" });
  const server = await serve(outDir);
  const { port } = server.address();
  const origin = `http://127.0.0.1:${port}`;
  const debugPort = 9222 + Math.floor(Math.random() * 400);
  const chrome = spawn(CHROME, [
    "--headless=new", "--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu",
    `--remote-debugging-port=${debugPort}`, "--remote-allow-origins=*", `--user-data-dir=${profile}`, "about:blank",
  ], { stdio: "ignore" });

  try {
    await waitJson(`http://127.0.0.1:${debugPort}/json/version`);
    let response = await fetch(`http://127.0.0.1:${debugPort}/json/new?about:blank`);
    if (!response.ok) response = await fetch(`http://127.0.0.1:${debugPort}/json/new?about:blank`, { method: "PUT" });
    const target = await response.json();
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve);
      ws.addEventListener("error", () => reject(new Error("Chrome DevTools socket failed")));
    });
    const client = cdp(ws);
    await client.send("Page.enable");
    await client.send("Runtime.enable");
    await client.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });

    await goto(client, `${origin}/gallery-wall-layout/`, "document.getElementById('frameW')");
    const resized = await evaluate(client, `(() => {
      const set = (id, value) => {
        const el = document.getElementById(id);
        el.value = value;
        el.dispatchEvent(new Event("input", { bubbles: true }));
      };
      set("frameW", "14");
      set("frameH", "12");
      const frame = document.querySelector("#frames [data-part='w']");
      return {
        frameW: frame?.value,
        frameH: document.querySelector("#frames [data-part='h']")?.value,
        result: document.getElementById("result-list").innerText,
        table: document.getElementById("layout-table").innerText,
        svg: document.querySelector("#gallery-stage svg")?.outerHTML || "",
      };
    })()`);
    assert.equal(resized.frameW, "14");
    assert.equal(resized.frameH, "12");
    assert.match(resized.result, /48 in/);
    assert.match(resized.result, /27 in/);
    assert.match(resized.table, /14/);
    assert.match(resized.svg, /width="/);

    const overflow = await evaluate(client, `(() => {
      const el = document.getElementById("frameW");
      el.value = "50";
      el.dispatchEvent(new Event("input", { bubbles: true }));
      return {
        error: document.querySelector("#frameW")?.closest("label")?.querySelector(".field-error")?.textContent
          || document.getElementById("result-list").innerText,
        csv: document.getElementById("download-csv").disabled,
        png: document.getElementById("download-png").disabled,
        copy: document.getElementById("copy-result").disabled,
      };
    })()`);
    assert.match(overflow.error, /outside the wall/);
    assert.equal(overflow.csv, true);
    assert.equal(overflow.png, true);
    assert.equal(overflow.copy, true);

    await client.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await goto(client, `${origin}/gallery-wall-layout/`, "document.getElementById('layout-table')");
    const desktopTable = await evaluate(client, `(() => {
      const wrap = document.querySelector("#layout-table .table-scroll");
      const cells = [...document.querySelectorAll("#layout-table th, #layout-table td")];
      return {
        clipped: cells.filter((cell) => cell.scrollWidth > cell.clientWidth + 1).map((cell) => cell.textContent),
        nail: [...document.querySelectorAll("#layout-table td")].at(-1)?.textContent || "",
        page: document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
        wrap: wrap ? wrap.scrollWidth >= wrap.clientWidth : false,
      };
    })()`);
    assert.deepEqual(desktopTable.clipped, []);
    assert.match(await evaluate(client, `document.getElementById("layout-table").innerText`), /77\.5 in/);
    assert.equal(desktopTable.page, true);

    await client.send("Emulation.setDeviceMetricsOverride", { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
    await goto(client, `${origin}/gallery-wall-layout/`, "document.getElementById('layout-table')");
    const mobileTable = await evaluate(client, `(() => {
      const wrap = document.querySelector("#layout-table .table-scroll");
      const headers = [...document.querySelectorAll("#layout-table th")].map((cell) => cell.textContent);
      return {
        headers,
        overflow: getComputedStyle(wrap).overflowX,
        page: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
        nailVisible: headers.includes("Nail"),
      };
    })()`);
    assert.deepEqual(mobileTable.headers, ["Frame", "Left", "Top", "Width", "Height", "Nail"]);
    assert.equal(mobileTable.overflow, "auto");
    assert.ok(mobileTable.page <= mobileTable.client + 1, JSON.stringify(mobileTable));
    assert.equal(mobileTable.nailVisible, true);

    await client.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await goto(client, `${origin}/roof-pitch-calculator/`, "document.getElementById('rise-unit')");
    const converted = await evaluate(client, `(() => {
      const riseUnit = document.getElementById("rise-unit");
      riseUnit.value = "in";
      riseUnit.dispatchEvent(new Event("change", { bubbles: true }));
      return {
        rise: document.getElementById("rise").value,
        result: document.getElementById("result-list").innerText,
        formula: document.getElementById("formula").textContent,
        diagram: document.querySelector("#results .diagram-scroll.live svg")?.textContent || "",
      };
    })()`);
    assert.equal(converted.rise, "6");
    assert.match(converted.result, /0\.5:12/);
    assert.match(converted.result, /4\.17%/);
    assert.match(converted.result, /2\.39°/);
    assert.match(converted.result, /12\.01 ft/);
    assert.match(converted.result, /6 in/);
    assert.match(converted.result, /12 ft/);
    assert.match(converted.formula, /6 in/);
    assert.match(converted.diagram, /rise 6 in/);
    assert.match(converted.diagram, /run 12 ft/);

    const runUnit = await evaluate(client, `(() => {
      document.getElementById("unit-us").click();
      const resetRise = document.getElementById("rise");
      resetRise.value = "6";
      resetRise.dispatchEvent(new Event("input", { bubbles: true }));
      const select = document.getElementById("run-unit");
      select.value = "in";
      select.dispatchEvent(new Event("change", { bubbles: true }));
      return document.getElementById("result-list").innerText;
    })()`);
    assert.match(runUnit, /6:1|72:12|run 12 in|12 in/);

    await goto(client, `${origin}/roof-pitch-calculator/`, "document.getElementById('rise')");
    const held = await evaluate(client, `(() => {
      document.querySelector('[data-mode="angle"]').click();
      return {
        angle: document.getElementById("angle").value,
        result: document.getElementById("result-list").innerText,
      };
    })()`);
    assert.match(held.result, /6:12/);
    assert.match(held.result, /50\.00%/);
    assert.match(held.result, /6 ft/);
    assert.equal(held.result.includes("6,001"), false);
    assert.equal(held.result.includes("50.01%"), false);

    const edited = await evaluate(client, `(() => {
      const angle = document.getElementById("angle");
      angle.value = "30";
      angle.dispatchEvent(new Event("input", { bubbles: true }));
      const rise = [...document.querySelectorAll("#result-list .stat")].find((node) => node.querySelector(".stat-label")?.textContent === "Rise");
      return {
        result: document.getElementById("result-list").innerText,
        rise: rise?.querySelector(".stat-value")?.textContent || "",
        formula: document.getElementById("formula").textContent,
        diagram: document.querySelector("#results .diagram-scroll.live svg")?.textContent || "",
      };
    })()`);
    assert.match(edited.result, /30\.00°|30°/);
    assert.equal(edited.result.includes("6:12"), false);
    assert.match(edited.rise, /6\.93 ft|6\.928 ft/);
    assert.notEqual(edited.rise, "6 ft");
    assert.match(edited.diagram, /rise 6\.93 ft|rise 6\.928 ft/);
    assert.equal(edited.diagram.includes("rise 6 ft"), false);
    assert.match(edited.formula, /6\.93 ft|6\.928 ft/);
    assert.equal(edited.formula.includes("6 ft ÷ 12 ft"), false);

    const pitched = await evaluate(client, `(() => {
      document.querySelector('[data-mode="ratio"]').click();
      const rise = document.getElementById("ratioRise");
      rise.value = "4";
      rise.dispatchEvent(new Event("input", { bubbles: true }));
      const riseStat = [...document.querySelectorAll("#result-list .stat")].find((node) => node.querySelector(".stat-label")?.textContent === "Rise");
      return {
        rise: riseStat?.querySelector(".stat-value")?.textContent || "",
        formula: document.getElementById("formula").textContent,
        diagram: document.querySelector("#results .diagram-scroll.live svg")?.textContent || "",
      };
    })()`);
    assert.equal(pitched.rise, "4 ft");
    assert.match(pitched.diagram, /rise 4 ft/);
    assert.match(pitched.formula, /4 ft ÷ 12 ft/);

    await goto(client, `${origin}/asphalt-calculator/`, "document.getElementById('thickness')");
    const cleared = await evaluate(client, `(() => {
      const length = document.getElementById("area-0-length");
      length.value = "0";
      length.dispatchEvent(new Event("input", { bubbles: true }));
      const before = document.querySelector(".field-error")?.textContent || document.getElementById("result-list").innerText;
      document.getElementById("clear").click();
      const errors = [...document.querySelectorAll(".field-error")].map((node) => node.textContent).filter(Boolean);
      const copy = document.getElementById("copy-result");
      let written = "";
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: (value) => { written = value; return Promise.resolve(); } } });
      copy.click();
      return {
        before,
        errors,
        disabled: copy.disabled,
        note: document.getElementById("action-note").textContent,
        written,
        result: document.getElementById("result-list").textContent,
      };
    })()`);
    assert.match(cleared.before, /greater than 0|Enter a number/);
    assert.deepEqual(cleared.errors, []);
    assert.equal(cleared.disabled, true);
    assert.equal(cleared.note.includes("Copied"), false);
    assert.equal(cleared.written, "");
    assert.match(cleared.result, /Enter your measurements/);

    ws.close();
  } finally {
    try { chrome.kill("SIGKILL"); } catch { /* already exited */ }
    await new Promise((resolve) => setTimeout(resolve, 200));
    await new Promise((resolve) => server.close(resolve));
    await rm(outDir, { recursive: true, force: true }).catch(() => {});
    await rm(profile, { recursive: true, force: true }).catch(() => {});
  }
});
