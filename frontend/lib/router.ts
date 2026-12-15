import { shortlistModels, type Model } from "./routing";
const backoff = new Map<string, number>();
const root = "https://openrouter.ai/api/v1/";
export async function freeAccount(key: string) {
  const r = await fetch(root + "key", {
    headers: { Authorization: "Bearer " + key },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(7000),
  });
  return r.ok && (await r.json()).data?.is_free_tier === true;
}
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
  job: string,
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
    input.length,
    job,
    input,
    choice,
  );
  if (!list.length) throw Error("models");
  const signal = AbortSignal.timeout(38000);
  for (const [i, m] of list.slice(0, 3).entries()) {
    if (i) await new Promise((resolve) => setTimeout(resolve, 350 * 2 ** i));
    const res = await fetch(root + "chat/completions", {
      method: "POST",
      signal,
      headers,
      body: JSON.stringify({
        model: m.id,
        messages,
        provider: {
          max_price: { prompt: 0, completion: 0, request: 0, image: 0 },
        },
        temperature: 0.2,
        max_tokens: 1800,
      }),
    });
    if (res.status === 429) {
      backoff.set(
        id,
        Date.now() +
          Math.max(60, Number(res.headers.get("retry-after")) || 0) * 1000,
      );
      throw Error("quota");
    }
    if (res.status >= 500) continue;
    if (!res.ok) throw Error("provider");
    const data = (await res.json()).choices?.[0];
    if (
      data?.finish_reason === "stop" &&
      typeof data.message?.content === "string"
    )
      return { text: data.message.content, model: m.id };
  }
  throw Error("provider");
}
