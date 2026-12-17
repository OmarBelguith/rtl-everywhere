// Loads the built extension in Chrome and checks it fixes the corpus page.
// The test copy of the manifest also matches file:// URLs.
import { createRequire } from "node:module";
import { cpSync, readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require("playwright")); }
catch { ({ chromium } = require(process.env.PLAYWRIGHT_PATH || "/opt/node-tools/node_modules/playwright")); }

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ext = mkdtempSync(path.join(tmpdir(), "rtle-ext-"));
cpSync(path.join(root, "dist/extension"), ext, { recursive: true });
const m = JSON.parse(readFileSync(path.join(ext, "manifest.json"), "utf8"));
m.content_scripts[0].matches.push("file:///*");
writeFileSync(path.join(ext, "manifest.json"), JSON.stringify(m));

const ctx = await chromium.launchPersistentContext(mkdtempSync(path.join(tmpdir(), "rtle-prof-")), {
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chromium" }),
  headless: true,
  args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, "--allow-file-access-from-files"],
});
const page = await ctx.newPage();
await page.goto(pathToFileURL(path.join(root, "tests/corpus/chat.html")).href);
await page.waitForFunction(() => document.querySelector("[data-rtle]"), null, { timeout: 10000 }).catch(() => {});
const n = await page.evaluate(() => document.querySelectorAll("[data-rtle=rtl]").length);
await ctx.close();
console.log(n > 10 ? `extension: OK (${n} blocks switched to RTL)` : `extension: FAIL (${n} blocks switched)`);
process.exit(n > 10 ? 0 : 1);
