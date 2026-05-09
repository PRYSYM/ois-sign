# OIS-SIGN-v1: Canonicalization Rules

**Status:** Draft v1
**Last updated:** 2026-05-05

Canonicalization is the most fragile part of any content-signing scheme. If
two implementations disagree by a single byte, signatures break. Every rule
below is normative. Test vectors in `test-vectors/*.json` are authoritative
when the prose is ambiguous.

## 1. Overview

Given raw input `content` and a `format` (`html`, `text`, or `markdown`), a
conformant canonicalizer MUST produce a deterministic UTF-8 string. The
SHA-256 of that string's UTF-8 bytes is the `content_hash`.

```
canonical = canonicalize(content, format)
hash      = "sha256-" + base64url(SHA-256(UTF-8(canonical)))
```

## 2. Steps (in order)

### 2.1. Strip signature blocks

Remove every OIS signature block from the input first, before any other
transformation. This must happen even if the signature block is the one
currently being computed (canonical form must not depend on the signature
itself).

- HTML form: every `<oisig ...>...</oisig>` and self-closing `<oisig .../>`
  match. Case-insensitive on the tag name.
- Markdown form: every `^---ois-signature-v1\b ... ^---$` block, **anchored
  to the start of a line**. Quoted (`> ---ois-signature-v1`) or indented
  copies are NOT stripped — they are content (e.g. quoting another author's
  signed post).

### 2.2. HTML-only normalization (skip for `text`/`markdown`)

When `format === "html"`:

1. Strip HTML comments: `<!-- ... -->`.
2. Strip `<script>` and `<style>` elements (entire element, including
   contents).
3. For every opening tag, drop attributes not in the allowlist. Default
   allowlist: `href`, `src`, `alt`, `title`. (`class`, `style`, `id`,
   `data-*` are dropped.) Implementations MAY accept a custom allowlist via
   options, but the signature is computed against whatever allowlist the
   signer used; the same list must be advertised to verifiers (e.g. via
   spec extension or implicit defaults).
4. Tag attributes that survive are re-emitted as `name="value"` with `"`
   inside values escaped as `&quot;`. Order is the original document order.
5. The opening tag is rewritten as `<tag>` (no attributes) when the
   allowlist removes everything.

### 2.3. Unicode NFC

Normalize the entire string using `String.prototype.normalize("NFC")`. This
ensures combined characters such as `é` ↔ `e + ◌́` produce the same bytes.

### 2.4. Line-ending normalization

Replace every `\r\n` and standalone `\r` with `\n`. The canonical form uses
LF only.

### 2.5. Per-line whitespace

For each line:

1. Replace runs of `\t` and ` ` (space) with a single space.
2. Trim leading and trailing whitespace.

A line that consists only of whitespace becomes the empty string. Empty
lines BETWEEN content are preserved (they represent paragraph breaks). Empty
lines at the very start and end of the document are removed.

### 2.6. Trim document edges

Remove any leading or trailing `\n` characters from the result.

## 3. Hash and signed bytes

```
canonical    = result of §2
content_hash = "sha256-" + base64url(SHA-256(UTF-8(canonical)))
signed_bytes = UTF-8("OIS-SIGN-v1\n" + scope + "\n" + content_hash + "\n" + signed_at)
```

`base64url` is RFC 4648 §5 with `=` padding stripped.

## 4. Stability commitment

The canonicalization rules for `OIS-SIGN-v1` are frozen with this document.
Bug fixes are allowed only if they affect content that no signer would
produce in practice. Substantive changes will produce `OIS-SIGN-v2` with a
new version prefix.

## 5. Reference: things explicitly NOT done

- No DOM serialization round-trip. We do not require an HTML parser; the
  canonicalizer operates on the source text with regular expressions. This
  trades some HTML edge-case fidelity for cross-implementation simplicity.
- No CSS sanitization (we drop `class`/`style` outright).
- No script execution. We strip `<script>` rather than evaluating.
- No HTML entity normalization (`&amp;` is preserved as written).
- No URL canonicalization in `href`/`src`. Whatever the document said
  is what gets signed.

## 6. Test vectors

`test-vectors/01-html-post.json` through `test-vectors/06-offline-inline-key.json`
are part of this specification. Any change to canonicalization that breaks a
vector requires a v2 of the spec.
