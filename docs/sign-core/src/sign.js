// signPayload — produce an OIS signature block for the given content.
//
// Two operating modes:
//
//   raw mode     — caller provides a `signer({ message }) → Uint8Array`
//                  that performs ECDSA P-256 over `message` (the signed_bytes).
//                  Used by Node test harnesses, the CLI, and headless flows.
//
//   webauthn mode — caller provides `webauthnSigner({ challenge }) → assertion`
//                   that performs `navigator.credentials.get` with `challenge`
//                   set to SHA-256(signed_bytes). Used by browsers.
//
// Both modes emit the same on-the-wire signature block; verifiers branch
// on the presence of auth-data/client-data fields.

import { contentHash, buildSignedBytes } from "./canonicalize.js";
import { deriveIdentity, keyIdFromSpki } from "./derive.js";
import { subtle } from "./_crypto.js";
import { utf8Encode, toBase64Url } from "./bytes.js";
import { toHtmlBlock, toMarkdownBlock } from "./block.js";

/**
 * @typedef {object} SignOptions
 * @property {string} content
 * @property {"content"|"page"|"selection"} [scope]   default "content"
 * @property {"html"|"text"|"markdown"} [format]      default "text"
 * @property {string} [signedAt]                       ISO 8601, defaults to now
 * @property {string} [discovery]                      discovery server URL
 * @property {boolean} [inlinePublicKey]               embed SPKI in block
 * @property {string[]} [htmlAttrAllowlist]            override default
 *
 * @property {object} [signer]                         raw mode signer
 * @property {(message: Uint8Array) => Promise<{signature: Uint8Array, publicKeySpki: Uint8Array}>} [signer.sign]
 *
 * @property {object} [webauthnSigner]                 webauthn mode signer
 * @property {(challenge: Uint8Array) => Promise<{signature: Uint8Array, authenticatorData: Uint8Array, clientDataJSON: Uint8Array, publicKeySpki: Uint8Array}>} [webauthnSigner.sign]
 */

/**
 * Sign content. Returns the parsed signature object plus rendered block strings.
 * @param {SignOptions} opts
 */
export async function signPayload(opts) {
  const {
    content,
    scope = "content",
    format = "text",
    signedAt = new Date().toISOString(),
    discovery,
    inlinePublicKey = false,
    htmlAttrAllowlist,
    signer,
    webauthnSigner,
  } = opts;

  if (content == null) throw new Error("content is required");
  if (!signer && !webauthnSigner) {
    throw new Error("either signer (raw) or webauthnSigner (webauthn) is required");
  }
  if (!["content", "page", "selection"].includes(scope)) {
    throw new Error(`invalid scope: ${scope}`);
  }

  const cHash = await contentHash(content, { format, htmlAttrAllowlist });
  const signedBytes = buildSignedBytes({
    scope,
    contentHash: cHash,
    signedAt,
  });

  let signatureBytes;
  let publicKeySpki;
  let mode = "raw";
  let authData;
  let clientDataJSON;

  if (webauthnSigner) {
    mode = "webauthn";
    // The WebAuthn challenge is SHA-256(signed_bytes) so a verifier can
    // independently rebuild it. (WebAuthn signs over authData||SHA-256(clientDataJSON).)
    const challenge = new Uint8Array(
      await subtle.digest("SHA-256", signedBytes),
    );
    const a = await webauthnSigner.sign(challenge);
    signatureBytes = a.signature;
    authData = a.authenticatorData;
    clientDataJSON = a.clientDataJSON;
    publicKeySpki = a.publicKeySpki;
  } else {
    const r = await signer.sign(signedBytes);
    signatureBytes = r.signature;
    publicKeySpki = r.publicKeySpki;
  }

  const { symbolId, alias } = await deriveIdentity(publicKeySpki);
  const keyId = await keyIdFromSpki(publicKeySpki);

  const sig = {
    version: "1",
    symbolId,
    alias,
    keyId,
    scope,
    contentHash: cHash,
    signedAt,
    signature: toBase64Url(signatureBytes),
    mode,
  };
  if (discovery) sig.discovery = discovery;
  if (inlinePublicKey) sig.publicKeySpki = toBase64Url(publicKeySpki);
  if (mode === "webauthn") {
    sig.authData = toBase64Url(authData);
    sig.clientData = toBase64Url(clientDataJSON);
  }

  return {
    sig,
    html: toHtmlBlock(sig),
    markdown: toMarkdownBlock(sig),
    signedBytes, // exposed for tests/debug
  };
}
