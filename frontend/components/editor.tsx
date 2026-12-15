"use client";
import { useRef, useState, useEffect, type PointerEvent } from "react";
import { loadPDF, paint } from "@/lib/imports";
import { get, set } from "@/lib/store";
import { indexPDF, type LocalPaper } from "@/lib/library";
import { save } from "@/lib/outputs";
import { toast } from "sonner";
type Point = [number, number];
type Mark = { mode: string; points: Point[]; label: string; color: string };
type Sheet = { page: number; marks: Mark[] };
const tools = [
  "Highlight",
  "Underline",
  "Text",
  "Note",
  "Rectangle",
  "Signature",
];
function draw(c: CanvasRenderingContext2D, marks: Mark[]) {
  const w = c.canvas.width,
    h = c.canvas.height;
  c.clearRect(0, 0, w, h);
  for (const { mode, points, label, color } of marks) {
    const coords = points.map(([x, y]) => [x * w, y * h]),
      [x, y] = coords[0],
      [a, b] = coords.at(-1)!;
    c.save();
    c.strokeStyle = c.fillStyle = color;
    c.lineWidth = w / 420;
    c.lineCap = "round";
    c.lineJoin = "round";
    if (mode === "Signature" || mode === "Underline") {
      c.beginPath();
      c.moveTo(x, y);
      if (mode === "Underline") c.lineTo(a, y);
      else coords.forEach(([u, v]) => c.lineTo(u, v));
      c.stroke();
    } else if (mode === "Highlight") {
      c.globalAlpha = 0.34;
      c.fillRect(x, y, a - x, b - y);
    } else if (mode === "Rectangle") c.strokeRect(x, y, a - x, b - y);
    else {
      c.font = "500 " + w / 42 + "px sans-serif";
      c.textBaseline = "top";
      if (mode === "Note") {
        c.fillStyle = "#fff2a9";
        c.fillRect(
          x - w / 200,
          y - w / 200,
          Math.min(w - x, c.measureText(label).width + w / 90),
          w / 27,
        );
        c.fillStyle = "#251e14";
      }
      c.fillText(label, x, y, Math.max(1, w - x));
    }
    c.restore();
  }
}
function layer(marks: Mark[], ratio: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(Math.min(1450, Math.sqrt(3000000 / ratio)));
  canvas.height = Math.floor(canvas.width * ratio);
  draw(canvas.getContext("2d")!, marks);
  return canvas;
}
export default function Editor({
  paper,
  initial,
  close,
}: {
  paper: LocalPaper;
  initial: number;
  close: () => void;
}) {
  const original = Array.from(
    { length: paper.pages || paper.passages.at(-1)!.page },
    (_, i) => ({ page: i + 1, marks: [] as Mark[] }),
  );
  const [sheets, apply] = useState<Sheet[]>(original),
    [i, page] = useState(initial - 1),
    [loaded, ready] = useState(false),
    [busy, wait] = useState(false),
    [status, msg] = useState("Opening draft…");
  const [mode, pick] = useState(tools[0]),
    [label, type] = useState(""),
    [color, ink] = useState("#ffce19"),
    [zoom, scale] = useState(100);
  const [undo, past] = useState<Sheet[][]>([]),
    [redo, future] = useState<Sheet[][]>([]);
  const bg = useRef<HTMLCanvasElement>(null),
    fg = useRef<HTMLCanvasElement>(null),
    drawing = useRef<Mark | null>(null);
  const key = "editor:" + paper.id,
    s = sheets[i],
    number = s?.page;
  const [painted, rendered] = useState<number | null>(null);
  useEffect(() => {
    get<Sheet[]>(key)
      .then((list) => {
        if (list?.length) {
          apply(list);
          page(
            Math.max(
              0,
              list.findIndex((x) => x.page === initial),
            ),
          );
        }
        ready(true);
        msg("Draft ready");
      })
      .catch(() => msg("Cannot open draft. Reopen to retry."));
  }, [key, initial]);
  useEffect(() => {
    let stop = false;
    rendered(null);
    async function render() {
      const canvas = document.createElement("canvas");
      if (number) {
        const pdf = await loadPDF(await paper.file.arrayBuffer());
        try {
          await paint(await pdf.getPage(number), canvas, 1300);
        } finally {
          await pdf.destroy();
        }
      } else {
        canvas.width = 1000;
        canvas.height = 1414;
        const c = canvas.getContext("2d")!;
        c.fillStyle = "white";
        c.fillRect(0, 0, 1000, 1414);
      }
      if (stop || !bg.current || !fg.current) return;
      for (const el of [bg.current, fg.current]) {
        el.width = canvas.width;
        el.height = canvas.height;
      }
      bg.current.getContext("2d")!.drawImage(canvas, 0, 0);
      rendered(number);
    }
    render().catch(() => {
      if (!stop) msg("Page unavailable");
    });
    return () => {
      stop = true;
    };
  }, [paper, number]);
  useEffect(() => {
    if (painted === number && fg.current)
      draw(fg.current.getContext("2d")!, s.marks);
  }, [s, painted, number]);
  const revision = useRef(0);
  function commit(next: Sheet[], pos = i, record = true) {
    if (next.length > 600) {
      toast.error("Limit of 600 pages");
      return;
    }
    if (record) {
      past([...undo.slice(-29), sheets]);
      future([]);
    }
    apply(next);
    page(Math.min(pos, next.length - 1));
    msg("Saving…");
    const current = ++revision.current;
    set(key, next)
      .then(() => {
        if (current === revision.current) msg("Draft saved");
      })
      .catch(() => {
        if (current === revision.current) msg("Not saved · download a copy");
      });
  }
  function marks(list: Mark[]) {
    commit(sheets.map((x, j) => (i === j ? { ...x, marks: list } : x)));
  }
  function position(e: PointerEvent<HTMLCanvasElement>): Point {
    const r = e.currentTarget.getBoundingClientRect(),
      clamp = (x: number) => Math.max(0, Math.min(x, 1));
    return [
      clamp((e.clientX - r.left) / r.width),
      clamp((e.clientY - r.top) / r.height),
    ];
  }
  async function output(index: boolean) {
    wait(true);
    try {
      const { PDFDocument, degrees } = await import("pdf-lib");
      const src = await PDFDocument.load(await paper.file.arrayBuffer()),
        out = await PDFDocument.create();
      for (const sheet of sheets) {
        const target = sheet.page
          ? out.addPage((await out.copyPages(src, [sheet.page - 1]))[0])
          : out.addPage([595, 842]);
        if (!sheet.marks.length) continue;
        const { width: w, height: h, x, y } = target.getCropBox(),
          angle = (360 + target.getRotation().angle) % 360;
        const rotated = angle % 180 !== 0;
        const art = layer(sheet.marks, rotated ? w / h : h / w);
        const image = await out.embedPng(art.toDataURL());
        target.drawImage(image, {
          x: x + ([90, 180].includes(angle) ? w : 0),
          y: y + (angle >= 180 ? h : 0),
          width: rotated ? h : w,
          height: rotated ? w : h,
          rotate: degrees(angle),
        });
      }
      const file = new File(
        [new Uint8Array(await out.save({ useObjectStreams: true }))],
        paper.filename.slice(0, -4) + "-edited.pdf",
        { type: "application/pdf" },
      );
      if (index) {
        const id = await indexPDF(
          file,
          msg,
          sheets.map((sheet) =>
            sheet.marks
              .filter((m) => ["Text", "Note"].includes(m.mode))
              .map((m) => m.label)
              .join("\n"),
          ),
        );
        location.assign("/chat?doc=" + id);
      } else save(file, file.name);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const operable = loaded && !busy;
  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      className="editor-av"
      aria-label="PDF editor"
    >
      <div className="bar">
        <button onClick={close} disabled={busy}>
          ← Research
        </button>
        <b className="truncate">{paper.filename}</b>
        <small role="status">{status}</small>
        <button disabled={!operable} onClick={() => output(true)}>
          Index copy
        </button>
        <button
          className="primary"
          disabled={!operable}
          onClick={() => output(false)}
        >
          Download PDF
        </button>
      </div>
      <fieldset disabled={!operable} className="bar">
        {tools.map((t) => (
          <button
            key={t}
            aria-pressed={t === mode}
            onClick={() => {
              pick(t);
              ink(t === "Highlight" ? "#ffce19" : "#302477");
            }}
          >
            {t}
          </button>
        ))}
        <input
          aria-label="Ink"
          value={color}
          type="color"
          onChange={(e) => ink(e.target.value)}
        />
        <button
          disabled={!undo.length}
          onClick={() => {
            commit(undo.at(-1)!, i, false);
            past(undo.slice(0, -1));
            future([...redo, sheets]);
          }}
        >
          Undo
        </button>
        <button
          disabled={!redo.length}
          onClick={() => {
            commit(redo.at(-1)!, i, false);
            future(redo.slice(0, -1));
            past([...undo, sheets]);
          }}
        >
          Redo
        </button>
      </fieldset>
      {(mode === "Text" || mode === "Note") && (
        <input
          placeholder="Type here, then click the page to place text"
          maxLength={180}
          value={label}
          onChange={(e) => type(e.target.value)}
        />
      )}
      <div className="edit-page">
        <div style={{ width: zoom + "%", maxWidth: zoom * 8 }}>
          <canvas ref={bg} />
          <canvas
            aria-label="Draw on page"
            ref={fg}
            onPointerDown={(e) => {
              if (!operable || number !== painted || drawing.current) return;
              if ((mode === "Text" || mode === "Note") && !label.trim()) {
                toast.message("Enter text first");
                return;
              }
              e.currentTarget.setPointerCapture(e.pointerId);
              drawing.current = { mode, color, label, points: [position(e)] };
            }}
            onPointerMove={(e) => {
              const mark = drawing.current;
              if (!mark || !e.currentTarget.hasPointerCapture(e.pointerId))
                return;
              if (mark.mode === "Signature") mark.points.push(position(e));
              else mark.points[1] = position(e);
              draw(e.currentTarget.getContext("2d")!, [...s.marks, mark]);
            }}
            onPointerCancel={() => {
              drawing.current = null;
              draw(fg.current!.getContext("2d")!, s.marks);
            }}
            onPointerUp={(e) => {
              const mark = drawing.current;
              if (!mark) return;
              if (mark.mode !== "Signature") mark.points[1] = position(e);
              drawing.current = null;
              marks([...s.marks, mark]);
            }}
          />
        </div>
      </div>
      <fieldset className="bar" disabled={!operable}>
        <button disabled={!i} onClick={() => page(i - 1)}>
          Previous
        </button>
        <select
          aria-label="Edit page"
          value={i}
          onChange={(e) => page(+e.target.value)}
        >
          {sheets.map((_, j) => (
            <option key={j} value={j}>
              {j + 1} / {sheets.length}
            </option>
          ))}
        </select>
        <button disabled={i === sheets.length - 1} onClick={() => page(i + 1)}>
          Next
        </button>
        <button onClick={() => scale(Math.max(50, zoom - 25))}>−</button>
        {zoom}%
        <button onClick={() => scale(Math.min(250, zoom + 25))}>+</button>
        <button
          onClick={() =>
            commit(
              [
                ...sheets.slice(0, i + 1),
                { page: 0, marks: [] },
                ...sheets.slice(i + 1),
              ],
              i + 1,
            )
          }
        >
          Insert blank
        </button>
        <button
          onClick={() =>
            commit(
              [...sheets.slice(0, i + 1), s, ...sheets.slice(i + 1)],
              i + 1,
            )
          }
        >
          Duplicate
        </button>
        <button
          disabled={!i}
          onClick={() => {
            const next = sheets.slice();
            next.splice(i, 1);
            next.splice(i - 1, 0, s);
            commit(next, i - 1);
          }}
        >
          Move earlier
        </button>
        <button
          disabled={sheets.length <= 1}
          onClick={() => commit(sheets.filter((_, j) => i !== j))}
        >
          Delete page
        </button>
      </fieldset>
      <small>
        Marks are visual overlays. They do not redact underlying content.
        Research the edited copy to refresh its text index. Use page tools for
        rotation and merging.
      </small>
    </dialog>
  );
}
