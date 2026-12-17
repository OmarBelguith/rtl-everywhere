const api = typeof browser !== "undefined" ? browser : chrome;
api.tabs.query({ active: true, currentWindow: true }, (tabs) => {
  let host = "";
  try { host = new URL(tabs[0].url).hostname; } catch (e) {}
  document.getElementById("host").textContent = host || "This page is not supported";
  const box = document.getElementById("on");
  api.storage.sync.get({ disabledHosts: [] }, (cfg) => {
    box.checked = !cfg.disabledHosts.includes(host);
    box.disabled = !host;
  });
  box.addEventListener("change", () => {
    api.storage.sync.get({ disabledHosts: [] }, (cfg) => {
      const set = new Set(cfg.disabledHosts);
      if (box.checked) set.delete(host); else set.add(host);
      api.storage.sync.set({ disabledHosts: [...set] });
    });
  });
});
