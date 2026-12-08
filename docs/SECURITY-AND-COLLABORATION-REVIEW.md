# Independent security and collaboration review

Date: 2026-12-08  
Scope: repository source on `main` at merge commit `7e0475526b881ff8b5fa99d27747d0e7155aa613`, plus the callback-hardening changes in this PR.

Evidence labels:
- **Proven**: directly visible in the reviewed source or verified repository/CI metadata.
- **Inferred**: a reasoned consequence of the visible implementation or documented platform behavior.
- **Unverified**: requires a live runtime test, provider confirmation, or access not available during this review.

## Executive summary

The repository implements an OAuth-protected remote Playwright MCP endpoint. It is not, by itself, a bridge that makes ChatGPT and Claude exchange model messages. A browser-control MCP server exposes browser tools to a compatible client; it does not provide an API for invoking either app's private model session.

A fully automatic ChatGPT-Free-iPhone ↔ Claude-Free model loop cannot be completed under the current constraints without a supported app-to-app invocation interface or a model API. ChatGPT's current custom MCP restrictions block the direct iPhone/Free route. Calling Anthropic/OpenAI model APIs would require separate API credentials and potentially paid usage, which this project explicitly avoids.

The callback-hardening changes in this PR improve input validation and bound external GitHub request duration. They do not claim to solve the product-level connection limitation.

## Findings

### F-01 — ChatGPT Free on iPhone cannot use this custom MCP endpoint

**Evidence: Proven from current product documentation reviewed on 2026-12-08.**

The ChatGPT custom-MCP capability is not available in the mobile app, and Free is not an eligible plan for custom MCP connections. The server may be valid for another compatible client, but this user cannot connect the ChatGPT iPhone app to it on the current plan.

**Impact:** The current design cannot provide the requested direct two-app connection.

**Action:** Do not spend time changing Worker code to work around a client-side product restriction. Revisit only if the ChatGPT plan/app capabilities change or a supported free relay becomes available.

### F-02 — The browser MCP server is not a model-to-model relay

**Evidence: Proven by the repository's exposed component and tool scope.**

The Worker wraps Cloudflare Playwright MCP and grants browser interaction, tabs, and wait capabilities. There is no model invocation endpoint, no Claude session API, and no ChatGPT session API in the repository.

**Impact:** Adding more browser tools, OAuth routes, or Cloudflare transport code cannot make either app call the other's private model session.

**Action:** Keep the browser MCP server as an optional browser-control component. Treat collaboration/relay as a separate architecture.

### F-03 — Production deployment is not yet protected by the new OAuth implementation

**Evidence: Proven by the repository README and deployment state recorded during this project.**

The committed source serves the OAuth-protected `/mcp` route. The README states that the currently deployed Worker remains on the previous `/sse` implementation until a separately approved deployment.

**Impact:** Source-code security improvements do not protect the currently deployed endpoint until the new Worker is deployed and verified. Do not represent the live endpoint as OAuth-protected.

**Action:** Before any deployment, verify Cloudflare bindings, generated Worker types, OAuth app callback configuration, secrets, KV binding, and a runtime smoke test. Deployment remains a separate explicit approval.

### F-04 — OAuth callback parsing previously trusted loose provider JSON shapes

**Evidence: Proven in the reviewed source on main.**

The previous callback implementation accepted a truthy `access_token` property without checking that the payload was an object and the token a non-empty string. The identity response was cast to a TypeScript type without runtime validation. Duplicate callback parameters were not explicitly rejected.

**Impact:** Malformed provider responses or ambiguous callback query strings could flow farther into the authentication handler than necessary. This was a hardening gap, not evidence of a demonstrated account-takeover vulnerability.

**Action in this PR:** Strict token and identity validators, rejection of missing/duplicate/contradictory callback parameters, and regression tests.

### F-05 — External GitHub requests had no explicit timeout

**Evidence: Proven in the reviewed source on main.**

Token exchange, identity lookup, and revocation used `fetch` without an explicit request deadline.

**Impact:** A stalled provider request could keep the callback open until the platform terminates it.

**Action in this PR:** A 10-second timeout on each of the three outbound GitHub requests. Revocation remains fail-closed: a failed revocation prevents MCP authorization from being completed.

### F-06 — Full OAuth/Worker runtime behavior is not covered by the existing tests

**Evidence: Proven from the test suite.**

The pre-existing security tests exercised Host and Origin guards. They did not execute a complete consent → GitHub callback → token exchange → identity verification → revocation → MCP grant flow.

**Impact:** Static checks and unit tests cannot establish the correctness of the complete deployed OAuth flow.

**Action:** The new tests cover pure callback-validation helpers. A full integration test still requires a controlled Worker test harness and mocked OAuth/GitHub boundaries, followed by a live smoke test before deployment.

### F-07 — Concurrent use of the current legacy Playwright package is not established

**Evidence: Proven from the dependency/version notes and current Cloudflare documentation reviewed for this project.**

The repository uses the legacy `@cloudflare/playwright-mcp` 0.0.6 line and `@cloudflare/playwright` 0.0.11. The current Cloudflare documentation describes concurrent browser connections as requiring a newer Browser Run package line; that newer line is not a drop-in update for this MCP package because of the removed `fs` export.

**Impact:** Simultaneous browser sessions from two clients should not be assumed to work. A blind dependency upgrade risks breaking the current package integration.

**Action:** Keep the current pin. Plan a separate upstream-compatible migration with tests; do not upgrade by guesswork.

## Existing controls confirmed in source

- OAuth provider handles authorization metadata, dynamic client registration, token issuance, and token validation.
- Consent is explicit and uses provider-managed consent handles.
- GitHub OAuth uses state and PKCE S256.
- Only the configured immutable GitHub numeric account ID and matching login are accepted.
- The GitHub identity token is not used as the MCP token and is revoked before the MCP grant is completed.
- The canonical Host is checked before OAuth/MCP handling.
- Browser Origin checks protect MCP, registration, and token routes; clients without an Origin header remain supported for native use.
- Consent HTML escapes dynamic values and sets no-store, CSP, frame, and content-type protections.
- Playwright capabilities are restricted to core interaction, tabs, and waiting.

These are source-level findings, not a substitute for live penetration testing.

## Collaboration architecture under the no-cost constraint

### What is feasible now

A **human-triggered GitHub handoff** can act as a shared workspace:
1. ChatGPT writes a task, code review, or evidence-based result into a PR comment or repository document.
2. The user opens that exact GitHub URL in Claude (or Claude's connected GitHub integration, if available).
3. Claude posts its critique or alternative in the same PR discussion.
4. ChatGPT reads Claude's response, checks it independently, and posts a reconciled result.

This path does not require model API calls, new secrets, subscriptions, or deployment. It is not automatic, and it depends on Claude being able to access the public repository/comment. The earlier comment visibility problem means this access path still needs a successful end-to-end confirmation.

### What is not feasible under the stated constraints

- ChatGPT Free on iPhone directly connecting to this custom MCP server.
- Programmatically invoking the private ChatGPT app session from Claude.
- Programmatically invoking the private Claude app session from ChatGPT.
- A fully automatic model-to-model loop without an app-supported connector or a model API.
- Claiming that a GitHub comment was read or answered by Claude without observing the reply.

### Recommended staged plan

1. Keep the current Worker changes separate from the model-collaboration relay.
2. Use a single PR discussion as the shared record and test whether Claude can reliably open the exact PR/comment and reply.
3. If Claude cannot reliably access PR comments, use a small checked-in Markdown handoff file and its direct raw GitHub URL; still require a human to trigger Claude.
4. Only consider an automatic relay if a supported no-cost app connector becomes available. Otherwise, stop rather than silently introduce paid API usage.

## Verification status

- Repository source review: completed for the scope above.
- New pure validation tests: added in this PR; awaiting GitHub Actions result.
- TypeScript/build/bundle checks for this PR: awaiting GitHub Actions result.
- Live Cloudflare runtime test: not performed.
- Cloudflare deployment: not performed.
- Claude independent review: not performed; Claude's current quota/access state prevented a verified response.
- Automatic ChatGPT↔Claude app connection: not implemented and not claimed.

## Release gate

Do not merge or deploy this PR solely because source review looks sound. First inspect CI results. Before production deployment, complete a controlled OAuth integration test and confirm the live endpoint, secrets, KV, and OAuth callback configuration. Deployment must remain separately approved.
