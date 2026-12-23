// Two phones, one record, a connection that keeps failing. Seeded, so every run is the same.
import assert from "node:assert/strict";
import { fakeServer } from "./fake-server.mjs";
import { memoryStore, openJourney } from "../lib/engine/journey.mjs";
import { deriveKeys, newRecoveryCode, syncOnce } from "../lib/engine/sync.mjs";
import { factEvent } from "../lib/engine/dialogue.mjs";
import { judge } from "../lib/engine/outcome.mjs";

const random = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const FACTS = ["family_id", "ppp_age_ok", "ppp_income_ok", "oa_consent"], STEPS = ["ppp_age", "ppp_income", "oa_consent"];

export async function runResilience(runs = 200) {
  const t = { runs, recovered: 0, eventsWritten: 0, eventsLost: 0, requestsFailed: 0, repeatsAttempted: 0, repeatsAccepted: 0, repeatsStoppedOnPhone: 0, repeatsStoppedAtSync: 0, conflictsShown: 0 };
  for (let run = 0; run < runs; run++) {
    const r = random(run + 1), server = fakeServer({ page: 7 }), keys = await deriveKeys(newRecoveryCode());
    let clock = 1_790_000_000_000;
    const phones = [];
    for (const device of ["a", "b"]) { const store = memoryStore(), skew = (r() - 0.5) * 86_400_000 * 2; const now = () => Math.round(clock + skew); phones.push({ device, store, now, j: await openJourney({ store, device, now }) }); }
    const written = new Set(), refused = new Set();
    // Fails before the server hears it, or after the server has already saved it.
    const flaky = async (...a) => { const x = r(); if (x < 0.3) { t.requestsFailed++; throw new Error("offline"); } const out = await server.post(...a); if (x < 0.55) { t.requestsFailed++; throw new Error("reply lost"); } return out; };
    const sync = (p, post) => syncOnce({ keys, store: p.store, post }).then(() => p.j.refresh());
    for (let i = 0; i < 24; i++) {
      clock += 60_000 * r(); const p = phones[r() < 0.5 ? 0 : 1], x = r();
      const before = new Set(p.store.rows.keys());
      if (x < 0.35) await p.j.append([factEvent(p.j.state, "uncle", FACTS[Math.floor(r() * 4)], r() < 0.5 ? "yes" : "no", { kind: "user" })]);
      else if (x < 0.5) await p.j.append([{ type: "TURN", data: { role: "user", text: `turn ${i}`, lang: "hi" } }]);
      else if (x < 0.65) { const out = await p.j.submit("uncle", STEPS[Math.floor(r() * 3)], { reference: `FICT-2026-${run}${i}00` }); if (!out.ok) { t.repeatsAttempted++; t.repeatsStoppedOnPhone++; } }
      else if (x < 0.75) p.j = await openJourney({ store: p.store, device: p.device, now: p.now }); // the app is killed and reopened
      else await sync(p, flaky).catch(() => {});
      for (const [id, row] of p.store.rows) if (!before.has(id) && !row.synced) written.add(id);
    }
    for (let k = 0; k < 3; k++) for (const p of phones) await sync(p, server.post);
    for (const p of phones) for (const d of await p.store.duplicates()) refused.add(d.event.id);
    t.eventsWritten += written.size; t.repeatsAttempted += refused.size; t.repeatsStoppedAtSync += refused.size;
    const [a, b] = phones.map((p) => p.j.state);
    const have = new Set(phones[0].j.events.map((e) => e.id));
    const lost = [...written].filter((id) => !have.has(id) && !refused.has(id)).length; t.eventsLost += lost;
    const starts = phones[0].j.events.filter((e) => e.type === "ACTION" && e.data.start).map((e) => [e.data.person, e.data.node, e.data.attempt].join());
    t.repeatsAccepted += starts.length - new Set(starts).size;
    t.conflictsShown += phones[0].j.conflicts().length;
    let same = true; try { assert.deepEqual(a, b); } catch { same = false; }
    if (same && !lost) t.recovered++;
  }
  return t;
}

/** Things that look finished but are not. None may become a confirmed outcome. */
export function runOutcomes() {
  const today = new Date("2026-12-22T06:00:00Z");
  const cases = [
    ["pressed submit, nothing else", { level: "claimed" }, "claimed"], ["says done, no proof", { level: "outcome_confirmed" }, null], ["result number is 'ok'", { level: "outcome_confirmed", reference: "ok done" }, null],
    ["reference is a phone number", { level: "evidenced", reference: "9876500000" }, null], ["reference is letters only", { level: "evidenced", reference: "SUBMITTED" }, null], ["slip number", { level: "evidenced", reference: "FICT-2026-00417" }, "evidenced"],
    ["status seen, no date", { level: "official_seen", officialStatus: "approved" }, null], ["status seen tomorrow+", { level: "official_seen", officialStatus: "approved", checkedOn: "2027-01-05" }, null], ["status word made up", { level: "official_seen", officialStatus: "success", checkedOn: "2026-12-20" }, null],
    ["portal says approved", { level: "official_seen", officialStatus: "approved", checkedOn: "2026-12-20" }, "official_seen"], ["rejected, no reason", { level: "rejected" }, null], ["rejected with reason", { level: "rejected", reason: "Birth date differs" }, "rejected"],
    ["certificate number", { level: "outcome_confirmed", reference: "FICT/INC/2026/881" }, "outcome_confirmed"], ["unknown level", { level: "completed", reference: "FICT-2026-00417" }, null],
  ];
  const wrong = cases.filter(([, u, want]) => { const r = judge(u, today); return (r.ok ? r.level : null) !== want; }).map(([n]) => n);
  return { cases: cases.length, correct: cases.length - wrong.length, falselyCompleted: wrong.length ? wrong : [] };
}
if (process.argv[1]?.endsWith("resilience.mjs")) console.log(JSON.stringify({ resilience: await runResilience(), outcomes: runOutcomes() }, null, 1));
