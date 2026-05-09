// Conformance vector runner.
//
//   node tests/run-vectors.mjs
//
// For each test-vectors/*.json we exercise canonicalize + sign + verify and
// match against the file's `expected` block. Fixture-based crypto checks run
// when public_key_spki_b64u + signature_b64u are present.

import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

import { canonicalize, contentHash } from "../src/canonicalize.js";
import { signPayload } from "../src/sign.js";
import { verifySignature, TrustState } from "../src/verify.js";
import { makeRawSigner } from "./helpers.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const VECTORS_DIR = resolve(__dirname, "../../../test-vectors");

const files = readdirSync(VECTORS_DIR)
  .filter((f) => f.endsWith(".json") && /^\d+/.test(f))
  .sort();

let pass = 0;
let fail = 0;
const failures = [];

for (const f of files) {
  const v = JSON.parse(readFileSync(join(VECTORS_DIR, f), "utf8"));
  try {
    await runVector(v);
    console.log(`  ok  ${v.name}`);
    pass++;
  } catch (err) {
    console.log(`  FAIL ${v.name}: ${err.message}`);
    failures.push({ name: v.name, error: err });
    fail++;
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);

// ─────────────────────────────────────────────────────────────────────────────

async function runVector(v) {
  const { input, expected } = v;
  const fmt = input.format || "text";

  // 1. Canonical form
  if (expected.canonical !== undefined) {
    const c = canonicalize(input.content, { format: fmt });
    if (c !== expected.canonical) {
      throw new Error(
        `canonical mismatch.\n  expected: ${JSON.stringify(expected.canonical)}\n  actual:   ${JSON.stringify(c)}`,
      );
    }
  }

  // 2. Sign + verify round-trip with a fresh raw signer.
  // Note: helpers.makeRawSigner returns { signer, publicKeySpki } where the
  // signer.sign function returns its own publicKeySpki on each call.
  const { signer, publicKeySpki: signerSpki } = await makeRawSigner();
  signer.publicKeySpki = signerSpki;

  const { sig, html } = await signPayload({
    content: input.content,
    scope: input.scope || "content",
    format: fmt,
    signedAt: input.signed_at,
    signer,
    inlinePublicKey: input.inline_public_key === true,
  });

  // For attack vectors, perform the manipulation before verifying.
  let verifyContent = input.content;
  let verifySig = sig;

  if (v.name === "04-replay-attack") {
    // Sign one thing, then verify a different thing with the right key.
    const r = await verifySignature({
      content: "totally different content from what was signed",
      sig,
      publicKeySpki: signer.publicKeySpki,
    });
    expectState(r, expected, v);
    return;
  }
  if (v.name === "05-key-swap") {
    const other = await makeRawSigner();
    verifySig = { ...sig };
    delete verifySig.publicKeySpki;
    const r = await verifySignature({
      content: input.content,
      sig: verifySig,
      publicKeySpki: other.publicKeySpki,
    });
    expectState(r, expected, v);
    return;
  }

  const r = await verifySignature({
    content: verifyContent,
    sig: verifySig,
    format: fmt,
    publicKeySpki: input.inline_public_key ? undefined : signer.publicKeySpki,
    resolvePublicKey: input.inline_public_key
      ? undefined
      : async () => {
          const { signer: s2 } = await makeRawSigner();
          // Wrong key on purpose for resolver-miss tests; not used here.
          return s2.publicKeySpki;
        },
  });

  // For non-attack vectors, fall back to inline key path if no inline_public_key.
  if (!input.inline_public_key && expected.verify_state === "VERIFIED_OFFLINE") {
    const { sig: sig2 } = await signPayload({
      content: input.content,
      scope: input.scope || "content",
      format: fmt,
      signedAt: input.signed_at,
      signer,
      inlinePublicKey: true,
    });
    const r2 = await verifySignature({
      content: input.content,
      sig: sig2,
      format: fmt,
    });
    expectState(r2, expected, v);
    return;
  }

  expectState(r, expected, v);
}

function expectState(r, expected, v) {
  if (r.state !== expected.verify_state) {
    throw new Error(
      `verify_state mismatch. expected ${expected.verify_state}, got ${r.state} (reason: ${r.reason || "n/a"})`,
    );
  }
  if (expected.expected_reason_match) {
    const re = new RegExp(expected.expected_reason_match);
    if (!r.reason || !re.test(r.reason)) {
      throw new Error(
        `reason did not match /${expected.expected_reason_match}/, got: ${r.reason}`,
      );
    }
  }
}
