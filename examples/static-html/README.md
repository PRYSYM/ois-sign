# static-html example

A single self-contained HTML page that uses `@ois/sign-core` directly from
its source files. No build step, no bundler.

## Run

```bash
# From the repo root, serve the whole tree (so the relative ESM imports work):
npx serve .
# Open the URL it prints, then navigate to /examples/static-html/
```

`python -m http.server` works too — anything that serves the repo root over
HTTP and supports proper MIME types for `.js` files.

## What it shows

- Click "Sign this article" → browser asks for a passkey, derives a 3-symbol
  identity, signs the article, and embeds an `<oisig>` block.
- Click "Verify the signature" → recomputes the canonical hash and verifies
  the ECDSA P-256 signature against the inline SPKI. State is
  `VERIFIED_OFFLINE`.
- Tamper with the article text in DevTools, then verify again → state
  becomes `INVALID` with reason `content hash mismatch`.

## Caveat

A passkey created here is bound to the origin you serve from. If you serve
on `localhost:3000` once and `localhost:5000` next time, you'll get a
different passkey (and therefore a different symbol).
