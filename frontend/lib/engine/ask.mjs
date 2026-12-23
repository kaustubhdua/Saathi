// Answers a question only from the checked, sourced facts. When there is no such fact it says so.
import { CLAIMS, GOALS, SOURCE_CONFLICTS, claimView } from "./knowledge.mjs";
import { reconstruct } from "./intent.mjs";
import { compile, findPhrase, tokenize } from "./text.mjs";

const ASKING = compile("क्या|के करणा|के करना|के चाहिए|के होगा|कब|कद|कहाँ|कहां|कित|कैसे|कैसै|क्यूकर|क्यूंकर|कितना|कितनी|कितने|कितणा|कितणी|कितणे|कौन|किन|कौनसा|कौनसे|कोण|किसको|किसे|क्यों|बताओ|बताइए|बता दो|what|which|when|where|how|who|why|tell me|let me know|need to know|is there|kya|kab|kahan|kahaan|kaha|kaise|kitna|kitni|kitne|kaun|kon|kis|kisko|kyon|kyu|batao|bataiye|bataye");
// "Is it free?" asks; "my papers are at home" does not. These count only as the first word.
const OPENERS = compile("is|are|do|does|did|can|could|should|will|would|may");
// Order matters: the narrower topic is tried first.
const TOPICS = Object.entries({
  phone: "हेल्पलाइन|हेल्पलाईन|फोन नंबर|किस नंबर|नंबर पर|कॉल|helpline|help line|phone number|contact number|koi number|कोई नंबर|which number|what number|call|toll free|helpline number|kis number",
  complain: "शिकायत|शिकायत कहाँ|complaint|complain|grievance|shikayat|नहीं सुन*|not listening|nahi sun*",
  fee: "फीस|शुल्क|चार्ज|भुगतान|मुफ्त|मुफ़्त|फ्री|खर्च|खर्चा|पैसे लग*|पैसा लग*|पीसे लाग*|पैसे दे*|रिश्वत|fee|fees|free of cost|is free|for free|free|cost|charge|charges|kharcha|kharch|paise lag*|paisa lag*|muft|bribe|pay for|pay to|pay any|have to pay|paying",
  valid: "वैध|मान्य|कब तक चल*|कितने दिन चल*|कितने साल चल*|कितने समय तक|valid|validity|invalid|expiry date|expire|expires|expiration|expiry|kab tak chal*|kitne din chal*|कितने समय चल*|last for|good for",
  ekyc: "ईकेवाईसी|ई केवाईसी|केवाईसी|ekyc|e kyc|kyc",
  status: "know if|check if|verify|status dekh|स्थिति|स्टेटस|कैसे पता|कैसे देख*|कहाँ देख*|status|check online|track|kaise pata|kaise dekh*|kahan dekh*",
  documents: "कागज|कागजात|दस्तावेज|दस्तावेज़|डॉक्यूमेंट|प्रूफ|कागजातें|कागद|document|documents|paper|papers|files|proof|kagaz|kagaj|kagjat|dastavej|dastavez|docs",
  form: "फॉर्म|फार्म|आवेदन पत्र|form|forms|application form|submit an application|need to apply",
  amount: "कितनी पेंशन|कितना पैसा मिल*|कितने पैसे मिल*|कितना मिल*|कितनी मिल*|कितने मिल*|कितणी मिल*|कितणे मिल*|कितने रुपये|कितनी राशि|कितना भत्ता|राशि|amount|how much money|how much pension|how much will|how much does|how much do|how much is|kitna milta|kitne milte|kitna milega|kitni pension|kitna paisa mil*|kitne paise mil*|kitna paisa ho*|कितना पैसा हो*|कितना खर्च|कितना होगा|per month|monthly|a month|pension kitna|pension kitni|kitna hai|kitni hai|kitna ho*|kitni ho*|कितना हो*|महीने के कितने",
  income: "आय सीमा|आमदनी की सीमा|कितनी आमदनी|कितनी आय|income limit|maximum income|how much income|income should|income can|kitni income|kitni aay|earn",
  age: "कितनी उम्र|कितने साल|कितनी आयु|किस उम्र|उम्र कितनी|कितणी उमर|what age|how old|age limit|minimum age|age required|kitni umar|kitni age|kitne saal|kis umar|60 se|65 se|60 साल मे|60 में",
  eligible: "किन लोगों|पात्र|पात्रता|योग्य|किसको मिल*|किसे मिल*|कौन ले|कौन कौन|हकदार|who all|eligible|eligibility|qualify|qualifies|who can|who gets|who is|kisko mil*|kise mil*|kaun le|patrata|criteria",
  self: "घर बैठे|खुद|ऑनलाइन|मोबाइल से|online|myself|at home|from home|on my phone|khud|ghar baithe|website|portal|वेबसाइट|पोर्टल",
  when: "कब|कद|कितने दिन|कितणे दिन|कितना समय|कितना टाइम|कितने महीने|when|how long|how many days|how soon|timeline|how much time|kab|kitne din|kitna time|kitna samay",
  where: "कहाँ|कहां|कित|किस दफ्तर|किस जगह|किसके पास|कौन से दफ्तर|where|go to|which office|which place|the place|kis jagah|whom|who do i|who should i|kahan|kahaan|kaha|kis office|kiske paas",
  how: "के करणा|के करना|क्या करना|kya karna|what should i do|कैसे|कैसै|क्यूकर|क्यूंकर|how do|how can|how to|how|kaise|process|procedure|प्रक्रिया|steps",
  why: "क्यों|क्यूं|why|kyon|kyu|kyun|कारण|reason",
}).map(([k, v]) => [k, compile(v)]);

const LASTS = compile("last|lasts|तक|tak|बाकी|baki|चलता|चलेगा|chalta|chalega|run out");
const DURATION = compile("kitna time|kitna samay|kitne din|कितना समय|कितना टाइम|कितने दिन");
const FAMILY = { where: ["ppp_assisted_fix", "ppp_self_fix"], how: ["ppp_assisted_fix", "ppp_self_fix"], self: ["ppp_self_fix"], fee: ["ppp_free"], phone: ["ppp_helpline"], complain: ["ppp_grievance", "ppp_helpline"] };
const FACTS = {
  old_age_pension: { amount: ["oa_amount"], age: ["oa_age"], income: ["oa_income"], eligible: ["oa_age", "oa_income", "oa_ppn_required"], documents: ["oa_age_proof", "oa_ppn_required"], form: ["oa_no_form"], when: ["oa_pension_id"], status: ["oa_status"], how: ["oa_no_form", "oa_data_decides", "oa_consent"], where: ["oa_consent", "oa_no_form"], self: ["oa_no_form", "oa_status"], phone: ["ppp_helpline"], complain: ["cpg_lodge", "cpg_time"], why: ["oa_data_decides", "ppp_grievance"] },
  family_id_correction: { ...FAMILY },
  family_id_new: { ...FAMILY, where: ["ppp_where"], how: ["ppp_where", "ppp_signed"], documents: ["ppp_aadhaar", "ppp_signed"], form: ["ppp_signed"] },
  income_certificate: { where: ["inc_where"], how: ["inc_requires", "inc_where"], self: ["inc_where"], valid: ["inc_validity"], documents: ["inc_requires"], eligible: ["inc_requires"], why: ["inc_requires"], phone: ["ppp_helpline"] },
  caste_certificate: { where: ["caste_where"], how: ["caste_requires", "caste_where"], self: ["caste_where"], documents: ["caste_requires"], eligible: ["caste_requires"], why: ["caste_requires"], phone: ["ppp_helpline"] },
  ration_card: { where: ["ration_where"], how: ["ration_requires", "ration_where"], self: ["ration_where"], documents: ["ration_requires"], eligible: ["ration_where", "ration_requires"], status: ["ration_where"], why: ["ration_members"], phone: ["ppp_helpline"] },
  ayushman_card: { where: ["ayush_where"], how: ["ayush_requires", "ayush_where"], self: ["ayush_where"], eligible: ["ayush_requires"], income: ["ayush_requires"], documents: ["ayush_requires"], why: ["ayush_requires"], phone: ["ppp_helpline"] },
  pm_kisan: { status: ["pmk_status"], why: ["pmk_failure", "pmk_status"], ekyc: ["pmk_ekyc"], how: ["pmk_register", "pmk_ekyc", "pmk_land"], self: ["pmk_register"], where: ["pmk_register"], documents: ["pmk_seeding", "pmk_land"], eligible: ["pmk_land", "pmk_seeding", "pmk_ekyc"], complain: ["cpg_lodge", "cpg_time"] },
  bank_seeding: { why: ["pmk_seeding", "pmk_failure"] },
};
// Where official pages disagree, the answer must say so.
const DISPUTED = { amount: "oa_amount", form: "oa_route", how: "oa_route", self: "oa_route" };
const NAMES = { ...Object.fromEntries(Object.entries(GOALS).map(([k, v]) => [k, v.title])) };

/**
 * null: not a question about a service Saathi has facts for.
 * claims: [] means it was understood, and no checked fact covers it.
 */
export function answerQuestion(text, currentGoal = null, lang = "hi") {
  // "bank ne kaha" is "the bank said"; it sounds like "kahan", "where".
  const tokens = tokenize(text).filter((t, i, all) => !(t.key === "kaha" && all[i - 1]?.key === "ne"));
  if (!/[?？]/.test(text) && !findPhrase(tokens, ASKING) && !findPhrase(tokens.slice(0, 1), OPENERS)) return null;
  const frame = reconstruct(text);
  const settle = (g) => (g === "pension" ? "old_age_pension" : g); // the answer is titled, so the reader sees which pension
  const named = settle(frame.goal), open = settle(currentGoal);
  let goal = FACTS[named] ? named : named === "unknown" && FACTS[open] ? open : null;
  if (!goal) return null;
  // "Papers were given, what happened?" reports a problem. It does not ask what papers are needed.
  const report = ["no_response", "rejected", "stopped", "payment_missing", "wrong_data", "lost_reference"].includes(frame.symptom);
  let topic = TOPICS.find(([, p]) => findPhrase(tokens, p))?.[0] ?? null;
  const certificate = goal.endsWith("_certificate");
  // For work that pays nothing, "how much" means "what does it cost".
  if (topic === "amount" && (certificate || goal.startsWith("family_id"))) topic = "fee";
  if (topic === "amount" && findPhrase(tokens, DURATION)) topic = "when"; // "kitna time" is a wait, not a sum
  if (report && ["documents", "when", "how", "form", "why", "where", "age", "amount", "status"].includes(topic) && !(topic === "why" || topic === "status" || (topic === "where" && frame.symptom === "wrong_data") || (topic === "how" && frame.symptom === "wrong_data"))) topic = null;
  // For a paper, "how long does it last" is about validity, not about waiting.
  if (certificate && (!topic || topic === "when") && findPhrase(tokens, LASTS)) topic = "valid";
  if (goal === "family_id_new" && (topic === "phone" || topic === "complain")) goal = "family_id_correction";
  if (!topic) return null;
  const ids = FACTS[goal][topic] ?? [];
  return { goal, topic, report, title: NAMES[goal][lang], conflict: SOURCE_CONFLICTS.find((c) => c.id === DISPUTED[topic] && c.goals.includes(goal))?.text[lang] ?? null, claims: ids.filter((id) => CLAIMS[id]).map((id) => claimView(id, lang)), fallback: ids.length ? null : FACTS[goal].phone?.length ? claimView("ppp_helpline", lang) : null };
}
