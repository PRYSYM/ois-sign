// Test helpers — generate P-256 key pairs and a `signer` for signPayload.

import { webcrypto } from "node:crypto";

const subtle = webcrypto.subtle;

export async function makeRawSigner() {
  const kp = await subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  );
  const spki = new Uint8Array(await subtle.exportKey("spki", kp.publicKey));
  return {
    publicKeySpki: spki,
    keyPair: kp,
    signer: {
      async sign(message) {
        const sig = new Uint8Array(
          await subtle.sign(
            { name: "ECDSA", hash: "SHA-256" },
            kp.privateKey,
            message,
          ),
        );
        return { signature: sig, publicKeySpki: spki };
      },
    },
  };
}
