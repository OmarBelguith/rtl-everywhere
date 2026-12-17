/*! RTL Everywhere core v0.1.0 | MIT | https://github.com/OmarBelguith/rtl-everywhere
 *
 * Fixes right-to-left text (Arabic, Persian, Urdu, Hebrew...) in AI chat UIs that
 * render everything left-to-right. Works on any page, no site-specific selectors:
 *
 *   - every text block (paragraph, heading, list item, quote, table cell) gets the
 *     direction of its first strong character, like the HTML dir="auto" rule,
 *     but set explicitly so alignment, bullets and indentation follow it
 *   - lists and tables take the direction of their first item
 *   - code blocks and inline code always stay left-to-right and isolated, so an
 *     English identifier inside an Arabic sentence does not reorder the sentence
 *   - text inputs and editable boxes switch direction as you type
 *   - pure left-to-right text is never touched, so English pages look the same
 *
 * It only sets dir attributes and one small stylesheet. It never reads, stores or
 * sends page content anywhere.
 */
(function (global) {
  "use strict";

  if (global.__rtlEverywhere) return; // injected twice (extension + patch): keep one

  // Strong RTL: Hebrew, Arabic, Syriac, Thaana, NKo, Samaritan, Mandaic, Arabic
  // supplements and presentation forms. Strong LTR: Latin, Greek, Cyrillic, CJK...
  // (letters only; digits and punctuation are neutral, as in the Unicode bidi rules)
  const RTL = "\u0590-\u05FF\u0600-\u07BF\u07C0-\u085F\u0860-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF";
  const LTR = "A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u052F\u1E00-\u1FFF\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF";
  const FIRST_STRONG = new RegExp("[" + RTL + LTR + "]");
  const IS_RTL_CHAR = new RegExp("[" + RTL + "]");
  const HAS_RTL = IS_RTL_CHAR;

  const BLOCKS = "p,h1,h2,h3,h4,h5,h6,li,blockquote,td,th,dd,dt,figcaption,summary,label";
  const CONTAINERS = "ul,ol,table";
  const INPUTS = "textarea,input[type=text],input[type=search],input:not([type]),[contenteditable=''],[contenteditable=true],[contenteditable=plaintext-only],[role=textbox]";
  const CODE = "pre,code,kbd,samp,.katex,.MathJax,mjx-container,math";
  const MARK = "data-rtle"; // marks elements we changed, so we can undo and skip

  // Text of an element without code, which must not decide the direction.
  function proseText(el) {
    if (!el.querySelector(CODE)) return el.textContent || "";
    let out = "";
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement && n.parentElement.closest(CODE) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      out += n.data;
      if (out.length > 400) break;
    }
    return out;
  }

  const RTL_WORD = new RegExp("[" + RTL + "]+", "g");
  const LTR_WORD = new RegExp("[" + LTR + "]+", "g");

  // Direction of a block. Plain dir="auto" uses the first strong letter only, so
  // an Arabic sentence that starts with "React" or "Python" comes out left-to-right.
  // Here the majority of WORDS wins (not letters: Arabic script omits short vowels,
  // so letter counts favour English); on a tie the first strong letter decides.
  function directionOf(text) {
    text = (text || "").slice(0, 600);
    const r = (text.match(RTL_WORD) || []).length;
    const l = (text.match(LTR_WORD) || []).length;
    if (!r && !l) return null; // only digits/punctuation: leave it alone
    if (r !== l) return r > l ? "rtl" : "ltr";
    const m = FIRST_STRONG.exec(text);
    return IS_RTL_CHAR.test(m[0]) ? "rtl" : "ltr";
  }

  function setDir(el, dir) {
    if (el.getAttribute(MARK) === dir && el.getAttribute("dir") === dir) return;
    if (!el.hasAttribute(MARK) && el.hasAttribute("dir")) el.setAttribute(MARK + "-orig", el.getAttribute("dir"));
    el.setAttribute("dir", dir);
    el.setAttribute(MARK, dir);
  }

  function clearDir(el) {
    if (!el.hasAttribute(MARK)) return;
    const orig = el.getAttribute(MARK + "-orig");
    if (orig !== null) el.setAttribute("dir", orig);
    else el.removeAttribute("dir");
    el.removeAttribute(MARK);
    el.removeAttribute(MARK + "-orig");
  }

  function fixBlock(el) {
    if (el.closest(CODE) || el.closest("[" + MARK + "-skip]")) return;
    const text = proseText(el);
    if (!HAS_RTL.test(text)) {
      // never touched pure-LTR text, except to undo our own earlier change
      if (el.getAttribute(MARK) === "rtl") clearDir(el);
      return;
    }
    const dir = directionOf(text);
    if (dir) setDir(el, dir);
  }

  function fixContainer(el) {
    if (el.closest(CODE)) return;
    const first = el.querySelector("li,th,td");
    const dir = first ? directionOf(proseText(first)) : null;
    if (dir === "rtl") setDir(el, "rtl");
    else if (el.getAttribute(MARK) === "rtl") clearDir(el);
  }

  // A <div> that holds text directly (many chat apps skip <p>).
  function fixTextDivs(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (HAS_RTL.test(n.data) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP),
    });
    const seen = new Set();
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const host = n.parentElement && n.parentElement.closest("div,span,section,article");
      if (!host || seen.has(host) || host.closest(CODE) || host.closest(BLOCKS)) continue;
      // only the nearest block-level holder of the text
      const block = host.tagName === "SPAN" ? host.closest("div,section,article") : host;
      if (!block || seen.has(block) || block.querySelector(BLOCKS)) continue;
      seen.add(block);
      fixBlock(block);
    }
  }

  function fixInput(el) {
    const value = el.value !== undefined && el.tagName !== "DIV" ? el.value : el.textContent;
    if (HAS_RTL.test(value || "")) setDir(el, directionOf(value) || "rtl");
    else if (el.getAttribute(MARK) === "rtl") clearDir(el);
  }

  function scan(root) {
    if (!root || root.nodeType !== 1) return;
    if (root.matches && root.matches(BLOCKS)) fixBlock(root);
    root.querySelectorAll(BLOCKS).forEach(fixBlock);
    if (root.matches && root.matches(CONTAINERS)) fixContainer(root);
    root.querySelectorAll(CONTAINERS).forEach(fixContainer);
    fixTextDivs(root);
    root.querySelectorAll(INPUTS).forEach(fixInput);
  }

  const STYLE = `
[${MARK}=rtl]{text-align:start}
[${MARK}=rtl] :is(code,kbd,samp):not(pre *){direction:ltr;unicode-bidi:isolate}
[${MARK}=rtl] pre,[${MARK}=rtl] pre *{direction:ltr;text-align:left;unicode-bidi:isolate}
ul[${MARK}=rtl],ol[${MARK}=rtl]{padding-inline-start:1.6em;padding-left:0;padding-right:1.6em}
pre:has(+ [${MARK}=rtl]),[${MARK}=rtl] + pre{direction:ltr}
`;

  // A constructable stylesheet works under strict Content-Security-Policy (IDE
  // webviews only allow nonce'd <style> tags); fall back to <style> elsewhere.
  let sheet = null;
  function addStyle() {
    try {
      if (!sheet) { sheet = new CSSStyleSheet(); sheet.replaceSync(STYLE); }
      if (!document.adoptedStyleSheets.includes(sheet)) document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
      return;
    } catch (e) { /* older engines */ }
    if (document.getElementById("rtl-everywhere-style")) return;
    const s = document.createElement("style");
    s.id = "rtl-everywhere-style";
    s.textContent = STYLE;
    (document.head || document.documentElement).appendChild(s);
  }

  function removeStyle() {
    if (sheet) document.adoptedStyleSheets = document.adoptedStyleSheets.filter((x) => x !== sheet);
    const s = document.getElementById("rtl-everywhere-style");
    if (s) s.remove();
  }

  let observer = null;
  let pending = new Set();
  let scheduled = false;

  function flush() {
    scheduled = false;
    const roots = pending;
    pending = new Set();
    roots.forEach((r) => scan(r.nodeType === 1 ? r : r.parentElement));
  }

  function queue(node) {
    if (!node) return;
    // re-check the nearest block: streaming answers add text in small pieces
    const el = node.nodeType === 1 ? node : node.parentElement;
    if (!el) return;
    pending.add(el.closest(BLOCKS + "," + CONTAINERS + ",div") || el);
    if (!scheduled) {
      scheduled = true;
      (global.requestAnimationFrame || setTimeout)(flush);
    }
  }

  function onInput(e) {
    const t = e.target;
    if (t && t.matches && t.matches(INPUTS)) fixInput(t);
  }

  function start() {
    if (observer) return;
    addStyle();
    scan(document.body || document.documentElement);
    observer = new MutationObserver((records) => {
      for (const r of records) {
        if (r.type === "characterData") queue(r.target);
        else r.addedNodes.forEach(queue);
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
    document.addEventListener("input", onInput, true);
  }

  function stop() {
    if (observer) observer.disconnect();
    observer = null;
    document.removeEventListener("input", onInput, true);
    document.querySelectorAll("[" + MARK + "]").forEach(clearDir);
    removeStyle();
  }

  global.__rtlEverywhere = { start, stop, scan, directionOf, version: "0.1.0" };

  if (!global.__rtlEverywhereManual) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
    else start();
  }
})(typeof window !== "undefined" ? window : globalThis);
