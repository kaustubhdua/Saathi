import assert from "node:assert/strict";
import test from "node:test";
import { answerQuestion as ask } from "../lib/engine/ask.mjs";

const is = (text, want, goal = null) => { const a = ask(text, goal, "en"); assert.equal(a && `${a.goal}/${a.topic}`, want, text); return a; };

test("a question is answered only from facts that carry an official page and the date it was read", () => {
  for (const text of ["फैमिली आईडी ठीक करवाने की फीस लगती है क्या?", "how long is an income certificate valid?", "PM Kisan ka paisa kyu nahi aaya?", "where do I go to fix the birth date in family id?"]) {
    const a = ask(text, null, "en");
    assert.ok(a.claims.length > 0, text);
    for (const c of a.claims) { assert.match(c.url, /^https:\/\//); assert.match(c.checkedOn, /^\d{4}-\d\d-\d\d$/); }
  }
});

test("when no checked fact exists the answer is empty, never a guess", () => {
  const a = is("राशन कार्ड की फीस कितनी है?", "ration_card/fee");
  assert.deepEqual(a.claims, []);
  assert.match(a.fallback.text, /helpline/i);
});

test("a problem report is not mistaken for a question about papers", () => {
  is("ताऊ की पेंशन खातर कागज दिए थे, के होया?", null);
  is("मौसम कैसा है?", null);
  is("हाँ है", null);
});

test("a follow-up question uses the work already open", () => {
  is("फीस लगती है क्या?", "family_id_correction/fee", "family_id_correction");
  is("फीस लगती है क्या?", "old_age_pension/fee", "pension");
  is("फीस लगती है क्या?", null);
});

test("an answer about money says when official pages disagree", () => {
  const a = is("बुढ़ापा पेंशन कितनी मिलती है?", "old_age_pension/amount");
  assert.match(a.conflict, /3,200/); assert.match(a.conflict, /3,000/);
});

test("a statement is never swallowed as a question", () => {
  is("my pension papers are at home", null);
  is("bank ne kaha pension band hai", null);
  is("फैमिली आईडी के कागज घर पर हैं", null);
  is("पेंशन के कागज जमा कर दिए", null);
});

test("how long a certificate lasts is not how long it takes, and fixing a Family ID is not making one", () => {
  is("How long does this income certificate last?", "income_certificate/valid");
  is("How long does an income certificate take?", "income_certificate/when");
  is("मुझे फैमिली आईडी को ठीक करने के लिए कहाँ जाना चाहिए?", "family_id_correction/where");
  is("नई फैमिली आईडी बनवाने कहाँ जाऊँ?", "family_id_new/where");
});

test("Roman-script 'patra' in a paper's name is not the word for eligible", () => {
  is("jati praman patra kahan banta hai?", "caste_certificate/where");
  is("Parivar Pehchan Patra kahan theek hoga?", "family_id_correction/where");
  is("pension shuru hone mein kitna time lagega?", "old_age_pension/when");
});
