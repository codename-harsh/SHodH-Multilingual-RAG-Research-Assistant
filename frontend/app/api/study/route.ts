import { account, personal } from "@/lib/server-account";
import { lines } from "@/lib/stream";
import { generate } from "@/lib/router";
import { access } from "@/lib/routing";
import { ipAddress } from "@vercel/functions";
import {
  jobs,
  prompt,
  ground,
  rank,
  outputBudget,
  type Job,
} from "@/lib/research";

export const maxDuration = 120;
const counters = new Map<string, { until: number; count: number }>();
function limit(key: string, max: number) {
  const now = Date.now();
  if (counters.size > 2000)
    for (const [id, state] of counters)
      if (state.until < now) counters.delete(id);
  const entry = counters.get(key);
  if (!entry || entry.until < now) {
    counters.set(key, { until: now + 60000, count: 1 });
    return false;
  }
  return ++entry.count > max;
}
const key = () =>
  process.env.ANVYRITH_GUEST_FREE?.trim() === "confirmed"
    ? process.env.ANVYRITH_GEMINI_API_KEY?.trim()
    : undefined;
function reply(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}
export function GET() {
  return reply({
    enabled: Boolean(key()),
    model: "gemini-3.1-flash-lite",
  });
}
class Upstream extends Error {
  status = 502;
}
async function gemini(path: string, body: unknown, timeout: number) {
  const r = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/" + path,
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key()! },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeout),
      cache: "no-store",
    },
  );
  if (!r.ok) {
    const e = new Upstream();
    e.status = r.status;
    throw e;
  }
  if (path.includes("alt=sse")) return r;
  return r.json();
}
type Source = { text: string; doc: number };
export async function POST(req: Request) {
  const fail = (detail: string, code = 400) => reply({ detail }, code);
  const origin = req.headers.get("origin");
  if (
    !origin ||
    !URL.canParse(origin) ||
    req.headers.get("host") !== new URL(origin).host ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return fail("Open the app to run AI.", 403);
  let user, secret;
  try {
    user = await account();
    secret = user ? await personal(user.id) : null;
  } catch {
    return fail("Sign in again to continue.", 401);
  }
  const route = access(
    user?.id || null,
    req.headers.get("x-workspace"),
    Boolean(secret),
    Boolean(key()),
  );
  if (route === "blocked" || req.headers.get("x-ai-consent") !== "yes")
    return fail("Check your AI connection and confirm document sharing.", 403);
  if (
    user
      ? limit("account:" + user.id, 12)
      : limit("all", 30) || limit("ip:" + (ipAddress(req) || "local"), 8)
  )
    return fail("Please wait a minute before asking again.", 429);
  if (Number(req.headers.get("content-length")) > 1800000)
    return fail("Request too large.", 413);
  let body;
  try {
    const raw = await req.text();
    if (raw.length > 1800000) return fail("Choose a smaller page.", 413);
    body = JSON.parse(raw);
  } catch {
    return fail("Invalid request.");
  }
  const {
    sources,
    question,
    job,
    prior = "",
    image = "",
    webCount = 0,
  } = body || {};
  if (
    typeof job !== "string" ||
    !Object.hasOwn(jobs, job) ||
    !Array.isArray(sources) ||
    !sources.length ||
    sources.length > 32 ||
    !Number.isInteger(webCount) ||
    webCount < 0 ||
    webCount > Math.min(6, sources.length) ||
    (webCount > 0 && job !== "chat") ||
    sources.some(
      (s) =>
        !s ||
        typeof s.text !== "string" ||
        !s.text.trim() ||
        s.text.length > 1250 ||
        !Number.isInteger(s.doc) ||
        s.doc < 0 ||
        s.doc > 3,
    ) ||
    typeof question !== "string" ||
    !question.trim() ||
    question.length > 4000 ||
    typeof prior !== "string" ||
    prior.length > 5500 ||
    typeof image !== "string" ||
    image.length > 1650000 ||
    (job === "visual" ? !/^\/9j\/[A-Za-z0-9+/=]+$/.test(image) : !!image)
  )
    return fail("Check document, question or page size.");
  let model = "gemini-3.1-flash-lite";
  const items: Source[] = sources;
  let ids = items.map((_, i) => i),
    method = "document excerpts";
  try {
    if (
      !webCount &&
      route === "guest" &&
      ["chat", "verify", "viva"].includes(job) &&
      items.length > 1
    ) {
      const embedding = "models/" + "gemini-embedding-001";
      try {
        const { embeddings } = await gemini(
          embedding.slice(7) + ":batchEmbedContents",
          {
            requests: [question, ...items.map((s) => s.text)].map(
              (text, i) => ({
                model: embedding,
                content: { parts: [{ text }] },
                taskType: i ? "RETRIEVAL_DOCUMENT" : "RETRIEVAL_QUERY",
                outputDimensionality: 256,
              }),
            ),
          },
          8500,
        );
        const [q, ...v] = embeddings.map((x: { values: number[] }) => x.values);
        if (v.length === items.length && q.length) {
          ids = rank(
            q,
            v,
            items.map((s) => String(s.doc)),
            10,
          );
          method = "semantic ranking";
        }
      } catch {
        method = "text selection";
      }
    }
    const parts: (
      { text: string } | { inlineData: { mimeType: string; data: string } }
    )[] = [
      {
        text: JSON.stringify({
          question,
          prior,
          evidence: ids.map((i) => ({
            ref: "[S" + (i + 1) + "]",
            document: i < webCount ? "web" : items[i].doc + 1,
            passage: items[i].text,
          })),
          ...(job === "lesson" || job === "topics"
            ? {
                output_format:
                  "Cite each topic and worked example using the matching evidence ref verbatim, outside code. A section without a source tag is incomplete.",
              }
            : {}),
        }),
      },
    ];
    if (image)
      parts.push({ inlineData: { mimeType: "image/jpeg", data: image } });
    let output = "";
    if (route === "personal" && user && secret) {
      const response = await generate(
        user.id,
        secret,
        job as Job,
        prompt(job as Job, !!webCount),
        (parts[0] as { text: string }).text,
        image,
        req.headers.get("x-model") || "",
      );
      output = response.text;
      model = "OpenRouter · " + response.model;
    } else if (route === "guest") {
      const streaming = req.headers.get("accept") === "application/x-ndjson";
      const result = await gemini(
        model +
          (streaming ? ":streamGenerateContent?alt=sse" : ":generateContent"),
        {
          systemInstruction: {
            parts: [{ text: prompt(job as Job, !!webCount) }],
          },
          contents: [{ role: "user", parts }],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: outputBudget(job as Job),
          },
        },
        36000,
      );
      if (streaming) {
        const encoder = new TextEncoder();
        return new Response(
          new ReadableStream({
            async start(controller) {
              function send(frame: unknown) {
                controller.enqueue(
                  encoder.encode(JSON.stringify(frame) + "\n"),
                );
              }
              try {
                let done = false;
                for await (const line of lines(result.body)) {
                  if (!line.startsWith("data:")) continue;
                  const c = JSON.parse(line.slice(5)).candidates?.[0];
                  if (c?.finishReason) done = c.finishReason === "STOP";
                  for (const part of c?.content?.parts || [])
                    if (!part.thought && part.text) output += part.text;
                  if (output.length > 18000) throw Error();
                  send({ preview: output.replace(/\[S\d*\]?/gi, "") });
                }
                const { text, refs } = ground(
                  output,
                  ids.map((i) => i + 1),
                  job === "lesson" || job === "topics",
                );
                if (!done || !text || (!refs.length && job !== "viva"))
                  send({
                    detail:
                      "Incomplete or missing evidence. Narrow your question and retry.",
                  });
                else send({ answer: text, refs, model, method });
              } catch {
                if (controller.desiredSize !== null)
                  send({
                    detail: "Stream interrupted. Try a smaller selection.",
                  });
              } finally {
                if (controller.desiredSize !== null) controller.close();
              }
            },
          }),
          {
            headers: {
              "Content-Type": "application/x-ndjson",
              "Cache-Control": "no-store",
            },
          },
        );
      }
      const candidate = result.candidates?.[0];
      output =
        candidate?.content?.parts
          ?.filter((p: { thought?: boolean }) => !p.thought)
          .map((p: { text?: string }) => p.text)
          .join("") || "";
      if (candidate?.finishReason === "MAX_TOKENS") output = "";
    }
    const { text, refs } = ground(
      output,
      ids.map((i) => i + 1),
      job === "lesson" || job === "topics",
    );
    if (!text)
      return fail(
        "No complete response. Narrow the question or select fewer documents.",
        422,
      );
    if (!refs.length && job !== "viva")
      return fail(
        "No verifiable source was returned. Try a question tied to a specific passage.",
        422,
      );
    return reply({ answer: text, refs, model, method });
  } catch (error) {
    if (error instanceof Error && error.message === "verification")
      return fail(
        "OpenRouter could not confirm free access. Try later or use on-device search.",
        503,
      );
    if (error instanceof Error && error.message === "tier")
      return fail(
        "OpenRouter free account eligibility could not be verified. Choose on-device search.",
        403,
      );
    if (error instanceof Error && error.message === "models")
      return fail(
        "No verified free model fits this request. Shorten your input or use on-device search.",
        503,
      );
    if (error instanceof Error && error.message === "busy")
      return fail(
        "The selected free models are busy. Wait a minute or choose another free model in AI Connected.",
        503,
      );
    if (
      (error instanceof Upstream && error.status === 429) ||
      (error instanceof Error && error.message === "quota")
    )
      return fail(
        route === "personal"
          ? "OpenRouter is limiting requests. Wait at least a minute before retrying. If the daily limit is reached, use on-device tools until it resets."
          : "AI quota reached. Try later or use the on-device tools.",
        429,
      );
    if (error instanceof Error && error.name === "TimeoutError")
      return fail("The model took too long. Retry with fewer sources.", 504);
    return fail(
      "AI provider unavailable. Browser tools are still available.",
      503,
    );
  }
}
