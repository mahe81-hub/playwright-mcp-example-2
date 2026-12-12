import { env } from "cloudflare:workers";
import OAuthProvider from "@cloudflare/workers-oauth-provider";
import { createMcpAgent } from "@cloudflare/playwright-mcp";
import { GitHubHandler, type OAuthEnv } from "./github-handler";
import { guardCanonicalHost, guardMcpOrigin, requiresTrustedOrigin } from "./request-guard";
import { doppelblickMcpHandler } from "./doppelblick-mcp";

// Keep the existing Cloudflare Playwright MCP agent and protect its HTTP endpoint
// with OAuth 2.1. The OAuth provider handles discovery, registration, token
// issuance, and token validation before requests reach the MCP agent.
// Grant only browser interaction, tab management, and waiting. File transfer,
// history, PDF export, and testing helpers stay disabled unless explicitly needed.
export const PlaywrightMCP = createMcpAgent(env.BROWSER, {
  capabilities: ["core", "tabs", "wait"],
});

const playwrightMcpHandler = PlaywrightMCP.serve("/mcp");

// Both endpoints share the same OAuth-protected MCP resource and GitHub
// identity/consent flow. The nested route adds the Doppelblick tools without
// removing the existing Playwright tools or creating a second Claude connector.
const mcpHandler = {
  fetch(request, bindings, ctx) {
    const pathname = new URL(request.url).pathname;
    if (pathname === "/mcp/doppelblick" || pathname === "/mcp/app" || pathname.startsWith("/mcp/app/")) {
      return doppelblickMcpHandler.fetch(request, bindings, ctx);
    }
    if (pathname === "/mcp") {
      return playwrightMcpHandler.fetch(request, bindings, ctx);
    }
    return new Response("Not Found", { status: 404 });
  },
};

const oauthProvider = new OAuthProvider<Env>({
  apiHandler: mcpHandler,
  apiRoute: "/mcp",
  authorizeEndpoint: "/authorize",
  clientRegistrationEndpoint: "/register",
  accessTokenTTL: 3_600, // 1 hour
  refreshTokenTTL: 2_592_000, // 30 days
  // Expire inactive dynamic client registrations after 30 days; active clients renew on use.
  clientRegistrationTTL: 2_592_000,
  defaultHandler: {
    fetch(request, bindings, ctx) {
      return GitHubHandler.fetch!(request, bindings as OAuthEnv, ctx);
    },
  },
  tokenEndpoint: "/token",
  resourceMetadata: { resource: env.MCP_RESOURCE },
});

const worker: ExportedHandler<Env> = {
  fetch(request, bindings, ctx) {
    // Guard the complete /mcp prefix, including unauthenticated CORS preflights,
    // before OAuthProvider or the legacy MCP transport processes the request.
    const hostRejection = guardCanonicalHost(request, bindings.MCP_RESOURCE);
    if (hostRejection) return hostRejection;

    const pathname = new URL(request.url).pathname;
    if (requiresTrustedOrigin(pathname)) {
      const originRejection = guardMcpOrigin(request);
      if (originRejection) return originRejection;
    }
    return oauthProvider.fetch(request, bindings, ctx);
  },
};

export default worker;
