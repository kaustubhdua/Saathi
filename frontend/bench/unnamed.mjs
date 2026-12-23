// Problems that never name the scheme: on-device rules alone, then rules plus the server's model.
// node bench/unnamed.mjs [site url]
import { readFileSync } from "node:fs";
import { reconstruct } from "../lib/engine/intent.mjs";
const base = process.argv[2] ?? "http://localhost:3000";
const rows = [];
const data = JSON.parse(readFileSync(new URL("./data/questions.json", import.meta.url)));
for (const [part, [lang, text, goal]] of [...data.unnamed.map((r) => ["model", r]), ...data.author.unnamed.map((r) => ["author", r])]) {
  const device = reconstruct(text).goal; let model = null, seconds = 0;
  if (device === "unknown") {
    const t = Date.now(), r = await fetch(`${base}/backend/api/v1/intent/assist`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
    model = r.ok ? (await r.json()).goal : `error ${r.status}`; seconds = (Date.now() - t) / 1000;
    if (r.status === 429) { await new Promise((ok) => setTimeout(ok, 61_000)); }
  }
  const got = model ?? device; rows.push({ part, lang, text, goal, device, model, seconds, result: got === goal ? "right" : got === "unknown" || got.startsWith("error") ? "silent" : "wrong" });
}
const sum = (list) => ({ n: list.length, deviceAlone: list.filter((r) => r.device === r.goal).length, deviceWrong: list.filter((r) => r.device !== "unknown" && r.device !== r.goal).length, withModel: list.filter((r) => r.result === "right").length, silent: list.filter((r) => r.result === "silent").length, wrong: list.filter((r) => r.result === "wrong").length });
console.log(JSON.stringify({ model: sum(rows.filter((r) => r.part === "model")), author: sum(rows.filter((r) => r.part === "author")), rows }, null, 1));
