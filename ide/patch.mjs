#!/usr/bin/env node
// RTL Everywhere for IDE chat panels.
//
// Adds the RTL fix to the chat webviews of these VS Code extensions, in VS Code,
// Cursor, Windsurf, VSCodium and remote servers:
//   - Claude Code  (anthropic.claude-code)   webview/index.js
//   - Codex        (openai.chatgpt)          first module script of webview/index.html
//
//   npx rtl-everywhere            patch every install it finds
//   npx rtl-everywhere status     show what is patched
//   npx rtl-everywhere unpatch    remove the fix (restores files byte for byte)
//   options: --dir <extensions dir> (repeatable), --dry-run
//
// Extensions replace their files when they update, so run it again after an update.
// Then reload the window (Command Palette: "Developer: Reload Window").
import { existsSync, readdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const CORE_PATHS = [path.join(here, "../src/rtl-core.js"), path.join(here, "../dist/ide/rtl-core.js")];
const START = "/*<RTL-EVERYWHERE>*/";
const END = "/*</RTL-EVERYWHERE>*/";

const DEFAULT_DIRS = [
  ".vscode/extensions", ".vscode-insiders/extensions", ".cursor/extensions", ".windsurf/extensions",
  ".vscode-oss/extensions", ".vscode-server/extensions", ".cursor-server/extensions",
  ".vscode-server-insiders/extensions", ".antigravity/extensions", ".kiro/extensions", ".trae/extensions",
].map((d) => path.join(homedir(), d));

// How to find the webview bundle of each supported extension.
const TARGETS = [
  { id: "anthropic.claude-code", name: "Claude Code", find: (dir) => path.join(dir, "webview/index.js") },
  {
    id: "openai.chatgpt", name: "Codex",
    find: (dir) => {
      const html = path.join(dir, "webview/index.html");
      if (!existsSync(html)) return null;
      const m = readFileSync(html, "utf8").match(/<script[^>]*type="module"[^>]*src="\.?\/?([^"]+\.js)"/);
      return m ? path.join(dir, "webview", m[1]) : null;
    },
  },
];

// The fix goes at the very top of the bundle, so it runs even if the app's own
// code throws later. Bundles here have no "use strict" prologue to displace, and
// ES module imports are hoisted, so code before them is valid.
export function strip(text) {
  if (!text.startsWith(START)) return text;
  const j = text.indexOf(END + "\n");
  return j === -1 ? text : text.slice(j + END.length + 1);
}

export function inject(text, core, version) {
  const head = `${START}\n/* RTL Everywhere ${version}: https://github.com/OmarBelguith/rtl-everywhere */\n`;
  return head + core + `\n;${END}\n` + strip(text);
}

export function findInstalls(dirs) {
  const found = [];
  for (const base of dirs) {
    if (!existsSync(base)) continue;
    for (const entry of readdirSync(base)) {
      const t = TARGETS.find((t) => entry.toLowerCase().startsWith(t.id + "-"));
      if (!t) continue;
      const dir = path.join(base, entry);
      if (!statSync(dir).isDirectory()) continue;
      const file = t.find(dir);
      if (file && existsSync(file)) found.push({ ...t, dir, file, patched: readFileSync(file, "utf8").startsWith(START) });
    }
  }
  return found;
}

function main(argv) {
  const cmd = ["status", "unpatch", "patch"].find((c) => argv.includes(c)) || "patch";
  const dry = argv.includes("--dry-run");
  const dirs = [];
  argv.forEach((a, i) => { if (a === "--dir" && argv[i + 1]) dirs.push(path.resolve(argv[i + 1])); });
  const corePath = CORE_PATHS.find(existsSync);
  const core = readFileSync(corePath, "utf8");
  const version = (core.match(/core v([\d.]+)/) || [])[1] || "dev";

  const installs = findInstalls(dirs.length ? dirs : DEFAULT_DIRS);
  if (!installs.length) {
    console.log("No Claude Code or Codex extension found. Use --dir <path to an extensions folder>.");
    return 1;
  }
  for (const it of installs) {
    const label = `${it.name.padEnd(12)} ${path.basename(it.dir)}  (${path.dirname(it.dir)})`;
    if (cmd === "status") { console.log(`${it.patched ? "patched  " : "unpatched"} ${label}`); continue; }
    const text = readFileSync(it.file, "utf8");
    const out = cmd === "unpatch" ? strip(text) : inject(text, core, version);
    if (out === text) { console.log(`unchanged ${label}`); continue; }
    if (!dry) writeFileSync(it.file, out);
    console.log(`${dry ? "would " : ""}${cmd === "unpatch" ? "unpatch" : "patch  "} ${label}`);
  }
  if (cmd !== "status" && !dry) console.log('\nReload the window: Command Palette > "Developer: Reload Window".');
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) process.exit(main(process.argv.slice(2)));
