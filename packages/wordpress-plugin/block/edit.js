/* global wp */
// OIS Sign — editor block. Renders a "Sign this post" button in the editor.
// On click:
//   1. Asks the browser for a passkey (creates one on first use).
//   2. Computes the canonical hash of the current post content.
//   3. Signs the bytes with the passkey via @ois/sign-core webauthnSigner.
//   4. Inserts/updates an <oisig> block at the end of the post.

(function () {
  const { registerBlockType } = wp.blocks;
  const { Button, Notice, Spinner } = wp.components;
  const { useState } = wp.element;
  const { useDispatch, useSelect } = wp.data;
  const { __ } = wp.i18n;
  const el = wp.element.createElement;

  const settings = (window.wp?.editor?.getEditorSettings?.()?.oisSign) || window.oisSignSettings || {};

  registerBlockType("ois-sign/sign-button", {
    edit: function Edit() {
      const [status, setStatus] = useState("idle");
      const [error, setError] = useState(null);
      const [sigSummary, setSigSummary] = useState(null);

      const postContent = useSelect(
        (select) => select("core/editor").getEditedPostAttribute("content"),
        [],
      );
      const { editPost } = useDispatch("core/editor");

      async function signPost() {
        setStatus("signing");
        setError(null);
        try {
          const libUrl =
            settings.libUrl ||
            (window.oisSignSettings && window.oisSignSettings.libUrl);
          if (!libUrl) throw new Error("OIS Sign library URL is not configured.");

          const core = await import(libUrl);
          const { signPayload, createPasskey, webauthnSigner, findBlocks } = core;

          // Re-use stored passkey or create one on first sign.
          let stored = JSON.parse(localStorage.getItem("ois_sign_passkey") || "null");
          if (!stored) {
            const created = await createPasskey({
              rpName: window.location.hostname,
              userName: "ois-signer",
            });
            stored = {
              credentialId: created.credentialId,
              publicKeySpkiB64u: bufferToB64u(created.publicKeySpki),
            };
            localStorage.setItem("ois_sign_passkey", JSON.stringify(stored));
          }

          const spki = b64uToBuffer(stored.publicKeySpkiB64u);
          const signer = webauthnSigner({
            credentialId: stored.credentialId,
            publicKeySpki: spki,
          });

          // Strip any existing <oisig> from the content first to avoid
          // double-signing.
          let raw = (postContent || "").replace(
            /<oisig\b[^>]*?(?:\/>|>[\s\S]*?<\/oisig\s*>)/gi,
            "",
          );
          raw = raw.replace(/^---ois-signature-v1\b[\s\S]*?^---\s*$/gim, "");

          const { sig, html } = await signPayload({
            content: raw,
            scope: "content",
            format: "html",
            webauthnSigner: signer,
            discovery: settings.discoveryUrl || undefined,
            inlinePublicKey: !!settings.inlineKey,
          });

          editPost({ content: raw + "\n" + html });
          setSigSummary(sig);
          setStatus("done");
        } catch (err) {
          console.error(err);
          setError(err.message || String(err));
          setStatus("error");
        }
      }

      return el(
        "div",
        { className: "ois-sign-block" },
        el("h4", null, __("OIS Sign", "ois-sign")),
        el(
          "p",
          { className: "ois-sign-help" },
          __(
            "Click to sign this post with your hardware-backed OIS identity. The signature is added at the end of the post.",
            "ois-sign",
          ),
        ),
        el(
          Button,
          {
            isPrimary: true,
            onClick: signPost,
            disabled: status === "signing",
          },
          status === "signing"
            ? el(Spinner, null)
            : __("Sign this post", "ois-sign"),
        ),
        sigSummary &&
          el(
            "div",
            { className: "ois-sign-summary" },
            el("strong", null, sigSummary.symbolId),
            " · ",
            sigSummary.alias,
            el("br"),
            el(
              "small",
              null,
              __("Signed at ", "ois-sign") + sigSummary.signedAt,
            ),
          ),
        error && el(Notice, { status: "error", isDismissible: false }, error),
      );
    },
    save: function Save() {
      // The signature is written into the main post content; the block itself
      // doesn't render anything for readers.
      return null;
    },
  });

  // ─── helpers ──────────────────────────────────────────────────────────────

  function bufferToB64u(bytes) {
    let s = "";
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function b64uToBuffer(s) {
    s = s.replace(/-/g, "+").replace(/_/g, "/");
    const pad = (4 - (s.length % 4)) % 4;
    s += "=".repeat(pad);
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
})();
