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

async function clickAt(client, x, y) {
  await client.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  await client.send("Input.dispatchMouseEvent", {
    type: "mousePressed", x, y, button: "left", clickCount: 1,
  });
  await client.send("Input.dispatchMouseEvent", {
    type: "mouseReleased", x, y, button: "left", clickCount: 1,
  });
}

async function pressEscape(client) {
  await client.send("Input.dispatchKeyEvent", {
    type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27,
  });
  await client.send("Input.dispatchKeyEvent", {
    type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27,
  });
}

const VISIBLE = `function visible(el) {
  if (!el) return false;
  const style = getComputedStyle(el);
  const rect = el.getBoundingClientRect();
  return style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0;
}`;

test("desktop All calculators outside click does not activate underlying controls", { timeout: 120000 }, async () => {
  assert.ok(CHROME, "Chrome is required for the nav UI check");
  const outDir = await mkdtemp(path.join(tmpdir(), "diy-nav-ui-"));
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
    for (const width of [1280, 1024]) {
      const page = await openPage(debugPort, width, 800, false);
      await goto(page.client, `${origin}/mulch-calculator/`, "document.getElementById('area-0-length')");
      const before = await evaluate(page.client, `(() => {
        ${VISIBLE}
        const length = document.getElementById("area-0-length");
        const widthInput = document.getElementById("area-0-width");
        length.value = "18";
        length.dispatchEvent(new Event("input", { bubbles: true }));
        widthInput.value = "9";
        widthInput.dispatchEvent(new Event("input", { bubbles: true }));
        document.querySelector(".all-calc-toggle").click();
        const triangle = [...document.querySelectorAll("[data-shape-choice]")].find((button) => button.textContent === "Triangle");
        triangle.scrollIntoView({ block: "center" });
        const box = triangle.getBoundingClientRect();
        return {
          length: length.value,
          width: widthInput.value,
          panelOpen: !document.getElementById("all-calc-panel").hidden,
          triangleX: box.left + box.width / 2,
          triangleY: box.top + box.height / 2,
          triangleVisible: visible(triangle),
        };
      })()`);
      assert.equal(before.panelOpen, true, `${width} panel should open`);
      assert.equal(before.triangleVisible, true, `${width} Triangle should be visible`);
      await clickAt(page.client, before.triangleX, before.triangleY);
      const afterOutside = await evaluate(page.client, `(() => {
        const rect = document.querySelector('[data-shape-choice="rect"]');
        const triangle = document.querySelector('[data-shape-choice="triangle"]');
        const errors = [...document.querySelectorAll("#result-list .error, .field-error")]
          .map((node) => node.textContent.trim())
          .filter(Boolean);
        return {
          panelHidden: document.getElementById("all-calc-panel").hidden,
          expanded: document.querySelector(".all-calc-toggle").getAttribute("aria-expanded"),
          rectPressed: rect.getAttribute("aria-pressed"),
          trianglePressed: triangle.getAttribute("aria-pressed"),
          shape: document.querySelector("[data-part='shape']").value,
          length: document.getElementById("area-0-length").value,
          width: document.getElementById("area-0-width").value,
          errors,
          result: document.getElementById("result-list").textContent,
        };
      })()`);
      assert.equal(afterOutside.panelHidden, true, `${width} ${JSON.stringify(afterOutside)}`);
      assert.equal(afterOutside.expanded, "false", `${width}`);
      assert.equal(afterOutside.rectPressed, "true", `${width} ${JSON.stringify(afterOutside)}`);
      assert.equal(afterOutside.trianglePressed, "false", `${width}`);
      assert.equal(afterOutside.shape, "rect", `${width}`);
      assert.equal(afterOutside.length, before.length, `${width}`);
      assert.equal(afterOutside.width, before.width, `${width}`);
      assert.deepEqual(afterOutside.errors, [], `${width} ${JSON.stringify(afterOutside)}`);
      assert.equal(afterOutside.result.includes("Enter a length greater than 0"), false, `${width} ${afterOutside.result}`);

      await evaluate(page.client, `document.querySelector(".all-calc-toggle").click()`);
      await pressEscape(page.client);
      const afterEsc = await evaluate(page.client, `({
        panelHidden: document.getElementById("all-calc-panel").hidden,
        expanded: document.querySelector(".all-calc-toggle").getAttribute("aria-expanded"),
      })`);
      assert.equal(afterEsc.panelHidden, true, `${width} Esc should close the panel`);
      assert.equal(afterEsc.expanded, "false", `${width}`);

      await evaluate(page.client, `document.querySelector(".all-calc-toggle").click()`);
      const linkBox = await evaluate(page.client, `(() => {
        const link = document.querySelector('#all-calc-panel a[href="/gravel-calculator/"]');
        link.scrollIntoView({ block: "center" });
        const box = link.getBoundingClientRect();
        return { x: box.left + box.width / 2, y: box.top + box.height / 2, open: !document.getElementById("all-calc-panel").hidden };
      })()`);
      assert.equal(linkBox.open, true, `${width} panel should reopen for link click`);
      await clickAt(page.client, linkBox.x, linkBox.y);
      for (let i = 0; i < 50; i += 1) {
        const arrived = await evaluate(page.client, `location.pathname === "/gravel-calculator/" && !!document.getElementById("area-0-length")`);
        if (arrived) break;
        await new Promise((resolve) => setTimeout(resolve, 100));
        if (i === 49) throw new Error(`${width} panel link did not navigate to gravel`);
      }
      page.ws.close();
    }
  } finally {
    try { chrome.kill("SIGKILL"); } catch { /* already exited */ }
    await new Promise((resolve) => setTimeout(resolve, 200));
    await new Promise((resolve) => server.close(resolve));
    await rm(outDir, { recursive: true, force: true }).catch(() => {});
    await rm(profile, { recursive: true, force: true }).catch(() => {});
  }
});

test("homepage shows one Search calculators box and keeps featured tools", { timeout: 120000 }, async () => {
  assert.ok(CHROME, "Chrome is required for the nav UI check");
  const outDir = await mkdtemp(path.join(tmpdir(), "diy-nav-ui-"));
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
    const featured = [
      "Mulch Calculator",
      "Gravel Calculator",
      "Paint Calculator",
      "Cubic Yard Calculator",
      "Board Foot Calculator",
      "Soil Calculator",
    ];
    for (const [width, height, mobile] of [[1280, 800, false], [1024, 800, false], [375, 812, true]]) {
      const page = await openPage(debugPort, width, height, mobile);
      await goto(page.client, `${origin}/`, "document.getElementById('tool-search') && document.querySelector('h1')");
      const seen = await evaluate(page.client, `(() => {
        ${VISIBLE}
        const searches = [...document.querySelectorAll('input[placeholder="Search calculators"]')]
          .filter((input) => visible(input))
          .map((input) => input.id);
        const featured = [...document.querySelectorAll(".featured a")].map((link) => ({
          name: link.textContent.trim(),
          visible: visible(link),
        }));
        return {
          searches,
          headerVisible: visible(document.getElementById("header-search")),
          homeVisible: visible(document.getElementById("tool-search")),
          featured,
          paver: document.querySelector("h1")?.textContent || "",
          paverVisible: visible(document.querySelector("h1")),
          calculatorVisible: visible(document.getElementById("calculator")),
        };
      })()`);
      assert.equal(seen.searches.length, 1, `${width} ${JSON.stringify(seen)}`);
      if (width >= 960) {
        assert.deepEqual(seen.searches, ["header-search"], `${width} ${JSON.stringify(seen)}`);
        assert.equal(seen.headerVisible, true, `${width}`);
        assert.equal(seen.homeVisible, false, `${width}`);
      } else {
        assert.deepEqual(seen.searches, ["tool-search"], `${width} ${JSON.stringify(seen)}`);
        assert.equal(seen.headerVisible, false, `${width}`);
        assert.equal(seen.homeVisible, true, `${width}`);
      }
      assert.deepEqual(seen.featured.map((item) => item.name), featured, `${width}`);
      assert.equal(seen.featured.every((item) => item.visible), true, `${width} ${JSON.stringify(seen.featured)}`);
      assert.equal(seen.paver, "Paver Calculator", `${width}`);
      assert.equal(seen.paverVisible, true, `${width}`);
      assert.equal(seen.calculatorVisible, true, `${width}`);
      page.ws.close();
    }
  } finally {
    try { chrome.kill("SIGKILL"); } catch { /* already exited */ }
    await new Promise((resolve) => setTimeout(resolve, 200));
    await new Promise((resolve) => server.close(resolve));
    await rm(outDir, { recursive: true, force: true }).catch(() => {});
    await rm(profile, { recursive: true, force: true }).catch(() => {});
  }
});
