import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { TOOLS } from "../src/catalog.js";
import { formatCanonical } from "../src/engines.js";
import { buildSite } from "../scripts/build.js";

const CHROME = [
  process.env.CHROME_PATH,
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
].find((candidate) => candidate && existsSync(candidate));

const CONVERTIBLE = new Set(["ft", "in", "area", "coverage", "galCoverage", "density", "rate", "yd3", "ton", "priceYard"]);

function serve(root) {
  const server = createServer((req, res) => {
    const url = new URL(req.url || "/", "http://127.0.0.1");
    let pathname = decodeURIComponent(url.pathname);
    if (pathname.endsWith("/")) pathname += "index.html";
    const filePath = path.normalize(path.join(root, pathname));
    const candidates = [filePath, `${filePath}.html`];
    const file = candidates.find((candidate) => existsSync(candidate) && candidate.startsWith(root));
    if (!file) {
      res.writeHead(404);
      res.end("not found");
      return;
    }
    const types = {
      ".html": "text/html; charset=utf-8",
      ".js": "text/javascript; charset=utf-8",
      ".css": "text/css; charset=utf-8",
    };
    readFile(file).then((body) => {
      res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" });
      res.end(body);
    }).catch(() => {
      res.writeHead(404);
      res.end("not found");
    });
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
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

async function openPage(port) {
  let response = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`);
  if (!response.ok) {
    response = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" });
  }
  if (!response.ok) throw new Error(`Unable to open a Chrome tab (${response.status})`);
  const target = await response.json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve);
    ws.addEventListener("error", () => reject(new Error("Chrome DevTools socket failed")));
  });
  const client = cdp(ws);
  await client.send("Page.enable");
  await client.send("Runtime.enable");
  return { ws, client };
}

async function evaluate(client, expression) {
  const result = await client.send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (result.exceptionDetails) {
    const details = result.exceptionDetails;
    throw new Error(details.exception?.description || details.text || JSON.stringify(details));
  }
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

function fieldDump() {
  return `(() => {
    const visible = (el) => !el.closest("[hidden]");
    const fields = [...document.querySelectorAll("#calculator input[data-kind], #calculator select[data-kind]")]
      .filter((el) => el.dataset.kind !== "select" && el.dataset.kind !== "check" && visible(el))
      .map((el) => ({
        id: el.id,
        kind: el.dataset.kind,
        value: el.value,
        canonical: el.dataset.canonical || "",
        typed: el.dataset.typed || "",
        typedUnit: el.dataset.typedUnit || "",
        label: el.closest("label")?.innerText || "",
      }));
    return {
      unitPressed: document.getElementById("unit-metric")?.getAttribute("aria-pressed"),
      fields,
      result: document.getElementById("result-list")?.innerText || "",
      href: location.href,
    };
  })()`;
}

async function withChrome(run) {
  assert.ok(CHROME, "Chrome is required for the calculator state check");
  const outDir = await mkdtemp(path.join(tmpdir(), "diy-state-"));
  const profile = await mkdtemp(path.join(tmpdir(), "diy-chrome-"));
  await buildSite({ outDir, siteUrl: "http://127.0.0.1" });
  const server = await serve(outDir);
  const { port } = server.address();
  const origin = `http://127.0.0.1:${port}`;
  const debugPort = 9222 + Math.floor(Math.random() * 500);
  const chrome = spawn(CHROME, [
    "--headless=new",
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--disable-gpu",
    `--remote-debugging-port=${debugPort}`,
    "--remote-allow-origins=*",
    `--user-data-dir=${profile}`,
    "about:blank",
  ], { stdio: "ignore" });
  try {
    await waitJson(`http://127.0.0.1:${debugPort}/json/version`);
    const page = await openPage(debugPort);
    await run({ page, origin });
    page.ws.close();
  } finally {
    try { chrome.kill("SIGKILL"); } catch { /* already exited */ }
    await new Promise((resolve) => setTimeout(resolve, 200));
    await new Promise((resolve) => server.close(resolve));
    await rm(outDir, { recursive: true, force: true }).catch(() => {});
    await rm(profile, { recursive: true, force: true }).catch(() => {});
  }
}

function assertConverted(fields, unit, route) {
  for (const field of fields) {
    if (!CONVERTIBLE.has(field.kind) || !field.canonical) continue;
    const expected = formatCanonical(Number(field.canonical), field.kind, unit);
    if (route.includes("wainscoting") && field.id === "piece" && unit === "metric" && Math.abs(Number(field.canonical) - 8) < 1e-6) {
      assert.equal(field.value, "2.4", `${route} ${field.id} ${JSON.stringify(field)}`);
      continue;
    }
    assert.equal(field.value, expected, `${route} ${field.id} ${unit} ${JSON.stringify(field)}`);
  }
}

test("metric reload keeps converted inputs aligned with labels and results", { timeout: 180000 }, async () => {
  await withChrome(async ({ page, origin }) => {
    const cases = [
      {
        route: "/mulch-calculator/",
        ready: "document.getElementById('thickness')",
        fills: [["area-0-length", "25"], ["area-0-width", "12"], ["thickness", "4"]],
        metric: { "area-0-length": "7.62", "area-0-width": "3.6576", thickness: "10.16" },
        us: { "area-0-length": "25", "area-0-width": "12", thickness: "4" },
        result: /27\.87 m²/,
        labels: [/Length \(m\)/, /Width \(m\)/, /Depth \(cm\)/],
      },
      {
        route: "/tile-calculator/",
        ready: "document.getElementById('length')",
        fills: [["length", "15"], ["width", "11"]],
        metric: { length: "4.572", width: "3.3528" },
        us: { length: "15", width: "11" },
        result: /15\.33 m²/,
        labels: [/Length \(m\)/, /Width \(m\)/],
      },
      {
        route: "/paint-calculator/",
        ready: "document.getElementById('length')",
        fills: [["length", "16"], ["width", "10"], ["height", "9"]],
        metric: { length: "4.8768", width: "3.048", height: "2.7432" },
        us: { length: "16", width: "10", height: "9" },
        result: /38\.83 m²/,
        labels: [/Room length \(m\)/, /Room width \(m\)/, /Wall height \(m\)/],
      },
    ];

    for (const sample of cases) {
      await goto(page.client, `${origin}${sample.route}`, sample.ready);
      const switched = await evaluate(page.client, `(() => {
        document.getElementById("unit-us").click();
        const set = (id, value) => {
          const el = document.getElementById(id);
          el.value = value;
          el.dispatchEvent(new Event("input", { bubbles: true }));
        };
        (${JSON.stringify(sample.fills)}).forEach(([id, value]) => set(id, value));
        document.getElementById("unit-metric").click();
        return ${fieldDump()};
      })()`);
      for (const [id, value] of Object.entries(sample.metric)) {
        const field = switched.fields.find((item) => item.id === id);
        assert.equal(field?.value, value, `${sample.route} switch ${id}`);
      }
      assert.match(switched.result, sample.result, sample.route);

      await goto(page.client, switched.href, sample.ready);
      const reloaded = await evaluate(page.client, fieldDump());
      assert.equal(reloaded.unitPressed, "true", sample.route);
      for (const [id, value] of Object.entries(sample.metric)) {
        const field = reloaded.fields.find((item) => item.id === id);
        assert.equal(field?.value, value, `${sample.route} reload ${id} ${JSON.stringify(field)}`);
      }
      for (const label of sample.labels) {
        assert.equal(reloaded.fields.some((field) => label.test(field.label)), true, `${sample.route} ${label}`);
      }
      assert.match(reloaded.result, sample.result, `${sample.route} reload result`);
      assertConverted(reloaded.fields, "metric", sample.route);

      const restored = await evaluate(page.client, `(() => {
        document.getElementById("unit-us").click();
        return ${fieldDump()};
      })()`);
      for (const [id, value] of Object.entries(sample.us)) {
        const field = restored.fields.find((item) => item.id === id);
        assert.equal(field?.value, value, `${sample.route} us ${id}`);
      }
      assertConverted(restored.fields, "us", sample.route);
    }

    for (const tool of TOOLS) {
      await goto(page.client, `${origin}${tool.path}`, "document.querySelector('#result-list')");
      const switched = await evaluate(page.client, `(() => {
        document.getElementById("unit-us").click();
        const bump = (el) => {
          if (!el || el.closest("[hidden]") || !el.value.trim()) return;
          const next = String(Number(el.dataset.canonical || el.value) + (el.dataset.kind === "in" ? 1 : 1));
          if (!Number.isFinite(Number(next))) return;
          el.value = el.dataset.kind === "integer" ? String(Math.round(Number(el.value) || 1)) : next;
          if (el.dataset.kind === "ft" || el.dataset.kind === "in" || el.dataset.kind === "area") {
            el.dispatchEvent(new Event("input", { bubbles: true }));
          }
        };
        document.querySelectorAll("#calculator input[data-kind='ft'], #calculator input[data-kind='in']").forEach(bump);
        document.getElementById("unit-metric").click();
        return ${fieldDump()};
      })()`);
      assert.equal(switched.unitPressed, "true", tool.path);
      assertConverted(switched.fields, "metric", tool.path);
      await goto(page.client, switched.href, "document.querySelector('#result-list')");
      const reloaded = await evaluate(page.client, fieldDump());
      assert.equal(reloaded.unitPressed, "true", `${tool.path} reload unit`);
      assertConverted(reloaded.fields, "metric", `${tool.path} reload`);
      const us = await evaluate(page.client, `(() => {
        document.getElementById("unit-us").click();
        return ${fieldDump()};
      })()`);
      assertConverted(us.fields, "us", `${tool.path} us`);
    }
  });
});

test("Reset to defaults restores depth inputs and ignores a later blur", { timeout: 180000 }, async () => {
  await withChrome(async ({ page, origin }) => {
    async function resetDepth(route, selector, nextValue, expected, unit) {
      await goto(page.client, `${origin}${route}`, `document.querySelector(${JSON.stringify(selector)})`);
      return evaluate(page.client, `(() => new Promise((resolve) => {
        document.getElementById(${JSON.stringify(unit === "metric" ? "unit-metric" : "unit-us")}).click();
        const input = document.querySelector(${JSON.stringify(selector)});
        input.focus();
        input.value = ${JSON.stringify(nextValue)};
        input.dispatchEvent(new Event("input", { bubbles: true }));
        document.getElementById("reset").click();
        const wait = () => {
          if (document.getElementById("reset").textContent !== "Reset to defaults") {
            setTimeout(wait, 20);
            return;
          }
          const afterReset = {
            value: document.querySelector(${JSON.stringify(selector)}).value,
            result: document.getElementById("result-list").innerText,
            href: location.href,
          };
          document.querySelector(${JSON.stringify(selector)}).dispatchEvent(new FocusEvent("blur"));
          setTimeout(() => resolve({
            afterReset,
            afterBlur: {
              value: document.querySelector(${JSON.stringify(selector)}).value,
              result: document.getElementById("result-list").innerText,
              href: location.href,
            },
          }), 40);
        };
        setTimeout(wait, 40);
      }))()`);
    }

    for (const depth of ["4", "5"]) {
      const seen = await resetDepth("/mulch-calculator/", "#thickness", depth, "3", "us");
      assert.equal(seen.afterReset.value, "3", JSON.stringify(seen));
      assert.match(seen.afterReset.result, /0\.741 cu yd/);
      assert.equal(seen.afterReset.href.includes("thickness=3"), true, seen.afterReset.href);
      assert.equal(seen.afterBlur.value, "3", JSON.stringify(seen));
      assert.match(seen.afterBlur.result, /0\.741 cu yd/);
      assert.equal(seen.afterBlur.href.includes("thickness=4") || seen.afterBlur.href.includes("thickness=5"), false, seen.afterBlur.href);
    }

    const metric = await resetDepth("/mulch-calculator/", "#thickness", "12.7", "7.62", "metric");
    assert.equal(metric.afterReset.value, "7.62", JSON.stringify(metric));
    assert.match(metric.afterReset.result, /0\.741 cu yd/);
    assert.equal(metric.afterBlur.value, "7.62", JSON.stringify(metric));

    const others = [
      ["/gravel-calculator/", "#thickness", "5", "3"],
      ["/paver-base-calculator/", "#thickness", "6", "4"],
      ["/soil-calculator/", "#thickness", "8", "12"],
      ["/compost-calculator/", "#thickness", "3", "1"],
      ["/", "#baseIn", "6", "4"],
      ["/", "#sandIn", "2", "1"],
      ["/cubic-yard-calculator/", "#box-0-height", "9", "6"],
      ["/board-foot-calculator/", "#row-0-thickness", "4", "2"],
    ];
    for (const [route, selector, nextValue, expected] of others) {
      const seen = await resetDepth(route, selector, nextValue, expected, "us");
      assert.equal(seen.afterReset.value, expected, `${route} ${selector} ${JSON.stringify(seen)}`);
      assert.equal(seen.afterBlur.value, expected, `${route} ${selector} blur ${JSON.stringify(seen)}`);
    }
  });
});
