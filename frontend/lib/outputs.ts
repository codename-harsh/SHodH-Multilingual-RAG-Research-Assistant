export function save(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export function latex(s: string) {
  const escape: Record<string, string> = {
    "\\": "\\textbackslash{}",
    "~": "\\textasciitilde{}",
    "^": "\\textasciicircum{}",
  };
  return (
    "\\documentclass{article}\n\\usepackage{fontspec}\n\\begin{document}\n" +
    s
      .replace(/[\\{}#$%&_~^]/g, (c) => escape[c] || "\\" + c)
      .replace(/\n/g, "\n\n") +
    "\n\\end{document}"
  );
}
export async function download(text: string, kind: string) {
  const name = "ANVYRITH-" + Date.now() + "." + kind;
  if (kind === "docx") {
    const { Document, Packer, Paragraph } = await import("docx");
    save(
      await Packer.toBlob(
        new Document({
          sections: [
            { children: text.split("\n").map((t) => new Paragraph(t)) },
          ],
        }),
      ),
      name,
    );
  } else if (kind === "pptx") {
    const { default: Ppt } = await import("pptxgenjs");
    const ppt = new Ppt();
    ppt.layout = "LAYOUT_WIDE";
    for (const group of text.split(/\n\s*\n/).filter((s) => s.trim())) {
      const [title, ...lines] = group.split("\n");
      const body = [title.slice(90), ...lines].join("\n").trim();
      for (let j = 0; j < Math.max(body.length, 1); j += 650) {
        const slide = ppt.addSlide();
        slide.background = { color: "0D2141" };
        slide.addText("ANVYRITH     /     RESEARCH STUDIO", {
          x: 0.75,
          y: 0.48,
          w: 11,
          h: 0.35,
          fontSize: 13,
          color: "9CD5FF",
          bold: true,
        });
        slide.addText(title.slice(0, 90), {
          x: 0.75,
          y: 1.1,
          w: 11.8,
          h: 1.5,
          fontSize: 31,
          color: "FFFFFF",
          fit: "shrink",
        });
        slide.addText(body.slice(j, j + 650), {
          x: 0.75,
          y: 2.85,
          w: 11.8,
          h: 3.95,
          fontSize: 20,
          fit: "shrink",
          color: "E1EDFF",
          valign: "top",
        });
      }
    }
    await ppt.writeFile({ fileName: name });
  } else if (kind === "pdf") {
    const w = window.open("", "_blank");
    if (!w) throw Error("Allow the print window to save a PDF.");
    w.opener = null;
    w.document.title = "ANVYRITH";
    const article = w.document.createElement("article");
    article.style.cssText =
      "white-space:pre-wrap;overflow-wrap:anywhere;font:16px/1.7 sans-serif;margin:32px";
    article.textContent = text;
    w.document.body.appendChild(article);
    w.print();
  } else
    save(
      new Blob([kind === "tex" ? latex(text) : text], {
        type: "text/plain;charset=utf-8",
      }),
      name,
    );
}
export function pages(spec: string, count: number) {
  const result: number[] = [];
  for (const range of spec.split(",")) {
    const m = range.trim().match(/^(\d+)(?:-(\d+))?$/);
    if (!m) throw Error("Use page numbers or ranges, for example 3, 1-2.");
    const a = Number(m[1]),
      b = Number(m[2] || a);
    if (a < 1 || b > count || b < a || result.length + b - a >= 600)
      throw Error("Choose valid pages, up to 600.");
    for (let i = a; i <= b; i++) result.push(i - 1);
  }
  return result;
}
export async function editPDF(
  file: Blob,
  spec: string,
  rotation: number,
  merge?: File,
) {
  const { PDFDocument, degrees } = await import("pdf-lib");
  const src = await PDFDocument.load(await file.arrayBuffer()),
    out = await PDFDocument.create();
  const selected = await out.copyPages(src, pages(spec, src.getPageCount()));
  for (const p of selected) {
    p.setRotation(degrees((p.getRotation().angle + rotation) % 360));
    out.addPage(p);
  }
  if (merge) {
    if (merge.size > 25 * 1024 * 1024) throw Error("Append a PDF up to 25 MB.");
    const extra = await PDFDocument.load(await merge.arrayBuffer());
    for (const p of await out.copyPages(extra, extra.getPageIndices()))
      out.addPage(p);
  }
  const buf = await out.save();
  save(
    new Blob([new Uint8Array(buf)], { type: "application/pdf" }),
    "ANVYRITH-edited.pdf",
  );
}
