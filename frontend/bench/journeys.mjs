// Simulated people talk to the real engine. The simulator only answers what is asked, in changing languages.
import { readFileSync } from "node:fs";
import { choose, nextQuestion, planFor, QUESTIONS, understand } from "../lib/engine/dialogue.mjs";
import { CLAIMS, NODES, SOURCES } from "../lib/engine/knowledge.mjs";
import { memoryStore, openJourney } from "../lib/engine/journey.mjs";

const SAY = {
  yes: { hi: "हाँ", hry: "हां सै", en: "yes", hinglish: "haan ji" }, no: { hi: "नहीं", hry: "कोनी", en: "no", hinglish: "nahi" },
  unknown: { hi: "पता नहीं", hry: "बेरा कोनी", en: "I don't know", hinglish: "pata nahi" },
  age: { hi: (a) => `${a} साल`, hry: (a) => `${a} साल के सैं`, en: (a) => `${a} years`, hinglish: (a) => `${a} saal` },
  income: { hi: "आमदनी", hry: "आमदनी", en: "the income", hinglish: "income" }, old: { hi: "बुढ़ापा", hry: "बुढ़ापा आळी", en: "old age", hinglish: "budhapa" },
};
const { people } = JSON.parse(readFileSync(new URL("./data/personas.json", import.meta.url)));

async function live([id, opening, goal, person, age, missing, unsure, root, langs, field], switching = true) {
  const j = await openJourney({ store: memoryStore(), device: "bench" });
  let r = understand(j.state, null, opening), asked = 0, tapped = 0; await j.append(r.events);
  const shown = new Set();
  for (let q; asked < 14 && (q = nextQuestion(j.state, r.active)); asked++) {
    const lang = switching ? langs[(asked + 1) % langs.length] : langs[0];
    const kind = QUESTIONS[q].kind;
    const words = q === "field" ? SAY[field ?? "income"][lang] : q === "pension_type" ? SAY.old[lang] : kind === "age" ? SAY.age[lang](age) : SAY[unsure.includes(q) ? "unknown" : missing.includes(q) ? "no" : "yes"][lang];
    const next = understand(j.state, r.active, words, { pending: q });
    if (next.understood) { r = next; await j.append(r.events); continue; }
    if (kind === "choice" && q === "goal") { r = choose(j.state, r.active, q, goal); tapped++; await j.append(r.events); continue; }
    break; // not understood: the person would be stuck, so this counts as a failure
  }
  const plan = planFor(j.state, r.active);
  for (const s of plan.steps) for (const c of [...s.claims, ...s.steps]) shown.add(c);
  for (const g of plan.gates) shown.add(g.claim);
  const got = plan.stop ? "STOP" : plan.nextStep;
  const open = Object.values(j.state.cases);
  return { id, ok: r.active.goal === goal && r.active.person === person && got === root && open.length === 1, asked, tapped, expected: root, got, goal: r.active.goal, person: r.active.person, cases: open.length, claims: [...shown] };
}
// A form asks for every condition and record the goal depends on.
const formLength = (goal, field) => { const plan = planFor({ people: {}, actions: {} }, { goal, field: goal === "family_id_correction" ? field ?? "dob" : null, person: "self" }); return plan.gates.length + plan.steps.filter((s) => QUESTIONS[NODES[s.id].fact]).length; };
export async function runJourneys() {
  const info = [], single = [];
  for (const p of people) { info.push(await live(p)); single.push(await live(p, false)); }
  const mean = (rs) => rs.reduce((a, r) => a + r.asked, 0) / rs.length;
  const claims = [...new Set(info.flatMap((r) => r.claims))];
  const unsourced = claims.filter((c) => !CLAIMS[c]?.quote || !/^https:\/\//.test(SOURCES[CLAIMS[c]?.source]?.url ?? ""));
  return {
    people: people.length, completedSwitchingLanguage: info.filter((r) => r.ok).length, completedOneLanguage: single.filter((r) => r.ok).length,
    questionsMean: mean(info), questionsIfAFormAskedAll: people.reduce((a, [, , goal, , , , , , , field]) => a + formLength(goal, field), 0) / people.length,
    instructionsShown: claims.length, instructionsWithoutSource: unsourced, steps: Object.keys(NODES).length, failures: info.filter((r) => !r.ok).map(({ claims: _, ...r }) => r),
  };
}
if (process.argv[1]?.endsWith("journeys.mjs")) console.log(JSON.stringify(await runJourneys(), null, 1));
