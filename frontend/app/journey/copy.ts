export type Lang = "hi" | "en";
export type Reply = "hi" | "en" | "hry";
export type Two = { en: string; hi: string };
const t = (en: string, hi: string): Two => ({ en, hi });
export const pick = (x: Two, l: Reply) => x[l === "en" ? "en" : "hi"];

export const PEOPLE: Record<string, Two> = {
  self: t("You", "आप"), father: t("Your father", "आपके पिताजी"), mother: t("Your mother", "आपकी माताजी"), grandfather: t("Your grandfather", "आपके दादाजी/नानाजी"), grandmother: t("Your grandmother", "आपकी दादीजी/नानीजी"),
  brother: t("Your brother", "आपके भाई"), sister: t("Your sister", "आपकी बहन"), in_law: t("Your in-law", "आपके ससुराल के सदस्य"), other: t("Someone else", "कोई और व्यक्ति"),
  uncle: t("Your uncle", "आपके ताऊ/चाचा"), aunt: t("Your aunt", "आपकी ताई/चाची"), spouse: t("Your husband or wife", "आपके पति/पत्नी"), child: t("Your son or daughter", "आपका बेटा/बेटी"),
};
export const SYMPTOMS: Record<string, Two> = {
  no_response: t("Papers given, no answer", "कागज़ दिए, जवाब नहीं आया"), rejected: t("It was rejected", "खारिज हो गया"), stopped: t("It has stopped", "बंद हो गया"), not_started: t("Not started yet", "अभी शुरू करना है"),
  payment_missing: t("Money has not come", "पैसा नहीं आया"), wrong_data: t("Details are wrong", "जानकारी गलत है"), lost_reference: t("The slip or number is lost", "पर्ची या नंबर खो गया"),
};
export const FIELDS: Record<string, Two> = { dob: t("Birth date", "जन्मतिथि"), income: t("Income", "आमदनी"), bank: t("Bank account", "बैंक खाता"), caste: t("Caste", "जाति"), other: t("Name, address or mobile", "नाम, पता या मोबाइल") };
export const ANSWERS: Record<string, Two> = { yes: t("Yes", "हाँ"), no: t("No", "नहीं"), unknown: t("Don't know", "पता नहीं") };
export const FACTS: Record<string, Two> = {
  aadhaar_haryana: t("Aadhaar shows a Haryana address", "आधार पर हरियाणा का पता"), family_id: t("Family ID exists", "फैमिली आईडी बनी है"), ppp_age_ok: t("Birth date in Family ID is right", "फैमिली आईडी में जन्मतिथि सही"), ppp_income_ok: t("Income in Family ID is right", "फैमिली आईडी में आमदनी सही"),
  ppp_bank_ok: t("Bank account in Family ID is right", "फैमिली आईडी में बैंक खाता सही"), ppp_caste_ok: t("Caste in Family ID is verified", "फैमिली आईडी में जाति सत्यापित"), ppp_other_ok: t("Other Family ID details are right", "फैमिली आईडी की बाकी जानकारी सही"),
  oa_consent: t("Consent given for the allowance", "भत्ते के लिए सहमति दी"), oa_pension_id: t("Pension ID received", "पेंशन आईडी मिली"), age_60: t("Age 60 or more", "उम्र 60 या ज़्यादा"), income_under_3l: t("Couple's income within ₹3 lakh", "पति-पत्नी की आमदनी ₹3 लाख तक"),
  income_certificate: t("Valid income certificate", "मान्य आय प्रमाण पत्र"), caste_certificate: t("Caste certificate", "जाति प्रमाण पत्र"), ration_card: t("Ration card", "राशन कार्ड"), ayushman_card: t("Ayushman card", "आयुष्मान कार्ड"),
  bank_seeded: t("Aadhaar linked with bank", "बैंक से आधार जुड़ा"), pmk_registered: t("Registered in PM-KISAN", "पीएम किसान में पंजीकरण"), pmk_ekyc_ok: t("PM-KISAN eKYC done", "पीएम किसान eKYC हुई"), pmk_land_ok: t("Land record linked", "ज़मीन का रिकॉर्ड जुड़ा"), pmk_paid: t("Instalment received", "किस्त मिली"),
};
export const SOURCE_KIND: Record<string, Two> = { user: t("You said so", "आपने बताया"), document: t("From a paper, confirmed by you", "कागज़ से, आपने पुष्टि की"), outcome: t("From a finished step", "पूरे हुए काम से"), implied: t("Follows from another answer", "दूसरे जवाब से पता चला") };
export const STATES: Record<string, Two> = { done: t("Done", "पूरा"), now: t("Do this now", "अभी यह करें"), check: t("Find this out", "यह पता करें"), waiting: t("Waiting", "इंतज़ार"), blocked: t("Later", "बाद में") };

/** Office names as the engine writes them, and as people say them. */
export const OFFICES: Record<string, Two> = {
  "Family ID (HPPA)": t("Family ID office", "फैमिली आईडी दफ़्तर"), "Social Justice & Empowerment": t("Social welfare office", "समाज कल्याण दफ़्तर"), "Food & Civil Supplies": t("Food and supplies office", "खाद्य आपूर्ति दफ़्तर"),
  "State Health Authority": t("State health authority", "राज्य स्वास्थ्य प्राधिकरण"), "Agriculture / Revenue": t("Agriculture or revenue office", "कृषि या राजस्व दफ़्तर"), "PM-KISAN": t("PM-KISAN", "पीएम किसान"), SARAL: t("SARAL centre", "सरल केंद्र"), UIDAI: t("Aadhaar centre", "आधार केंद्र"), "Your bank": t("Your bank", "आपका बैंक"),
};
/** The four levels of proof, in order. */
export const SIGN_WORDS: [Two, Two][] = [
  [t("You said so", "आपने बताया"), t("“I submitted it”", "“मैंने जमा कर दिया”")],
  [t("You have proof", "सबूत है"), t("A slip or reference number is saved", "पर्ची या संदर्भ नंबर सेव है")],
  [t("The site shows it", "साइट पर दिखा"), t("You saw the status on the official site", "आपने सरकारी साइट पर स्थिति देखी")],
  [t("Result in hand", "नतीजा हाथ में"), t("The corrected paper, the issued ID or the money", "ठीक हुआ कागज़, जारी आईडी या पैसा")],
];

export const C = {
  title: t("Get your government work finished", "सरकारी काम पूरा करवाएँ"),
  sub: t("Say what is stuck. Saathi finds what comes first and keeps track until there is a result.", "बताइए क्या अटका है। साथी बताएगा पहले क्या करना है, और नतीजा आने तक याद रखेगा।"),
  online: t("Online", "इंटरनेट है"), offline: t("No internet. Everything is saved on this phone.", "इंटरनेट नहीं है। सब कुछ इस फ़ोन में सेव है।"),
  startTitle: t("Before you start", "शुरू करने से पहले"),
  start1: t("Your words and answers are kept on this phone, encrypted.", "आपकी बातें और जवाब इसी फ़ोन में, ताला लगाकर रखे जाते हैं।"),
  start2: t("Photos of papers are read on this phone. They are not uploaded or kept.", "कागज़ की फोटो इसी फ़ोन पर पढ़ी जाती है। अपलोड या सेव नहीं होती।"),
  start3: t("Saathi is not a government service. It cannot submit anything for you.", "साथी सरकारी सेवा नहीं है। यह आपकी ओर से कुछ जमा नहीं कर सकता।"),
  start4: t("You can see, correct, download or delete everything.", "आप सब कुछ देख, ठीक, डाउनलोड या मिटा सकते हैं।"),
  agree: t("I agree, start", "मंज़ूर है, शुरू करें"),
  talk: t("Tell Saathi", "साथी को बताएँ"), placeholder: t("Example: My uncle's pension papers were given, nothing happened", "जैसे: ताऊ की पेंशन के कागज़ दिए थे, कुछ नहीं हुआ"),
  send: t("Send", "भेजें"), speakBtn: t("Speak", "बोलें"), stop: t("Stop", "रुकें"), listenBtn: t("Read aloud", "सुनें"), recordLater: t("Record for later", "रिकॉर्ड करके रखें"),
  voiceConsent: t("To turn speech into text, your browser sends the sound to its maker (Google, in Chrome). Allow this?", "आवाज़ को शब्दों में बदलने के लिए आपका ब्राउज़र आवाज़ अपनी कंपनी (Chrome में Google) को भेजता है। अनुमति है?"),
  allow: t("Allow", "अनुमति है"), notNow: t("No, I will type", "नहीं, लिखूँगा"),
  heard: t("Is this what you said?", "क्या आपने यही कहा?"), useIt: t("Yes, use it", "हाँ, यही"),
  voiceFail: t("Your voice could not be heard clearly. Try again or type.", "आवाज़ साफ़ नहीं आई। फिर बोलें या लिखें।"), micDenied: t("The microphone is blocked. Allow it in the browser settings, or type.", "माइक बंद है। ब्राउज़र सेटिंग में चालू करें, या लिखें।"),
  notes: t("Saved recordings", "सेव रिकॉर्डिंग"), toText: t("Turn into text", "शब्दों में बदलें"), noteSend: t("This sends the recording to the Saathi server.", "इससे रिकॉर्डिंग साथी सर्वर को जाएगी।"), noteFail: t("The server could not read it. Play it and type the words.", "सर्वर इसे पढ़ नहीं पाया। सुनकर लिख दें।"), remove: t("Delete", "मिटाएँ"),
  understood: t("What Saathi understood", "साथी ने यह समझा"), because: t("Because you said", "क्योंकि आपने कहा"), wrong: t("This is wrong", "यह गलत है"),
  question: t("One question", "एक सवाल"), years: t("years", "साल"), next: t("Next", "आगे"), notCaught: t("That was not understood. Choose an answer below.", "यह समझ नहीं आया। नीचे से जवाब चुनें।"),
  otherLang: t("Saathi understands Hindi, Haryanvi and English on this phone. For this language it can ask the Saathi server to guess the topic, and you confirm.", "इस फ़ोन पर साथी हिंदी, हरियाणवी और अंग्रेज़ी समझता है। इस भाषा के लिए साथी सर्वर विषय का अनुमान लगा सकता है, फिर आप पुष्टि करें।"),
  unclearLang: t("Saathi did not understand that fully. Its server can guess what you mean, and you confirm. Numbers like Aadhaar are hidden first.", "साथी इसे पूरा नहीं समझा। साथी सर्वर अनुमान लगा सकता है कि आप क्या कह रहे हैं, फिर आप पुष्टि करें। आधार जैसे नंबर पहले छिपा दिए जाते हैं।"),
  askingServer: t("Asking, this can take 10 seconds", "पूछ रहे हैं, 10 सेकंड लग सकते हैं"),
  noFact: t("Saathi has no checked official answer to this, so it will not guess.", "इसका कोई जाँचा हुआ सरकारी जवाब साथी के पास नहीं है, इसलिए वह अंदाज़ा नहीं लगाएगा।"), askThem: t("You can ask here", "यहाँ पूछ सकते हैं"),
  yourQuestion: t("Your question", "आपका सवाल"), startThis: t("Get this work done", "यह काम करवाना है"), closeIt: t("Close", "बंद करें"),
  askServer: t("Ask the server", "सर्वर से पूछें"), guess: t("Is it about this?", "क्या बात इसकी है?"), guessFail: t("The server could not tell. Choose the work below.", "सर्वर बता नहीं पाया। नीचे से काम चुनें।"),
  plan: t("What to do, in order", "क्या करना है, क्रम से"), planEmpty: t("The steps appear here once Saathi knows what is stuck.", "क्या अटका है यह पता चलते ही कदम यहाँ दिखेंगे।"),
  planOpen: t("Answer the question above first. The order can change with your answer.", "पहले ऊपर के सवाल का जवाब दें। जवाब से क्रम बदल सकता है।"),
  noRules: t("Saathi has no checked rules for this yet, so it will not guess. Ask the office below.", "इसके लिए साथी के पास जाँचे हुए नियम नहीं हैं, इसलिए अंदाज़ा नहीं लगाएगा। नीचे दिए दफ़्तर से पूछें।"),
  stopTitle: t("This condition is not met", "यह शर्त पूरी नहीं है"), stopBody: t("Applying now is likely to fail. If this answer is wrong, correct it in My record.", "अभी आवेदन करना बेकार जा सकता है। जवाब गलत हो तो 'मेरा रिकॉर्ड' में ठीक करें।"),
  askMore: t("Say or type anything else", "और कुछ बोलें या लिखें"), whyThis: t("Why Saathi thinks so", "साथी ऐसा क्यों समझा"), afterTitle: t("What happens next", "इसके बाद क्या होगा"), after1: t("Say what is stuck, in your own words.", "अपने शब्दों में बताएँ क्या अटका है।"), after2: t("Answer a few short questions, one at a time.", "एक-एक करके कुछ छोटे सवालों के जवाब दें।"), after3: t("See which office to go to first, and why.", "देखें पहले किस दफ़्तर जाना है, और क्यों।"),
  source: t("Official source", "सरकारी स्रोत"), checked: t("read on", "पढ़ा गया"), stale: t("This rule was read more than 90 days ago. Check it again.", "यह नियम 90 दिन से पहले पढ़ा गया था। दोबारा जाँचें।"), before: t("Needed first", "पहले चाहिए"),
  answerYes: t("It is right", "सही है"), answerNo: t("It is wrong or missing", "गलत है या नहीं है"),
  submitted: t("I have submitted this", "मैंने यह जमा कर दिया"), refLabel: t("Reference number on the slip", "पर्ची पर लिखा संदर्भ नंबर"), save: t("Save", "सेव करें"), noRef: t("I have no number yet", "अभी नंबर नहीं है"),
  dupOpen: t("This is already submitted and still open. Submitting again can create a second case.", "यह पहले से जमा है और खुला है। दोबारा जमा करने से दूसरा मामला बन सकता है।"), dupDone: t("This step is already finished.", "यह काम पहले ही पूरा है।"),
  addRef: t("Add the number", "नंबर जोड़ें"), sawStatus: t("I checked the official site", "मैंने सरकारी साइट देखी"), siteSays: t("What does it show?", "वहाँ क्या लिखा है?"), pending: t("Still pending", "अभी लंबित"), approved: t("Approved", "मंज़ूर"), rejected: t("Rejected", "खारिज"), onDate: t("Date you checked", "किस तारीख को देखा"),
  reason: t("Reason given", "बताया गया कारण"), gotResult: t("I have the result", "नतीजा मिल गया"), resultRef: t("Number on the certificate, ID or corrected paper", "प्रमाण पत्र, आईडी या ठीक हुए कागज़ का नंबर"), resultHint: t("Or add a photo of it under Papers.", "या 'कागज़' में उसकी फोटो जोड़ें।"), cancel: t("Cancel", "रहने दें"),
  noDeadline: t("No official time limit was found for this step.", "इस काम के लिए कोई सरकारी समय-सीमा नहीं मिली।"), dueBy: t("By the published rule, expect it by", "प्रकाशित नियम के अनुसार इस तारीख तक"), twoRefs: t("Two different numbers were saved", "दो अलग नंबर सेव हैं"),
  papers: t("Papers", "कागज़"), papersHint: t("Take a photo. Saathi reads it here and compares it with your other papers.", "फोटो लें। साथी यहीं पढ़कर बाकी कागज़ों से मिलाएगा।"), addPaper: t("Add a photo", "फोटो जोड़ें"), firstLoad: t("The paper reader downloads once (about 7 MB). After that it works without internet.", "कागज़ पढ़ने वाला हिस्सा एक बार डाउनलोड होगा (लगभग 7 MB)। फिर बिना इंटरनेट चलेगा।"),
  reading: t("Reading the paper…", "कागज़ पढ़ा जा रहा है…"), readFail: t("The photo could not be read. Try a clearer one, or type the details.", "फोटो पढ़ी नहीं गई। साफ़ फोटो लें, या जानकारी लिखें।"), readOffline: t("The paper reader is not downloaded yet. Connect to the internet once, or type the details.", "कागज़ पढ़ने वाला हिस्सा अभी डाउनलोड नहीं है। एक बार इंटरनेट से जोड़ें, या जानकारी लिखें।"),
  badFile: t("Choose a JPG, PNG or WebP photo under 12 MB.", "12 MB से छोटी JPG, PNG या WebP फोटो चुनें।"), checkRead: t("Check what was read", "जो पढ़ा गया उसे जाँचें"), checkHint: t("Correct any mistake here. The paper itself is never changed.", "गलती यहाँ ठीक करें। असली कागज़ नहीं बदलता।"), paperType: t("Type of paper", "कागज़ का प्रकार"), unknownPaper: t("Not recognised", "पहचान में नहीं आया"), confirmPaper: t("This is right, save", "सही है, सेव करें"),
  proofFor: t("Is this slip for this step?", "क्या यह पर्ची इस काम की है?"), attach: t("Yes, attach it", "हाँ, जोड़ें"), findings: t("What the papers show", "कागज़ों से क्या पता चला"), accept: t("Yes, record this", "हाँ, दर्ज करें"), recorded: t("Recorded", "दर्ज है"), samePhoto: t("This photo was already added.", "यह फोटो पहले से जुड़ी है।"), resultFor: t("Does this paper show the finished result of this step?", "क्या यह कागज़ इस काम का पूरा नतीजा दिखाता है?"),
  record: t("My record", "मेरा रिकॉर्ड"), recordEmpty: t("Nothing is saved yet.", "अभी कुछ सेव नहीं है।"), change: t("Change", "बदलें"), submissions: t("Submissions", "जमा किए काम"), savedPapers: t("Saved papers", "सेव कागज़"), said: t("What was said", "क्या-क्या कहा"),
  conflict: t("Two phones gave different answers. Which is right?", "दो फ़ोन से अलग जवाब मिले। सही कौन सा है?"), dupTitle: t("A repeat submission was stopped", "दोहरी एंट्री रोकी गई"), dupBody: t("Another phone had already recorded this step. The first entry is kept. If you really did submit twice, tell the office.", "दूसरे फ़ोन से यह काम पहले दर्ज था। पहली एंट्री रखी गई है। अगर सच में दो बार जमा हुआ है तो दफ़्तर को बताएँ।"), okay: t("OK", "ठीक है"),
  export: t("Download my record", "मेरा रिकॉर्ड डाउनलोड करें"), exportWarn: t("The file is not encrypted. Keep it safe.", "फ़ाइल पर ताला नहीं है। संभालकर रखें।"), wipe: t("Delete everything", "सब मिटाएँ"), wipeAsk: t("This deletes your record from this phone and from sync. It cannot be undone.", "इससे रिकॉर्ड इस फ़ोन और सिंक से मिट जाएगा। वापस नहीं आएगा।"), wipeYes: t("Yes, delete everything", "हाँ, सब मिटाएँ"), wipeOffline: t("Connect to the internet first, so the synced copy is deleted too.", "पहले इंटरनेट से जोड़ें, ताकि सिंक वाली कॉपी भी मिटे।"), wiped: t("Everything was deleted.", "सब मिटा दिया गया।"),
  sync: t("Use on another phone", "दूसरे फ़ोन पर भी"), syncHint: t("Off by default. Your record is locked on this phone before it leaves. The server cannot read it.", "शुरू में बंद। रिकॉर्ड फ़ोन से निकलने से पहले बंद होता है। सर्वर पढ़ नहीं सकता।"), syncOn: t("Turn on, make a code", "चालू करें, कोड बनाएँ"), syncJoin: t("I have a code", "मेरे पास कोड है"), code: t("Code", "कोड"), codeHint: t("Write this on paper. Anyone with it can read your record. If it is lost, nobody can recover it.", "इसे कागज़ पर लिख लें। जिसके पास कोड है वह रिकॉर्ड पढ़ सकता है। खो गया तो कोई वापस नहीं ला सकता।"), badCode: t("That code is not complete. Check it again.", "कोड पूरा नहीं है। फिर देखें।"),
  syncNow: t("Sync now", "अभी सिंक करें"), syncing: t("Syncing…", "सिंक हो रहा है…"), syncOk: t("Synced", "सिंक हो गया"), syncWait: t("Waiting for internet", "इंटरनेट का इंतज़ार"), syncRetry: t("Could not sync. Your record is safe here and will be tried again.", "सिंक नहीं हुआ। रिकॉर्ड यहाँ सुरक्षित है, फिर कोशिश होगी।"), syncDenied: t("The server refused this code.", "सर्वर ने यह कोड नहीं माना।"), syncGone: t("This synced record was deleted from another phone.", "सिंक वाला रिकॉर्ड दूसरे फ़ोन से मिटा दिया गया।"), unsent: t("waiting to sync", "सिंक होना बाकी"), showCode: t("Show code", "कोड दिखाएँ"), hideCode: t("Hide code", "कोड छिपाएँ"),
  human: t("Talk to a person", "किसी इंसान से बात"), humanHint: t("Show or send this summary, so you need not explain again. Read it before you share it.", "यह सारांश दिखाएँ या भेजें, ताकि दोबारा न समझाना पड़े। भेजने से पहले पढ़ लें।"), share: t("Share", "भेजें"), copy: t("Copy", "कॉपी करें"), copied: t("Copied", "कॉपी हो गया"),
  noVault: t("This browser will not let Saathi save anything, so it cannot keep your place. Turn off private browsing and open the page again.", "यह ब्राउज़र कुछ सेव नहीं करने दे रहा, इसलिए साथी आगे याद नहीं रख पाएगा। प्राइवेट मोड बंद करके पेज फिर खोलें।"), loading: t("Opening your record…", "आपका रिकॉर्ड खुल रहा है…"), cases: t("Your work", "आपके काम"), newWork: t("New work", "नया काम"), saveFail: t("This could not be saved. Free some space and try again.", "यह सेव नहीं हुआ। जगह खाली करके फिर कोशिश करें।"),
};
