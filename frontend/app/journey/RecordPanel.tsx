"use client";

import { useState } from "react";
import { KINDS, FIELD_TITLES } from "../../lib/engine/documents.mjs";
import { factEvent } from "../../lib/engine/dialogue.mjs";
import { NODES } from "../../lib/engine/knowledge.mjs";
import { STATUS_TEXT } from "../../lib/engine/outcome.mjs";
import { newRecoveryCode, normaliseCode } from "../../lib/engine/sync.mjs";
import { ANSWERS, C, FACTS, PEOPLE, SOURCE_KIND, pick, type Two } from "./copy";
import type { Shared, SyncState } from "./Journey";

type Props = Shared & { sync: SyncState; unsent: number; code: string | null; setCode(c: string): Promise<void>; syncNow(): void; wipe(): Promise<void> };
const nodes = NODES as unknown as Record<string, { title: Two }>;
const kinds = KINDS as unknown as Record<string, { title: Two }>;
const titles = FIELD_TITLES as Record<string, Two>;
const levels = STATUS_TEXT as Record<string, { label: Two }>;

export default function RecordPanel({ j, twin, lang, online, sync, unsent, code, setCode, syncNow, wipe }: Props) {
  const [edit, setEdit] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [joining, setJoining] = useState(false);
  const [typed, setTyped] = useState("");
  const [shown, setShown] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const p = (x: Two) => pick(x, lang);
  const people = Object.entries(twin.people).filter(([, v]) => Object.keys(v.facts).length);
  const actions = Object.values(twin.actions), docs = Object.values(twin.docs), said = twin.turns.filter((t) => t.role === "user");
  const erase = (ids: string[]) => { j.erase(ids).catch(() => setError(p(C.saveFail))); };
  const status = !online ? C.syncWait : { off: C.syncWait, idle: C.syncWait, busy: C.syncing, ok: C.syncOk, retry: C.syncRetry, denied: C.syncDenied, deleted: C.syncGone }[sync];

  const save = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(j.exportData(), null, 2)], { type: "application/json" }));
    const a = document.createElement("a"); a.href = url; a.download = "saathi-record.json"; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <section className="card" aria-labelledby="jr-record">
      <h2 id="jr-record">{p(C.record)}</h2>
      {twin.count <= 1 && <p className="muted">{p(C.recordEmpty)}</p>}
      {people.map(([who, v]) => <div key={who}><h3>{p(PEOPLE[who])}</h3><ul className="facts">{Object.entries(v.facts).map(([k, f]) => { const id = who + k; return <li key={k}>
        <div><strong>{p(FACTS[k])}</strong><span>{p(ANSWERS[f.value])}{f.detail?.age ? ` (${f.detail.age})` : ""}</span><small className="muted">{p(SOURCE_KIND[f.source?.kind ?? "user"])}</small></div>
        {edit === id ? <div className="row">{Object.keys(ANSWERS).map((a) => <button key={a} type="button" className="btn is-quiet" onClick={async () => { await j.append([factEvent(twin, who, k, a, { kind: "user" })]); setEdit(null); }}>{p(ANSWERS[a])}</button>)}</div>
          : f.source?.kind !== "outcome" && <button type="button" className="link" aria-label={`${p(C.change)}: ${p(FACTS[k])}`} onClick={() => setEdit(id)}>{p(C.change)}</button>}</li>; })}</ul></div>)}

      {actions.length > 0 && <><h3>{p(C.submissions)}</h3><ul className="facts">{actions.map((a) => <li key={a.key}><div><strong>{p(nodes[a.node].title)}</strong><span>{p(levels[a.level].label)}{a.reference ? `, ${a.reference}` : ""}</span><small className="muted">{p(PEOPLE[a.person])}</small></div><button type="button" className="link" aria-label={`${p(C.remove)}: ${p(nodes[a.node].title)}`} onClick={() => erase(a.history.map((h) => h.eventId))}>{p(C.remove)}</button></li>)}</ul></>}
      {docs.length > 0 && <><h3>{p(C.savedPapers)}</h3><ul className="facts">{docs.map((d) => <li key={d.docId}><div><strong>{p(kinds[d.kind]?.title ?? C.unknownPaper)}</strong><span>{Object.entries(d.fields).map(([f, x]) => `${p(titles[f])}: ${f === "dob" || f === "issued" ? String(x.value).split("-").reverse().join("/") : x.value}`).join(", ")}</span></div><button type="button" className="link" aria-label={`${p(C.remove)}: ${p(kinds[d.kind]?.title ?? C.unknownPaper)}`} onClick={() => erase([d.eventId])}>{p(C.remove)}</button></li>)}</ul></>}
      {said.length > 0 && <details className="jr-more"><summary>{p(C.said)} ({said.length})</summary><ul className="facts">{said.map((t) => <li key={t.id}><div><span>{t.text}</span></div><button type="button" className="link" aria-label={`${p(C.remove)}: ${t.text.slice(0, 40)}`} onClick={() => erase([t.id])}>{p(C.remove)}</button></li>)}</ul></details>}

      <h3>{p(C.sync)}</h3>
      {!code ? <><p className="muted">{p(C.syncHint)}</p>
        {!joining ? <div className="row"><button type="button" className="btn is-quiet" onClick={async () => { await setCode(newRecoveryCode()); setShown(true); }}>{p(C.syncOn)}</button><button type="button" className="btn is-quiet" onClick={() => setJoining(true)}>{p(C.syncJoin)}</button></div>
          : <form className="form" onSubmit={async (e) => { e.preventDefault(); if (!normaliseCode(typed)) { setError(p(C.badCode)); return; } setError(null); await setCode(typed); setJoining(false); setTyped(""); }}><label className="field"><span>{p(C.code)}</span><input autoComplete="off" autoCapitalize="characters" spellCheck={false} value={typed} onChange={(e) => setTyped(e.target.value)} /></label><div className="row"><button className="btn">{p(C.save)}</button><button type="button" className="btn is-quiet" onClick={() => setJoining(false)}>{p(C.cancel)}</button></div></form>}
      </> : <div className="jr-sync"><p role="status"><strong>{p(status)}</strong>{unsent > 0 && `. ${unsent} ${p(C.unsent)}`}</p>
        {shown && <><p className="jr-code">{code}</p><p className="warn">{p(C.codeHint)}</p></>}
        <div className="row"><button type="button" className="btn is-quiet" disabled={!online || sync === "busy"} onClick={syncNow}>{p(C.syncNow)}</button><button type="button" className="btn is-quiet" aria-expanded={shown} onClick={() => setShown(!shown)}>{p(shown ? C.hideCode : C.showCode)}</button></div></div>}
      {error && <p className="warn" role="alert">{error}</p>}

      <div className="row jr-end"><button type="button" className="btn is-quiet" onClick={save}>{p(C.export)}</button><button type="button" className="btn is-danger" onClick={() => setAsking(true)}>{p(C.wipe)}</button></div>
      <p className="muted">{p(C.exportWarn)}</p>
      {asking && <div className="warn" role="alertdialog" aria-label={p(C.wipe)}><p>{p(C.wipeAsk)}</p><div className="row"><button type="button" className="btn is-danger" onClick={() => { if (code && !online) { setError(p(C.wipeOffline)); return; } wipe().catch(() => setError(p(C.wipeOffline))); }}>{p(C.wipeYes)}</button><button type="button" className="btn is-quiet" autoFocus onClick={() => setAsking(false)}>{p(C.cancel)}</button></div></div>}
    </section>
  );
}
