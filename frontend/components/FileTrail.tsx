"use client";

import { useState } from "react";
import { Check, Lock } from "lucide-react";
import { planFor } from "../lib/engine/dialogue.mjs";
import { NODES, claimView } from "../lib/engine/knowledge.mjs";
import { OFFICES, pick, type Lang } from "../app/journey/copy";

type Step = { id: string; state: string; dept: string; title: { en: string; hi: string }; steps: string[] };
const nodes = NODES as unknown as Record<string, { fact: string; dept: string; title: { en: string; hi: string } }>;
// Records in the order the published rules need them. The person starts with one wrong.
const START: Record<string, boolean> = { family_id: true, ppp_age_ok: false, ppp_income_ok: true, ppp_bank_ok: true, oa_consent: false };
const NAMES: Record<string, { en: string; hi: string }> = {
  family_id: { en: "Family ID", hi: "फैमिली आईडी" }, ppp_age_ok: { en: "Birth date in it", hi: "उसमें जन्मतिथि" }, ppp_income_ok: { en: "Income in it", hi: "उसमें आमदनी" }, ppp_bank_ok: { en: "Bank account in it", hi: "उसमें बैंक खाता" }, oa_consent: { en: "Consent for the allowance", hi: "भत्ते के लिए सहमति" },
};
const words = {
  title: { en: "An uncle's old-age allowance", hi: "ताऊ का बुढ़ापा सम्मान भत्ता" },
  try: { en: "Tap a record to make it right or wrong. The answer comes from the same rules Saathi uses for you.", hi: "किसी रिकॉर्ड को दबाकर सही या गलत करें। जवाब उन्हीं नियमों से आता है जो साथी आपके लिए लगाता है।" },
  held: { en: "Held up at", hi: "यहाँ रुकी है" }, first: { en: "Do this first", hi: "पहले यह करें" }, clear: { en: "Nothing is holding it up. Wait for the Pension ID and the money.", hi: "कुछ नहीं रोक रहा। पेंशन आईडी और पैसे का इंतज़ार करें।" },
  given: { en: "Given", hi: "दी गई" }, notGiven: { en: "Not given yet", hi: "अभी नहीं दी" }, later: { en: "After the records", hi: "रिकॉर्ड के बाद" },
  right: { en: "Right", hi: "सही" }, wrong: { en: "Wrong or missing", hi: "गलत या नहीं है" }, source: { en: "Official source", hi: "सरकारी स्रोत" },
};

/** A file's path from office to office, worked out live by the real dependency engine. */
export default function FileTrail({ lang }: { lang: Lang }) {
  const [ok, setOk] = useState(START);
  const p = (x: { en: string; hi: string }) => pick(x, lang);
  const facts = Object.fromEntries(Object.entries({ aadhaar_haryana: true, age_60: true, income_under_3l: true, ...ok }).map(([k, v]) => [k, { value: v ? "yes" : "no" }]));
  const plan = planFor({ people: { uncle: { facts } }, actions: {} } as never, { goal: "old_age_pension", field: null, person: "uncle" } as never) as unknown as { steps: Step[]; nextStep: string };
  // Every record keeps its place on the page; the engine decides which one is holding the file.
  const rows = [...Object.keys(START), "oa_pension_id"].map((fact) => { const [id, n] = Object.entries(nodes).find(([, x]) => x.fact === fact)!; return { id, fact, dept: n.dept, title: n.title }; });
  const stuck = rows.findIndex((r) => r.id === plan.nextStep), step = plan.steps.find((x) => x.id === plan.nextStep)!;
  const recordsRight = Object.keys(START).every((f) => f === "oa_consent" || ok[f]);
  // Consent is asked for only after the records identify the person, so a wrong record takes it back.
  const flip = (fact: string) => setOk({ ...ok, [fact]: !ok[fact], ...(fact !== "oa_consent" && ok[fact] ? { oa_consent: false } : {}) });
  const waiting = nodes[step.id].fact === "oa_pension_id";
  const claim = claimView(step.steps[0], lang) as { text: string; url: string; source: string };
  const offices = [...new Set(rows.map((r) => r.dept))];
  const label = (fact: string) => fact !== "oa_consent" ? (ok[fact] ? words.right : words.wrong) : ok[fact] ? words.given : recordsRight ? words.notGiven : words.later;

  return (
    <section className="trail" aria-labelledby="trail-title">
      <h2 id="trail-title">{p(words.title)}</h2>
      <p className="muted">{p(words.try)}</p>
      <ol className="trail-offices">{offices.map((dept) => <li key={dept}><h3>{p(OFFICES[dept])}</h3><ul>{rows.map((r, at) => {
        if (r.dept !== dept) return null;
        const end = !(r.fact in ok), done = !end && ok[r.fact];
        const inner = <><span className="trail-dot" aria-hidden="true">{done ? <Check size={17} /> : at !== stuck ? <Lock size={15} /> : null}</span><span>{p(end ? r.title : NAMES[r.fact])}</span></>;
        return <li key={r.id} className={`trail-step ${at < stuck ? "is-past" : at === stuck ? "is-here" : "is-after"} ${done ? "is-ok" : ""}`}>{end ? <div>{inner}</div>
          : <button type="button" aria-pressed={done} disabled={r.fact === "oa_consent" && !recordsRight} onClick={() => flip(r.fact)}>{inner}<small>{p(label(r.fact))}</small></button>}</li>;
      })}</ul></li>)}</ol>
      <div className={waiting ? "trail-result is-clear" : "trail-result"} role="status">
        {waiting ? <p><strong>{p(words.clear)}</strong></p> : <><p>{p(words.held)} <strong>{p(OFFICES[step.dept])}</strong></p><p>{p(words.first)}: <strong>{p(step.title)}</strong></p></>}
        <p className="trail-how">{claim.text} <a href={claim.url} target="_blank" rel="noopener noreferrer">{p(words.source)}: {claim.source}</a></p>
      </div>
    </section>
  );
}
