"use client";

import { NODES } from "../../lib/engine/knowledge.mjs";
import { ANSWERS, C, FACTS, PEOPLE, pick, type Two } from "./copy";
import type { Shared } from "./Journey";
import type { JourneyEvent } from "./vault";

const nodes = NODES as unknown as Record<string, { title: Two }>;

/** What another phone changed and only the person can settle. Shown before everything else. */
export default function Alerts({ j, lang, repeats, dismissRepeats }: Shared & { repeats: JourneyEvent[]; dismissRepeats(): void }) {
  const p = (x: Two) => pick(x, lang);
  return (
    <div className="jr-alerts">
      {j.conflicts().map((c) => <div key={c.person + c.key} className="warn" role="alert"><strong>{p(C.conflict)}</strong><p>{p(PEOPLE[c.person])}: {p(FACTS[c.key])}</p><div className="row">{[...new Set(c.options.map((o) => o.value))].map((v) => <button key={v} type="button" className="btn is-quiet" onClick={() => j.resolve(c.person, c.key, v)}>{p(ANSWERS[v])}</button>)}</div></div>)}
      {repeats.length > 0 && <div className="warn" role="alert"><strong>{p(C.dupTitle)}</strong><p>{p(C.dupBody)}</p><ul>{repeats.map((e) => { const d = e.data as { node: string; reference?: string }; return <li key={e.id}>{p(nodes[d.node].title)}{d.reference ? `, ${d.reference}` : ""}</li>; })}</ul><button type="button" className="btn is-quiet" onClick={dismissRepeats}>{p(C.okay)}</button></div>}
    </div>
  );
}
