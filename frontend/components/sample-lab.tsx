"use client";
import { useState, useRef, useEffect } from "react";
import {
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileText,
  RotateCcw,
  Search,
  ScanLine,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { indexPDF } from "@/lib/library";
import { guide, findEvidence } from "@/lib/field-guide";
import { useWorkspace } from "./auth-gate";
import { LakeArt } from "./flight";

const initial = guide[0].question;
const quick = [initial, guide[1].question, "झील की पारदर्शिता कैसे मापते हैं?"];
export function SampleLab() {
  const { ai, loading } = useWorkspace();
  const [question, ask] = useState(initial),
    [draft, edit] = useState(""),
    [page, show] = useState(0),
    [quote, highlight] = useState(""),
    [opening, status] = useState(""),
    [quiz, test] = useState(false);
  const [scores, record] = useState<number[]>([]),
    [index, step] = useState(0);
  const sheet = useRef<HTMLDivElement>(null);
  const hits = findEvidence(question);
  const current = guide[page],
    challenge = guide[index];
  const choice = scores[index];
  const total = scores.filter(
    (answer, i) => answer === guide[i].correct,
  ).length;
  useEffect(() => {
    function mode() {
      test(location.hash === "#quiz");
    }
    mode();
    window.addEventListener("hashchange", mode);
    return () => window.removeEventListener("hashchange", mode);
  }, []);
  function selectMode(next: boolean) {
    test(next);
    history.replaceState(history.state, "", next ? "#quiz" : "#preview");
    if (next) {
      show(index);
      highlight("");
    } else run(question);
  }
  function run(q: string) {
    if (!q.trim()) return;
    const first = findEvidence(q)[0];
    ask(q.trim());
    edit("");
    highlight(first?.quote || "");
    show(first?.page ?? 0);
  }
  function locate(p: number, excerpt: string) {
    show(p);
    highlight(excerpt);
    sheet.current?.focus({ preventScroll: true });
    sheet.current?.scrollIntoView({ block: "nearest" });
  }
  async function open() {
    if (ai) {
      location.assign("/chat");
      return;
    }
    status("Opening sample…");
    try {
      const res = await fetch("/alpine-lakes.pdf?v=2", {
        signal: AbortSignal.timeout(16000),
      });
      if (!res.ok) throw Error("Sample unavailable. Please try again.");
      const id = await indexPDF(
        new File([await res.blob()], "Alpine Lakes.pdf", {
          type: "application/pdf",
        }),
        status,
      );
      // Keep the editable draft out of browser history and server logs.
      try {
        sessionStorage.setItem(
          "sample-draft:" + id,
          quiz ? challenge.question : draft.trim() || question,
        );
      } catch {}
      location.assign("/chat?doc=" + encodeURIComponent(id) + "&sample=1");
    } catch (e) {
      toast.error((e as Error).message);
      status("");
    }
  }
  const selected = quote || (!quiz && hits.find((h) => h.page === page)?.quote);
  const offset = selected ? current.text.indexOf(selected) : -1;
  return (
    <section
      className="sample-section"
      id="preview"
      aria-label="Try the field guide"
    >
      <span id="quiz" />
      <div className="story section-cap">
        <small>02 / Interactive demo</small>
        <h2>
          Try a <em>real PDF.</em>
        </h2>
      </div>
      <div className="lab-layout story">
        <div className="lab-chat">
          <div className="lab-switch">
            <button aria-pressed={!quiz} onClick={() => selectMode(false)}>
              <Search size={15} /> Ask the PDF
            </button>
            <button aria-pressed={quiz} onClick={() => selectMode(true)}>
              <Sparkles size={15} /> Quick quiz
            </button>
          </div>
          {!quiz ? (
            <div className="lab-body">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  run(draft);
                }}
              >
                <input
                  aria-label="Ask about Alpine Lakes"
                  dir="auto"
                  value={draft}
                  onChange={(e) => edit(e.target.value)}
                  maxLength={400}
                  placeholder="Ask about Alpine Lakes…"
                />
                <button aria-label="Search the sample" disabled={!draft.trim()}>
                  <ArrowUp size={20} />
                </button>
              </form>
              <div className="quick-prompts">
                {quick.map((q, i) => (
                  <button
                    key={q}
                    lang={i === 2 ? "hi" : "en"}
                    onClick={() => run(q)}
                  >
                    {["Lake colour", "Thermocline", "पानी की पारदर्शिता"][i]}
                  </button>
                ))}
              </div>
              <div aria-live="polite" className="result" key={question}>
                <h3 dir="auto">{question}</h3>
                {hits.length ? (
                  <>
                    {hits.map(({ page: p, quote: q }) => (
                      <div key={p}>
                        <p>{q}</p>
                        <div className="source-actions">
                          <button onClick={() => locate(p, q)}>
                            <ScanLine size={15} /> View source · p. {p + 1}
                            <ArrowUpRight size={14} />
                          </button>
                          <button
                            aria-label={"Copy excerpt from page " + (p + 1)}
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(
                                  "“" + q + "” — Alpine Lakes, p. " + (p + 1),
                                );
                                toast.success("Copied with citation");
                              } catch {
                                toast.error("Select the passage to copy it.");
                              }
                            }}
                          >
                            <Copy size={15} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </>
                ) : (
                  <p>
                    No passage matched. Try “oxygen”, “snowmelt” or “glacial
                    flour”.
                  </p>
                )}
              </div>
              <small>On-device excerpt search · No sign-in needed</small>
            </div>
          ) : (
            <div className="lab-body quiz-body" aria-live="polite">
              <div className="quiz-status">
                Question {index + 1} / 3 <span>{total} correct</span>
              </div>
              <h3>{challenge.challenge}</h3>
              {challenge.options.map((option, i) => (
                <button
                  key={option}
                  disabled={choice !== undefined}
                  data-outcome={
                    choice === undefined
                      ? ""
                      : challenge.correct === i
                        ? "correct"
                        : choice === i
                          ? "miss"
                          : ""
                  }
                  onClick={() => {
                    record([...scores, i]);
                    show(index);
                    highlight(findEvidence(challenge.question)[0].quote);
                  }}
                >
                  <span>{String.fromCharCode(65 + i)}</span>
                  {option}
                  {choice !== undefined &&
                    (challenge.correct === i ? (
                      <Check size={17} />
                    ) : choice === i ? (
                      <X size={17} />
                    ) : null)}
                </button>
              ))}
              {choice !== undefined && (
                <>
                  <p>
                    {choice === challenge.correct
                      ? "Correct. "
                      : "Check the highlighted sentence. "}
                    {index === 2 ? "You scored " + total + " out of 3." : ""}
                  </p>
                  <div className="quiz-controls">
                    <button
                      onClick={() =>
                        locate(index, findEvidence(challenge.question)[0].quote)
                      }
                    >
                      See p. {index + 1}
                    </button>
                    <button
                      onClick={() => {
                        const next = (index + 1) % guide.length;
                        if (!next) record([]);
                        step(next);
                        show(next);
                        highlight("");
                      }}
                    >
                      {index === 2 ? (
                        <>
                          Try again <RotateCcw size={15} />
                        </>
                      ) : (
                        <>
                          Next question <ArrowRight size={15} />
                        </>
                      )}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
          <button
            className="continue-sample"
            disabled={loading || !!opening}
            onClick={open}
          >
            {opening || (ai ? "Open shared studio" : "Continue in Studio")}{" "}
            <ArrowUpRight size={17} />
          </button>
        </div>
        <div className="lab-reader" tabIndex={-1} ref={sheet}>
          <div className="reader-bar">
            <FileText size={16} />
            Alpine Lakes.pdf
            <button
              aria-label="Previous sample page"
              disabled={!page}
              onClick={() => {
                highlight("");
                show(page - 1);
              }}
            >
              <ChevronLeft size={19} />
            </button>
            {page + 1} / 3
            <button
              aria-label="Next sample page"
              disabled={page === 2}
              onClick={() => {
                highlight("");
                show(page + 1);
              }}
            >
              <ChevronRight size={19} />
            </button>
          </div>
          <article key={page}>
            <div className="lab-kicker">
              Alpine Lakes &nbsp; / &nbsp; Field guide 0{page + 1}
            </div>
            <LakeArt />
            <h3>{current.title}</h3>
            <p>
              {offset < 0 || !selected ? (
                current.text
              ) : (
                <>
                  {current.text.slice(0, offset)}
                  <mark key={selected}>{selected}</mark>
                  {current.text.slice(offset + selected.length)}
                </>
              )}
            </p>
          </article>
        </div>
      </div>
    </section>
  );
}
