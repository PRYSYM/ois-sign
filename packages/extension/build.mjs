// Build script — copies @ois/sign-core source into the extension's lib folder
// so it can be loaded as ESM via web_accessible_resources.
//
//   node packages/extension/build.mjs
//
// Idempotent. Run after modifying sign-core or before zipping the extension.

import { mkdirSync, copyFileSync, readdirSync, statSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "../..");
const CORE_SRC = resolve(ROOT, "packages/sign-core/src");
const OUT = resolve(__dirname, "lib/sign-core");

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

copyTree(CORE_SRC, OUT, /\.js$/);
// Tag the destination as ESM so any tool that reads it can tell.
writeFileSync(
  resolve(OUT, "package.json"),
  JSON.stringify({ name: "ois-sign-core-runtime", private: true, type: "module" }, null, 2),
);

console.log("Built sign-core into", OUT);

function copyTree(src, dst, filter) {
  for (const name of readdirSync(src)) {
    const sp = join(src, name);
    const dp = join(dst, name);
    if (statSync(sp).isDirectory()) {
      mkdirSync(dp, { recursive: true });
      copyTree(sp, dp, filter);
    } else if (filter.test(name)) {
      copyFileSync(sp, dp);
    }
  }
}
