import { describe, it, expect } from "vitest";
import {
  canonicalize,
  contentHash,
  buildSignedBytes,
} from "../src/canonicalize.js";
import { utf8Decode } from "../src/bytes.js";

describe("canonicalize", () => {
  it("normalizes line endings to LF", () => {
    expect(canonicalize("a\r\nb\rc\n")).toBe("a\nb\nc");
  });

  it("collapses internal whitespace runs and trims", () => {
    expect(canonicalize("  hello   world  \n   bar  ")).toBe("hello world\nbar");
  });

  it("drops leading and trailing blank lines", () => {
    expect(canonicalize("\n\n  hi  \n\n")).toBe("hi");
  });

  it("strips an HTML <oisig> block in text mode", () => {
    const input = `Hello\n<oisig data-version="1" data-symbol-id="a-b-c" data-alias="x-y-z" data-key-id="ff" data-scope="content" data-content-hash="sha256-abc" data-signed-at="2026-01-01T00:00:00Z" data-signature="zzz"></oisig>\nworld`;
    // The oisig block is on its own line; stripping leaves a blank line that
    // canonicalization preserves (blank lines are paragraph breaks, semantic).
    expect(canonicalize(input)).toBe("Hello\n\nworld");
  });

  it("strips a markdown ois-signature-v1 block", () => {
    const input = [
      "Hello",
      "---ois-signature-v1",
      "symbol-id: a-b-c",
      "alias: x-y-z",
      "key-id: ff",
      "scope: content",
      "content-hash: sha256-abc",
      "signed-at: 2026-01-01T00:00:00Z",
      "signature: zzz",
      "---",
    ].join("\n");
    expect(canonicalize(input)).toBe("Hello");
  });

  it("html scope drops disallowed attributes", () => {
    const input =
      `<p class="x" id="y" data-foo="z" href="/a">Hi</p>`;
    const out = canonicalize(input, { format: "html" });
    expect(out).toContain("href=\"/a\"");
    expect(out).not.toContain("class=");
    expect(out).not.toContain("data-foo");
    expect(out).not.toContain("id=");
  });

  it("html scope strips <script> and <style>", () => {
    const input = `<style>p{color:red}</style><script>alert(1)</script><p>hi</p>`;
    const out = canonicalize(input, { format: "html" });
    expect(out).toBe("<p>hi</p>");
  });
});

describe("contentHash", () => {
  it("produces a sha256-... base64url string", async () => {
    const h = await contentHash("hello");
    expect(h).toMatch(/^sha256-[A-Za-z0-9_-]{43}$/);
  });

  it("is deterministic across whitespace variations", async () => {
    const a = await contentHash("hello world");
    const b = await contentHash("  hello\t world  ");
    expect(a).toBe(b);
  });

  it("differs for different content", async () => {
    const a = await contentHash("hello");
    const b = await contentHash("world");
    expect(a).not.toBe(b);
  });
});

describe("buildSignedBytes", () => {
  it("produces the documented format", () => {
    const bytes = buildSignedBytes({
      scope: "content",
      contentHash: "sha256-X",
      signedAt: "2026-01-01T00:00:00Z",
    });
    expect(utf8Decode(bytes)).toBe("OIS-SIGN-v1\ncontent\nsha256-X\n2026-01-01T00:00:00Z");
  });

  it("requires every field", () => {
    expect(() => buildSignedBytes({ scope: "content", contentHash: "h" })).toThrow();
    expect(() => buildSignedBytes({ scope: "content", signedAt: "t" })).toThrow();
    expect(() => buildSignedBytes({ contentHash: "h", signedAt: "t" })).toThrow();
  });
});
