// Self-hosts the paper reader, so photos are read on the device and no CDN is contacted.
import { copyFileSync, mkdirSync } from "node:fs";
const out = new URL("../public/ocr/", import.meta.url), nm = new URL("../node_modules/", import.meta.url);
mkdirSync(out, { recursive: true });
for (const f of ["tesseract.js/dist/worker.min.js", "tesseract.js-core/tesseract-core-lstm.wasm.js", "tesseract.js-core/tesseract-core-simd-lstm.wasm.js", "tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js", "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz", "@tesseract.js-data/hin/4.0.0_best_int/hin.traineddata.gz"])
  copyFileSync(new URL(f, nm), new URL(f.split("/").at(-1), out));
