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
      ".svg": "image/svg+xml",
      ".png": "image/png",
      ".webmanifest": "application/manifest+json",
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

async function openPage(port, width, height, mobile) {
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
  await client.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile,
  });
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

test("home and three calculators have no horizontal overflow at 375 and 1280", { timeout: 120000 }, async () => {
  assert.ok(CHROME, "Chrome is required for the layout check");
  const outDir = await mkdtemp(path.join(tmpdir(), "diy-layout-"));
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
    const routes = ["/", "/mulch-calculator/", "/paint-calculator/", "/board-and-batten-calculator/"];
    for (const [width, height, mobile] of [[375, 667, true], [1280, 800, false]]) {
      for (const route of routes) {
        const page = await openPage(debugPort, width, height, mobile);
        await goto(page.client, `${origin}${route}`, "document.querySelector('h1')");
        const metrics = await evaluate(page.client, `(() => {
          const h1 = document.querySelector("h1").getBoundingClientRect();
          const first = document.querySelector("#area-0-length, #length, #area, #wall");
          const box = first ? first.getBoundingClientRect() : null;
          const button = document.querySelector("button");
          return {
            width: window.innerWidth,
            height: window.innerHeight,
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
            font: parseFloat(getComputedStyle(document.body).fontSize),
            button: button ? button.getBoundingClientRect().height : 0,
            h1Top: h1.top,
            h1Bottom: h1.bottom,
            inputTop: box ? box.top : null,
            inputBottom: box ? box.bottom : null,
            title: document.title,
            pavers: document.body.dataset.tool === "paver" ? document.querySelector("#result-list").textContent : "",
            text: document.body.innerText,
          };
        })()`);
        assert.equal(metrics.width, width, route);
        assert.ok(metrics.scrollWidth <= metrics.clientWidth + 1, `${route} ${width} ${JSON.stringify(metrics)}`);
        assert.ok(metrics.font >= 16, `${route} font ${metrics.font}`);
        assert.ok(metrics.button >= 44, `${route} button ${metrics.button}`);
        assert.equal(metrics.text.includes("NaN"), false, route);
        assert.equal(metrics.text.includes("Infinity"), false, route);
        if (width === 375) {
          assert.ok(metrics.h1Top >= 0 && metrics.h1Bottom <= metrics.height, `${route} h1 ${JSON.stringify(metrics)}`);
          assert.ok(metrics.inputTop >= 0 && metrics.inputBottom <= metrics.height, `${route} input ${JSON.stringify(metrics)}`);
        }
        if (route === "/") assert.match(metrics.pavers, /951/);
        page.ws.close();
      }
    }

    const page = await openPage(debugPort, 375, 667, true);
    await goto(page.client, `${origin}/`, "document.getElementById('area-0-length')");
    const toggled = await evaluate(page.client, `(() => {
      document.getElementById("unit-metric").click();
      return {
        pavers: document.querySelector("#result-list").textContent,
        area: document.querySelector("#result-list").textContent,
        length: document.getElementById("area-0-length").value,
        pressed: document.getElementById("unit-metric").getAttribute("aria-pressed"),
      };
    })()`);
    assert.equal(toggled.pressed, "true");
    assert.match(toggled.pavers, /951/);
    assert.match(toggled.area, /m²/);
    assert.notEqual(toggled.length, "12");

    const cleared = await evaluate(page.client, `(() => {
      document.getElementById("clear").click();
      return new Promise((resolve) => {
        setTimeout(() => resolve(document.getElementById("result-list").textContent), 50);
      });
    })()`);
    assert.match(cleared, /Enter a number/);
    assert.equal(cleared.includes("NaN"), false);
    assert.equal(cleared.includes("951"), false);

    const copied = await evaluate(page.client, `(() => {
      document.getElementById("reset").click();
      return new Promise((resolve) => {
        const start = Date.now();
        const wait = () => {
          const text = document.getElementById("result-list").textContent || "";
          if (!text.includes("951") && Date.now() - start < 1000) {
            setTimeout(wait, 20);
            return;
          }
          const button = document.getElementById("copy-result");
          let written = "";
          const clip = { writeText: (value) => { written = value; return Promise.resolve(); } };
          Object.defineProperty(navigator, "clipboard", { configurable: true, value: clip });
          button.click();
          const during = button.textContent;
          setTimeout(() => resolve({
            during,
            after: button.textContent,
            written,
            text,
            note: document.getElementById("action-note").textContent,
          }), 200);
        };
        wait();
      });
    })()`);
    assert.equal(copied.during, "Copying…", JSON.stringify(copied));
    assert.match(copied.written, /951/, JSON.stringify(copied));
    assert.match(copied.written, /https?:\/\/127\.0\.0\.1:\d+\//, JSON.stringify(copied));
    page.ws.close();
  } finally {
    try { chrome.kill("SIGKILL"); } catch { /* already exited */ }
    await new Promise((resolve) => setTimeout(resolve, 200));
    await new Promise((resolve) => server.close(resolve));
    await rm(outDir, { recursive: true, force: true }).catch(() => {});
    await rm(profile, { recursive: true, force: true }).catch(() => {});
  }
});
