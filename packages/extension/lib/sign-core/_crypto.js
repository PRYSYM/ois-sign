// Cross-environment Web Crypto accessor.
// Browser: globalThis.crypto.subtle
// Node 18+: globalThis.crypto.subtle (built-in since Node 19; in Node 18+ it's
//           also exposed globally). Older Node would need a polyfill.
//
// We never eagerly import("node:crypto") because that would fail when this
// module is loaded in a browser bundler/extension context.

if (typeof globalThis === "undefined" || !globalThis.crypto?.subtle) {
  throw new Error(
    "Web Crypto (globalThis.crypto.subtle) not available. " +
      "Run in a browser or Node >= 18.",
  );
}

export const subtle = globalThis.crypto.subtle;
export const cryptoObj = globalThis.crypto;
