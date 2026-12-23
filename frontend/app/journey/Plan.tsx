"use client";

import { useState } from "react";
import { Check, Clock, ExternalLink, HelpCircle, Lock, MapPin } from "lucide-react";
import { nextQuestion, planFor, factEvent } from "../../lib/engine/dialogue.mjs";
import { canStart, actionsFor } from "../../lib/engine/twin.mjs";
import { claimView, GOALS, NODES } from "../../lib/engine/knowledge.mjs";
import { deadlineFor } from "../../lib/engine/graph.mjs";
import { REASONS, STATUS_TEXT } from "../../lib/engine/outcome.mjs";
import { ANSWERS, C, FACTS, OFFICES, STATES, pick, type Two } from "./copy";
import type { Action, Shared } from "./Journey";

type Step = { id: string; state: string; blockedBy: string[]; dept: string; kind: string; submits: boolean; title: Two; steps: string[]; claims: string[] };
type PlanShape = { target: string | null; steps: Step[]; gates: { fact: string; claim: string; value: string }[]; stop: { fact: string; claim: string } | null; nextStep: string | null; conflicts: { id: string; text: Two }[] };
type Claim = { id: string; text: string; url: string; source: string; checkedOn: string; stale: boolean };
const ICON: Record<string, typeof Check> = { done: Check, waiting: Clock, check: HelpCircle, now: MapPin, blocked: Lock };
const nodes = NODES as unknown as Record<string, { title: Two; fact: string }>;
export const day = (iso: string) => iso.split("-").reverse().join("/");

export function Claims({ ids, lang }: { ids: string[]; lang: "hi" | "en" }) {
  const claims = ids.map((id) => claimView(id, lang) as Claim);
  // Neighbouring instructions often come from the same page; name that page once, under the last of them.
  return <ul className="jr-claims">{claims.map((c, i) => <li key={c.id ?? i}>{c.text}{claims[i + 1]?.url !== c.url && <a href={c.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} aria-hidden="true" /><span>{pick(C.source, lang)}: {c.source}, {pick(C.checked, lang)} {day(c.checkedOn)}</span></a>}{c.stale && <span className="warn">{pick(C.stale, lang)}</span>}</li>)}</ul>;
}

export default function Plan(s: Shared) {
  const { twin, lang, active } = s;
  const p = (x: Two) => pick(x, lang);
  const goal = active?.goal;
  const plan = active && goal ? (planFor(twin, active) as unknown as PlanShape) : null;
  // Until the open question is answered, no step is certain enough to send someone to an office.
  const asking = Boolean(plan?.target && nextQuestion(twin, active));
  const actions = active ? (actionsFor(twin, active.person) as Record<string, Action>) : {};
  const offices = (plan?.steps ?? []).reduce<Step[][]>((all, st) => { const last = all.at(-1); if (last?.[0].dept === st.dept) last.push(st); else all.push([st]); return all; }, []);
  return (
    <section className="card" aria-labelledby="jr-plan">
      <h2 id="jr-plan">{p(C.plan)}</h2>
      {!plan?.target ? <p className={goal === "other_pension" ? "warn" : "muted"}>{p(goal === "other_pension" ? C.noRules : C.planEmpty)}</p> : <>
        {plan.stop && <div className="warn" role="alert"><strong>{p(C.stopTitle)}</strong><Claims ids={[plan.stop.claim]} lang={lang} /><p>{p(C.stopBody)}</p></div>}
        {plan.gates.some((g) => g.value === "unknown") && !plan.stop && <div className="note">{plan.gates.filter((g) => g.value === "unknown").map((g) => <Claims key={g.fact} ids={[g.claim]} lang={lang} />)}</div>}
        {asking && <p className="status">{p(C.planOpen)}</p>}
        <ol className="jr-offices">
          {offices.map((o) => <li key={o[0].id}><h3 className="jr-office">{p(OFFICES[o[0].dept])}</h3><ol className="jr-steps">{o.map((st) => {
            const state = asking && st.state === "now" ? "check" : st.state;
            const Icon = ICON[state]; const current = !asking && st.id === plan.nextStep;
            const body = <StepBody {...s} step={st} action={actions[st.id]} />;
            return <li key={st.id} className={`is-${state}${current ? " is-current" : ""}`} aria-current={current ? "step" : undefined}>
              <span className="jr-dot"><Icon size={18} aria-hidden="true" /></span>
              <div>{(current || state === "waiting" || state === "check") && <p className="jr-state">{p(STATES[state])}</p>}
                {current ? <><h4>{p(st.title)}</h4>{body}</> : st.state === "done" ? <h4>{p(FACTS[nodes[st.id].fact])}</h4> : <details><summary><h4>{p(st.title)}</h4></summary>{body}</details>}
              </div></li>;
          })}</ol></li>)}
        </ol>
        {plan.conflicts.map((c) => <p key={c.id} className="note">{p(c.text)}</p>)}
      </>}
      {goal && ((GOALS as Record<string, { help?: string[] }>)[goal]?.help?.length ?? 0) > 0 && <details className="jr-more"><summary>{lang === "en" ? "Helplines and complaints" : "हेल्पलाइन और शिकायत"}</summary><Claims ids={(GOALS as Record<string, { help?: string[] }>)[goal].help!} lang={lang} /></details>}
    </section>
  );
}

function StepBody({ step, action, j, twin, active, lang }: Shared & { step: Step; action?: Action }) {
  const [form, setForm] = useState<null | "submit" | "ref" | "site" | "result">(null);
  const [value, setValue] = useState("");
  const [status, setStatus] = useState("pending");
  const [date, setDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const p = (x: Two) => pick(x, lang);
  const person = active!.person;
  const reasons = REASONS as Record<string, Two>;
  const finish = (r: { ok: boolean; reason?: string }) => {
    if (r.ok) { setForm(null); setValue(""); setError(null); return; }
    setError(p(r.reason === "already_open" ? C.dupOpen : r.reason === "already_done" ? C.dupDone : reasons[r.reason ?? ""] ?? C.saveFail));
  };
  const act = async (f: () => Promise<{ ok: boolean; reason?: string }>) => { try { finish(await f()); } catch { setError(p(C.saveFail)); } };
  const fact = (v: string) => act(async () => { await j.append([factEvent(twin, person, nodes[step.id].fact, v, { kind: "user" })]); return { ok: true }; });
  const open = step.state === "waiting" && action;
  const level = open || action?.level === "rejected" ? (STATUS_TEXT as Record<string, { label: Two; unverified: Two | null }>)[action!.level] : null;
  const due = action ? (deadlineFor(step.id, action.startedHlc) as { date: string; claim: string } | null) : null;

  return <div className="jr-body">
    {level && <div className={action!.level === "rejected" ? "warn" : "status"}><strong>{p(level.label)}</strong>{action!.reference && <span className="jr-ref">{action!.reference}</span>}{action!.references.length > 1 && <span>{p(C.twoRefs)}: {action!.references.join(", ")}</span>}{action!.checkedOn && <span>{p(action!.officialStatus === "approved" ? C.approved : C.pending)}, {day(action!.checkedOn)}</span>}{action!.level === "rejected" && <span>{action!.reason}</span>}{level.unverified && <span>{p(level.unverified)}</span>}</div>}
    {open && (due ? <p>{p(C.dueBy)} <strong>{day(due.date)}</strong></p> : <p className="muted">{p(C.noDeadline)}</p>)}
    {step.blockedBy.length > 0 && <p className="muted">{p(C.before)}: {step.blockedBy.map((b) => p(nodes[b].title)).join(", ")}</p>}
    <Claims ids={step.blockedBy.length ? step.claims : step.steps} lang={lang} />
    {form === null && <div className="row">
      {step.state === "check" && <><button type="button" className="btn is-quiet" onClick={() => fact("yes")}>{p(C.answerYes)}</button><button type="button" className="btn is-quiet" onClick={() => fact("no")}>{p(C.answerNo)}</button></>}
      {step.state === "now" && !step.submits && step.kind === "document" && <button type="button" className="btn" onClick={() => fact("yes")}>{p(ANSWERS.yes)}: {p(FACTS[nodes[step.id].fact])}</button>}
      {step.state === "now" && step.submits && <button type="button" className="btn" onClick={() => { const g = canStart(twin, person, step.id) as { ok: boolean; reason?: string }; if (g.ok) setForm("submit"); else finish(g); }}>{p(C.submitted)}</button>}
      {step.state === "now" && !step.submits && step.kind === "outcome" && <button type="button" className="btn" onClick={() => setForm("result")}>{p(C.gotResult)}</button>}
      {open && <>{action!.level === "claimed" && <button type="button" className="btn" onClick={() => setForm("ref")}>{p(C.addRef)}</button>}
        <button type="button" className="btn is-quiet" onClick={() => setForm("site")}>{p(C.sawStatus)}</button><button type="button" className="btn is-quiet" onClick={() => setForm("result")}>{p(C.gotResult)}</button></>}
    </div>}

    {(form === "submit" || form === "ref") && <form className="form" onSubmit={(e) => { e.preventDefault(); act(() => form === "submit" ? j.submit(person, step.id, { reference: value }) : j.update(action!, { level: "evidenced", reference: value })); }}>
      <label className="field"><span>{p(C.refLabel)}</span><input autoFocus autoComplete="off" autoCapitalize="characters" value={value} onChange={(e) => setValue(e.target.value)} aria-invalid={Boolean(error)} /></label>
      <div className="row"><button className="btn" disabled={!value.trim()}>{p(C.save)}</button>{form === "submit" && <button type="button" className="btn is-quiet" onClick={() => act(() => j.submit(person, step.id))}>{p(C.noRef)}</button>}<Cancel /></div></form>}

    {form === "site" && <form className="form" onSubmit={(e) => { e.preventDefault(); act(() => j.update(action!, status === "rejected" ? { level: "rejected", reason: value } : { level: "official_seen", officialStatus: status, checkedOn: date })); }}>
      <label className="field"><span>{p(C.siteSays)}</span><select value={status} onChange={(e) => setStatus(e.target.value)}><option value="pending">{p(C.pending)}</option><option value="approved">{p(C.approved)}</option><option value="rejected">{p(C.rejected)}</option></select></label>
      {status === "rejected" ? <label className="field"><span>{p(C.reason)}</span><input value={value} onChange={(e) => setValue(e.target.value)} /></label> : <label className="field"><span>{p(C.onDate)}</span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>}
      <div className="row"><button className="btn">{p(C.save)}</button><Cancel /></div></form>}

    {form === "result" && <form className="form" onSubmit={(e) => { e.preventDefault(); act(async () => {
      if (!action) { const r = await j.submit(person, step.id, { reference: value }); if (!r.ok) return r; }
      const a = action ?? Object.values(j.state.actions).find((x) => x.person === person && x.node === step.id)!;
      return j.update(a, { level: "outcome_confirmed", reference: value }); }); }}>
      <label className="field"><span>{p(C.resultRef)}</span><input autoComplete="off" value={value} onChange={(e) => setValue(e.target.value)} aria-invalid={Boolean(error)} /></label><p className="muted">{p(C.resultHint)}</p>
      <div className="row"><button className="btn" disabled={!value.trim()}>{p(C.save)}</button><Cancel /></div></form>}
    {error && <p className="warn" role="alert">{error}</p>}
  </div>;

  function Cancel() { return <button type="button" className="btn is-quiet" onClick={() => { setForm(null); setError(null); setValue(""); }}>{p(C.cancel)}</button>; }
}
