// Asks a local model (not the author of the lexicon) for citizen utterances.
// Output is raw: labels are reviewed by hand, blind to engine predictions, before scoring.
import { writeFileSync } from "node:fs";
const MODEL = process.env.BENCH_MODEL ?? "qwen2.5-coder:7b";
const SCENARIOS = [
  ["old_age_pension", "no_response", "applied for old age pension for a parent months ago and got no reply"],
  ["old_age_pension", "stopped", "an elderly relative's old age pension used to come but has now stopped"],
  ["old_age_pension", "not_started", "wants to start the old age pension for a grandparent, does not know how"],
  ["old_age_pension", "rejected", "old age pension application was rejected"],
  ["family_id_correction", "wrong_data", "the date of birth is wrong in the Haryana Family ID (Parivar Pehchan Patra)"],
  ["family_id_correction", "wrong_data", "the income shown in the Family ID is wrong"],
  ["family_id_new", "not_started", "the family has no Family ID and wants to make one"],
  ["income_certificate", "not_started", "needs an income certificate"],
  ["income_certificate", "no_response", "applied for an income certificate and it is pending"],
  ["caste_certificate", "not_started", "needs a caste certificate for a child's admission"],
  ["pm_kisan", "payment_missing", "the PM Kisan instalment has not arrived in the bank"],
  ["ration_card", "not_started", "wants a new ration card"],
  ["ayushman_card", "not_started", "wants an Ayushman health card"],
  ["bank_seeding", "not_started", "wants to link Aadhaar with the bank account"],
  ["unknown", null, "an unrelated everyday question such as weather, train time, electricity or a recipe"],
];
const LANGS = { hi: "Hindi in Devanagari script", hinglish: "Hindi written in Roman letters, as in WhatsApp messages", en: "simple Indian English" };
const out = [];
for (const [goal, symptom, situation] of SCENARIOS) for (const [lang, name] of Object.entries(LANGS)) {
  const r = await fetch("http://127.0.0.1:11434/api/chat", { method: "POST", body: JSON.stringify({
    model: MODEL, stream: false, format: { type: "object", properties: { sentences: { type: "array", items: { type: "string" }, minItems: 4, maxItems: 4 } }, required: ["sentences"] },
    options: { temperature: 0.9, seed: 7 },
    messages: [{ role: "user", content: `Write 4 different short spoken sentences by villagers in Haryana, India, in ${name}. Situation: ${situation}. Vary the wording, who the person is, and what is left out. Real speech, no greetings. Return JSON {"sentences": [...]}.` }] }) });
  const body = await r.json();
  if (body.error) throw new Error(body.error);
  for (const s of JSON.parse(body.message.content).sentences) out.push([lang, s, goal, symptom]);
  console.error(goal, lang);
}
writeFileSync(process.argv[2], JSON.stringify({ model: MODEL, items: out }, null, 1));
