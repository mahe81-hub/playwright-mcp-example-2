import test from "node:test";
import assert from "node:assert/strict";
import { guardMcpOrigin } from "../src/request-guard.ts";

test("allows same-origin requests from the Worker-hosted app", () => {
  const request = new Request("https://playwright-mcp-example.66trust66.workers.dev/mcp/app/threads", {
    method: "POST",
    headers: { Origin: "https://playwright-mcp-example.66trust66.workers.dev" },
  });
  assert.equal(guardMcpOrigin(request), null);
});

test("continues rejecting untrusted cross-origin browser requests", () => {
  const request = new Request("https://playwright-mcp-example.66trust66.workers.dev/mcp/app/threads", {
    method: "POST",
    headers: { Origin: "https://attacker.example" },
  });
  assert.equal(guardMcpOrigin(request)?.status, 403);
});
