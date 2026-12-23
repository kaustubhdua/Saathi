// Asks a local model, which has not seen the lexicon, for (1) questions and (2) problems that never name the scheme.
// Labels come from the scenario and are reviewed by hand before anything is scored: node bench/generate-questions.mjs out.json
import { writeFileSync } from "node:fs";
const MODEL = process.env.BENCH_MODEL ?? "qwen2.5-coder:7b";
const ASK = [
  ["family_id_correction", "fee", "asking whether correcting the Family ID (Parivar Pehchan Patra) costs money"],
  ["family_id_correction", "where", "asking which place to go to for correcting the Family ID"],
  ["family_id_correction", "phone", "asking for the Family ID helpline phone number"],
  ["family_id_new", "documents", "asking which documents are needed to make a new Family ID"],
  ["old_age_pension", "amount", "asking how much money the old age pension gives every month"],
  ["old_age_pension", "age", "asking at what age the old age pension starts"],
  ["old_age_pension", "documents", "asking which papers are needed for the old age pension"],
  ["old_age_pension", "when", "asking how long it takes for the old age pension to start"],
  ["old_age_pension", "form", "asking whether an application form must be filled for the old age pension"],
  ["income_certificate", "where", "asking where to apply for an income certificate"],
  ["income_certificate", "valid", "asking how long an income certificate stays valid"],
  ["caste_certificate", "fee", "asking what the fee is for a caste certificate"],
  ["ayushman_card", "eligible", "asking who is eligible for an Ayushman card"],
  ["pm_kisan", "status", "asking how to check the status of the PM Kisan instalment"],
  ["pm_kisan", "why", "asking why the PM Kisan money did not come"],
  ["none", "none", "asking an everyday question about trains, recipes, cricket or electricity"],
];
const HARD = [
  ["old_age_pension", "a villager says an old parent past sixty should be getting monthly money from the government but it does not come; the words pension and allowance are never used"],
  ["pm_kisan", "a farmer says the two thousand rupees that came every four months to farmers did not come; the scheme is never named"],
  ["ration_card", "a family says the cheap wheat depot refuses to give them grain because they have no card; the word ration is never used"],
  ["ayushman_card", "a villager says the hospital asked for the free treatment card of five lakh rupees and they do not have it; the word Ayushman is never used"],
  ["bank_seeding", "a person says the bank told them their twelve digit identity number is not joined to their passbook"],
  ["unknown", "a villager complains about something no welfare office handles, such as a broken road, a stray cow, or a phone recharge"],
];
const LANGS = { hi: "Hindi in Devanagari script", hinglish: "Hindi written in Roman letters, as in WhatsApp messages", en: "simple Indian English" };
// BENCH_LANGS=en,hinglish and BENCH_SEED make a second set; the model's Hindi is mostly unusable.
const SEED = Number(process.env.BENCH_SEED ?? 41), WANT = (process.env.BENCH_LANGS ?? "hi,hinglish,en").split(",");
const out = { questions: [], unnamed: [] };
for (const [kind, rows] of [["questions", ASK], ["unnamed", HARD]]) for (const row of rows) for (const [lang, name] of Object.entries(LANGS).filter(([l]) => WANT.includes(l))) {
  const r = await fetch("http://127.0.0.1:11434/api/chat", { method: "POST", body: JSON.stringify({ model: MODEL, stream: false,
    format: { type: "object", properties: { sentences: { type: "array", items: { type: "string" }, minItems: 4, maxItems: 4 } }, required: ["sentences"] }, options: { temperature: 0.9, seed: SEED },
    messages: [{ role: "user", content: `Write 4 different short spoken sentences by villagers in Haryana, India, in ${name}. Situation: ${row.at(-1)}. Vary the wording. Real speech, no greetings. Return JSON {"sentences": [...]}.` }] }) });
  const body = await r.json(); if (body.error) throw new Error(body.error);
  for (const s of JSON.parse(body.message.content).sentences) out[kind].push([lang, s, ...row.slice(0, -1)]);
  console.error(kind, row[0], row[1].slice(0, 12), lang);
}
writeFileSync(process.argv[2], JSON.stringify({ model: MODEL, ...out }, null, 1));
