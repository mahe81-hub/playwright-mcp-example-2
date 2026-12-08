import { env } from "cloudflare:workers";
import OAuthProvider from "@cloudflare/workers-oauth-provider";
import { createMcpAgent } from "@cloudflare/playwright-mcp";
import { GitHubHandler, type OAuthEnv } from "./github-handler";

// Keep the existing Cloudflare Playwright MCP agent and protect its HTTP endpoint
// with OAuth 2.1. The OAuth provider handles discovery, registration, token
// issuance, and token validation before requests reach the MCP agent.
// Grant only browser interaction, tab management, and waiting. File transfer,
// history, PDF export, and testing helpers stay disabled unless explicitly needed.
export const PlaywrightMCP = createMcpAgent(env.BROWSER, {
  capabilities: ["core", "tabs", "wait"],
});

const mcpHandler = PlaywrightMCP.serve("/mcp");
const ALLOWED_MCP_BROWSER_ORIGINS = new Set([
  "https://chatgpt.com",
  "https://chat.openai.com",
  "https://claude.ai",
]);

const protectedMcpHandler: ExportedHandler<Env> = {
  async fetch(request, bindings, ctx) {
    const requestUrl = new URL(request.url);
    const resourceUrl = new URL(bindings.MCP_RESOURCE);
    const isLocalDevelopment = requestUrl.protocol === "http:" && ["localhost", "127.0.0.1", "::1", "[::1]"].includes(requestUrl.hostname);

    // Reject DNS-rebinding Host headers before the legacy MCP transport sees the request.
    if (!isLocalDevelopment && (resourceUrl.protocol !== "https:" || requestUrl.origin !== resourceUrl.origin)) {
      return new Response("Not Found", {
        status: 404,
        headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
      });
    }

    // Browser MCP clients are explicitly allowlisted. Native clients without Origin remain supported.
    const originHeader = request.headers.get("Origin");
    if (originHeader !== null) {
      let originUrl: URL;
      try {
        originUrl = new URL(originHeader);
      } catch {
        return new Response("Forbidden", {
          status: 403,
          headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
        });
      }

      const trustedBrowserOrigin = ALLOWED_MCP_BROWSER_ORIGINS.has(originUrl.origin) &&
        originUrl.origin === originHeader;
      const trustedLocalOrigin = isLocalDevelopment &&
        originUrl.protocol === "http:" &&
        ["localhost", "127.0.0.1", "::1", "[::1]"].includes(originUrl.hostname) &&
        originUrl.origin === originHeader;

      if (!trustedBrowserOrigin && !trustedLocalOrigin) {
        return new Response("Forbidden", {
          status: 403,
          headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
        });
      }
    }

    return mcpHandler.fetch(request, bindings, ctx);
  },
};

export default new OAuthProvider<Env>({
  apiHandler: protectedMcpHandler,
  apiRoute: "/mcp",
  authorizeEndpoint: "/authorize",
  clientRegistrationEndpoint: "/register",
  defaultHandler: {
    fetch(request, bindings, ctx) {
      return GitHubHandler.fetch!(request, bindings as OAuthEnv, ctx);
    },
  },
  tokenEndpoint: "/token",
  resourceMetadata: { resource: env.MCP_RESOURCE },
});
