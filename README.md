# OAuth-protected Cloudflare Playwright MCP

This Worker exposes Cloudflare Playwright browser tools through a remote MCP endpoint. The MCP endpoint is protected with OAuth 2.1 and GitHub sign-in.

## Security model

- MCP clients connect to `/mcp` using the OAuth authorization flow.
- GitHub is used only to authenticate the account owner. The OAuth callback accepts only the GitHub account `mahe81-hub`.
- Each MCP client must be approved on the consent screen.
- OAuth state is stored in Cloudflare KV and bound to the browser session to protect against CSRF.
- The Worker issues its own MCP access token; the GitHub identity token is not given to the MCP client.
- The old unauthenticated `/sse` endpoint is not exposed by this Worker.

## One-time Cloudflare setup

1. In the Cloudflare dashboard, open **Workers & Pages → KV** and create a namespace named `OAUTH_KV`.
2. Copy the namespace ID into `wrangler.toml`, replacing `REPLACE_WITH_OAUTH_KV_NAMESPACE_ID`.
3. Open **Workers & Pages → playwright-mcp-example → Settings → Variables and Secrets**.
4. Add these three values as **Secrets** (not plain-text variables):
   - `GITHUB_CLIENT_ID`
   - `GITHUB_CLIENT_SECRET`
   - `COOKIE_ENCRYPTION_KEY` (use a long, randomly generated secret; do not reuse a password)
5. In GitHub, open [Developer settings → OAuth Apps](https://github.com/settings/developers), create an OAuth App, and set:
   - Homepage URL: `https://playwright-mcp-example.66trust66.workers.dev`
   - Authorization callback URL: `https://playwright-mcp-example.66trust66.workers.dev/callback`
6. Copy the GitHub OAuth App's Client ID and Client Secret into the matching Cloudflare Worker Secrets.

## Build and deploy

After the KV namespace ID and all three secrets are configured:

```bash
npm ci
npm run build
npx wrangler deploy
```

Do not deploy until the KV namespace and all secrets are configured. Never commit secrets or put them in `.dev.vars` in Git.

## Connect an MCP client

Use this protected endpoint:

```
https://playwright-mcp-example.66trust66.workers.dev/mcp
```

The client should discover OAuth metadata from the endpoint and open the browser sign-in/consent flow. Do not use the former `/sse` URL.

## Local development

Copy `.dev.vars.example` to `.dev.vars` and fill it with development-only credentials. Configure a local KV namespace in Wrangler for the OAuth state store. Do not commit `.dev.vars`.

## Important

The GitHub OAuth allowlist currently permits only `mahe81-hub`. To authorize another account, change the explicit username check in `src/github-handler.ts` deliberately and review the security implications first.
