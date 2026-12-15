import { copyFileSync, mkdirSync } from "node:fs";
mkdirSync("public/ocr", { recursive: true });
for (const lang of ["eng", "hin"])
  copyFileSync(
    "node_modules/@tesseract.js-data/" +
      lang +
      "/4.0.0_best_int/" +
      lang +
      ".traineddata.gz",
    "public/ocr/" + lang + ".traineddata.gz",
  );
copyFileSync(
  "node_modules/tesseract.js/dist/worker.min.js",
  "public/ocr/worker.min.js",
);
copyFileSync(
  "node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js",
  "public/ocr/tesseract-core-lstm.wasm.js",
);

for (const file of ["pdf.min.mjs", "pdf.worker.min.mjs"])
  copyFileSync("node_modules/pdfjs-dist/build/" + file, "public/ocr/" + file);
