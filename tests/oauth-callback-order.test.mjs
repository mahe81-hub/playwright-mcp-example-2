import test from "node:test";
import assert from "node:assert/strict";
import { GitHubHandler } from "../src/github-handler.ts";

const CALLBACK = "https://playwright-mcp-example.66trust66.workers.dev/callback";

test("rejects ambiguous callback parameters before consuming OAuth state", async () => {
  for (const query of [
    "?code=code-only",
    "?state=one&state=two&code=code",
    "?state=one&code=one&code=two",
    "?state=one&code=code&error=access_denied",
    "?state=one",
  ]) {
    let finishUpstreamCalls = 0;
    const bindings = {
      MCP_RESOURCE: "https://playwright-mcp-example.66trust66.workers.dev/mcp",
      OAUTH_PROVIDER: {
        async finishUpstream() {
          finishUpstreamCalls += 1;
          throw new Error("finishUpstream must not run for an ambiguous callback");
        },
      },
    };

    const response = await GitHubHandler.fetch(
      new Request(`${CALLBACK}${query}`),
      bindings,
    );

    assert.equal(response.status, 400, query);
    assert.equal(finishUpstreamCalls, 0, query);
    assert.match(response.headers.get("cache-control") ?? "", /no-store/i);
  }
});
