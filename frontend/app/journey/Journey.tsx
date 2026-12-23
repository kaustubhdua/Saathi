"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { WifiOff, Wifi } from "lucide-react";
import { openJourney } from "../../lib/engine/journey.mjs";
import { deriveKeys, syncOnce } from "../../lib/engine/sync.mjs";
import { C, pick, type Lang, type Reply } from "./copy";
import { openVault, type JourneyEvent, type Vault } from "./vault";
import Alerts from "./Alerts";
import Conversation from "./Conversation";
import Plan from "./Plan";
import Papers from "./Papers";
import RecordPanel from "./RecordPanel";
import Handover from "./Handover";

export type Fact = { value: string; detail?: { age?: number }; hlc: string; eventId?: string; source?: { kind: string }; conflict?: { value: string; source?: { kind: string } }[] };
export type Case = { id: string; person: string; goal: string; field: string | null; symptom: string | null; evidence: string[]; hlc: string };
export type Doc = { docId: string; kind: string; person: string; sha256?: string; eventId: string; hlc: string; fields: Record<string, { value: string | number }> };
export type Action = { key: string; person: string; node: string; attempt: number; level: string; startedHlc: string; reference?: string; references: string[]; docId?: string; reason?: string; checkedOn?: string; officialStatus?: string; history: { eventId: string }[] };
export type Twin = { people: Record<string, { facts: Record<string, Fact> }>; cases: Record<string, Case>; docs: Record<string, Doc>; actions: Record<string, Action>; turns: { id: string; role: string; text: string; lang: string }[]; count: number };
type Draft = { type: string; data: object };
type Verdict = { ok: boolean; level?: string; reason?: string };
export type JourneyApi = {
  state: Twin; events: JourneyEvent[]; append(d: Draft[]): Promise<unknown>; refresh(): Promise<unknown>;
  submit(person: string, node: string, extra?: object): Promise<Verdict>; update(a: Action, change: object): Promise<Verdict>;
  resolve(person: string, key: string, value: string): Promise<void>; erase(ids: string[]): Promise<unknown>;
  conflicts(): { person: string; key: string; options: { value: string }[] }[]; exportData(): object;
};
export type SyncState = "off" | "idle" | "busy" | "ok" | "retry" | "denied" | "deleted";
export type Shared = { j: JourneyApi; twin: Twin; lang: Lang; online: boolean; active: Case | null; vault: Vault };

const post = async (path: string, token: string, body: object) => {
  const r = await fetch(`/backend/${path}`, { method: "POST", headers: { "content-type": "application/json", "x-saathi-vault-token": token }, body: JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(25_000) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};

const startLang = (): Lang | undefined => { try { const l = JSON.parse(sessionStorage.getItem("saathi-start") ?? "{}").lang; return l === "en" || l === "hi" ? l : undefined; } catch { return undefined; } };

export default function Journey() {
  const [vault, setVault] = useState<Vault | null>(null);
  const [j, setJ] = useState<JourneyApi | null>(null);
  const [twin, setTwin] = useState<Twin | null>(null);
  const [broken, setBroken] = useState(false);
  const [lang, setLang] = useState<Lang>("hi");
  const [reply, setReply] = useState<Reply>("hi");
  const [agreed, setAgreed] = useState<boolean | null>(null);
  const [online, setOnline] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [sync, setSync] = useState<SyncState>("off");
  const [unsent, setUnsent] = useState(0);
  const [repeats, setRepeats] = useState<JourneyEvent[]>([]);
  const channel = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    let live = true;
    const net = () => setOnline(navigator.onLine);
    window.addEventListener("online", net); window.addEventListener("offline", net);
    (async () => {
      try {
        const v = await openVault();
        let device = await v.getMeta<string>("device");
        if (!device) { device = crypto.randomUUID().slice(0, 8); await v.setMeta("device", device); }
        const api = (await openJourney({ store: v.store, device })) as unknown as JourneyApi & { subscribe(f: (s: Twin) => void): () => void };
        const saved = { lang: await v.getMeta<Lang>("lang"), agreed: await v.getMeta<boolean>("agreed"), code: await v.getSecret("code"), active: await v.getMeta<string>("active"), repeats: await v.store.duplicates() };
        if (!live) return;
        api.subscribe((s) => { setTwin(s); channel.current?.postMessage("changed"); });
        channel.current = new BroadcastChannel("saathi-journey");
        channel.current.onmessage = async () => { const c = channel.current; channel.current = null; await api.refresh(); channel.current = c; };
        net(); setVault(v); setJ(api); setTwin(api.state); setAgreed(Boolean(saved.agreed)); setCode(saved.code); setRepeats(saved.repeats);
        const start = saved.lang ?? startLang(); if (start) { setLang(start); setReply(start); }
        if (saved.active) setActiveId(saved.active);
        if (saved.code) setSync("idle");
      } catch { if (live) setBroken(true); }
    })();
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").then(() => navigator.serviceWorker.ready).then((r) => {
        const urls = [...performance.getEntriesByType("resource").map((e) => e.name), ...[...document.querySelectorAll<HTMLScriptElement>("script[src]")].map((s) => s.src)].filter((u) => u.startsWith(location.origin));
        r.active?.postMessage({ type: "keep", urls: [...new Set(urls)] });
      }).catch(() => {});
    }
    return () => { live = false; window.removeEventListener("online", net); window.removeEventListener("offline", net); channel.current?.close(); };
  }, []);

  const runSync = useCallback(async (withCode: string | null) => {
    if (!vault || !j || !withCode || !navigator.onLine) return;
    // One tab syncs at a time.
    await navigator.locks.request("saathi-sync", { ifAvailable: true }, async (lock) => {
      if (!lock) return;
      setSync("busy");
      try {
        const r = await syncOnce({ keys: await deriveKeys(withCode), store: vault.store, post });
        setSync(r.status as SyncState);
      } catch { setSync("retry"); }
      await j.refresh();
      setRepeats(await vault.store.duplicates());
      setUnsent((await vault.store.pending()).length);
    });
  }, [vault, j]);

  // Sync when something changed, and when the connection returns.
  const count = twin?.count ?? 0;
  useEffect(() => {
    if (!vault || !code) return;
    let live = true;
    vault.store.pending().then((p) => { if (live) setUnsent(p.length); });
    if (!online || sync === "deleted" || sync === "denied") return () => { live = false; };
    const wait = setTimeout(() => runSync(code), 800);
    return () => { live = false; clearTimeout(wait); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a sync result must not start another sync
  }, [vault, code, online, count, runSync]);

  useEffect(() => {
    if (sync !== "retry" || !online) return;
    const again = setTimeout(() => runSync(code), 30_000);
    return () => clearTimeout(again);
  }, [sync, online, code, runSync]);

  const changeLang = (l: Lang) => { setLang(l); setReply(l); vault?.setMeta("lang", l); };
  const heardIn = (r: Reply) => { const l: Lang = r === "en" ? "en" : "hi"; setReply(r); setLang(l); vault?.setMeta("lang", l); };
  const activate = (id: string | null) => { setActiveId(id); vault?.setMeta("active", id); };

  if (broken) return <main className="jr" lang={lang}><div className="card jr-bad" role="alert">{C.noVault.hi}<br /><span lang="en">{C.noVault.en}</span></div></main>;
  if (!vault || !j || !twin || agreed === null) return <main className="jr"><p className="muted" role="status">{C.loading.hi}</p></main>;

  const p = (x: { en: string; hi: string }) => pick(x, lang);
  const cases = Object.values(twin.cases).filter((c) => c.goal !== "unknown").sort((a, b) => (a.hlc < b.hlc ? 1 : -1));
  const active = activeId === "new" ? null : twin.cases[activeId ?? ""] ?? cases[0] ?? null;
  const shared: Shared = { j, twin, lang, online, active, vault };

  return (
    <main className="jr" lang={lang}>
      <header className="jr-head">
        <div><h1 className={cases.length ? "is-small" : ""}>{p(C.title)}</h1>{cases.length === 0 && <p>{p(C.sub)}</p>}</div>
        <div className="jr-lang choices" role="group" aria-label="भाषा / Language">
          <button type="button" lang="hi" aria-pressed={lang === "hi"} onClick={() => changeLang("hi")}>हिंदी</button>
          <button type="button" lang="en" aria-pressed={lang === "en"} onClick={() => changeLang("en")}>English</button>
        </div>
      </header>
      <p className={`jr-net ${online ? "" : "is-off"}`} role="status">{online ? <Wifi size={18} aria-hidden="true" /> : <WifiOff size={18} aria-hidden="true" />}{p(online ? C.online : C.offline)}</p>

      {!agreed ? (
        <section className="card jr-start" aria-labelledby="jr-start">
          <h2 id="jr-start">{p(C.startTitle)}</h2>
          <ul className="jr-points"><li>{p(C.start1)}</li><li>{p(C.start2)}</li><li>{p(C.start3)}</li><li>{p(C.start4)}</li></ul>
          <button type="button" className="btn" onClick={async () => { await vault.setMeta("agreed", true); await j.append([{ type: "CONSENT", data: { scope: "local_record", granted: true } }]); navigator.storage?.persist?.().catch(() => {}); setAgreed(true); }}>{p(C.agree)}</button>
        </section>
      ) : (
        <>
        <Alerts {...shared} repeats={repeats} dismissRepeats={async () => { for (const e of repeats) await vault.store.erase(e.id); setRepeats([]); }} />
        <div className="jr-grid">
          <div className="jr-col">
            <Conversation {...shared} cases={cases} reply={reply} heardIn={heardIn} activate={activate} />
            <Plan {...shared} />
          </div>
          <div className="jr-col">
            <Papers {...shared} />
            <Handover {...shared} />
            <RecordPanel {...shared} sync={sync} unsent={unsent} code={code}
              setCode={async (c) => { await vault.store.resetSync(); await vault.setSecret("code", c); setSync("idle"); setCode(c); }}
              syncNow={() => runSync(code)}
              wipe={async () => {
                if (code) { const k = await deriveKeys(code); const r = await post("api/v1/journey/delete", k.token, { vault_id: k.vaultId }); if (r.status !== 200) throw new Error("server_copy_not_deleted"); }
                await vault.destroy(); location.reload();
              }} />
          </div>
        </div>
        </>
      )}
    </main>
  );
}
