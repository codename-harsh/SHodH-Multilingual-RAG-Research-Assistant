"use client";
import { useState } from "react";
import { useWorkspace } from "@/components/auth-gate";
import { api } from "@/lib/api";

type Report = { by_language: Record<string, Record<string, number | null>> };
export default function Evaluation() {
  const { ai, settings } = useWorkspace();
  const [report, setReport] = useState<Report>();
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  async function run() {
    setRunning(true);
    setError("");
    try {
      setReport(await api<Report>("/evaluate", { method: "POST" }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRunning(false);
    }
  }
  return (
    <section className="panel glass">
      <header>
        <h1>Evaluation</h1>
      </header>
      <p className="muted mb-6">
        RAGAS compares generated answers and retrieved passages with a reviewed
        set of questions, reference answers and source IDs. Runs use the
        connected AI providers.
      </p>
      <button
        className="primary"
        disabled={running}
        onClick={ai ? run : settings}
      >
        {!ai ? "Connect to AI" : running ? "Evaluating…" : "Run evaluation"}
      </button>
      {error && (
        <p role="alert" className="warning">
          {error}
        </p>
      )}
      {report &&
        Object.entries(report.by_language).map(([lang, scores]) => (
          <div className="mt-8" key={lang}>
            <h2>{lang}</h2>
            {[
              "faithfulness",
              "answer_relevancy",
              "context_precision",
              "context_recall",
            ].map((name) => (
              <div key={name} className="row capitalize">
                {name.replaceAll("_", " ")}
                <meter className="ml-auto w-1/3" value={scores[name] ?? 0} />
                {scores[name]?.toFixed(3) ?? "—"}
              </div>
            ))}
          </div>
        ))}
    </section>
  );
}
