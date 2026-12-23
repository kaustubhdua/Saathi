// Encrypted journal in IndexedDB. The key is non-extractable: it can be used here, not copied out.
// This protects a copied disk or backup. It does not protect an unlocked phone in someone's hand.
type Sealed = { iv: Uint8Array<ArrayBuffer>; ct: ArrayBuffer };
type Row = { id: string; synced: boolean; duplicateOf?: string; sealed: Sealed | null };
export type JourneyEvent = { id: string; hlc: string; type: string; data: Record<string, unknown> };

const enc = new TextEncoder(), dec = new TextDecoder();
const wrap = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const done = (tx: IDBTransaction) => new Promise<void>((ok, no) => { tx.oncomplete = () => ok(); tx.onerror = () => no(tx.error); tx.onabort = () => no(tx.error); });

function openDb(): Promise<IDBDatabase> {
  const r = indexedDB.open("saathi-journey", 1);
  r.onupgradeneeded = () => { r.result.createObjectStore("meta"); r.result.createObjectStore("events", { keyPath: "id" }); r.result.createObjectStore("notes", { keyPath: "id" }); };
  return wrap(r);
}

export async function openVault() {
  const db = await openDb();
  const getMeta = <T,>(k: string) => wrap<T | undefined>(db.transaction("meta").objectStore("meta").get(k));
  const setMeta = async (k: string, v: unknown) => { const tx = db.transaction("meta", "readwrite"); tx.objectStore("meta").put(v, k); await done(tx); };

  let key = await getMeta<CryptoKey>("key");
  if (!key) {
    const fresh = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    // Two tabs opening together must agree on one key: the first write wins.
    const tx = db.transaction("meta", "readwrite"), s = tx.objectStore("meta");
    const existing = await wrap<CryptoKey | undefined>(s.get("key"));
    if (!existing) s.put(fresh, "key");
    await done(tx); key = existing ?? fresh;
  }
  const k = key;
  const seal = async (bytes: BufferSource): Promise<Sealed> => { const iv = crypto.getRandomValues(new Uint8Array(12)); return { iv, ct: await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, bytes) }; };
  const open = (s: Sealed) => crypto.subtle.decrypt({ name: "AES-GCM", iv: s.iv }, k, s.ct);
  const read = async (r: Row): Promise<JourneyEvent> => JSON.parse(dec.decode(await open(r.sealed!)));
  const rows = () => wrap<Row[]>(db.transaction("events").objectStore("events").getAll());
  const patch = async (ids: string[], change: (r: Row) => void) => {
    const tx = db.transaction("events", "readwrite"), s = tx.objectStore("events");
    for (const id of ids) { const r = await wrap<Row | undefined>(s.get(id)); if (r) { change(r); s.put(r); } }
    await done(tx);
  };
  const insert = async (list: JourneyEvent[], synced: boolean) => {
    const sealed = await Promise.all(list.map(async (e): Promise<Row> => ({ id: e.id, synced, sealed: await seal(enc.encode(JSON.stringify(e))) })));
    const tx = db.transaction("events", "readwrite"), s = tx.objectStore("events");
    let n = 0;
    for (const r of sealed) if (!(await wrap(s.get(r.id)))) { s.put(r); n++; }
    await done(tx); return n;
  };

  const store = {
    all: async () => Promise.all((await rows()).filter((r) => r.sealed && !r.duplicateOf).map(read)),
    put: async (list: JourneyEvent[]) => { await insert(list, false); },
    add: (list: JourneyEvent[]) => insert(list, true),
    pending: async () => (await Promise.all((await rows()).filter((r) => r.sealed && !r.synced).map(read))).sort((a, b) => (a.hlc < b.hlc ? -1 : 1)),
    markSynced: (ids: string[]) => patch(ids, (r) => { r.synced = true; }),
    markDuplicate: (id: string, existing: string) => patch([id], (r) => { r.synced = true; r.duplicateOf = existing; }),
    duplicates: async () => Promise.all((await rows()).filter((r) => r.duplicateOf && r.sealed).map(read)),
    erase: async (id: string) => { const tx = db.transaction("events", "readwrite"); tx.objectStore("events").put({ id, synced: true, sealed: null } satisfies Row); await done(tx); },
    cursor: async () => (await getMeta<number>("cursor")) ?? 0,
    setCursor: (n: number) => setMeta("cursor", n),
    /** Joining a vault for the first time, or again: everything here must be offered to it. */
    resetSync: async () => { await patch((await rows()).map((r) => r.id), (r) => { if (r.sealed && !r.duplicateOf) r.synced = false; }); await setMeta("cursor", 0); },
  };

  return {
    store, getMeta, setMeta,
    setSecret: async (name: string, value: string | null) => setMeta(name, value === null ? undefined : await seal(enc.encode(value))),
    getSecret: async (name: string) => { const s = await getMeta<Sealed>(name); return s ? dec.decode(await open(s)) : null; },
    notes: {
      add: async (blob: Blob) => { const row = { id: crypto.randomUUID(), at: Date.now(), type: blob.type, sealed: await seal(await blob.arrayBuffer()) }; const tx = db.transaction("notes", "readwrite"); tx.objectStore("notes").put(row); await done(tx); },
      all: async () => Promise.all((await wrap<{ id: string; at: number; type: string; sealed: Sealed }[]>(db.transaction("notes").objectStore("notes").getAll())).map(async (n) => ({ id: n.id, at: n.at, blob: new Blob([await open(n.sealed)], { type: n.type }) }))),
      remove: async (id: string) => { const tx = db.transaction("notes", "readwrite"); tx.objectStore("notes").delete(id); await done(tx); },
    },
    destroy: async () => { db.close(); await new Promise<void>((ok, no) => { const r = indexedDB.deleteDatabase("saathi-journey"); r.onsuccess = () => ok(); r.onerror = () => no(r.error); r.onblocked = () => ok(); }); },
  };
}
export type Vault = Awaited<ReturnType<typeof openVault>>;
