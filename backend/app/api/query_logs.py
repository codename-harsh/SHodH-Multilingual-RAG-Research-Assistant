from fastapi import APIRouter, Depends, Query
from app.pipeline.llm.citations import remove_unverified_citations, verified_citations
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.core.auth import require_api_key
from app.models.query_log import QueryLog

router = APIRouter(dependencies=[Depends(require_api_key)], tags=["query history"])


@router.get("/query_logs")
async def query_logs(limit: int = Query(30, ge=1, le=100), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(QueryLog).order_by(QueryLog.created_at.desc()).limit(min(limit, 100)))
    logs = []
    for row in result.scalars():
        context = [c for c in row.retrieved_chunks if c.get("context_rank") is not None]
        answer = remove_unverified_citations(row.final_answer, context) if context else row.final_answer
        logs.append({
            "id": str(row.id),
            "question": row.question,
            "doc_id": str(row.doc_id) if row.doc_id else None,
            "detected_language": row.detected_language,
            "answer": answer,
            "citations": verified_citations(answer, context),
            "latency_ms": row.latency_ms,
            "created_at": row.created_at.isoformat(),
        })
    return logs
