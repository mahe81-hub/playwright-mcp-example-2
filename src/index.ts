import { env } from "cloudflare:workers";
import OAuthProvider from "@cloudflare/workers-oauth-provider";
import { createMcpAgent } from "@cloudflare/playwright-mcp";
import { GitHubHandler } from "./github-handler";

// Keep the existing Cloudflare Playwright MCP agent and protect its HTTP endpoint
// with OAuth 2.1. The OAuth provider handles discovery, registration, token
// issuance, and token validation before requests reach the MCP agent.
export const PlaywrightMCP = createMcpAgent(env.BROWSER);

export default new OAuthProvider<Env>({
  apiHandler: PlaywrightMCP.serve("/mcp"),
  apiRoute: "/mcp",
  authorizeEndpoint: "/authorize",
  clientRegistrationEndpoint: "/register",
  defaultHandler: GitHubHandler as any,
  tokenEndpoint: "/token",
  resourceMetadata: { resource: env.MCP_RESOURCE },
});
