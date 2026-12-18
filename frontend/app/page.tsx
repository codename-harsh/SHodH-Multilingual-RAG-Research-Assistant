"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  ArrowRight,
  Search,
  Network,
  Languages,
  NotebookPen,
  Globe2,
  GraduationCap,
  Quote,
  ScanText,
  PenLine,
  AudioLines,
} from "lucide-react";
import { Flight } from "@/components/flight";
import { SampleLab } from "@/components/sample-lab";
import { guide } from "@/lib/field-guide";
import { useMotion } from "@/components/motion";
import "./landing.css";
import "./flight.css";
import "./sample.css";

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
    href: "#quiz",
    action: "Take the quiz",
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
      content = <Recall />;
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
    <div className="illustration-av" aria-hidden={Icon !== GraduationCap}>
      {content}
    </div>
  );
}

function Recall() {
  const [card, next] = useState(0),
    [back, flip] = useState(false),
    [auto, play] = useState(false);
  const { playing, gentle } = useMotion();
  const item = guide[card];
  useEffect(() => {
    if (!auto || !playing || gentle) return;
    const timer = setTimeout(
      () => {
        if (back && card === guide.length - 1) {
          play(false);
          return;
        }
        if (back) next(card + 1);
        flip(!back);
      },
      back ? 2600 : 4300,
    );
    return () => clearTimeout(timer);
  }, [auto, card, back, gentle, playing]);
  return (
    <div className="recall">
      <button
        className="mini-flip"
        aria-pressed={back}
        onClick={() => {
          play(false);
          flip(!back);
        }}
      >
        <span aria-hidden={back}>{item.challenge}</span>
        <span aria-hidden={!back}>{item.options[item.correct]}</span>
      </button>
      <div>
        <button
          onClick={() => {
            play(false);
            flip(!back);
          }}
        >
          {back ? "Question" : "Reveal"}
        </button>
        {playing && !gentle && (
          <button
            onClick={() => {
              if (!auto && back && card === 2) {
                next(0);
                flip(false);
              }
              play(!auto);
            }}
          >
            {auto ? "Pause" : "Play"}
          </button>
        )}
        <button
          onClick={() => {
            play(false);
            next((card + 1) % guide.length);
            flip(false);
          }}
        >
          Next · {card + 1}/3
        </button>
      </div>
    </div>
  );
}
function Tour() {
  const [selected, select] = useState(0);
  const { heading, text, href, action } = tools[selected];
  return (
    <section className="av-tools" id="tools" aria-label="Research tools">
      <div className="story">
        <small>03 / Research tools</small>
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
            {href.startsWith("#") ? (
              <a href={href}>
                {action}
                <ArrowRight size={16} />
              </a>
            ) : (
              <Link href={href}>
                {action}
                <ArrowRight size={16} />
              </Link>
            )}
          </div>
        </div>
      </div>
      <Link href="/discover" className="catalogue story">
        <small>04 / Academic search</small>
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
  const ref = useRef<HTMLDivElement>(null);
  const { playing, gentle } = useMotion();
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
    let magnet: HTMLElement | null = null;
    const release = () => {
      magnet?.style.removeProperty("translate");
      magnet = null;
    };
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
        if (magnet !== el) release();
        if (el) {
          const b = el.getBoundingClientRect();
          if (el.classList.contains("magnet")) {
            magnet = el;
            el.style.translate =
              (e.clientX - b.left - b.width / 2) * 0.11 +
              "px " +
              (e.clientY - b.top - b.height / 2) * 0.18 +
              "px";
          }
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
    root.addEventListener("pointerleave", release);
    return () => {
      release();
      root.removeEventListener("pointerleave", release);
      io.disconnect();
      cancelAnimationFrame(frame);
      root.removeEventListener("pointermove", move);
    };
  }, [playing, gentle]);
  return (
    <div className="landing" ref={ref} data-paused={!playing || gentle}>
      <Flight />
      <SampleLab />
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
