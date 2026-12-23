// Scores the server's topic guess for other scripts: node bench/assist.mjs [site url]
import { readFileSync, writeFileSync } from "node:fs";
const base = process.argv[2] ?? "http://localhost:3000";
const { items } = JSON.parse(readFileSync(new URL("./data/other-languages.json", import.meta.url)));
const rows = [];
for (const [lang, text, goal] of items) {
  const t = Date.now(), r = await fetch(`${base}/backend/api/v1/intent/assist`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
  const b = await r.json().catch(() => ({})); rows.push({ lang, text, goal, got: r.ok ? b.goal : `error ${r.status}`, seconds: (Date.now() - t) / 1000 });
}
const by = {}; for (const r of rows) { const x = (by[r.lang] ??= { n: 0, right: 0, wrong: 0 }); x.n++; if (r.got === r.goal) x.right++; else if (r.got !== "unknown" && !r.got.startsWith("error")) x.wrong++; }
const out = { model: process.env.LLM_MODEL ?? "see server", byLanguage: by, medianSeconds: rows.map((r) => r.seconds).sort((a, b) => a - b)[rows.length >> 1], rows };
writeFileSync(new URL("./results/other-languages.json", import.meta.url), JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
