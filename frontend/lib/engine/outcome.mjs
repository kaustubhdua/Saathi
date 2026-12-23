// Outcome verification: what a piece of evidence is worth. Clicking a button is never evidence.
export const LEVELS = ["not_started", "claimed", "evidenced", "official_seen", "outcome_confirmed"];
const t = (en, hi) => ({ en, hi });

/** Sanity check only. No official reference format was verified, so none is claimed. */
export function checkReference(raw) {
  const ref = String(raw ?? "").trim().toUpperCase().replace(/\s+/g, "");
  if (!/^[A-Z0-9/_-]{6,40}$/.test(ref) || (ref.match(/\d/g) ?? []).length < 3) return { ok: false, reason: "not_a_reference" };
  const digits = ref.replace(/\D/g, "");
  if (/^\d+$/.test(ref) && digits.length === 12 && verhoeff(digits)) return { ok: false, reason: "looks_like_aadhaar" };
  if (/^(\+?91)?[6-9]\d{9}$/.test(ref)) return { ok: false, reason: "looks_like_phone" };
  return { ok: true, ref };
}

const D = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]];
const P = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];
export const verhoeff = (digits) => /^\d+$/.test(digits) && [...digits].reverse().reduce((c, d, i) => D[c][P[i % 8][+d]], 0) === 0;

/**
 * Decide the level an update earns. Returns { ok, level } or { ok:false, reason }.
 * update: { level, reference?, docId?, officialStatus?, checkedOn?, reason? }
 */
export function judge(update, today = new Date()) {
  const future = (d) => !/^\d{4}-\d{2}-\d{2}$/.test(d ?? "") || Number.isNaN(Date.parse(d)) || Date.parse(d) > today.getTime() + 86400000;
  switch (update.level) {
    case "claimed": return { ok: true, level: "claimed" };
    case "evidenced": {
      if (update.docId) return { ok: true, level: "evidenced" };
      const r = checkReference(update.reference);
      return r.ok ? { ok: true, level: "evidenced", reference: r.ref } : { ok: false, reason: r.reason };
    }
    case "official_seen":
      if (future(update.checkedOn)) return { ok: false, reason: "needs_check_date" };
      return ["pending", "approved"].includes(update.officialStatus) ? { ok: true, level: "official_seen" } : { ok: false, reason: "needs_official_status" };
    case "rejected":
      return String(update.reason ?? "").trim().length >= 3 ? { ok: true, level: "rejected" } : { ok: false, reason: "needs_rejection_reason" };
    case "outcome_confirmed":
      // The result itself: a corrected record, an issued certificate, a Pension ID.
      if (update.docId) return { ok: true, level: "outcome_confirmed" };
      { const r = checkReference(update.reference); return r.ok ? { ok: true, level: "outcome_confirmed", reference: r.ref } : { ok: false, reason: "needs_result_evidence" }; }
    default: return { ok: false, reason: "unknown_level" };
  }
}

export const REASONS = {
  not_a_reference: t("That does not look like a reference number. Copy it from the slip.", "यह संदर्भ नंबर जैसा नहीं लगता। पर्ची से देखकर लिखें।"),
  looks_like_aadhaar: t("That looks like an Aadhaar number, so it was not saved. Enter the number on the slip.", "यह आधार नंबर जैसा है, इसलिए सेव नहीं किया। पर्ची वाला नंबर लिखें।"),
  looks_like_phone: t("That looks like a phone number. Enter the number on the slip.", "यह फोन नंबर जैसा है। पर्ची वाला नंबर लिखें।"),
  needs_check_date: t("Enter the date you checked the official site. It cannot be in the future.", "सरकारी साइट किस तारीख को देखी, लिखें। आगे की तारीख नहीं चलेगी।"),
  needs_official_status: t("Say what the official site shows.", "सरकारी साइट पर क्या लिखा है, बताएँ।"),
  needs_rejection_reason: t("Write the reason given for the rejection.", "खारिज करने का कारण लिखें।"),
  needs_result_evidence: t("Add the corrected paper, the certificate or the ID that was issued. Until then this stays open.", "ठीक हुआ कागज़, प्रमाण पत्र या जारी आईडी जोड़ें। तब तक काम खुला रहेगा।"),
  unknown_level: t("This update was not understood.", "यह जानकारी समझ नहीं आई।"),
};

export const STATUS_TEXT = {
  not_started: { label: t("Not submitted", "जमा नहीं किया"), unverified: null },
  claimed: { label: t("You said it was submitted", "आपने बताया कि जमा किया"), unverified: t("No proof yet. Add the reference number or a photo of the slip.", "अभी सबूत नहीं है। संदर्भ नंबर या पर्ची की फोटो जोड़ें।") },
  evidenced: { label: t("Submitted, proof saved", "जमा किया, सबूत सेव है"), unverified: t("Verification pending: Saathi has not confirmed this with the department.", "सत्यापन बाकी: साथी ने विभाग से इसकी पुष्टि नहीं की है।") },
  official_seen: { label: t("You saw the status on the official site", "आपने सरकारी साइट पर स्थिति देखी"), unverified: t("The result is not proved yet. Add the corrected paper or issued ID.", "नतीजा अभी साबित नहीं है। ठीक हुआ कागज़ या जारी आईडी जोड़ें।") },
  outcome_confirmed: { label: t("Done, result saved", "काम पूरा, नतीजा सेव है"), unverified: t("Based on the paper or ID you added. Saathi is not connected to the department.", "आपके जोड़े कागज़ या आईडी के आधार पर। साथी विभाग से जुड़ा नहीं है।") },
  rejected: { label: t("Rejected", "खारिज"), unverified: t("Fix the reason, then submit again.", "कारण ठीक करें, फिर दोबारा जमा करें।") },
};

export const isOpen = (level) => ["claimed", "evidenced", "official_seen"].includes(level);
