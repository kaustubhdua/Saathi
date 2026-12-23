// Script-neutral text handling for Hindi, Haryanvi, Hinglish and English.

const DEV = /[\u0900-\u097F]/;
const LATIN = /[a-z]/i;
const OTHER_SCRIPTS = [
  ["pa", /[\u0A00-\u0A7F]/], ["bn", /[\u0980-\u09FF]/], ["gu", /[\u0A80-\u0AFF]/], ["or", /[\u0B00-\u0B7F]/],
  ["ta", /[\u0B80-\u0BFF]/], ["te", /[\u0C00-\u0C7F]/], ["kn", /[\u0C80-\u0CFF]/], ["ml", /[\u0D00-\u0D7F]/], ["ur", /[\u0600-\u06FF]/],
];
const HARYANVI = new Set("सै सैं कोनी म्ह म्हं म्हारी म्हारा म्हारे थारी थारा थारे इब इबकै किमे किमै कोए बेरा खातर होया होगी आला आली आले मन्नै तन्नै उसनै बाबू छोरे छोरा पीसे बणवाणा बणवाणी करणा लगवाणी आंदी आंदे जुड़या घणी घणा ना_होया sai koni mhari mhara thari ib kime bera khatar".split(" ").map(foldDevanagari));

export function foldDevanagari(s) {
  return s.normalize("NFD").replace(/\u093C/g, "").normalize("NFC").replace(/\u0901/g, "\u0902").replace(/[\u200B-\u200D\uFEFF]/g, "");
}

/** Collapses common Roman-Hindi spelling variation: "nahin/nahi/nhi", "aay/aaye", "bhara/bharaa". */
export function romanKey(w) {
  return w.toLowerCase().replace(/aa+/g, "a").replace(/ee+|ii+/g, "i").replace(/oo+|uu+/g, "u").replace(/w/g, "v").replace(/z/g, "j").replace(/ph/g, "f").replace(/(.)\1+/g, "$1").replace(/n$/, "");
}

const DEV_DIGITS = "०१२३४५६७८९";
export const asciiDigits = (s) => s.replace(/[०-९]/g, (d) => String(DEV_DIGITS.indexOf(d)));

export function tokenize(text) {
  const clean = asciiDigits(foldDevanagari(text.normalize("NFC"))).toLowerCase().replace(/['’]/g, "");
  return (clean.match(/[\u0900-\u0963\u0970-\u097F]+|[a-z]+|\d+/g) ?? []).map((raw) => ({ raw, key: LATIN.test(raw) ? romanKey(raw) : raw }));
}

export function detectLanguage(text) {
  for (const [code, re] of OTHER_SCRIPTS) if (re.test(text)) return code;
  const tokens = tokenize(text);
  const words = tokens.filter((t) => !/^\d+$/.test(t.raw));
  if (!words.length) return "unknown";
  const dev = words.filter((t) => DEV.test(t.raw)).length;
  if (words.some((t) => HARYANVI.has(t.raw))) return "hry";
  if (dev === words.length) return "hi";
  if (dev > 0) return "mixed";
  return words.some((t) => ROMAN_HINDI.has(t.key)) ? "hinglish" : "en";
}
const ROMAN_HINDI = new Set("hai nahi nhi ka ki ke ko se mein me mera meri mere kya kaise kyon tha thi ho gaya gya gayi aaya aayi karna chahiye banwana banwani bhai koi abhi tak liye wala wali haan ji par aur ye wo pata".split(" ").map(romanKey));

/** Aadhaar-like and bank-like numbers never enter the log. */
export function redactIdentifiers(text) {
  return asciiDigits(text)
    .replace(/\b(\d{4})[ -]?(\d{4})[ -]?(\d{4})\b/g, "XXXX XXXX $3")
    .replace(/\b\d{5,14}(\d{4})\b/g, (m, last) => (/^[6-9]\d{9}$/.test(m) ? `XXXXXX${last}` : m.length >= 11 ? `XXXX${last}` : m));
}

/** Compile a phrase list. "word*" matches a prefix; a space separates consecutive tokens. */
export function compile(phrases) {
  return phrases.split("|").map((p) => p.trim()).filter(Boolean).map((p) => p.split(/\s+/).map((w) => {
    const prefix = w.endsWith("*");
    const base = prefix ? w.slice(0, -1) : w;
    return { prefix, key: LATIN.test(base) ? romanKey(base) : foldDevanagari(base) };
  }));
}

export function findPhrase(tokens, compiled) {
  for (const phrase of compiled) {
    for (let i = 0; i + phrase.length <= tokens.length; i++) {
      if (phrase.every((p, j) => (p.prefix ? tokens[i + j].key.startsWith(p.key) : tokens[i + j].key === p.key))) {
        return { start: i, end: i + phrase.length, text: tokens.slice(i, i + phrase.length).map((t) => t.raw).join(" ") };
      }
    }
  }
  return null;
}
