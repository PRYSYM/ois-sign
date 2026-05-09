// Post-build signer for the Astro example.
// Walks dist/, finds every <article>, appends an <oisig> signature.
//
//   node scripts/sign-all.mjs
//
// Reads the signing key from ./signing-key.pem (use ois-sign keygen to make one).

import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { webcrypto } from "node:crypto";

import { signPayload } from "@ois/sign-core";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const DIST = resolve(ROOT, "dist");
const KEY_PATH = resolve(ROOT, "signing-key.pem");

if (!existsSync(KEY_PATH)) {
  console.error(`No signing key at ${KEY_PATH}.`);
  console.error(`Run: npx ois-sign keygen ${KEY_PATH}`);
  process.exit(1);
}

const subtle = webcrypto.subtle;
const pem = readFileSync(KEY_PATH, "utf8");
const priv = pemBlock(pem, "PRIVATE KEY");
const pub = pemBlock(pem, "PUBLIC KEY");
if (!priv || !pub) {
  console.error("signing-key.pem must contain both PRIVATE KEY and PUBLIC KEY.");
  process.exit(1);
}
const privateKey = await subtle.importKey(
  "pkcs8",
  Buffer.from(priv, "base64"),
  { name: "ECDSA", namedCurve: "P-256" },
  false,
  ["sign"],
);
const publicKeySpki = new Uint8Array(Buffer.from(pub, "base64"));

const signer = {
  async sign(message) {
    const sig = new Uint8Array(
      await subtle.sign({ name: "ECDSA", hash: "SHA-256" }, privateKey, message),
    );
    return { signature: sig, publicKeySpki };
  },
};

let signed = 0;

for (const file of walk(DIST)) {
  if (!file.endsWith(".html")) continue;
  let html = readFileSync(file, "utf8");
  if (!html.includes("<article")) continue;
  if (html.includes("<oisig")) continue;

  // Quickly extract the article HTML — naive, sufficient for the example.
  const m = html.match(/<article[\s\S]*?<\/article>/);
  if (!m) continue;

  const { html: block } = await signPayload({
    content: m[0],
    scope: "content",
    format: "html",
    signer,
    inlinePublicKey: true,
  });

  // Insert the block right before </article>.
  html = html.replace("</article>", `${block}\n</article>`);
  writeFileSync(file, html);
  console.log("signed", file);
  signed++;
}

console.log(`done. ${signed} file(s) signed.`);

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

function pemBlock(pem, type) {
  const re = new RegExp(`-----BEGIN ${type}-----([\\s\\S]+?)-----END ${type}-----`);
  const m = pem.match(re);
  return m ? m[1].replace(/\s+/g, "") : null;
}
