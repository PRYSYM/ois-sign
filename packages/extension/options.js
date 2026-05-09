async function load() {
  const list = await chrome.runtime.sendMessage({ type: "ois:get-allowlist" });
  document.getElementById("allowlist").value = (list || []).join("\n");
}

document.getElementById("save").addEventListener("click", async () => {
  const list = document
    .getElementById("allowlist")
    .value.split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  await chrome.runtime.sendMessage({ type: "ois:set-allowlist", list });
  const el = document.getElementById("saved");
  el.hidden = false;
  setTimeout(() => (el.hidden = true), 1500);
});

load();
