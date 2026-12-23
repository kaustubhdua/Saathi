// Renders the fictional papers in Chrome, damages them, reads them with the same OCR data the app ships, and scores the fields.
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { createWorker } from "tesseract.js";
import { analyse } from "../lib/engine/documents.mjs";
import { preparePhoto } from "../lib/engine/photo.mjs";
import { CONDITIONS, fixtures, page as sheet } from "./documents/fixtures.mjs";

const out = fileURLToPath(new URL("./documents/images/", import.meta.url));
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
const worker = await createWorker(["eng", "hin"], 1, { langPath: fileURLToPath(new URL("../public/ocr", import.meta.url)), cacheMethod: "none", gzip: true });
const rows = [];
for (const [condition, style] of Object.entries(CONDITIONS)) {
  const scale = condition === "low_resolution" ? 0.6 : 1.6;
  const ctx = await browser.newContext({ viewport: { width: 980, height: 740 }, deviceScaleFactor: scale });
  const p = await ctx.newPage(), helper = await ctx.newPage();
  for (const f of fixtures) {
    await p.setContent(sheet(f.html, style));
    const shot = await p.screenshot(condition === "clean" ? { path: `${out}${f.id}.png` } : {});
    // The app's own preparation step, run in Chrome.
    const url = await helper.evaluate(async ([b64, fn]) => {
      const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
      return (0, eval)(`(${fn})`)(bmp).toDataURL("image/png");
    }, [shot.toString("base64"), preparePhoto.toString()]);
    const { data } = await worker.recognize(Buffer.from(url.split(",")[1], "base64"));
    const r = analyse(data.text);
    const fields = Object.entries(f.expect).map(([k, want]) => { const got = r.fields[k]?.value; return { field: k, ok: want instanceof RegExp ? want.test(got ?? "") : got === want, missing: got === undefined, want: String(want), got }; });
    rows.push({ id: f.id, condition, kindOk: r.kind === f.kind, kind: r.kind, fields });
  }
  await ctx.close();
}
await worker.terminate(); await browser.close();
const stat = (rs) => { const fs = rs.flatMap((r) => r.fields); return { papers: rs.length, typeCorrect: rs.filter((r) => r.kindOk).length, fields: fs.length, fieldsCorrect: fs.filter((f) => f.ok).length, fieldsLeftBlank: fs.filter((f) => f.missing).length, fieldsWrong: fs.filter((f) => !f.ok && !f.missing).length }; };
const result = { overall: stat(rows), byCondition: Object.fromEntries(Object.keys(CONDITIONS).map((c) => [c, stat(rows.filter((r) => r.condition === c))])), problems: rows.flatMap((r) => [...(r.kindOk ? [] : [{ id: r.id, condition: r.condition, kind: r.kind }]), ...r.fields.filter((f) => !f.ok).map((f) => ({ id: r.id, condition: r.condition, ...f }))]) };
writeFileSync(new URL(`./results/${process.argv[2] ?? "documents"}.json`, import.meta.url), JSON.stringify(result, null, 1));
console.log(JSON.stringify({ overall: result.overall, byCondition: result.byCondition }), "\n" + result.problems.map((x) => JSON.stringify(x)).join("\n"));
