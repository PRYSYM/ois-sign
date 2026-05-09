// content-script.js — runs in every page; finds <oisig> blocks and the
// markdown fallback, verifies them, and renders a Shadow-DOM badge next to
// the signed content.
//
// Loaded as a classic script (not a module) per MV3 content_scripts. We
// dynamically import the bundled sign-core ESM via chrome.runtime.getURL.

(async () => {
  const url = chrome.runtime.getURL("lib/sign-core/index.js");
  let core;
  try {
    core = await import(url);
  } catch (err) {
    console.warn("[OIS] Failed to load sign-core:", err);
    return;
  }

  const { findBlocks, verifySignature, TrustState, fromBase64Url } = core;

  // ────────────────────────────────────────────────────────────────────────
  // Discovery via background service worker (for caching + CORS handling)
  // ────────────────────────────────────────────────────────────────────────

  function resolvePublicKeyVia(discoveryUrl) {
    return async (keyId) => {
      try {
        const resp = await chrome.runtime.sendMessage({
          type: "ois:lookup-key",
          keyId,
          discoveryUrl,
        });
        if (!resp?.spkiB64u) return null;
        return fromBase64Url(resp.spkiB64u);
      } catch {
        return null;
      }
    };
  }

  // ────────────────────────────────────────────────────────────────────────
  // Scan + verify
  // ────────────────────────────────────────────────────────────────────────

  /**
   * For a signature block, find the content region it signs (`scope`):
   *   "content" — the enclosing <article>, <main>, or post-like ancestor
   *   "page"    — the entire <body>
   * We pass the textContent + outerHTML choice based on the block's location.
   */
  function findSignedRegion(blockNode, scope) {
    if (scope === "page") {
      return { node: document.body, format: "html" };
    }
    // Walk up to the nearest semantic container.
    let n = blockNode.parentElement;
    while (n && n !== document.body) {
      const tag = n.tagName?.toLowerCase();
      if (
        tag === "article" ||
        tag === "main" ||
        n.classList?.contains?.("post") ||
        n.getAttribute?.("role") === "article"
      ) {
        return { node: n, format: "html" };
      }
      n = n.parentElement;
    }
    return { node: blockNode.parentElement || document.body, format: "html" };
  }

  async function scanAndBadge() {
    // Strategy:
    // 1) Look for explicit <oisig> elements in the live DOM.
    // 2) Look for the markdown fallback inside <pre>/<code>/text nodes.
    // For each, compute the signed region's HTML, verify, and render a badge.

    const oisigEls = document.querySelectorAll("oisig");
    for (const el of oisigEls) {
      if (el.dataset._oisProcessed === "1") continue;
      el.dataset._oisProcessed = "1";

      // Build a sig object from the element's data-* attributes.
      const sig = readSigFromElement(el);
      if (!sig) continue;

      const { node: regionNode, format } = findSignedRegion(el, sig.scope);
      // Use the OUTER HTML of the region, but remove the oisig block itself —
      // canonicalization strips it, but keeping it clean here helps debug.
      const html = regionNode.outerHTML;

      const result = await verifySignature({
        content: html,
        sig,
        format,
        resolvePublicKey: sig.discovery
          ? resolvePublicKeyVia(sig.discovery)
          : undefined,
      });
      renderBadge(regionNode, result, sig);
    }

    // Markdown fallback — search innerText of common wrapping elements.
    // Limit to plausible containers to avoid scanning the whole document text.
    const textCandidates = document.querySelectorAll(
      "article, main, .post, .post-body, .markdown-body, [role=article]",
    );
    for (const cand of textCandidates) {
      if (cand.dataset._oisMdScanned === "1") continue;
      cand.dataset._oisMdScanned = "1";

      const text = cand.innerText || "";
      if (!text.includes("---ois-signature-v1")) continue;
      const blocks = findBlocks(text);
      for (const b of blocks.filter((x) => x.kind === "markdown")) {
        const result = await verifySignature({
          content: text,
          sig: b.sig,
          format: "markdown",
          resolvePublicKey: b.sig.discovery
            ? resolvePublicKeyVia(b.sig.discovery)
            : undefined,
        });
        renderBadge(cand, result, b.sig);
      }
    }
  }

  function readSigFromElement(el) {
    const ds = el.dataset;
    if (!ds.symbolId || !ds.signature) return null;
    return {
      version: ds.version || "1",
      symbolId: ds.symbolId,
      alias: ds.alias,
      keyId: ds.keyId,
      scope: ds.scope || "content",
      contentHash: ds.contentHash,
      signedAt: ds.signedAt,
      signature: ds.signature,
      mode: ds.mode || (ds.authData ? "webauthn" : "raw"),
      discovery: ds.discovery,
      publicKeySpki: ds.publicKeySpki,
      authData: ds.authData,
      clientData: ds.clientData,
    };
  }

  // ────────────────────────────────────────────────────────────────────────
  // Badge rendering — Shadow DOM, no host-page CSS bleed
  // ────────────────────────────────────────────────────────────────────────

  function renderBadge(regionNode, result, sig) {
    const host = document.createElement("div");
    host.style.cssText = "all: unset; display: block; margin: 8px 0;";
    host.dataset.oisBadge = "1";
    const root = host.attachShadow({ mode: "open" });

    const stateColor = {
      VERIFIED_ONLINE: "#0a7d2c",
      VERIFIED_OFFLINE: "#a87600",
      UNVERIFIED: "#666",
      INVALID: "#b80016",
    }[result.state];

    const label =
      result.state === "INVALID"
        ? "Invalid signature"
        : `Signed · ${sig.symbolId}`;

    root.innerHTML = `
      <style>
        :host { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif; }
        .badge {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 4px 10px;
          border-radius: 999px;
          background: rgba(0,0,0,0.04);
          color: ${stateColor};
          font-size: 13px;
          line-height: 1.2;
          cursor: pointer;
          user-select: none;
          border: 1px solid ${stateColor}22;
        }
        .dot {
          width: 8px; height: 8px; border-radius: 50%;
          background: ${stateColor};
          flex-shrink: 0;
        }
        .badge:hover { background: rgba(0,0,0,0.07); }
      </style>
      <span class="badge" role="button" tabindex="0" title="${escapeHtml(
        `${result.state}${result.reason ? " — " + result.reason : ""}`,
      )}">
        <span class="dot"></span>
        <span class="label">${escapeHtml(label)}</span>
      </span>
    `;

    root.querySelector(".badge").addEventListener("click", () => {
      openModal(result, sig);
    });

    // Place AFTER the signed region (top-level, so it doesn't disturb layout).
    if (regionNode.nextSibling) {
      regionNode.parentNode.insertBefore(host, regionNode.nextSibling);
    } else {
      regionNode.parentNode.appendChild(host);
    }
  }

  // ────────────────────────────────────────────────────────────────────────
  // Verification modal
  // ────────────────────────────────────────────────────────────────────────

  let modalEl;
  async function openModal(result, sig) {
    if (!modalEl) {
      const html = await fetch(
        chrome.runtime.getURL("verify-modal.html"),
      ).then((r) => r.text());
      const css = await fetch(
        chrome.runtime.getURL("verify-modal.css"),
      ).then((r) => r.text());
      modalEl = document.createElement("div");
      const sr = modalEl.attachShadow({ mode: "open" });
      sr.innerHTML = `<style>${css}</style>${html}`;
      modalEl._sr = sr;
      document.documentElement.appendChild(modalEl);
      sr.querySelector(".ois-modal-close").addEventListener("click", closeModal);
      sr.querySelector(".ois-modal-backdrop").addEventListener(
        "click",
        closeModal,
      );
    }
    const sr = modalEl._sr;
    sr.querySelector(".ois-modal-symbol").textContent = sig.symbolId;
    sr.querySelector(".ois-modal-alias").textContent = sig.alias || "";
    sr.querySelector(".ois-modal-state").textContent = result.state;
    sr.querySelector(".ois-modal-state").className =
      "ois-modal-state ois-state-" + result.state;
    sr.querySelector(".ois-modal-reason").textContent = result.reason || "";
    sr.querySelector(".ois-modal-keyid").textContent = sig.keyId || "";
    sr.querySelector(".ois-modal-signedat").textContent = sig.signedAt || "";
    sr.querySelector(".ois-modal-discovery").textContent = sig.discovery || "(none)";
    sr.querySelector(".ois-modal-mode").textContent = sig.mode || "raw";
    sr.querySelector(".ois-modal-root").style.display = "flex";
  }
  function closeModal() {
    if (modalEl) modalEl._sr.querySelector(".ois-modal-root").style.display = "none";
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // ────────────────────────────────────────────────────────────────────────
  // Run + watch for SPA route changes
  // ────────────────────────────────────────────────────────────────────────

  scanAndBadge();
  let scanTimer;
  const observer = new MutationObserver(() => {
    clearTimeout(scanTimer);
    scanTimer = setTimeout(scanAndBadge, 400);
  });
  observer.observe(document.body, { childList: true, subtree: true });
})();
