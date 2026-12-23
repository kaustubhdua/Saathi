// Scores sourced question answering on questions written by another model: node bench/questions.mjs
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { answerQuestion } from "../lib/engine/ask.mjs";

export function runQuestions(answer = answerQuestion, part = "model", file = "questions") {
  const raw = readFileSync(new URL(`./data/${file}.json`, import.meta.url));
  const data = JSON.parse(raw), rows = (part === "author" ? data.author : data).questions.map(([lang, text, goal, topic]) => {
    const a = answer(text, null, "en"), want = goal === "none" ? null : `${goal}/${topic}`, got = a ? `${a.goal}/${a.topic}` : null;
    // A wrong answer is worse than none: it is counted apart.
    return { lang, text, want, got, result: got === want ? "right" : got === null ? "silent" : "wrong" };
  });
  const count = (list) => Object.fromEntries(["right", "silent", "wrong"].map((k) => [k, list.filter((r) => r.result === k).length]));
  return { sha256: createHash("sha256").update(raw).digest("hex"), n: rows.length, ...count(rows), byLang: Object.fromEntries([...new Set(rows.map((r) => r.lang))].map((l) => [l, count(rows.filter((r) => r.lang === l))])), misses: rows.filter((r) => r.result !== "right") };
}
if (process.argv[1]?.endsWith("questions.mjs")) {
  // An older engine file can be scored too: node bench/questions.mjs path/to/ask.mjs
  const old = process.argv[2] ? (await import(`file:///${process.argv[2]}`)).answerQuestion : answerQuestion;
  console.log(JSON.stringify({ model: runQuestions(old), author: runQuestions(old, "author"), second: runQuestions(old, "model", "questions-second") }, null, 1));
}
