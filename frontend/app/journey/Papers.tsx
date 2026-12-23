"use client";

import { type ChangeEvent, useState } from "react";
import { Camera, CheckCircle2, AlertTriangle, HelpCircle } from "lucide-react";
import { FIELD_TITLES, KINDS, analyse, extract, parseDate, review } from "../../lib/engine/documents.mjs";
import { factEvent } from "../../lib/engine/dialogue.mjs";
import { actionsFor } from "../../lib/engine/twin.mjs";
import { NODES } from "../../lib/engine/knowledge.mjs";
import { isOpen } from "../../lib/engine/outcome.mjs";
import { C, pick, type Two } from "./copy";
import { fingerprint, readPhoto } from "./ocr";
import type { Action, Doc, Shared } from "./Journey";

type Draft = { kind: string; text: string; values: Record<string, string>; from: Record<string, string>; sha256: string };
type Finding = { id: string; severity: "ok" | "ask" | "problem"; text: Two; suggest?: { key: string; value: string }; docs: string[] };
const kinds = KINDS as unknown as Record<string, { title: Two; required: string[] }>;
const titles = FIELD_TITLES as Record<string, Two>;
const nodes = NODES as unknown as Record<string, { title: Two }>;
const ORDER = ["name", "dob", "income", "address", "account", "reference", "issued", "reason", "aadhaar"];
const human = (f: string, v: string | number) => (f === "dob" || f === "issued" ? String(v).split("-").reverse().join("/") : String(v));

export default function Papers({ j, twin, lang, online, active }: Shared) {
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const p = (x: Two) => pick(x, lang);
  const person = active?.person ?? "self";
  const docs = Object.values(twin.docs).filter((d) => d.person === person);
  const facts = twin.people[person]?.facts ?? {};
  const findings = review(docs, new Date()) as Finding[];
  const openActions = Object.values(actionsFor(twin, person) as Record<string, Action>).filter((a) => isOpen(a.level));

  const toDraft = (kind: string, text: string, sha256: string): Draft => {
    const fields = extract(text, kind) as unknown as Record<string, { value: string | number; from: string }>;
    const names = [...new Set([...(kinds[kind]?.required ?? []), ...Object.keys(fields)])].filter((f) => f !== "aadhaar" || fields[f]);
    return { kind, text, sha256, values: Object.fromEntries(names.map((f) => [f, fields[f] ? human(f, fields[f].value) : ""])), from: Object.fromEntries(Object.entries(fields).map(([f, v]) => [f, v.from])) };
  };
  const choose = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file) return;
    setError(null); setDraft(null);
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 12 * 1024 * 1024) { setError(p(C.badFile)); return; }
    setBusy(true);
    try {
      const sha = await fingerprint(file);
      if (docs.some((d) => d.sha256 === sha)) { setError(p(C.samePhoto)); return; }
      const { text } = await readPhoto(file);
      setDraft(toDraft((analyse(text) as { kind: string }).kind, text, sha));
    } catch { setError(p(online ? C.readFail : C.readOffline)); } finally { setBusy(false); }
  };

  const savePaper = async () => {
    if (!draft) return;
    const fields: Record<string, { value: string | number }> = {};
    for (const [f, raw] of Object.entries(draft.values)) {
      const v = raw.trim(); if (!v) continue;
      if (f === "dob" || f === "issued") { const d = parseDate(v); if (!d) { setError(`${p(titles[f])}: DD/MM/YYYY`); return; } fields[f] = { value: d }; }
      else if (f === "income") { const n = Number(v.replace(/\D/g, "")); if (n) fields[f] = { value: n }; }
      else if (f === "account" || f === "aadhaar") fields[f] = { value: v.replace(/\D/g, "").slice(-4) };
      else fields[f] = { value: v.slice(0, 200) };
    }
    try { await j.append([{ type: "DOC", data: { docId: crypto.randomUUID(), kind: draft.kind, person, sha256: draft.sha256, fields } }]); setDraft(null); setError(null); } catch { setError(p(C.saveFail)); }
  };
  const attach = async (a: Action, d: Doc, level: "evidenced" | "outcome_confirmed") => {
    const reference = d.fields.reference?.value;
    const r = await j.update(a, d.kind === "rejection" ? { level: "rejected", reason: String(d.fields.reason?.value ?? ""), docId: d.docId } : { level, docId: d.docId });
    if (r.ok && level === "evidenced" && reference && !a.reference) await j.append([{ type: "ACTION", data: { person: a.person, node: a.node, attempt: a.attempt, level: "evidenced", reference, docId: d.docId } }]);
    if (!r.ok) setError(p(C.saveFail));
  };
  // A slip can only prove a submission. A record or certificate can show the result.
  const used = new Set(Object.values(twin.actions).map((a) => a.docId));
  const links = docs.filter((d) => !used.has(d.docId)).flatMap((d) => openActions.filter((a) => (["acknowledgement", "rejection"].includes(d.kind) ? true : (a.node.startsWith("ppp_") && d.kind === "family_id") || a.node === d.kind)).map((a) => ({ d, a, level: ["acknowledgement", "rejection"].includes(d.kind) ? "evidenced" as const : "outcome_confirmed" as const })));
  // An older printout cannot prove a correction made after it.
  const newer = (d: Doc, a: Action) => d.hlc > a.startedHlc;

  return (
    <section className="card" aria-labelledby="jr-papers">
      <h2 id="jr-papers">{p(C.papers)}</h2><p>{p(C.papersHint)}</p>
      <label className={`btn jr-file ${busy ? "is-busy" : ""}`}><Camera size={20} aria-hidden="true" />{p(busy ? C.reading : C.addPaper)}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={choose} /></label>
      <p className="muted" role="status">{busy ? p(C.reading) : docs.length === 0 && !draft ? p(C.firstLoad) : ""}</p>
      {error && <p className="warn" role="alert">{error}</p>}

      {draft && <form className="form jr-understood" onSubmit={(e) => { e.preventDefault(); savePaper(); }}>
        <h3>{p(C.checkRead)}</h3><p className="muted">{p(C.checkHint)}</p>
        <label className="field"><span>{p(C.paperType)}</span><select value={draft.kind} onChange={(e) => setDraft(toDraft(e.target.value, draft.text, draft.sha256))}><option value="unknown">{p(C.unknownPaper)}</option>{Object.entries(kinds).map(([k, v]) => <option key={k} value={k}>{p(v.title)}</option>)}</select></label>
        {ORDER.filter((f) => f in draft.values).map((f) => <label key={f} className="field"><span>{p(titles[f])}</span><input value={draft.values[f]} placeholder={f === "dob" || f === "issued" ? "DD/MM/YYYY" : undefined} onChange={(e) => setDraft({ ...draft, values: { ...draft.values, [f]: e.target.value } })} />{draft.from[f] && <small className="muted">{draft.from[f]}</small>}</label>)}
        <div className="row"><button className="btn" disabled={draft.kind === "unknown"}>{p(C.confirmPaper)}</button><button type="button" className="btn is-quiet" onClick={() => setDraft(null)}>{p(C.cancel)}</button></div>
      </form>}

      {links.filter(({ d, a }) => newer(d, a) || d.kind === "acknowledgement").map(({ d, a, level }) => <div key={d.docId + a.key} className="jr-understood"><p><strong>{p(kinds[d.kind].title)}</strong> → {p(nodes[a.node].title)}</p><p>{p(level === "evidenced" ? C.proofFor : C.resultFor)}</p><button type="button" className="btn" onClick={() => attach(a, d, level)}>{p(C.attach)}</button></div>)}

      {findings.length > 0 && <><h3>{p(C.findings)}</h3><ul className="jr-findings">{findings.map((f) => {
        const Icon = f.severity === "ok" ? CheckCircle2 : f.severity === "problem" ? AlertTriangle : HelpCircle;
        const known = f.suggest && facts[f.suggest.key]?.value === f.suggest.value;
        const settled = f.suggest && facts[f.suggest.key]?.source?.kind === "outcome";
        return <li key={f.id} className={`is-${f.severity}`}><Icon size={20} aria-hidden="true" /><div><p>{p(f.text)}</p>
          {f.suggest && !settled && (known ? <span className="muted">{p(C.recorded)}</span> : <button type="button" className="btn is-quiet" onClick={() => j.append([factEvent(twin, person, f.suggest!.key, f.suggest!.value, { kind: "document", docs: f.docs })]).catch(() => setError(p(C.saveFail)))}>{p(C.accept)}</button>)}</div></li>;
      })}</ul></>}
    </section>
  );
}
