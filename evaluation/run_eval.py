"""Run the ANVYRITH golden-set evaluation against the live API."""

from __future__ import annotations

import json
import math
import os
from collections import defaultdict
from pathlib import Path
from uuid import UUID

import requests
from jinja2 import Template

GOLDEN_PATH = Path(__file__).parent / "golden_dataset" / "questions.json"
REPORT_DIR = Path(__file__).parent / "reports"
API_URL = os.getenv("ANVYRITH_API_URL") or os.getenv("SHODH_API_URL") or "http://localhost:8000"
API_KEY = os.getenv("ANVYRITH_API_KEY") or os.getenv("SHODH_API_KEY")
API_HEADERS = {"X-API-Key": API_KEY} if API_KEY else {}


def load_golden() -> list[dict]:
    return json.loads(GOLDEN_PATH.read_text(encoding="utf-8"))


def validate(entries: list[dict]) -> None:
    if not entries:
        raise ValueError("Golden dataset is empty")
    placeholders = [entry for entry in entries if "REPLACE_WITH" in json.dumps(entry)]
    if placeholders:
        raise ValueError(f"Golden dataset still contains {len(placeholders)} placeholder entries")
    for row in entries:
        if row["doc_id"] != "sample:alpine-lakes":
            UUID(row["doc_id"])
        if not row["expected_answer"].strip() or not row["relevant_chunk_ids"]:
            raise ValueError("Each reference needs an answer and source chunks")


def bind_sample(entries: list[dict]) -> list[dict]:
    if not any(row["doc_id"] == "sample:alpine-lakes" for row in entries):
        return entries
    doc_id = os.getenv("ANVYRITH_SAMPLE_ID") or os.getenv("SHODH_SAMPLE_ID")
    if not doc_id:
        from app.api.evaluate import find_sample
        res = requests.get(f"{API_URL}/documents", headers=API_HEADERS, timeout=15)
        res.raise_for_status()
        doc_id = find_sample(res.json())
    if not doc_id:
        raise ValueError("Index the bundled sample PDF in AI answers before running this evaluation.")
    return [{**row, "doc_id": doc_id} if row["doc_id"] == "sample:alpine-lakes" else row for row in entries]


def validate_credentials() -> None:
    missing = [name for name in ("COHERE_API_KEY", "GEMINI_API_KEY") if not os.getenv(name)]
    if missing:
        raise ValueError(f"Evaluation requires configured provider credentials: {', '.join(missing)}")


def run_queries(entries: list[dict]) -> list[dict]:
    rows = []
    for entry in entries:
        response = requests.post(
            f"{API_URL}/query",
            json={"question": entry["question"], "doc_id": entry["doc_id"]},
            timeout=180,
            headers=API_HEADERS,
        )
        response.raise_for_status()
        result = response.json()
        rows.append({**entry, "prediction": result})
    return rows


def ragas_scores(rows: list[dict]) -> list[dict]:
    os.environ.setdefault("RAGAS_DO_NOT_TRACK", "true")
    from datasets import Dataset
    from langchain_google_genai import ChatGoogleGenerativeAI, GoogleGenerativeAIEmbeddings
    from ragas import evaluate
    from ragas.embeddings import LangchainEmbeddingsWrapper
    from ragas.llms import LangchainLLMWrapper
    from ragas.metrics import AnswerRelevancy, ContextPrecision, ContextRecall, Faithfulness
    from ragas.run_config import RunConfig

    evaluator_llm = LangchainLLMWrapper(
        ChatGoogleGenerativeAI(
            model=os.getenv("GEMINI_EVAL_MODEL", "gemini-3.1-flash-lite"),
            google_api_key=os.environ["GEMINI_API_KEY"],
            temperature=0.0,
        )
    )
    evaluator_embeddings = LangchainEmbeddingsWrapper(
        GoogleGenerativeAIEmbeddings(
            model=os.getenv("GEMINI_EVAL_EMBED_MODEL", "models/gemini-embedding-001"),
            google_api_key=os.environ["GEMINI_API_KEY"],
        )
    )
    dataset = Dataset.from_list(
        [
            {
                "question": row["question"],
                "answer": row["prediction"]["answer"],
                "contexts": [c["text"] for c in row["prediction"].get("retrieved_context", [])],
                "ground_truth": row["expected_answer"],
            }
            for row in rows
        ]
    )
    result = evaluate(
        dataset,
        metrics=[Faithfulness(), AnswerRelevancy(), ContextPrecision(), ContextRecall()],
        llm=evaluator_llm,
        embeddings=evaluator_embeddings,
        run_config=RunConfig(max_workers=1, max_retries=2, timeout=90),
    )
    values = result.to_pandas().to_dict(orient="records")
    keys = ["faithfulness", "answer_relevancy", "context_precision", "context_recall"]
    for row, score in zip(rows, values, strict=True):
        row["scores"] = {
            key: float(score[key]) if score.get(key) is not None and math.isfinite(float(score[key])) else None
            for key in keys
        }
        gold = set(row["relevant_chunk_ids"])
        cited = {c["chunk_id"] for c in row["prediction"]["citations"]}
        row["citation_recall"] = len(gold & cited) / len(gold)
    return rows


def aggregate(rows: list[dict]) -> dict:
    def mean(items, key):
        values = [item["scores"][key] for item in items if item["scores"][key] is not None]
        return sum(values) / len(values) if values else None

    languages = defaultdict(list)
    doc_types = defaultdict(list)
    for row in rows:
        languages[row["language"]].append(row)
        doc_types[row.get("document_type", "unspecified")].append(row)

    metrics = ["faithfulness", "answer_relevancy", "context_precision", "context_recall"]
    return {
        "overall": {metric: mean(rows, metric) for metric in metrics},
        "by_language": {lang: {metric: mean(items, metric) for metric in metrics} for lang, items in languages.items()},
        "by_document_type": {kind: {metric: mean(items, metric) for metric in metrics} for kind, items in doc_types.items()},
        "rows": rows,
    }


def write_report(report: dict) -> None:
    REPORT_DIR.mkdir(parents=True, exist_ok=True)
    (REPORT_DIR / "latest.json").write_text(json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False), encoding="utf-8")
    template = Template("""
<!doctype html><html><head><meta charset="utf-8"><title>ANVYRITH Evaluation</title>
<style>body{font:14px system-ui;max-width:1100px;margin:40px auto;padding:0 20px}table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid #ddd;padding:10px;text-align:left}th{background:#f5f5f5}</style>
</head><body><h1>ANVYRITH Evaluation</h1><table><tr><th>Language</th><th>Faithfulness</th><th>Answer relevancy</th><th>Context precision</th><th>Context recall</th></tr>
{% for lang, scores in by_language.items() %}<tr><td>{{ lang|e }}</td>{% for key in metrics %}<td>{{ '%.3f'|format(scores[key]) if scores[key] is not none else '—' }}</td>{% endfor %}</tr>{% endfor %}</table></body></html>
""")
    (REPORT_DIR / "latest.html").write_text(template.render(by_language=report["by_language"], metrics=["faithfulness", "answer_relevancy", "context_precision", "context_recall"]), encoding="utf-8")


def main() -> None:
    entries = load_golden()
    validate(entries)
    validate_credentials()
    rows = ragas_scores(run_queries(bind_sample(entries)))
    report = aggregate(rows)
    write_report(report)
    print(json.dumps(report["by_language"], ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
