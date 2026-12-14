# Shodh

> **Evidence-first multilingual RAG.**

Shodh is a production-minded research assistant for asking grounded questions over multilingual documents. It combines page-aware ingestion, multilingual dense embeddings, BM25 sparse retrieval, hybrid score fusion, local cross-encoder reranking, citation-constrained generation, and RAGAS evaluation.

## Try the workspace

Open **Try sample PDF** and select **Why are some lakes turquoise?** Click the page marker to read the source. History restores individual questions, answers and their saved evidence.

- **Browser search** runs PDF.js and keyword search in the browser. The result is a selection of verbatim excerpts. Files and up to 60 recent answers are stored in IndexedDB for that origin and browser profile. Clearing site data removes them. Text PDFs up to 25 MB are supported. Scans need OCR first.
- **AI answers** connects to the shared FastAPI workspace. Select the mode, enter the Shodh access key if configured and click **Connect to AI**. Select or upload a PDF in that workspace. Browser files are never sent automatically. The original file is discarded after ingestion, while extracted text, vectors and query logs persist. Queries are independent, without conversational memory.

For a standalone Vercel demo use the `frontend` root with no provider secrets or API URL. Browser search and history work without Docker or a tunnel. For remote AI, configure a stable HTTPS `NEXT_PUBLIC_API_URL` and allow the exact site origin on FastAPI. Placeholder and temporary Quick Tunnel addresses are ignored. Rebuild after changing the URL.

## Architecture

```mermaid
flowchart LR
    User --> Next[Next.js 15]
    Next --> API[FastAPI]
    API --> Ingest[/ingest/]
    API --> Query[/query/]
    Ingest --> Redis[(Redis)]
    Redis --> Worker[Celery Worker]
    Worker --> PDF[PyMuPDF]
    Worker --> Split[512-token / 128-overlap splitter]
    Worker --> Cohere[Cohere multilingual embeddings]
    Worker --> Qdrant[(Qdrant)]
    Query --> Cohere
    Query --> Qdrant
    Qdrant --> Fuse[Dense + BM25 fusion]
    Fuse --> Rerank[Cross-Encoder]
    Rerank --> Gemini[Gemini]
    API --> PG[(PostgreSQL)]
    Eval[Evaluation / RAGAS] --> API
```

## Stack

| Layer | Technology |
|---|---|
| API | FastAPI, Python 3.11 |
| Async jobs | Celery + Redis |
| Relational data | PostgreSQL + SQLAlchemy + Alembic |
| Vector search | Qdrant |
| Dense embeddings | Cohere `embed-multilingual-v3.0` |
| Sparse retrieval | Qdrant BM25 / FastEmbed |
| Reranking | `cross-encoder/ms-marco-MiniLM-L-6-v2` |
| Generation | Gemini, configurable model |
| PDF parsing | PyMuPDF |
| Chunking | LangChain recursive splitter + token counting |
| Evaluation | RAGAS |
| Frontend | Next.js 15, React 19, Tailwind, shadcn-style primitives |
| Browser library | PDF.js and IndexedDB |
| CI | GitHub Actions + GHCR |

## Local setup

Requirements: Docker Desktop / Docker Engine with the Compose plugin, plus enough memory for the API and worker images. The first image build downloads the Python and Node dependencies.

```bash
cp .env.example .env
```

The sample PostgreSQL password is only for a private local development stack. Provider keys are optional for starting the services. The application will report a clear configuration error if you try a provider-backed feature without its key.

Optional backend API-key gate:

```dotenv
SHODH_API_KEY=your_local_key
```

The connection form validates access against the backend and keeps the key in session storage for the specific endpoint. Disconnect to clear it. `NEXT_PUBLIC_REQUIRE_API_KEY=true` makes the field mandatory in the form. The server independently enforces `SHODH_API_KEY`. Never put the secret in a `NEXT_PUBLIC_*` variable.

Start the stack:

```bash
docker compose up --build
```

Then:

```bash
curl http://localhost:8000/health
curl http://localhost:8000/ready
```

`/health` verifies the API process. `/ready` verifies PostgreSQL, Redis, and Qdrant connectivity.

Open `http://localhost:3000` for the application.

The local stack starts without provider keys. AI ingestion requires `COHERE_API_KEY`. Grounded queries need both `COHERE_API_KEY` and `GEMINI_API_KEY`. The first query downloads the local Cross-Encoder model and needs access to the model host. Index the sample PDF in AI mode before running the included evaluation.

For PowerShell, create the environment file with `Copy-Item .env.example .env`; on macOS/Linux use `cp .env.example .env`. In both cases the intended startup command is `docker compose up --build` from the repository root.

## Services

| Service | Port | Purpose |
|---|---:|---|
| frontend | 3000 | Research UI |
| backend | 8000 | FastAPI API |
| worker | — | Celery ingestion worker |
| qdrant | 6333 | Dense + sparse vector store |
| postgres | 5432 | Metadata and query traces |
| redis | 6379 | Celery broker/result backend |

The worker is intentionally a separate service. The original five-service shape becomes six runtime containers once asynchronous ingestion is implemented. Combining the API and Celery worker would make local development simpler but production isolation worse.

## API

### `GET /health`

Returns `200` when the API process is alive.

### `POST /ingest`

Multipart upload of a PDF. Returns a job ID immediately.

```json
{
  "job_id": "...",
  "doc_id": "...",
  "status": "queued"
}
```

### `GET /ingest/{job_id}`

Returns the ingestion state and chunk count.

### `GET /documents`

Lists indexed documents.

### `DELETE /documents/{doc_id}`

Deletes document metadata and its Qdrant points.

### `POST /query`

```json
{
  "question": "What is the main finding?",
  "doc_id": "...",
  "language": "en"
}
```

The language filter is optional. The response includes the generated answer, page/chunk citations, detected language, latency, and the retrieved context trace used by evaluation.

### `GET /query_logs`

Returns recent query history.

### `POST /evaluate`

Runs the golden-set evaluation and returns the latest JSON report.

## Ingestion details

- PDFs are parsed page by page.
- Chunks target 512 tokens with 128-token overlap.
- A chunk never crosses a page boundary.
- Cohere embeddings are batched in groups of 96.
- Qdrant stores named `dense` and `sparse` vectors.
- Payload includes `page`, `doc_id`, `chunk_id`, `text`, and detected `language`.

## Query details

The retrieval stage gets 20 dense and 20 BM25 candidates. Each score family is normalized independently, then combined as:

`fused = alpha * dense + (1 - alpha) * sparse`

The default `alpha` is 0.7. The local cross-encoder ranks up to 20 hybrid matches for four context slots. For detected non-English questions, the first slot preserves the top multilingual hybrid result because the English reranker can demote cross-language matches.

The generation prompt requires:

- context-only answers
- explicit `[page X, chunk Y]` citations
- an explicit statement when the answer is absent
- an answer in the same language as the question

## Evaluation

The two reference questions in `evaluation/golden_dataset/questions.json` exercise English and Hindi on the bundled Alpine Lakes PDF. This is a smoke test. For a broader benchmark, fill in `template.json` with reviewed answers and source IDs and replace `questions.json`.

In **AI answers**, click **Try sample PDF** once and wait for indexing. Choose **Evaluation** and **Run evaluation**, or use the following command with the local stack running. Both consume provider quota.

```bash
docker compose exec backend python -m evaluation.run_eval
```

Reports are written inside the backend container. Copy them out before recreating it with `docker compose cp backend:/app/evaluation/reports ./evaluation/`.

- `evaluation/reports/latest.json`
- `evaluation/reports/latest.html`

The paper in `docs/paper.md` deliberately does not invent scores. Populate its results table from the generated report after running the actual golden set.

## Tests

```bash
make test
```

The ingestion stage includes unit coverage for page boundaries, token limits, and chunk ID scoping. CI additionally builds the frontend and Docker images.

## Production readiness and deployment

The repository is **hackathon / portfolio / internal-demo ready** and is structured for production hardening. It is not an automatically deployed public SaaS yet because that requires your cloud accounts, managed database/vector/Redis instances, provider secrets, domain, and deployment credentials.

Before an external production launch, use managed PostgreSQL, Redis and Qdrant, object storage for uploads, TLS, secret management, rate limiting, centralized logs/metrics, backups, and a real identity provider. The current API-key gate is suitable for a controlled demo, not multi-tenant authentication.

The deployment workflow is designed around:

1. Python tests.
2. Frontend production build.
3. Docker image builds.
4. GHCR publication.
5. A configurable hosted-platform deployment hook.

### Local deployment

```bash
cp .env.example .env
docker compose up --build -d
docker compose ps
curl http://localhost:8000/health
curl http://localhost:8000/ready
```

Open `http://localhost:3000`. For AI mode set Cohere and Gemini credentials in the root `.env` and run `docker compose up -d backend worker`. The first AI request may take longer while models download. The model caches persist in Docker volumes.

### Public demo: Vercel + Render

The checked-in `render.yaml` describes a Render API, Celery worker, PostgreSQL database, and private Redis-compatible Key Value service. Qdrant Cloud and S3-compatible object storage are external managed services: configure their URLs and credentials in the Render environment group. PDFs use the bucket in hosted mode so the API and worker can run on separate machines. Local Docker Compose continues to use its shared local volume.

Deploy the frontend separately on Vercel by importing this GitHub repository and setting **Root Directory** to `frontend`. Configure `NEXT_PUBLIC_API_URL` with the public Render API URL and `NEXT_PUBLIC_REQUIRE_API_KEY=true` before the production build. Configure the matching API key only on the backend as `SHODH_API_KEY`, and include the Vercel production origin in Render's `CORS_ORIGINS`.

This shared API key is only a controlled-demo gate. It is not user authentication or tenant isolation. Do not put private documents or sensitive data in a public demo. A public multi-user launch still needs real user authentication, per-user document access control, rate limits, backups, and monitoring. The example resource sizes are starting points, not a claim of tested autoscaling capacity. Do not expose PostgreSQL, Redis, or Qdrant to the public internet.

The Render Blueprint asks for provider secrets during setup; keep these in provider dashboards, never in Git or `NEXT_PUBLIC_*` variables. Vercel deploys only the Next.js frontend. The API and worker remain separate long-running services.

See [`docs/deployment-vercel-render.md`](docs/deployment-vercel-render.md) for the ordered setup steps and PowerShell commands.

## Documentation

- `docs/architecture.md` — component and data-flow explanation
- `docs/paper.md` — research paper draft
- `docs/demo-script.md` — two-minute product demo
- `evaluation/README.md` — golden dataset instructions

## License

MIT. See `LICENSE`.
