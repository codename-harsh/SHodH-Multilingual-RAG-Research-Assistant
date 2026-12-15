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
  "link-denied":
    "OpenRouter access was declined. You can keep using the workspace without AI.",
  "link-state":
    "This OpenRouter return did not match the latest request. Close older authorization tabs and try again here.",
  "link-session":
    "Your workspace session changed. Sign in to the original Google account before connecting OpenRouter.",
  "link-exchange":
    "OpenRouter could not finish exchanging the authorization code. Start a new connection instead of reloading the previous page.",
  "link-check":
    "OpenRouter’s free access check is temporarily unavailable. Try again later. No key was saved.",
  "link-quota":
    "OpenRouter is limiting requests. Wait a few minutes before trying again.",
  "link-storage":
    "The workspace could not save your OpenRouter connection. Try again later.",
  tier: "This OpenRouter account is not on the free tier. You can continue using local tools.",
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
