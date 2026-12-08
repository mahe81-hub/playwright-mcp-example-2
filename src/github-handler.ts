import { hasAmbiguousCallbackParams, isAllowedGitHubIdentity, readGitHubAccessToken } from "./oauth-validation.ts";
import {
  AuthorizationError,
  authorizationErrorRedirect,
  type ConsentDescription,
  type OAuthHelpers,
} from "@cloudflare/workers-oauth-provider";

export type OAuthEnv = Env & {
  OAUTH_PROVIDER: OAuthHelpers;
  // Wrangler intentionally omits secret bindings from generated Env declarations.
  GITHUB_CLIENT_ID: string;
  GITHUB_CLIENT_SECRET: string;
};

const ALLOWED_GITHUB_LOGIN = "mahe81-hub";
const ALLOWED_GITHUB_USER_ID = 365743153;
const GITHUB_AUTHORIZE_URL = "https://github.com/login/oauth/authorize";
const GITHUB_TOKEN_URL = "https://github.com/login/oauth/access_token";
const GITHUB_USER_URL = "https://api.github.com/user";

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char] ?? char);
}

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let index = 0; index < bytes.length; index++) binary += String.fromCharCode(bytes[index]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function createPkcePair(): Promise<{ verifier: string; challenge: string }> {
  const random = new Uint8Array(32);
  crypto.getRandomValues(random);
  const verifier = base64Url(random);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return { verifier, challenge: base64Url(new Uint8Array(digest)) };
}

function noStoreHeaders(headers = new Headers()): Headers {
  headers.set("Cache-Control", "no-store");
  headers.set("Pragma", "no-cache");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "no-referrer");
  return headers;
}

function htmlResponse(body: string, headers = new Headers()): Response {
  headers.set("Content-Type", "text/html; charset=utf-8");
  noStoreHeaders(headers);
  headers.set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
  headers.set("X-Frame-Options", "DENY");
  return new Response(body, { headers });
}

function consentPage(details: ConsentDescription, handle: string): string {
  const name = escapeHtml(details.clientName);
  const redirectHost = escapeHtml(details.redirectHost);
  const scopeList = details.scope.length
    ? `<ul>${details.scope.map((scope) => `<li>${escapeHtml(scope)}</li>`).join("")}</ul>`
    : "<p>Es wurden keine zusätzlichen Berechtigungsbereiche angefordert.</p>";
  const publisher = details.clientDomain
    ? `Verifizierte Anbieter-Domain: <strong>${escapeHtml(details.clientDomain)}</strong>.`
    : "Der App-Name wurde nicht unabhängig verifiziert.";
  const loopbackWarning = details.redirectIsLoopback
    ? "<p><strong>Achtung:</strong> Die Weiterleitung geht an eine Anwendung auf diesem Gerät. Nur fortfahren, wenn du diese Anmeldung selbst gestartet hast.</p>"
    : "";

  return `<!doctype html>
<html lang="de">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>MCP-Zugriff erlauben</title>
<style>
body{font:16px system-ui,sans-serif;background:#f5f6f8;color:#202124;margin:0;padding:24px}
main{max-width:560px;margin:8vh auto;background:white;padding:28px;border-radius:14px;box-shadow:0 4px 24px #0001}
button{border:0;border-radius:8px;padding:12px 20px;font-size:16px;cursor:pointer}
.allow{background:#1769e0;color:white}.deny{background:#e8eaed;color:#202124}
.actions{display:flex;gap:12px;margin-top:24px}
small{color:#555}li{margin:6px 0}
</style></head>
<body><main>
<h1>MCP-Zugriff erlauben?</h1>
<p><strong>${name}</strong> möchte über dein Konto auf den Playwright-MCP-Dienst zugreifen.</p>
<p>${publisher}</p>
<p>Der Autorisierungscode wird an diesen Rücksprung-Host gesendet: <strong>${redirectHost}</strong>.</p>
${loopbackWarning}
<h2>Angeforderte Berechtigungen</h2>
${scopeList}
<p>Nur das GitHub-Konto <strong>${ALLOWED_GITHUB_LOGIN}</strong> darf sich anmelden. Dein GitHub-Passwort wird niemals an den MCP-Client weitergegeben.</p>
<form method="post" action="/authorize">
<input type="hidden" name="handle" value="${escapeHtml(handle)}">
<div class="actions">
<button class="allow" type="submit" name="decision" value="approve">Zugriff erlauben</button>
<button class="deny" type="submit" name="decision" value="deny">Ablehnen</button>
</div>
</form>
</main></body></html>`;
}

function authorizationError(error: unknown): Response {
  if (error instanceof AuthorizationError) {
    if (error.redirectTo) {
      const headers = noStoreHeaders();
      headers.set("Location", error.redirectTo);
      return new Response(null, { status: 302, headers });
    }
    return new Response(escapeHtml(error.description), {
      status: 400,
      headers: noStoreHeaders(new Headers({ "Content-Type": "text/plain; charset=utf-8" })),
    });
  }
  throw error;
}

async function revokeGitHubToken(
  clientId: string,
  clientSecret: string,
  accessToken: string,
): Promise<void> {
  const credentials = btoa(`${clientId}:${clientSecret}`);
  const response = await fetch(
    `https://api.github.com/applications/${encodeURIComponent(clientId)}/token`,
    {
      method: "DELETE",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Basic ${credentials}`,
        "Content-Type": "application/json",
        "User-Agent": "Cloudflare-Playwright-MCP",
        "X-GitHub-Api-Version": "2026-03-10",
      },
      body: JSON.stringify({ access_token: accessToken }),
      signal: AbortSignal.timeout(10_000),
    },
  );
  if (response.status !== 204) {
    throw new Error(`GitHub token revocation failed with status ${response.status}`);
  }
}

export const GitHubHandler: ExportedHandler<OAuthEnv> = {
  async fetch(request, bindings) {
    const url = new URL(request.url);
    const configuredResource = new URL(bindings.MCP_RESOURCE);
    const isLocalDevelopment = url.protocol === "http:" && ["localhost", "127.0.0.1", "::1", "[::1]"].includes(url.hostname);
    if (!isLocalDevelopment && (configuredResource.protocol !== "https:" || url.origin !== configuredResource.origin)) {
      return new Response("Not Found", { status: 404, headers: noStoreHeaders() });
    }
    const callbackOrigin = isLocalDevelopment ? url.origin : configuredResource.origin;
    const oauth = bindings.OAUTH_PROVIDER;

    if (url.pathname === "/authorize" && request.method === "GET") {
      try {
        const authRequest = await oauth.parseAuthRequest(request);
        const details = await oauth.describeConsent(authRequest);
        const consent = await oauth.beginConsent(authRequest);
        consent.headers.set("Content-Type", "text/html; charset=utf-8");
        consent.headers.set("Referrer-Policy", "no-referrer");
        consent.headers.set("X-Content-Type-Options", "nosniff");
        return htmlResponse(consentPage(details, consent.handle), consent.headers);
      } catch (error) {
        return authorizationError(error);
      }
    }

    if (url.pathname === "/authorize" && request.method === "POST") {
      try {
        const form = await request.formData();
        const handle = form.get("handle");
        if (typeof handle !== "string" || handle.length < 32 || handle.length > 512) {
          return new Response("Ungültige oder abgelaufene Freigabe. Bitte erneut verbinden.", {
            status: 400,
            headers: noStoreHeaders(),
          });
        }

        if (form.get("decision") !== "approve") {
          const denied = await oauth.denyConsent(request, handle);
          return new Response(null, { status: 302, headers: noStoreHeaders(denied.headers) });
        }

        const approved = await oauth.approveConsent(request, handle);
        const { verifier, challenge } = await createPkcePair();
        const upstream = await oauth.beginUpstream(approved.request, {
          data: { verifier },
          headers: approved.headers,
        });
        noStoreHeaders(upstream.headers);

        const githubUrl = new URL(GITHUB_AUTHORIZE_URL);
        githubUrl.searchParams.set("client_id", bindings.GITHUB_CLIENT_ID);
        githubUrl.searchParams.set("redirect_uri", new URL("/callback", callbackOrigin).toString());
        githubUrl.searchParams.set("scope", "read:user");
        githubUrl.searchParams.set("allow_signup", "false");
        githubUrl.searchParams.set("prompt", "select_account");
        githubUrl.searchParams.set("state", upstream.state);
        githubUrl.searchParams.set("code_challenge", challenge);
        githubUrl.searchParams.set("code_challenge_method", "S256");

        upstream.headers.set("Location", githubUrl.toString());
        return new Response(null, { status: 302, headers: upstream.headers });
      } catch (error) {
        return authorizationError(error);
      }
    }

    if (url.pathname === "/callback" && request.method === "GET") {
      try {
        // Reject duplicate/missing OAuth parameters before the provider parses
        // or consumes the browser-bound upstream state transaction.
        if (hasAmbiguousCallbackParams(url)) {
          return new Response("Ungültige GitHub-Rückmeldung. Bitte Anmeldung erneut starten.", {
            status: 400,
            headers: noStoreHeaders(),
          });
        }
        const { request: authRequest, data, headers: callbackHeaders } = await oauth.finishUpstream<{ verifier: string }>(request);
        noStoreHeaders(callbackHeaders);
        const upstreamError = url.searchParams.get("error");
        if (upstreamError) {
          callbackHeaders.set("Location", authorizationErrorRedirect(authRequest, "access_denied"));
          return new Response(null, { status: 302, headers: callbackHeaders });
        }

        const code = url.searchParams.get("code");
        if (!code) {
          return new Response("GitHub hat keinen Autorisierungscode zurückgegeben.", {
            status: 400,
            headers: callbackHeaders,
          });
        }

        const tokenResponse = await fetch(GITHUB_TOKEN_URL, {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams({
            client_id: bindings.GITHUB_CLIENT_ID,
            client_secret: bindings.GITHUB_CLIENT_SECRET,
            code,
            redirect_uri: new URL("/callback", callbackOrigin).toString(),
            code_verifier: data.verifier,
          }),
          signal: AbortSignal.timeout(10_000),
        });

        if (!tokenResponse.ok) {
          return new Response("GitHub-Anmeldung fehlgeschlagen. Bitte erneut versuchen.", {
            status: 502,
            headers: callbackHeaders,
          });
        }

        let tokenPayload: unknown;
        try {
          tokenPayload = await tokenResponse.json();
        } catch {
          return new Response("GitHub hat eine ungültige Token-Antwort zurückgegeben.", {
            status: 502,
            headers: callbackHeaders,
          });
        }
        const accessToken = readGitHubAccessToken(tokenPayload);
        if (!accessToken) {
          return new Response("GitHub hat kein Zugriffstoken ausgegeben.", {
            status: 502,
            headers: callbackHeaders,
          });
        }

        let login: string | undefined;
        try {
          const userResponse = await fetch(GITHUB_USER_URL, {
            headers: {
              Accept: "application/vnd.github+json",
              Authorization: `Bearer ${accessToken}`,
              "User-Agent": "Cloudflare-Playwright-MCP",
              "X-GitHub-Api-Version": "2026-03-10",
            },
            signal: AbortSignal.timeout(10_000),
          });
          if (!userResponse.ok) {
            throw new Error(`GitHub identity lookup failed with status ${userResponse.status}`);
          }
          let userPayload: unknown;
          try {
            userPayload = await userResponse.json();
          } catch {
            throw new Error("GitHub identity response was not valid JSON");
          }
          if (isAllowedGitHubIdentity(userPayload, ALLOWED_GITHUB_USER_ID, ALLOWED_GITHUB_LOGIN)) {
            login = userPayload.login;
          }
        } finally {
          // The GitHub token is used only to verify identity and is immediately revoked.
          await revokeGitHubToken(bindings.GITHUB_CLIENT_ID, bindings.GITHUB_CLIENT_SECRET, accessToken);
        }

        if (!login || login.toLowerCase() !== ALLOWED_GITHUB_LOGIN) {
          return new Response("Zugriff verweigert. Nur das freigegebene GitHub-Konto ist zugelassen.", {
            status: 403,
            headers: callbackHeaders,
          });
        }

        const { redirectTo } = await oauth.completeAuthorization({
          metadata: { label: login },
          props: { login },
          request: authRequest,
          scope: authRequest.scope,
          // Use GitHub's immutable numeric account ID as the OAuth subject.
          userId: String(ALLOWED_GITHUB_USER_ID),
        });

        callbackHeaders.set("Location", redirectTo);
        return new Response(null, { status: 302, headers: callbackHeaders });
      } catch (error) {
        return authorizationError(error);
      }
    }

    return new Response("Not Found", {
      status: 404,
      headers: noStoreHeaders(),
    });
  },
};
