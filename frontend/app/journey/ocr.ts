import { preparePhoto } from "../../lib/engine/photo.mjs";

// Reads a photo on this device. The photo is not uploaded and not stored.
export const OCR_MB = 7;
let worker: Promise<import("tesseract.js").Worker> | null = null;

async function prepare(file: Blob) {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  try { return preparePhoto(bmp) as HTMLCanvasElement; } finally { bmp.close(); }
}

export async function readPhoto(file: File) {
  worker ??= import("tesseract.js").then(({ createWorker }) => createWorker(["eng", "hin"], 1, { workerPath: "/ocr/worker.min.js", corePath: "/ocr", langPath: "/ocr", workerBlobURL: false }));
  try {
    const { data } = await (await worker).recognize(await prepare(file));
    return { text: data.text, confidence: data.confidence };
  } catch (e) { worker = null; throw e; }
}

export async function fingerprint(file: File) {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
