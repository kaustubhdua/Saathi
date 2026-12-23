import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { reconstruct } from "../lib/engine/intent.mjs";

export function runIntent(name) {
  const raw = readFileSync(new URL(`./data/${name}.json`, import.meta.url));
  const { items } = JSON.parse(raw);
  const byLang = {};
  const misses = [];
  let goalOk = 0, symptomOk = 0, both = 0;
  for (const [lang, text, goal, symptom] of items) {
    const r = reconstruct(text);
    const g = r.goal === goal, s = symptom === "*" || r.symptom === symptom;
    goalOk += g; symptomOk += s; both += g && s;
    const b = (byLang[lang] ??= { n: 0, goal: 0, both: 0 });
    b.n++; b.goal += g; b.both += g && s;
    if (!g || !s) misses.push({ lang, text, expected: [goal, symptom], got: [r.goal, r.symptom] });
  }
  return { set: name, sha256: createHash("sha256").update(raw).digest("hex"), n: items.length, goalAccuracy: goalOk / items.length, symptomAccuracy: symptomOk / items.length, bothAccuracy: both / items.length, byLang, misses };
}
if (process.argv[1]?.endsWith("intent.mjs")) for (const s of process.argv.slice(2)) console.log(JSON.stringify(runIntent(s), null, 1));
