# @ois/sign-core

Sign and verify web content with an OIS hardware-backed identity. Browser +
Node, ESM, no dependencies.

## Install

```bash
npm install @ois/sign-core
```

## Usage

### Sign in the browser (passkey)

```js
import {
  createPasskey,
  webauthnSigner,
  signPayload,
} from "@ois/sign-core";

// First time: create a passkey, store the credential id + SPKI.
const { publicKeySpki, credentialId } = await createPasskey({
  rpName: window.location.hostname,
});
localStorage.setItem("ois_pkey", JSON.stringify({
  credentialId,
  publicKeySpkiB64u: btoa(String.fromCharCode(...publicKeySpki))
                       .replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""),
}));

// Subsequent signs: re-use the stored passkey.
const stored = JSON.parse(localStorage.getItem("ois_pkey"));
const spki = b64uToBytes(stored.publicKeySpkiB64u);

const signer = webauthnSigner({
  credentialId: stored.credentialId,
  publicKeySpki: spki,
});

const { sig, html } = await signPayload({
  content: document.querySelector("article").outerHTML,
  format: "html",
  scope: "content",
  webauthnSigner: signer,
  inlinePublicKey: true,
});

document.querySelector("article").insertAdjacentHTML("beforeend", html);
```

### Sign in Node (raw P-256)

```js
import { webcrypto } from "node:crypto";
import { signPayload } from "@ois/sign-core";

const subtle = webcrypto.subtle;
const kp = await subtle.generateKey(
  { name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"],
);
const publicKeySpki = new Uint8Array(await subtle.exportKey("spki", kp.publicKey));

const signer = {
  async sign(message) {
    const sig = new Uint8Array(
      await subtle.sign({ name: "ECDSA", hash: "SHA-256" }, kp.privateKey, message),
    );
    return { signature: sig, publicKeySpki };
  },
};

const { html } = await signPayload({
  content: "Hello signed world.",
  scope: "content",
  signer,
  inlinePublicKey: true,
});
```

### Verify

```js
import { verifyDocument, TrustState } from "@ois/sign-core";

const results = await verifyDocument(document.body.outerHTML, { format: "html" });
for (const r of results) {
  if (r.state === TrustState.VERIFIED_OFFLINE) console.log("ok", r.sig.symbolId);
  if (r.state === TrustState.INVALID) console.warn("bad sig:", r.reason);
}
```

## API

| Function | Purpose |
|---|---|
| `signPayload(opts)` | Sign content. Returns `{sig, html, markdown, signedBytes}`. |
| `verifySignature({content, sig, ...})` | Verify a parsed signature against content. |
| `verifyDocument(content, opts)` | Find every block in content and verify each. |
| `findBlocks(source)` | Locate `<oisig>` and markdown signature blocks. |
| `canonicalize(content, {format})` | Deterministic canonical form (UTF-8 string). |
| `contentHash(content, {format})` | `sha256-<base64url>` of canonical content. |
| `buildSignedBytes({scope, contentHash, signedAt})` | Bytes ECDSA-signed by the signer. |
| `deriveIdentity(spkiBytes)` | `{symbolId, alias, indices}` from a public key SPKI. |
| `keyIdFromSpki(spkiBytes)` | 16-char hex prefix of `SHA-256(SPKI)`. |
| `toHtmlBlock(sig)` / `toMarkdownBlock(sig)` | Render block in either form. |
| `createPasskey(opts)` (browser only) | `navigator.credentials.create(...)` wrapper. |
| `webauthnSigner({credentialId, publicKeySpki})` (browser only) | Build a `webauthnSigner` for `signPayload`. |

## Tests

```bash
npm test                    # vitest unit tests
npm run test:vectors        # cross-impl conformance
```

## License

MIT.
