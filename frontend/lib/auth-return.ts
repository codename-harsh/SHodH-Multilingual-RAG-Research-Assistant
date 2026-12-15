const notices = {
  expired:
    "The Google sign-in request expired. Start again and choose your account in this tab.",
  cancelled:
    "Google sign-in was cancelled. You can try again or continue as a guest.",
  error: "Authorization could not be completed. Please try again.",
  "link-failed":
    "OpenRouter did not connect. Retry or continue with local tools.",
  "link-expired":
    "The OpenRouter connection request expired. Authorize again in this tab.",
  tier: "This OpenRouter account could not be verified for free access. Local tools are available.",
};

export function googleFailure(params: URLSearchParams) {
  if (params.get("error_code") === "bad_oauth_state") return "expired";
  if (params.get("error") === "access_denied") return "cancelled";
  return "error";
}

// Supabase can return provider errors to the site root instead of the callback.
// Display only our own copy and discard the OAuth fields without losing a deep link.
export function authReturn(href: string) {
  const url = new URL(href);
  const query = url.searchParams;
  const fragment = new URLSearchParams(url.hash.slice(1));
  const failure = [query, fragment].find(
    (p) => p.has("error") || p.has("error_code"),
  );
  const code = failure ? googleFailure(failure) : query.get("account");
  if (!code || !Object.hasOwn(notices, code)) return null;
  for (const key of [
    "account",
    "error",
    "error_code",
    "error_description",
    "error_uri",
    "code",
    "state",
  ])
    query.delete(key);
  if (fragment.has("error") || fragment.has("error_code")) url.hash = "";
  return { message: notices[code as keyof typeof notices], href: url.href };
}
