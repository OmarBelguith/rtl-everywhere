// Runs the bidi corpus in a real browser and checks every data-expect element.
// Usage: node tests/run.mjs [--screenshots]
// Needs Playwright (npm i -D playwright, then npx playwright install chromium),
// or set CHROME_PATH to an installed Chrome.
import { createRequire } from "node:module";
import { readFileSync, mkdirSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require("playwright")); }
catch { ({ chromium } = require(process.env.PLAYWRIGHT_PATH || "/opt/node-tools/node_modules/playwright")); }

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const core = readFileSync(path.join(root, "src/rtl-core.js"), "utf8");
const corpus = pathToFileURL(path.join(root, "tests/corpus/chat.html")).href;
const shots = process.argv.includes("--screenshots");

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const page = await browser.newPage({ viewport: { width: 820, height: 900 }, deviceScaleFactor: 2 });
await page.goto(corpus);
if (shots) {
  mkdirSync(path.join(root, "docs"), { recursive: true });
  await page.screenshot({ path: path.join(root, "docs/before.png"), fullPage: true });
}
await page.addScriptTag({ content: core });
await page.evaluate(() => window.runDynamicCases());
if (shots) await page.screenshot({ path: path.join(root, "docs/after.png"), fullPage: true });

const results = await page.evaluate(() =>
  [...document.querySelectorAll("[data-expect],[data-untouched]")].map((el) => {
    let c = el.previousElementSibling, n = el;
    while (!(c && c.classList && c.classList.contains("case"))) {
      if (c) c = c.previousElementSibling; else { n = n.parentElement; c = n && n.previousElementSibling; }
      if (!n) break;
    }
    return {
      case: c ? c.textContent.trim() : "?",
      tag: el.tagName.toLowerCase() + (el.id ? "#" + el.id : ""),
      text: (el.value || el.textContent || "").trim().slice(0, 40),
      expect: el.getAttribute("data-expect"),
      untouched: el.hasAttribute("data-untouched"),
      got: getComputedStyle(el).direction,
      dirAttr: el.getAttribute("dir"),
    };
  })
);

// Under a strict CSP (like IDE webviews) the stylesheet must still apply.
const csp = await browser.newPage();
const cspErrors = [];
csp.on("console", (m) => { if (/Content Security Policy/i.test(m.text())) cspErrors.push(m.text()); });
await csp.goto(pathToFileURL(path.join(root, "tests/corpus/csp.html")).href);
await csp.waitForFunction(() => window.__rtlEverywhere, null, { timeout: 5000 });
const cspResult = await csp.evaluate(() => ({
  p: getComputedStyle(document.getElementById("p")).direction,
  code: getComputedStyle(document.getElementById("c")).direction,
  ulPad: getComputedStyle(document.getElementById("ul")).paddingRight,
}));
results.push({ case: "CSP page (IDE webview policy)", tag: "p", text: "", expect: "rtl", got: cspResult.p });
results.push({ case: "CSP page: inline code isolated by the stylesheet", tag: "code", text: "", expect: "ltr", got: cspResult.code });
if (cspErrors.length) results.push({ case: "CSP violations: " + cspErrors.join(" | "), tag: "-", text: "", expect: "none", got: "violation" });

// The fix must also be fully reversible.
const leftovers = await page.evaluate(() => { window.__rtlEverywhere.stop(); return document.querySelectorAll("[data-rtle],[dir]").length; });
await browser.close();

let failed = 0;
for (const r of results) {
  const problems = [];
  if (r.expect && r.got !== r.expect) problems.push(`direction ${r.got}, expected ${r.expect}`);
  if (r.untouched && r.dirAttr) problems.push(`dir="${r.dirAttr}" was added to text that must stay untouched`);
  if (problems.length) { failed++; console.log(`FAIL ${r.case} | <${r.tag}> "${r.text}" | ${problems.join("; ")}`); }
}
if (leftovers) { failed++; console.log(`FAIL stop() left ${leftovers} dir attributes behind`); }
console.log(`${results.length - failed}/${results.length} checks passed${leftovers ? "" : ", stop() fully reverts"}`);
process.exit(failed ? 1 : 0);
