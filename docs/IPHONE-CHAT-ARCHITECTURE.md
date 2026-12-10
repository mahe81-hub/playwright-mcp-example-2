# iPhone chat application — architecture and feasibility

Date: 2026-12-09
Status: architecture proposal; no application code or production configuration changed.

## Product goal

Build a standalone, iPhone-friendly chat interface in which the user can:
- write one message in one place;
- see a durable conversation history;
- ask two assistants to independently analyze the same task;
- let them challenge one another in bounded rounds;
- inspect disagreements, sources, and unresolved questions;
- receive a final synthesis only after evidence-based review.

The UI must make it obvious which assistant produced each message and whether a claim is verified, inferred, unknown, or disputed. The user must be able to stop a run at any time.

## Verified constraints

1. A previous GitHub Actions bridge was used as an asynchronous mailbox and made Anthropic Messages API requests; it was not a persistent chat session or a Claude.ai session. That bridge workflow has since been removed from the current `main` branch.
2. The former bridge had a 2,000-token output ceiling and was not an iPhone chat UI. It is historical context only: the current repository workflows do not call Anthropic or OpenAI model APIs.
3. The current Cloudflare Worker is a protected Playwright MCP server. It exposes browser tools; it is not itself a model-to-model relay.
4. OpenAI documents custom MCP connections for ChatGPT Business and Enterprise/Edu on web. This does not provide the required direct custom-MCP connection from this user's ChatGPT Free iPhone app.
5. ChatGPT and the OpenAI API have separate billing. A standalone app calling an OpenAI model through the API would not automatically use the user's ChatGPT Free allowance. Do not configure or call the OpenAI API without an explicitly approved, already-funded credit source.
6. No Anthropic or OpenAI model API calls are authorized in the current no-new-cost project. The current Anthropic balance and auto-reload state are not visible to this project; do not make test calls or consume credits. Never enable auto-reload or buy credits.

## Recommended separation of concerns

Do not turn the Playwright MCP Worker into the chat application. Keep these components separate:

- **iPhone web app (PWA):** responsive chat UI, installable from Safari to the Home Screen, conversation list, message timeline, assistant labels, run status, stop control, and final synthesis view.
- **Conversation service:** small authenticated backend API that creates conversations, appends messages, tracks run state, enforces turn/token/time limits, and records provenance. Prefer a simple, auditable data model.
- **Provider adapters:** isolated interfaces for each model provider. A provider adapter may call only an explicitly configured API using a secret stored server-side. No provider key may be sent to the browser or written to GitHub comments/logs.
- **Orchestrator:** deterministic state machine, not an unrestricted agent loop. Suggested sequence: independent drafts -> cross-review -> targeted rebuttal -> synthesis. Set a hard maximum number of rounds, output tokens, wall-clock time, and spend budget. Stop on budget exhaustion, provider error, or user cancellation.
- **Evidence ledger:** each substantive claim stores its author, source/evidence, status (VERIFIED / INFERRED / UNKNOWN / DISPUTED), and whether the other assistant accepted or challenged it.

## Critical product limitation and honest MVP

A fully automatic ChatGPT + Claude app is **not currently achievable under the no-additional-cost constraint** with the available ChatGPT Free iPhone account:

- The ChatGPT mobile app does not accept this custom MCP server.
- The private ChatGPT app session is not an API that this project can invoke.
- The OpenAI API is separately billed and no existing funded OpenAI API balance has been verified.

Therefore, do not fake a ChatGPT API integration or automate the consumer app with browser scripts, cookies, or stored sessions.

The safe MVP can still deliver a real standalone iPhone chat shell and conversation history, with:
- No Claude API integration in the current no-new-cost MVP; any future provider connection requires a separate verified no-cost path and explicit approval;
- a clearly labeled manual ChatGPT review/handoff that opens ChatGPT for the user and accepts the returned review;
- explicit indication that this is a manual handoff, not an automatic model-to-model call.

A fully automatic two-model mode can be added later only if a supported no-cost invocation route becomes available or the user explicitly authorizes a funded OpenAI API balance. Do not infer that approval from the general request to continue the project.

## Security and cost requirements

- No secrets in client-side JavaScript, repository files, PR comments, logs, or chat messages.
- Authentication required for every conversation endpoint; do not make a personal chat history public.
- Strict input/output size limits and request timeouts.
- Per-run hard cap for model calls and output tokens; no retries that can multiply charges.
- No background polling that repeatedly calls a model.
- No automatic model selection fallback that could switch to a paid provider.
- No automatic top-ups, purchases, subscriptions, production deployments, or account-level permission changes.
- User cancellation must stop future rounds; in-flight provider requests must be aborted where supported.
- Store only the conversation data needed by the user; document retention and deletion behavior before launch.
- Separate local development, test, and production credentials.

## Delivery stages

### Stage 1 — safety and evidence
- Complete review of the manual-only deployment PR and keep production untouched.
- Reconcile project documentation with observed bridge settings and test results.
- Treat the former Claude bridge as retired; do not restore or invoke it as part of this prototype.

### Stage 2 — iPhone UI prototype
- Create a static, responsive PWA prototype with a local-only conversation history.
- No API calls, no secrets, no backend writes, and no deployment in this stage.
- Validate layout and usability on iPhone Safari before connecting a provider.

### Stage 3 — one-provider vertical slice
- Do not add a provider backend or Claude adapter while the no-new-cost rule applies.
- If a genuinely no-cost, supported provider route is later verified, first add budgets, cancellation, error handling, and usage reporting.
- Use mocks for development; do not make live model API requests under the current authorization.

### Stage 4 — ChatGPT review path
- MVP: explicit manual handoff to the ChatGPT app, with copy/paste or a user-controlled share action. Clearly label it as manual.
- Automatic ChatGPT API adapter remains disabled unless an already-funded OpenAI API credit source is explicitly confirmed and approved.

### Stage 5 — bounded collaboration and synthesis
- Add independent first drafts, cross-review, rebuttal, and synthesis with a maximum of two review rounds by default.
- Display evidence, disagreements, unresolved claims, and token/credit use.
- Do not claim a claim is verified merely because both assistants agree.

### Stage 6 — release gate
- Run unit, integration, security, and accessibility tests.
- Verify authentication, data deletion, cost ceilings, and cancellation behavior.
- Obtain separate explicit approval before any production deployment.

## Current decision

Proceed with Stage 2 as a static/local-only iPhone PWA prototype. PR #24 is the hardened successor to PR #23 and does not add model calls or deployment. The former Anthropic bridge is retired on `main`. Do not build provider API adapters, spend money, consume prepaid API credits, or deploy without separate explicit approval.
