"use client";
import { locationLabel } from "@/lib/research";
import { Palette, Quiz, Tabs, Artifact } from "./tools";
import {
  chapterNumber,
  chapters,
  requestedChapter,
  chapterSequence,
  intent,
  selectChapter,
  studyFollowUp,
  rephraseFollowUp,
} from "@/lib/intent";
import {
  community,
  publicLink,
  suggestSearch,
  webIntent,
  type WebSource,
} from "@/lib/web-search";
import { loadPDF, paint } from "@/lib/imports";
import { useState, useEffect, useMemo, useRef } from "react";
import { get, set } from "@/lib/store";
import {
  ArrowUp,
  Globe2,
  ArrowLeft,
  Mic,
  Volume2,
  FileText,
  ChevronRight,
  PanelLeft,
  BookOpen,
  Network,
  StickyNote,
  Layers,
  MessagesSquare,
  Check,
  Download,
  X,
  Sparkles,
  Search,
  Box,
  GitCompare,
  Table2,
  LoaderCircle,
  ClipboardPlus,
  FolderOpen,
} from "lucide-react";
import { toast } from "sonner";
import { useWorkspace } from "./auth-gate";
import { Answer } from "./desk";
import {
  readPaper,
  logEntry,
  updateLogs,
  type Paper,
  type LocalPaper,
  type Passage,
  type Entry,
} from "@/lib/library";
import { Reader, type Clip } from "./reader";
import {
  shortlist,
  contextRows,
  refersBack,
  chapterEvidence,
  readingGuide,
  mapProse,
  excerpt,
  spread,
  type Job,
  type Evidence,
  stages,
} from "@/lib/research";
import { search } from "@/lib/search";
import { download } from "@/lib/outputs";
import { Revision, MapView, Compare, Numbers } from "./study-tools";
import { Dialog } from "./ui/dialog";

const choices = [
  ["chat", "Chat", MessagesSquare],
  ["summary", "Summary", FileText],
  ["revision", "Revision chart", Layers],
  ["quiz", "Quiz", Check],
  ["notes", "Notes", StickyNote],
  ["map", "Concept map", Network],
  ["research", "Research", Sparkles],
  ["diff", "Versions", GitCompare],
  ["stats", "Statistics", Table2],
  ["export", "Export", Download],
] as const;
type Tab = (typeof choices)[number][0];
const tools: [Job, string][] = [
  ["quality", "Methods & evidence quality"],
  ["gaps", "Research gaps & blind spots"],
  ["compare", "Compare claims & contradictions"],
  ["verify", "Verify a claim"],
  ["hypothesis", "Hypotheses & controls"],
  ["review", "Literature review"],
  ["proposal", "Proposal & roadmap"],
  ["report", "Research report"],
  ["slides", "Presentation outline"],
  ["viva", "Viva practice"],
];
type Book = {
  notes: string;
  clips: Clip[];
  done: string[];
  quiz?: string[];
  project: string;
  others: string[];
};
const empty: Book = { notes: "", clips: [], done: [], project: "", others: [] };
type Props = {
  paper: Paper;
  initial: Entry[];
  start: string;
  exit: () => void;
};
type Recognition = {
  start: () => void;
  onresult: (event: { results: { transcript: string }[][] }) => void;
  onerror: () => void;
  onend: () => void;
  lang: string;
};
function speechAPI() {
  const w = window as typeof window & {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition;
}
function formatEntry(e: Entry) {
  return [
    e.question,
    e.answer,
    ...(e.citations || []).map(
      (c, i) =>
        "[S" +
        (i + 1) +
        "] " +
        (c.filename || "Source") +
        " · " +
        (c.web
          ? c.web.url
          : locationLabel(c.filename, true) +
            " " +
            c.page +
            " · " +
            c.chunk_id) +
        "\n" +
        c.text_snippet,
    ),
  ].join("\n\n");
}
export default function Studio({ paper, initial, start, exit }: Props) {
  const { cloud, profile, docs, busy, setBusy, refresh } = useWorkspace();
  const [source, setSource] = useState<LocalPaper>(),
    [error, setError] = useState(""),
    [status, setStatus] = useState("");
  const [tab, setTab] = useState<Tab>("chat"),
    [compact, collapse] = useState(false),
    [showReader, show] = useState(false);
  const [page, setPage] = useState(1),
    [focus, focusOn] = useState(""),
    [quote, focusQuote] = useState("");
  const [book, update] = useState<Book>(empty),
    [saved, setSaved] = useState(""),
    [drawer, toggle] = useState(false);
  const [turns, setTurns] = useState(initial),
    [question, ask] = useState(start),
    [mode, setMode] = useState(
      () => cloud && localStorage.getItem("anvyrith-mode") !== "local",
    );
  const [task, setTask] = useState<Job | "team">("chat"),
    [include, setInclude] = useState(false);
  const [listening, listen] = useState(false),
    [talking, talk] = useState(false);
  const [summaryLanguage, setSummaryLanguage] = useState("English");
  const [lang, setLang] = useState("en-IN"),
    [exportType, exportAs] = useState("notes");
  const [palette, commands] = useState(false),
    [wide, widen] = useState(false),
    [split, resize] = useState(51),
    [scope, setScope] = useState<number | undefined>(() =>
      chapterNumber(initial.at(-1)?.chapter || ""),
    ),
    [cards, cardView] = useState(false);
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        commands(true);
      }
      if (e.key === "Escape") widen(false);
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  const [otherSource, openOther] = useState<LocalPaper>();
  const [selection, attach] = useState<Evidence>();
  const composer = useRef<HTMLTextAreaElement>(null);
  function prepare(text: string, pin?: Evidence) {
    select("chat");
    toggleWeb(false);
    attach(pin);
    ask(text);
    requestAnimationFrame(() => composer.current?.focus());
  }
  const scroll = useRef<HTMLDivElement>(null);
  const docRef = useRef(paper.id);
  const revision = useRef(0);
  const latestBook = useRef(empty);
  const [conversation] = useState(
    () => initial[0]?.conversation || crypto.randomUUID(),
  );
  const ids = book.others.filter((id) => docs.some((d) => d.id === id));
  const current = otherSource || source;
  const active = turns.at(-1);
  const sections = useMemo(() => chapters(source?.passages ?? []), [source]);
  const section = sections.find((s) => s.num === scope);
  const study = useMemo(
    () =>
      section ? source?.passages.slice(section.start, section.end) : undefined,
    [source, section],
  );
  function chooseScope(num: number | undefined) {
    setScope(num);
    setError("");
    const start = sections.find((s) => s.num === num)?.start;
    if (start !== undefined && source) {
      openOther(undefined);
      go(source.passages[start].page);
    }
  }
  function change(patch: Partial<Book>) {
    const next = { ...latestBook.current, ...patch };
    latestBook.current = next;
    const currentRevision = ++revision.current;
    update(next);
    setSaved("Saving…");
    set("anvyrith:" + paper.id, next)
      .then(() => {
        if (revision.current === currentRevision)
          setSaved(profile.id ? "Saved in cloud" : "Saved on device");
      })
      .catch(() => {
        if (revision.current === currentRevision) {
          setSaved("Not saved");
          toast.error(
            "Could not save changes. Retry in Notes or export a copy.",
          );
        }
      });
  }
  useEffect(() => {
    let stop = false;
    Promise.all([readPaper(paper.id), get<Book>("anvyrith:" + paper.id)])
      .then(([p, b]) => {
        if (stop) return;
        if (!p) throw Error("Document removed from this browser.");
        latestBook.current = b || empty;
        update(latestBook.current);
        setSource(p);
        let lastPage = p.passages[0].page;
        try {
          const saved = Number(
            localStorage.getItem(
              "av-position:" + (profile.id || "guest") + ":" + paper.id,
            ),
          );
          if (
            Number.isInteger(saved) &&
            saved > 0 &&
            saved <= (p.pages || p.passages.at(-1)?.page || 1)
          )
            lastPage = saved;
        } catch {
          /* Browser storage is optional. */
        }
        setPage(lastPage);
      })
      .catch((e) => setError(e.message));
    return () => {
      stop = true;
      window.speechSynthesis?.cancel();
    };
  }, [paper.id, profile.id]);
  useEffect(() => {
    if (!source || otherSource || source.id !== paper.id) return;
    try {
      localStorage.setItem(
        "av-position:" + (profile.id || "guest") + ":" + paper.id,
        String(page),
      );
    } catch {
      /* Keep reading if browser storage is blocked. */
    }
  }, [source, otherSource, profile.id, paper.id, page]);
  useEffect(() => {
    if (initial.length) {
      setTurns(initial);
      setScope(chapterNumber(initial.at(-1)?.chapter || ""));
    }
  }, [initial]);
  useEffect(() => {
    if (tab === "chat" && turns.length)
      scroll.current
        ?.querySelectorAll("article")
        .item(turns.length - 1)
        ?.scrollIntoView({ block: "nearest" });
  }, [turns, tab]);
  function select(t: Tab) {
    cardView(false);
    setTab(t);
    show(false);
    setError("");
    if (t === "chat") setTask("chat");
  }
  function go(n: number) {
    setPage(n);
    focusOn("");
    focusQuote("");
  }
  async function jump(c: Passage, excerpt = "") {
    const target = c.doc_id || paper.id;
    const p = target === paper.id ? source : await readPaper(target);
    if (!p) {
      toast.error("Source has been removed.");
      return;
    }
    openOther(target === paper.id ? undefined : p);
    setPage(c.page);
    focusOn(c.chunk_id);
    focusQuote(excerpt);
    show(true);
  }
  function add(s: string) {
    change({ notes: [book.notes, s].filter(Boolean).join("\n\n") });
    toast.success("Added to notes");
  }
  function speak(s: string) {
    if (!window.speechSynthesis) {
      toast.error("Speech synthesis is unavailable.");
      return;
    }
    window.speechSynthesis.cancel();
    if (talking) {
      talk(false);
      return;
    }
    const u = new SpeechSynthesisUtterance(s.replace(/\[.*?\]/g, ""));
    u.lang = /[\u0900-\u097f]/.test(s) ? "hi-IN" : lang;
    u.onend = u.onerror = () => talk(false);
    talk(true);
    window.speechSynthesis.speak(u);
  }
  function dictate() {
    const Recognition = speechAPI();
    if (!Recognition) {
      toast.error("Dictation requires browser speech recognition.");
      return;
    }
    const rec = new Recognition();
    rec.lang = lang;
    rec.onresult = (e) =>
      ask((v) => (v + " " + e.results[0][0].transcript).trim());
    rec.onerror = () => {
      listen(false);
      toast.error("Voice input unavailable. Check microphone access.");
    };
    rec.onend = () => listen(false);
    try {
      listen(true);
      rec.start();
    } catch {
      listen(false);
      toast.error("Could not start dictation.");
    }
  }
  const [engine, pickEngine] = useState(""),
    [picker, pick] = useState(false),
    [localOptions, list] = useState<string[]>([]),
    [checking, check] = useState("");
  function choose(name: string) {
    setMode(!!name);
    pickEngine(name === "cloud" ? "" : name);
    pick(false);
    localStorage.setItem("anvyrith-mode", name === "cloud" ? "ai" : "local");
  }
  const [consent, pendingRequest] = useState<null | (() => void)>(null);
  const [stream, preview] = useState("");
  const [fallback, setFallback] = useState<{
    job: "topics" | "lesson" | "chat" | "summary";
    q: string;
  }>();
  const [webDraft, editWeb] = useState<{ question: string; query: string }>();
  const [webMode, toggleWeb] = useState(false);
  const [manualQuery, manualSearch] = useState("");
  const [unanswered, remember] = useState("");
  function reviewSearch(q: string) {
    const prior = unanswered || active?.webQuery || active?.question;
    editWeb({
      question: q,
      query:
        (active?.question === q && active?.webQuery) ||
        suggestSearch(
          paper.filename,
          source?.passages[0]?.text_snippet || "",
          q,
          prior,
        ),
    });
  }
  async function run(
    job: Job | "team",
    q: string,
    image?: string,
    visual?: Passage,
    webQuery?: string,
    documentOnly = false,
    localGuide = false,
    pin?: Evidence,
  ): Promise<void> {
    if (busy || !source) return;
    if (!q.trim()) {
      setError("Enter a question or claim first.");
      return;
    }
    if (
      job === "chat" &&
      !documentOnly &&
      !pin &&
      !webQuery &&
      (webMode || webIntent(q))
    ) {
      reviewSearch(q);
      return;
    }
    let number = scope;
    if (
      !localGuide &&
      !pin &&
      !webQuery &&
      !visual &&
      ["chat", "lesson", "topics", "summary", "sheet"].includes(job)
    ) {
      try {
        number = requestedChapter(q, scope, sections);
      } catch (e) {
        setError((e as Error).message);
        return;
      }
      if (number !== undefined && !sections.some((s) => s.num === number)) {
        setError(
          "Chapter " +
            number +
            " was not found. Choose a detected chapter or ask about a topic.",
        );
        return;
      }
      if (number !== scope) chooseScope(number);
    }
    if (job === "chat" && !webQuery && !pin && !localGuide) {
      const kind = intent(q);
      if (
        kind === "cards" ||
        kind === "map" ||
        kind === "quiz" ||
        kind === "revision"
      ) {
        select(kind === "cards" ? "revision" : kind);
        cardView(kind === "cards");
        ask("");
        return;
      }
      if (kind === "compare" && !ids.length) {
        toggle(true);
        return;
      }
      if (
        kind === "visual" &&
        current?.filename.toLowerCase().endsWith(".pdf")
      ) {
        if (!mode) {
          setError("Enable AI for diagram analysis.");
          return;
        }
        try {
          const pdf = await loadPDF(await current.file.arrayBuffer());
          try {
            const canvas = document.createElement("canvas");
            await paint(await pdf.getPage(page), canvas, 1200);
            return void run(
              "visual",
              q,
              canvas.toDataURL("image/jpeg", 0.75).split(",")[1],
              {
                page,
                chunk_id: "image-" + page,
                text_snippet: "Page image " + page,
              },
            );
          } finally {
            await pdf.destroy();
          }
        } catch {
          setError("Could not read this page.");
          return;
        }
      }
      if (kind !== "visual") job = kind;
      if (job === "chat" && active?.study && studyFollowUp(q)) job = "lesson";
      if (
        job === "chat" &&
        active?.artifact &&
        /^(modify|edit|revise|change|shorten|expand|regenerate|make it|add |remove |translate)/i.test(
          q,
        )
      )
        job = active.artifact as Job;
    }
    const teaching = job === "lesson" || job === "topics";
    if (!mode && !teaching && !["summary", "chat"].includes(job)) {
      setError(
        "This request needs AI. Local flashcards, quizzes and maps remain available.",
      );
      return;
    }
    if (engine && image) {
      setError("Switch to connected AI for image analysis.");
      return;
    }
    if (
      mode &&
      !localGuide &&
      !engine &&
      !sessionStorage.getItem("av-consent:" + (profile.id || "guest"))
    ) {
      pendingRequest(() => () => {
        sessionStorage.setItem("av-consent:" + (profile.id || "guest"), "yes");
        void run(
          job,
          q,
          image,
          visual,
          webQuery,
          documentOnly,
          localGuide,
          pin,
        );
      });
      return;
    }
    setBusy(true);
    setFallback(undefined);
    manualSearch("");
    setError("");
    setStatus(webQuery ? "Searching the web…" : "Selecting passages…");
    setTab("chat");
    show(false);
    try {
      if (pin && pin.doc_id !== source.id && !ids.includes(pin.doc_id))
        throw Error("Reopen the selected document to ask about it.");
      const files = pin
        ? [pin.doc_id === source.id ? source : await readPaper(pin.doc_id)]
        : visual
          ? [current!]
          : [source, ...(await Promise.all(ids.map(readPaper)))];
      if (files.some((f) => !f))
        throw Error("A selected source is missing. Check your library.");
      const chapter =
        !visual &&
        !pin &&
        !webQuery &&
        number !== undefined &&
        (teaching || ["summary", "sheet", "chat"].includes(job))
          ? "Chapter " + number
          : undefined;
      const scopedQuestion = chapter
        ? (
            chapter +
            " only. " +
            (chapterSequence(q)
              ? "Teach this chapter now and wait before moving on. "
              : "") +
            q
          ).slice(0, 4000)
        : q;
      const all = (files as LocalPaper[]).flatMap((f) =>
        (visual
          ? [visual]
          : chapter
            ? selectChapter(chapter, f.passages)
            : f.passages
        ).map((p) => ({
          ...p,
          filename: f.filename,
          doc_id: f.id,
        })),
      );
      if (!all.length)
        throw Error(
          "No matching chapter heading. Try the topic name or the whole document.",
        );
      let web: Evidence[] = [];
      let searchProvider = "";
      if (webQuery) {
        const r = await fetch("/api/web", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-workspace": profile.id || "guest",
            "x-search-consent": "yes",
          },
          body: JSON.stringify({ query: webQuery }),
          signal: AbortSignal.timeout(28000),
        });
        const data = await r.json().catch(() => null);
        if (!r.ok || !data?.results?.length)
          throw Error(data?.detail || "No web sources available. Try again.");
        searchProvider = data.provider;
        web = (data.results as WebSource[]).map((item, i) => ({
          doc_id: paper.id,
          filename: item.title,
          chunk_id: "web-" + i,
          page: 0,
          text_snippet: item.snippet,
          web: { url: item.url, date: item.date },
        }));
      }
      const excerptMode = (!mode || localGuide) && !image;
      const rephrasing = job === "chat" && rephraseFollowUp(q);
      const priorRows =
        active &&
        active.conversation === conversation &&
        !active.webQuery &&
        !webQuery &&
        !visual &&
        !pin &&
        (job === "chat" || teaching) &&
        chapterNumber(active.chapter || "") === chapterNumber(chapter || "") &&
        (rephrasing || refersBack(q) || studyFollowUp(q))
          ? contextRows(
              all,
              active.citations || [],
              engine ? 4 : 6,
              !rephrasing,
            )
          : [];
      let answer = "",
        citations: Evidence[] = [],
        model = "";
      if (excerptMode && web.length) {
        citations = web;
        model = "Web search · " + searchProvider;
        answer =
          "Open the sources below to check the original text. Switch to AI for a synthesis.";
      } else if (excerptMode && (job === "lesson" || job === "topics")) {
        ({ answer, citations } = readingGuide(all, job));
        model =
          (chapter ? chapter + " · " : "") +
          "On device · PDF extracts and recall · No AI";
      } else if (excerptMode) {
        if (
          priorRows.length &&
          /^(?:show (?:me )?(?:the )?context|nearby passages|more context|surrounding text)[.?! ]*$/i.test(
            q.trim(),
          )
        ) {
          citations = priorRows.slice(0, 3);
          answer = citations
            .map((p, i) => p.text_snippet + " [S" + (i + 1) + "]")
            .join("\n\n");
        } else if (job === "summary") {
          const tips = spread(
            all.filter((p) => p.doc_id === source.id),
            8,
          );
          citations = tips.map((p) => ({
            ...p,
            filename: source.filename,
            doc_id: source.id,
          }));
          answer = tips
            .map((p, i) => excerpt(p) + " [S" + (i + 1) + "]")
            .join("\n\n");
        } else {
          for (const file of files) {
            const found = search(
              all.filter((p) => p.doc_id === file!.id),
              q,
            );
            if (!found.citations.length) continue;
            const offset = citations.length;
            answer +=
              (answer ? "\n\n" : "") +
              found.answer.replace(
                /\[page (\d+), chunk ([^\]]+)\]/g,
                (_, p, id) =>
                  "[S" +
                  (offset +
                    1 +
                    found.citations.findIndex(
                      (x) => x.page === Number(p) && x.chunk_id === id,
                    )) +
                  "]",
              );
            citations.push(...(found.citations as Evidence[]));
          }
          if (!answer)
            answer = "No matching text. Try another term or switch to AI.";
        }
        model = "On device · selected excerpts";
      } else {
        let candidates =
          chapter && teaching
            ? chapterEvidence(all, q, engine ? 8 : 16)
            : shortlist(
                all,
                webQuery || q,
                !["chat", "verify", "viva", "lesson"].includes(job),
              );
        if (engine)
          candidates = (files as LocalPaper[]).flatMap((f) =>
            candidates
              .filter((c) => c.doc_id === f.id)
              .slice(0, Math.floor(8 / files.length)),
          );
        if (pin) {
          const adjacent = contextRows(all, [pin], 3);
          if (!adjacent[0]?.text_snippet.includes(pin.text_snippet))
            throw Error("The selection has changed. Select it again.");
          candidates = [
            pin,
            ...adjacent.filter((p) => p.text_snippet !== pin.text_snippet),
          ];
        } else if (rephrasing && priorRows.length) {
          candidates = priorRows;
        } else if (priorRows.length) {
          candidates = [...new Set([...priorRows, ...candidates])].slice(
            0,
            engine ? 8 : 10,
          );
        }
        if (web.length)
          candidates = [...web, ...candidates.slice(0, engine ? 3 : 8)];
        const sources = candidates.map((p) => {
          const host = p.web && publicLink(p.web.url)?.hostname;
          return {
            text: host
              ? [
                  community(host) ? "Community post" : "Web excerpt",
                  host,
                  p.web?.date,
                  p.filename,
                  p.text_snippet,
                ]
                  .filter(Boolean)
                  .join(" · ")
                  .slice(0, 1250)
              : p.text_snippet,
            doc: p.web ? 0 : files.findIndex((f) => f!.id === p.doc_id),
          };
        });
        const pipeline = job === "team" ? stages : [job];
        let prior = include ? book.notes.slice(-1200) : "";
        if (pin)
          prior +=
            "\nThe reader selected the text numbered [S1]. Focus on that selection, using neighboring passages for context. Cite [S1] when referring to the selection.";
        if (
          !pin &&
          (job === "chat" || teaching) &&
          active?.model?.match(/gemini|OpenRouter|Browser AI|Ollama/) &&
          active.conversation === conversation &&
          (webQuery ||
            chapterNumber(active.chapter || "") ===
              chapterNumber(chapter || ""))
        ) {
          prior +=
            "\nPrevious question and answer for resolving follow-ups only: " +
            active.question.slice(-400) +
            "\n" +
            (webQuery
              ? ""
              : teaching
                ? active.answer.replace(/\[S\d+\]/g, "").slice(0, 3600)
                : active.answer.replace(/\[S\d+\]/g, "").slice(-1500));
        }
        if (
          job === "viva" &&
          active?.model?.match(/gemini|OpenRouter|Browser AI|Ollama/) &&
          task === "viva" &&
          q !== "Begin a viva on the document."
        )
          prior += "\nPrevious question: " + active.answer.slice(-1300);
        if (active?.artifact && active.artifact === job)
          prior +=
            "\nDraft to revise (check against sources): " +
            (active.draft || active.answer)
              .replace(/\[S\d+\]/g, "")
              .slice(0, 3800);
        const steps: string[] = [];
        if (webQuery)
          prior +=
            "\nApproved search terms: " +
            webQuery +
            "\nEarlier question: " +
            (unanswered || active?.question || "").slice(-400);
        try {
          for (const [i, stage] of pipeline.entries()) {
            setStatus(
              (web.length
                ? "Checking " +
                  web.length +
                  " web sources against your documents"
                : pipeline.length > 1
                  ? i + 1 + " / 5 · " + stage
                  : "Reading " + sources.length + " passages") + "…",
            );
            let data;
            if (engine) {
              const { deviceAnswer } = await import("@/lib/device");
              data = await deviceAnswer(
                engine,
                stage,
                scopedQuestion,
                sources,
                prior,
                web.length,
              );
            } else {
              const res = await fetch("/api/study", {
                method: "POST",
                headers: {
                  Accept: web.length
                    ? "application/json"
                    : "application/x-ndjson",
                  "Content-Type": "application/json",
                  "x-ai-consent": "yes",
                  "x-workspace": profile.id || "guest",
                  "x-model": profile.id
                    ? sessionStorage.getItem("av-model") || ""
                    : "",
                },
                body: JSON.stringify({
                  sources,
                  webCount: web.length,
                  question: webQuery
                    ? (q + "\nWeb search: " + webQuery).slice(0, 4000)
                    : scopedQuestion,
                  prior: prior.slice(-5400),
                  job: stage,
                  image,
                }),
                signal: AbortSignal.timeout(
                  teaching && profile.id ? 110000 : 52000,
                ),
              });
              if (
                res.body &&
                res.headers.get("content-type")?.includes("ndjson")
              ) {
                const { lines } = await import("@/lib/stream");
                for await (const line of lines(res.body)) {
                  const frame = JSON.parse(line);
                  if (frame.preview) preview(frame.preview);
                  else data = frame;
                }
                preview("");
              } else data = await res.json().catch(() => null);
              if (!res.ok || !data?.answer)
                throw Error(
                  data?.detail ||
                    "AI unavailable. Choose On device to continue.",
                );
            }
            steps.push(
              (pipeline.length > 1 ? "**" + stage.toUpperCase() + "**\n" : "") +
                data.answer,
            );
            prior += "\n" + stage + "\n" + data.answer.slice(0, 1250);
            model =
              (chapter ? chapter + " · " : "") +
              data.model +
              " · " +
              (web.length
                ? searchProvider + " + documents"
                : data.method +
                  " · " +
                  sources.length +
                  "/" +
                  all.length +
                  " passages");
          }
          const used: number[] = [];
          answer = mapProse(steps.reverse().join("\n\n"), (part) =>
            part.replace(/\[S(\d+)\]/g, (_, i) => {
              if (!candidates[+i - 1]) return "";
              if (!used.includes(+i)) used.push(+i);
              return "[S" + (used.indexOf(+i) + 1) + "]";
            }),
          );
          citations = used.map((i) => candidates[i - 1]);
          if (web.length && !citations.some((c) => c?.web))
            throw Error("No cited web evidence");
        } catch (err) {
          if (!web.length) throw err;
          answer =
            "I couldn’t verify an AI answer from the web results. Review these sources directly or refine your search.";
          citations = web;
          model = "Web search · " + searchProvider + " · no synthesis";
        }
      }
      const entry: Entry = {
        study: job === "lesson" || job === "topics" ? job : undefined,
        chapter,
        id: crypto.randomUUID(),
        doc_id: docRef.current,
        conversation,
        webQuery,
        artifact: [
          "sheet",
          "compare",
          "report",
          "review",
          "slides",
          "summary",
          "proposal",
        ].includes(job)
          ? job
          : undefined,
        question: pin
          ? q +
            " · “" +
            pin.text_snippet.slice(0, 100) +
            (pin.text_snippet.length > 100 ? "…" : "") +
            "”"
          : q,
        answer,
        citations,
        model,
        created_at: new Date().toISOString(),
      };
      setTurns((old) => [...old, entry]);
      attach(undefined);
      remember("");
      toggleWeb(false);
      ask("");
      setTask(job === "viva" ? "viva" : "chat");
      await logEntry(entry).catch(() => toast.error("Could not save history."));
    } catch (e) {
      if (
        (job === "lesson" ||
          job === "topics" ||
          job === "chat" ||
          job === "summary") &&
        !pin &&
        !image &&
        !localGuide &&
        mode &&
        !webQuery
      ) {
        setFallback({ job, q });
      }
      if (job === "chat" && !webQuery) remember(q);
      if (webQuery) manualSearch(webQuery);
      setError(
        (e as Error).name === "TimeoutError"
          ? "Request timed out. Try a smaller selection or use On device."
          : (e as Error).message,
      );
    } finally {
      preview("");
      setStatus("");
      setBusy(false);
    }
  }
  if (!source || !current)
    return (
      <div className="empty">
        {error || <span className="skeleton-av">Loading your document…</span>}
        <button className="chip" onClick={exit}>
          Back
        </button>
      </div>
    );
  const notes = [
    book.notes,
    ...book.clips.map(
      (c) =>
        "“" +
        c.quote +
        "” · " +
        locationLabel(paper.filename, true) +
        " " +
        c.page +
        "\n" +
        c.comment,
    ),
  ]
    .filter(Boolean)
    .join("\n\n");
  const output =
    exportType === "notes"
      ? notes
      : exportType === "answer" && active
        ? formatEntry(active)
        : turns.map(formatEntry).join("\n\n");
  const summary = () =>
    void run(
      "summary",
      "Summarize the main ideas, details and limitations in " +
        summaryLanguage +
        ".",
    );
  const shared = ids.length + 1;
  return (
    <section
      style={{ "--split": split + "%" } as React.CSSProperties}
      className={
        "studio glass" +
        (wide ? " fullscreen-av" : "") +
        (compact ? " compact" : "") +
        (showReader ? " inspect" : "")
      }
    >
      <div className="bar topbar">
        <button aria-label="Close document" onClick={exit} disabled={busy}>
          <ArrowLeft />
        </button>
        <div className="truncate flex-1">
          <b>{paper.filename}</b>
          <small className="truncate">
            {book.project || "Personal workspace"} · {source.passages.length}{" "}
            passages
          </small>
        </div>
        <button
          title="Find text or commands (Ctrl K)"
          aria-label="Find text or commands"
          onClick={() => commands(true)}
        >
          <Search />
        </button>
        <button
          title="Toggle full screen"
          aria-label="Toggle full screen"
          aria-pressed={wide}
          onClick={() => widen(!wide)}
        >
          ⛶
        </button>
        <button className="chip" onClick={() => toggle(true)} disabled={busy}>
          <FolderOpen />
          {shared} source{shared > 1 ? "s" : ""}
        </button>
        <button
          className="chip"
          onClick={() => {
            pick(true);
          }}
          disabled={busy}
          aria-label="Switch research mode"
          aria-pressed={mode}
        >
          {mode ? <Sparkles /> : <Search />}
          {mode ? (engine ? "Local AI" : "AI") : "On device"}
        </button>
      </div>
      <Tabs docs={docs} id={paper.id} active={active} busy={busy} />
      {palette && (
        <Palette
          open
          close={() => commands(false)}
          go={jump}
          rows={source.passages}
          actions={[
            ...choices
              .filter(([k]) => k !== "stats" || /\.csv$/i.test(paper.filename))
              .map(([k, n]): [string, () => void] => [n, () => select(k)]),
            ["Switch full screen", () => widen(!wide)],
            ["Choose sources", () => toggle(true)],
          ]}
        />
      )}
      <div className="mobiletabs">
        <button onClick={() => show(true)} aria-pressed={showReader}>
          Reader
        </button>
        <button aria-pressed={!showReader} onClick={() => show(false)}>
          Workspace
        </button>
      </div>
      <div className="studio-grid">
        <aside>
          <button
            aria-label="Collapse tools"
            aria-pressed={compact}
            onClick={() => collapse(!compact)}
          >
            <PanelLeft />
            <span>Studio</span>
          </button>
          {choices
            .filter(([t]) => t !== "stats" || /\.csv$/i.test(paper.filename))
            .map(([t, label, Icon]) => (
              <button
                disabled={busy}
                title={label}
                aria-label={label}
                key={t}
                aria-pressed={tab === t}
                onClick={() => select(t)}
              >
                <Icon />
                <span>{label}</span>
              </button>
            ))}
        </aside>
        <div className="source-pane">
          {otherSource && (
            <button
              className="bar truncate"
              onClick={() => {
                openOther(undefined);
                go(source.passages[0].page);
              }}
            >
              <ArrowLeft />
              Back · Reading {otherSource.filename}
            </button>
          )}
          <Reader
            key={current.id}
            paper={current}
            page={page}
            go={go}
            focus={focus}
            quote={quote}
            generative={mode}
            discuss={(clip) => {
              if (!mode) {
                prepare(clip.quote.slice(0, 4000));
                return;
              }
              prepare(
                "Explain the selected passage in simple terms. Why does it matter?",
                {
                  filename: current.filename,
                  doc_id: current.id,
                  chunk_id: clip.chunk,
                  page: clip.page,
                  text_snippet: clip.quote.slice(0, 1250),
                },
              );
            }}
            clips={otherSource ? [] : book.clips}
            add={(c) => {
              if (otherSource) {
                toast.message("Open this source from Library to annotate it.");
                return;
              }
              if (
                book.clips.some(
                  (x) =>
                    c.chunk === x.chunk &&
                    c.start < x.start + x.quote.length &&
                    x.start < c.start + c.quote.length,
                )
              ) {
                toast.message("This overlaps an existing highlight.");
                return;
              }
              change({ clips: [c, ...book.clips] });
              select("notes");
            }}
            analyze={(img, p) =>
              void run(
                "visual",
                question ||
                  "Explain the chart, table, equations or diagram on this page.",
                img,
                p,
              )
            }
            busy={busy}
            cloud={mode && !engine}
          />
        </div>
        <div
          role="separator"
          tabIndex={0}
          className="divider-av"
          aria-label="Resize reader"
          aria-orientation="vertical"
          aria-valuenow={split}
          aria-valuemin={32}
          aria-valuemax={65}
          onKeyDown={(e) => {
            if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
              e.preventDefault();
              resize(
                Math.max(
                  32,
                  Math.min(65, split + (e.key === "ArrowRight" ? 2 : -2)),
                ),
              );
            }
          }}
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              const r = e.currentTarget.parentElement!.getBoundingClientRect(),
                left =
                  e.currentTarget.previousElementSibling!.getBoundingClientRect()
                    .left;
              resize(
                Math.round(
                  Math.max(
                    32,
                    Math.min(65, (100 * (e.clientX - left)) / (r.right - left)),
                  ),
                ),
              );
            }
          }}
        />
        <div className="work column">
          {!!sections.length &&
            ["chat", "summary", "revision", "quiz", "map"].includes(tab) && (
              <div className="study-scope">
                <select
                  aria-label="Study chapter"
                  disabled={busy}
                  value={section?.num ?? ""}
                  onChange={(e) =>
                    chooseScope(
                      e.target.value === ""
                        ? undefined
                        : Number(e.target.value),
                    )
                  }
                >
                  <option value="">Whole document</option>
                  {sections.map((s) => (
                    <option key={s.num} value={s.num}>
                      Chapter {s.num} · {locationLabel(source.filename, true)}{" "}
                      {source.passages[s.start].page}–
                      {source.passages[s.end - 1].page}
                    </option>
                  ))}
                </select>
                {tab === "chat" && (
                  <>
                    <button
                      disabled={busy}
                      onClick={() =>
                        run(
                          "lesson",
                          section
                            ? "Teach me Chapter " +
                                section.num +
                                " in detail with worked examples and practice questions."
                            : "Teach me chapter by chapter with examples and practice questions.",
                        )
                      }
                    >
                      {mode ? "Teach me" : "Reading guide"}
                    </button>
                    <button
                      disabled={busy}
                      onClick={() =>
                        run(
                          "topics",
                          "Find important topics" +
                            (section ? " in Chapter " + section.num : "") +
                            " and explain how to revise them.",
                        )
                      }
                    >
                      Important topics
                    </button>
                  </>
                )}
              </div>
            )}
          <div className="scroll content" ref={scroll}>
            {mode && (tab === "summary" || tab === "research") && (
              <small>
                {engine
                  ? "Text processing via " + engine + "."
                  : "AI shares selected excerpts with " +
                    (profile.id ? "OpenRouter" : "Gemini") +
                    "."}{" "}
                Avoid confidential documents.
              </small>
            )}
            {tab === "chat" && (
              <>
                {!turns.length && !busy && (
                  <>
                    <div className="kicker">Research studio</div>
                    <h1>
                      Where to <em>begin?</em>
                    </h1>
                    <p className="muted">
                      Ask about a passage or turn your reading into study
                      material.
                    </p>
                    <div className="launch">
                      {mode && (
                        <>
                          <button
                            onClick={() =>
                              run(
                                "lesson",
                                "Teach me this document step by step, with examples and practice questions.",
                              )
                            }
                          >
                            <BookOpen />
                            <span>Teach me this document</span>
                            <ChevronRight />
                          </button>
                          <button
                            onClick={() =>
                              run(
                                "topics",
                                "What are the important topics for revision? Explain each one and how to practise it.",
                              )
                            }
                          >
                            <Layers />
                            <span>Find important topics</span>
                            <ChevronRight />
                          </button>
                        </>
                      )}
                      <button onClick={summary}>
                        <FileText />
                        <span>Create a summary</span>
                        <ChevronRight />
                      </button>
                      <button onClick={() => select("revision")}>
                        <Layers />
                        <span>Create a revision chart</span>
                        <ChevronRight />
                      </button>
                      <button onClick={() => select("notes")}>
                        <StickyNote />
                        <span>Open notes</span>
                        <ChevronRight />
                      </button>
                    </div>
                    {paper.filename === "Alpine Lakes.pdf" && (
                      <div className="flex flex-wrap gap-2">
                        {[
                          "What is a thermocline?",
                          "Why are some lakes turquoise?",
                          "How do you measure clarity?",
                        ].map((s) => (
                          <button
                            className="chip"
                            key={s}
                            onClick={() => run("chat", s)}
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
                {turns.map((e) => (
                  <div key={e.id}>
                    {e.artifact && (
                      <Artifact
                        entry={{ ...e, answer: e.draft || e.answer }}
                        save={(text) => {
                          const next = { ...e, draft: text };
                          setTurns((old) =>
                            old.map((row) => (row.id === e.id ? next : row)),
                          );
                          void updateLogs((old) =>
                            (old || []).map((row) =>
                              row.id === e.id ? next : row,
                            ),
                          )
                            .then(() => toast.success("Draft saved"))
                            .catch(() => toast.error("Could not save draft"));
                        }}
                        regen={() => void run(e.artifact as Job, e.question)}
                      />
                    )}
                    <Answer
                      entry={e}
                      ai={
                        !!e.model?.match(/gemini|OpenRouter|Browser AI|Ollama/)
                      }
                      jump={(c) => {
                        const i = e.citations?.indexOf(c) ?? -1;
                        const part =
                          i < 0
                            ? ""
                            : e.answer
                                .split("[S" + (i + 1) + "]")[0]
                                .split(/\[S\d+\]/)
                                .at(-1)
                                ?.trim() || "";
                        void jump(
                          c,
                          part && c.text_snippet.includes(part)
                            ? part
                            : c.text_snippet,
                        );
                      }}
                    />
                    {e === active &&
                      !busy &&
                      !!e.citations?.some((c) => !c.web) &&
                      !e.webQuery &&
                      !question &&
                      !selection && (
                        <div
                          className="follow-prompts"
                          aria-label="Follow-up questions"
                        >
                          {(mode
                            ? [
                                [
                                  "Simplify",
                                  "Explain that in simpler terms, one idea at a time.",
                                ],
                                [
                                  "Worked example",
                                  "Give one worked example of the same concept using the cited sources.",
                                ],
                                [
                                  "Hinglish",
                                  "Pichla answer simple Hinglish mein samjhao, sirf usi topic par. Technical terms English mein rakho.",
                                ],
                              ]
                            : [["Nearby passages", "Show the context"]]
                          ).map(([label, prompt]) => (
                            <button key={label} onClick={() => prepare(prompt)}>
                              <Sparkles size={13} />
                              {label}
                            </button>
                          ))}
                        </div>
                      )}
                    <div className="bar">
                      <button onClick={() => add(formatEntry(e))}>
                        <ClipboardPlus />
                        Save to notes
                      </button>
                      <button onClick={() => speak(e.answer)}>
                        <Volume2 />
                        {talking ? "Stop" : "Listen"}
                      </button>
                      {e === active && (
                        <button
                          disabled={busy}
                          onClick={() => reviewSearch(e.question)}
                        >
                          <Globe2 />{" "}
                          {e.webQuery ? "Refine search" : "Check web"}
                        </button>
                      )}
                      {e === active && (
                        <button
                          onClick={() => {
                            exportAs("answer");
                            select("export");
                          }}
                        >
                          Export latest
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {stream && (
                  <p className="whitespace-pre-wrap text-sm">
                    <small>Draft · checking references</small>
                    <br />
                    {stream}
                  </p>
                )}
                {status && (
                  <div className="bar" role="status">
                    <LoaderCircle className="animate-spin" />
                    {status}
                  </div>
                )}
              </>
            )}
            {tab === "summary" && (
              <>
                <h2>Summary</h2>
                <p>
                  {mode
                    ? "Summarize up to 32 passages from the selected scope."
                    : "Extract key sentences from up to eight passages of the open document."}
                </p>
                {mode && (
                  <label className="block mt-4">
                    Summary language{" "}
                    <select
                      value={summaryLanguage}
                      onChange={(e) => setSummaryLanguage(e.target.value)}
                    >
                      {[
                        "English",
                        "Hindi",
                        "Bengali",
                        "Marathi",
                        "Tamil",
                        "Telugu",
                        "Gujarati",
                        "Urdu",
                        "Spanish",
                        "French",
                        "German",
                        "Arabic",
                        "Japanese",
                        "Chinese",
                      ].map((language) => (
                        <option key={language}>{language}</option>
                      ))}
                    </select>
                  </label>
                )}
                <button className="primary mt-4" onClick={summary}>
                  Create a summary
                </button>
              </>
            )}
            {tab === "quiz" && (
              <Quiz
                key={scope ?? "all"}
                rows={study || source.passages}
                go={jump}
                done={book.quiz || []}
                change={(quiz) => change({ quiz })}
              />
            )}
            {tab === "revision" && (
              <Revision
                initialCards={cards}
                key={String(cards) + ":" + scope}
                unit={locationLabel(source.filename, true)}
                rows={study || source.passages}
                done={book.done}
                setDone={(done) => change({ done })}
                go={jump}
                save={add}
              />
            )}
            {tab === "map" && (
              <MapView
                key={scope ?? "all"}
                unit={locationLabel(source.filename, true)}
                rows={study || source.passages}
                go={jump}
              />
            )}
            {tab === "notes" && (
              <>
                <div className="bar">
                  <h2>Notes</h2>
                  <small role="status">
                    {saved ||
                      (profile.id ? "Cloud workspace" : "On this device")}
                  </small>
                  {saved === "Not saved" && (
                    <button onClick={() => change({})}>Retry save</button>
                  )}
                </div>
                <textarea
                  className="pad"
                  aria-label="Document notes"
                  placeholder="Write a note, paste a quote or save an answer…"
                  value={book.notes}
                  onChange={(e) => change({ notes: e.target.value })}
                />
                <div className="bar">
                  <button
                    onClick={() =>
                      add(
                        current.filename +
                          ", " +
                          locationLabel(current.filename, true) +
                          " " +
                          page +
                          ". Accessed " +
                          new Date().toLocaleDateString() +
                          ".",
                      )
                    }
                  >
                    + {locationLabel(current.filename)} citation
                  </button>
                  <button
                    onClick={() => {
                      exportAs("notes");
                      select("export");
                    }}
                  >
                    <Download />
                    Export notes
                  </button>
                </div>
                <h3>Highlights · {book.clips.length}</h3>
                {!book.clips.length && (
                  <small>
                    Select text in the reader, then choose Highlight.
                  </small>
                )}
                {book.clips.map((c) => (
                  <div className="clip" key={c.id}>
                    <button
                      onClick={() =>
                        jump({
                          page: c.page,
                          chunk_id: c.chunk,
                          text_snippet: c.quote,
                        })
                      }
                    >
                      {locationLabel(paper.filename, true)} {c.page} · {c.quote}
                    </button>
                    <input
                      placeholder="Add a comment"
                      value={c.comment}
                      onChange={(e) =>
                        change({
                          clips: book.clips.map((x) =>
                            x.id === c.id
                              ? { ...x, comment: e.target.value }
                              : x,
                          ),
                        })
                      }
                    />
                    <button
                      onClick={() => {
                        change({
                          clips: book.clips.filter((x) => x.id !== c.id),
                        });
                        toast("Highlight removed", {
                          action: {
                            label: "Undo",
                            onClick: () =>
                              change({
                                clips: [c, ...latestBook.current.clips],
                              }),
                          },
                        });
                      }}
                    >
                      Remove highlight
                    </button>
                  </div>
                ))}
              </>
            )}
            {tab === "research" && (
              <>
                <h2>Research tools</h2>
                <p className="muted">
                  Use the source picker to add documents. Check proposed gaps
                  and hypotheses against the original studies.
                </p>
                {!mode ? (
                  <p className="warning">
                    Switch to AI to use these tools. On-device notes, revision
                    and comparisons remain available.
                  </p>
                ) : (
                  <>
                    {tools.map(([t, label]) => (
                      <button
                        key={t}
                        className="row"
                        onClick={() => {
                          if (t === "compare" && !ids.length) {
                            toggle(true);
                            return;
                          }
                          if (t === "verify") {
                            setTask(t);
                            setTab("chat");
                            ask("");
                            return;
                          }
                          setTask(t);
                          void run(
                            t,
                            t === "viva"
                              ? "Begin a viva on the document."
                              : label,
                          );
                        }}
                      >
                        {label}
                        <ChevronRight className="ml-auto" />
                      </button>
                    ))}
                    <button
                      className="row"
                      onClick={() => {
                        setTab("chat");
                        setTask("team");
                      }}
                    >
                      <Box />
                      Five-stage research review
                    </button>
                    <small>
                      Researcher → Analyst → Critic → Verifier → Synthesizer.
                      Five sequential calls to the same model.
                    </small>
                  </>
                )}
              </>
            )}
            {tab === "diff" &&
              (ids.length ? (
                <Compare paper={source} other={ids[0]} />
              ) : (
                <>
                  <h2>Compare versions</h2>
                  <button className="chip" onClick={() => toggle(true)}>
                    Choose a second file
                  </button>
                </>
              ))}
            {tab === "stats" && <Numbers paper={source} />}
            {tab === "export" && (
              <>
                <h2>Export</h2>
                <select
                  value={exportType}
                  onChange={(e) => exportAs(e.target.value)}
                >
                  <option value="notes">Notes and highlights</option>
                  <option value="answer">Latest answer</option>
                  <option value="all">Open conversation</option>
                </select>
                {output ? (
                  <>
                    <p className="my-4 muted">
                      {output.length} characters · {paper.filename}
                    </p>
                    {["md", "pdf", "docx", "pptx", "tex"].map((x) => (
                      <button
                        key={x}
                        className="row"
                        onClick={() =>
                          download(paper.filename + "\n\n" + output, x).catch(
                            (e) => toast.error(e.message),
                          )
                        }
                      >
                        <Download />
                        {x === "pdf"
                          ? "Print / Save PDF"
                          : x === "tex"
                            ? "LaTeX"
                            : x.toUpperCase()}
                      </button>
                    ))}
                  </>
                ) : (
                  <p className="my-4">
                    Nothing to export yet. Choose a different section or save a
                    note first.
                  </p>
                )}
              </>
            )}
            {error && (
              <p className="warning" role="alert">
                {error}
                {fallback && tab === "chat" && (
                  <button
                    className="chip"
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      run(
                        fallback.job,
                        fallback.q,
                        undefined,
                        undefined,
                        undefined,
                        true,
                        true,
                      )
                    }
                  >
                    Study PDF excerpts without AI
                  </button>
                )}
                {manualQuery && (
                  <span className="manual-search">
                    <a
                      href={
                        "https://www.google.com/search?q=" +
                        encodeURIComponent(manualQuery)
                      }
                      target="_blank"
                      rel="noreferrer"
                    >
                      Search Google ↗
                    </a>
                    <a
                      href={
                        "https://www.reddit.com/search/?q=" +
                        encodeURIComponent(manualQuery)
                      }
                      target="_blank"
                      rel="noreferrer"
                    >
                      Search Reddit ↗
                    </a>
                  </span>
                )}
                {tab === "chat" && unanswered && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => reviewSearch(unanswered)}
                  >
                    <Globe2 /> Check web
                  </button>
                )}
              </p>
            )}
          </div>
          {tab === "chat" && (
            <form
              className="askbox"
              onSubmit={(e) => {
                e.preventDefault();
                void run(
                  task,
                  question,
                  undefined,
                  undefined,
                  undefined,
                  false,
                  false,
                  task === "chat" && mode && !webMode ? selection : undefined,
                );
              }}
            >
              {task !== "chat" && (
                <button type="button" onClick={() => setTask("chat")}>
                  {task === "team"
                    ? "Five-stage review"
                    : task === "verify"
                      ? "Verify a claim"
                      : "Viva"}{" "}
                  <X />
                </button>
              )}
              {selection && mode && task === "chat" && !webMode && (
                <button
                  className="context-pill"
                  type="button"
                  aria-label="Remove selected passage"
                  title="Remove selected passage"
                  onClick={() => attach(undefined)}
                >
                  <FileText />
                  <span>
                    p. {selection.page} · {selection.text_snippet}
                  </span>
                  <X />
                </button>
              )}
              <textarea
                ref={composer}
                aria-label="Question"
                maxLength={4000}
                placeholder={
                  task === "verify"
                    ? "Enter the claim to check…"
                    : mode
                      ? "Ask in your language…"
                      : "Search for words in the text…"
                }
                value={question}
                onChange={(e) => ask(e.target.value)}
                disabled={busy}
                rows={2}
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing
                  ) {
                    e.preventDefault();
                    e.currentTarget.form?.requestSubmit();
                  }
                }}
              />
              <div className="bar">
                {task === "chat" && (
                  <button
                    className="web-mode"
                    type="button"
                    aria-pressed={webMode}
                    disabled={busy}
                    onClick={() => {
                      attach(undefined);
                      toggleWeb(!webMode);
                    }}
                    title="Review a web search before sending"
                  >
                    <Globe2 /> {webMode ? "Web + PDF" : "Web"}
                  </button>
                )}
                {mode && (
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={include}
                      onChange={(e) => setInclude(e.target.checked)}
                    />
                    Use notes
                  </label>
                )}
                <select
                  aria-label="Voice language"
                  value={lang}
                  onChange={(e) => setLang(e.target.value)}
                >
                  {[
                    "en-IN",
                    "hi-IN",
                    "es-ES",
                    "fr-FR",
                    "de-DE",
                    "ta-IN",
                    "bn-IN",
                  ].map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
                {speechAPI() && (
                  <button
                    aria-label="Dictate"
                    type="button"
                    disabled={listening || busy}
                    onClick={dictate}
                  >
                    <Mic />
                    {listening ? "Listening" : ""}
                  </button>
                )}
                <button
                  aria-label="Send question"
                  className="send ml-auto"
                  disabled={busy || !question.trim()}
                >
                  <ArrowUp />
                </button>
              </div>
              <small>
                {mode
                  ? engine ||
                    (profile.id
                      ? "Personal AI · OpenRouter · free only"
                      : "Guest AI · Gemini · shared free quota") +
                      " · Avoid private data."
                  : "On-device text search · no AI generation"}
              </small>
            </form>
          )}
        </div>
      </div>
      <Dialog open={picker} onClose={() => pick(false)} title="Research mode">
        <div className="grid gap-3">
          {cloud && (
            <button className="mode-card" onClick={() => choose("cloud")}>
              {profile.id ? "Personal AI · OpenRouter" : "Guest AI · Gemini"} ·
              text and vision
            </button>
          )}
          <button className="mode-card" onClick={() => choose("")}>
            On device · text search, no AI
          </button>
          <details>
            <summary>Local text models</summary>
            <p>
              Check for an installed browser model or local Ollama at 127.0.0.1.
              Run Ollama with cloud disabled. Account workspaces still sync
              results.
            </p>
            <button
              className="chip"
              onClick={async () => {
                check("Checking…");
                const { installed, localModels } = await import("@/lib/device");
                const [browser, models] = await Promise.all([
                  installed().catch(() => false),
                  localModels().catch(() => []),
                ]);
                const choices = [
                  ...(browser ? ["Browser AI"] : []),
                  ...models.map((m) => "Ollama · " + m),
                ];
                list(choices);
                check(
                  choices.length
                    ? "Select a model"
                    : "No accessible local models. Check your browser or Ollama settings.",
                );
              }}
            >
              Check this device
            </button>
            <small role="status">{checking}</small>
            {localOptions.map((n) => (
              <button key={n} className="mode-card" onClick={() => choose(n)}>
                {n}
              </button>
            ))}
          </details>
        </div>
      </Dialog>
      <Dialog
        open={!!webDraft}
        title="Search the web"
        onClose={() => editWeb(undefined)}
      >
        {webDraft && (
          <form
            className="web-review"
            onSubmit={(e) => {
              e.preventDefault();
              const query = webDraft.query.trim();
              if (query.length < 3) return;
              editWeb(undefined);
              void run("chat", webDraft.question, undefined, undefined, query);
            }}
          >
            <label htmlFor="public-query">Search terms</label>
            <textarea
              id="public-query"
              rows={3}
              maxLength={260}
              value={webDraft.query}
              required
              onChange={(e) => editWeb({ ...webDraft, query: e.target.value })}
            />
            <p>
              Only these terms go to Parallel and, if needed, Exa. Check the
              organization, program and year. Remove private details before
              searching.
            </p>
            <p>
              {mode
                ? "AI will compare web excerpts with your document."
                : "You’ll get links and excerpts without AI."}{" "}
              Reddit posts are community reports and may be unavailable.
            </p>
            <div className="bar">
              <button
                type="button"
                className="chip"
                onClick={() => {
                  editWeb(undefined);
                  toggleWeb(false);
                  void run(
                    "chat",
                    webDraft.question,
                    undefined,
                    undefined,
                    undefined,
                    true,
                  );
                }}
              >
                Documents only
              </button>
              <button
                className="primary"
                disabled={busy || webDraft.query.trim().length < 3}
              >
                <Globe2 size={16} /> Search web
              </button>
            </div>
          </form>
        )}
      </Dialog>
      <Dialog
        open={!!consent}
        onClose={() => pendingRequest(null)}
        title="Share evidence for this session?"
      >
        <p>
          Your question, selected excerpts, prior context, included notes and
          any requested page image will go to{" "}
          {profile.id
            ? "OpenRouter and its model providers"
            : "Google Gemini on the shared guest allowance"}
          . Avoid sensitive material.
        </p>
        <div className="bar mt-5">
          <button
            className="chip"
            onClick={() => {
              pendingRequest(null);
              setMode(false);
            }}
          >
            Stay on device
          </button>
          <button
            className="primary"
            onClick={() => {
              pendingRequest(null);
              consent?.();
            }}
          >
            Allow for this session
          </button>
        </div>
      </Dialog>
      <Dialog
        open={drawer}
        onClose={() => toggle(false)}
        title="Project & sources"
      >
        <label>
          Project name
          <input
            placeholder="Group this document in Library"
            value={book.project}
            onChange={(e) => change({ project: e.target.value.slice(0, 60) })}
          />
        </label>
        <small>
          Include up to three more documents. Versions compares the first two.
        </small>
        {docs.map((d) => (
          <button
            key={d.id}
            className="row"
            disabled={
              d.id === paper.id || (!ids.includes(d.id) && ids.length >= 3)
            }
            aria-pressed={ids.includes(d.id) || d.id === paper.id}
            onClick={() =>
              change({
                others: ids.includes(d.id)
                  ? ids.filter((x) => x !== d.id)
                  : [...ids, d.id],
              })
            }
          >
            <FileText />
            <span className="truncate">{d.filename}</span>
            {(ids.includes(d.id) || paper.id === d.id) && (
              <Check className="ml-auto" />
            )}
          </button>
        ))}
        <button
          className="primary mt-3"
          onClick={() => {
            toggle(false);
            void refresh();
          }}
        >
          Done
        </button>
      </Dialog>
    </section>
  );
}
