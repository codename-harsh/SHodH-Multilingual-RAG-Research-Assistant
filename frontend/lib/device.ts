import { ground, prompt, outputBudget, type Job } from "./research";
type Session = { prompt: (q: string) => Promise<string>; destroy: () => void };
type LocalLanguageModel = {
  availability: () => Promise<string>;
  create: (o: {
    initialPrompts: { role: string; content: string }[];
  }) => Promise<Session>;
};
const browserModel = () =>
  (window as Window & { LanguageModel?: LocalLanguageModel }).LanguageModel;
export async function installed() {
  return (await browserModel()?.availability()) === "available";
}
const origin = "http://127.0.0.1:11434/api/";
export async function localModels() {
  const r = await fetch(origin + "tags", {
    signal: AbortSignal.timeout(4500),
    redirect: "error",
    credentials: "omit",
  });
  if (!r.ok) throw Error();
  const data = await r.json();
  return (
    data.models as {
      name: string;
      remote_model?: string;
      remote_host?: string;
      size: number;
    }[]
  )
    .filter(
      (m) =>
        m.size > 10000000 &&
        !m.remote_host &&
        !m.remote_model &&
        !/cloud/i.test(m.name),
    )
    .map((m) => m.name);
}
export async function deviceAnswer(
  engine: string,
  job: Job,
  question: string,
  sources: { doc: number; text: string }[],
  prior: string,
  webCount = 0,
) {
  const instruction = prompt(job, !!webCount);
  const input = JSON.stringify({
    question,
    prior: prior.slice(-1600),
    evidence: sources.map((s, i) => ({
      ref: "S" + (i + 1),
      document: i < webCount ? "web" : s.doc + 1,
      passage: s.text.slice(0, 800),
    })),
  });
  let answer: string;
  if (engine === "Browser AI") {
    const api = browserModel();
    if (!api || !(await installed()))
      throw Error("No installed browser model. Choose another mode.");
    const session = await api.create({
      initialPrompts: [{ role: "system", content: instruction }],
    });
    try {
      answer = await session.prompt(input);
    } finally {
      session.destroy();
    }
  } else {
    const model = engine.slice("Ollama · ".length);
    if (
      !engine.startsWith("Ollama · ") ||
      !(await localModels()).includes(model)
    )
      throw Error("Local model unavailable.");
    const r = await fetch(origin + "chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      redirect: "error",
      credentials: "omit",
      signal: AbortSignal.timeout(90000),
      body: JSON.stringify({
        model,
        stream: false,
        messages: [
          { role: "system", content: instruction },
          { role: "user", content: input },
        ],
        options: { temperature: 0.2, num_predict: outputBudget(job) },
      }),
    });
    if (!r.ok) throw Error("Check local Ollama and browser permissions.");
    const result = await r.json();
    if (result.done_reason === "length")
      throw Error("Shorten the question or the selection.");
    answer = result.message?.content || "";
  }
  const { text, refs } = ground(
    answer,
    sources.map((_, i) => i + 1),
    job === "lesson" || job === "topics",
  );
  if (!text || (!refs.length && job !== "viva"))
    throw Error(
      "No cited response from the local model. Try a more specific question.",
    );
  return { answer: text, model: engine, method: "local text selection" };
}
