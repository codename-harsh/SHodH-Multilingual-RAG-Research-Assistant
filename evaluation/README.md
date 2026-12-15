# ANVYRITH Evaluation

The two-question sample in `golden_dataset/questions.json` covers English and Hindi. Select **AI answers**, then **Try sample PDF** and wait for indexing with default chunk settings. The runner resolves `sample:alpine-lakes` against all three indexed text hashes, so renaming an unrelated file cannot make it the reference document.

Each entry requires:

- `id`: stable identifier
- `question`: user question
- `language`: expected query language
- `doc_id`: UUID of an ingested document or the bundled sample identifier
- `expected_answer`: reference answer
- `relevant_chunk_ids`: gold evidence chunk IDs

To run the included smoke test with the configured providers, use the following command from the repository root. Each run uses provider quota and creates query history.

```bash
docker compose exec backend python -m evaluation.run_eval
```

The runner calls the live `/query` endpoint and writes:

- `evaluation/reports/latest.json`
- `evaluation/reports/latest.html`

Reports live inside the container. Missing judge values are recorded as null and excluded from averages. RAGAS uses retrieved passages and reference answers. The separate per-row citation recall measures how many expected chunk IDs were cited. For a larger benchmark, complete the 15-row template and save it as `questions.json` before rebuilding the backend.
