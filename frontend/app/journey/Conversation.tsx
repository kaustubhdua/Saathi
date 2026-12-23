"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { Mic, Plus, Send, Square, Volume2 } from "lucide-react";
import { QUESTIONS, choose, goalTitle, nextQuestion, replyLanguage, understand } from "../../lib/engine/dialogue.mjs";
import { answerQuestion } from "../../lib/engine/ask.mjs";
import { detectLanguage, redactIdentifiers } from "../../lib/engine/text.mjs";
import { ANSWERS, C, FIELDS, PEOPLE, SYMPTOMS, pick, type Reply } from "./copy";
import { canListen, listen, recordNote, speak } from "./voice";
import { Claims } from "./Plan";
import type { Case, Shared } from "./Journey";

type Props = Shared & { cases: Case[]; reply: Reply; heardIn(r: Reply): void; activate(id: string | null): void };
type Note = { id: string; at: number; blob: Blob };
type Result = { events: { type: string; data: object }[]; active: Case; understood?: boolean };
type Guess = { goal: string; symptom: string | null; person?: string | null };
type Answer = { goal: string; title: string; claims: { id: string }[]; conflict: string | null; fallback: { id: string } | null; report: boolean };
const LOCAL = ["hi", "hry", "en", "hinglish", "mixed", "unknown"];

export default function Conversation({ j, twin, lang, online, active, vault, cases, reply, heardIn, activate }: Props) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [mic, setMic] = useState<"idle" | "ask" | "on" | "recording">("idle");
  const [heard, setHeard] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [missed, setMissed] = useState(false);
  const [foreign, setForeign] = useState<{ text: string; unclear?: boolean; guess?: Guess | null } | null>(null);
  const [answer, setAnswer] = useState<(Answer & { asked: string }) | null>(null);
  const [age, setAge] = useState("");
  const [notes, setNotes] = useState<Note[]>([]);
  const stopper = useRef<{ stop(): void } | null>(null);
  const questionRef = useRef<HTMLHeadingElement>(null);
  const p = (x: { en: string; hi: string }) => pick(x, lang);

  const asked = foreign ? null : active;
  const pending = active || foreign ? (nextQuestion(twin, asked) as string | null) : null;
  const q = pending ? (QUESTIONS as unknown as Record<string, { text: Record<Reply, string>; kind: string; options?: string[] }>)[pending] : null;
  
  useEffect(() => { vault.notes.all().then(setNotes).catch(() => {}); }, [vault]);
  useEffect(() => () => stopper.current?.stop(), []);

  const commit = async (r: Result) => {
    await j.append(r.events);
    activate(r.active.id);
    setMissed(r.understood === false); setText(""); setHeard(null); setAge(""); setForeign(null);
    requestAnimationFrame(() => questionRef.current?.focus());
  };
  const guard = async (work: () => Promise<void>) => { setBusy(true); setError(null); try { await work(); } catch { setError(p(C.saveFail)); } finally { setBusy(false); } };

  const say = (words: string) => guard(async () => {
    const code = String(detectLanguage(words));
    if (!LOCAL.includes(code)) { setForeign({ text: words }); setText(""); setHeard(null); return; }
    const inLang = replyLanguage(words, reply) as Reply;
    heardIn(inLang);
    const known = answerQuestion(words, (active?.goal ?? null) as null, inLang === "en" ? "en" : "hi") as Answer | null;
    setAnswer(known && { ...known, asked: words });
    if (known && !known.report) {
      // A question is only a question: it must not be read as "yes" to whatever Saathi had asked.
      await j.append([{ type: "TURN", data: { role: "user", text: redactIdentifiers(words), lang: detectLanguage(words) } }]);
      setMissed(false); setText(""); setHeard(null); setForeign(null);
      return;
    }
    const r = understand(twin, active, words, { pending: known ? null : pending as null }) as Result;
    await commit(r);
    if (r.understood === false && r.active.goal === "unknown") { setMissed(false); setForeign({ text: words, unclear: true }); }
  });
  const tap = (value: string) => guard(() => commit({ ...(choose(twin, asked, pending, value) as Result), understood: true }));

  const askServer = () => guard(async () => {
    try {
      const r = await fetch("/backend/api/v1/intent/assist", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: redactIdentifiers(foreign!.text) }), signal: AbortSignal.timeout(45_000) });
      const guess = r.ok ? await r.json() : null;
      setForeign({ ...foreign!, guess: guess && guess.goal !== "unknown" ? guess : null });
    } catch { setForeign({ ...foreign!, guess: null }); }
  });
  const acceptGuess = () => guard(async () => {
    const g = foreign!.guess!;
    await commit(understand(twin, active, foreign!.text, { frame: { goal: g.goal, symptom: g.symptom, field: null, beneficiary: g.person ?? null, facts: {}, evidence: [], language: detectLanguage(foreign!.text) } as never }) as Result);
  });

  const startListening = () => {
    setError(null); setMic("on");
    stopper.current = listen(lang, {
      text: (t) => setHeard(t),
      fail: (why) => setError(p(why === "not-allowed" || why === "service-not-allowed" ? C.micDenied : C.voiceFail)),
      end: () => setMic("idle"),
    });
  };
  const pressMic = async () => {
    if (mic === "on" || mic === "recording") { stopper.current?.stop(); return; }
    if (online && canListen()) { if (await vault.getMeta("voiceOk")) startListening(); else setMic("ask"); return; }
    try {
      setMic("recording"); setError(null);
      stopper.current = await recordNote(async (b) => { await vault.notes.add(b); setNotes(await vault.notes.all()); }, () => setMic("idle"));
    } catch { setMic("idle"); setError(p(C.micDenied)); }
  };
  const transcribe = (n: Note) => guard(async () => {
    const form = new FormData(); form.append("audio", n.blob, "note.webm"); form.append("language", lang);
    try {
      const r = await fetch("/backend/api/v1/voice/turn", { method: "POST", body: form, signal: AbortSignal.timeout(50_000) });
      const body = await r.json();
      if (!r.ok || !body.transcript) throw new Error();
      setHeard(body.transcript);
    } catch { setError(p(C.noteFail)); }
  });

  // Words typed on the front page, handed over inside this tab.
  const first = useRef(say);
  useEffect(() => { first.current = say; });
  useEffect(() => {
    const kept = sessionStorage.getItem("saathi-start");
    if (!kept) return;
    sessionStorage.removeItem("saathi-start");
    try { const { words } = JSON.parse(kept) as { words?: string }; if (words) queueMicrotask(() => first.current(words)); } catch { /* not ours */ }
  }, []);

  const label = (value: string) => pending === "field" ? p(FIELDS[value]) : goalTitle(value, lang);
  const recordMode = !online || !canListen();

  return (
    <section className="card" aria-labelledby="jr-talk">
      <h2 id="jr-talk">{p(C.talk)}</h2>
      {cases.length > 0 && (
        <div className="jr-tabs choices" role="group" aria-label={p(C.cases)}>
          {cases.map((c) => <button key={c.id} type="button" aria-pressed={active?.id === c.id} onClick={() => activate(c.id)}>{goalTitle(c.goal, lang)}{c.person !== "self" && <small>{p(PEOPLE[c.person])}</small>}</button>)}
          <button type="button" aria-pressed={!active} onClick={() => activate("new")}><Plus size={18} aria-hidden="true" />{p(C.newWork)}</button>
        </div>
      )}

      {active && active.goal !== "unknown" && (
        <div className="jr-understood">
          <p className="muted">{p(C.understood)}</p>
          <p><strong>{goalTitle(active.goal, lang)}{active.field ? `: ${p(FIELDS[active.field])}` : ""}</strong><br />{p(PEOPLE[active.person])}{active.symptom ? `: ${p(SYMPTOMS[active.symptom])}` : ""}</p>
          <div className="row"><button type="button" className="link" onClick={() => guard(async () => { await j.append([{ type: "CASE_CLOSED", data: { id: active.id } }, { type: "CASE", data: { person: active.person, goal: "unknown", field: null, symptom: null, evidence: [] } }]); activate(`${active.person}:unknown:`); })}>{p(C.wrong)}</button>
            {active.evidence?.length > 0 && <details className="jr-why"><summary>{p(C.whyThis)}</summary><p>{p(C.because)}: {active.evidence.map((e) => `“${e}”`).join(", ")}</p></details>}</div>
        </div>
      )}

      {foreign && (
        <div className="jr-understood">
          <p className="jr-said">{redactIdentifiers(foreign.text)}</p>
          {foreign.guess === undefined ? <><p>{p(foreign.unclear ? C.unclearLang : C.otherLang)}</p><button type="button" className="btn is-quiet" disabled={busy || !online} aria-busy={busy} onClick={askServer}>{p(busy ? C.askingServer : C.askServer)}</button></>
            : foreign.guess ? <><p>{p(C.guess)} <strong>{goalTitle(foreign.guess.goal, lang)}{foreign.guess.person ? `, ${p(PEOPLE[foreign.guess.person])}` : ""}</strong></p><div className="row"><button type="button" className="btn" disabled={busy} onClick={acceptGuess}>{p(ANSWERS.yes)}</button><button type="button" className="btn is-quiet" onClick={() => setForeign({ ...foreign, guess: null })}>{p(ANSWERS.no)}</button></div></>
              : <p role="alert">{p(C.guessFail)}</p>}
        </div>
      )}

      {answer && (
        <div className="jr-answer" role="status">
          <p className="muted">{p(C.yourQuestion)}: {answer.asked}</p>
          <h3>{answer.title}</h3>
          {answer.claims.length > 0 ? <Claims ids={answer.claims.map((c) => c.id)} lang={lang} /> : <><p>{p(C.noFact)}</p>{answer.fallback && <><p>{p(C.askThem)}:</p><Claims ids={[answer.fallback.id]} lang={lang} /></>}</>}
          {answer.conflict && <p>{answer.conflict}</p>}
          <div className="row">{active?.goal !== answer.goal && <button type="button" className="btn is-quiet" disabled={busy} onClick={() => guard(async () => { await commit(understand(twin, active, answer.asked) as Result); setAnswer(null); })}>{p(C.startThis)}</button>}
            <button type="button" className="link" onClick={() => setAnswer(null)}>{p(C.closeIt)}</button></div>
        </div>
      )}

      {q && !foreign?.guess && (
        <div className="jr-question">
          {missed && <p className="warn" role="alert">{p(C.notCaught)}</p>}
          <div className="jr-qline"><h3 aria-label={`${p(C.question)}: ${q.text[reply]}`} ref={questionRef} tabIndex={-1} aria-live="polite">{q.text[reply]}</h3>
            <button type="button" className="icon-btn" aria-label={p(C.listenBtn)} onClick={() => speak(q.text[reply], lang)}><Volume2 size={22} aria-hidden="true" /></button></div>
          {q.kind === "yesno" && <div className="jr-answers">{Object.keys(ANSWERS).map((a) => <button key={a} type="button" className="btn is-quiet" disabled={busy} onClick={() => tap(a)}>{p(ANSWERS[a])}</button>)}</div>}
          {q.kind === "choice" && <div className="jr-choices">{q.options!.map((o) => <button key={o} type="button" className="btn is-quiet" disabled={busy} onClick={() => tap(o)}>{label(o)}</button>)}</div>}
          {q.kind === "age" && <form className="row" onSubmit={(e: FormEvent) => { e.preventDefault(); if (age) say(lang === "en" ? `${age} years` : `${age} साल`); }}>
            <label className="field is-short"><span>{p(C.years)}</span><input inputMode="numeric" pattern="[0-9]*" maxLength={3} value={age} onChange={(e) => setAge(e.target.value.replace(/\D/g, ""))} /></label>
            <button className="btn" disabled={busy || !(Number(age) >= 18 && Number(age) <= 110)}>{p(C.next)}</button>
            <button type="button" className="btn is-quiet" disabled={busy} onClick={() => tap("unknown")}>{p(ANSWERS.unknown)}</button></form>}
        </div>
      )}

      {notes.length > 0 && (
        <div className="jr-notes"><h3>{p(C.notes)}</h3>{online && <p className="muted">{p(C.noteSend)}</p>}
          {notes.map((n) => <NoteRow key={n.id} note={n} busy={busy || !online} toText={p(C.toText)} remove={p(C.remove)} onText={() => transcribe(n)} onRemove={async () => { await vault.notes.remove(n.id); setNotes(await vault.notes.all()); }} />)}
        </div>
      )}
      {cases.length === 0 && !q && <div className="jr-next"><h3>{p(C.afterTitle)}</h3><ol>{[C.after1, C.after2, C.after3].map((x) => <li key={x.en}>{p(x)}</li>)}</ol></div>}

      <div className={`jr-dock ${active ? "" : "is-first"}`}>
      {error && <p className="warn" role="alert">{error}</p>}
      {mic === "ask" && (
        <div className="jr-understood" role="group" aria-label={p(C.speakBtn)}>
          <p>{p(C.voiceConsent)}</p>
          <div className="row"><button type="button" className="btn" onClick={async () => { await vault.setMeta("voiceOk", true); await j.append([{ type: "CONSENT", data: { scope: "browser_speech", granted: true } }]); startListening(); }}>{p(C.allow)}</button><button type="button" className="btn is-quiet" onClick={() => setMic("idle")}>{p(C.notNow)}</button></div>
        </div>
      )}
      {heard !== null && (
        <form className="jr-understood" onSubmit={(e) => { e.preventDefault(); say(heard); }}>
          <label className="field"><span>{p(C.heard)}</span><input value={heard} onChange={(e) => setHeard(e.target.value)} /></label>
          <button className="btn" disabled={busy || !heard.trim()}>{p(C.useIt)}</button>
        </form>
      )}

      <form className="jr-say" onSubmit={(e) => { e.preventDefault(); if (text.trim()) say(text.trim()); }}>
        <button type="button" className={`jr-mic ${mic === "on" || mic === "recording" ? "is-on" : ""}`} aria-pressed={mic === "on" || mic === "recording"} onClick={pressMic}>
          {mic === "on" || mic === "recording" ? <Square size={24} aria-hidden="true" /> : <Mic size={26} aria-hidden="true" />}<span>{p(mic === "on" || mic === "recording" ? C.stop : recordMode ? C.recordLater : C.speakBtn)}</span></button>
        <label className="field"><span className="sr">{p(C.talk)}</span><textarea rows={2} maxLength={1000} value={text} placeholder={p(active ? C.askMore : C.placeholder)} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} /></label>
        <button className="btn" disabled={busy || !text.trim()}><Send size={20} aria-hidden="true" /><span>{p(C.send)}</span></button>
      </form>
      </div>
    </section>
  );
}

function NoteRow({ note, busy, toText, remove, onText, onRemove }: { note: Note; busy: boolean; toText: string; remove: string; onText(): void; onRemove(): void }) {
  const player = useRef<HTMLAudioElement>(null);
  useEffect(() => { const u = URL.createObjectURL(note.blob); if (player.current) player.current.src = u; return () => URL.revokeObjectURL(u); }, [note.blob]);
  return <div className="row"><audio controls ref={player} /><button type="button" className="btn is-quiet" disabled={busy} onClick={onText}>{toText}</button><button type="button" className="btn is-quiet" onClick={onRemove}>{remove}</button></div>;
}
