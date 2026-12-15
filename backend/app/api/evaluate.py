import asyncio
from contextlib import closing
import hashlib
import json
import logging
import os
from pathlib import Path
import sys
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException

from app.core.auth import require_api_key
from app.core.config import get_settings

router = APIRouter(dependencies=[Depends(require_api_key)], tags=["evaluation"])
logger = logging.getLogger(__name__)
_running = asyncio.Lock()
_sample_hashes = {
    "p1-c0": "c1365da92eb1f3eb9be6b48a5ac3748ec3e446689eee75853cda22187361e547",
    "p2-c0": "706ec7b66f519ab3792315016766b2fcb1ecfc1e4c4eb3ec6e3ecdb2d7c3d3b1",
    "p3-c0": "ac34880da8db44199b7c420aef5dbafeb36d09dd9f9506e0e5c956330ada8381",
}
# Previously indexed copies of the original field guide.
_legacy_sample_hashes = {
    "p1-c0": "e55ce87fef54a7d0ec2a188037940c86b7ce544eea0d871eb556c4706c249598",
    "p2-c0": "c4bbef01abd5dd4f0d627d268fe202b76ba45a4e4e1e89ab0a3986e54b023d3e",
    "p3-c0": "efc474975630c12e3635625b919708002563725d8aad0bab0705a53b91d2b9e5",
}


def find_sample(documents: list[dict]) -> str | None:
    from qdrant_client import QdrantClient, models

    candidates = [doc["id"] for doc in documents if doc["filename"] == "Alpine Lakes.pdf"
                  and doc["status"] == "complete" and doc["n_chunks"] == 3]
    if not candidates:
        return None
    settings = get_settings()
    with closing(QdrantClient(url=settings.qdrant_url, api_key=settings.qdrant_api_key or None, timeout=5)) as client:
        for doc_id in candidates:
            points, _ = client.scroll(
                collection_name=settings.qdrant_collection,
                scroll_filter=models.Filter(must=[
                    models.FieldCondition(key="doc_id", match=models.MatchValue(value=doc_id))
                ]), limit=4, with_payload=True, with_vectors=False,
            )
            hashes = {p.payload["chunk_id"]: hashlib.sha256(p.payload["text"].encode()).hexdigest()
                      for p in points}
            if len(points) == 3 and hashes in (_sample_hashes, _legacy_sample_hashes):
                return doc_id
    return None


def _evaluation_dir() -> Path:
    for parent in Path(__file__).resolve().parents:
        candidate = parent / "evaluation"
        if (candidate / "run_eval.py").is_file():
            return candidate
    raise HTTPException(status_code=503, detail="Evaluation files are not installed")


def _validate_evaluation_inputs(evaluation_dir: Path) -> list[dict]:
    golden_path = evaluation_dir / "golden_dataset" / "questions.json"
    try:
        entries = json.loads(golden_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=503, detail="Golden evaluation dataset is unavailable or invalid") from exc
    if not isinstance(entries, list) or not entries:
        raise HTTPException(status_code=409, detail="Golden evaluation dataset is empty")
    if any("REPLACE_WITH" in json.dumps(entry).upper() for entry in entries):
        raise HTTPException(
            status_code=409,
            detail="Golden dataset still contains placeholders; add real document IDs, answers, and chunk IDs first",
        )
    settings = get_settings()
    missing = [name for name, value in (
        ("COHERE_API_KEY", settings.cohere_api_key),
        ("GEMINI_API_KEY", settings.gemini_api_key),
    ) if not value]
    if missing:
        raise HTTPException(
            status_code=503,
            detail=f"Evaluation requires configured provider credentials: {', '.join(missing)}",
        )
    return entries


@router.post("/evaluate")
async def evaluate():
    if _running.locked():
        raise HTTPException(409, "An evaluation is already running.")
    async with _running:
        return await _run()


async def _run():
    evaluation_dir = _evaluation_dir()
    entries = _validate_evaluation_inputs(evaluation_dir)
    settings = get_settings()
    environment = os.environ.copy()
    if any(entry.get("doc_id") == "sample:alpine-lakes" for entry in entries):
        from app.api.documents import list_documents
        from app.db.session import SessionLocal

        async with SessionLocal() as db:
            documents = await list_documents(db)
        doc_id = await asyncio.to_thread(find_sample, documents)
        if not doc_id:
            raise HTTPException(409, "In the shared index, open Try sample PDF and wait for indexing, then run evaluation again.")
        environment["ANVYRITH_SAMPLE_ID"] = str(UUID(doc_id))
    environment.update({
        "COHERE_API_KEY": settings.cohere_api_key,
        "GEMINI_API_KEY": settings.gemini_api_key,
        "ANVYRITH_API_KEY": settings.anvyrith_api_key,
        "ANVYRITH_API_URL": settings.anvyrith_api_url,
        "GEMINI_EVAL_MODEL": settings.gemini_eval_model,
        "GEMINI_EVAL_EMBED_MODEL": settings.gemini_eval_embed_model,
    })
    try:
        proc = await asyncio.create_subprocess_exec(
            sys.executable, str(evaluation_dir / "run_eval.py"),
            cwd=str(evaluation_dir.parent),
            env=environment,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        try:
            _, stderr = await asyncio.wait_for(proc.communicate(), timeout=900)
        except TimeoutError as exc:
            proc.kill()
            await proc.communicate()
            raise HTTPException(status_code=504, detail="Evaluation timed out after 15 minutes") from exc
        if proc.returncode != 0:
            logger.error("Evaluation process failed with exit code %s", proc.returncode)
            raise HTTPException(status_code=502, detail="Evaluation failed; inspect backend logs for details")
        report = evaluation_dir / "reports" / "latest.json"
        return json.loads(report.read_text(encoding="utf-8"))
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Could not run evaluation")
        raise HTTPException(status_code=500, detail="Could not run evaluation; inspect backend logs") from exc
