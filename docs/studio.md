# ANVYRITH personal studio

[Open the demo](https://anvyrith.vercel.app/). Use public samples. The optional Docker services are independent of this deployment.

## Local setup

Run in a normal PowerShell window at the repository root with Docker Desktop running.

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
docker compose config --quiet
docker compose up -d --build --wait
docker compose ps
Start-Process http://localhost:3000
```

For personal AI, use a dedicated Gemini project. Store its key as ANVYRITH_GEMINI_API_KEY in the ignored root file .env.anvyrith. This file is optional. Keep it separate from the shared stack's .env. Use Docker Compose 2.24+ for optional env files. Recreate the frontend after changing this file.

```powershell
docker compose up -d --force-recreate --no-deps frontend
Invoke-RestMethod http://localhost:3000/api/study
```

The route reports configuration only. Test provider access by running the [sample](demo-script.md). To run only the personal workspace, use Node 22.18+ in frontend with npm ci and npm run dev. Next.js outside Docker reads frontend/.env.local for the same private variable.

## Public setup

1. Import the repository into Vercel as a Next.js project, root directory `frontend`. Use the default install and build commands. The prebuild step copies OCR resources from the locked dependencies.
2. Set ANVYRITH_GEMINI_API_KEY as a **Production** secret only. Leave NEXT_PUBLIC_API_URL unset for a standalone studio. Do not import a Docker .env file. Optional model overrides and OpenAlex settings are listed in .env.example.
3. Verify the project tier in Google AI Studio. Keep billing disabled for a free demo. Redeploy Production after changing environment variables. Add the desired production domain in project settings.
4. Open the public link in a separate browser profile. Run the sample script. Try a different document and confirm it is absent from the other profile. Confirm the on-device mode still finds text with the AI key removed in a separate local build.

## Processing and limits

- Each browser profile and origin keeps a separate IndexedDB library. Original files stay there. Markdown, DOCX, PPTX and LaTeX exports download locally. For PDF choose Save as PDF in the print dialog. PDF edits produce a new downloaded file. Reimport it to index the revised edition. Keep originals and export valuable notes.
- Import one file at a time, up to 25 MB per file. Select up to four files via the source picker. PDFs retain page and chunk IDs. Scanned pages use English and Hindi OCR with a 25-page scan limit. Review errors against the PDF. DOCX, CSV and text references are logical sections. PPTX references are slide part numbers. HTTPS imports depend on permission from the source site's CORS policy.
- Studio sends a maximum of 32 candidate passages, the question and relevant prior context to the server. Subsequent AI chat turns can use the last AI exchange. Notes are opt-in. Visual analysis sends the selected page as a JPEG. The server uses Gemini embeddings for chat, verification and viva when available, with text selection as a fallback. Long documents are sampled. References are checked against the supplied evidence IDs. Readers should verify whether the passage actually supports the claim.
- The research review runs five separate stages on one model. Concept links show co-occurrence. Version comparisons show sentence differences. Flashcards use local keyword masking. Voice features depend on browser support and may use browser vendor services. Catalogue searches share queries with the selected provider. Direct OpenAlex retries may use the user's network. Save up to three searches to check the first ten results for unseen papers whenever Discover opens. Results may be cached for an hour. DOI links in the reader come from literal identifiers in the text. Provider quotas affect availability.
- The public API has same-origin checks, bounded inputs, per-instance rate limits and provider deadlines. All visitors share the provider quota. These limits reset on cold starts and do not enforce a global budget. There is no account-based access, cross-device sync, server-side personal file store or real-time collaboration. For public use at scale, add durable quotas, authentication, permissions and monitoring. The optional shared FastAPI key grants access to the entire shared index.
- Local search, notes, revision, page edits and file exports work without generative AI after assets load. Network outages can still prevent the site loading. If a provider times out, narrow the question, reduce sources or select On device.

## Checks

```powershell
Set-Location frontend
npm ci
npm test
npm run lint
npm run build
npx tsc --noEmit --incremental false
```

Run the shared backend tests separately using the main README. RAGAS applies to that pipeline. It does not measure the personal studio.
