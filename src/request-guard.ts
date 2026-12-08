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

/**
 * Defense in depth for the legacy Playwright MCP transport:
 * pin the Host to the configured resource and allow only known browser Origins.
 * Native MCP clients that omit Origin remain supported.
 */
export function guardMcpRequest(request: Request, resource: string): Response | null {
  const requestUrl = new URL(request.url);
  const resourceUrl = new URL(resource);
  const isLocalDevelopment =
    requestUrl.protocol === "http:" && LOOPBACK_HOSTNAMES.has(requestUrl.hostname);

  if (
    !isLocalDevelopment &&
    (resourceUrl.protocol !== "https:" || requestUrl.origin !== resourceUrl.origin)
  ) {
    return rejected(404);
  }

  const originHeader = request.headers.get("Origin");
  if (originHeader !== null) {
    let originUrl: URL;
    try {
      originUrl = new URL(originHeader);
    } catch {
      return rejected(403);
    }

    const trustedBrowserOrigin =
      ALLOWED_BROWSER_ORIGINS.has(originUrl.origin) && originUrl.origin === originHeader;
    const trustedLocalOrigin =
      isLocalDevelopment &&
      originUrl.protocol === "http:" &&
      LOOPBACK_HOSTNAMES.has(originUrl.hostname) &&
      originUrl.origin === originHeader;

    if (!trustedBrowserOrigin && !trustedLocalOrigin) {
      return rejected(403);
    }
  }

  return null;
}
