// Symbol-ID derivation. Mirrors open-identity-symbols/pwa/app.js exactly.
// Byte-for-byte compatible — an OIS PWA identity will derive identical
// symbol_id + alias here.

import { POOL } from "./data/pool.js";
import { ALIAS } from "./data/alias.js";
import { subtle } from "./_crypto.js";

function readUint32BE(bytes, offset) {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  );
}

export async function deriveIdentity(publicKeySpkiBytes) {
  if (!(publicKeySpkiBytes instanceof Uint8Array)) {
    throw new TypeError("deriveIdentity expects a Uint8Array of SPKI bytes.");
  }
  const poolSize = POOL.length;
  const digestBuf = await subtle.digest("SHA-256", publicKeySpkiBytes);
  const digest = new Uint8Array(digestBuf);

  let idxA = readUint32BE(digest, 0) % poolSize;
  let idxB = readUint32BE(digest, 4) % poolSize;
  let idxC = readUint32BE(digest, 8) % poolSize;

  if (idxA === idxB || idxB === idxC || idxA === idxC) {
    idxA = readUint32BE(digest, 3) % poolSize;
    idxB = readUint32BE(digest, 6) % poolSize;
    idxC = readUint32BE(digest, 9) % poolSize;
  }

  return {
    symbolId: `${POOL[idxA]}-${POOL[idxB]}-${POOL[idxC]}`,
    alias: `${ALIAS[idxA]}-${ALIAS[idxB]}-${ALIAS[idxC]}`,
    indices: [idxA, idxB, idxC],
  };
}

// Short fingerprint of an SPKI — first 16 hex chars of SHA-256(SPKI).
// Used as the data-key-id field so verifiers can cache/look up the key.
export async function keyIdFromSpki(publicKeySpkiBytes) {
  const digest = await subtle.digest("SHA-256", publicKeySpkiBytes);
  return _hex(new Uint8Array(digest)).slice(0, 16);
}

function _hex(bytes) {
  let out = "";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out;
}
