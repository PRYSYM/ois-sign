import { describe, it, expect } from "vitest";
import { toHtmlBlock, toMarkdownBlock, findBlocks } from "../src/block.js";

const SAMPLE_SIG = {
  version: "1",
  symbolId: "⚙-🌊-🔥",
  alias: "gear-wave-fire",
  keyId: "abc123def4567890",
  scope: "content",
  contentHash: "sha256-deadbeef",
  signedAt: "2026-05-05T12:34:56Z",
  signature: "sigBase64Url",
  mode: "raw",
  discovery: "https://example.test",
};

describe("toHtmlBlock", () => {
  it("renders the documented kebab-case attributes", () => {
    const html = toHtmlBlock(SAMPLE_SIG);
    expect(html).toContain('data-version="1"');
    expect(html).toContain('data-symbol-id="⚙-🌊-🔥"');
    expect(html).toContain('data-key-id="abc123def4567890"');
    expect(html).toContain('data-content-hash="sha256-deadbeef"');
    expect(html).toContain('data-signed-at="2026-05-05T12:34:56Z"');
    expect(html).toContain('data-signature="sigBase64Url"');
    expect(html).toContain("hidden></oisig>");
  });

  it("throws if a required field is missing", () => {
    const bad = { ...SAMPLE_SIG };
    delete bad.signature;
    expect(() => toHtmlBlock(bad)).toThrow(/signature/);
  });
});

describe("toMarkdownBlock", () => {
  it("emits the ---ois-signature-v1 fence", () => {
    const md = toMarkdownBlock(SAMPLE_SIG);
    expect(md.startsWith("---ois-signature-v1\n")).toBe(true);
    expect(md.endsWith("\n---")).toBe(true);
    expect(md).toContain("symbol-id: ⚙-🌊-🔥");
  });
});

describe("findBlocks", () => {
  it("finds an HTML block", () => {
    const doc = `<p>Hi</p>${toHtmlBlock(SAMPLE_SIG)}<p>bye</p>`;
    const blocks = findBlocks(doc);
    expect(blocks).toHaveLength(1);
    expect(blocks[0].kind).toBe("html");
    expect(blocks[0].sig.symbolId).toBe("⚙-🌊-🔥");
  });

  it("finds a markdown block", () => {
    const doc = `Hi\n\n${toMarkdownBlock(SAMPLE_SIG)}\n`;
    const blocks = findBlocks(doc);
    expect(blocks).toHaveLength(1);
    expect(blocks[0].kind).toBe("markdown");
    expect(blocks[0].sig.symbolId).toBe("⚙-🌊-🔥");
  });

  it("finds both kinds in one document", () => {
    const doc = `${toHtmlBlock(SAMPLE_SIG)}\n${toMarkdownBlock(SAMPLE_SIG)}`;
    expect(findBlocks(doc)).toHaveLength(2);
  });

  it("returns empty for unsigned content", () => {
    expect(findBlocks("just some text")).toHaveLength(0);
  });
});
