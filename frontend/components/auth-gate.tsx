"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from "react";
import {
  Cloud,
  HardDrive,
  Check,
  X,
  ArrowUpRight,
  UserRound,
} from "lucide-react";
import { api, endpoint, keyName } from "@/lib/api";
import { localDocs, type Paper } from "@/lib/library";
import { scope, request } from "@/lib/store";
import { migrateGuest } from "@/lib/library";
import { Dialog } from "@/components/ui/dialog";

type Profile = {
  enabled: boolean;
  id: string;
  expired: boolean;
  connected: boolean;
};
type Workspace = {
  profile: Profile;
  cloud: boolean;
  ai: boolean;
  docs: Paper[];
  refresh: () => Promise<void>;
  settings: () => void;
  busy: boolean;
  setBusy: (value: boolean) => void;
  error: string;
  loading: boolean;
};
const Context = createContext<Workspace | null>(null);
export const useWorkspace = () => useContext(Context)!;

export function AuthGate({
  children,
  cloud,
  profile,
}: {
  children: React.ReactNode;
  profile: Profile;
  cloud: boolean;
}) {
  const [ai, setAI] = useState(false);
  const [docs, setDocs] = useState<Paper[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [host, setHost] = useState("");
  const [key, setKey] = useState("");
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [ready, setReady] = useState(false);
  const request = useRef(0);
  useEffect(() => {
    scope(profile.id);
    const notice = new URLSearchParams(location.search).get("account");
    if (notice) {
      setReason(
        notice === "link-failed"
          ? "Your library is available. OpenRouter did not connect. Retry or continue with local tools."
          : notice === "tier"
            ? "This OpenRouter account could not be verified for free access. Local tools are available."
            : "Authorization incomplete. Sign in or reconnect to retry.",
      );
      window.history.replaceState(null, "", location.pathname);
      setOpen(true);
    }
    if (profile.id || profile.expired) {
      setAI(false);
      setReady(true);
      if (profile.expired) setOpen(true);
      return;
    }
    setHost(endpoint());
    setAI(!!endpoint() && sessionStorage.getItem("shodh:mode") === endpoint());
    setReady(true);
  }, [profile.id, profile.expired, profile.connected]);
  const refresh = useCallback(async () => {
    const current = ++request.current;
    setError("");
    try {
      const rows = ai ? await api<Paper[]>("/documents") : await localDocs();
      if (current === request.current) setDocs(rows);
    } catch (e) {
      if (current === request.current) setError((e as Error).message);
    } finally {
      if (current === request.current) setLoading(false);
    }
  }, [ai]);
  useEffect(() => {
    if (ready) void refresh();
  }, [refresh, ready]);
  function change(next: boolean) {
    sessionStorage.setItem("shodh:mode", next ? host : "browser");
    if (!next) sessionStorage.removeItem(keyName());
    setKey("");
    setReason("");
    setOpen(false);
    if (next !== ai) {
      request.current++;
      window.history.replaceState(null, "", location.pathname);
      setDocs([]);
      setLoading(true);
      setAI(next);
    } else void refresh();
  }
  async function connect() {
    setPending(true);
    setReason("");
    try {
      const secret = key.trim() || sessionStorage.getItem(keyName());
      await api("/documents", {}, secret);
      if (secret) sessionStorage.setItem(keyName(), secret);
      change(true);
    } catch (e) {
      setReason((e as Error).message);
    } finally {
      setPending(false);
    }
  }
  const settings = () => {
    if (!busy) {
      setKey("");
      setReason("");
      setOpen(true);
    }
  };
  return (
    <Context.Provider
      value={{
        cloud,
        profile,
        ai,
        docs,
        loading,
        refresh,
        settings,
        busy,
        setBusy,
        error,
      }}
    >
      <div key={String(ai)}>
        {profile.expired ? (
          <button className="primary m-10" onClick={settings}>
            Session expired · Sign in
          </button>
        ) : profile.id && !ready ? (
          <p>Opening workspace…</p>
        ) : (
          children
        )}
      </div>
      <Dialog
        open={open}
        onClose={() => {
          if (!pending) setOpen(false);
        }}
        title="Workspace & AI"
      >
        {profile.enabled && (
          <section className="account-tools">
            <div className="account-heading">
              {profile.id ? (
                <Cloud aria-hidden />
              ) : (
                <UserRound aria-hidden />
              )}
              <div>
                <strong>
                  {profile.expired
                    ? "Sign in again"
                    : profile.id
                      ? "Cloud workspace"
                      : "Sync your research"}
                </strong>
                <p>
                  {profile.connected
                    ? "Personal AI connected through OpenRouter. Only verified free models are eligible."
                    : profile.id
                      ? "Your files sync across devices. Connect OpenRouter for personal AI or keep using local tools."
                      : "Google shares your email and basic profile to identify your workspace. OpenRouter asks separately for AI access."}
                </p>
              </div>
            </div>
            {(!profile.id
              ? ["google"]
              : profile.connected
                ? ["disconnect"]
                : ["connect"]
            ).map((action) => (
              <form
                key={action}
                method="post"
                action={"/api/account?action=" + action}
              >
                <button
                  className={
                    action === "disconnect" ? "chip" : "primary account-action"
                  }
                >
                  {action === "google"
                    ? "Continue with Google"
                    : action === "connect"
                      ? "Authorize OpenRouter"
                      : "Disconnect OpenRouter"}
                  {action !== "disconnect" && (
                    <ArrowUpRight size={16} aria-hidden />
                  )}
                </button>
              </form>
            ))}
            <small className="account-privacy">
              Your browser library stays separate.{" "}
              <a href="/privacy" target="_blank" rel="noopener noreferrer">
                Privacy policy ↗
              </a>
            </small>
            {profile.connected && <ModelPicker />}
            {profile.id && (
              <button
                className="chip"
                disabled={pending}
                onClick={async () => {
                  setPending(true);
                  try {
                    await migrateGuest();
                    await refresh();
                    setReason("Copied this browser’s documents and history.");
                  } catch {
                    setReason("Import incomplete. Check storage and retry.");
                  } finally {
                    setPending(false);
                  }
                }}
              >
                Copy guest library to cloud
              </button>
            )}
            {(profile.id || profile.expired) && (
              <form method="post" action="/api/account?action=logout">
                <button>Sign out</button>
              </form>
            )}
            {profile.id && (
              <details>
                <summary>Delete account</summary>
                <form method="post" action="/api/account?action=delete">
                  Delete cloud files, notes and account permanently. Type DELETE
                  to confirm.
                  <input name="confirm" pattern="DELETE" required />
                  <button>Delete permanently</button>
                </form>
              </details>
            )}
            {reason && <p role="status">{reason}</p>}
          </section>
        )}
        {!profile.id && !profile.expired && (
          <>
            <button
              className="mode-card"
              disabled={pending}
              onClick={() => change(false)}
            >
              <HardDrive />
              <span>
                <b>
                  {profile.enabled ? "Continue as guest" : "Personal workspace"}
                </b>
                <small>
                  Keep documents, notes and history in this browser. Choose
                  on-device search or send excerpts for AI analysis.
                </small>
              </span>
              {!ai && <Check />}
            </button>
            {host && (
              <form
                className="mode-card flex-col"
                onSubmit={(e) => {
                  e.preventDefault();
                  void connect();
                }}
              >
                <div className="flex gap-3">
                  <Cloud />
                  <span>
                    <b>Shared index · FastAPI</b>
                    <small>
                      Ask across languages with Gemini and Cohere. Files,
                      passages and questions go to the shared workspace and
                      providers.
                    </small>
                  </span>
                  {ai && <Check />}
                </div>
                <small className="break-all">{host}</small>
                <input
                  aria-label="ANVYRITH access key"
                  autoComplete="off"
                  type="password"
                  required={
                    process.env.NEXT_PUBLIC_REQUIRE_API_KEY === "true" && !ai
                  }
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                  placeholder="ANVYRITH access key, if required"
                />
                <button className="primary" disabled={pending}>
                  {pending ? "Connecting…" : ai ? "Reconnect" : "Connect to AI"}
                </button>
                {!profile.enabled && reason && (
                  <p role="alert" className="warning">
                    {reason}
                  </p>
                )}
              </form>
            )}
            {ai && (
              <button
                className="chip mt-4"
                disabled={pending}
                onClick={() => change(false)}
              >
                <X size={15} /> Disconnect AI
              </button>
            )}
          </>
        )}
      </Dialog>
    </Context.Provider>
  );
}

function ModelPicker() {
  const [models, list] = useState<string[]>([]);
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open)
          request("models")
            .then((r) => r.json())
            .then(list)
            .catch(() => list([]));
      }}
    >
      <summary>Free model preference</summary>
      <select
        aria-label="Model preference"
        value={
          typeof window !== "undefined" &&
          models.includes(sessionStorage.getItem("av-model") || "")
            ? sessionStorage.getItem("av-model") || ""
            : ""
        }
        onChange={(e) => {
          sessionStorage.setItem("av-model", e.target.value);
          list([...models]);
        }}
      >
        <option value="">Automatic</option>
        {models.map((m) => (
          <option key={m}>{m}</option>
        ))}
      </select>
    </details>
  );
}
