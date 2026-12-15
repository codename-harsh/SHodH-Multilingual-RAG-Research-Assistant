import importlib.util
from pathlib import Path

import pytest
from fastapi import HTTPException

from app.api import evaluate as evaluate_api

EVALUATION_SCRIPT = Path(__file__).resolve().parents[2] / "evaluation" / "run_eval.py"
SPEC = importlib.util.spec_from_file_location("anvyrith_run_eval", EVALUATION_SCRIPT)
run_eval = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(run_eval)


def test_golden_dataset_binds_to_the_indexed_sample(monkeypatch):
    entries = run_eval.load_golden()
    run_eval.validate(entries)
    assert {row["language"] for row in entries} == {"en", "hi"}
    doc = "d119cfb0-fc01-4a97-94d9-57b1f0970064"
    monkeypatch.setenv("ANVYRITH_SAMPLE_ID", doc)
    assert {row["doc_id"] for row in run_eval.bind_sample(entries)} == {doc}
    assert all(row["doc_id"] == "sample:alpine-lakes" for row in entries)


def test_template_cannot_be_used_for_scoring(monkeypatch):
    monkeypatch.setattr(run_eval, "GOLDEN_PATH", run_eval.GOLDEN_PATH.with_name("template.json"))
    with pytest.raises(ValueError, match="placeholder"):
        run_eval.validate(run_eval.load_golden())


def test_evaluation_credentials_fail_fast_without_calling_any_provider(monkeypatch):
    monkeypatch.delenv("COHERE_API_KEY", raising=False)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)

    with pytest.raises(ValueError, match="COHERE_API_KEY, GEMINI_API_KEY"):
        run_eval.validate_credentials()


def test_evaluation_endpoint_explains_placeholder_dataset_without_starting_subprocess(tmp_path, monkeypatch):
    golden = tmp_path / "golden_dataset"
    golden.mkdir()
    (golden / "questions.json").write_text('[{"doc_id":"REPLACE_WITH_DOC_ID"}]')
    monkeypatch.setattr(evaluate_api, "_evaluation_dir", lambda: tmp_path)
    with pytest.raises(HTTPException) as error:
        import asyncio

        asyncio.run(evaluate_api.evaluate())

    assert error.value.status_code == 409
    assert "placeholders" in error.value.detail


def test_same_named_pdf_with_different_text_is_not_a_match(monkeypatch):
    import hashlib
    from types import SimpleNamespace
    import qdrant_client

    class Client:
        def __init__(self, **kwargs):
            pass

        def close(self):
            pass

        def scroll(self, **kwargs):
            return [SimpleNamespace(payload={"chunk_id": f"p{i}-c0", "text": str(i)})
                    for i in range(1, 4)], None

    monkeypatch.setattr(qdrant_client, "QdrantClient", Client)
    docs = [{"filename": "Alpine Lakes.pdf", "status": "complete", "n_chunks": 3, "id": "abc"}]
    assert evaluate_api.find_sample(docs) is None
    monkeypatch.setattr(evaluate_api, "_sample_hashes", {
        f"p{i}-c0": hashlib.sha256(str(i).encode()).hexdigest() for i in range(1, 4)
    })
    assert evaluate_api.find_sample(docs) == "abc"


def test_evaluation_aggregation_keeps_scores_grouped_without_inventing_values():
    report = run_eval.aggregate([
        {
            "language": "es",
            "document_type": "paper",
            "scores": {
                "faithfulness": 0.8,
                "answer_relevancy": 0.7,
                "context_precision": None,
                "context_recall": 0.5,
            },
        }
    ])

    assert report["overall"]["faithfulness"] == 0.8
    assert report["overall"]["context_precision"] is None
    assert report["by_language"]["es"]["context_recall"] == 0.5
    assert report["by_document_type"]["paper"]["answer_relevancy"] == 0.7
