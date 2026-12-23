// Clarifying dialogue. The next question is a pure function of the twin, so it survives
// reloads, language switches and moving to another device.
import { GOALS, NODES } from "./knowledge.mjs";
import { buildPlan } from "./graph.mjs";
import { parseAge, parseAnswer, reconstruct } from "./intent.mjs";
import { detectLanguage, redactIdentifiers } from "./text.mjs";
import { actionsFor, caseId } from "./twin.mjs";

const q = (en, hi, hry, extra = {}) => ({ text: { en, hi, hry: hry ?? hi }, kind: "yesno", ...extra });

// "Yes" always means the fact holds.
export const QUESTIONS = {
  goal: q("What do you need help with?", "किस काम में मदद चाहिए?", "के काम सै?", { kind: "choice", options: ["old_age_pension", "family_id_correction", "family_id_new", "income_certificate", "caste_certificate", "ration_card", "ayushman_card", "pm_kisan", "bank_seeding"] }),
  pension_type: q("Which pension is it?", "कौन सी पेंशन है?", "कुणसी पेंशन सै?", { kind: "choice", options: ["old_age_pension", "other_pension"] }),
  field: q("What is wrong in the Family ID?", "फैमिली आईडी में क्या गलत है?", "फैमिली आईडी म्ह के गलत सै?", { kind: "choice", options: ["dob", "income", "bank", "caste", "other"] }),
  age_60: q("How old is the person?", "उनकी उम्र कितनी है?", "उनकी उमर कितणी सै?", { kind: "age" }),
  family_id: q("Is there a Family ID (Parivar Pehchan Patra)?", "क्या फैमिली आईडी (परिवार पहचान पत्र) बनी हुई है?", "फैमिली आईडी बण री सै के?"),
  aadhaar_haryana: q("Does every family member have an Aadhaar with a Haryana address?", "क्या परिवार के हर सदस्य के आधार पर हरियाणा का पता है?", "सबके आधार पै हरियाणा का पता सै के?"),
  ppp_age_ok: q("Is the birth date in the Family ID correct?", "क्या फैमिली आईडी में जन्मतिथि सही है?", "फैमिली आईडी म्ह जन्मतिथि सही सै के?"),
  ppp_income_ok: q("Is the income in the Family ID correct?", "क्या फैमिली आईडी में आमदनी सही लिखी है?", "फैमिली आईडी म्ह आमदनी सही लिख राखी सै के?"),
  ppp_bank_ok: q("Is the bank account in the Family ID correct?", "क्या फैमिली आईडी में बैंक खाता सही है?", "फैमिली आईडी म्ह बैंक खाता सही सै के?"),
  ppp_caste_ok: q("Is the caste in the Family ID verified?", "क्या फैमिली आईडी में जाति सत्यापित है?", "फैमिली आईडी म्ह जाति सत्यापित सै के?"),
  income_under_3l: q("Is the couple's total income ₹3 lakh a year or less?", "क्या पति-पत्नी की कुल आमदनी साल में ₹3 लाख या उससे कम है?", "दोनूआं की आमदनी साल म्ह ₹3 लाख तै कम सै के?"),
  oa_consent: q("Has the welfare office taken consent for the allowance?", "क्या समाज कल्याण दफ़्तर ने भत्ते के लिए सहमति ले ली है?", "समाज कल्याण आळां नै सहमति ले ली सै के?"),
  bank_seeded: q("Is Aadhaar linked with the bank account for payments?", "क्या बैंक खाते से भुगतान के लिए आधार जुड़ा है?", "बैंक खाते तै आधार जुड़ रया सै के?"),
  pmk_registered: q("Is the farmer registered in PM-KISAN?", "क्या पीएम किसान में पंजीकरण है?", "पीएम किसान म्ह नाम चढ़ रया सै के?"),
  pmk_ekyc_ok: q("Is PM-KISAN eKYC done?", "क्या पीएम किसान की eKYC हो चुकी है?", "पीएम किसान की eKYC हो ली सै के?"),
  pmk_land_ok: q("Is the land record linked to PM-KISAN?", "क्या ज़मीन का रिकॉर्ड पीएम किसान से जुड़ा है?", "जमीन का रिकॉर्ड पीएम किसान तै जुड़ रया सै के?"),
};

function ancestors(id, acc = new Set()) {
  for (const e of NODES[id].requires) if (!acc.has(e.node)) { acc.add(e.node); ancestors(e.node, acc); }
  return acc;
}
/** Facts still worth asking, conditions first, then in prerequisite order. */
function candidates(plan, facts) {
  const seen = (f) => facts[f] && !facts[f].conflict;
  const nodes = plan.steps.filter((s) => s.state !== "done" && NODES[s.id].kind !== "outcome" && QUESTIONS[NODES[s.id].fact] && !seen(NODES[s.id].fact));
  const askable = nodes.filter((s) => {
    const dependants = plan.steps.filter((o) => NODES[o.id].requires.some((e) => e.node === s.id));
    const blockedByKnownNo = [...ancestors(s.id)].some((a) => facts[NODES[a].fact]?.value === "no");
    if (blockedByKnownNo) return false;
    // A paper only matters once the record it feeds is known to be missing.
    if (NODES[s.id].kind === "document") return dependants.some((d) => facts[NODES[d.id].fact]?.value === "no");
    return true;
  }).map((s) => ({ fact: NODES[s.id].fact }));
  return [...plan.gates.filter((g) => !seen(g.fact)).map((g) => ({ fact: g.fact })), ...askable];
}

/** The next focused question for a case, or null when the plan can act without one. */
export function nextQuestion(state, c) {
  if (!c || c.goal === "unknown") return "goal";
  if (c.goal === "pension") return "pension_type";
  if (c.goal === "other_pension") return null;
  if (c.goal === "family_id_correction" && !c.field) return "field";
  const facts = state.people[c.person]?.facts ?? {};
  const plan = buildPlan({ goal: c.goal, field: c.field, facts, actions: actionsFor(state, c.person) });
  if (plan.stop) return null;
  const pinned = plan.steps.some((s) => s.state === "waiting" || (s.state === "now" && facts[NODES[s.id].fact]?.value === "no" && NODES[s.id].requires.every((e) => facts[NODES[e.node].fact]?.value === "yes" || plan.steps.find((o) => o.id === e.node)?.state === "done")));
  // A known missing record whose own prerequisites are settled is the root cause: stop asking.
  if (pinned) return null;
  return candidates(plan, facts)[0]?.fact ?? null;
}

export function planFor(state, c) {
  return buildPlan({ goal: c.goal, field: c.field, facts: state.people[c.person]?.facts ?? {}, actions: actionsFor(state, c.person) });
}

// Plain Hindi words are also Haryanvi words, so one neutral sentence does not end a Haryanvi conversation.
export const replyLanguage = (text, previous = "hi") => previous === "hry" && detectLanguage(text) === "hi" ? "hry" : ({ en: "en", hi: "hi", mixed: "hi", hinglish: "hi", hry: "hry" })[detectLanguage(text)] ?? previous;

/** Facts carry `base`, the version the writer saw, so concurrent edits are detected later. */
export function factEvent(state, person, key, value, source, detail) {
  return { type: "FACT", data: { person, key, value, source, base: state.people[person]?.facts[key]?.hlc ?? null, ...(detail ? { detail } : {}) } };
}

/**
 * One user turn. Returns events to append and the case that is now active.
 * Nothing here talks to a network, so it works offline.
 */
export function understand(state, active, text, { pending = null, frame = null } = {}) {
  const source = { kind: "user" };
  const f = frame ?? reconstruct(text);
  const events = [{ type: "TURN", data: { role: "user", text: redactIdentifiers(text), lang: f.language } }];
  const answer = parseAnswer(text);
  let c = active;

  const open = (goal, field, symptom) => {
    const person = f.beneficiary ?? c?.person ?? "self";
    const data = { person, goal, field: field ?? null, symptom: symptom ?? null, evidence: f.evidence };
    c = { ...data, id: caseId(person, goal, field) };
    events.push({ type: "CASE", data });
    return c;
  };
  const replace = (goal, field) => {
    const old = active;
    open(goal, field, old?.symptom ?? f.symptom);
    if (old && old.id !== c.id) events.push({ type: "CASE_CLOSED", data: { id: old.id } });
  };

  if (pending === "pension_type") {
    const g = reconstruct(`पेंशन ${text}`).goal;
    if (g !== "pension") { replace(g, null); return { events, active: c, understood: true, frame: f }; }
  }
  if (pending === "field") {
    const field = reconstruct(`family id ${text}`).field;
    if (field) { replace("family_id_correction", field); events.push(...fieldFact(state, c)); return { events, active: c, understood: true, frame: f }; }
  }

  // Naming a wrong record while a benefit is open explains the cause; it is not a new goal.
  const isCause = active && !["unknown", "family_id_correction", "family_id_new"].includes(active.goal) && ["family_id_correction", "family_id_new"].includes(f.goal) && !(f.beneficiary && f.beneficiary !== active.person);
  const sameGoal = active && (f.goal === active.goal || (f.goal === "pension" && active.goal === "old_age_pension"));
  const newPerson = f.beneficiary && active && f.beneficiary !== active.person;
  if (f.goal !== "unknown" && !isCause && (!sameGoal || newPerson)) {
    if (active?.goal === "unknown" || active?.goal === "pension") replace(f.goal, f.goal === "family_id_correction" ? f.field : null);
    else open(f.goal, f.goal === "family_id_correction" ? f.field : null, f.symptom);
  }
  if (!c) { open("unknown", null, null); return { events, active: c, understood: false, frame: f }; }

  const facts = { ...f.facts };
  if (pending && QUESTIONS[pending]) {
    const kind = QUESTIONS[pending].kind;
    if (kind === "yesno" && !(pending in facts) && answer) facts[pending] = answer;
    if (kind === "age") {
      const age = parseAge(text);
      if (age !== null) facts.age_60 = age >= 60 ? "yes" : "no";
      else if (answer === "unknown") facts.age_60 = "unknown";
    }
  }
  const age = parseAge(text);
  for (const [key, value] of Object.entries(facts)) events.push(factEvent(state, c.person, key, value, source, key === "age_60" && age !== null ? { age } : undefined));
  if (c.goal === "family_id_correction" && f.goal === c.goal && c.field) for (const e of fieldFact(state, c)) if (!(e.data.key in facts)) events.push(e);
  return { events, active: c, understood: f.goal !== "unknown" || Object.keys(facts).length > 0, frame: f };
}

function fieldFact(state, c) {
  const key = { dob: "ppp_age_ok", income: "ppp_income_ok", bank: "ppp_bank_ok", caste: "ppp_caste_ok", other: "ppp_other_ok" }[c.field];
  return key ? [factEvent(state, c.person, "family_id", "yes", { kind: "user" }), factEvent(state, c.person, key, "no", { kind: "user" })] : [];
}

/** A tapped answer: same effect as a spoken one, no parsing needed. */
export function choose(state, active, pending, value) {
  if (pending === "goal" || pending === "pension_type") {
    const person = active?.person ?? "self";
    const data = { person, goal: value, field: null, symptom: active?.symptom ?? null, evidence: [] };
    const c = { ...data, id: caseId(person, value, null) };
    return { events: [{ type: "CASE", data }, ...(active && active.id !== c.id ? [{ type: "CASE_CLOSED", data: { id: active.id } }] : [])], active: c };
  }
  if (pending === "field") {
    const data = { person: active.person, goal: "family_id_correction", field: value, symptom: "wrong_data", evidence: [] };
    const c = { ...data, id: caseId(active.person, data.goal, value) };
    return { events: [{ type: "CASE", data }, { type: "CASE_CLOSED", data: { id: active.id } }, ...fieldFact(state, c)], active: c };
  }
  return { events: [factEvent(state, active.person, pending, value, { kind: "user" })], active };
}

export const goalTitle = (goal, lang) => GOALS[goal].title[lang === "en" ? "en" : "hi"];
