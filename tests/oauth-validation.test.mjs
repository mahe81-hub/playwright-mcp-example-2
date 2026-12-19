import test from "node:test";
import assert from "node:assert/strict";
import {
  hasAmbiguousCallbackParams,
  isAllowedGitHubIdentity,
  readGitHubAccessToken,
} from "../src/oauth-validation.ts";

test("accepts one state and exactly one authorization code", () => {
  assert.equal(hasAmbiguousCallbackParams(new URL("https://worker.example/callback?state=s&code=c")), false);
});

test("accepts one state and exactly one provider error", () => {
  assert.equal(hasAmbiguousCallbackParams(new URL("https://worker.example/callback?state=s&error=access_denied")), false);
});

test("rejects missing or duplicate state", () => {
  assert.equal(hasAmbiguousCallbackParams(new URL("https://worker.example/callback?code=c")), true);
  assert.equal(hasAmbiguousCallbackParams(new URL("https://worker.example/callback?state=s&state=t&code=c")), true);
});

test("rejects duplicate or contradictory code and error parameters", () => {
  assert.equal(hasAmbiguousCallbackParams(new URL("https://worker.example/callback?state=s&code=a&code=b")), true);
  assert.equal(hasAmbiguousCallbackParams(new URL("https://worker.example/callback?state=s&error=a&error=b")), true);
  assert.equal(hasAmbiguousCallbackParams(new URL("https://worker.example/callback?state=s&code=c&error=e")), true);
  assert.equal(hasAmbiguousCallbackParams(new URL("https://worker.example/callback?state=s")), true);
});

test("accepts only a non-empty string access token", () => {
  assert.equal(readGitHubAccessToken({ access_token: "gho_example" }), "gho_example");
  for (const payload of [null, [], "token", {}, { access_token: "" }, { access_token: "   " }, { access_token: 123 }, { access_token: {} }]) {
    assert.equal(readGitHubAccessToken(payload), null);
  }
});

test("requires both the immutable GitHub ID and the expected login", () => {
  assert.equal(isAllowedGitHubIdentity({ id: 365743153, login: "mahe81-hub" }, 365743153, "mahe81-hub"), true);
  assert.equal(isAllowedGitHubIdentity({ id: 365743153, login: "MAHE81-HUB" }, 365743153, "mahe81-hub"), true);
  assert.equal(isAllowedGitHubIdentity({ id: 7, login: "mahe81-hub" }, 365743153, "mahe81-hub"), false);
  assert.equal(isAllowedGitHubIdentity({ id: 365743153, login: "other" }, 365743153, "mahe81-hub"), false);
  assert.equal(isAllowedGitHubIdentity({ id: "365743153", login: "mahe81-hub" }, 365743153, "mahe81-hub"), false);
  assert.equal(isAllowedGitHubIdentity(null, 365743153, "mahe81-hub"), false);
});
