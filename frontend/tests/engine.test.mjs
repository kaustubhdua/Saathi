import test from "node:test";
import assert from "node:assert/strict";
import { auditPack, buildPlan, topoOrder } from "../lib/engine/graph.mjs";
import { reconstruct, parseAnswer, parseAge } from "../lib/engine/intent.mjs";
import { detectLanguage, redactIdentifiers } from "../lib/engine/text.mjs";
import { nextQuestion, planFor, understand } from "../lib/engine/dialogue.mjs";
import { checkReference, judge, verhoeff } from "../lib/engine/outcome.mjs";
import { analyse, extract, namesMatch, parseDate, review } from "../lib/engine/documents.mjs";
import { createClock, fold } from "../lib/engine/twin.mjs";
import { memoryStore, openJourney } from "../lib/engine/journey.mjs";
import { deriveKeys, newRecoveryCode, normaliseCode, seal, syncOnce, unseal } from "../lib/engine/sync.mjs";
import { fakeServer } from "../bench/fake-server.mjs";

const yes = { value: "yes" }, no = { value: "no" };
const TODAY = new Date("2026-12-22T10:00:00");

test("every requirement and instruction resolves to a source", () => assert.deepEqual(auditPack(), []));
test("cycles and dangling edges are refused", () => {
  const n = (r) => ({ requires: r.map((node) => ({ node })) });
  assert.throws(() => topoOrder("a", { a: n(["b"]), b: n(["a"]) }), /dependency_cycle/);
  assert.throws(() => topoOrder("a", { a: n(["zz"]) }), /unknown_node/);
});
test("a wrong record blocks the benefit and becomes the next step", () => {
  const p = buildPlan({ goal: "old_age_pension", facts: { family_id: yes, ppp_age_ok: no } });
  assert.equal(p.nextStep, "ppp_age");
  assert.equal(p.steps.find((s) => s.id === "oa_consent").state, "blocked");
});
test("not meeting a condition stops the plan instead of sending the person to an office", () => {
  const p = buildPlan({ goal: "old_age_pension", facts: { age_60: no, family_id: yes } });
  assert.equal(p.stop.fact, "age_60"); assert.equal(p.nextStep, null);
});

test("answers, ages and languages", () => {
  assert.equal(parseAnswer("हां बण री सै"), "yes"); assert.equal(parseAnswer("कोनी"), "no"); assert.equal(parseAnswer("पता नहीं"), "unknown");
  assert.equal(parseAnswer("I don't know"), "unknown"); assert.equal(parseAge("वो ६७ साल के हैं"), 67); assert.equal(parseAge("500 rupees"), null);
  assert.equal(detectLanguage("ताऊ की पेंशन कोनी आई"), "hry"); assert.equal(detectLanguage("ਪੈਨਸ਼ਨ"), "pa"); assert.equal(detectLanguage("pension nahi aayi"), "hinglish");
});
test("identity numbers never reach the log", () => {
  const t = redactIdentifiers("आधार 2345 6789 0124 और फोन 9876543210 खाता 123456789016789");
  assert.doesNotMatch(t, /2345|98765|12345678901/); assert.match(t, /0124/);
});

async function talk(lines) {
  const j = await openJourney({ store: memoryStore(), device: "d1" });
  let c = null, q = null; const asked = [];
  for (const line of lines) {
    const r = understand(j.state, c, line, { pending: q });
    await j.append(r.events); c = j.state.cases[r.active.id]; q = nextQuestion(j.state, c); asked.push(q);
  }
  return { j, c, asked };
}
test("meaning survives a switch from Haryanvi to English in one conversation", async () => {
  const { j, c } = await talk(["ताऊ की पेंशन खातर कागज दिए थे, किमे ना होया", "बुढ़ापा", "70 साल के सैं", "हां", "हां बण री सै", "No, the birth date is wrong"]);
  assert.equal(c.person, "uncle"); assert.equal(c.goal, "old_age_pension"); assert.equal(c.symptom, "no_response");
  assert.equal(planFor(j.state, c).nextStep, "ppp_age");
  assert.equal(Object.keys(j.state.cases).length, 1);
});
test("a second matter opens beside the first", async () => {
  const { j } = await talk(["दादी की बुढ़ापा पेंशन बंद हो गई", "मुझे आय प्रमाण पत्र बनवाना है"]);
  assert.deepEqual(Object.values(j.state.cases).map((x) => x.goal).sort(), ["income_certificate", "old_age_pension"]);
});
test("an unrelated sentence is not forced into a goal", async () => {
  const { asked } = await talk(["आज मौसम कैसा रहेगा"]);
  assert.equal(asked[0], "goal"); assert.equal(reconstruct("train kitne baje hai").goal, "unknown");
});

test("evidence levels cannot be skipped by assertion", () => {
  assert.equal(judge({ level: "evidenced", reference: "done" }).ok, false);
  assert.equal(judge({ level: "outcome_confirmed" }).reason, "needs_result_evidence");
  assert.equal(judge({ level: "official_seen", officialStatus: "approved", checkedOn: "2099-01-01" }, TODAY).reason, "needs_check_date");
  assert.equal(judge({ level: "official_seen", officialStatus: "approved", checkedOn: "2026-12-20" }, TODAY).ok, true);
  assert.equal(checkReference("9876543210").reason, "looks_like_phone");
  assert.equal(verhoeff("234567890124"), true); assert.equal(checkReference("234567890124").reason, "looks_like_aadhaar");
});
test("a claim or a reference never satisfies the dependency graph; a result does", async () => {
  const { j, c } = await talk(["ताऊ की बुढ़ापा पेंशन के कागज दिए थे कुछ नहीं हुआ", "हां", "फैमिली आईडी में जन्मतिथि गलत है"]);
  assert.equal((await j.submit("uncle", "ppp_age", { reference: "FICT-2026-00417" })).level, "evidenced");
  assert.equal(j.state.people.uncle.facts.ppp_age_ok.value, "no");
  assert.equal((await j.submit("uncle", "ppp_age")).reason, "already_open");
  const a = Object.values(j.state.actions)[0];
  await j.update(a, { level: "official_seen", officialStatus: "approved", checkedOn: "2026-01-05" });
  assert.equal(j.state.people.uncle.facts.ppp_age_ok.value, "no");
  await j.update(a, { level: "outcome_confirmed", docId: "new-printout" });
  assert.equal(j.state.people.uncle.facts.ppp_age_ok.value, "yes");
  assert.notEqual(planFor(j.state, c).nextStep, "ppp_age");
});
test("a rejected step can be tried again as a new attempt", async () => {
  const { j } = await talk(["आय प्रमाण पत्र चाहिए"]);
  await j.submit("self", "income_certificate"); await j.update(Object.values(j.state.actions)[0], { level: "rejected", reason: "income not verified" });
  assert.equal((await j.submit("self", "income_certificate")).ok, true); assert.equal(Object.keys(j.state.actions).length, 2);
});

const PPP = "PARIVAR PEHCHAN PATRA (Family ID)\nName: Dhanpat Singh\nDate of Birth: 14/08/1969\nAnnual Income: Rs. 96,000";
const SCHOOL = "GOVT PRIMARY SCHOOL KALPITPUR\nSchool Leaving Certificate\nStudent Name: Dhanpat Singh\nFather's Name: Mool Chand\nDate of Birth: 14/08/1961\nDate of Issue: 02/04/1975";
test("documents are read, compared and explained, never changed", () => {
  const a = { docId: "a", ...analyse(PPP) }, b = { docId: "b", ...analyse(SCHOOL) };
  assert.equal(a.kind, "family_id"); assert.equal(a.fields.dob.value, "1969-08-14"); assert.equal(a.fields.income.value, 96000);
  assert.equal(b.kind, "school_certificate"); assert.equal(b.fields.name.value, "Dhanpat Singh"); assert.equal(b.fields.issued.value, "1975-04-02");
  const before = JSON.stringify([a, b]); const f = review([a, b], TODAY).find((x) => x.id.startsWith("dob:"));
  assert.deepEqual(f.suggest, { key: "ppp_age_ok", value: "no" }); assert.match(f.text.en, /age 57.*age 65/s); assert.equal(JSON.stringify([a, b]), before);
});
test("expired certificates, bad dates and names", () => {
  const d = { docId: "i", ...analyse("INCOME CERTIFICATE\nName: Asha\nAnnual Income: 90000\nDate of Issue: 10/03/2026") };
  assert.ok(review([d], TODAY).some((x) => x.id === "expired:i")); assert.equal(parseDate("31/02/2020"), null);
  assert.equal(namesMatch("Sh. Dhanpat Singh", "DHANPAT  SINGH"), true); assert.equal(namesMatch("Dhanpat", "Ram"), false); assert.equal(namesMatch("धनपत", "Dhanpat"), null);
});

test("clock stays ordered when the device clock goes back", () => {
  let t = 1000; const c = createClock("x", () => t); const a = c.tick(); t = 10; assert.ok(c.tick() > a); c.observe("0000000009999-0000-y"); assert.ok(c.tick() > "0000000009999-0000-y");
});

async function pair() {
  const server = fakeServer(), keys = await deriveKeys(newRecoveryCode());
  const mk = async (d) => { const store = memoryStore(); const j = await openJourney({ store, device: d }); return { store, j, sync: async (post = server.post) => { const r = await syncOnce({ keys, store, post }); await j.refresh(); return r; } }; };
  return { server, keys, a: await mk("a"), b: await mk("b") };
}
test("recovery code: strong, forgiving about spacing, strict about letters", () => {
  const code = newRecoveryCode(); assert.equal(normaliseCode(code.toLowerCase().replaceAll("-", " ")).length, 26); assert.equal(normaliseCode("0".repeat(26)), null);
});
test("the server sees no readable content, and a moved ciphertext is refused", async () => {
  const { server, keys, a } = await pair();
  await a.j.append([{ type: "TURN", data: { role: "user", text: "ताऊ की पेंशन", lang: "hry" } }]); await a.sync();
  assert.doesNotMatch(JSON.stringify(server.dump()), /पेंशन|TURN|uncle/);
  const s = await seal(keys, a.j.events[0]); assert.deepEqual(await unseal(keys, s), a.j.events[0]);
  await assert.rejects(unseal(keys, { ...s, id: "00000000-0000-4000-8000-000000000000" }));
});
test("two devices that both submit offline end with one submission", async () => {
  const { a, b } = await pair();
  await a.j.submit("uncle", "ppp_age", { reference: "FICT-2026-00417" }); await b.j.submit("uncle", "ppp_age", { reference: "FICT-2026-99999" });
  await a.sync(); const r = await b.sync(); await a.sync();
  assert.equal(r.duplicates.length, 1);
  for (const d of [a, b]) assert.deepEqual(Object.values(d.j.state.actions).map((x) => x.reference), ["FICT-2026-00417"]);
  assert.equal((await b.store.duplicates()).length, 1);
});
test("concurrent different answers become a question, not a silent overwrite", async () => {
  const { a, b } = await pair(); const f = (value) => [{ type: "FACT", data: { person: "uncle", key: "ppp_income_ok", value, base: null, source: { kind: "user" } } }];
  await a.j.append(f("yes")); await b.j.append(f("no")); await a.sync(); await b.sync(); await a.sync();
  for (const d of [a, b]) { assert.equal(d.j.conflicts().length, 1); assert.equal(d.j.state.people.uncle.facts.ppp_income_ok.value, "unknown"); }
  await a.j.resolve("uncle", "ppp_income_ok", "no"); await a.sync(); await b.sync(); assert.equal(b.j.conflicts().length, 0);
});
test("erasing removes the content on every device and on the server", async () => {
  const { server, a, b } = await pair(); const [e] = await a.j.append([{ type: "TURN", data: { role: "user", text: "secret", lang: "en" } }]);
  await a.sync(); await b.sync(); assert.equal(b.j.state.turns.length, 1);
  await a.j.erase([e.id]); await a.sync(); await b.sync();
  assert.equal(b.j.state.turns.length, 0); assert.equal(b.store.rows.get(e.id).event, null); assert.equal(server.dump().find((r) => r.id === e.id).ciphertext, null);
});
test("a reply lost in transit causes no loss and no copy", async () => {
  const { server, a, b } = await pair(); await a.j.submit("self", "income_certificate");
  await assert.rejects(a.sync(async (...x) => { await server.post(...x); throw new Error("network"); }));
  assert.equal((await a.store.pending()).length, 1); await a.sync(); await b.sync();
  assert.equal(b.j.events.length, 1); assert.equal((await a.store.pending()).length, 0);
});
test("fold gives the same result for any arrival order", () => {
  const c = createClock("a", () => 5); const ev = ["no", "yes", "no"].map((value, i) => ({ id: String(i), hlc: c.tick(), type: "FACT", data: { person: "self", key: "family_id", value } }));
  assert.deepEqual(fold(ev), fold([...ev].reverse()));
});

test("papers laid out as tables, without colons, are read", () => {
  const f = extract("Income Certificate\nनाम / Name Santosh Devi\nFather's name Ram Niwas\nAnnual income Rs. 1,40,000", "income_certificate");
  assert.equal(f.name.value, "Santosh Devi");
  assert.equal(f.income.value, 140000);
  assert.equal(extract("Request No ~~ FICT-2026-00417\nReceived on 22/12/2026", "acknowledgement").reference.value, "FICT-2026-00417");
  assert.match(extract("Application Rejected\nReason for rejection ~~ Date of birth does not match", "rejection").reason.value, /^Date of birth/);
});

test("a request about someone else is never filed under the person already open", () => {
  assert.equal(reconstruct("भाई का राशन कार्ड बणवाणा सै").beneficiary, "brother");
  assert.equal(reconstruct("मेरा राशन कार्ड बनवाना है").beneficiary, "self");
  assert.equal(reconstruct("मेरे ताऊ की पेंशन").beneficiary, "uncle");
  assert.equal(reconstruct("My sister needs a ration card").beneficiary, "sister");
});
