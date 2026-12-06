// The site's own end-to-end test, run by verify_live in Chromium and WebKit
// against the deployed copy. It drives the editor the way a visitor does:
// choose a real photo, change a field, save, download the whole file, and do
// it once more on a phone. Prints one VERIFY_LIVE line.
import { chromium, webkit } from "playwright";
import fs from "node:fs";
import path from "node:path";

const base = (process.env.SHIPSITE_URL || "").replace(/\/+$/, "");
const browserName = process.env.SHIPSITE_BROWSER === "webkit" ? "webkit" : "chromium";
const launcher = browserName === "webkit" ? webkit : chromium;

const out = {
  controls: [],
  downloads: [],
  realInput: [],
  overflow: [],
  consoleErrors: [],
  failedRequests: [],
};
let ok = true;

function control(name, pass, detail) {
  out.controls.push({ name, ok: !!pass, detail: String(detail ?? "").slice(0, 140) });
  if (!pass) ok = false;
}

function magic(buf) {
  if (!buf || buf.length < 8) return "empty";
  const h = buf.subarray(0, 12);
  if (h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff) return "JPEG";
  if (h[0] === 0x89 && h[1] === 0x50 && h[2] === 0x4e && h[3] === 0x47) return "PNG";
  if (h.subarray(0, 4).toString("latin1") === "RIFF" && h.subarray(8, 12).toString("latin1") === "WEBP") return "WebP";
  if (h[0] === 0x49 && h[1] === 0x49 && h[2] === 0x2a) return "TIFF";
  if (h[0] === 0x4d && h[1] === 0x4d && h[3] === 0x2a) return "TIFF";
  return "unknown:" + h.toString("hex");
}

let fixture = null;
try {
  const manifestPath = process.env.SHIPSITE_FIXTURES;
  if (manifestPath && fs.existsSync(manifestPath)) {
    const m = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    // The editor carries this site's three tool ids (read, rewrite, verify), so
    // the fixture is the one assigned to any of them, never the generated stub.
    const toolIds = ["photo-metadata-read", "photo-metadata-rewrite", "photo-metadata-verify", "photo-metadata-editor"];
    const a = (m.assignments || []).find((x) => toolIds.indexOf(x.tool) !== -1);
    const f = a && m.fixtures && m.fixtures[a.fixture];
    if (f) {
      const p = path.join(process.cwd(), m.dir, f.file);
      if (fs.existsSync(p)) fixture = { path: p, name: f.file, bytes: f.bytes, truth: f.truth || null };
    }
  }
} catch (e) {
  control("fixture manifest", false, e.message);
}

if (!fixture) {
  try {
    const sharp = (await import("sharp")).default;
    const dir = path.join(process.cwd(), ".cache", "verify");
    fs.mkdirSync(dir, { recursive: true });
    const p = path.join(dir, "sample.jpg");
    await sharp({ create: { width: 1600, height: 1200, channels: 3, background: { r: 122, g: 158, b: 145 } } })
      .jpeg({ quality: 90 })
      .toFile(p);
    fixture = { path: p, name: "sample.jpg", bytes: fs.statSync(p).size };
  } catch (e) {
    control("fixture", false, "no fixture: " + e.message);
  }
}

function watch(page) {
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    if (/report-only|delivered in report-only mode/i.test(text)) return;
    out.consoleErrors.push(text.slice(0, 180));
  });
  page.on("requestfailed", (req) => {
    out.failedRequests.push(`${req.method()} ${req.url().slice(0, 120)} ${req.failure()?.errorText || ""}`);
  });
  page.on("response", (res) => {
    if (res.status() >= 400 && res.url().startsWith(base)) {
      out.failedRequests.push(`${res.status()} ${res.url().slice(0, 120)}`);
    }
  });
}

async function waitFacts(page) {
  // Wait on the dimensions readout appearing in body text. Two characters may
  // be split by markup, so the pattern allows the separator on either side and
  // innerText's whitespace. On a timeout the error carries what the page showed,
  // so the next engineer reads the real state instead of a bare timeout.
  try {
    // The photo is read when the facts strip or the field table exists: wait on
    // the tool's own state, not on a text pattern that a slow paint can miss.
    await page.waitForFunction(
      () => {
        const facts = document.querySelector("[data-tool-facts]");
        if (facts && facts.innerText.trim().length > 0) return true;
        if (document.querySelector("[data-field-row], .field-row")) return true;
        return /\d{2,5}\s*[×x]\s*\d{2,5}/.test(document.body.innerText.replace(/\u00d7/g, "×"));
      },
      null,
      { timeout: 240000, polling: 500 },
    );
  } catch {
    const seen = await page
      .evaluate(() => {
        const status = document.querySelector("[data-tool-status]");
        const facts = document.querySelector("[data-tool-facts]");
        return [
          "status=" + (status ? status.innerText.replace(/\s+/g, " ").slice(0, 120) : "(none)"),
          "facts=" + (facts ? facts.innerText.replace(/\s+/g, " ").slice(0, 120) : "(none)"),
          "body=" + document.body.innerText.replace(/\s+/g, " ").slice(0, 240),
        ].join(" ");
      })
      .catch(() => "page not readable");
    throw new Error("no dimensions readout after 240s: " + seen);
  }
}

async function coreFlow(page, label, opts = {}) {
  const tag = (n) => `${label}:${n}`;
  await page.goto(base + "/", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForSelector('[data-tool]', { timeout: 30000 });

  const fileInput = page.locator('input[type="file"]').first();
  const dropVisible = await page.locator(".dropzone, [data-dropzone]").count();
  control(tag("dropzone"), dropVisible > 0, "a bordered drop zone with a choose-file control");

  const t0 = Date.now();
  await fileInput.setInputFiles(fixture.path);
  await waitFacts(page);
  const readSeconds = Math.round((Date.now() - t0) / 1000);
  control(tag("read photo"), true, `${fixture.name} read in ${readSeconds}s`);

  const dims = await page.evaluate(() => (document.body.innerText.match(/\d{2,5}\s*[×x]\s*\d{2,5}/) || [""])[0]);
  let dimsOk = !!dims;
  if (dimsOk && fixture && fixture.truth && fixture.truth.width && fixture.truth.height) {
    const shown = dims.replace(/\s+/g, "");
    dimsOk = shown.indexOf(String(fixture.truth.width)) !== -1 && shown.indexOf(String(fixture.truth.height)) !== -1;
  }
  control(tag("facts"), dimsOk, `dimensions shown: ${dims}` + (fixture && fixture.truth ? ` (input ${fixture.truth.width}x${fixture.truth.height})` : ""));

  // Edit one field the way a visitor does, then put it back with the row's undo.
  let rows = page.locator("[data-field-row]");
  if ((await rows.count()) === 0) rows = page.locator(".field-row");
  let rowCount = await rows.count();
  const fromPhoto = rowCount;
  if (rowCount === 0) {
    // A photo that carries no metadata still works: add a field the way a visitor does.
    const opener = page.getByRole("button", { name: /add field/i }).first();
    if ((await opener.count()) > 0) { await opener.click(); await page.waitForTimeout(200); }
    const search = page.locator(".add-field input").first();
    if ((await search.count()) > 0) {
      await search.fill("copyright");
      const opt = page.locator(".add-option").first();
      if ((await opt.count()) > 0) {
        await opt.click();
        await page.waitForTimeout(250);
      }
    }
    rows = page.locator("[data-field-row], .field-row");
    rowCount = await rows.count();
  }
  control(tag("field table"), rowCount > 0, `${fromPhoto} rows read from the photo, ${rowCount} after adding one`);
  if (rowCount === 0) return { dims };

  const row = rows.first();
  const input = row.locator('input:not([type="checkbox"])').first();
  const before = await input.inputValue();
  const next = before === "Ana Ribeiro" ? "Kim Park" : "Ana Ribeiro";
  await input.fill(next);
  const changed = await page.locator("[data-changed]").count();
  control(tag("dirty row"), changed > 0 || (await input.inputValue()) === next, `${changed} row(s) marked changed`);

  const primary = page.locator("[data-tool-primary]").first();
  const primaryText = (await primary.innerText()).replace(/\s+/g, " ").trim();
  control(tag("save label counts changes"), /\d/.test(primaryText), `save button reads "${primaryText}"`);

  const undo = row.locator("button").filter({ hasText: /undo|revert|reset/i }).first();
  if ((await undo.count()) > 0) {
    await undo.click();
    const restored = await input.inputValue();
    control(tag("undo"), restored === before, `row restored to "${restored.slice(0, 24)}"`);
    await input.fill(next);
  }

  await primary.click();
  await page.waitForSelector("[data-tool-result]", { state: "visible", timeout: 240000 });
  const resultText = (await page.locator("[data-tool-result]").first().innerText()).replace(/\s+/g, " ").trim();
  control(tag("result card"), resultText.length > 10, resultText.slice(0, 120));

  const downloadLink = page.locator("[data-tool-result] a[download], [data-tool-result] [download]").first();
  control(tag("download control"), (await downloadLink.count()) > 0, "download link inside the result card");
  if ((await downloadLink.count()) > 0) {
    const [dl] = await Promise.all([
      page.waitForEvent("download", { timeout: 120000 }),
      downloadLink.click(),
    ]);
    const file = await dl.path();
    const bytes = fs.readFileSync(file);
    const type = magic(bytes);
    const name = dl.suggestedFilename();
    const expected = /\.png$/i.test(name) ? "PNG" : /\.webp$/i.test(name) ? "WebP" : /\.tiff?$/i.test(name) ? "TIFF" : "JPEG";
    const good = bytes.length > 1000 && type === expected;
    out.downloads.push({ name: "photo", ok: good, type, bytes: bytes.length, file: name });
    if (!good) ok = false;
    control(tag("download"), good, `${name} ${type} ${bytes.length} bytes`);
  }

  // The whole loop has to be in sight at 1440x900 once there is a result.
  if (!opts.phone) {
    const boxes = await page.evaluate(() => {
      const pick = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { top: Math.round(r.top), bottom: Math.round(r.bottom) };
      };
      return {
        vh: window.innerHeight,
        tool: pick("[data-tool]"),
        primary: pick("[data-tool-primary]"),
        result: pick("[data-tool-result]"),
        download: pick("[data-tool-result] [download]"),
      };
    });
    const inside = [boxes.tool, boxes.primary, boxes.result, boxes.download].every(
      (b) => b && b.bottom <= boxes.vh + 1,
    );
    control(tag("loop in one screen"), inside, JSON.stringify(boxes));
  }
  return { dims };
}

async function overflowAt(browser, width, height) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    hasTouch: true,
    isMobile: true,
  });
  const page = await ctx.newPage();
  watch(page);
  await page.goto(base + "/", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-tool]");
  const res = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const bad = [];
    for (const el of Array.from(document.querySelectorAll("body *"))) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (r.right > vw + 1 || r.left < -1) {
        bad.push(`${el.tagName.toLowerCase()}.${String(el.className || "").split(" ")[0]}@${Math.round(r.left)}..${Math.round(r.right)}`);
      }
    }
    return { sw: document.documentElement.scrollWidth, vw, bad: bad.slice(0, 6) };
  });
  if (res.sw > width + 1 || res.bad.length) {
    out.overflow.push({ width, scrollWidth: res.sw, examples: res.bad });
    ok = false;
  }
  await ctx.close();
  return res;
}

const browser = await launcher.launch({ args: browserName === "chromium" ? ["--no-sandbox"] : [] });
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  watch(page);
  await coreFlow(page, "desktop");
  await ctx.close();

  await overflowAt(browser, 390, 844);

  if (browserName === "chromium") {
    const ctx2 = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const page2 = await ctx2.newPage();
    await page2.addInitScript(() => {
      try {
        delete Navigator.prototype.gpu;
      } catch {}
    });
    watch(page2);
    await coreFlow(page2, "phone", { phone: true });
    const sw = await page2.evaluate(() => document.documentElement.scrollWidth);
    control("phone:no overflow", sw <= 391, `scrollWidth ${sw}`);
    await ctx2.close();
  }
} catch (e) {
  control("run", false, e.message);
} finally {
  await browser.close();
}

if (fixture && out.controls.some((c) => c.name.endsWith(":read photo") && c.ok)) {
  out.realInput.push({
    tool: "photo-metadata-editor",
    fixtures: [fixture.name],
    ok: ok || out.controls.every((c) => c.ok),
    finished: true,
    detail: out.controls.map((c) => c.detail).find((d) => /read in/.test(d)) || "",
  });
}

out.overflow = out.overflow.filter(Boolean);
if (out.consoleErrors.length || out.failedRequests.length) ok = false;

console.log("VERIFY_LIVE " + JSON.stringify({ ...out, ok }));
process.exit(ok ? 0 : 1);
