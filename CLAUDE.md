# Claude project instructions

## Purpose
Help improve this repository safely and independently. The broader user goal is reliable critical collaboration between ChatGPT and Claude: challenge assumptions, reproduce findings, explain disagreements with evidence, and converge on a verified result.

This repository is a Cloudflare Playwright MCP server. It is not itself a model-to-model relay and does not provide APIs for invoking private ChatGPT or Claude app sessions.

## ChatGPT ↔ Claude collaboration protocol

Before any cross-assistant handoff or review, read [COLLABORATION.md](./COLLABORATION.md). Use its pinned-commit workflow, evidence labels, point-by-point challenges, and explicit unresolved-items section. Do not treat GitHub comments as automatic invocation: verify that the other assistant actually received and answered the handoff.

## Repository
- Repository: mahe81-hub/playwright-mcp-example-2
- Production Worker name: playwright-mcp-example
- Intended OAuth-protected MCP endpoint: https://playwright-mcp-example.66trust66.workers.dev/mcp
- Current source branch: main
- PR #1 (initial security review handoff) and PR #2 (OAuth callback hardening) are historical; PR #2 was merged.
- PR #3 added full build checks on pushes to main and was merged.
- PR #4 aligned the declared Node.js engine with the locked toolchain and was merged.
- Do not rely on old branch names, PR states, commit SHAs, or status notes in older documents. Query GitHub for current state before acting.

## Hard constraints
- No deployment or production Cloudflare configuration changes without the user's separate, explicit approval.
- No API calls or other actions that can create new charges, purchases, subscriptions, or automatic top-ups. The user has explicitly authorized bounded Anthropic API calls using only the already-funded prepaid balance; never enable auto-reload or add credits. If prepaid credits are exhausted, stop.
- Do not start Browser Rendering or live browser tests unless confirmed to be within the user's existing free allowance and incapable of incurring a charge.
- Never ask the user to paste secrets, tokens, passwords, or credentials into chat or commit them.
- Never automate Claude.ai or ChatGPT consumer web/mobile interfaces with browser scripts, scraping, session cookies, or stored consumer credentials. Anthropic's Consumer Terms prohibit automated/non-human access to Claude consumer services except via an Anthropic API key or explicit permission; its Claude Code legal guidance prohibits third-party relays using consumer subscription credentials or session tokens.
- Never read, print, or expose secret values. If provider settings cannot be verified without revealing values, report that limitation.
- Do not change GitHub app installations, OAuth grants, repository permissions, branch protection, rulesets, or other account-level security settings on the user's behalf. These require owner authorization in GitHub.
- Do not force-push, rewrite history, or change main directly. Make improvements on a separate branch and open a PR.
- Do not merge a PR unless the user has explicitly authorized merging that specific class of safe, non-deployment code changes and all required checks have passed. Never deploy as part of a merge.
- Do not claim a test, scan, connection, or runtime check passed unless it was actually run and its result was observed.
- Keep changes small, evidence-based, and reversible. Avoid speculative dependency upgrades.

## Current technical context
- The source implements OAuth 2.1 / PKCE S256, explicit consent, GitHub identity allowlisting, canonical Host checks, browser-Origin allowlisting, KV-backed state, limited browser capabilities, and regression tests.
- OAuth callback validation rejects ambiguous parameters and validates GitHub token and identity responses at runtime.
- GitHub token exchange, identity lookup, and revocation have bounded request timeouts.
- CI runs npm ci, npm audit, Wrangler type consistency checks, TypeScript build, a non-deploying Wrangler dry-run bundle, and request-guard/security tests.
- CodeQL runs extended JavaScript/TypeScript analysis.
- CI uses Node.js 22. The declared minimum Node engine should remain aligned with the actual locked toolchain requirements.
- The production Worker has not been confirmed to run the new OAuth-protected /mcp source. The repository documentation records the deployed endpoint as the previous /sse version until a separately approved deployment. Never claim production is protected by the new source without live verification.
- Full OAuth consent-to-token runtime integration has not yet been verified end to end.
- Simultaneous browser sessions from multiple MCP clients remain unverified with the current legacy Playwright package line. Do not upgrade blindly; inspect upstream compatibility and test first.
- OpenAI's current custom-MCP documentation lists Business and Enterprise/Edu on ChatGPT web; the current ChatGPT Free iPhone app does not support attaching this custom MCP server. Do not spend time trying to bypass this client-side product limitation with Worker changes.
- The `.github/workflows/claude-bridge.yml` workflow is merged into `main` and provides a bounded GitHub Pull Request comment mailbox that invokes the Anthropic Messages API with the repository secret `ANTHROPIC_API_KEY`. Three owner-authored live calls succeeded on 2026-12-08 (Actions runs `48160540856`, `48160994776`, `48161144462`; correlated Claude replies `7531153189`, `7531213112`, `7531233786`). This proves the secret was available and accepted at those times, not the current prepaid balance or auto-reload setting. All three replies hit the 2,000-token output limit and were truncated, so the transport is verified but full review/convergence is not. Wait for each correlated reply before sending the next turn. This bridge invokes Claude through the Anthropic API; it does not connect to Claude Free/Claude.ai. Never claim a reply or test succeeded unless it is visible in GitHub.

## Recommended workflow
1. Inspect current main, open PRs, workflow runs, source, tests, lockfiles, and relevant official documentation before proposing changes.
2. Identify one concrete issue at a time and cite the exact file/line or authoritative behavior that demonstrates it.
3. Reproduce the issue or explain why the evidence establishes it.
4. Implement a minimal fix on a new branch, add focused tests where practical, and open a PR.
5. Wait for and inspect all relevant CI results. Report exact run links and conclusions.
6. Re-check the PR diff and resulting source after tests. Do not infer runtime behavior from static checks.
7. Provide ChatGPT with a concise adversarial-review handoff: changed files, commit SHA, tests and results, remaining risks, and specific questions.
8. Keep deployments, secrets, OAuth app settings, repository permissions, and production configuration as separately approved actions.

## Independent review standard
Treat ChatGPT's findings as hypotheses, not automatic truth. For every concrete finding, reproduce it or explain with source evidence why it does or does not apply. Likewise, challenge Claude's own assumptions. Prefer verifiable evidence over confidence or agreeable language.

## Reporting
Clearly distinguish:
- verified repository/CI facts,
- source-level inferences,
- unverified live-runtime or provider state,
- actions that require the user's account-owner authorization.

Do not state that the overall ChatGPT–Claude collaboration goal is achieved merely because the MCP server builds or deploys. The goal requires a verified collaboration workflow in which both models can independently review each other and improve the result under the no-additional-cost constraint.
