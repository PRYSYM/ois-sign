# OIS-SIGN-v1: Signature Block Specification

**Status:** Draft v1
**Last updated:** 2026-05-05

This document defines the on-the-wire signature block. Two encodings are
defined; both express identical semantics. A conformant verifier MUST accept
both.

## 1. HTML form (preferred)

```html
<oisig
  data-version="1"
  data-symbol-id="⚙-🌊-🔥"
  data-alias="gear-wave-fire"
  data-key-id="abc123def4567890"
  data-scope="content"
  data-content-hash="sha256-base64url"
  data-signed-at="2026-05-05T12:34:56Z"
  data-signature="base64url-ecdsa-p256"
  data-mode="raw"
  data-discovery="https://ois-discovery.kathirpsmy.workers.dev"
  data-public-key-spki="base64url-spki"
  data-auth-data="base64url-authData"
  data-client-data="base64url-clientDataJSON"
  hidden></oisig>
```

The `<oisig>` tag is a custom inline element. The `hidden` attribute keeps it
invisible to readers. It MUST appear at the **end** of the content it signs
(end of the article, comment, or page region).

## 2. Markdown / plaintext fallback

```
---ois-signature-v1
symbol-id: ⚙-🌊-🔥
alias: gear-wave-fire
key-id: abc123def4567890
scope: content
content-hash: sha256-base64url
signed-at: 2026-05-05T12:34:56Z
signature: base64url-ecdsa-p256
mode: raw
discovery: https://ois-discovery.kathirpsmy.workers.dev
public-key-spki: base64url-spki
---
```

The fence opener MUST be `---ois-signature-v1` at column 0 (no leading
whitespace, no quote characters). The closer is `---` at column 0. Quoted or
indented copies (e.g. inside `> ` blockquotes) are NOT recognized as
signatures and are preserved by the canonicalizer as ordinary content.

## 3. Field reference

| Field | Required | Notes |
|---|---|---|
| `version` | yes | Always `"1"` for OIS-SIGN-v1. Implicit in markdown fence. |
| `symbol-id` | yes | Three Unicode symbols joined by `-`. MUST derive from `public-key-spki`. |
| `alias` | yes | Three English words joined by `-`. Convenience; binding is via symbol-id. |
| `key-id` | yes | First 16 hex chars of SHA-256(SPKI). Used for cache lookup. |
| `scope` | yes | `content` \| `page` \| `selection`. See §4. |
| `content-hash` | yes | `sha256-<base64url>`. Hash of canonical content (see canonicalization.md). |
| `signed-at` | yes | RFC 3339 / ISO 8601 timestamp at second precision. |
| `signature` | yes | base64url-encoded ECDSA-P256 signature. |
| `mode` | optional | `raw` (default) \| `webauthn`. Determines how signature is verified. |
| `discovery` | optional | URL of an OIS discovery server that should hold the SPKI for `key-id`. |
| `public-key-spki` | optional | base64url SPKI bytes. Inline keys allow fully offline verification. |
| `auth-data` | webauthn only | base64url WebAuthn authenticatorData. |
| `client-data` | webauthn only | base64url WebAuthn clientDataJSON. |

## 4. Scope

- `content` — the canonical text/HTML of the **enclosing semantic element**
  (`<article>`, `<main>`, the post body in a CMS, the comment body) up to but
  not including the signature block itself.
- `page` — the entire document body, signature block excluded.
- `selection` — explicit byte range; reserved for future use. v1 verifiers
  MAY treat this as `UNVERIFIED`.

In practice, signing platforms use `content` for posts/comments and `page`
for whole-page signing where the whole DOM is trusted.

## 5. Position rules

A signature block MUST appear *after* the content it signs. A verifier MAY
restrict its search to the immediately-preceding sibling region in the DOM.
Multiple `<oisig>` blocks in one document represent multiple distinct
signatures (e.g. a thread of signed comments).

## 6. What gets signed

The signed bytes are:

```
"OIS-SIGN-v1\n" || scope || "\n" || content_hash || "\n" || signed_at
```

UTF-8 encoded. For raw mode, this byte string is signed directly with
ECDSA-P256-SHA256. For WebAuthn mode, SHA-256 of this string is used as the
WebAuthn `challenge`, and `clientDataJSON` + `authenticatorData` are included
in the block so verifiers can rebuild the actual signed-by-WebAuthn blob.

## 7. Versioning

`version` and the literal prefix `OIS-SIGN-v1` are baked into both the block
and the signed bytes. Future spec versions (`OIS-SIGN-v2`) will use a new
prefix and a new fence opener (`---ois-signature-v2`) so v1 verifiers fail
closed (`UNVERIFIED`) rather than mis-verifying.

A v1 verifier MUST remain available forever; deprecation is not deletion.
