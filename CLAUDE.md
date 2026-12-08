# Claude Code project instructions

## Goal
Finish the Cloudflare Playwright MCP project so ChatGPT and Claude can both connect securely to the same remote MCP service and use it without exposing an unauthenticated browser-control endpoint.

## Repository and current state
- Repository: mahe81-hub/playwright-mcp-example-2
- Work only on branch: security/oauth-github
- Pull request: #1 (draft; do not merge)
- Worker: playwright-mcp-example
- Intended MCP endpoint: https://playwright-mcp-example.66trust66.workers.dev/mcp
- OAuth provider: @cloudflare/workers-oauth-provider
- Playwright MCP package: @cloudflare/playwright-mcp 0.0.6
- Wrangler compatibility_date was updated to 2025-09-15 to meet Cloudflare's documented minimum for Playwright; generated Worker types still need to be regenerated and checked against this configuration.
- The branch has OAuth 2.1, GitHub identity allowlisting, PKCE S256, explicit consent, canonical-host checks, browser-Origin allowlisting, KV-backed state, limited browser capabilities, and security tests.
- The existing production Worker has not been updated by this branch. Do not claim production is protected until a separately approved deployment has been completed.

## Hard limits
- No deployment, no PR merge, and no production configuration changes.
- No paid API calls, purchases, subscriptions, automatic top-ups, or other new costs.
- Do not use Cloudflare Browser Rendering for live tests unless it is confirmed that the test is within the user's existing free allowance and cannot incur a charge.
- Never ask the user to paste secrets, tokens, or credentials into chat or commit them.
- Do not change branches or rewrite history.
- Do not claim a test, scan, or runtime check passed unless you actually ran it and can report the command and result.
- Do not stop after producing a plan: make safe code and test improvements directly on this branch where repository write access is available.

## Work plan
1. Inspect the complete branch diff against main and read all source, configuration, workflows, tests, and lockfiles.
2. Regenerate Worker types using the repository's pinned Wrangler version (`npx wrangler types worker-configuration.d.ts`), inspect the diff, and commit the genuine generated output. Then add `npx wrangler types --check` to CI so stale generated types are caught.
3. Run and record `npm ci`, `npm audit`, `npm run build`, `npm run test:security`, and `npm run test:bundle`. Do not deploy.
4. Review OAuth 2.1, PKCE, state/cookie binding, consent handling, callback validation, token revocation, token TTLs, dynamic client registration, Host/Origin checks, CORS, error handling, secret handling, and Durable Object/KV bindings. Add focused tests for any uncovered security behavior.
5. Check the latest official Cloudflare documentation for the exact versions and runtime requirements. Do not upgrade packages blindly; inspect release notes and breaking changes first.
6. Verify whether the configured GitHub OAuth App callback and Cloudflare Worker secrets are present without reading or exposing their values. If access is unavailable, state that clearly.
7. Confirm whether ChatGPT and Claude clients can both use the same OAuth-protected Streamable HTTP endpoint under their current product/client limitations. Distinguish product-plan limitations from server-code defects.
8. Prepare an independent review handoff for ChatGPT: list each changed file, commit SHA, exact test commands/results, remaining risks, and any questions. The user may relay this report to ChatGPT for a second review; do not claim direct agent-to-agent communication.
9. Keep the PR as a draft. Do not merge or deploy. Provide a final checklist of the exact user-approved actions still needed.

## Collaboration rule
Treat ChatGPT's review as an independent adversarial review, not as approval by default. For every concrete finding, reproduce it or explain with source evidence why it does or does not apply. Fix valid findings, rerun affected tests, and report the resulting commit SHA.

## Current known validation
Before the compatibility-date change, GitHub Actions reported the Build check and CodeQL analysis successful for the preceding commit. A new CI run was triggered after the compatibility-date change; inspect its final result before reporting validation for the latest commit.
