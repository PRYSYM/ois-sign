// Canonicalization rules for OIS-SIGN-v1.
//
// MUST stay byte-for-byte identical across implementations or signatures break.
// Spec source: specs/canonicalization.md
//
// Rules (v1):
//   1. Strip the <oisig> block and its Markdown-fallback equivalent.
//   2. Normalize Unicode to NFC.
//   3. Normalize line endings to LF (\n).
//   4. Strip leading/trailing whitespace from each line.
//   5. Collapse runs of internal whitespace inside lines to a single space.
//   6. Drop empty leading and trailing lines.
//   7. For HTML scope: drop attributes not in the allowlist
//      (default keeps href, src, alt, title); strip <script>, <style>, comments.
//   8. Hash with SHA-256.
//
// signed_bytes := UTF-8(
//   "OIS-SIGN-v1\n" || scope || "\n" || content_hash || "\n" || signed_at
// )

import { subtle } from "./_crypto.js";
import { utf8Encode, toBase64Url } from "./bytes.js";

const DEFAULT_HTML_ATTR_ALLOWLIST = ["href", "src", "alt", "title"];
const SIG_VERSION = "OIS-SIGN-v1";

// ─────────────────────────────────────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Canonicalize content into the deterministic form that gets hashed.
 *
 * @param {string} content   Raw HTML or text/Markdown.
 * @param {object} options
 * @param {"html"|"text"|"markdown"} options.format  Default "text".
 * @param {string[]} [options.htmlAttrAllowlist]      Attrs to keep on HTML elements.
 * @returns {string} Canonical UTF-8 string. Hash of utf8Encode(this) is content_hash.
 */
export function canonicalize(content, options = {}) {
  const format = options.format || "text";
  let s = String(content == null ? "" : content);

  // Always strip oisig blocks first — both HTML and markdown fallback forms.
  s = stripOisigBlocks(s);

  if (format === "html") {
    s = stripHtmlComments(s);
    s = stripHtmlElement(s, "script");
    s = stripHtmlElement(s, "style");
    const allowlist = options.htmlAttrAllowlist || DEFAULT_HTML_ATTR_ALLOWLIST;
    s = filterHtmlAttributes(s, allowlist);
  }

  // Unicode NFC normalization.
  s = s.normalize("NFC");

  // Line ending normalization → LF only.
  s = s.replace(/\r\n?/g, "\n");

  // Per-line: trim + collapse internal whitespace runs to single space.
  s = s
    .split("\n")
    .map((line) => line.replace(/[\t ]+/g, " ").trim())
    .join("\n");

  // Drop leading/trailing empty lines.
  s = s.replace(/^\n+/, "").replace(/\n+$/, "");

  return s;
}

/**
 * Compute SHA-256 of the canonical content.
 * @returns {Promise<string>} `sha256-<base64url>`
 */
export async function contentHash(content, options = {}) {
  const canon = canonicalize(content, options);
  const digest = await subtle.digest("SHA-256", utf8Encode(canon));
  return "sha256-" + toBase64Url(new Uint8Array(digest));
}

/**
 * Build the bytes that get signed by the passkey / private key.
 *   "OIS-SIGN-v1\n" + scope + "\n" + content_hash + "\n" + signed_at
 */
export function buildSignedBytes({ scope, contentHash, signedAt }) {
  if (!scope) throw new Error("scope is required");
  if (!contentHash) throw new Error("contentHash is required");
  if (!signedAt) throw new Error("signedAt is required");
  const text = `${SIG_VERSION}\n${scope}\n${contentHash}\n${signedAt}`;
  return utf8Encode(text);
}

// ─────────────────────────────────────────────────────────────────────────────
// Strip helpers
// ─────────────────────────────────────────────────────────────────────────────

// Match <oisig ...></oisig> and self-closing <oisig .../> variants. Case-insensitive.
const OISIG_HTML_RE =
  /<oisig\b[^>]*?(?:\/>|>[\s\S]*?<\/oisig\s*>)/gi;

// Match the markdown fallback: ---ois-signature-v1 ... ---
// MUST be line-anchored so that quoted/indented copies (e.g. `> ---ois-signature-v1`)
// are NOT stripped. Only an unindented block at column 0 is treated as a real
// signature.
const OISIG_MD_RE =
  /^---ois-signature-v1\b[\s\S]*?^---\s*$/gim;

export function stripOisigBlocks(s) {
  return s.replace(OISIG_HTML_RE, "").replace(OISIG_MD_RE, "");
}

function stripHtmlComments(s) {
  return s.replace(/<!--[\s\S]*?-->/g, "");
}

function stripHtmlElement(s, tag) {
  const re = new RegExp(
    `<${tag}\\b[^>]*?(?:>[\\s\\S]*?<\\/${tag}\\s*>|\\/>)`,
    "gi",
  );
  return s.replace(re, "");
}

// Walk every opening tag and drop attributes not in the allowlist.
// Naive regex parser — sufficient for canonicalization, not a security boundary.
function filterHtmlAttributes(html, allowlist) {
  const allowed = new Set(allowlist.map((a) => a.toLowerCase()));
  return html.replace(/<([a-zA-Z][\w-]*)\b([^>]*)>/g, (full, tag, attrs) => {
    if (!attrs.trim()) return `<${tag}>`;
    const kept = [];
    // Match: name, name="...", name='...', name=value
    const ATTR_RE =
      /([a-zA-Z_:][\w:.-]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'`<>=]+)))?/g;
    let m;
    while ((m = ATTR_RE.exec(attrs)) !== null) {
      const name = m[1].toLowerCase();
      if (!allowed.has(name)) continue;
      const value = m[2] !== undefined ? m[2] : m[3] !== undefined ? m[3] : m[4];
      if (value === undefined) {
        kept.push(name);
      } else {
        kept.push(`${name}="${value.replace(/"/g, "&quot;")}"`);
      }
    }
    return kept.length ? `<${tag} ${kept.join(" ")}>` : `<${tag}>`;
  });
}

export const _internal = {
  stripOisigBlocks,
  filterHtmlAttributes,
  stripHtmlElement,
  stripHtmlComments,
  SIG_VERSION,
  DEFAULT_HTML_ATTR_ALLOWLIST,
};
