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

For guest AI, use a dedicated Gemini project without billing. Set ANVYRITH_GUEST_FREE=confirmed only after verifying that condition. Remove the flag before changing the billing tier. Store its key as ANVYRITH_GEMINI_API_KEY in the ignored root file .env.anvyrith. This file is optional. Keep it separate from the shared stack's .env. Use Docker Compose 2.24+ for optional env files. Recreate the frontend after changing this file.

```powershell
docker compose up -d --force-recreate --no-deps frontend
Invoke-RestMethod http://localhost:3000/api/study
```

The route reports configuration only. Test provider access by running the [sample](demo-script.md). To run only the personal workspace, use Node 22.18+ in frontend with npm ci and npm run dev. Next.js outside Docker reads frontend/.env.local for the same private variable.

## Public setup

1. Import the repository into Vercel as a Next.js project, root directory `frontend`. Use the default install and build commands. The prebuild step copies OCR resources from the locked dependencies.
2. Set ANVYRITH_GEMINI_API_KEY as a **Production** secret only. Leave NEXT_PUBLIC_API_URL unset for a standalone studio. Do not import a Docker .env file. The guest models are fixed. Verify the project has no billing and add ANVYRITH_GUEST_FREE=confirmed to Production only. This is operator attestation. The application cannot detect later changes to Gemini billing.
3. Verify the project tier in Google AI Studio. Keep billing disabled for a free demo. Redeploy Production after changing environment variables. Add the desired production domain in project settings.
4. Open the public link in a separate browser profile. Run the sample script. Try a different document and confirm it is absent from the other profile. Confirm the on-device mode still finds text with the AI key removed in a separate local build.

## Processing and limits

- For guests, each browser profile and origin keeps a separate IndexedDB library. Original files stay there. Markdown, DOCX, PPTX and LaTeX exports download locally. For PDF choose Save as PDF in the print dialog. PDF edits produce a new downloaded file. Choose Index copy inside the editor to index inserted text, notes and the new page order. Annotations in downloaded PDFs are flattened visual overlays. They do not remove underlying text. The editor does not rewrite existing text runs or guarantee a smaller file. Keep originals and export valuable notes.
- Import one file at a time, up to 25 MB per file. Select up to four files via the source picker. PDFs retain page and chunk IDs. Scanned pages use English and Hindi OCR with a 25-page scan limit. Review errors against the PDF. DOCX, CSV and text references are logical sections. PPTX references are slide part numbers. HTTPS imports depend on permission from the source site's CORS policy.
- Studio sends a maximum of 32 candidate passages, the question and relevant prior context to the server. Subsequent AI chat turns can use the last AI exchange. Notes are opt-in. Visual analysis sends the selected page as a JPEG. For guests, the server uses Gemini embeddings for chat, verification and viva when available, with text selection as a fallback. Long documents are sampled. References are checked against the supplied evidence IDs. Readers should verify whether the passage actually supports the claim.
- The research review runs five separate stages on one model. Concept links show co-occurrence. Version comparisons show sentence differences. Flashcards use local keyword masking. Voice features depend on browser support and may use browser vendor services. Catalogue searches share queries with the selected provider. Direct OpenAlex retries may use the user's network. Save up to three searches to check the first ten results for unseen papers whenever Discover opens. Results may be cached for an hour. DOI links in the reader come from literal identifiers in the text. Provider quotas affect availability.
- The public API has same-origin checks, bounded inputs, per-instance rate limits and provider deadlines. Guests share the Gemini quota. These limits reset on cold starts and do not enforce a global budget. Before broad public use, add durable quotas, storage limits per user, retention rules and monitoring. The optional shared FastAPI key grants access to the entire shared index.
- Local search, notes, revision, page edits and file exports work without generative AI after assets load. Network outages can still prevent the site loading. If a provider times out, narrow the question, reduce sources or select On device.

## Account setup

1. Provision a Supabase Free project via Vercel Marketplace for Production only, or create a separate free Supabase project. For a Marketplace installation, keep its injected Supabase variables and add only the missing settings in step 3. Apply [the migration](../supabase/migrations/20261215_studio.sql) once using its SQL editor on a fresh project. It creates the private research bucket, user-owned records and a server-only table for encrypted OpenRouter credentials. Back up existing data before migrating. Roll back the application by removing the account configuration and reverting the release. Keep the tables and encryption key intact.
2. Create a Google OAuth web client. Register `https://<project-ref>.supabase.co/auth/v1/callback` as the redirect URI. Configure its client ID and secret under Supabase Authentication → Providers → Google. Use only approved origins. In Supabase URL Configuration set the site URL to the canonical HTTPS deployment and allow `https://anvyrith.vercel.app/api/account?action=signed` for this domain. Use a separate HTTPS development origin and project for staging.
3. In Vercel Production set `ANVYRITH_ORIGIN` to the exact canonical origin without trailing slash. Set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` (legacy alternative `SUPABASE_SERVICE_ROLE_KEY`) and `STUDIO_ENCRYPTION_KEY` as server variables. Generate the last one privately with `openssl rand -hex 32`. Store it securely with backups. Changing it requires re-encryption or reconnection. Never use a public prefix. Redeploy. Missing configuration hides sign-in.
4. In Workspace & AI choose Continue with Google. The first connection redirects to [OpenRouter PKCE](https://openrouter.ai/docs/guides/overview/auth/oauth). The HTTPS callback uses `/api/account/openrouter`. Leave the Google callback unchanged. Google grants identity only. Declining OpenRouter leaves local tools available. Disconnect deletes the encrypted copy in the workspace. Revoke the key on OpenRouter too. Account deletion removes cloud files and the Supabase user, leaving guest browser data untouched.
5. Test in two separate browser profiles with distinct accounts and one additional device. Import a non-sensitive sample, add a note, save an edited draft and reopen it on the second device with the same account. Verify the other account sees none of it. Check disconnect, provider refusal, expired session and deletion using disposable test accounts. Confirm RLS in the Supabase dashboard before inviting users.

Cloud records load on open. Writes are serialized per record in each tab. Concurrent device edits are last-write-wins. Up to 60 history entries are stored together. Records over 3 MB cannot sync. Guest import copies documents, notes, editor drafts, reading lists, alerts and recent history without deleting browser originals. Failed multipart file transfers may leave partial uploads. Account deletion clears the folder.

## Model and editor checks

- The shared guest route streams Gemini text and checks source numbers at completion. OpenRouter uses a live free-tier check, zero pricing on listed fields, a free model suffix and [provider price caps](https://openrouter.ai/docs/guides/routing/provider-selection). It tries up to three eligible models for provider failures and stops on a rate limit. Personal requests never invoke guest embeddings or guest generation. Account cooldowns are instance-local. Free availability changes and cannot be guaranteed.
- In Research mode choose Local text models to check installed [browser models](https://developer.chrome.com/docs/ai/prompt-api) or [local Ollama](https://docs.ollama.com/faq). Use OLLAMA_NO_CLOUD=1 and OLLAMA_ORIGINS=https://anvyrith.vercel.app on the device running Ollama and restart it. Keep it on loopback. Browser permissions may block access. No models are downloaded automatically. Only opt in on a trusted device. Local text mode uses up to eight excerpts. Visual analysis needs connected AI. Model changes are manual between providers. No personal Gemini or Groq keys are accepted.
- Choose Explore Demo. Ask for a mind map, flashcards or quiz. These are deterministic source-based activities. Ask for a revision sheet, report or slides with AI. Edit and save the draft and check history. Press Ctrl+K to find passages. Use Edit PDF for overlays, page operations and undo. Page tools handles merging, rotation and extracting ranges. Check saved notes and citations after reopening.

## Web research in chat

Ask a document question, then choose **Check web**, type a follow-up such as “net se check karo”, or turn on **Web** for the next question. Review the proposed search terms. Include the organization, program and year. Only approved terms go to [Parallel](https://parallel.ai/mcp) and, if needed, [Exa](https://exa.ai/mcp) through `POST /api/web`. No search key or billing setup is needed. The demo applies per-instance limits of eight searches per IP and 24 total per minute. Both services have independent free limits. When neither can return usable excerpts, open the provided search links to check manually. The service searches indexed excerpts and cannot guarantee Reddit coverage.

The model sees selected document passages and up to six web excerpts. Web answers must include a valid web reference. Expand each source to check the wording and date. Forum reports are anecdotal. If synthesis fails, the studio keeps available links for inspection. In text search mode the same action retrieves sources without calling a model. Choose **Documents only** to skip a suggested lookup. Private names can appear in draft terms, so review them before sending.

## Sign-in recovery

The OpenRouter request cookie lasts 20 minutes to allow time for first-time sign-in. The callback checks the returned state and the signed-in workspace before exchanging a single-use code. Only the read-only eligibility check can retry. Check Vercel runtime logs for `OpenRouter link` and the failure category. Never copy a callback URL into a support request. If authorization succeeded at the provider but storage or verification failed, review unused ANVYRITH keys in OpenRouter settings.

If the Google account chooser was left open, return to the site and use **Continue with Google** again in the same tab. This creates a fresh request. Avoid reloading an old consent URL. If already signed in, use **Connect AI** → **Authorize OpenRouter** to retry just the AI connection. A new OpenRouter attempt replaces the previous one in that browser.

For a release check, open `/?error=invalid_request&error_code=bad_oauth_state` on the configured site. The sign-in dialog should explain the expiry, clear the error from the URL, and wait for a click. Reloading should leave the dialog closed. Test Google and OpenRouter authorization separately with a free account.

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
