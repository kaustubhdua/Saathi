// Ties the engines to a store. The store persists before the screen changes.
import { createClock, canStart, conflictsOf, fold } from "./twin.mjs";
import { judge } from "./outcome.mjs";

const newId = () => globalThis.crypto.randomUUID();

export async function openJourney({ store, device, now = Date.now }) {
  const clock = createClock(device, now);
  let events = await store.all();
  events.forEach((e) => clock.observe(e.hlc));
  let state = fold(events);
  const listeners = new Set();
  const refresh = async () => { events = await store.all(); events.forEach((e) => clock.observe(e.hlc)); state = fold(events); listeners.forEach((f) => f(state)); return state; };

  async function append(drafts) {
    const list = drafts.map((d) => ({ id: newId(), hlc: clock.tick(), ...d }));
    await store.put(list);
    await refresh();
    return list;
  }

  return {
    get state() { return state; },
    get events() { return events; },
    subscribe(f) { listeners.add(f); return () => listeners.delete(f); },
    append, refresh,

    /** Record a submission once. A second open submission of the same step is refused. */
    async submit(person, node, extra = {}) {
      const gate = canStart(state, person, node);
      if (!gate.ok) return gate;
      const verdict = judge({ level: extra.reference || extra.docId ? "evidenced" : "claimed", ...extra }, new Date(now()));
      if (!verdict.ok) return verdict;
      // One event, so a duplicate is refused together with its evidence and cannot overwrite the first.
      await append([{ type: "ACTION", data: { person, node, attempt: gate.attempt, start: true, level: verdict.level, ...(verdict.reference ? { reference: verdict.reference } : {}), ...(extra.docId ? { docId: extra.docId } : {}) } }]);
      return { ok: true, level: verdict.level };
    },

    async update(action, change) {
      const verdict = judge(change, new Date(now()));
      if (!verdict.ok) return verdict;
      const data = { person: action.person, node: action.node, attempt: action.attempt, level: verdict.level };
      for (const k of ["docId", "officialStatus", "checkedOn", "reason"]) if (change[k] !== undefined) data[k] = change[k];
      if (verdict.reference) data.reference = verdict.reference;
      await append([{ type: "ACTION", data }]);
      return verdict;
    },

    async resolve(person, key, value) {
      await append([{ type: "FACT", data: { person, key, value, resolves: true, source: { kind: "user" } } }]);
    },

    /** Erase for real: the payload is removed here now and on the server at the next sync. */
    async erase(eventIds) {
      await append(eventIds.map((target) => ({ type: "REDACT", data: { target } })));
      for (const id of eventIds) await store.erase(id);
      return refresh();
    },
    conflicts: () => conflictsOf(state),
    exportData: () => ({ format: "saathi-record-v1", exportedAt: new Date(now()).toISOString(), note: "Kept by the user. Not a government record.", events: events.map((e) => ({ ...e })) }),
  };
}

/** Reference store. The browser vault implements the same methods over encrypted IndexedDB. */
export function memoryStore() {
  const rows = new Map(); let cur = 0;
  return {
    rows,
    all: async () => [...rows.values()].filter((r) => r.event && !r.duplicateOf).map((r) => r.event),
    put: async (list) => { for (const e of list) rows.set(e.id, { event: e, synced: false }); },
    add: async (list) => { let n = 0; for (const e of list) if (!rows.has(e.id)) { rows.set(e.id, { event: e, synced: true }); n++; } return n; },
    pending: async () => [...rows.values()].filter((r) => r.event && !r.synced).map((r) => r.event),
    markSynced: async (ids) => ids.forEach((id) => { const r = rows.get(id); if (r) r.synced = true; }),
    markDuplicate: async (id, existing) => { const r = rows.get(id); if (r) Object.assign(r, { synced: true, duplicateOf: existing }); },
    duplicates: async () => [...rows.values()].filter((r) => r.duplicateOf).map((r) => ({ event: r.event, existing: r.duplicateOf })),
    erase: async (id) => { rows.set(id, { event: null, synced: true }); },
    cursor: async () => cur, setCursor: async (n) => { cur = n; },
  };
}
