# OIS Sign — sign your web content with a fingerprint

> **Cryptographic byline for the open web.** Hardware-backed passkey signs
> your blog posts, comments, releases. A 3-symbol identity (`⚙-🌊-🔥`) proves
> you wrote them. No accounts, no KYC, no central authority.

[Spec](specs/signature-block.md) · [Live demo](examples/static-html/index.html) · [FAQ](docs/faq.md) · [Distribution plan](_plans/ois-signed-web.md)

---

## What's in this repo

| Path | What | Status |
|---|---|---|
| `packages/sign-core/` | `@ois/sign-core` — vanilla JS sign + verify library (browser + Node) | v0.1.0 |
| `packages/extension/` | MV3 browser extension (Chrome/Firefox) — verifies in-page | v0.1.0 |
| `packages/wordpress-plugin/` | Gutenberg block — adds "Sign this post" button | v0.1.0 |
| `packages/markdown-cli/` | `ois-sign` — CLI for signing Markdown / HTML / text files | v0.1.0 |
| `specs/` | OIS-SIGN-v1 protocol specs | Draft |
| `test-vectors/` | Cross-implementation conformance vectors | 6 vectors |
| `examples/static-html/` | Single-file demo with passkey signing in the browser | runnable |
| `examples/astro-blog/` | Static blog with sign-on-build | runnable |
| `docs/` | Landing page (`docs/index.html`), FAQ, adopters list | |

## TL;DR — why does this exist?

| Existing | Why it doesn't fit individuals |
|---|---|
| C2PA / Content Credentials | Publisher-tier (Adobe, NYT). CA-issued certs. |
| Sigstore / Cosign | Code artifacts. Requires OIDC login. |
| ENS / Web3 names | Costs gas. Wallet, not hardware. |
| Worldcoin / orb scans | Centralized, biometric. |
| Platform "verified" badges | Per-platform, paid, KYC. |

OIS Sign is the missing primitive: free, hardware-backed, pseudonymous,
cross-platform, verifiable offline.

## Quickstart

### Run the unit tests + conformance vectors

```bash
git clone https://github.com/PRYSYM/ois-sign
cd ois-sign
npm install
npm test                # 35 unit tests
npm run test:vectors    # 6 conformance vectors
```

### Try the static HTML demo

```bash
npx serve .             # serve the repo root
# open http://localhost:3000/examples/static-html/
```

Click **Sign this article** → browser prompts for a passkey, derives a
3-symbol identity, embeds an `<oisig>` block. Click **Verify the
signature** → state is `VERIFIED_OFFLINE`.

### Sign a Markdown file from the CLI

```bash
npm link --workspace=@ois/sign-cli
ois-sign keygen ./mykey.pem
ois-sign whoami ./mykey.pem            # → ⚙-🌊-🔥  —  gear-wave-fire
ois-sign sign post.md --key ./mykey.pem --inline-key
ois-sign verify post.md                # → VERIFIED_OFFLINE
```

### Load the browser extension (unpacked, for development)

```bash
node packages/extension/build.mjs      # copies sign-core into lib/
```

Then in Chrome: `chrome://extensions` → Developer mode → "Load unpacked"
→ select `packages/extension/`. In Firefox: `about:debugging` → This
Firefox → "Load Temporary Add-on" → pick `packages/extension/manifest.json`.

Visit `examples/static-html/index.html` after signing — a green "Signed"
badge appears next to the article.

### Install the WordPress plugin (locally)

```bash
node packages/wordpress-plugin/build.mjs
```

Copy `packages/wordpress-plugin/` into `wp-content/plugins/ois-sign/`,
activate it in WP Admin, configure the discovery URL under Settings → OIS
Sign, then add the "OIS Sign" block to a post and click "Sign this post".

## How it works (one screen)

```
                        ┌──────────────────────┐
   author's browser     │  passkey (P-256)     │
                        └──────────┬───────────┘
                                   │   navigator.credentials.get()
            content + scope        ▼
            +---------+   canonicalize + hash         signed_bytes =
content ──▶ |  core   │ ──────────────────────────▶  "OIS-SIGN-v1\n..."
            +---------+                                       │
                                                              ▼
                                                   ECDSA-P256-SHA256
                                                              │
                                                              ▼
                                       <oisig data-symbol-id="⚙-🌊-🔥"
                                              data-content-hash="sha256-..."
                                              data-signature="..."
                                              data-public-key-spki="..." hidden></oisig>

   reader's browser  ──▶  extension scans DOM, finds <oisig>
                          recompute hash, verify ECDSA, re-derive symbol-id
                          ──▶ "Signed · ⚙-🌊-🔥"
```

See [`specs/signature-block.md`](specs/signature-block.md) and
[`specs/canonicalization.md`](specs/canonicalization.md) for full details.

## Security model (one screen)

| Threat | Defense |
|---|---|
| Replay sig on different content | Content hash bound into signed bytes |
| Hostile discovery returns wrong key | Verifier re-derives symbol from key — mismatch → `INVALID` |
| Forged signature | P-256 ECDSA — infeasible without private key |
| AI-generated impersonation | Same as forged signature |
| Sig stripped by platform | Falls back to `UNVERIFIED`, never falsely `VERIFIED` |

## License

MIT. See [LICENSE](LICENSE).

Part of the [Open Identity Symbols](https://github.com/PRYSYM/open-identity-symbols) ecosystem.
