import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { exampleResult, TOOLS } from "../src/catalog.js";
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
  const errors = [];
  const client = cdp(ws);
  ws.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.method === "Runtime.exceptionThrown") {
      errors.push(message.params?.exceptionDetails?.exception?.description || message.params?.exceptionDetails?.text || "exception");
    }
    if (message.method === "Runtime.consoleAPICalled" && message.params?.type === "error") {
      errors.push((message.params.args || []).map((arg) => arg.value || arg.description || "").join(" "));
    }
  });
  await client.send("Page.enable");
  await client.send("Runtime.enable");
  await client.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile,
  });
  return { ws, client, errors };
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
    const routes = [
      "/",
      "/mulch-calculator/",
      "/gravel-calculator/",
      "/tile-calculator/",
      "/roofing-calculator/",
      "/board-and-batten-calculator/",
      "/paint-calculator/",
      "/sod-calculator/",
      "/deck-board-calculator/",
    ];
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
        assert.deepEqual(page.errors, [], `${route} ${width}`);
        if (route === "/") {
          assert.match(metrics.pavers, /951/);
          const search = await evaluate(page.client, `(() => {
            const input = document.getElementById("tool-search");
            input.value = "tile";
            input.dispatchEvent(new Event("input", { bubbles: true }));
            const link = document.querySelector("#search-results a");
            const live = document.getElementById("search-live");
            const circle = document.querySelector('.dim[data-shape="circle"]');
            const bar = document.getElementById("result-bar");
            const share = document.getElementById("native-share");
            return {
              name: link ? link.textContent : "",
              liveTop: live.getBoundingClientRect().top,
              inputBottom: input.getBoundingClientRect().bottom,
              count: document.getElementById("search-count").textContent,
              circleHidden: getComputedStyle(circle).display === "none",
              barDisplay: getComputedStyle(bar).display,
              shareHidden: share.hidden || getComputedStyle(share).display === "none",
              pin: document.getElementById("share-pinterest").href,
            };
          })()`);
          assert.equal(search.name, "Tile Calculator");
          assert.match(search.count, /1 calculator/);
          assert.ok(search.liveTop >= search.inputBottom - 1, JSON.stringify(search));
          assert.ok(search.liveTop < search.inputBottom + 120, JSON.stringify(search));
          assert.equal(search.circleHidden, true);
          assert.equal(search.shareHidden, true);
          assert.equal(search.barDisplay, width === 375 ? "flex" : "none");
          assert.equal(search.pin.includes("media="), true, search.pin);
          const pinUrl = new URL(search.pin);
          assert.equal(pinUrl.searchParams.get("url").includes("?"), false, search.pin);
          const desc = pinUrl.searchParams.get("description") || "";
          assert.equal(desc.includes("undefined"), false, desc);
          assert.equal(desc.includes("951"), false, desc);
        }
        page.ws.close();
      }
    }

    const shapes = await openPage(debugPort, 375, 667, true);
    for (const route of [
      "/mulch-calculator/",
      "/gravel-calculator/",
      "/paver-base-calculator/",
      "/paver-sand-calculator/",
      "/gravel-driveway-calculator/",
      "/rock-calculator/",
      "/sand-calculator/",
      "/soil-calculator/",
    ]) {
      await goto(shapes.client, `${origin}${route}`, "document.getElementById('area-0-length')");
      const hidden = await evaluate(shapes.client, "getComputedStyle(document.querySelector('.dim[data-shape=\"circle\"]')).display");
      assert.equal(hidden, "none", route);
    }
    await goto(shapes.client, `${origin}/pea-gravel-calculator/`, "document.querySelector('[data-part=diameter]')");
    const pea = await evaluate(shapes.client, `({
      length: getComputedStyle(document.querySelector('.dim[data-shape="rect"]')).display,
      diameter: getComputedStyle(document.querySelector('[data-part=diameter]')).display,
    })`);
    assert.equal(pea.length, "none");
    assert.notEqual(pea.diameter, "none");
    await goto(shapes.client, `${origin}/compost-calculator/`, "document.querySelector('[data-part=area]')");
    const compost = await evaluate(shapes.client, `({
      length: getComputedStyle(document.querySelector('.dim[data-shape="rect"]')).display,
      area: getComputedStyle(document.querySelector('[data-part=area]')).display,
    })`);
    assert.equal(compost.length, "none");
    assert.notEqual(compost.area, "none");
    shapes.ws.close();

    const phone = await openPage(debugPort, 375, 812, true);
    for (const [route, sel] of [
      ["/mulch-calculator/", "#thickness"],
      ["/gravel-calculator/", "#thickness"],
      ["/", "#add-area"],
      ["/paint-calculator/", "#windows"],
      ["/roofing-calculator/", "#bundles"],
    ]) {
      await goto(phone.client, `${origin}${route}`, `document.querySelector(${JSON.stringify(sel)})`);
      const hit = await evaluate(phone.client, `(() => {
        const el = document.querySelector(${JSON.stringify(sel)});
        const bar = document.getElementById("result-bar");
        const a = el.getBoundingClientRect();
        const b = bar.getBoundingClientRect();
        const shown = getComputedStyle(bar).display !== "none";
        const overlap = shown && !(a.bottom <= b.top || a.top >= b.bottom || a.right <= b.left || a.left >= b.right);
        return { overlap, shown, bottom: a.bottom, height: window.innerHeight, display: getComputedStyle(bar).display };
      })()`);
      assert.equal(hit.shown, true, `${route} ${JSON.stringify(hit)}`);
      assert.equal(hit.overlap, false, `${route} ${JSON.stringify(hit)}`);
      assert.ok(hit.bottom > 0, `${route} ${JSON.stringify(hit)}`);
    }
    await goto(phone.client, `${origin}/`, "document.getElementById('add-area')");
    const scrolled = await evaluate(phone.client, `(() => {
      const results = document.getElementById("results");
      const gap = results.offsetTop - window.innerHeight - 80;
      window.scrollTo(0, Math.max(160, gap));
      return new Promise((resolve) => {
        setTimeout(() => {
          const shown = getComputedStyle(document.getElementById("result-bar")).display;
          const field = document.getElementById("area-0-length");
          field.focus({ preventScroll: true });
          field.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
          const focused = getComputedStyle(document.getElementById("result-bar")).display;
          window.scrollTo(0, 0);
          setTimeout(() => resolve({
            shown,
            focused,
            top: getComputedStyle(document.getElementById("result-bar")).display,
            y: gap,
          }), 50);
        }, 80);
      });
    })()`);
    assert.equal(scrolled.shown, "flex", JSON.stringify(scrolled));
    assert.equal(scrolled.focused, "flex", JSON.stringify(scrolled));
    assert.equal(scrolled.top, "flex", JSON.stringify(scrolled));
    await goto(phone.client, `${origin}/mulch-calculator/`, "document.getElementById('add-area')");
    const cap = await evaluate(phone.client, `(() => {
      const button = document.getElementById("add-area");
      const wait = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const run = async () => {
        while (document.querySelectorAll("#areas .area").length < 20) {
          button.click();
          await wait();
        }
        await wait();
        const at20 = document.querySelectorAll("#areas .area").length;
        const disabled = button.disabled;
        const noteHidden = document.getElementById("area-cap").hidden;
        button.disabled = false;
        button.click();
        await wait();
        return {
          at20,
          disabled,
          noteHidden,
          after: document.querySelectorAll("#areas .area").length,
          stillDisabled: button.disabled,
        };
      };
      return run();
    })()`);
    assert.equal(cap.at20, 20);
    assert.equal(cap.disabled, true);
    assert.equal(cap.noteHidden, false);
    assert.equal(cap.after, 20);
    assert.equal(cap.stillDisabled, true);
    phone.ws.close();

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
        setTimeout(() => {
          const before = {
            errors: document.querySelectorAll("#calculator .is-error").length,
            text: document.getElementById("result-list").textContent,
          };
          document.getElementById("area-0-length").focus();
          document.getElementById("area-0-length").dispatchEvent(new FocusEvent("blur"));
          setTimeout(() => resolve({
            before,
            after: document.getElementById("result-list").textContent,
          }), 40);
        }, 50);
      });
    })()`);
    assert.equal(cleared.before.errors, 0);
    assert.equal(cleared.before.text.includes("951"), false);
    assert.match(cleared.after, /Type a length like 12/);
    assert.equal(cleared.after.includes("NaN"), false);
    const kept = await evaluate(page.client, `({
      href: location.href,
      paver: document.getElementById("paverL").value,
    })`);
    assert.equal(kept.href.includes("cleared=1"), false);
    assert.notEqual(kept.paver, "");
    const zero = await evaluate(page.client, `(() => {
      const input = document.getElementById("area-0-length");
      input.value = "0";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      const zeroText = document.getElementById("result-list").textContent;
      input.value = ".5";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      return { zeroText, half: input.dataset.canonical };
    })()`);
    assert.match(zero.zeroText, /Enter a number greater than 0/);
    assert.ok(Number(zero.half) > 0);
    const restored = await evaluate(page.client, `(() => new Promise((resolve) => {
      document.getElementById("unit-us").click();
      document.getElementById("clear").click();
      const wait = () => {
        if (document.getElementById("clear").textContent !== "Clear") {
          setTimeout(wait, 20);
          return;
        }
        const length = document.getElementById("area-0-length");
        const width = document.getElementById("area-0-width");
        length.value = "12";
        length.dispatchEvent(new Event("input", { bubbles: true }));
        width.value = "16";
        width.dispatchEvent(new Event("input", { bubbles: true }));
        resolve(document.getElementById("result-list").textContent);
      };
      setTimeout(wait, 40);
    }))()`);
    assert.match(restored, /951/);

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

test("every calculator default, share buttons, and shape chips", { timeout: 180000 }, async () => {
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
    const page = await openPage(debugPort, 375, 812, true);
    for (const width of [375, 1280]) {
      await page.client.send("Emulation.setDeviceMetricsOverride", {
        width,
        height: width === 375 ? 812 : 800,
        deviceScaleFactor: 1,
        mobile: width < 900,
      });
      for (const tool of TOOLS) {
        page.errors.length = 0;
        await goto(page.client, `${origin}${tool.path}`, "document.querySelector('#result-list')");
        const result = exampleResult(tool);
        const seen = await evaluate(page.client, `(() => {
          document.getElementById("unit-us").click();
          const list = document.getElementById("result-list");
          return {
            text: list.innerText,
            errors: list.querySelectorAll(".error").length,
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
          };
        })()`);
        assert.deepEqual(page.errors, [], `${tool.path} ${width}`);
        assert.equal(seen.errors, 0, `${tool.path} ${width} ${seen.text}`);
        assert.equal(seen.text.includes("Type a number"), false, `${tool.path} ${width} ${seen.text}`);
        assert.ok(seen.scrollWidth <= seen.clientWidth + 1, `${tool.path} ${width}`);
        assert.equal(result.ok, true, tool.id);
        for (const line of result.lines) {
          if (!line.value) continue;
          assert.equal(seen.text.includes(line.value), true, `${tool.path} ${width} missing ${line.value}`);
        }
        const copied = await evaluate(page.client, `(() => new Promise((resolve) => {
          let written = "";
          const clip = { writeText: (value) => { written = value; return Promise.resolve(); } };
          Object.defineProperty(navigator, "clipboard", { configurable: true, value: clip });
          document.getElementById("copy-result").click();
          const share = document.getElementById("share-pinterest").href;
          setTimeout(() => resolve({ written, share, note: document.getElementById("action-note").textContent }), 250);
        }))()`);
        assert.equal(copied.note, "Copied", `${tool.path} ${copied.note} ${copied.written}`);
        assert.equal(copied.written.includes("undefined"), false, `${tool.path} ${copied.written}`);
        assert.equal(new URL(copied.share).searchParams.get("url").includes("?"), false, copied.share);
        if (tool.id === "paver") {
          const rows = copied.written.split("\n");
          assert.equal(rows[1], "Pavers: 951");
          assert.equal(rows[2], "Area: 192 sq ft");
        }
        if (tool.id === "cubic-yard" && width === 375) {
          const bar = await evaluate(page.client, "document.getElementById('result-bar-text').textContent");
          assert.match(bar, /2\.778 cu yd/);
        }
        if (tool.id === "tons" && width === 375) {
          const bar = await evaluate(page.client, "document.getElementById('result-bar-text').textContent");
          assert.match(bar, /3\.571 cu yd/);
        }
        if (tool.id === "baseboard" && width === 375) {
          const bar = await evaluate(page.client, "document.getElementById('result-bar-text').textContent");
          assert.match(bar, /7 pieces \(8 ft\)/);
        }
        const metric = await evaluate(page.client, `(() => {
          document.getElementById("unit-metric").click();
          const text = ["#result-list", "#formula", ".same-material", ".defaults"]
            .map((sel) => document.querySelector(sel)?.innerText || "")
            .join("\\n");
          const links = ["share-pinterest", "share-facebook", "share-reddit"].map((id) => document.getElementById(id).href);
          return {
            text,
            links,
            take: Boolean(document.getElementById("native-share").closest(".take-row")),
            tool: Boolean(document.getElementById("copy-tool").closest(".share-row")),
            overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            piece: document.getElementById("piece")?.value || "",
          };
        })()`);
        if (tool.id === "wainscot") assert.equal(metric.piece, "2.4", metric.piece);
        const stripped = metric.text.replace(/\d+(?:\.\d+)? cu ft US order unit/g, "").replace(/sq yd \(US order unit\)/g, "").replace(/\(US order unit\)/g, "");
        assert.equal(/sq ft/i.test(stripped), false, `${tool.path} metric sq ft ${stripped}`);
        assert.equal(/gallons?/i.test(stripped), false, `${tool.path} metric gallons`);
        assert.equal(/\bft\b/i.test(stripped), false, `${tool.path} metric ft ${stripped}`);
        assert.equal(/\binches\b/i.test(stripped), false, `${tool.path} metric inches`);
        assert.equal(/\(\s*in\s*\)/i.test(stripped), false, `${tool.path} metric (in)`);
        assert.ok(metric.overflow <= 1, `${tool.path} metric overflow`);
        assert.equal(metric.take, true);
        assert.equal(metric.tool, true);
        for (const href of metric.links) {
          const params = new URL(href).searchParams;
          const toolUrl = params.get("url") || params.get("u");
          assert.equal(String(toolUrl).includes("?"), false, href);
        }
        assert.deepEqual(page.errors, [], `${tool.path} ${width} metric`);
      }
    }
    await page.client.send("Emulation.setDeviceMetricsOverride", {
      width: 375, height: 812, deviceScaleFactor: 1, mobile: true,
    });
    await goto(page.client, `${origin}/drywall-calculator/`, "document.getElementById('ceiling')");
    const ceiling = await evaluate(page.client, `(() => {
      document.getElementById("unit-us").click();
      const before = document.getElementById("result-list").innerText;
      document.getElementById("ceiling").click();
      const list = document.getElementById("result-list");
      return { before, after: list.innerText, errors: list.querySelectorAll(".error").length };
    })()`);
    assert.match(ceiling.before, /584 sq ft/);
    assert.match(ceiling.before, /642\.4 sq ft/);
    assert.match(ceiling.before, /21/);
    assert.match(ceiling.before, /14/);
    assert.equal(ceiling.errors, 0);
    assert.match(ceiling.after, /416 sq ft/);
    assert.equal(ceiling.after.includes("Type a number"), false, ceiling.after);

    const measure = `(() => {
      document.getElementById("unit-us")?.click();
      const linesOf = (el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const tops = new Set([...range.getClientRects()].filter((rect) => rect.width > 0).map((rect) => Math.round(rect.top)));
        return tops.size;
      };
      const buttons = [...document.querySelectorAll("#results .actions button, #results .actions a.as-button")]
        .filter((el) => !el.hidden && getComputedStyle(el).display !== "none");
      const groups = [];
      for (const el of buttons) {
        const top = Math.round(el.getBoundingClientRect().top);
        const group = groups.find((item) => Math.abs(item.top - top) < 6);
        if (group) group.count += 1;
        else groups.push({ top, count: 1 });
      }
      const chips = [...document.querySelectorAll(".shape-chips .chip")];
      return {
        rows: groups.map((group) => group.count),
        clipped: buttons.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent),
        wrapped: buttons.filter((el) => linesOf(el) > 1).map((el) => el.textContent),
        short: buttons.filter((el) => el.getBoundingClientRect().height < 44).map((el) => el.textContent),
        chipLines: chips.map((el) => linesOf(el)),
        chipHeights: chips.map((el) => Math.round(el.getBoundingClientRect().height)),
        chipTops: chips.map((el) => Math.round(el.getBoundingClientRect().top)),
        chipPad: chips[0] ? parseFloat(getComputedStyle(chips[0]).paddingLeft) : 0,
        chipOverflow: document.querySelector(".shape-chips")
          ? document.querySelector(".shape-chips").scrollWidth - document.querySelector(".shape-chips").clientWidth
          : 0,
        pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        paverOrder: document.body.dataset.tool === "paver"
          ? [...document.querySelectorAll("#result-list > *")].slice(0, 3).map((el) => el.className + " " + el.innerText.replace(/\\s+/g, " ").trim().slice(0, 80))
          : [],
        titles: [...document.querySelectorAll(".action-title")].map((el) => el.textContent),
        fonts: {
          chip: document.querySelector(".shape-chips .chip") ? parseFloat(getComputedStyle(document.querySelector(".shape-chips .chip")).fontSize) : 0,
          button: document.querySelector("#copy-result") ? parseFloat(getComputedStyle(document.querySelector("#copy-result")).fontSize) : 0,
          limits: document.querySelector(".limits") ? parseFloat(getComputedStyle(document.querySelector(".limits")).fontSize) : 16,
          name: document.querySelector(".wordmark") ? parseFloat(getComputedStyle(document.querySelector(".wordmark")).fontSize) : 0,
        },
      };
    })()`;
    for (const width of [375, 390, 430, 1280]) {
      await page.client.send("Emulation.setDeviceMetricsOverride", {
        width, height: width >= 960 ? 800 : 812, deviceScaleFactor: 1, mobile: width < 900,
      });
      for (const route of ["/", "/mulch-calculator/", "/compost-calculator/"]) {
        await goto(page.client, `${origin}${route}`, "document.querySelector('.shape-chips')");
        const box = await evaluate(page.client, measure);
        assert.ok(box.rows.length >= 1 && box.rows.length <= 3, `${route} ${width} rows ${JSON.stringify(box.rows)}`);
        assert.ok(box.rows.every((count) => count >= 2), `${route} ${width} orphan ${JSON.stringify(box.rows)}`);
        assert.deepEqual(box.clipped, [], `${route} ${width}`);
        assert.deepEqual(box.wrapped, [], `${route} ${width}`);
        assert.deepEqual(box.short, [], `${route} ${width}`);
        assert.ok(box.chipLines.every((count) => count === 1), `${route} ${width} chips ${JSON.stringify(box)}`);
        assert.ok(box.chipHeights.every((height) => height === box.chipHeights[0] && height >= 44), `${route} ${width} ${JSON.stringify(box.chipHeights)}`);
        const chipRows = new Set(box.chipTops).size;
        assert.ok(chipRows <= (route.includes("compost") ? 2 : 1), `${route} ${width} chip rows ${box.chipTops}`);
        if (route.includes("compost")) assert.ok(box.chipPad >= 8, `${route} ${width} pad ${box.chipPad}`);
        assert.ok(box.chipOverflow <= 1, `${route} ${width}`);
        assert.ok(box.pageOverflow <= 1, `${route} ${width}`);
        assert.deepEqual(box.titles, ["Take your results", "Share this calculator"]);
        assert.ok(box.fonts.chip >= 16, `${route} ${width} ${JSON.stringify(box.fonts)}`);
        assert.ok(box.fonts.button >= 16, `${route} ${width}`);
        assert.ok(box.fonts.limits >= 16, `${route} ${width}`);
        assert.ok(box.fonts.name >= 16, `${route} ${width}`);
        if (route === "/") {
          assert.match(box.paverOrder[0], /hero/);
          assert.match(box.paverOrder[0], /951/);
          assert.match(box.paverOrder[1], /formula/);
          assert.match(box.paverOrder[1], /192 sq ft × 4\.5 pavers per sq ft = 864, plus 10% for cuts/);
        }
      }
    }
    await page.client.send("Emulation.setDeviceMetricsOverride", {
      width: 1280, height: 800, deviceScaleFactor: 1, mobile: false,
    });
    await goto(page.client, `${origin}/`, "document.getElementById('unit-metric')");
    const metricOrder = await evaluate(page.client, `(() => {
      document.getElementById("unit-metric").click();
      return [...document.querySelectorAll("#result-list > *")].slice(0, 3).map((el) => el.className + " " + el.innerText.replace(/\\s+/g, " ").trim().slice(0, 100));
    })()`);
    assert.match(metricOrder[0], /hero/);
    assert.match(metricOrder[0], /951/);
    assert.match(metricOrder[1], /formula/);
    assert.match(metricOrder[1], /pavers per m²/);
    page.ws.close();
  } finally {
    try { chrome.kill("SIGKILL"); } catch { /* already exited */ }
    await new Promise((resolve) => setTimeout(resolve, 200));
    await new Promise((resolve) => server.close(resolve));
    await rm(outDir, { recursive: true, force: true }).catch(() => {});
    await rm(profile, { recursive: true, force: true }).catch(() => {});
  }
});

test("Send result shares the numbers and calculator links stay bare", { timeout: 180000 }, async () => {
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
    const page = await openPage(debugPort, 375, 812, true);
    await page.client.send("Page.addScriptToEvaluateOnNewDocument", {
      source: "navigator.share = (data) => { window.__shared = data; return Promise.resolve(); };",
    });
    for (const tool of TOOLS) {
      page.errors.length = 0;
      await goto(page.client, `${origin}${tool.path}`, "document.getElementById('native-share')");
      const shared = await evaluate(page.client, `(() => new Promise((resolve) => {
        const button = document.getElementById("native-share");
        const number = document.querySelector("#result-list .stat-value")?.textContent || "";
        button.click();
        setTimeout(() => {
          const links = ["share-pinterest", "share-facebook", "share-reddit"].map((id) => document.getElementById(id).href);
          resolve({
            hidden: button.hidden,
            label: button.textContent,
            inTake: Boolean(button.closest(".take-row")),
            text: window.__shared?.text || "",
            url: window.__shared?.url || "",
            number,
            links,
            overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          });
        }, 250);
      }))()`);
      assert.equal(shared.hidden, false, tool.path);
      assert.equal(shared.label, "Send result");
      assert.equal(shared.inTake, true, tool.path);
      assert.equal(shared.text.includes(shared.number), true, `${tool.path} ${shared.text}`);
      assert.equal(shared.url.includes("?"), true, shared.url);
      assert.ok(shared.overflow <= 1, tool.path);
      for (const href of shared.links) {
        const params = new URL(href).searchParams;
        const toolUrl = params.get("url") || params.get("u");
        assert.equal(String(toolUrl).includes("?"), false, href);
      }
      assert.deepEqual(page.errors, [], tool.path);
    }
    page.ws.close();
  } finally {
    try { chrome.kill("SIGKILL"); } catch { /* already exited */ }
    await new Promise((resolve) => setTimeout(resolve, 200));
    await new Promise((resolve) => server.close(resolve));
    await rm(outDir, { recursive: true, force: true }).catch(() => {});
    await rm(profile, { recursive: true, force: true }).catch(() => {});
  }
});
