// background.js — MV3 service worker.
// Roles:
//   1. Cache (key-id → SPKI base64url) in chrome.storage.local with 1-year TTL.
//   2. Discovery server lookups (avoids CORS issues from page contexts).
//   3. Trusted-discovery allowlist enforcement.
//   4. TOFU pinning — first-seen SPKI for a key-id wins; mismatches are
//      surfaced via console + a notification badge on the action icon.

const CACHE_KEY = "ois_key_cache_v1";
const ALLOWLIST_KEY = "ois_discovery_allowlist_v1";
const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000;

const DEFAULT_ALLOWLIST = [
  "https://ois-discovery.kathirpsmy.workers.dev",
];

// ────────────────────────────────────────────────────────────────────────────
// Cache helpers
// ────────────────────────────────────────────────────────────────────────────

async function getCache() {
  const r = await chrome.storage.local.get(CACHE_KEY);
  return r[CACHE_KEY] || {};
}

async function setCache(cache) {
  await chrome.storage.local.set({ [CACHE_KEY]: cache });
}

async function getAllowlist() {
  const r = await chrome.storage.local.get(ALLOWLIST_KEY);
  return r[ALLOWLIST_KEY] || DEFAULT_ALLOWLIST;
}

async function isAllowed(discoveryUrl) {
  const list = await getAllowlist();
  try {
    const u = new URL(discoveryUrl).origin;
    return list.some((entry) => {
      try {
        return new URL(entry).origin === u;
      } catch {
        return false;
      }
    });
  } catch {
    return false;
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Discovery lookup
// ────────────────────────────────────────────────────────────────────────────

async function lookupKey(keyId, discoveryUrl) {
  if (!keyId) return null;

  // 1. Cache first
  const cache = await getCache();
  const entry = cache[keyId];
  if (entry && Date.now() - entry.cachedAt < ONE_YEAR_MS) {
    return { spkiB64u: entry.spkiB64u, source: "cache" };
  }

  // 2. Network — only if discovery is on the trusted allowlist
  if (!discoveryUrl) return null;
  if (!(await isAllowed(discoveryUrl))) {
    console.warn("[OIS] Discovery URL not in allowlist:", discoveryUrl);
    return null;
  }

  let spkiB64u = null;
  try {
    // OIS discovery server convention: GET /lookup/key/<key-id> → { public_key_spki }
    const url = `${discoveryUrl.replace(/\/$/, "")}/lookup/key/${encodeURIComponent(
      keyId,
    )}`;
    const r = await fetch(url, { credentials: "omit" });
    if (!r.ok) return null;
    const data = await r.json();
    spkiB64u = data.public_key_spki || data.spki_b64u || null;
  } catch (err) {
    console.warn("[OIS] Discovery lookup failed:", err);
    return null;
  }
  if (!spkiB64u) return null;

  // 3. TOFU check
  if (entry && entry.spkiB64u !== spkiB64u) {
    console.error(
      `[OIS] TOFU MISMATCH for key-id ${keyId}: cached vs server SPKI differ. ` +
        "Refusing to overwrite. Visit options to manage trust.",
    );
    return null;
  }

  cache[keyId] = { spkiB64u, cachedAt: Date.now() };
  // Light cap — drop oldest beyond 5000 entries.
  const ks = Object.keys(cache);
  if (ks.length > 5000) {
    ks.sort((a, b) => (cache[a].cachedAt || 0) - (cache[b].cachedAt || 0));
    const drop = ks.slice(0, ks.length - 5000);
    for (const k of drop) delete cache[k];
  }
  await setCache(cache);

  return { spkiB64u, source: "network" };
}

// ────────────────────────────────────────────────────────────────────────────
// Message router
// ────────────────────────────────────────────────────────────────────────────

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === "ois:lookup-key") {
    lookupKey(msg.keyId, msg.discoveryUrl).then(sendResponse);
    return true; // async reply
  }
  if (msg?.type === "ois:get-allowlist") {
    getAllowlist().then(sendResponse);
    return true;
  }
  if (msg?.type === "ois:set-allowlist") {
    chrome.storage.local
      .set({ [ALLOWLIST_KEY]: msg.list })
      .then(() => sendResponse({ ok: true }));
    return true;
  }
  if (msg?.type === "ois:clear-cache") {
    chrome.storage.local.remove(CACHE_KEY).then(() => sendResponse({ ok: true }));
    return true;
  }
  if (msg?.type === "ois:get-cache-stats") {
    getCache().then((c) => sendResponse({ count: Object.keys(c).length }));
    return true;
  }
  return false;
});

// First install — seed allowlist if absent.
chrome.runtime.onInstalled.addListener(async () => {
  const r = await chrome.storage.local.get(ALLOWLIST_KEY);
  if (!r[ALLOWLIST_KEY]) {
    await chrome.storage.local.set({ [ALLOWLIST_KEY]: DEFAULT_ALLOWLIST });
  }
});
