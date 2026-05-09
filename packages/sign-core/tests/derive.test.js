import { describe, it, expect } from "vitest";
import { deriveIdentity, keyIdFromSpki } from "../src/derive.js";
import { POOL } from "../src/data/pool.js";

describe("deriveIdentity", () => {
  it("returns 3 distinct symbols from the pool", async () => {
    const bytes = new Uint8Array(32).map((_, i) => i);
    const id = await deriveIdentity(bytes);
    const parts = id.symbolId.split("-");
    expect(parts).toHaveLength(3);
    expect(new Set(parts).size).toBe(3);
    for (const p of parts) expect(POOL).toContain(p);
  });

  it("is deterministic", async () => {
    const bytes = new Uint8Array(64).map((_, i) => i % 7);
    const a = await deriveIdentity(bytes);
    const b = await deriveIdentity(bytes);
    expect(a.symbolId).toBe(b.symbolId);
    expect(a.alias).toBe(b.alias);
  });

  it("differs for different keys", async () => {
    const a = await deriveIdentity(new Uint8Array(32).fill(1));
    const b = await deriveIdentity(new Uint8Array(32).fill(2));
    expect(a.symbolId).not.toBe(b.symbolId);
  });

  it("rejects non-Uint8Array input", async () => {
    await expect(deriveIdentity("hello")).rejects.toThrow();
  });
});

describe("keyIdFromSpki", () => {
  it("returns a 16-char hex string", async () => {
    const id = await keyIdFromSpki(new Uint8Array(32).fill(0));
    expect(id).toMatch(/^[0-9a-f]{16}$/);
  });

  it("is deterministic", async () => {
    const a = await keyIdFromSpki(new Uint8Array(32).fill(3));
    const b = await keyIdFromSpki(new Uint8Array(32).fill(3));
    expect(a).toBe(b);
  });
});
