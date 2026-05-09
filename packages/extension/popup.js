// popup.js — minimal stats + actions for the action button.

async function refresh() {
  const stats = await chrome.runtime.sendMessage({ type: "ois:get-cache-stats" });
  document.getElementById("cache-count").textContent = stats?.count ?? "?";
  const list = await chrome.runtime.sendMessage({ type: "ois:get-allowlist" });
  document.getElementById("allowlist-count").textContent = (list || []).length;
}

document.getElementById("open-options").addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

document.getElementById("clear-cache").addEventListener("click", async () => {
  await chrome.runtime.sendMessage({ type: "ois:clear-cache" });
  refresh();
});

refresh();
