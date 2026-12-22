import test from "node:test";
import assert from "node:assert/strict";
import { guardCanonicalHost, guardMcpRequest, requiresTrustedOrigin } from "../src/request-guard.ts";

const RESOURCE = "https://playwright-mcp-example.66trust66.workers.dev/mcp";

test("requires trusted Origins only on MCP, registration, and token routes", () => {
  for (const path of ["/mcp", "/mcp/session", "/register", "/token"]) {
    assert.equal(requiresTrustedOrigin(path), true, path);
  }
  for (const path of ["/authorize", "/callback", "/.well-known/oauth-authorization-server"]) {
    assert.equal(requiresTrustedOrigin(path), false, path);
  }
});

test("pins OAuth routes such as /authorize to the canonical Host", () => {
  const request = new Request("https://attacker.example/authorize", { method: "GET" });
  assert.equal(guardCanonicalHost(request, RESOURCE)?.status, 404);
});

test("Host validation does not apply the MCP Origin allowlist to OAuth consent", () => {
  const request = new Request(new URL("/authorize", RESOURCE), {
    method: "POST",
    headers: { Origin: "https://identity-provider.example" },
  });
  assert.equal(guardCanonicalHost(request, RESOURCE), null);
});

test("allows a native client with no Origin on the canonical HTTPS host", () => {
  const request = new Request(RESOURCE, { method: "POST" });
  assert.equal(guardMcpRequest(request, RESOURCE), null);
});

test("rejects a mismatched Host before the MCP transport", () => {
  const request = new Request("https://attacker.example/mcp", { method: "POST" });
  assert.equal(guardMcpRequest(request, RESOURCE)?.status, 404);
});

test("allows the ChatGPT and Claude browser Origins", () => {
  for (const origin of ["https://chatgpt.com", "https://chat.openai.com", "https://claude.ai"]) {
    const request = new Request(RESOURCE, { method: "POST", headers: { Origin: origin } });
    assert.equal(guardMcpRequest(request, RESOURCE), null, origin);
  }
});

test("rejects an untrusted browser Origin", () => {
  const request = new Request(RESOURCE, {
    method: "POST",
    headers: { Origin: "https://attacker.example" },
  });
  assert.equal(guardMcpRequest(request, RESOURCE)?.status, 403);
});

test("rejects untrusted Origins on CORS preflight requests", () => {
  const request = new Request(RESOURCE, {
    method: "OPTIONS",
    headers: { Origin: "https://attacker.example" },
  });
  assert.equal(guardMcpRequest(request, RESOURCE)?.status, 403);
});

test("rejects malformed and opaque Origins", () => {
  for (const origin of ["", "not-an-origin", "null", "https://chatgpt.com/other-path"]) {
    const request = new Request(RESOURCE, { method: "POST", headers: { Origin: origin } });
    assert.equal(guardMcpRequest(request, RESOURCE)?.status, 403, origin);
  }
});

test("allows loopback HTTP only for local development", () => {
  const resource = "http://localhost:8787/mcp";
  const request = new Request(resource, {
    method: "POST",
    headers: { Origin: "http://127.0.0.1:3000" },
  });
  assert.equal(guardMcpRequest(request, resource), null);
});

test("does not allow loopback HTTP to bypass a production resource host", () => {
  const request = new Request("http://localhost:8787/mcp", { method: "POST" });
  assert.equal(guardCanonicalHost(request, RESOURCE)?.status, 404);
});

test("local development must use the exact configured loopback origin", () => {
  const resource = "http://localhost:8787/mcp";
  const request = new Request("http://127.0.0.1:8787/mcp", { method: "POST" });
  assert.equal(guardCanonicalHost(request, resource)?.status, 404);
});

test("does not allow a loopback Origin against the production resource", () => {
  const request = new Request(RESOURCE, {
    method: "POST",
    headers: { Origin: "http://localhost:3000" },
  });
  assert.equal(guardMcpRequest(request, RESOURCE)?.status, 403);
});

test("does not treat HTTPS loopback as local development", () => {
  const resource = "http://localhost:8787/mcp";
  const request = new Request("https://localhost:8787/mcp", {
    method: "POST",
    headers: { Origin: "http://127.0.0.1:3000" },
  });
  assert.equal(guardMcpRequest(request, resource)?.status, 404);
});

test("local development still rejects untrusted browser Origins", () => {
  const resource = "http://localhost:8787/mcp";
  const request = new Request(resource, {
    method: "POST",
    headers: { Origin: "https://attacker.example" },
  });
  assert.equal(guardMcpRequest(request, resource)?.status, 403);
});

test("rejects a non-HTTPS production resource", () => {
  const request = new Request("https://attacker.example/mcp", { method: "POST" });
  assert.equal(guardMcpRequest(request, "http://example.com/mcp")?.status, 404);
});
