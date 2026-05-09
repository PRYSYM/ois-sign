// @ois/sign-core — public surface
//
// Browser + Node. ESM only.

export { signPayload } from "./sign.js";
export { verifySignature, verifyDocument, TrustState } from "./verify.js";
export { canonicalize, contentHash, buildSignedBytes } from "./canonicalize.js";
export { deriveIdentity, keyIdFromSpki } from "./derive.js";
export { findBlocks, toHtmlBlock, toMarkdownBlock } from "./block.js";
export {
  toBase64Url,
  fromBase64Url,
  bytesToHex,
  hexToBytes,
  utf8Encode,
  utf8Decode,
} from "./bytes.js";

// Browser-only WebAuthn helpers — safe to import from Node (they only fail
// when their functions are called without `navigator.credentials`).
export { createPasskey, webauthnSigner } from "./webauthn.js";

export const VERSION = "0.1.0";
export const SPEC_VERSION = "OIS-SIGN-v1";
