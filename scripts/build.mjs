// Builds dist/: the browser extension (Chrome + Firefox zips), the IDE snippet and
// the userscript, all from the single source file src/rtl-core.js.
import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const core = readFileSync(path.join(root, "src/rtl-core.js"), "utf8");
const version = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).version;
const dist = path.join(root, "dist");
rmSync(dist, { recursive: true, force: true });

// 1. extension
const ext = path.join(dist, "extension");
cpSync(path.join(root, "extension"), ext, { recursive: true });
rmSync(path.join(ext, "content-wrapper.js"));
const wrapper = readFileSync(path.join(root, "extension/content-wrapper.js"), "utf8");
writeFileSync(path.join(ext, "content.js"), "window.__rtlEverywhereManual = true;\n" + core + "\n" + wrapper);
const manifest = JSON.parse(readFileSync(path.join(ext, "manifest.json"), "utf8"));
manifest.version = version;
writeFileSync(path.join(ext, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
// popup needs tabs.query for the active URL only: activeTab covers it when the popup opens
try {
  execFileSync("zip", ["-qr", path.join(dist, `rtl-everywhere-${version}.zip`), "."], { cwd: ext });
} catch { console.warn("zip not found: load dist/extension unpacked instead"); }

// 2. IDE snippet (injected by ide/patch.mjs) and userscript (Tampermonkey/Violentmonkey)
mkdirSync(path.join(dist, "ide"), { recursive: true });
writeFileSync(path.join(dist, "ide/rtl-core.js"), core);
const matches = manifest.content_scripts[0].matches.map((m) => `// @match        ${m}`).join("\n");
writeFileSync(path.join(dist, "rtl-everywhere.user.js"),
`// ==UserScript==
// @name         RTL Everywhere for AI chats
// @namespace    https://github.com/OmarBelguith/rtl-everywhere
// @version      ${version}
// @description  Fixes Arabic, Persian, Urdu and Hebrew text in AI chat apps
${matches}
// @grant        none
// ==/UserScript==
${core}`);
console.log(`built dist/ for v${version}`);

// 3. live demo site (GitHub Pages)
const site = path.join(dist, "site");
cpSync(path.join(root, "demo"), site, { recursive: true });
writeFileSync(path.join(site, "rtl-core.js"), core);
cpSync(path.join(root, "extension/icons/icon128.png"), path.join(site, "icon128.png"));
cpSync(path.join(root, "docs/preview.png"), path.join(site, "preview.png"));
console.log("built dist/site (live demo)");
