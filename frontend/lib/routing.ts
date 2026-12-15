export type Model = {
  id: string;
  context_length: number;
  pricing: Record<string, unknown>;
  architecture: { input_modalities: string[]; output_modalities: string[] };
};
export function eligible(m: Model, vision: boolean, min: number) {
  const free = (v: unknown) => typeof v === "string" && /^0(?:\.0+)?$/.test(v);
  return (
    /^(?:[\w.-]+)\/[\w.-]+:free$/.test(m.id) &&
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
    Math.log2(m.context_length) +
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
export function access(
  owner: string | null,
  requested: unknown,
  connected: boolean,
  guest: boolean,
) {
  if (owner) return requested === owner && connected ? "personal" : "blocked";
  return requested === "guest" && guest ? "guest" : "blocked";
}
