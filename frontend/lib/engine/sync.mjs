// End-to-end encrypted sync. The server sees random ids, ciphertext and a keyed action tag.
const enc = new TextEncoder(), dec = new TextDecoder();
const B32 = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no I, O, 0, 1
const subtle = () => globalThis.crypto.subtle;
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
export const b64 = (buf) => { let s = ""; for (const b of new Uint8Array(buf)) s += String.fromCharCode(b); return btoa(s); };
export const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** 26 characters of 5 bits: 130 random bits, grouped so it can be read aloud and copied by hand. */
export function newRecoveryCode() {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(26));
  return [...bytes].map((b) => B32[b & 31]).join("").match(/.{1,5}/g).join("-");
}
export function normaliseCode(input) {
  const s = String(input).toUpperCase().replace(/[^A-Z0-9]/g, "");
  return s.length === 26 && [...s].every((c) => B32.includes(c)) ? s : null;
}

export async function deriveKeys(code) {
  const secret = normaliseCode(code);
  if (!secret) throw new Error("bad_recovery_code");
  const root = await subtle().importKey("raw", enc.encode(secret), "HKDF", false, ["deriveBits", "deriveKey"]);
  const hkdf = (info) => ({ name: "HKDF", hash: "SHA-256", salt: enc.encode("saathi-vault-v1"), info: enc.encode(info) });
  const bits = async (info, n) => hex(await subtle().deriveBits(hkdf(info), root, n));
  return {
    vaultId: await bits("vault-id", 128),
    token: await bits("auth-token", 256),
    key: await subtle().deriveKey(hkdf("event-key"), root, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]),
    tagKey: await subtle().deriveKey(hkdf("action-tag"), root, { name: "HMAC", hash: "SHA-256", length: 256 }, false, ["sign"]),
  };
}

export async function seal(keys, event) {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const ct = await subtle().encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(`${keys.vaultId}:${event.id}`) }, keys.key, enc.encode(JSON.stringify(event)));
  const out = { id: event.id, ciphertext: `${b64(iv)}.${b64(ct)}` };
  if (event.type === "ACTION" && event.data.start) out.action_tag = hex(await subtle().sign("HMAC", keys.tagKey, enc.encode(`${event.data.person}:${event.data.node}:${event.data.attempt}`)));
  if (event.type === "REDACT") out.erases = event.data.target;
  return out;
}
export async function unseal(keys, row) {
  const [iv, ct] = row.ciphertext.split(".").map(unb64);
  const plain = await subtle().decrypt({ name: "AES-GCM", iv, additionalData: enc.encode(`${keys.vaultId}:${row.id}`) }, keys.key, ct);
  const event = JSON.parse(dec.decode(plain));
  if (event.id !== row.id) throw new Error("event_id_mismatch");
  return event;
}

export const BATCH = 50;

/**
 * Push pending events, pull new ones. Safe to interrupt anywhere: ids make a repeated push a no-op,
 * and the cursor moves only after the pulled events are stored.
 * store: { pending(), markSynced(ids), markDuplicate(id), cursor(), setCursor(n), add(events), erase(id) }
 * post:  async (path, token, body) => { status, body }
 */
export async function syncOnce({ keys, store, post }) {
  const summary = { pushed: 0, pulled: 0, duplicates: [], unreadable: 0, status: "ok" };
  for (;;) {
    const pending = (await store.pending()).slice(0, BATCH);
    const since = await store.cursor();
    const events = await Promise.all(pending.map((e) => seal(keys, e)));
    const res = await post("api/v1/journey/sync", keys.token, { vault_id: keys.vaultId, since, events });
    if (res.status === 410) return { ...summary, status: "deleted" };
    if (res.status === 401 || res.status === 403) return { ...summary, status: "denied" };
    if (res.status !== 200) return { ...summary, status: "retry" };
    const { accepted, duplicates, events: rows, cursor, more } = res.body;
    const fresh = [];
    for (const row of rows) {
      if (row.erased) { await store.erase(row.id); continue; }
      try { fresh.push(await unseal(keys, row)); } catch { summary.unreadable++; }
    }
    summary.pulled += await store.add(fresh);
    await store.markSynced(accepted);
    for (const d of duplicates) { await store.markDuplicate(d.id, d.existing_id); summary.duplicates.push(d); }
    await store.setCursor(cursor);
    summary.pushed += accepted.length;
    const rest = (await store.pending()).length;
    // Progress is guaranteed: every pushed event is either accepted or reported as a duplicate.
    if (!more && (!rest || (!accepted.length && !duplicates.length))) return summary;
  }
}
