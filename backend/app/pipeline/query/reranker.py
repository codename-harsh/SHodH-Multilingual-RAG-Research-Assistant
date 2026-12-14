from functools import lru_cache
from typing import Any

from app.pipeline.query.retriever import RetrievedChunk


@lru_cache(maxsize=1)
def _model() -> Any:
    from sentence_transformers import CrossEncoder

    return CrossEncoder("cross-encoder/ms-marco-MiniLM-L-6-v2", max_length=512)


def rerank(
    question: str,
    chunks: list[RetrievedChunk],
    limit: int = 4,
    *,
    model: Any | None = None,
    language: str | None = None,
) -> list[RetrievedChunk]:
    if not chunks:
        return []
    predictor = model if model is not None else _model()
    scores = predictor.predict([(question, chunk.text) for chunk in chunks])
    ranked = sorted(zip(chunks, scores, strict=True), key=lambda item: float(item[1]), reverse=True)
    # The English MS MARCO model can discard a cross-language match entirely.
    # Reserve one slot for the multilingual hybrid leader, then use the model.
    if language and language != "en" and limit > 0:
        others = [chunk for chunk, _ in ranked if chunk is not chunks[0]]
        return [chunks[0], *others[:limit - 1]]
    return [chunk for chunk, _ in ranked[:limit]]
