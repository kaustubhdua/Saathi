"use client";

import { useState } from "react";
import { handoverText } from "../../lib/engine/handover.mjs";
import { C, pick } from "./copy";
import type { Shared } from "./Journey";

/** What a CSC operator or officer needs, so the person does not have to explain again. */
export default function Handover({ twin, lang, active }: Shared) {
  const [copied, setCopied] = useState(false);
  if (!active || active.goal === "unknown") return null;
  const text = handoverText(twin, active, lang) as string;
  return (
    <section className="card" aria-labelledby="jr-human">
      <h2 id="jr-human">{pick(C.human, lang)}</h2><p>{pick(C.humanHint, lang)}</p>
      <pre className="jr-pre" tabIndex={0}>{text}</pre>
      <div className="row">
        {typeof navigator !== "undefined" && "share" in navigator && <button type="button" className="btn is-quiet" onClick={() => navigator.share({ text }).catch(() => {})}>{pick(C.share, lang)}</button>}
        <button type="button" className="btn is-quiet" onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true)).catch(() => {})}>{pick(copied ? C.copied : C.copy, lang)}</button>
      </div>
    </section>
  );
}
