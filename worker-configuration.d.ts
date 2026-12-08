/* Generated Cloudflare Worker environment bindings. Run `npx wrangler types` after configuring bindings. */
declare namespace Cloudflare {
  interface Env {
    MCP_OBJECT: DurableObjectNamespace<import("./src/index").PlaywrightMCP>;
    BROWSER: Fetcher;
    OAUTH_KV: KVNamespace;
    MCP_RESOURCE: string;
    GITHUB_CLIENT_ID: string;
    GITHUB_CLIENT_SECRET: string;
    COOKIE_ENCRYPTION_KEY: string;
  }
}
interface Env extends Cloudflare.Env {}
