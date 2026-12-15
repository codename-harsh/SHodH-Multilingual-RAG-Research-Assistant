import { cooldown, shortlistModels, upstreamBusy, type Model } from "./routing";
import { freeAccount } from "./openrouter-link";
import { outputBudget, type Job } from "./research";
const backoff = new Map<string, number>();
const busy = new Map<string, number>();
const root = "https://openrouter.ai/api/v1/";
export async function catalogue() {
  const r = await fetch(root + "models", {
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (!r.ok) throw Error();
  return (await r.json()).data as Model[];
}
export async function generate(
  id: string,
  key: string,
  job: Job,
  instruction: string,
  input: string,
  image: string,
  choice: string,
) {
  if ((backoff.get(id) || 0) > Date.now()) throw Error("quota");
  const headers = {
    Authorization: "Bearer " + key,
    "Content-Type": "application/json",
  };
  const [eligible, models] = await Promise.all([freeAccount(key), catalogue()]);
  if (!eligible) throw Error("tier");
  const messages = [
    { role: "system", content: instruction },
    {
      role: "user",
      content: image
        ? [
            { type: "text", text: input },
            {
              type: "image_url",
              image_url: { url: "data:image/jpeg;base64," + image },
            },
          ]
        : input,
    },
  ];
  const list = shortlistModels(
    models,
    !!image,
    input.length + instruction.length,
    job,
    input,
    choice,
    outputBudget(job),
  );
  if (!list.length) throw Error("models");
  const available = list
    .filter((m) => (busy.get(m.id) || 0) <= Date.now())
    .slice(0, 3);
  const studying = job === "lesson" || job === "topics";
  const deadline = Date.now() + (studying ? 85000 : 38000);
  let reason = available.length ? "provider" : "busy";
  for (const [i, m] of available.entries()) {
    if (i) await new Promise((resolve) => setTimeout(resolve, 350 * 2 ** i));
    const remaining = deadline - Date.now();
    if (remaining < 3500) break;
    const attempt =
      available.length === 1 || i > 0 ? remaining : studying ? 51000 : 16000;
    const signal = AbortSignal.timeout(Math.min(attempt, remaining));
    try {
      const res = await fetch(root + "chat/completions", {
        method: "POST",
        redirect: "error",
        signal,
        headers,
        body: JSON.stringify({
          model: m.id,
          messages,
          provider: {
            ...(studying ? { sort: "throughput" } : {}),
            max_price: { prompt: 0, completion: 0, request: 0, image: 0 },
          },
          temperature: 0.2,
          ...(m.supported_parameters?.includes("reasoning") &&
          ["chat", "topics", "lesson", "summary", "sheet"].includes(job)
            ? { reasoning: { effort: "none" } }
            : {}),
          max_tokens: outputBudget(job),
        }),
      });
      if (res.status === 429) {
        const error = (await res.json().catch(() => null))?.error;
        if (upstreamBusy(error, res.headers)) {
          busy.set(m.id, Date.now() + 60000);
          reason = "busy";
          continue;
        }
        backoff.set(id, cooldown(res.headers.get("retry-after"), Date.now()));
        throw Error("quota");
      }
      if (res.status === 503) {
        busy.set(m.id, cooldown(res.headers.get("retry-after"), Date.now()));
        reason = "busy";
        if (res.headers.has("retry-after")) break;
        continue;
      }
      if (res.status >= 500 || res.status === 404 || res.status === 408)
        continue;
      if (!res.ok) throw Error("provider");
      const data = (await res.json()).choices?.[0];
      if (
        data?.finish_reason === "stop" &&
        typeof data.message?.content === "string" &&
        data.message.content.trim()
      )
        return { text: data.message.content, model: m.id };
    } catch (error) {
      if (!signal.aborted) throw error;
      if (i === available.length - 1 || deadline - Date.now() < 3500)
        throw signal.reason;
      reason = "busy";
    }
  }
  throw Error(reason);
}
