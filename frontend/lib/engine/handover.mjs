import { CLAIMS, GOALS, NODES } from "./knowledge.mjs";
import { nextQuestion, planFor } from "./dialogue.mjs";
import { actionsFor } from "./twin.mjs";
import { STATUS_TEXT } from "./outcome.mjs";

/** Plain summary for a human helper. No identity numbers; facts are marked as the user's statements. */
export function handoverText(state, c, lang) {
  const l = lang === "en" ? "en" : "hi", en = l === "en";
  const plan = planFor(state, c), actions = actionsFor(state, c.person);
  const out = [en ? `Need: ${GOALS[c.goal].title.en}` : `काम: ${GOALS[c.goal].title.hi}`];
  const mark = { done: en ? "already in order (as stated)" : "ठीक है (बताए अनुसार)", now: en ? "to do now" : "अभी करना है", check: en ? "not known yet" : "अभी पता नहीं", waiting: en ? "submitted, waiting" : "जमा, इंतज़ार", blocked: en ? "later" : "बाद में" };
  const asking = Boolean(nextQuestion(state, c));
  for (const s of plan.steps) {
    const a = actions[s.id];
    out.push(`- ${s.title[l]}: ${mark[asking && s.state === "now" ? "check" : s.state]}${a ? ` (${STATUS_TEXT[a.level].label[l]}${a.reference ? `, ${a.reference}` : ""}${a.level === "rejected" ? `: ${a.reason}` : ""})` : ""}`);
  }
  if (plan.stop) out.push(`! ${CLAIMS[plan.stop.claim].text[l]}`);
  const next = !asking && plan.nextStep && plan.steps.find((s) => s.id === plan.nextStep);
  if (next) out.push(en ? `Help wanted with: ${next.title.en} (${NODES[next.id].dept})` : `इसमें मदद चाहिए: ${next.title.hi} (${NODES[next.id].dept})`);
  out.push(en ? "Written by the citizen with Saathi. Not checked with any department." : "नागरिक ने साथी की मदद से लिखा। किसी विभाग से जाँचा नहीं गया।");
  return out.join("\n");
}
