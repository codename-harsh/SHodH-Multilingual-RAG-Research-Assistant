import re
from collections import Counter


_CITATION = re.compile(r"\[\s*page\s+(\d+)\s*,\s*chunk\s+([^\]]+)\]", re.IGNORECASE)


def remove_unverified_citations(answer: str, chunks: list[dict]) -> str:
    """Remove inline page/chunk references absent from the supplied context."""
    counts = Counter((int(chunk["page"]), str(chunk["chunk_id"])) for chunk in chunks)

    def keep_if_verified(match: re.Match[str]) -> str:
        page = int(match.group(1))
        chunk_id = match.group(2).strip()
        return match.group(0) if counts[page, chunk_id] == 1 else ""

    return _CITATION.sub(keep_if_verified, answer)


def verified_citations(answer: str, context: list[dict]) -> list[dict]:
    """Return unique, unambiguous evidence in first mention order."""
    index = {}
    for chunk in context:
        key = (chunk["page"], chunk["chunk_id"])
        index[key] = None if key in index else chunk
    citations = []
    for match in _CITATION.finditer(answer):
        key = (int(match[1]), match[2].strip())
        chunk = index.pop(key, None)
        if chunk:
            citations.append({"page": key[0], "chunk_id": key[1], "text_snippet": chunk["text"]})
    return citations
