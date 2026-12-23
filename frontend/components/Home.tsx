"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import FileTrail from "./FileTrail";
import { SIGN_WORDS, pick, type Lang, type Two } from "../app/journey/copy";

const t = (en: string, hi: string): Two => ({ en, hi });
const W = {
  h1: t("Say what's stuck. Saathi finds what is holding it up.", "बताइए क्या अटका है। साथी ढूँढेगा कि रुका कहाँ है।"),
  sub: t("Most stuck government work is waiting on a wrong record in another office. Saathi finds that record, tells you what to fix first, and remembers until there is a result.", "अटका हुआ सरकारी काम अक्सर किसी दूसरे दफ़्तर के गलत रिकॉर्ड पर रुका होता है। साथी वह रिकॉर्ड ढूँढता है, बताता है पहले क्या ठीक करना है, और नतीजा आने तक याद रखता है।"),
  label: t("What is stuck?", "क्या अटका है?"), go: t("Find what's holding it up", "पता करें कहाँ रुका है"), or: t("Or start with one of these", "या इनमें से चुनें"),
  privacy: t("Your words stay on this phone. No sign-in needed.", "आपकी बात इसी फ़ोन में रहती है। लॉगिन की ज़रूरत नहीं।"),
  proofTitle: t("“Submitted” is not “done”", "“जमा किया” मतलब “हो गया” नहीं"),
  proofBody: t("Saathi moves a task up only when you have something to show for it, and always says what is still unconfirmed.", "साथी काम को आगे तभी बढ़ाता है जब दिखाने को सबूत हो, और हमेशा बताता है कि क्या पक्का नहीं है।"),
  everyday: t("Made for how this work really happens", "जैसे यह काम सच में होता है, वैसे ही बना"),
  measured: t("What we measured", "हमने क्या नापा"),
  measuredNote: t("First runs, before any fixes, on fictional people and papers. No real citizen has tested Saathi yet, and no department has confirmed a result through it.", "पहली बार के नतीजे, बिना सुधार के, काल्पनिक लोगों और कागज़ों पर। अभी किसी असली नागरिक ने साथी को नहीं परखा, और किसी विभाग ने इसके ज़रिए नतीजे की पुष्टि नहीं की।"),
  limits: t("What Saathi cannot do", "साथी क्या नहीं कर सकता"),
  quick: t("Just have a question?", "बस एक सवाल है?"),
};
const EXAMPLES = [t("ताऊ की पेंशन खातर कागज दिए थे, किमे ना होया", "ताऊ की पेंशन खातर कागज दिए थे, किमे ना होया"), t("The birth date is wrong in my mother's Family ID", "फैमिली आईडी में माँ की जन्मतिथि गलत है"), t("PM Kisan ka paisa nahi aaya", "पीएम किसान का पैसा नहीं आया")];
const EVERYDAY: [Two, Two][] = [
  [t("When the signal goes", "जब सिग्नल चला जाए"), t("Keep talking, record a voice note, or log a submission. It catches up when the internet returns, and two phones cannot log the same submission twice.", "बात जारी रखें, आवाज़ रिकॉर्ड करें या जमा किया काम दर्ज करें। इंटरनेट आने पर सब जुड़ जाता है, और दो फ़ोन एक ही काम दो बार दर्ज नहीं कर सकते।")],
  [t("When papers disagree", "जब कागज़ आपस में न मिलें"), t("Take photos of two papers. Your phone reads both and points out the birth date or name that differs. The photos are never uploaded.", "दो कागज़ों की फोटो लें। फ़ोन दोनों पढ़कर बताता है कि जन्मतिथि या नाम कहाँ अलग है। फोटो कहीं नहीं भेजी जाती।")],
  [t("When you switch language", "जब भाषा बदल जाए"), t("Start in Haryanvi, answer in English, finish in Hindi. It stays the same case.", "हरियाणवी में शुरू करें, अंग्रेज़ी में जवाब दें, हिंदी में पूरा करें। मामला वही रहता है।")],
  [t("When a person has to help", "जब किसी इंसान की मदद चाहिए"), t("Show the CSC operator or officer one short summary, so nobody has to explain it all again.", "CSC वाले या अधिकारी को एक छोटा सारांश दिखाएँ, ताकि सब दोबारा न समझाना पड़े।")],
];
const RESULTS: [string, Two][] = [
  ["78%", t("of 109 sentences written by another AI model got the right goal", "दूसरे AI मॉडल के लिखे 109 वाक्यों में सही काम पहचाना")],
  ["22 / 26", t("simulated people reached the right first step", "काल्पनिक लोग सही पहले कदम तक पहुँचे")],
  ["0", t("records lost in 200 runs with a failing connection", "खराब इंटरनेट के 200 परीक्षणों में खोए रिकॉर्ड")],
  ["0 / 294", t("repeat submissions got through", "दोहरी एंट्री पास हुई")],
];
const LIMITS = [
  t("It is not a government service. It cannot submit forms or check a portal for you.", "यह सरकारी सेवा नहीं है। यह आपके लिए फॉर्म नहीं भर सकता, न पोर्टल देख सकता है।"),
  t("Its rules cover Haryana and PM-KISAN. Each one links to the official page it came from.", "इसके नियम हरियाणा और पीएम किसान के हैं। हर नियम के साथ उसका सरकारी पेज जुड़ा है।"),
  t("It understands Hindi, Haryanvi and English best. Other languages are only guessed, and you confirm the guess.", "यह हिंदी, हरियाणवी और अंग्रेज़ी सबसे अच्छा समझता है। बाकी भाषाओं में अंदाज़ा लगाता है, जिसकी पुष्टि आप करते हैं।"),
];
const QUICK = [["mandi", t("Mandi prices", "मंडी भाव")], ["weather", t("Weather", "मौसम")], ["scheme", t("Farm schemes", "किसान योजनाएँ")]] as const;

export default function Home() {
  const [lang, setLang] = useState<Lang>("en");
  const [text, setText] = useState("");
  const router = useRouter();
  const p = (x: Two) => pick(x, lang);
  const start = (words: string) => {
    // Handed over inside this tab only; nothing is sent.
    try { sessionStorage.setItem("saathi-start", JSON.stringify({ words, lang })); } catch { /* the next page simply starts empty */ }
    router.push("/journey");
  };
  return (
    <main lang={lang}>
      <div className="wrap hero">
        <div className="hero-say">
          <div className="choices" role="group" aria-label="भाषा / Language"><button type="button" lang="en" aria-pressed={lang === "en"} onClick={() => setLang("en")}>English</button><button type="button" lang="hi" aria-pressed={lang === "hi"} onClick={() => setLang("hi")}>हिंदी</button></div>
          <h1>{p(W.h1)}</h1>
          <p>{p(W.sub)}</p>
          <form className="form" onSubmit={(e) => { e.preventDefault(); if (text.trim()) start(text.trim()); }}>
            <label className="field"><span>{p(W.label)}</span><textarea rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} /></label>
            <button className="btn" disabled={!text.trim()}>{p(W.go)}</button>
          </form>
          <p className="muted">{p(W.or)}</p>
          <div className="choices">{EXAMPLES.map((x) => <button key={x.en} type="button" onClick={() => start(p(x))}>{p(x)}</button>)}</div>
          <p className="muted">{p(W.privacy)}</p>
        </div>
        <FileTrail lang={lang} />
      </div>

      <section className="proof"><div className="wrap">
        <div><h2>{p(W.proofTitle)}</h2><p>{p(W.proofBody)}</p></div>
        <ol>{SIGN_WORDS.map(([name, note], i) => <li key={name.en} className={i === 3 ? "is-stamped" : ""}><strong>{p(name)}</strong><span>{p(note)}</span></li>)}</ol>
      </div></section>

      <section className="wrap everyday"><h2>{p(W.everyday)}</h2><dl>{EVERYDAY.map(([a, b]) => <div key={a.en}><dt>{p(a)}</dt><dd>{p(b)}</dd></div>)}</dl></section>

      <section className="wrap measured"><div><h2>{p(W.measured)}</h2><p className="muted">{p(W.measuredNote)}</p></div>
        <dl>{RESULTS.map(([n, what]) => <div key={n}><dt>{p(what)}</dt><dd>{n}</dd></div>)}</dl></section>

      <section className="wrap limits"><div><h2>{p(W.limits)}</h2><ul>{LIMITS.map((x) => <li key={x.en}>{p(x)}</li>)}</ul></div>
        <div className="card"><h2>{p(W.quick)}</h2><div className="limits-links">{QUICK.map(([id, name]) => <Link key={id} href={`/dashboard?ask=${id}`}>{p(name)}<ArrowRight size={20} aria-hidden="true" /></Link>)}</div></div></section>

      <footer className="foot"><div className="wrap"><span>{p(t("Saathi is a prototype, not a government website.", "साथी एक प्रोटोटाइप है, सरकारी वेबसाइट नहीं।"))}</span><Link href="/journey">{p(t("Open your record", "अपना रिकॉर्ड खोलें"))}</Link></div></footer>
    </main>
  );
}
