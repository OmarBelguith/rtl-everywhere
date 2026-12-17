# RTL Everywhere

**Arabic, Persian, Urdu and Hebrew answers that read right, in every AI chat you use.**

AI chat apps render right-to-left text as if it were English. Sentences start on the wrong side, punctuation jumps to the wrong end, lists put their bullets on the left, and one English word like `React` at the start of a sentence flips the whole line. People have asked for a fix in [Claude Code](https://github.com/anthropics/claude-code/issues/38005), [VS Code](https://github.com/microsoft/vscode/issues/246116), [Codex](https://github.com/openai/codex/issues) and [Zed](https://github.com/zed-industries/zed/issues/31102), with hundreds of upvotes.

RTL Everywhere is one small fix that works in the browser **and** in your editor.

**[Try the live demo](https://omarbelguith.github.io/rtl-everywhere/)**: flip the fix on and off, or paste your own text.

![Before and after](docs/demo.gif)

## What it fixes

- Every paragraph, heading, list item, quote and table cell gets its own direction, decided by which script most of its words use. So `React هي مكتبة...` is Arabic, and `Use the Arabic word مرحبا` stays English.
- Code blocks, inline code and math stay left-to-right and never get scrambled.
- Lists and tables mirror properly: bullets and numbers on the right.
- Text that streams in while the model answers is fixed as it arrives.
- The box you type in switches direction as you type.
- Nothing else on the page changes. Turning it off restores the page exactly as it was.

## Where it works

| App | How | Status |
|---|---|---|
| ChatGPT, Claude, Gemini, Google AI Studio, Mistral Le Chat, DeepSeek, Perplexity, Grok, Microsoft Copilot, HuggingChat, Qwen Chat, Meta AI, Poe, NotebookLM | Browser extension (Chrome, Edge, Brave, Arc, Firefox) | ✅ |
| Any other site | Userscript (Tampermonkey / Violentmonkey) | ✅ |
| Claude Code panel in VS Code, Cursor, Windsurf, VSCodium | `npx` patcher | ✅ |
| Codex panel in VS Code, Cursor, Windsurf, VSCodium | `npx` patcher | ✅ |
| GitHub Copilot Chat | | planned |

## Install

### Browser

1. Download `rtl-everywhere-0.1.0.zip` from [Releases](../../releases) and unzip it.
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick the folder.
3. Open any supported chat. The toolbar button lets you turn the fix off per site.

Store listings for Chrome and Firefox are on the way.

### VS Code, Cursor and friends

```bash
npx github:OmarBelguith/rtl-everywhere            # patch Claude Code and Codex wherever they are installed
npx github:OmarBelguith/rtl-everywhere status     # see what is patched
npx github:OmarBelguith/rtl-everywhere unpatch    # undo, restores the original files byte for byte
```

Then run **Developer: Reload Window**. Extensions overwrite their files when they update, so run the patch again after an update.

The patcher only adds a marked block at the top of the chat panel's script. It never touches your settings, your code or anything else in the extension. Use `--dry-run` to see what it would change and `--dir <path>` to point it at a custom extensions folder.

## How it works

`src/rtl-core.js` is the whole fix, about 220 lines with no dependencies. It walks the page, sets `dir` and alignment on text blocks by majority of words, isolates code and math, and watches for new text with a `MutationObserver`. The browser extension, the userscript and the IDE patcher all ship this same file. Its stylesheet is added through `adoptedStyleSheets`, so it also works on pages with a strict Content Security Policy.

## Tests

`tests/corpus/chat.html` is a bidi test page with 18 real chat cases: Arabic, Persian, Hebrew, Urdu, Arabizi, mixed lines that start with an English term, lists, tables, code, streaming text and input boxes. Each case says what direction it should end up with.

```bash
npm install
npx playwright install chromium
npm test                    # 37 checks on the corpus + strict-CSP page, patcher round trip
npm run test:extension      # loads the built extension in Chrome and checks it fixes the corpus
```

If an app still shows broken text, open an issue with a screenshot and the text. Every bug report becomes a new case in the corpus.

## Privacy

No data is collected or sent anywhere. See [PRIVACY.md](PRIVACY.md).

## License

MIT
