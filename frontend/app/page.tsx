"use client";
import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  ArrowRight,
  Play,
  Pause,
  ArrowDown,
  Search,
  BookOpen,
  Network,
  Languages,
  NotebookPen,
  FileText,
  Globe2,
  GraduationCap,
  ChevronLeft,
  ChevronRight,
  Layers,
  RotateCw,
  Quote,
  ScanText,
  PenLine,
  AudioLines,
} from "lucide-react";
import { indexPDF } from "@/lib/library";
import { useWorkspace } from "@/components/auth-gate";
import { LightCorridor } from "@/components/light-corridor";
import { MotionButton, useMotion } from "@/components/motion";
import { toast } from "sonner";
import "./landing.css";

const passages = [
  [
    "Why lakes look blue",
    "Glaciers grind rock into fine particles called glacial flour. These suspended grains scatter sunlight, giving some lakes a milky turquoise appearance.",
    "What gives some lakes a turquoise colour?",
    "glacial flour",
  ],
  [
    "Layers beneath the surface",
    "The thermocline is the zone where temperature falls rapidly with depth.",
    "Where does water cool rapidly with depth?",
    "thermocline",
  ],
  [
    "Reading the shoreline",
    "For a simple clarity measurement, lower a black and white Secchi disk into the lake.",
    "What instrument measures water clarity?",
    "Secchi disk",
  ],
];

const tools = [
  {
    icon: Quote,
    label: "Citations",
    heading: "See the source behind each answer.",
    text: "Jump from a citation to the highlighted passage. Check the surrounding text before you use a claim.",
    href: "/chat",
    action: "Open studio",
  },
  {
    icon: Globe2,
    label: "Web research",
    heading: "Go beyond the PDF.",
    text: "Ask for a web search when the document leaves a question open. Follow the links to check what each site actually says.",
    href: "/chat",
    action: "Research a question",
  },
  {
    icon: Languages,
    label: "Languages",
    heading: "Read across languages.",
    text: "Ask in Hindi about an English paper. Keep the original passage beside the answer for comparison.",
    href: "/chat",
    action: "Ask a question",
  },
  {
    icon: Network,
    label: "Concept maps",
    heading: "Follow the connections.",
    text: "Turn a chapter into a map of related ideas. Use the source to check how the ideas fit together.",
    href: "/upload",
    action: "Choose a document",
  },
  {
    icon: NotebookPen,
    label: "Notes",
    heading: "Keep your own reading notes.",
    text: "Write down the questions, observations and passages you want to revisit while reading a document.",
    href: "/docs",
    action: "Open library",
  },
  {
    icon: ScanText,
    label: "OCR",
    heading: "Read scanned pages.",
    text: "Extract text from a scan before asking questions. Check names, equations and numbers against the page image.",
    href: "/upload",
    action: "Upload a scan",
  },
  {
    icon: GraduationCap,
    label: "Flashcards",
    heading: "Test your recall.",
    text: "Make flashcards from a reading. Try answering before you flip the card, then revisit the passage.",
    href: "#preview",
    action: "Try the flashcards",
  },
  {
    icon: AudioLines,
    label: "Listen",
    heading: "Hear an answer read aloud.",
    text: "Listen to a response using your browser’s voices. Available languages depend on your device.",
    href: "/chat",
    action: "Open studio",
  },
  {
    icon: PenLine,
    label: "PDF editor",
    heading: "Mark up your PDF.",
    text: "Add highlights, text or drawings, rearrange pages and download an edited copy. Your original file stays intact.",
    href: "/docs",
    action: "Choose a PDF",
  },
];

// Illustrations use the same sample passages as the hands-on preview above.
function ToolIllustration({ tool }: { tool: (typeof tools)[number] }) {
  const Icon = tool.icon;
  let content;
  switch (Icon) {
    case AudioLines:
      content = (
        <div className="waveform">
          {Array.from({ length: 34 }, (_, i) => (
            <i
              key={i}
              style={{
                animationDelay: -i * 0.13 + "s",
                height: 10 + 52 * Math.sin(i * 0.37) ** 2 + "px",
              }}
            />
          ))}
        </div>
      );
      break;
    case Network:
      content = (
        <div className="map-av">
          <svg viewBox="0 0 320 130" preserveAspectRatio="none">
            <path d="M160 65 Q110 65 65 27M160 65 Q215 65 255 24 M160 65 Q140 98 58 108 M160 65 Q180 98 265 108" />
          </svg>
          {[
            "Alpine lakes",
            "Glacial flour",
            "Clarity",
            "Thermocline",
            "Secchi disk",
          ].map((term) => (
            <span key={term}>{term}</span>
          ))}
        </div>
      );
      break;
    case Languages:
      content = (
        <div className="language-av">
          <span lang="hi">झीलें नीली क्यों दिखती हैं?</span>
          <span>Why do lakes look blue?</span>
        </div>
      );
      break;
    case GraduationCap:
      content = (
        <div className="mini-flip">
          <span>{passages[2][2]}</span>
          <span>{passages[2][3]}</span>
        </div>
      );
      break;
    case Globe2:
      content = (
        <div className="mini-search">
          <Search size={17} />
          <span>Alpine lake water clarity</span>
        </div>
      );
      break;
    default:
      content = (
        <div className="mini-paper">
          <small>Alpine Lakes.pdf　/　p. 2</small>
          <p>
            The <mark>thermocline</mark> is the zone where temperature falls
            rapidly with depth.
          </p>
          {Icon === ScanText ? <i className="scan-av" /> : <Icon size={19} />}
        </div>
      );
  }
  return (
    <div className="illustration-av" aria-hidden="true">
      {content}
    </div>
  );
}

function Tour() {
  const [selected, select] = useState(0);
  const { heading, text, href, action } = tools[selected];
  return (
    <section className="av-tools" id="tools" aria-label="Research tools">
      <div className="story">
        <small>02 / Research tools</small>
        <h2>
          One source. <em>Many ways in.</em>
        </h2>
      </div>
      <div className="tool-strip story" role="group" aria-label="Explore tools">
        {tools.map(({ label }, i) => (
          <button
            key={label}
            aria-label={label}
            aria-pressed={selected === i}
            onClick={() => select(i)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="av-panels story">
        <div className="tour-card" aria-live="polite">
          <ToolIllustration tool={tools[selected]} key={selected} />
          <div key={heading}>
            <h3>{heading}</h3>
            <p>{text}</p>
            <Link href={href}>
              {action}
              <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </div>
      <Link href="/discover" className="catalogue story">
        <small>03 / Academic search</small>
        <h3>
          Discover papers <ArrowUpRight />
        </h3>
        <p>Search academic catalogues and revisit saved topics.</p>
        {["Crossref", "OpenAlex", "arXiv"].map((x) => (
          <span key={x}>
            {x}
            <ArrowUpRight size={16} />
          </span>
        ))}
      </Link>
    </section>
  );
}
function Roll({ children }: { children: string }) {
  return (
    <span className="av-roll">
      <span>{children}</span>
      <span aria-hidden>{children}</span>
    </span>
  );
}

export default function Home() {
  const [page, go] = useState(0),
    [reveal, flip] = useState(false),
    [loading, load] = useState("");
  const { ai, loading: pending } = useWorkspace();
  const ref = useRef<HTMLDivElement>(null);
  const [title, quote, question, word] = passages[page];

  const { playing } = useMotion();
  const [guided, guide] = useState(false);
  const preview = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!guided) return;
    if (!playing) {
      guide(false);
      return;
    }
    const stop = () => guide(false);
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) stop();
    });
    observer.observe(preview.current!);
    document.addEventListener("visibilitychange", stop);
    const timer = window.setTimeout(
      () => {
        if (!reveal) flip(true);
        else if (page === passages.length - 1) guide(false);
        else {
          go(page + 1);
          flip(false);
        }
      },
      reveal ? 2700 : 4300,
    );
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", stop);
      clearTimeout(timer);
    };
  }, [page, reveal, guided, playing]);
  const [before, after] = quote.split(word);
  useEffect(() => {
    const root = ref.current!;
    if (/\b(doc|entry)=/.test(location.search)) {
      location.replace("/chat" + location.search);
      return;
    }
    const motion = matchMedia(
      "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
    );
    let frame = 0;
    const move = (e: PointerEvent) => {
      if (
        !motion.matches ||
        e.pointerType !== "mouse" ||
        root.dataset.paused === "true"
      )
        return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        root.style.setProperty("--lean", String(e.clientX / innerWidth - 0.5));
        root.style.setProperty("--lift", String(e.clientY / innerHeight - 0.5));
        const el = (e.target as Element).closest<HTMLElement>(
          ".tour-card,.magnet",
        );
        if (el) {
          const b = el.getBoundingClientRect();
          el.style.setProperty("--x", e.clientX - b.left + "px");
          el.style.setProperty("--y", e.clientY - b.top + "px");
        }
      });
    };
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("arrived");
            io.unobserve(e.target);
          }
        }),
      { rootMargin: "0px 0px -4%" },
    );
    root.querySelectorAll(".story").forEach((el) => io.observe(el));
    root.addEventListener("pointermove", move);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
      root.removeEventListener("pointermove", move);
    };
  }, []);
  function choose(i: number) {
    guide(false);
    go(i);
    flip(false);
  }
  async function demo() {
    if (ai) {
      location.assign("/chat");
      return;
    }
    load("Opening sample…");
    try {
      const res = await fetch("/alpine-lakes.pdf?v=2", {
        signal: AbortSignal.timeout(16000),
      });
      if (!res.ok) throw Error();
      const id = await indexPDF(
        new File([await res.blob()], "Alpine Lakes.pdf", {
          type: "application/pdf",
        }),
        load,
      );
      location.assign("/chat?doc=" + id);
    } catch (e) {
      load("");
      toast.error(
        (e as Error).message ||
          "Sample unavailable. Retry or upload a document in the studio.",
      );
    }
  }

  return (
    <div className="landing" ref={ref} data-paused={!playing}>
      <section className="hero-av">
        <LightCorridor />
        <div className="hero-index">
          <div>
            <span>Document intelligence</span>
            <span>Multilingual AI</span>
            <span>Source verification</span>
          </div>
          <a href="#preview" aria-label="Explore Demo">
            <i /> Explore demo <ArrowDown size={13} />
          </a>
          <MotionButton label />
        </div>
        <div className="hero-copy">
          <h1>
            ANVYRITH
            <span aria-hidden="true" />
          </h1>
          <div className="hero-info">
            <p>
              Ask questions across documents and languages. Trace each answer to
              its source, then turn your findings into notes and study guides.
            </p>
            <div className="actions-av">
              <Link className="magnet" href="/chat">
                <Roll>Start Researching</Roll>
                <ArrowRight size={18} />
              </Link>
              <a href="#tools" className="magnet">
                <Roll>Features</Roll>
                <ArrowDown size={15} />
              </a>
            </div>
          </div>
        </div>
      </section>
      <section className="sample-section">
        <div
          className="stage-av"
          ref={preview}
          id="preview"
          aria-label="Interactive sample"
          role="region"
        >
          <div className="section-cap">
            <small>01 / Interactive demo</small>
            <h2>
              Read. Recall. <em>Verify.</em>
            </h2>
          </div>
          <div className="stage-layer">
            <div className="sample-nav">
              <button
                className="sample-file"
                onClick={demo}
                disabled={!!loading || pending}
              >
                <span>
                  <FileText size={21} />
                </span>
                <span>
                  Alpine Lakes.pdf
                  <small>
                    {loading || (ai ? "Open shared studio" : "Open in studio")}
                  </small>
                </span>
                <ArrowUpRight size={15} />
              </button>
              <div className="chapters" role="group" aria-label="Preview pages">
                {["Lake colour", "Water layers", "Shoreline"].map((name, i) => (
                  <button
                    aria-label={"Preview page " + (i + 1)}
                    key={name}
                    aria-pressed={page === i}
                    onClick={() => choose(i)}
                  >
                    <span>0{i + 1}</span>
                    {name}
                  </button>
                ))}
              </div>
            </div>
            <div className="sample-reader">
              <div className="sample-bar">
                <BookOpen size={16} />
                Field guide
                <div>
                  <button
                    aria-label="Previous passage"
                    onClick={() =>
                      choose((page + passages.length - 1) % passages.length)
                    }
                  >
                    <ChevronLeft size={16} />
                  </button>
                  {page + 1} <span>/</span> {passages.length}
                  <button
                    aria-label="Next passage"
                    onClick={() => choose((page + 1) % passages.length)}
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
              <div className="excerpt" key={page} aria-live="polite">
                <small>Alpine lakes　/　0{page + 1}</small>
                <h2>{title}</h2>
                <p>
                  {before}
                  <mark>{word}</mark>
                  {after}
                </p>
                <a
                  href={"/alpine-lakes.pdf#page=" + (page + 1)}
                  target="_blank"
                  rel="noopener"
                >
                  <Quote size={14} />
                  Source · p. {page + 1}
                  <ArrowUpRight size={13} />
                </a>
              </div>
            </div>
            <div className="study-preview">
              <div className="sample-bar">
                <Layers size={17} /> Flashcards <span>0{page + 1} / 03</span>
              </div>
              <div aria-live="polite" key={page + "-" + reveal}>
                {reveal ? word : question}
              </div>
              <button
                aria-pressed={reveal}
                onClick={() => {
                  guide(false);
                  flip(!reveal);
                }}
              >
                <RotateCw size={14} />
                {reveal ? "Show question" : "Reveal answer"}
              </button>
            </div>
          </div>
          {playing && (
            <button
              className="guide-toggle"
              onClick={() => {
                if (!guided && page === passages.length - 1 && reveal)
                  choose(0);
                guide(!guided);
              }}
            >
              {guided ? <Pause size={14} /> : <Play size={14} />}
              {guided ? "Pause walkthrough" : "Play walkthrough"}
              <span className="guide-track" aria-hidden>
                {passages.map((_, i) => (
                  <i
                    key={i}
                    data-step={
                      i === page ? "active" : i < page ? "done" : "next"
                    }
                  />
                ))}
              </span>
            </button>
          )}
        </div>
      </section>
      <Tour />
      <section className="story end-av">
        <h2>
          Start with <em>a question.</em>
        </h2>
        <Link href="/chat" className="magnet">
          <Roll>Open the studio</Roll>
          <ArrowRight size={17} />
        </Link>
      </section>
    </div>
  );
}
