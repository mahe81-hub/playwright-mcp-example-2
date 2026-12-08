import type { AuthRequest, OAuthHelpers } from "@cloudflare/workers-oauth-provider";

type OAuthEnv = Env & {
  OAUTH_PROVIDER: OAuthHelpers;
};

const ALLOWED_GITHUB_LOGIN = "mahe81-hub";
const GITHUB_AUTHORIZE_URL = "https://github.com/login/oauth/authorize";
const GITHUB_TOKEN_URL = "https://github.com/login/oauth/access_token";
const GITHUB_USER_URL = "https://api.github.com/user";
const CSRF_COOKIE = "__Host-MCP-CSRF";
const STATE_COOKIE = "__Host-MCP-STATE";

function cookieValue(request: Request, name: string): string | undefined {
  const cookieHeader = request.headers.get("Cookie") ?? "";
  for (const part of cookieHeader.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return value.join("=");
  }
  return undefined;
}

function cookie(name: string, value: string, maxAge: number): string {
  return `${name}=${value}; HttpOnly; Secure; Path=/; SameSite=Lax; Max-Age=${maxAge}`;
}

function clearCookie(name: string): string {
  return cookie(name, "", 0);
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char] ?? char);
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index++) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

function htmlResponse(body: string, setCookie?: string): Response {
  const headers = new Headers({
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
  });
  if (setCookie) headers.append("Set-Cookie", setCookie);
  return new Response(body, { headers });
}

export const GitHubHandler: ExportedHandler<OAuthEnv> = {
  async fetch(request, bindings) {
    const url = new URL(request.url);

    if (url.pathname === "/authorize" && request.method === "GET") {
      let oauthRequest: AuthRequest;
      try {
        oauthRequest = await bindings.OAUTH_PROVIDER.parseAuthRequest(request);
      } catch {
        return new Response("Invalid OAuth authorization request.", { status: 400 });
      }

      if (!oauthRequest.clientId) {
        return new Response("The OAuth client identifier is missing.", { status: 400 });
      }

      const requestId = crypto.randomUUID();
      const csrfToken = crypto.randomUUID();
      await bindings.OAUTH_KV.put(
        `oauth:pending:${requestId}`,
        JSON.stringify(oauthRequest),
        { expirationTtl: 600 },
      );

      const client = await bindings.OAUTH_PROVIDER.lookupClient(oauthRequest.clientId);
      const clientName = escapeHtml(client?.clientName || "MCP client");

      return htmlResponse(
        `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Authorize MCP access</title>
<style>
body{font:16px system-ui,sans-serif;background:#f5f6f8;color:#202124;margin:0;padding:24px}
main{max-width:520px;margin:8vh auto;background:white;padding:28px;border-radius:14px;box-shadow:0 4px 24px #0001}
button{background:#1769e0;color:white;border:0;border-radius:8px;padding:12px 20px;font-size:16px}
small{color:#555} .actions{margin-top:24px}
</style></head>
<body><main><h1>Authorize browser access</h1>
<p><strong>${clientName}</strong> is requesting access to your Cloudflare Playwright browser.</p>
<p>Continue to sign in with GitHub. Only the GitHub account <strong>${ALLOWED_GITHUB_LOGIN}</strong> is allowed.</p>
<p><small>You will be asked to approve this MCP client. The server issues a separate, limited MCP token; your GitHub password is never shared with the client.</small></p>
<form method="post" action="/authorize">
<input type="hidden" name="request_id" value="${requestId}">
<input type="hidden" name="csrf_token" value="${csrfToken}">
<div class="actions"><button type="submit">Continue with GitHub</button></div>
</form></main></body></html>`,
        cookie(CSRF_COOKIE, csrfToken, 600),
      );
    }

    if (url.pathname === "/authorize" && request.method === "POST") {
      const form = await request.formData();
      const requestId = form.get("request_id");
      const submittedCsrf = form.get("csrf_token");
      const storedCsrf = cookieValue(request, CSRF_COOKIE);

      if (
        typeof requestId !== "string" ||
        !/^[0-9a-f-]{36}$/i.test(requestId) ||
        typeof submittedCsrf !== "string" ||
        !storedCsrf ||
        !constantTimeEqual(submittedCsrf, storedCsrf)
      ) {
        return new Response("Invalid or expired authorization form. Please restart the connection.", { status: 400 });
      }

      const pendingKey = `oauth:pending:${requestId}`;
      const pending = await bindings.OAUTH_KV.get(pendingKey);
      await bindings.OAUTH_KV.delete(pendingKey);
      if (!pending) {
        return new Response("This authorization request has expired. Please reconnect the MCP client.", { status: 400 });
      }

      const oauthRequest = JSON.parse(pending) as AuthRequest;
      const state = crypto.randomUUID();
      await bindings.OAUTH_KV.put(
        `oauth:state:${state}`,
        JSON.stringify(oauthRequest),
        { expirationTtl: 600 },
      );

      const callbackUrl = new URL("/callback", url.origin).toString();
      const githubUrl = new URL(GITHUB_AUTHORIZE_URL);
      githubUrl.searchParams.set("client_id", bindings.GITHUB_CLIENT_ID);
      githubUrl.searchParams.set("redirect_uri", callbackUrl);
      githubUrl.searchParams.set("scope", "read:user");
      githubUrl.searchParams.set("state", state);

      const headers = new Headers({ Location: githubUrl.toString(), "Cache-Control": "no-store" });
      headers.append("Set-Cookie", clearCookie(CSRF_COOKIE));
      headers.append("Set-Cookie", cookie(STATE_COOKIE, await sha256(state), 600));
      return new Response(null, { status: 302, headers });
    }

    if (url.pathname === "/callback" && request.method === "GET") {
      const state = url.searchParams.get("state");
      const stateCookie = cookieValue(request, STATE_COOKIE);
      if (!state || !stateCookie || !constantTimeEqual(await sha256(state), stateCookie)) {
        return new Response("Invalid OAuth state. Please restart the connection.", { status: 400 });
      }

      const stateKey = `oauth:state:${state}`;
      const storedRequest = await bindings.OAUTH_KV.get(stateKey);
      await bindings.OAUTH_KV.delete(stateKey);
      if (!storedRequest) {
        return new Response("This OAuth request has expired. Please reconnect the MCP client.", { status: 400 });
      }

      const code = url.searchParams.get("code");
      if (!code) {
        return new Response("GitHub did not return an authorization code.", { status: 400 });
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
          redirect_uri: new URL("/callback", url.origin).toString(),
        }),
      });

      if (!tokenResponse.ok) {
        return new Response("GitHub sign-in failed. Please try again.", { status: 502 });
      }

      const tokenData = await tokenResponse.json() as { access_token?: string; error?: string };
      if (!tokenData.access_token) {
        return new Response("GitHub did not issue an access token.", { status: 502 });
      }

      const userResponse = await fetch(GITHUB_USER_URL, {
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${tokenData.access_token}`,
          "User-Agent": "Cloudflare-Playwright-MCP",
          "X-GitHub-Api-Version": "2022-11-28",
        },
      });
      if (!userResponse.ok) {
        return new Response("Could not verify the GitHub account.", { status: 502 });
      }

      const user = await userResponse.json() as { login?: string; name?: string | null };
      if (!user.login || user.login.toLowerCase() !== ALLOWED_GITHUB_LOGIN) {
        return new Response(`Access denied. Only the GitHub account ${ALLOWED_GITHUB_LOGIN} is authorized.`, { status: 403 });
      }

      const oauthRequest = JSON.parse(storedRequest) as AuthRequest;
      const { redirectTo } = await bindings.OAUTH_PROVIDER.completeAuthorization({
        metadata: { label: user.name || user.login },
        props: { login: user.login, name: user.name || user.login },
        request: oauthRequest,
        scope: oauthRequest.scope,
        userId: user.login,
      });

      const headers = new Headers({ Location: redirectTo, "Cache-Control": "no-store" });
      headers.append("Set-Cookie", clearCookie(STATE_COOKIE));
      return new Response(null, { status: 302, headers });
    }

    return new Response("Not Found", { status: 404 });
  },
};
