// verifySignature — verify an OIS signature block against content.
//
// Trust states (mirrors ois-mcp-verify):
//   VERIFIED_ONLINE   — sig valid AND public key confirmed via discovery
//   VERIFIED_OFFLINE  — sig valid using inline / cached public key
//   UNVERIFIED        — no signature, or no key resolvable
//   INVALID           — sig present but cryptographically invalid OR
//                       symbol_id does not derive from public key

import { contentHash, buildSignedBytes } from "./canonicalize.js";
import { deriveIdentity, keyIdFromSpki } from "./derive.js";
import { subtle } from "./_crypto.js";
import { utf8Encode, fromBase64Url, concatBytes, toBase64Url } from "./bytes.js";
import { findBlocks } from "./block.js";

export const TrustState = Object.freeze({
  VERIFIED_ONLINE: "VERIFIED_ONLINE",
  VERIFIED_OFFLINE: "VERIFIED_OFFLINE",
  UNVERIFIED: "UNVERIFIED",
  INVALID: "INVALID",
});

/**
 * Verify a single signature block against content.
 *
 * @param {object} params
 * @param {string} params.content                    Original content (block included or stripped — strip is idempotent)
 * @param {object} params.sig                        Parsed signature block (camelCase keys)
 * @param {"html"|"text"|"markdown"} [params.format] default "text"
 * @param {Uint8Array} [params.publicKeySpki]        Public key SPKI (overrides inline)
 * @param {(keyId: string) => Promise<Uint8Array|null>} [params.resolvePublicKey]
 *        Async lookup for SPKI by key-id. Used when no inline key is present.
 * @param {boolean} [params.online]                  Whether the resolver returned an online-confirmed key
 * @returns {Promise<{state: string, reason?: string, sig: object}>}
 */
export async function verifySignature(params) {
  const {
    content,
    sig,
    format = "text",
    publicKeySpki: providedKey,
    resolvePublicKey,
    online = false,
    htmlAttrAllowlist,
  } = params;

  if (!sig) return { state: TrustState.UNVERIFIED, reason: "no signature", sig };

  // 1. Resolve a public key.
  let spki = providedKey || null;
  let keySource = providedKey ? "provided" : null;

  if (!spki && sig.publicKeySpki) {
    spki = fromBase64Url(sig.publicKeySpki);
    keySource = "inline";
  }
  if (!spki && resolvePublicKey) {
    const resolved = await resolvePublicKey(sig.keyId);
    if (resolved) {
      spki = resolved instanceof Uint8Array ? resolved : new Uint8Array(resolved);
      keySource = "resolver";
    }
  }
  if (!spki) {
    return { state: TrustState.UNVERIFIED, reason: "public key not resolvable", sig };
  }

  // 2. The claimed key-id must match SHA-256(SPKI) prefix.
  const keyId = await keyIdFromSpki(spki);
  if (sig.keyId && sig.keyId !== keyId) {
    return { state: TrustState.INVALID, reason: "key-id mismatch with public key", sig };
  }

  // 3. Re-derive symbol_id from SPKI; must match claimed.
  const derived = await deriveIdentity(spki);
  if (derived.symbolId !== sig.symbolId) {
    return { state: TrustState.INVALID, reason: "symbol-id does not derive from public key", sig };
  }

  // 4. Recompute content hash from canonical form.
  const cHash = await contentHash(content, { format, htmlAttrAllowlist });
  if (cHash !== sig.contentHash) {
    return { state: TrustState.INVALID, reason: "content hash mismatch", sig };
  }

  // 5. Verify the cryptographic signature.
  const signedBytes = buildSignedBytes({
    scope: sig.scope,
    contentHash: sig.contentHash,
    signedAt: sig.signedAt,
  });
  const sigBytes = fromBase64Url(sig.signature);
  const cryptoKey = await importP256SpkiPublic(spki);

  let cryptoOk = false;
  if (sig.mode === "webauthn" || sig.authData || sig.clientData) {
    cryptoOk = await verifyWebauthnAssertion({
      cryptoKey,
      signature: sigBytes,
      authenticatorData: sig.authData ? fromBase64Url(sig.authData) : null,
      clientDataJSON: sig.clientData ? fromBase64Url(sig.clientData) : null,
      expectedChallenge: signedBytes,
    });
  } else {
    cryptoOk = await subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      cryptoKey,
      sigBytes,
      signedBytes,
    );
  }

  if (!cryptoOk) {
    return { state: TrustState.INVALID, reason: "signature does not verify", sig };
  }

  // 6. Decide online vs offline.
  const state = online && keySource === "resolver"
    ? TrustState.VERIFIED_ONLINE
    : TrustState.VERIFIED_OFFLINE;

  return { state, sig, keySource, derivedAlias: derived.alias };
}

/**
 * Find every signature block in content and verify each.
 * Returns one result per block (ordered by position).
 */
export async function verifyDocument(content, options = {}) {
  const blocks = findBlocks(content);
  if (blocks.length === 0) {
    return [{ state: TrustState.UNVERIFIED, reason: "no signature blocks found", sig: null }];
  }
  const out = [];
  for (const b of blocks) {
    out.push(
      await verifySignature({ ...options, content, sig: b.sig }),
    );
  }
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// WebAuthn assertion verification
// ─────────────────────────────────────────────────────────────────────────────

async function verifyWebauthnAssertion({
  cryptoKey,
  signature,
  authenticatorData,
  clientDataJSON,
  expectedChallenge,
}) {
  if (!authenticatorData || !clientDataJSON) return false;

  // 1. Parse clientDataJSON
  let cd;
  try {
    cd = JSON.parse(new TextDecoder().decode(clientDataJSON));
  } catch {
    return false;
  }
  if (cd.type !== "webauthn.get") return false;

  // 2. Challenge in clientDataJSON must equal base64url(SHA-256(signed_bytes)).
  const expectedChallengeHash = new Uint8Array(
    await subtle.digest("SHA-256", expectedChallenge),
  );
  if (cd.challenge !== toBase64Url(expectedChallengeHash)) return false;

  // 3. Reconstruct signed bytes for WebAuthn:
  //    signedBlob = authenticatorData || SHA-256(clientDataJSON)
  const cdHash = new Uint8Array(await subtle.digest("SHA-256", clientDataJSON));
  const blob = concatBytes(authenticatorData, cdHash);

  // 4. WebAuthn ECDSA P-256 signatures are DER-encoded by spec.
  //    WebCrypto's ECDSA verifier wants raw r||s. Convert.
  const raw = signature.length === 64 ? signature : derEcdsaToRaw(signature, 32);

  return await subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    cryptoKey,
    raw,
    blob,
  );
}

// Convert DER-encoded ECDSA signature to raw r||s of fixed length.
function derEcdsaToRaw(der, fieldSize) {
  if (der[0] !== 0x30) throw new Error("not a DER sequence");
  let off = 2;
  if (der[1] & 0x80) off = 2 + (der[1] & 0x7f);
  if (der[off] !== 0x02) throw new Error("expected integer for r");
  const rLen = der[off + 1];
  let r = der.slice(off + 2, off + 2 + rLen);
  off += 2 + rLen;
  if (der[off] !== 0x02) throw new Error("expected integer for s");
  const sLen = der[off + 1];
  let s = der.slice(off + 2, off + 2 + sLen);

  r = leftPad(stripLeadingZero(r), fieldSize);
  s = leftPad(stripLeadingZero(s), fieldSize);
  return concatBytes(r, s);
}

function stripLeadingZero(bytes) {
  let i = 0;
  while (i < bytes.length - 1 && bytes[i] === 0) i++;
  return bytes.slice(i);
}

function leftPad(bytes, len) {
  if (bytes.length === len) return bytes;
  if (bytes.length > len) return bytes.slice(bytes.length - len);
  const out = new Uint8Array(len);
  out.set(bytes, len - bytes.length);
  return out;
}

async function importP256SpkiPublic(spki) {
  return subtle.importKey(
    "spki",
    spki,
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["verify"],
  );
}
