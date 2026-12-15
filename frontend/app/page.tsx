"use client";
import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  ArrowRight,
  BookOpen,
  Layers,
  Play,
  Quote,
  Network,
  FileText,
  Sparkles,
  AudioLines,
  Search,
  Languages,
  Check,
  Highlighter,
} from "lucide-react";
import { indexPDF } from "@/lib/library";
import { useWorkspace } from "@/components/auth-gate";
import { toast } from "sonner";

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
export default function Home() {
  const [page, go] = useState(0),
    [reveal, flip] = useState(false),
    [loading, load] = useState("");
  const { ai, loading: pending } = useWorkspace();
  const ref = useRef<HTMLDivElement>(null);
  const [title, quote, question, word] = passages[page];
  useEffect(() => {
    const root = ref.current!;
    if (/\b(doc|entry)=/.test(location.search)) {
      location.replace("/chat" + location.search);
      return;
    }
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        root.style.setProperty("--mx", e.clientX + "px");
        root.style.setProperty("--my", e.clientY + "px");
        root.style.setProperty(
          "--tilt",
          (e.clientX / innerWidth - 0.5) * 5 + "deg",
        );
        const el = (e.target as HTMLElement).closest<HTMLElement>(
          ".tile,.magnet",
        );
        if (el) {
          const b = el.getBoundingClientRect();
          el.style.setProperty("--x", e.clientX - b.left + "px");
          el.style.setProperty("--y", e.clientY - b.top + "px");
        }
      });
    };
    const io = new IntersectionObserver((entries) =>
      entries.forEach((e) => {
        if (e.isIntersecting) e.target.classList.add("arrived");
      }),
    );
    root.querySelectorAll(".tile,.story").forEach((el) => io.observe(el));
    window.addEventListener("pointermove", move);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
    };
  }, []);
  function choose(i: number) {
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
    <div className="landing" ref={ref}>
      <div aria-hidden className="halo" />
      <div aria-hidden className="trail" />
      <section className="hero-av">
        <svg
          className="waves"
          viewBox="0 0 1500 650"
          preserveAspectRatio="none"
          aria-hidden
        >
          <defs>
            <linearGradient id="light">
              <stop stopColor="#22d3ee" />
              <stop offset=".28" stopColor="#9276ff" />
              <stop offset=".52" stopColor="#b49bff" />
              <stop offset=".75" stopColor="#925afa" />
              <stop offset="1" stopColor="#57ccff" />
            </linearGradient>
          </defs>
          {Array.from({ length: 78 }, (_, i) => (
            <path
              key={i}
              fill="none"
              stroke="url(#light)"
              strokeOpacity={0.08 + 0.32 * Math.sin((i / 78) * Math.PI) ** 4}
              strokeWidth={i % 11 === 0 ? 1.6 : 0.75}
              d={[
                "M -10",
                178 + i * 3.8,
                "C",
                255,
                620 - i * 4.9,
                364,
                281 + i * 4,
                744,
                487 + i * 0.4,
                "S",
                1232,
                50 + i * 6.8,
                1510,
                340 - i * 2.1,
              ].join(" ")}
            />
          ))}
        </svg>
        <div className="hero-copy">
          <div className="pill-av">
            <span />
            Multilingual research studio
          </div>
          <h1>
            Research <em>Reimagined.</em>
          </h1>
          <p>From complex documents to meaningful discoveries.</p>
          <div className="actions-av">
            <Link className="magnet" href="/chat">
              Start Researching <ArrowRight size={18} />
            </Link>
            <button
              className="magnet"
              onClick={demo}
              disabled={!!loading || pending}
            >
              <Play size={15} fill="currentColor" />
              {loading || "Explore Demo"}
            </button>
          </div>
        </div>
        <div className="stage-av">
          <div className="mock-av">
            <div className="mocktop">
              <i />
              <i />
              <i />
              <span>Alpine Lakes.pdf</span>
              <span>Field guide</span>
            </div>
            <div className="mockbody">
              <aside>
                {[BookOpen, Search, Highlighter, Layers, Network].map(
                  (Icon, i) => (
                    <Icon key={i} size={17} />
                  ),
                )}
              </aside>
              <div className="guide">
                <div className="mountains" />
                <small>ALPINE LAKES　 /　 0{page + 1}</small>
                <h3>{title}</h3>
                <mark>{quote}</mark>
              </div>
              <div className="study-preview">
                <span>
                  <Layers size={16} /> Flashcards
                </span>
                <p key={page}>{question}</p>
                <button onClick={() => flip(!reveal)}>
                  {reveal ? word : "Reveal answer"} <ArrowUpRight size={15} />
                </button>
                <div>
                  {passages.map((_, i) => (
                    <button
                      aria-label={"Preview page " + (i + 1)}
                      key={i}
                      aria-pressed={page === i}
                      onClick={() => choose(i)}
                    >
                      {i + 1}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
          <button
            className="float-av doc-av"
            onClick={demo}
            disabled={!!loading || pending}
          >
            <FileText />
            <span>
              Alpine Lakes.pdf<small>3 pages · Open sample</small>
            </span>
          </button>
          <button
            className="float-av cite-av"
            onClick={() => choose((page + 1) % 3)}
          >
            <Quote />
            <span>
              Source · p. {page + 1}
              <small>Next passage →</small>
            </span>
          </button>
        </div>
      </section>
      <section className="features-av" id="tools">
        <div className="story">
          <small>THE WORKSPACE</small>
          <h2>
            One source. <em>Many ways in.</em>
          </h2>
          <p>
            Follow a claim back to the page, test your recall or compare what
            two papers actually say.
          </p>
        </div>
        <div className="bento-av">
          <div className="tile">
            <BookOpen />
            <h3>Read with the evidence</h3>
            <p>Choose a source to see the original excerpt.</p>
            <div className="paper-av">
              <q>{quote}</q>
              <div>
                {passages.map((_, i) => (
                  <button
                    key={i}
                    aria-pressed={i === page}
                    onClick={() => choose(i)}
                  >
                    p. {i + 1}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <Link href="/discover" className="tile">
            <Search />
            <h3>Discover papers</h3>
            <p>Search academic catalogues and revisit saved topics.</p>
            {["Crossref", "OpenAlex", "arXiv"].map((x) => (
              <b key={x}>
                {x}
                <ArrowUpRight size={15} />
              </b>
            ))}
          </Link>
          <div className="tile">
            <Languages />
            <h3>Across languages</h3>
            <p>Ask in Hindi, read the source in English.</p>
            <div className="scripts">अ　A　あ</div>
          </div>
          <Link href="/upload" className="tile">
            <Layers />
            <h3>Make your study kit</h3>
            <p>Upload a chapter and open the tools alongside it.</p>
            <div className="kit">
              {[
                [Network, "Concept map"],
                [Check, "Revision"],
                [AudioLines, "Listen"],
              ].map(([Icon, label]) => {
                const I = Icon as typeof Network;
                return (
                  <span key={String(label)}>
                    <I />
                    {String(label)}
                  </span>
                );
              })}
            </div>
          </Link>
        </div>
      </section>
      <section className="story end-av">
        <Sparkles />
        <h2>
          Start with <em>a question.</em>
        </h2>
        <Link href="/chat">
          Open the studio <ArrowRight size={17} />
        </Link>
      </section>
    </div>
  );
}
