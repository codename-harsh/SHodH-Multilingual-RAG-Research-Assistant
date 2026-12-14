# Public demo deployment: Vercel + Render

For the free browser demo, deploy only the Next.js project with root directory `frontend`. Leave the API URL unset. Try the bundled PDF and open its citations. The instructions below are for optional hosted AI with paid infrastructure.

ANVYRITH runs as separate services. Vercel hosts the Next.js interface. Render hosts FastAPI, the Celery worker, PostgreSQL, and Redis-compatible Key Value. Qdrant Cloud stores vectors, and an S3-compatible bucket stores PDFs shared between the API and worker.

This is a controlled demo deployment. `SHODH_API_KEY` is a shared access gate, not user accounts or tenant isolation. Do not upload private documents. A public multi-user launch still needs real authentication, per-user document ownership, rate limiting, and operational monitoring.

## 1. Rotate the provider credentials

The Cohere and Gemini keys previously pasted into the chat should be revoked in their provider consoles. Create replacement keys there and enter them only in Render's secret prompts. Never commit them or put them in `NEXT_PUBLIC_*` variables.

## 2. Push the reviewed deployment branch to GitHub

From PowerShell at the repository root:

```powershell
git status --short
git add .env.example README.md render.yaml docs/deployment-vercel-render.md `
  backend/Dockerfile backend/app backend/tests/test_config.py backend/tests/test_upload_storage.py `
  backend/poetry.lock backend/pyproject.toml backend/entrypoint.sh `
  docker-compose.yml frontend/app/chat/page.tsx frontend/.dockerignore
git commit -m "Prepare ANVYRITH for hosted deployment"
git push -u origin codex/shodh-audit
```

Open a pull request from `codex/shodh-audit` into `main` and merge it after CI passes. The Render Blueprint and Vercel project must use the merged `main` branch.

## 3. Create the Vercel project

1. In Vercel, import `codename-harsh/SHodH-Multilingual-RAG-Research-Assistant` from GitHub.
2. Set **Root Directory** to `frontend`; leave the Next.js framework preset and build command at their detected defaults.
3. Add these Production environment variables:

   - `NEXT_PUBLIC_API_URL`: leave unset until you have a stable HTTPS server.
   - `NEXT_PUBLIC_REQUIRE_API_KEY`: `true`.

4. Deploy once and copy the assigned `*.vercel.app` production URL. Browser search works independently while the API is being configured.

## 4. Create external data services

1. Create a Qdrant Cloud cluster in the closest practical region. Copy its HTTPS cluster URL and database API key.
2. Create a private S3-compatible bucket for uploaded PDFs. Backblaze B2 is a simple option when Cloudflare R2 billing setup is unavailable; its signup does not require a credit card and its first 10 GB of storage is free. Create a bucket such as `shodh-uploads`, then create a standard application key restricted to that bucket with read/write access and `listAllBucketNames` enabled for S3 SDK compatibility. Save the bucket name, key ID, application key, S3 endpoint, and region. For B2, the endpoint is `https://s3.<region>.backblazeb2.com`, and `S3_REGION` must match the region in that endpoint (for example, `us-west-004`). Keep the bucket private. For Cloudflare R2, use its S3 endpoint and set region to `auto`.

## 5. Create Render services from the Blueprint

1. In Render, choose **New → Blueprint** and select this repository's merged `main` branch.
2. Review the `render.yaml` resources: PostgreSQL, private Key Value, API web service, and Celery worker. These managed services have paid compute/storage charges; select the sizes shown in the Blueprint or larger if required by workload.
3. When prompted, enter the rotated Cohere and Gemini keys; Qdrant URL and key; the new ANVYRITH shared demo key; the Vercel production origin for `CORS_ORIGINS` (for example `https://your-project.vercel.app`); and the bucket name, endpoint, region, access key, and secret key. Enter the same storage settings for the API and worker.
4. Let the API and worker deploy. The API startup runs Alembic migrations. Wait until the API health check is green.
5. Copy the actual public API URL from the Render API service dashboard. Verify `https://<actual-api-host>/health` returns `{"status":"ok",...}` and `/ready` returns HTTP 200 with all three checks `ok`.

## 6. Connect Vercel to the API

In Vercel Project → Settings → Environment Variables, replace `NEXT_PUBLIC_API_URL` with the actual Render API URL (no trailing slash). Keep `NEXT_PUBLIC_REQUIRE_API_KEY=true`, then redeploy Production so the API URL is compiled into the frontend.

Open the Vercel site, enter the shared demo key, upload a small PDF, wait for ingestion to complete, then ask a question and verify citations. Do not share the demo key publicly; everyone with that key shares the same document corpus.

## Local validation commands

Run these from the repository root in PowerShell after deployment:

```powershell
Invoke-RestMethod https://<actual-api-host>/health
Invoke-RestMethod https://<actual-api-host>/ready
```

For the local stack, keep using `docker compose up -d` and `http://localhost:3000`.
