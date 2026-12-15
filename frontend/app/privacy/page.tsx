import Link from "next/link";
import type { Metadata } from "next";
import styles from "./privacy.module.css";

export const metadata: Metadata = {
  title: "Privacy policy · ANVYRITH",
  description:
    "What stays on your device, what syncs, and how to manage your research data.",
};

export default function Privacy() {
  return (
    <article className={styles.policy}>
      <header>
        <p>ANVYRITH / Updated 15 December 2026</p>
        <h1>Privacy policy</h1>
        <p>
          Where your research goes depends on whether you sign in and which
          tools you use. Please keep sensitive or confidential material out of
          this public demo.
        </p>
      </header>
      <section>
        <h2>Guest workspace</h2>
        <p>
          Your documents, extracted text, editor drafts, notes and recent
          history stay in this browser’s IndexedDB. Clearing site data removes
          them. Preferences and session choices use browser storage. Other
          people using this browser profile can open the same guest library.
        </p>
      </section>
      <section>
        <h2>Google sign-in and cloud storage</h2>
        <p>
          Supabase Auth receives your Google account identifier, email and basic
          profile, which may include your name and photo. We use these details
          to sign you in and associate your workspace with your account. We do
          not request access to Gmail or Drive. We do not sell Google user data,
          use it for advertising or send your Google profile to AI models.
        </p>
        <p>
          Sign-in uses secure, HTTP-only cookies. Signed-in workspaces store
          files, extracted text, projects, annotations, drafts, reading lists,
          preferences and up to 60 recent research turns in Supabase. The guest
          library remains separate unless you choose to copy it. Choosing local
          inference still syncs signed-in workspace data.
        </p>
      </section>
      <section>
        <h2>AI and other services</h2>
        <p>
          When you allow online analysis, ANVYRITH processes your question,
          selected excerpts, relevant history, included notes and any requested
          page image through Vercel. Guest requests use Google Gemini, including
          text embeddings where applicable. Personal requests go through
          OpenRouter to the selected model providers. A page image can contain
          everything visible on that page. These providers may retain or process
          inputs under their own policies.
        </p>
        <p>
          OpenRouter authorization is separate from Google sign-in. We store
          your OpenRouter credential encrypted on the server to check access and
          run your requests. You can use text search and editing without online
          AI. Optional local models process text through your installed browser
          model or local Ollama service.
        </p>
        <p>
          Web search is optional. Only the search terms you review and approve
          go to Parallel and, if needed, Exa through Vercel. Check the suggested wording for sensitive
          names and details. With AI enabled, the model also receives web
          excerpts. Search terms and cited excerpts stay in your conversation
          history. Opening a source visits that external site.
        </p>
        <p>
          Paper discovery sends search terms to the selected catalogue. URL
          imports contact the requested site. Dictation and speech may use your
          browser’s providers. An optional shared research index, where
          configured, shares uploads, extracted passages and query logs with its
          operator and uses Cohere and Gemini.
        </p>
        <p>
          Vercel and Supabase may process network and diagnostic information
          such as IP addresses, timestamps and request paths for hosting,
          reliability and abuse prevention.
        </p>
      </section>
      <section>
        <h2>Deletion and contact</h2>
        <p>
          Remove individual documents from your library. Account data stays
          until you remove it or delete your account. In Workspace &amp; AI,
          choose Disconnect OpenRouter to remove the saved credential. Revoke
          the issued key in{" "}
          <a href="https://openrouter.ai/settings/keys">OpenRouter settings</a>{" "}
          as well.
        </p>
        <p>
          Delete account removes your active cloud workspace and sign-in record.
          Copies in backups or provider logs may persist under provider
          retention policies. Local copies and downloaded exports remain under
          your control. You can also remove access in{" "}
          <a href="https://myaccount.google.com/connections">
            Google Account connections
          </a>
          .
        </p>
        <p>
          For data requests, contact the support address on the ANVYRITH Google
          consent screen. Please do not send files, passwords or API keys.
        </p>
      </section>
      <Link href="/">← Return to ANVYRITH</Link>
    </article>
  );
}
