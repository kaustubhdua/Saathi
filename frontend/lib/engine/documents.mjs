// Document intelligence over OCR text. Reads and compares; never edits a document.
import { asciiDigits, foldDevanagari, romanKey } from "./text.mjs";
import { checkReference, verhoeff } from "./outcome.mjs";

const t = (en, hi) => ({ en, hi });
export const KINDS = {
  family_id: { title: t("Family ID", "फैमिली आईडी"), required: ["name", "dob"], cues: [/parivar\s*pehchan/i, /family\s*id/i, /परिवार\s*पहचान/, /फैमिली\s*आईडी/, /\bPPN\b/] },
  aadhaar: { title: t("Aadhaar", "आधार"), required: ["name", "dob", "address"], cues: [/aadhaar/i, /आधार/, /unique identification/i, /\b\d{4}\s\d{4}\s\d{4}\b/] },
  school_certificate: { title: t("School certificate", "स्कूल सर्टिफिकेट"), required: ["name", "dob"], cues: [/school/i, /leaving certificate/i, /विद्यालय/, /स्कूल/, /admission no/i] },
  birth_certificate: { title: t("Birth certificate", "जन्म प्रमाण पत्र"), required: ["name", "dob"], cues: [/birth certificate/i, /certificate of birth/i, /जन्म\s*प्रमाण/] },
  income_certificate: { title: t("Income certificate", "आय प्रमाण पत्र"), required: ["name", "income", "issued"], cues: [/income certificate/i, /आय\s*प्रमाण/] },
  bank_passbook: { title: t("Bank passbook", "बैंक पासबुक"), required: ["name", "account"], cues: [/pass\s*book/i, /\bIFSC\b/i, /savings account/i, /पासबुक/] },
  acknowledgement: { title: t("Acknowledgement slip", "पावती पर्ची"), required: ["reference", "issued"], cues: [/acknowledg/i, /पावती/, /request (no|number|id)/i, /application (no|number|id)/i, /received on/i] },
  rejection: { title: t("Rejection letter", "अस्वीकृति पत्र"), required: ["reference", "reason"], cues: [/reject/i, /अस्वीकृत/, /not approved/i, /reason for/i] },
};
export const FIELD_TITLES = {
  name: t("Name", "नाम"), dob: t("Birth date", "जन्मतिथि"), address: t("Address", "पता"), income: t("Yearly income", "सालाना आमदनी"), issued: t("Issue date", "जारी होने की तारीख"),
  account: t("Bank account (last 4)", "बैंक खाता (आख़िरी 4)"), reference: t("Reference number", "संदर्भ नंबर"), reason: t("Reason", "कारण"), aadhaar: t("Aadhaar (last 4)", "आधार (आख़िरी 4)"),
};

export function classify(text) {
  const x = foldDevanagari(text);
  const scores = Object.entries(KINDS).map(([kind, k]) => [kind, k.cues.filter((re) => re.test(x)).length]).sort((a, b) => b[1] - a[1]);
  // The heading outranks a passing mention further down.
  const head = x.split("\n").filter((l) => l.trim()).slice(0, 6).join("\n");
  const inHead = scores.map(([kind, n]) => [kind, n + 1.5 * KINDS[kind].cues.slice(0, kind === "aadhaar" ? 3 : 5).filter((re) => re.test(head)).length]).sort((a, b) => b[1] - a[1]);
  const [best, second] = inHead;
  if (!best[1] || best[1] === second[1]) return { kind: "unknown", score: best[1] };
  return { kind: best[0], score: best[1] };
}

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
/** Day-first, as on Indian documents. Returns ISO or null; impossible dates are rejected, not repaired. */
export function parseDate(raw) {
  const s = asciiDigits(raw);
  let m = s.match(/\b(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{4})\b/);
  let d, mo, y;
  if (m) [d, mo, y] = [+m[1], +m[2], +m[3]];
  else if ((m = s.match(/\b(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?,?\s+(\d{4})\b/)) && MONTHS.includes(m[2].toLowerCase())) [d, mo, y] = [+m[1], MONTHS.indexOf(m[2].toLowerCase()) + 1, +m[3]];
  else return null;
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (y < 1900 || y > 2100 || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

const LABELS = {
  name: /^(?:.*?\b)?(?:name of (?:member|student|applicant|account holder|child)|member name|student name|applicant(?: name)?|account holder|name|नाम)\s*(?:\/\s*\S+)?\s*[:：;=-]\s*(.+)$/i,
  // Table layouts have no colon, so the label must start the line.
  nameInTable: /^(?:name of (?:member|student|applicant|account holder|child)|member name|student name|applicant(?: name)?|account holder|name|नाम)(?:\s*\/\s*name)?\s+(.+)$/i,
  dob: /(?:date of birth|birth date|d\.?\s?o\.?\s?b\.?|जन्म\s*तिथि|जन्मतिथि)[^0-9०-९]*(.+)$/i,
  address: /(?:^(?:address|पता)(?:\s*\/\s*address)?\s+|(?:address|पता)\s*(?:\/\s*\S+)?\s*[:：;-]\s*)(.+)$/i,
  income: /(?:annual income|family income|yearly income|income|वार्षिक आय|आय)\s*(?:\/\s*[^\d:]+)?\s*[:：;-]?\s*(?:rs\.?|₹|inr|%|z|r)?\s*([\d०-९][\d०-९,. ]{2,})/i,
  issued: /(?:date of issue|issue date|issued on|dated|received on|date|जारी\s*(?:होने की )?(?:तिथि|तारीख|दिनांक)|दिनांक)\s*(?:\/\s*[^\d:]+)?\s*[:：;-]?\s*(.*\d.*)$/i,
  account: /(?:account\s*(?:no|number)|a\/c\s*(?:no)?|खाता\s*(?:संख्या|नंबर))[^0-9०-९]*([\d०-९ ]{8,22})/i,
  reference: /(?:(?:reference|request|application|acknowledg\w*|ticket|ref)\s*(?:no|number|id)|संदर्भ\s*(?:संख्या|नंबर))\.?\s*(?:\/\s*[^:]+)?\s*[:：;-]?\s*([A-Za-z0-9/_-]{6,40})/i,
  reason: /(?:^(?:reason(?: for \w+)?|कारण)\s+|(?:reason(?: for \w+)?|कारण)\s*(?:\/\s*\S+)?\s*[:：;-]\s*)(.+)$/i,
};
const WANTED = { family_id: ["name", "dob", "income", "address"], aadhaar: ["name", "dob", "address"], school_certificate: ["name", "dob", "issued"], birth_certificate: ["name", "dob", "issued"], income_certificate: ["name", "income", "issued"], bank_passbook: ["name", "account"], acknowledgement: ["name", "reference", "issued"], rejection: ["name", "reference", "issued", "reason"], unknown: ["name", "dob", "reference", "issued"] };

export function extract(text, kind = classify(text).kind) {
  const lines = foldDevanagari(text).split(/\r?\n/).map((l) => l.replace(/\s[~=_—–|»«]+\s/g, " : ").trim()).filter(Boolean);
  const fields = {};
  for (const f of WANTED[kind] ?? WANTED.unknown) {
    for (const line of lines) {
      if (f === "name" && /(father|mother|husband|school|bank|branch|head of family|पिता|माता|पति|विद्यालय)/i.test(line.split(/[:：]/)[0])) continue;
      if (f === "issued" && /birth|जन्म|valid|d\.?o\.?b/i.test(line)) continue;
      const m = line.match(LABELS[f]) ?? (f === "name" ? line.match(LABELS.nameInTable) : null);
      if (!m) continue;
      let v = m[1].trim();
      if (f === "dob" || f === "issued") v = parseDate(v);
      else if (f === "income") { const n = Number(asciiDigits(v).replace(/[^\d]/g, "")); v = Number.isFinite(n) && n > 0 ? n : null; }
      else if (f === "account") v = asciiDigits(v).replace(/\D/g, "").slice(-4);
      else if (f === "reference") { const r = checkReference(v); v = r.ok ? r.ref : null; }
      else if (f === "name") { v = v.replace(/[^\p{L}\p{M}. ]/gu, " ").replace(/\s+/g, " ").trim(); if (v.length < 3) v = null; }
      else v = v.replace(/^[:：;\s-]+/, "").slice(0, 160).replace(/\b\d{4}\s?\d{4}\s?(\d{4})\b/g, "XXXX XXXX $1");
      if (v) { fields[f] = { value: v, from: f === "account" ? "…" + v : line.slice(0, 160).replace(/\b\d{4}\s?\d{4}\s?(\d{4})\b/g, "XXXX XXXX $1") }; break; }
    }
  }
  if (kind === "aadhaar" || kind === "family_id") {
    const m = asciiDigits(text).match(/\b(\d{4})\s?(\d{4})\s?(\d{4})\b/);
    if (m) fields.aadhaar = { value: m[3], valid: verhoeff(m[1] + m[2] + m[3]), from: `XXXX XXXX ${m[3]}` };
  }
  return fields;
}

export function analyse(text) {
  const { kind, score } = classify(text);
  const fields = extract(text, kind);
  return { kind, score, fields, missing: (KINDS[kind]?.required ?? []).filter((f) => !fields[f]) };
}

export function ageOn(dob, today) {
  const [y, m, d] = dob.split("-").map(Number);
  const now = [today.getFullYear(), today.getMonth() + 1, today.getDate()];
  return now[0] - y - (now[1] < m || (now[1] === m && now[2] < d) ? 1 : 0);
}
const financialYear = (iso) => { const [y, m] = iso.split("-").map(Number); return m >= 4 ? y : y - 1; };
const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const show = (iso) => iso.split("-").reverse().join("/");
const val = (doc, f) => doc.fields?.[f]?.value;

const nameTokens = (n) => n.toLowerCase().replace(/\b(shri|smt|sh|mr|mrs|kumari|km)\b\.?/g, " ").split(/[^\p{L}\p{M}]+/u).filter(Boolean).map(romanKey).sort();
export function namesMatch(a, b) {
  if (/[\u0900-\u097F]/.test(a) !== /[\u0900-\u097F]/.test(b)) return null; // different scripts: cannot judge
  const A = nameTokens(a), B = nameTokens(b);
  const [s, l] = A.length <= B.length ? [A, B] : [B, A];
  return s.every((x) => l.includes(x));
}

const AGE_PROOF = ["birth_certificate", "school_certificate"];

/** Findings are explanations plus a *suggested* fact. The user confirms before anything changes. */
export function review(docs, today = new Date()) {
  const out = [];
  const by = (k) => docs.filter((d) => d.kind === k);
  for (const d of docs) {
    const name = KINDS[d.kind]?.title;
    if (!name) { out.push({ id: `unknown:${d.docId}`, severity: "ask", docs: [d.docId], text: t("This paper was not recognised. Choose its type yourself.", "यह कागज़ पहचान में नहीं आया। इसका प्रकार खुद चुनें।") }); continue; }
    for (const f of KINDS[d.kind].required) if (!val(d, f)) out.push({ id: `missing:${d.docId}:${f}`, severity: "ask", docs: [d.docId], text: t(`${FIELD_TITLES[f].en} could not be read on the ${name.en}. Type it in or take a clearer photo.`, `${name.hi} पर ${FIELD_TITLES[f].hi} पढ़ी नहीं गई। खुद लिखें या साफ़ फोटो लें।`) });
    if (d.kind === "income_certificate" && val(d, "issued") && financialYear(val(d, "issued")) < financialYear(isoDay(today)))
      out.push({ id: `expired:${d.docId}`, severity: "problem", docs: [d.docId], claim: "inc_validity", suggest: { key: "income_certificate", value: "no" }, text: t(`The income certificate was issued on ${show(val(d, "issued"))}, in an earlier financial year. A new one is needed.`, `आय प्रमाण पत्र ${show(val(d, "issued"))} को जारी हुआ था, यानी पिछले वित्तीय वर्ष में। नया चाहिए।`) });
    if (d.kind === "aadhaar" && val(d, "address")) {
      const ok = /haryana|हरियाणा/i.test(val(d, "address"));
      out.push(ok ? { id: `addr:${d.docId}`, severity: "ok", docs: [d.docId], suggest: { key: "aadhaar_haryana", value: "yes" }, claim: "ppp_aadhaar", text: t("The Aadhaar shows a Haryana address.", "आधार पर हरियाणा का पता है।") }
        : { id: `addr:${d.docId}`, severity: "ask", docs: [d.docId], claim: "ppp_aadhaar", text: t("No Haryana address was read on the Aadhaar. Check it yourself.", "आधार पर हरियाणा का पता नहीं दिखा। खुद देख लें।") });
    }
  }
  const [ppp] = by("family_id").slice(-1);
  if (ppp && val(ppp, "dob")) {
    const pAge = ageOn(val(ppp, "dob"), today);
    for (const proof of docs.filter((d) => AGE_PROOF.includes(d.kind) && val(d, "dob"))) {
      const title = KINDS[proof.kind].title, a = ageOn(val(proof, "dob"), today);
      if (val(proof, "dob") === val(ppp, "dob")) out.push({ id: `dob:${proof.docId}`, severity: "ok", docs: [ppp.docId, proof.docId], suggest: { key: "ppp_age_ok", value: "yes" }, text: t(`The birth date is the same on the Family ID and the ${title.en}.`, `फैमिली आईडी और ${title.hi} पर जन्मतिथि एक जैसी है।`) });
      else out.push({ id: `dob:${proof.docId}`, severity: "problem", docs: [ppp.docId, proof.docId], claim: "oa_data_decides", suggest: { key: "ppp_age_ok", value: "no" },
        text: t(`The birth dates differ. Family ID: ${show(val(ppp, "dob"))} (age ${pAge}). ${title.en}: ${show(val(proof, "dob"))} (age ${a}).${pAge < 60 && a >= 60 ? " The allowance uses the Family ID, so the person looks too young there." : ""}`,
          `जन्मतिथि अलग-अलग है। फैमिली आईडी: ${show(val(ppp, "dob"))} (उम्र ${pAge})। ${title.hi}: ${show(val(proof, "dob"))} (उम्र ${a})।${pAge < 60 && a >= 60 ? " भत्ता फैमिली आईडी से तय होता है, इसलिए वहाँ उम्र कम दिख रही है।" : ""}`) });
    }
  }
  for (let i = 0; i < docs.length; i++) for (let j = i + 1; j < docs.length; j++) {
    const a = docs[i], b = docs[j];
    if (!val(a, "name") || !val(b, "name") || namesMatch(val(a, "name"), val(b, "name")) !== false) continue;
    out.push({ id: `name:${a.docId}:${b.docId}`, severity: "problem", docs: [a.docId, b.docId], text: t(`The names differ: "${val(a, "name")}" and "${val(b, "name")}". Check that both papers belong to the same person.`, `नाम अलग-अलग हैं: "${val(a, "name")}" और "${val(b, "name")}"। देखें कि दोनों कागज़ एक ही व्यक्ति के हैं।`) });
  }
  return out;
}
