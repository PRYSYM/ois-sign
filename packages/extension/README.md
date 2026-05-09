# OIS Signed Web — browser extension

MV3 extension for Chrome and Firefox. Scans every page for `<oisig>` blocks
and renders a verification badge next to the signed content.

## Install (development)

```bash
# From the repo root:
node packages/extension/build.mjs
node packages/extension/scripts/gen-icons.mjs   # optional — re-create placeholder icons
```

### Chrome / Edge

1. Open `chrome://extensions` (or `edge://extensions`).
2. Enable **Developer mode** (top right).
3. Click **Load unpacked**.
4. Pick the `packages/extension/` directory.

### Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on**.
3. Pick `packages/extension/manifest.json`.

(Firefox temporary add-ons disappear at browser restart. For permanent
install, sign through AMO or use Firefox Developer Edition with
`xpinstall.signatures.required = false`.)

## Test it

1. Build the static-html demo signing flow:
   ```bash
   npx serve .
   # open http://localhost:3000/examples/static-html/
   # click "Sign this article"
   ```
2. With the extension loaded, the page should show a green
   **Signed · ⚙-🌊-🔥** badge next to the article.
3. Click the badge → modal with key id, mode, discovery URL, etc.

## Settings

Click the extension icon → **Settings**. Edit the trusted-discovery-server
allowlist. Discovery URLs not on this list are ignored (signatures with
inline keys still verify).

## Permissions

- `storage` — caches resolved public keys (1-year TTL, 5000-entry cap).
- `activeTab` — used by the popup; not used by the content script.
- Content script matches `<all_urls>` so the badge appears on any signed
  page. The script reads the DOM and never sends the page contents to any
  external server.

## Files

| File | What |
|---|---|
| `manifest.json` | MV3 manifest |
| `background.js` | Service worker — discovery cache, lookup, allowlist enforcement |
| `content-script.js` | Scans DOM, verifies, renders Shadow-DOM badge |
| `popup.html` / `popup.js` | Action-button popup (cache stats, settings link) |
| `options.html` / `options.js` | Trusted-discovery-server allowlist editor |
| `verify-modal.html` / `verify-modal.css` | Modal opened when a badge is clicked |
| `lib/sign-core/` | Built copy of `@ois/sign-core` (ESM) |
| `icons/` | Placeholder PNGs (replace with artwork before publishing) |

## License

MIT.
