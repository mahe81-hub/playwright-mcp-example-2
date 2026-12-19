import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("service worker caches every local ES module imported by the app", async () => {
  const app = await readFile(new URL("../app/app.js", import.meta.url), "utf8");
  const worker = await readFile(new URL("../app/sw.js", import.meta.url), "utf8");
  const assetBlock = worker.match(/const ASSETS = \[(.*?)\];/s);
  assert.ok(assetBlock, "service worker asset list must exist");
  const assets = [...assetBlock[1].matchAll(/"([^"]+)"/g)].map((match) => match[1]);
  const imports = [...app.matchAll(/from\s+["'](\.\/[^"']+)["']/g)].map((match) => match[1]);
  assert.ok(imports.length > 0, "app must have local module imports");
  for (const importedAsset of imports) {
    assert.ok(assets.includes(importedAsset), `missing offline cache entry for ${importedAsset}`);
  }
});
