// Build and parse OIS signature blocks.
// Two encodings, identical semantics:
//   - HTML:     <oisig ... hidden></oisig>
//   - Markdown: ---ois-signature-v1 ... ---
//
// Spec: specs/signature-block.md

const REQUIRED_FIELDS = [
  "version",
  "symbol-id",
  "alias",
  "key-id",
  "scope",
  "content-hash",
  "signed-at",
  "signature",
];

const OPTIONAL_FIELDS = [
  "discovery",
  "public-key-spki",
  "auth-data",       // WebAuthn-mode authenticatorData (base64url)
  "client-data",     // WebAuthn-mode clientDataJSON (base64url)
  "mode",            // "raw" | "webauthn" — defaults to "raw" if absent
];

const ALL_FIELDS = [...REQUIRED_FIELDS, ...OPTIONAL_FIELDS];

// ─────────────────────────────────────────────────────────────────────────────
// Build
// ─────────────────────────────────────────────────────────────────────────────

/** Render a signature block as an HTML <oisig> tag. */
export function toHtmlBlock(sig) {
  validateSig(sig);
  const attrs = ALL_FIELDS
    .filter((f) => sig[camel(f)] != null)
    .map((f) => ` data-${f}="${escapeAttr(String(sig[camel(f)]))}"`)
    .join("");
  return `<oisig${attrs} hidden></oisig>`;
}

/** Render a signature block in the markdown fallback form. */
export function toMarkdownBlock(sig) {
  validateSig(sig);
  const lines = ["---ois-signature-v1"];
  for (const f of ALL_FIELDS) {
    const v = sig[camel(f)];
    if (v == null) continue;
    if (f === "version") continue; // version implicit in fence header
    lines.push(`${f}: ${v}`);
  }
  lines.push("---");
  return lines.join("\n");
}

// ─────────────────────────────────────────────────────────────────────────────
// Parse
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Find every signature block in `source` (string of HTML or text).
 * Returns array of { sig, raw, kind: "html"|"markdown", index, length }.
 */
export function findBlocks(source) {
  const blocks = [];
  for (const m of source.matchAll(
    /<oisig\b([^>]*?)(?:\/>|>[\s\S]*?<\/oisig\s*>)/gi,
  )) {
    const sig = parseHtmlAttrs(m[1]);
    if (!sig) continue;
    blocks.push({
      sig,
      raw: m[0],
      kind: "html",
      index: m.index,
      length: m[0].length,
    });
  }
  for (const m of source.matchAll(
    /---ois-signature-v1\b\s*\n([\s\S]*?)\n---/g,
  )) {
    const sig = parseMarkdownBody(m[1]);
    if (!sig) continue;
    blocks.push({
      sig,
      raw: m[0],
      kind: "markdown",
      index: m.index,
      length: m[0].length,
    });
  }
  blocks.sort((a, b) => a.index - b.index);
  return blocks;
}

/** Parse a single HTML <oisig> tag's attribute string. */
function parseHtmlAttrs(attrStr) {
  const sig = { version: "1" };
  const ATTR_RE =
    /data-([a-z][a-z0-9-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
  let m;
  while ((m = ATTR_RE.exec(attrStr)) !== null) {
    const k = m[1].toLowerCase();
    const v = m[2] !== undefined ? m[2] : m[3];
    if (!ALL_FIELDS.includes(k)) continue;
    sig[camel(k)] = unescapeAttr(v);
  }
  return hasMinimum(sig) ? sig : null;
}

/** Parse the body of a markdown ---ois-signature-v1 fence. */
function parseMarkdownBody(body) {
  const sig = { version: "1" };
  for (const line of body.split(/\r?\n/)) {
    const m = line.match(/^([a-z][a-z0-9-]*)\s*:\s*(.+)\s*$/i);
    if (!m) continue;
    const k = m[1].toLowerCase();
    if (!ALL_FIELDS.includes(k)) continue;
    sig[camel(k)] = m[2].trim();
  }
  return hasMinimum(sig) ? sig : null;
}

function hasMinimum(sig) {
  return REQUIRED_FIELDS.every((f) => sig[camel(f)] != null);
}

function validateSig(sig) {
  for (const f of REQUIRED_FIELDS) {
    if (sig[camel(f)] == null) {
      throw new Error(`signature block missing required field: ${f}`);
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function camel(kebab) {
  return kebab.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
}

function escapeAttr(s) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function unescapeAttr(s) {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

export const _internal = { REQUIRED_FIELDS, OPTIONAL_FIELDS, ALL_FIELDS, camel };
