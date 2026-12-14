import asyncio
import re
import time
from collections.abc import Callable
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from langdetect import DetectorFactory, detect
from langdetect.lang_detect_exception import LangDetectException
from sqlalchemy.ext.asyncio import AsyncSession

from app.pipeline.llm.citations import remove_unverified_citations, verified_citations
from app.core.auth import require_api_key
from app.api.dependencies import (
    get_chunk_reranker,
    get_gemini_generator,
    get_hybrid_retriever,
    get_query_embedder,
)
from app.db.session import get_db
from app.models.query_log import QueryLog
from app.schemas.query import QueryRequest, QueryResponse

DetectorFactory.seed = 0


def question_language(question: str) -> str | None:
    # Short questions with uncommon nouns can confuse the statistical detector.
    if re.match(r"^\s*(why|what|which|where|when|how|who|summari[sz]e|explain)\b", question, re.I):
        return "en"
    try:
        return detect(question)
    except LangDetectException:
        return None

router = APIRouter(dependencies=[Depends(require_api_key)], tags=["query"])


@router.post("/query", response_model=QueryResponse)
async def query(
    payload: QueryRequest,
    db: AsyncSession = Depends(get_db),
    embedder: Any = Depends(get_query_embedder),
    retriever: Any = Depends(get_hybrid_retriever),
    generator: Any = Depends(get_gemini_generator),
    rerank_chunks: Callable = Depends(get_chunk_reranker),
):
    started = time.perf_counter()
    detected_language = question_language(payload.question)
    try:
        dense = await asyncio.to_thread(embedder.embed, payload.question)
        retrieved = await asyncio.to_thread(
            retriever.retrieve, dense, payload.question, payload.doc_id, payload.language, 20,
        )
        final_chunks = await asyncio.to_thread(
            rerank_chunks, payload.question, retrieved, 4, language=detected_language,
        )
    except Exception as exc:
        raise HTTPException(503, "Search is unavailable. Check the index and embedding service.") from exc
    if not final_chunks:
        raise HTTPException(404, "No indexed passages found for this search.")
    context = [
        {"page": chunk.page, "chunk_id": chunk.chunk_id, "text": chunk.text}
        for chunk in final_chunks
    ]
    try:
        answer = await asyncio.to_thread(generator.generate, payload.question, context, detected_language)
    except Exception as exc:
        raise HTTPException(503, "Gemini could not answer. Please retry in a moment.") from exc
    answer = remove_unverified_citations(answer, context).strip()
    if not answer:
        raise HTTPException(502, "No verified answer was returned. Try rephrasing your question.")
    ranks = {(c.doc_id, c.chunk_id): i for i, c in enumerate(final_chunks)}
    latency_ms = round((time.perf_counter() - started) * 1000, 2)

    db.add(QueryLog(
        question=payload.question,
        doc_id=payload.doc_id,
        detected_language=detected_language,
        retrieved_chunks=[{"page": c.page, "chunk_id": c.chunk_id, "doc_id": str(c.doc_id),
                           "text": c.text, "score": c.score,
                           "context_rank": ranks.get((c.doc_id, c.chunk_id))} for c in retrieved],
        final_answer=answer,
        latency_ms=latency_ms,
    ))
    await db.commit()

    return QueryResponse(
        answer=answer,
        citations=verified_citations(answer, context),
        model=generator.model,
        latency_ms=latency_ms,
        detected_language=detected_language,
        retrieved_context=context,
    )
