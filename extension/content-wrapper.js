// Loaded after rtl-core.js (concatenated by scripts/build.mjs). The core waits for
// this wrapper because of __rtlEverywhereManual: the fix starts only if the user has
// not switched it off for this site in the popup.
(function () {
  const api = typeof browser !== "undefined" ? browser : chrome;
  const host = location.hostname;
  api.storage.sync.get({ disabledHosts: [] }, (cfg) => {
    if (!(cfg.disabledHosts || []).includes(host)) window.__rtlEverywhere.start();
  });
  api.storage.onChanged.addListener((changes) => {
    if (!changes.disabledHosts) return;
    const off = (changes.disabledHosts.newValue || []).includes(host);
    if (off) window.__rtlEverywhere.stop();
    else window.__rtlEverywhere.start();
  });
})();
