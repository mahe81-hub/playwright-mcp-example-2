import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("ambiguous OAuth callbacks are rejected before upstream state is consumed", async () => {
  const source = await readFile(new URL("../src/github-handler.ts", import.meta.url), "utf8");
  const callbackStart = source.indexOf('if (url.pathname === "/callback" && request.method === "GET")');
  assert.notEqual(callbackStart, -1, "callback route must exist");

  const validation = source.indexOf("if (hasAmbiguousCallbackParams(url))", callbackStart);
  const stateConsumption = source.indexOf("oauth.finishUpstream", callbackStart);
  assert.notEqual(validation, -1, "callback parameter validation must exist");
  assert.notEqual(stateConsumption, -1, "upstream state parsing must exist");
  assert.ok(validation < stateConsumption, "ambiguous parameters must be rejected before state parsing");

  const validationBlock = source.slice(validation, stateConsumption);
  assert.match(validationBlock, /status:\s*400/);
  assert.match(validationBlock, /noStoreHeaders\(\)/);
});
