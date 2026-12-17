// Checks the IDE patcher on fake extension folders shaped like the real ones.
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { findInstalls, inject, strip } from "../ide/patch.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const base = mkdtempSync(path.join(tmpdir(), "rtle-patch-"));
const cc = path.join(base, "anthropic.claude-code-9.9.9");
const cx = path.join(base, "openai.chatgpt-1.2.3");
mkdirSync(path.join(cc, "webview"), { recursive: true });
mkdirSync(path.join(cx, "webview/assets"), { recursive: true });
const ccOrig = "var a=1;console.log(a);\n";
const cxOrig = "export const x=1;\n";
writeFileSync(path.join(cc, "webview/index.js"), ccOrig);
writeFileSync(path.join(cx, "webview/index.html"), '<script type="module" src="./assets/main.abc.js"></script><script type="module" src="./assets/other.js"></script>');
writeFileSync(path.join(cx, "webview/assets/main.abc.js"), cxOrig);
writeFileSync(path.join(base, "unrelated-1.0.0"), "");

const found = findInstalls([base]);
assert.deepEqual(found.map((f) => f.name).sort(), ["Claude Code", "Codex"]);
assert.equal(found.find((f) => f.name === "Codex").file, path.join(cx, "webview/assets/main.abc.js"));

const cli = (...a) => execFileSync("node", [path.join(root, "ide/patch.mjs"), ...a, "--dir", base], { encoding: "utf8" });
cli("--dry-run");
assert.equal(readFileSync(path.join(cc, "webview/index.js"), "utf8"), ccOrig, "dry run must not write");
cli();
cli(); // twice: must stay a single copy
const patched = readFileSync(path.join(cc, "webview/index.js"), "utf8");
assert.equal(patched.split("<RTL-EVERYWHERE>").length, 2, "exactly one injected block");
assert.ok(patched.endsWith(ccOrig));
assert.match(cli("status"), /patched\s+Claude Code/);
cli("unpatch");
assert.equal(readFileSync(path.join(cc, "webview/index.js"), "utf8"), ccOrig);
assert.equal(readFileSync(path.join(cx, "webview/assets/main.abc.js"), "utf8"), cxOrig);
assert.equal(strip(inject("x", "core", "0")), "x");
console.log("patcher: all checks passed");
