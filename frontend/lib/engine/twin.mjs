// Personal Administrative Twin: an append-only event log folded into the current picture.
import { NODES } from "./knowledge.mjs";
import { isOpen } from "./outcome.mjs";

/** Hybrid logical clock: sortable, survives wrong device clocks, unique per device. */
export function createClock(device, now = Date.now) {
  let ms = 0, n = 0;
  const parse = (h) => { const [a, b] = h.split("-"); return [Number(a), parseInt(b, 36)]; };
  const fmt = () => `${String(ms).padStart(13, "0")}-${n.toString(36).padStart(4, "0")}-${device}`;
  return {
    tick() { const w = now(); if (w > ms) { ms = w; n = 0; } else n++; return fmt(); },
    observe(h) { const [a, b] = parse(h); if (a > ms || (a === ms && b > n)) { ms = a; n = b; } },
  };
}

export const caseId = (person, goal, field) => [person, goal, field ?? ""].join(":");
export const actionKey = (person, node, attempt) => [person, node, attempt].join(":");
const cmp = (a, b) => (a.hlc < b.hlc ? -1 : a.hlc > b.hlc ? 1 : 0);
const deviceOf = (hlc) => hlc.split("-").slice(2).join("-");

/** If a field of the record is known, the record exists. */
function imply(facts) {
  for (const [id, node] of Object.entries(NODES)) {
    const f = facts[node.fact];
    if (!f || f.value === "unknown" || f.conflict || node.kind === "outcome") continue;
    for (const e of node.requires) {
      const up = NODES[e.node].fact;
      if (id.startsWith("ppp_") && !facts[up]) facts[up] = { value: "yes", hlc: f.hlc, source: { kind: "implied", by: node.fact } };
    }
  }
}

export function fold(events) {
  const erased = new Set(events.filter((e) => e.type === "REDACT").map((e) => e.data.target));
  const log = events.filter((e) => !erased.has(e.id)).sort(cmp);
  const people = {}, cases = {}, docs = {}, actions = {}, turns = [], consent = {}, duplicates = [];
  const person = (p) => (people[p] ??= { facts: {} });

  for (const e of log) {
    const d = e.data;
    switch (e.type) {
      case "TURN": turns.push({ id: e.id, hlc: e.hlc, ...d }); break;
      case "CONSENT": consent[d.scope] = { granted: d.granted, hlc: e.hlc }; break;
      case "CASE": {
        const id = caseId(d.person, d.goal, d.field);
        person(d.person);
        cases[id] = { ...cases[id], ...d, id, hlc: e.hlc, opened: cases[id]?.opened ?? e.hlc };
        break;
      }
      case "CASE_CLOSED": delete cases[d.id]; break;
      case "FACT": {
        const facts = person(d.person).facts;
        const cur = facts[d.key];
        // The writer had not seen the current value: two devices changed it independently.
        const concurrent = cur && !d.resolves && d.base !== cur.hlc && deviceOf(cur.hlc) !== deviceOf(e.hlc) && cur.value !== d.value;
        facts[d.key] = concurrent
          ? { value: "unknown", hlc: e.hlc, source: d.source, conflict: [...(cur.conflict ?? [{ value: cur.value, source: cur.source, hlc: cur.hlc }]), { value: d.value, source: d.source, hlc: e.hlc }] }
          : { value: d.value, detail: d.detail, hlc: e.hlc, source: d.source, eventId: e.id };
        break;
      }
      case "DOC": docs[d.docId] = { ...d, eventId: e.id, hlc: e.hlc }; person(d.person); break;
      case "ACTION": {
        const key = actionKey(d.person, d.node, d.attempt);
        const cur = actions[key];
        if (d.start) {
          if (cur) { duplicates.push({ key, eventId: e.id, hlc: e.hlc, data: d }); break; }
          actions[key] = { key, person: d.person, node: d.node, attempt: d.attempt, level: "claimed", startedHlc: e.hlc, history: [], references: [] };
        }
        const a = actions[key];
        if (!a) break;
        a.history.push({ hlc: e.hlc, eventId: e.id, level: d.level, reference: d.reference, docId: d.docId, officialStatus: d.officialStatus, checkedOn: d.checkedOn, reason: d.reason });
        // A finished result is not silently downgraded by a late-arriving older update.
        if (a.level !== "outcome_confirmed" || d.reopen) a.level = d.level;
        if (d.reference && !a.references.includes(d.reference)) a.references.push(d.reference);
        for (const k of ["reference", "docId", "officialStatus", "checkedOn", "reason"]) if (d[k] !== undefined) a[k] = d[k];
        break;
      }
    }
  }

  for (const p of Object.values(people)) imply(p.facts);
  // Only a proved result satisfies the dependency graph.
  for (const a of Object.values(actions)) if (a.level === "outcome_confirmed") person(a.person).facts[NODES[a.node].fact] = { value: "yes", hlc: a.history.at(-1).hlc, source: { kind: "outcome", action: a.key } };

  return { people, cases, docs, actions, turns, consent, duplicates, count: log.length };
}

/** Latest attempt for each node of one person, in the shape buildPlan expects. */
export function actionsFor(state, person) {
  const out = {};
  for (const a of Object.values(state.actions)) if (a.person === person && (!out[a.node] || a.attempt > out[a.node].attempt)) out[a.node] = a;
  return out;
}

/** Duplicate-action guard, asked before anything is submitted. */
export function canStart(state, person, node) {
  const last = actionsFor(state, person)[node];
  if (last && isOpen(last.level)) return { ok: false, reason: "already_open", action: last };
  if (last?.level === "outcome_confirmed") return { ok: false, reason: "already_done", action: last };
  return { ok: true, attempt: (last?.attempt ?? 0) + 1 };
}

export const conflictsOf = (state) => Object.entries(state.people).flatMap(([person, p]) => Object.entries(p.facts).filter(([, f]) => f.conflict).map(([key, f]) => ({ person, key, options: f.conflict })));
