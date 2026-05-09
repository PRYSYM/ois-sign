// Browser-only WebAuthn helpers. Use these to construct a `webauthnSigner`
// for signPayload(), and to create a passkey for first-time signers.
//
// Not imported by Node-side code paths.

import { toBase64Url } from "./bytes.js";

/**
 * Create a fresh passkey for OIS signing. Returns the SPKI public key
 * and the credential ID (as base64url). Also returns the WebAuthn
 * AuthenticatorAttestationResponse for callers that want to inspect it.
 */
export async function createPasskey({ rpName = "OIS Sign", userName = "ois-signer" } = {}) {
  if (typeof navigator === "undefined" || !navigator.credentials) {
    throw new Error("WebAuthn not available — run in a browser.");
  }
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const userId = crypto.getRandomValues(new Uint8Array(16));

  const credential = await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: { name: rpName },
      user: { id: userId, name: userName, displayName: userName },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }], // ES256 P-256
      authenticatorSelection: {
        residentKey: "required",
        userVerification: "required",
      },
      timeout: 120000,
      attestation: "none",
    },
  });
  if (!credential) throw new Error("Passkey creation cancelled.");

  const spkiBuf = await credential.response.getPublicKey();
  if (!spkiBuf) {
    throw new Error(
      "Passkey created but public key unavailable. Use Chrome 85+, Safari 16+, or Firefox 90+.",
    );
  }

  return {
    publicKeySpki: new Uint8Array(spkiBuf),
    credentialId: toBase64Url(new Uint8Array(credential.rawId)),
  };
}

/**
 * Build a `webauthnSigner` object for signPayload().
 * @param {object} opts
 * @param {string} [opts.credentialId]   base64url credential id; if absent, browser shows picker.
 * @param {Uint8Array} [opts.publicKeySpki]  required (we cannot get it from an assertion)
 */
export function webauthnSigner({ credentialId, publicKeySpki } = {}) {
  if (!publicKeySpki) {
    throw new Error(
      "publicKeySpki is required — keep it stored alongside the credentialId.",
    );
  }
  if (typeof navigator === "undefined" || !navigator.credentials) {
    throw new Error("WebAuthn not available — run in a browser.");
  }

  return {
    async sign(challenge) {
      const allow =
        credentialId
          ? [{ type: "public-key", id: _b64UrlToBytes(credentialId) }]
          : [];

      const assertion = await navigator.credentials.get({
        publicKey: {
          challenge,
          allowCredentials: allow,
          userVerification: "required",
          timeout: 120000,
        },
      });
      if (!assertion) throw new Error("Passkey assertion cancelled.");

      return {
        signature: new Uint8Array(assertion.response.signature),
        authenticatorData: new Uint8Array(assertion.response.authenticatorData),
        clientDataJSON: new Uint8Array(assertion.response.clientDataJSON),
        publicKeySpki,
      };
    },
  };
}

function _b64UrlToBytes(s) {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  const pad = (4 - (s.length % 4)) % 4;
  s += "=".repeat(pad);
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
