export type Model = {
  id: string;
  context_length: number;
  pricing: Record<string, unknown>;
  architecture: { input_modalities: string[]; output_modalities: string[] };
  supported_parameters?: string[];
};
export function eligible(m: Model, vision: boolean, min: number) {
  const free = (v: unknown) => typeof v === "string" && /^0(?:\.0+)?$/.test(v);
  return (
    /^(?:[\w.-]+)\/[\w.-]+:free$/.test(m.id) &&
    !/\/toolcall(?:-|:)/i.test(m.id) &&
    Number.isFinite(m.context_length) &&
    m.context_length >= min &&
    m.architecture?.input_modalities?.includes(vision ? "image" : "text") &&
    m.architecture?.output_modalities?.includes("text") &&
    free(m.pricing?.prompt) &&
    free(m.pricing?.completion) &&
    Object.values(m.pricing).every(free)
  );
}
export function shortlistModels(
  models: Model[],
  vision: boolean,
  length: number,
  job: string,
  language: string,
  choice: string,
  outputTokens = 1800,
) {
  const score = (m: Model) =>
    Math.log2(Math.min(m.context_length, 131072)) +
    // Prefer instruction models for long study requests. Never override
    // a personal model choice or relax the zero-price checks below.
    (/^(?:lesson|topics)$/.test(job) &&
    /nemotron.*(?:ultra|lightning)/i.test(m.id)
      ? 10
      : 0) +
    (/^(?:chat|lesson|topics|sheet|summary)$/.test(job) &&
    /gemma|qwen|mistral|lightning/i.test(m.id)
      ? 3
      : 0) +
    (/[^\x00-\x7f]/.test(language) && /qwen|gemma|mistral/i.test(m.id)
      ? 5
      : 0) +
    (/verifier|compare|analyst|quality/.test(job) &&
    /reason|deepseek|thinking/i.test(m.id)
      ? 4
      : 0);
  return models
    .filter(
      (m) =>
        eligible(m, vision, Math.max(8192, length + outputTokens + 1200)) &&
        (!choice || choice === m.id),
    )
    .sort((a, b) => score(b) - score(a));
}
// Only a clearly upstream capacity error can move to a different free model.
// Ambiguous or account-wide limits must stop all retries for this account.
export function upstreamBusy(error: unknown, headers: Headers) {
  if (
    headers.has("retry-after") ||
    headers.get("x-ratelimit-remaining") === "0"
  )
    return false;
  const message = (error as { message?: unknown } | undefined)?.message;
  return (
    typeof message === "string" &&
    !/per.day|per.minute|account|daily|quota|credits|requests? limit/i.test(
      message,
    ) &&
    /temporarily rate.limited upstream|temporarily overloaded upstream|provider overloaded/i.test(
      message,
    )
  );
}
export function cooldown(retry: string | null, now: number) {
  const wait =
    retry && /^\d+$/.test(retry)
      ? Number(retry) * 1000
      : retry
        ? Date.parse(retry) - now
        : 0;
  return now + Math.max(60000, Number.isFinite(wait) ? wait : 0);
}
export function access(
  owner: string | null,
  requested: unknown,
  connected: boolean,
  guest: boolean,
) {
  if (owner) return requested === owner && connected ? "personal" : "blocked";
  return requested === "guest" && guest ? "guest" : "blocked";
}
