import { env } from "cloudflare:workers";
import OAuthProvider from "@cloudflare/workers-oauth-provider";
import { createMcpAgent } from "@cloudflare/playwright-mcp";
import { GitHubHandler } from "./github-handler";

// Keep the existing Cloudflare Playwright MCP agent and protect its HTTP endpoint
// with OAuth 2.1. The OAuth provider handles discovery, registration, token
// issuance, and token validation before requests reach the MCP agent.
// Grant only browser interaction, tab management, and waiting. File transfer,
// history, PDF export, and testing helpers stay disabled unless explicitly needed.
export const PlaywrightMCP = createMcpAgent(env.BROWSER, {
  capabilities: ["core", "tabs", "wait"],
});

export default new OAuthProvider<Env>({
  apiHandler: PlaywrightMCP.serve("/mcp"),
  apiRoute: "/mcp",
  authorizeEndpoint: "/authorize",
  clientRegistrationEndpoint: "/register",
  defaultHandler: GitHubHandler as any,
  tokenEndpoint: "/token",
  resourceMetadata: { resource: env.MCP_RESOURCE },
});
