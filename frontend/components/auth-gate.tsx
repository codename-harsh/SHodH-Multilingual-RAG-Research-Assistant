"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from "react";
import { Cloud, HardDrive, Check, X } from "lucide-react";
import { api, endpoint, keyName } from "@/lib/api";
import { localDocs, type Paper } from "@/lib/library";
import { Dialog } from "@/components/ui/dialog";

type Workspace = {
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
}: {
  children: React.ReactNode;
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
    setHost(endpoint());
    setAI(!!endpoint() && sessionStorage.getItem("shodh:mode") === endpoint());
    setReady(true);
  }, []);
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
      <div key={String(ai)}>{children}</div>
      <Dialog
        open={open}
        onClose={() => {
          if (!pending) setOpen(false);
        }}
        title="Research mode"
      >
        <button
          className="mode-card"
          disabled={pending}
          onClick={() => change(false)}
        >
          <HardDrive />
          <span>
            <b>Personal workspace</b>
            <small>
              Keep documents, notes and history in this browser. Choose
              on-device search or send excerpts for AI analysis.
            </small>
          </span>
          {!ai && <Check />}
        </button>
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
                Ask across languages with Gemini and Cohere. Files, passages and
                questions go to the shared workspace and providers.
              </small>
            </span>
            {ai && <Check />}
          </div>
          {host ? (
            <>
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
            </>
          ) : (
            <small>
              This deployment uses the personal workspace. Open a document to
              use its AI tools.
            </small>
          )}
          {reason && (
            <p role="alert" className="warning">
              {reason}
            </p>
          )}
        </form>
        {ai && (
          <button
            className="chip mt-4"
            disabled={pending}
            onClick={() => change(false)}
          >
            <X size={15} /> Disconnect AI
          </button>
        )}
      </Dialog>
    </Context.Provider>
  );
}
