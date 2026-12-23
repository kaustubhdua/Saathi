// In-memory twin of backend/app/sync_store.py for tests and benchmarks in Node.
// The Python store has its own tests; the browser demo uses the real one.
export function fakeServer({ page = 60 } = {}) {
  let seq = 0, rows = [], gone = false;
  const put = (r) => rows.push({ seq: ++seq, ...r });
  return {
    dump: () => rows,
    async post(path, _token, body) {
      if (path.endsWith("delete")) { rows = []; gone = true; return { status: 200, body: {} }; }
      if (gone) return { status: 410, body: {} };
      const accepted = [], duplicates = [];
      for (const e of body.events) {
        if (rows.some((r) => r.id === e.id)) { accepted.push(e.id); continue; }
        const first = e.action_tag && rows.find((r) => r.tag === e.action_tag);
        if (first) { duplicates.push({ id: e.id, existing_id: first.id }); continue; }
        put({ id: e.id, ciphertext: e.ciphertext, tag: e.action_tag });
        if (e.erases) { rows = rows.filter((r) => r.id !== e.erases); put({ id: e.erases, ciphertext: null }); }
        accepted.push(e.id);
      }
      const all = rows.filter((r) => r.seq > body.since), out = all.slice(0, page);
      return { status: 200, body: { accepted, duplicates, more: all.length > page, cursor: out.at(-1)?.seq ?? body.since, events: out.map((r) => (r.ciphertext === null ? { id: r.id, erased: true } : { id: r.id, ciphertext: r.ciphertext })) } };
    },
  };
}
