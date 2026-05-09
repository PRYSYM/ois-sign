#!/usr/bin/env node
// ois-sign CLI — sign and verify Markdown / HTML / text files.
//
// Usage:
//   ois-sign sign <file> [--key <pkcs8.pem>] [--gen-key <pkcs8.pem>] [--scope content|page]
//                        [--inline-key] [--discovery <url>] [--format text|html|markdown]
//   ois-sign verify <file>
//   ois-sign keygen <pkcs8.pem>
//   ois-sign whoami <pkcs8.pem>     # show the symbol-id derived from the key
//
// Notes:
// - The CLI uses raw mode P-256 (no WebAuthn — Node has no passkey).
// - Signed files are written in place: an `<oisig>` block (HTML form) is
//   appended for HTML files, otherwise the markdown ---ois-signature-v1
//   fence is used.

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { webcrypto } from "node:crypto";

import {
  signPayload,
  verifySignature,
  findBlocks,
  deriveIdentity,
  toBase64Url,
  fromBase64Url,
} from "@ois/sign-core";

const subtle = webcrypto.subtle;
const args = process.argv.slice(2);
const cmd = args[0];

try {
  if (cmd === "sign") await cmdSign(args.slice(1));
  else if (cmd === "verify") await cmdVerify(args.slice(1));
  else if (cmd === "keygen") await cmdKeygen(args.slice(1));
  else if (cmd === "whoami") await cmdWhoami(args.slice(1));
  else usage();
} catch (err) {
  console.error("error:", err.message || err);
  process.exit(1);
}

// ─────────────────────────────────────────────────────────────────────────────

async function cmdSign(rest) {
  const opts = parseFlags(rest, {
    "--key": "string",
    "--gen-key": "string",
    "--scope": "string",
    "--format": "string",
    "--discovery": "string",
    "--inline-key": "bool",
  });
  const file = opts._[0];
  if (!file) usage();

  const text = readFileSync(file, "utf8");
  const format = opts["--format"] || guessFormat(file);
  const scope = opts["--scope"] || "content";

  const keyPath = opts["--key"] || opts["--gen-key"];
  if (!keyPath) {
    throw new Error(
      "either --key <pkcs8.pem> or --gen-key <pkcs8.pem> is required.",
    );
  }
  let { privateKey, publicKeySpki } =
    opts["--gen-key"] || !existsSync(keyPath)
      ? await keygenAndSave(keyPath)
      : await loadKey(keyPath);

  const signer = {
    async sign(message) {
      const sig = new Uint8Array(
        await subtle.sign(
          { name: "ECDSA", hash: "SHA-256" },
          privateKey,
          message,
        ),
      );
      return { signature: sig, publicKeySpki };
    },
  };

  const { sig, html, markdown } = await signPayload({
    content: stripExistingBlocks(text),
    scope,
    format,
    signer,
    discovery: opts["--discovery"] || undefined,
    inlinePublicKey: !!opts["--inline-key"],
  });

  const block = format === "html" ? html : markdown;
  const out = stripExistingBlocks(text).replace(/\s*$/, "") + "\n\n" + block + "\n";
  writeFileSync(file, out);

  console.log(`signed ${file}`);
  console.log(`  symbol: ${sig.symbolId}`);
  console.log(`  alias:  ${sig.alias}`);
  console.log(`  scope:  ${sig.scope}`);
}

async function cmdVerify(rest) {
  const file = rest[0];
  if (!file) usage();
  const text = readFileSync(file, "utf8");
  const blocks = findBlocks(text);
  if (!blocks.length) {
    console.log("UNVERIFIED — no signature block in", file);
    process.exit(2);
  }
  for (const b of blocks) {
    const r = await verifySignature({
      content: text,
      sig: b.sig,
      format: guessFormat(file),
    });
    console.log(`${r.state}  ${b.sig.symbolId} ${b.sig.alias || ""}`);
    if (r.reason) console.log("  reason:", r.reason);
  }
}

async function cmdKeygen(rest) {
  const out = rest[0];
  if (!out) {
    console.error("usage: ois-sign keygen <out.pem>");
    process.exit(1);
  }
  await keygenAndSave(out);
  console.log("wrote", out);
}

async function cmdWhoami(rest) {
  const path = rest[0];
  if (!path) usage();
  const { publicKeySpki } = await loadKey(path);
  const id = await deriveIdentity(publicKeySpki);
  console.log(id.symbolId, " — ", id.alias);
}

// ─────────────────────────────────────────────────────────────────────────────

async function keygenAndSave(path) {
  const kp = await subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  );
  const pkcs8 = new Uint8Array(await subtle.exportKey("pkcs8", kp.privateKey));
  const spki = new Uint8Array(await subtle.exportKey("spki", kp.publicKey));

  const pem =
    `-----BEGIN PRIVATE KEY-----\n` +
    chunked(toB64(pkcs8), 64) +
    `\n-----END PRIVATE KEY-----\n` +
    `-----BEGIN PUBLIC KEY-----\n` +
    chunked(toB64(spki), 64) +
    `\n-----END PUBLIC KEY-----\n`;
  writeFileSync(path, pem);
  return { privateKey: kp.privateKey, publicKeySpki: spki };
}

async function loadKey(path) {
  const pem = readFileSync(path, "utf8");
  const priv = pemBlock(pem, "PRIVATE KEY");
  const pub = pemBlock(pem, "PUBLIC KEY");
  if (!priv) throw new Error(`no PRIVATE KEY in ${path}`);
  if (!pub) throw new Error(`no PUBLIC KEY in ${path}`);
  const privateKey = await subtle.importKey(
    "pkcs8",
    fromB64(priv),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  return { privateKey, publicKeySpki: fromB64(pub) };
}

function pemBlock(pem, type) {
  const re = new RegExp(`-----BEGIN ${type}-----([\\s\\S]+?)-----END ${type}-----`);
  const m = pem.match(re);
  if (!m) return null;
  return m[1].replace(/\s+/g, "");
}
function toB64(bytes) {
  return Buffer.from(bytes).toString("base64");
}
function fromB64(s) {
  return new Uint8Array(Buffer.from(s, "base64"));
}
function chunked(s, n) {
  const out = [];
  for (let i = 0; i < s.length; i += n) out.push(s.slice(i, i + n));
  return out.join("\n");
}

function guessFormat(filename) {
  if (/\.html?$/i.test(filename)) return "html";
  if (/\.md$/i.test(filename)) return "markdown";
  return "text";
}

function stripExistingBlocks(s) {
  return s
    .replace(/<oisig\b[^>]*?(?:\/>|>[\s\S]*?<\/oisig\s*>)/gi, "")
    .replace(/^---ois-signature-v1\b[\s\S]*?^---\s*$/gim, "");
}

function parseFlags(argv, schema) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a in schema) {
      if (schema[a] === "bool") out[a] = true;
      else { out[a] = argv[++i]; }
    } else if (a.startsWith("--")) {
      throw new Error(`unknown flag: ${a}`);
    } else {
      out._.push(a);
    }
  }
  return out;
}

function usage() {
  console.error(`Usage:
  ois-sign sign <file> [--key <pem>] [--gen-key <pem>] [--scope content|page]
                       [--inline-key] [--discovery <url>] [--format text|html|markdown]
  ois-sign verify <file>
  ois-sign keygen <pem>
  ois-sign whoami <pem>`);
  process.exit(1);
}
