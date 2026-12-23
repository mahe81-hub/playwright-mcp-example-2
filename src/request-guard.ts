const ALLOWED_BROWSER_ORIGINS = new Set([
  "https://chatgpt.com",
  "https://chat.openai.com",
  "https://claude.ai",
]);
const LOOPBACK_HOSTNAMES = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

function rejected(status: 403 | 404): Response {
  return new Response(status === 404 ? "Not Found" : "Forbidden", {
    status,
    headers: {
      "Cache-Control": "no-store",
      "Pragma": "no-cache",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });
}

function isLocalDevelopment(requestUrl: URL): boolean {
  return requestUrl.protocol === "http:" && LOOPBACK_HOSTNAMES.has(requestUrl.hostname);
}

/** Pin every OAuth and MCP endpoint to the canonical resource host. */
export function guardCanonicalHost(request: Request, resource: string): Response | null {
  const requestUrl = new URL(request.url);
  const resourceUrl = new URL(resource);
  const localResource = isLocalDevelopment(resourceUrl);
  const localRequest = isLocalDevelopment(requestUrl);

  // The HTTP exception is only for a genuinely local resource, and the
  // request must use that exact configured loopback origin.
  if (localResource) {
    if (!localRequest || requestUrl.origin !== resourceUrl.origin) {
      return rejected(404);
    }
    return null;
  }

  if (resourceUrl.protocol !== "https:" || requestUrl.origin !== resourceUrl.origin) {
    return rejected(404);
  }
  return null;
}

/** Routes that accept browser-originated API calls or mutate OAuth client/token state. */
export function requiresTrustedOrigin(pathname: string): boolean {
  return pathname.startsWith("/mcp") || pathname === "/register" || pathname === "/token";
}

/** Reject browser Origins outside the explicitly trusted MCP clients. */
export function guardMcpOrigin(request: Request): Response | null {
  const requestUrl = new URL(request.url);
  const localDevelopment = isLocalDevelopment(requestUrl);
  const originHeader = request.headers.get("Origin");
  if (originHeader === null) return null;

  let originUrl: URL;
  try {
    originUrl = new URL(originHeader);
  } catch {
    return rejected(403);
  }

  // Same-origin requests from the Worker-hosted iPhone app are trusted;
  // guardCanonicalHost has already pinned the request to the canonical host.
  const trustedSameOrigin = originUrl.origin === requestUrl.origin && originUrl.origin === originHeader;
  const trustedBrowserOrigin =
    ALLOWED_BROWSER_ORIGINS.has(originUrl.origin) && originUrl.origin === originHeader;
  const trustedLocalOrigin =
    localDevelopment &&
    originUrl.protocol === "http:" &&
    LOOPBACK_HOSTNAMES.has(originUrl.hostname) &&
    originUrl.origin === originHeader;

  return trustedSameOrigin || trustedBrowserOrigin || trustedLocalOrigin ? null : rejected(403);
}

/**
 * Combined guard for tests and callers that only need to protect the MCP route.
 * Native MCP clients that omit Origin remain supported.
 */
export function guardMcpRequest(request: Request, resource: string): Response | null {
  return guardCanonicalHost(request, resource) ?? guardMcpOrigin(request);
}
