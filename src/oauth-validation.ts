/** Pure validation helpers for the GitHub OAuth callback. */
export function hasAmbiguousCallbackParams(url: URL): boolean {
  const states = url.searchParams.getAll("state");
  const codes = url.searchParams.getAll("code");
  const errors = url.searchParams.getAll("error");

  // OAuth state must be present exactly once. GitHub must return either one
  // authorization code or one error, never both or duplicate values.
  return states.length !== 1 ||
    codes.length > 1 ||
    errors.length > 1 ||
    (codes.length === 1) === (errors.length === 1);
}

export function readGitHubAccessToken(payload: unknown): string | null {
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return null;
  }

  const accessToken = (payload as Record<string, unknown>).access_token;
  return typeof accessToken === "string" && accessToken.trim().length > 0
    ? accessToken
    : null;
}

export function isAllowedGitHubIdentity(
  payload: unknown,
  expectedId: number,
  expectedLogin: string,
): payload is { id: number; login: string } {
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return false;
  }

  const user = payload as Record<string, unknown>;
  return Number.isSafeInteger(user.id) &&
    user.id === expectedId &&
    typeof user.login === "string" &&
    user.login.toLowerCase() === expectedLogin.toLowerCase();
}
