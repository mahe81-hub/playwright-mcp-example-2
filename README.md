# OAuth-protected Cloudflare Playwright MCP

This Worker exposes Cloudflare Playwright browser tools through a remote MCP endpoint. The MCP endpoint is protected with OAuth 2.1 and GitHub sign-in.

## Security model

- The authorization screen uses the OAuth provider's browser-bound, single-use consent transaction. The user can explicitly allow or deny each client request.
- GitHub sign-in uses OAuth state bound to the browser and PKCE with S256. Only the configured GitHub account ID and matching login are accepted.
- The short-lived GitHub access token is used only to verify identity and is revoked immediately; it is never stored in the MCP grant or passed to the MCP client.
- Browser tools are limited to core interaction, tab management, and waiting. File transfer, browser history, PDF export, and testing helpers are disabled.
- Every Worker endpoint is pinned to the canonical resource host. The MCP, dynamic-registration, and token routes additionally allowlist browser Origins for ChatGPT (`chatgpt.com`, `chat.openai.com`) and Claude (`claude.ai`). Native clients that omit `Origin` remain supported; unknown browser Origins are rejected.
- Automated regression tests cover Host mismatches, trusted and untrusted Origins, CORS preflights, the local-development exception, duplicate or contradictory OAuth callback parameters, strict GitHub token/user response validation, and the immutable account-ID allowlist.
- GitHub token exchange, identity lookup, and token revocation each have a 10-second request timeout. Malformed provider JSON is rejected; GitHub's short-lived identity token is revoked before any MCP authorization is completed.
- CI also bundles the Worker with Wrangler's `--dry-run` mode; this does not deploy or change the live Worker.
- MCP clients connect to `/mcp` using the OAuth authorization flow.
- GitHub is used only to authenticate the account owner. The OAuth callback accepts only the GitHub account `mahe81-hub`.
- Every new MCP client authorization displays a consent screen.
- Access tokens expire after 1 hour; refresh grants have an absolute 30-day lifetime, after which the user must authorize again.
- Dynamic OAuth client registrations expire after 30 days of inactivity and are renewed when active clients successfully use the token endpoint.
- Dynamic registration is public by design, but registration alone grants no access: every authorization still requires the GitHub account allowlist and an explicit consent decision showing the app, redirect host, and requested scopes.
- OAuth state is stored in Cloudflare KV, expires after ten minutes, and is bound to the browser session to protect against CSRF.
- The Worker issues its own MCP access token; the GitHub identity token is never passed to the MCP client or stored in the MCP token.
- The new code exposes only `/mcp`. The currently deployed Worker is still the previous version and continues to expose the old `/sse` endpoint until a separately approved deployment; production is not protected by this new OAuth code yet.

## One-time Cloudflare setup

1. The `OAUTH_KV` namespace has already been created and its ID is bound in `wrangler.toml`; do not create a duplicate namespace.
2. Only if that namespace is deliberately replaced, update its ID in `wrangler.toml`.
3. Open **Workers & Pages → playwright-mcp-example → Settings → Variables and Secrets**.
4. Add these two values as **Secrets** (not plain-text variables):
   - `GITHUB_CLIENT_ID`
   - `GITHUB_CLIENT_SECRET`
5. In GitHub, open [Developer settings → OAuth Apps](https://github.com/settings/developers), create an OAuth App, and set:
   - Homepage URL: `https://playwright-mcp-example.66trust66.workers.dev`
   - Authorization callback URL: `https://playwright-mcp-example.66trust66.workers.dev/callback`
6. Copy the GitHub OAuth App's Client ID and Client Secret into the matching Cloudflare Worker Secrets.

## Build and deploy

After the KV namespace ID and both GitHub OAuth secrets are configured, run the full non-deploying checks. Worker types are generated with `npx wrangler types`; the committed declarations are checked for configuration drift in CI with `npm run types:check`:

```bash
npm ci
npm audit
npm run types:check
npm run build
npm run test:security
npm run test:bundle
```

`npm run test:bundle` uses Wrangler `--dry-run` and does not deploy. A production deployment is a separate, explicitly approved action only; do not deploy until the user has approved it, generated Worker types have been regenerated and checked against the current Wrangler configuration, the KV namespace and both secrets are configured, and a runtime smoke test has passed without unexpected cost. Never commit secrets or put real credentials in `.dev.vars` in Git.

## ChatGPT client availability

ChatGPT custom MCP connections are currently available on Business and Enterprise/Edu workspaces on the web. Pro supports custom MCP connections with read/fetch permissions only, and custom MCP connections are not supported in the ChatGPT mobile app. A Free account on iPhone therefore cannot connect this custom MCP server directly; this is a ChatGPT product limitation, not a Worker-code failure. See the [official OpenAI requirements](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt).

## Connect an MCP client

Use this protected endpoint:

```
https://playwright-mcp-example.66trust66.workers.dev/mcp
```

The client should discover OAuth metadata from the endpoint and open the browser sign-in/consent flow. Do not use the former `/sse` URL.

## Local development

Copy `.dev.vars.example` to `.dev.vars`. It sets `MCP_RESOURCE=http://localhost:8787/mcp` for local OAuth metadata and the canonical callback origin. Create a separate development GitHub OAuth App with homepage `http://localhost:8787` and callback `http://localhost:8787/callback`; use only its development Client ID and Secret in `.dev.vars`, never the production OAuth credentials. Configure a local KV namespace in Wrangler for the OAuth state store. `.dev.vars` is ignored by Git.

## Security checks

- GitHub Actions runs a TypeScript build, reports npm advisories, and blocks every known vulnerability across production and development dependencies.
- CodeQL runs extended JavaScript/TypeScript security analysis on pull requests, pushes, and weekly.
- Dependabot checks npm dependencies and GitHub Actions weekly.
- CI actions are pinned to reviewed commit SHAs.

## Important

The GitHub OAuth allowlist currently permits only `mahe81-hub`. To authorize another account, change the explicit username check in `src/github-handler.ts` deliberately and review the security implications first.


## Upstream maintenance status

The original `cloudflare/playwright-mcp` repository was archived on 2026-10-12, but Cloudflare moved the package into its `browser-run` monorepo. The current documented package is `@cloudflare/playwright-mcp` 0.0.6, based on upstream Playwright MCP 0.0.30. An independent security report describes a DNS-rebinding risk in that 0.0.30 transport. Because this project uses the legacy `McpAgent` transport, its Worker wrapper validates the canonical Host and allowlists browser Origins before forwarding authenticated MCP requests. Keep monitoring the new monorepo and package releases; npm audit does not detect application-level transport flaws.



## Dependency compatibility notes

- The published `@cloudflare/playwright-mcp` package declares `agents ^0.0.109`. That version line falls below the fixed versions for known Agents advisories (0.3.7 and 0.3.10), so this project overrides it to the patched `agents 0.35.0`. This is outside the package's declared range and the newer legacy-agent entry imports the optional `@modelcontextprotocol/server` peer, so that peer is installed explicitly. The `McpAgent` API remains available and type-checks, but a deployed runtime smoke test is still required before production.
- **Runtime compatibility date:** `wrangler.toml` now sets `compatibility_date = "2025-09-15"`, the minimum required by Cloudflare's [current Playwright documentation](https://developers.cloudflare.com/browser-run/playwright/) for `@cloudflare/playwright` 0.0.11. The committed `worker-configuration.d.ts` has been regenerated with the pinned Wrangler version. CI runs `npm run types:check` to detect drift between the generated declarations and the current Wrangler configuration.
- The MCP package currently relies on the legacy Workers-compatible `@cloudflare/playwright/fs` export. The Browser Run monorepo notes that newer `@cloudflare/playwright` 1.x releases removed that export, so do not upgrade this dependency independently until the MCP package is adapted and tested.
- The pinned `@cloudflare/playwright` 0.0.11 source also predates the session-ID validation now present in the Browser Run 1.x main line. The newer package removes the `fs` export required by this MCP fork, so receiving that hardening requires an upstream MCP bundle change; keep monitoring and do not override the pin blindly.
- Cloudflare's current Playwright documentation says concurrent browser connections require `@cloudflare/playwright` 1.3.0 or later; 0.0.11 uses the legacy single-connection workflow. This may limit simultaneous ChatGPT and Claude connections. The newer package removes the `fs` export required by the current MCP fork, so treat simultaneous use as unverified until upstream updates the MCP bundle or a safe migration is tested.
- Cloudflare marks `McpAgent` deprecated and feature-frozen. Migration to the stateless MCP SDK v2 handler is a separate architecture task and must be planned and tested explicitly.

## Cost and billing guardrails

Verified against provider documentation on 2026-12-09; prices and included quotas can change, so re-check the linked pages before any deployment or sustained use.

- This repository is public and the current workflows use standard `ubuntu-latest` GitHub-hosted runners. GitHub documents standard runners in public repositories as free and unlimited. Do not switch these jobs to larger runners without checking their separate pricing.
- The Cloudflare Workers Free plan is the default. The Workers Paid plan has a minimum account charge of **$5 USD per month**, separate from any other Cloudflare plan. Repository code does not reveal which plan the account currently uses.
- Cloudflare Browser Run is available on Free and Paid plans. The documented Free allowance is **10 browser minutes per day** and **3 concurrent browsers**. Paid includes **10 browser hours per month**, then **$0.09 per additional browser hour**; concurrent-browser overage is separately priced. Check live Browser Run usage before enabling or load-testing browser sessions.
- This project binds Cloudflare Browser Run through `env.BROWSER` and uses a Durable Object plus KV for OAuth state. Actual usage, account plan, and any account-level charges cannot be inferred from this repository.
- The production deployment workflow is manual-only (`workflow_dispatch`); pushes and pull requests do not deploy the Worker. Keep this protection. A deployment is not approval to incur Browser Run usage.
- The former Anthropic API workflow has been removed. The current repository workflows do not call the Anthropic or OpenAI model APIs. GitHub OAuth calls in the Worker are identity checks, not model API calls.
- Before any production deployment or runtime test, verify the Cloudflare plan, Workers usage, Browser Run usage, Durable Objects/KV usage, and account spending controls. If the account is on Workers Paid, the $5 monthly minimum remains even when this Worker is idle. Do not deploy or run browser sessions until the user has confirmed the account is on an acceptable no-cost configuration.

Provider references:
- [Cloudflare Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)
- [Cloudflare Browser Run pricing](https://developers.cloudflare.com/browser-run/pricing/)
- [GitHub Actions billing](https://docs.github.com/en/actions/concepts/billing-and-usage)


## Doppelblick Claude connector (integration in progress)

The authenticated Worker now has a second MCP route at:

```
https://playwright-mcp-example.66trust66.workers.dev/mcp/doppelblick
```

It shares the existing OAuth 2.1 / GitHub identity flow and the existing `OAUTH_KV` namespace. It adds only these Claude-facing tools:

- `doppelblick_list_tasks` — list tasks waiting for Claude.
- `doppelblick_read_thread` — read a task and its full history.
- `doppelblick_submit_review` — submit Claude's analysis, challenge, or revision.

The route does not call OpenAI or Anthropic model APIs, send email, create new Cloudflare resources, or deploy itself. Task data expires after seven days. The Worker route is protected by the same OAuthProvider and canonical-host / trusted-Origin guards as `/mcp`.

**Important workflow limitation:** this is the Claude-side mailbox adapter, not yet a complete two-way product. ChatGPT Free on iPhone cannot connect to this custom MCP endpoint. A ChatGPT-side task publisher and a way to return Claude's review to the active ChatGPT conversation are still required. Do not describe the bridge as fully automatic until that path is implemented and tested.

Claude Free permits only one custom remote MCP connector. If the existing RuFlo connection occupies that slot, do not ask the user to add a second connector or remove RuFlo without first confirming whether both services can be exposed through the same existing connector. The endpoint must be deployed and verified before it is added to Claude.
