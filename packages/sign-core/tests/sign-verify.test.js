import { describe, it, expect } from "vitest";
import { signPayload } from "../src/sign.js";
import { verifySignature, verifyDocument, TrustState } from "../src/verify.js";
import { findBlocks } from "../src/block.js";
import { makeRawSigner } from "./helpers.js";
import { fromBase64Url } from "../src/bytes.js";

describe("sign + verify round trip (raw mode)", () => {
  it("signs and verifies inline-key plaintext", async () => {
    const { signer, publicKeySpki } = await makeRawSigner();
    const content = "I wrote this paragraph by hand.";

    const { sig, html } = await signPayload({
      content,
      scope: "content",
      format: "text",
      signer,
      inlinePublicKey: true,
    });

    expect(sig.mode).toBe("raw");
    expect(sig.publicKeySpki).toBeDefined();
    expect(html).toContain("<oisig");

    const r = await verifySignature({
      content: content + "\n" + html,
      sig,
      format: "text",
    });
    expect(r.state).toBe(TrustState.VERIFIED_OFFLINE);
  });

  it("verifies via resolvePublicKey when no inline key", async () => {
    const { signer, publicKeySpki } = await makeRawSigner();
    const content = "Resolvable key path.";

    const { sig, html } = await signPayload({ content, signer });
    expect(sig.publicKeySpki).toBeUndefined();

    const result = await verifySignature({
      content: content + "\n" + html,
      sig,
      resolvePublicKey: async (keyId) => {
        expect(keyId).toBe(sig.keyId);
        return publicKeySpki;
      },
      online: true,
    });
    expect(result.state).toBe(TrustState.VERIFIED_ONLINE);
  });

  it("rejects when content has been tampered with", async () => {
    const { signer } = await makeRawSigner();
    const { sig } = await signPayload({
      content: "original",
      signer,
      inlinePublicKey: true,
    });
    const r = await verifySignature({
      content: "tampered",
      sig,
    });
    expect(r.state).toBe(TrustState.INVALID);
    expect(r.reason).toMatch(/content hash/);
  });

  it("rejects key-swap attacks", async () => {
    const { signer } = await makeRawSigner();
    const other = await makeRawSigner();
    const { sig } = await signPayload({
      content: "x",
      signer,
      inlinePublicKey: true,
    });
    // Swap the inline SPKI to a different key.
    const tampered = { ...sig };
    delete tampered.publicKeySpki;
    const r = await verifySignature({
      content: "x",
      sig: tampered,
      publicKeySpki: other.publicKeySpki,
    });
    expect(r.state).toBe(TrustState.INVALID);
  });

  it("rejects key-id mismatch", async () => {
    const { signer } = await makeRawSigner();
    const { sig } = await signPayload({
      content: "x",
      signer,
      inlinePublicKey: true,
    });
    const tampered = { ...sig, keyId: "0000000000000000" };
    const r = await verifySignature({ content: "x", sig: tampered });
    expect(r.state).toBe(TrustState.INVALID);
    expect(r.reason).toMatch(/key-id/);
  });

  it("rejects symbol-id forgery (claim a different symbol than derives)", async () => {
    const { signer } = await makeRawSigner();
    const { sig } = await signPayload({
      content: "x",
      signer,
      inlinePublicKey: true,
    });
    const tampered = { ...sig, symbolId: "a-b-c" };
    const r = await verifySignature({ content: "x", sig: tampered });
    expect(r.state).toBe(TrustState.INVALID);
    expect(r.reason).toMatch(/symbol-id/);
  });

  it("UNVERIFIED if no key resolvable", async () => {
    const { signer } = await makeRawSigner();
    const { sig } = await signPayload({ content: "y", signer });
    const r = await verifySignature({ content: "y", sig });
    expect(r.state).toBe(TrustState.UNVERIFIED);
  });
});

describe("verifyDocument", () => {
  it("returns one entry per signature block", async () => {
    const { signer } = await makeRawSigner();
    const { html } = await signPayload({
      content: "doc one",
      signer,
      inlinePublicKey: true,
    });
    const { html: html2 } = await signPayload({
      content: "doc two",
      signer,
      inlinePublicKey: true,
    });
    const doc = `doc one\n${html}\n--- separator ---\ndoc two\n${html2}`;
    // verifyDocument verifies each block against the WHOLE document context;
    // since each block was signed for its own subset, the second block will
    // mismatch — that's fine, this test just checks that 2 results come back.
    const results = await verifyDocument(doc);
    expect(results).toHaveLength(2);
  });

  it("returns UNVERIFIED for unsigned content", async () => {
    const r = await verifyDocument("plain unsigned text");
    expect(r).toHaveLength(1);
    expect(r[0].state).toBe(TrustState.UNVERIFIED);
  });
});

describe("html scope", () => {
  it("round-trips through canonicalization stripping decorative attrs", async () => {
    const { signer } = await makeRawSigner();
    const content = `<article><p>The point.</p></article>`;
    const { sig } = await signPayload({
      content,
      format: "html",
      signer,
      inlinePublicKey: true,
    });
    const r = await verifySignature({
      content: `<article class="prose mt-8"><p id="p1">The point.</p></article>`,
      sig,
      format: "html",
    });
    // The signature should still verify because decorative attrs are stripped
    // by canonicalization.
    expect(r.state).toBe(TrustState.VERIFIED_OFFLINE);
  });
});
