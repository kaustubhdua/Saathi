// Intent reconstruction: a fragment in any supported language -> a language-neutral frame.
// Every inferred label carries the words that caused it, so the user can see why.
import { compile, detectLanguage, findPhrase, tokenize } from "./text.mjs";

const LEX = Object.fromEntries(Object.entries({
  PENSION: "पेंशन|पेन्शन|पैंशन|pension|pention|penshan|भत्ता|भत्ते|bhatta|allowance|old age benefit|old age benefits",
  OLD: "बुढ़ापा|बुढापा|बुढ़ापे|वृद्धावस्था|वृद्धा|वृद्ध|बुजुर्ग|सम्मान भत्ता|सम्मान भत्ते|old age|elderly|senior citizen|budhapa|budapa|vridha*|samman bhatta",
  WIDOW: "विधवा|रांड|widow|vidhwa|vidhva",
  DISABLED: "विकलांग|दिव्यांग|disab*|divyang|viklang",
  GOVT_PENSION: "ईपीएफ|epf|epfo|provident|पीएफ|फैमिली पेंशन|family pension|सरकारी नौकरी|फौजी|फौज",
  FAMILY_ID: "परिवार पहचान|परिवार पहचान पत्र|फैमिली आईडी|फैमिली आइडी|फेमिली आईडी|पीपीपी|फामीली आईडी|परिवार की पहचान|family id|family ke id|familyid|ppp|parivar pehchan|parivar pahchan|parivar pehchaan",
  INCOME: "आय|आमदनी|कमाई|इनकम|income|aamdani|amdani|kamai|aay|aay praman|earning*",
  CASTE: "जाति|जात|caste|cast|jaati|jati",
  CERT: "प्रमाण पत्र|प्रमाणपत्र|सर्टिफिकेट|certificate|praman patra|pramaan patra",
  RATION: "राशन|ration|rashan",
  AYUSH: "आयुष्मान|ayushman|ayushmaan|chirayu|चिरायु",
  KISAN: "किसान सम्मान|किसान निधि|पीएम किसान|किसान आली किस्त|किसान की किस्त|pm kisan|kisan pm|pmkisan|kisan samman|kisan nidhi",
  FARMER: "किसान|किसन|kisan|kisaan|farmer",
  BANK: "बैंक|खाता|खाते|bank|account|khata|khate",
  AADHAAR: "आधार|aadhar|aadhaar|adhar",
  LINK: "लिंक|जुड़*|सीड*|link*|seed*|jud*",
  DOB: "जन्मतिथि|जन्म तिथि|जन्म तारीख|जन्म की तारीख|उम्र|आयु|date of birth|dob|birth date|birthdate|umar|umra|age is|age wrong|janam",
  NAME: "नाम|name|naam",
  ADDRESS: "पता गलत|पते|address",
  MOBILE: "मोबाइल|फोन नंबर|mobile|phone number",
  WRONG: "गलत|ग़लत|wrong|galat|incorrect|mistake|गलती|ज्यादा दिखा*|ज्यादा लिख*|घणी लिख*|घणी दिखा*|jyada dikha*|jyada likh*|zyada dikha*|ठीक करवा*|सुधार|correct|correction|theek karv*|sudhar*|not matching|does not match|doesnt match|outdated|not updated|shudh|update kar*|change kar*|बदलवा*|अपडेट कर*",
  // Only read beside a Family ID: "update" alone also means "no news yet".
  FIX: "ठीक|बदल*|सुधर*|सुधार*|बादल*|अपडेट|fix*|correct*|updat*|chang*|thik|badal*|badl*|sudhar*",
  REJECT: "खारिज|रद्द|नामंजूर|मना कर*|रिजेक्ट|अस्वीकृत|reject*|refus*|denied|cancel*|mana kar*|kharij",
  STOP: "बंद|रुक ग*|रुक गई|कट ग*|कट गया|band ho*|band hogi|ruk ga*|discontinued|stopped|stopped coming|kat ga*|removed|deleted",
  LOST: "खो गई|खो गया|गुम|याद नहीं|कोनी याद|lost|kho ga*|yaad nahi|misplaced",
  SUBMIT: "जमा|भरा था|भरी थी|भर दिया|दिए थे|दिया था|दी थी|दे राखे|लाई थी|आवेदन किया|अर्जी|apply kiya|applied|submitted|jama|bhara tha|diya tha|di thi|application दिया|application diya|bhar diya",
  PENDING: "पेंडिंग|लंबित|pending|कोई जवाब|कोए जवाब|सुनवाई|कुछ नहीं हुआ|कुछ नही हुआ|किमे ना|कुछ ना|पता नहीं चला|कुछ पता नहीं|के होया|बेरा ए कोनी|koi reply|koi jawab|kuch hua nahi|kuch nahi hua|nothing happened|no update|no reply|no response|heard nothing|abhi tak|still waiting|been waiting|status unknown|any response|still not|not issued|havent heard|havent contacted|not contacted|have not heard",
  WANT: "चाहिए|बनवाना|बनवानी|बनवाऊँ|बणवाणा|बणवाणी|लगवानी|लगवाणी|लगवाना|कैसे मिलेगा|कैसे मिलेगी|कैसे शुरू|शुरू करें|apply करना|करणा पड़ैगा|want|need|how do|how to|get an|banwana|banwani|banvana|lagwani|lagvani|chahiye|kaise milega|kaise milegi|kaise banega|apply karna|kaise mile|kya karna|chahta|chahti|जोड़ना|जोड़णा|jodna|link my|link karna|link karne|where can i get|get me|help me with|trying to start|not sure about the process|start the",
  NEW: "नया|नई|नए|नये|पहली बार|new|pehli baar|pahli bar|नहीं बना|नही बना|नहीं बनी|नही बनी|बना ही नहीं|कोनी बण्या|कोनी बणी|nahi bana|nahi bani|never made|not made|cant get our|dont have a family|do not have a family",
  NEG: "नहीं|नही|कोनी|ना|मत|नी|not|nahi|nahin|nhi|didnt|never|no|dont|did not|isnt|koni",
  MONEY: "किस्त|पैसा|पैसे|पीसे|पीसा|रुपये|instalment|installment|kist|paisa|paise|money|cash|payment",
  COME: "आई|आया|आए|आयी|आ रहा|आ रही|आंदी|आंदे|मिला|मिली|aaya|aayi|aaye|aa raha|aa rahi|mila|mili|come|coming|received|bounced",
  // Ways people describe a scheme without naming it. Read only when no scheme was named.
  TWO_THOUSAND: "दो हजार|2000|दो हज़ार|two thousand|2 thousand|do hajar|do hazaar|do thousand",
  FOUR_MONTHS: "चार महीने|चार म्हीने|हर चार|four months|4 months|char mahine|har char",
  FARMING: "खेती*|जमींदार*|जमीदार*|farming|farmers|kheti*|jamindar*|zamindar*",
  DEPOT: "डिपो|डीपू|डिपू|depot|depo|सस्ता गेहूं|सस्ता अनाज|cheap wheat|cheap grain|sasta gehu|sasta anaj",
  GRAIN: "गेहूं|गेहू|अनाज|चावल|wheat|grain|gehu|gehun|anaj", CARD: "कार्ड|card",
  FIVE_LAKH: "पांच लाख|5 लाख|five lakh|5 lakh|5 lac|five lac|panch lakh|paanch lakh", TREATMENT: "मुफ्त इलाज|फ्री इलाज|इलाज|free treatment|treatment|muft ilaj|free ilaj",
  TWELVE: "बारह अंक|बारा अंक|12 अंक|twelve digit|12 digit|barah ank|barah digit", PASSBOOK: "पासबुक|passbook",
  STATE: "सरकार*|सरकारी|government|govt|sarkar*", MONTHLY: "हर महीने|महीने के|म्हीने के|महीने का|monthly|every month|each month|har mahine|mahine ke|mahine ka",
  HARYANA: "हरियाणा|haryana",
}).map(([k, v]) => [k, compile(v)]));

const RELATION = Object.entries({
  father: "पिता*|पापा|बाबू|बापू|father|fathers|papa|pita*|dad|daddy|bapu", mother: "माता*|मां|मम्मी|माँ|mother|mothers|mummy|maa|mom|mata*",
  grandfather: "दादा*|नाना*|grandfather|grandpa|grandpas|grandfathers|dada|nana|dadaji", grandmother: "दादी*|नानी*|grandmother|grandma|grandmas|grandmothers|dadi|nani",
  uncle: "ताऊ|चाचा|uncle|uncles|tau|chacha", aunt: "ताई|चाची|aunt|aunts|tai|chachi", spouse: "पति|पत्नी|घरवाली|husband|husbands|wife|wifes|pati|patni",
  brother: "भाई|भाइ|brother|brothers|bhai|bhaiya", sister: "बहन|बाहण|भाण|sister|sisters|behan|bahan|didi|दीदी", in_law: "सास|ससुर|सुसरा|बहू|father in law|mother in law|saas|sasur|bahu",
  other: "पड़ोसी|पाड़ोसी|दोस्त|neighbour|neighbor|padosi|friend|dost",
  child: "बेटा|बेटे|बेटी|छोरा|छोरे|छोरी|son|daughter|beta|bete|beti|daughters",
}).map(([k, v]) => [k, compile(v)]);

// "My ration card" said while a relative's case is open is about the speaker.
const MINE = compile("मेरा|मेरी|म्हारा|म्हारी|my|mera|meri|mhara|mhari");
const YES = compile("हां|हाँ|हा|जी|हां जी|है|सै|yes|haan|han|ha|ji|yeah|yep|correct|right|सही है|ठीक है|बिल्कुल|हो गई|हो गया|करवा दी|करवा दिया|कर दी|ho gaya|ho gayi|hai|sahi hai|sahi");
const NO = compile("नहीं|नही|कोनी|ना|नी|no|not|nahi|nahin|nhi|na|nope|गलत|galat|wrong|koni|never|incorrect");
const DUNNO = compile("पता नहीं|पता नही|बेरा कोनी|बेरा ना|मालूम नहीं|याद नहीं|dont know|do not know|not sure|pata nahi|malum nahi|maloom nahi|no idea|idk");

export function parseAnswer(text) {
  const tokens = tokenize(text);
  if (findPhrase(tokens, DUNNO)) return "unknown";
  if (findPhrase(tokens, NO)) return "no";
  if (findPhrase(tokens, YES)) return "yes";
  return null;
}

export function parseAge(text) {
  const tokens = tokenize(text);
  const hit = tokens.findIndex((x, i) => /^\d{2,3}$/.test(x.raw) && +x.raw >= 18 && +x.raw <= 110 && (tokens.length <= 3 || /^(साल|वर्ष|sal|yer|years?|ke|का|की|के)$/.test(tokens[i + 1]?.key ?? "") || /^(उम्र|आयु|umar|umra|age|is)$/.test(tokens[i - 1]?.key ?? "")));
  return hit >= 0 ? Number(tokens[hit].raw) : null;
}

export function reconstruct(text) {
  const tokens = tokenize(text);
  const evidence = {};
  const has = (name) => {
    if (!(name in evidence)) evidence[name] = findPhrase(tokens, LEX[name])?.text ?? null;
    return Boolean(evidence[name]);
  };
  const used = [];
  const because = (...names) => names.forEach((n) => evidence[n] && !used.includes(evidence[n]) && used.push(evidence[n]));

  const beneficiary = RELATION.find(([, p]) => findPhrase(tokens, p))?.[0] ?? (findPhrase(tokens, MINE) ? "self" : null);
  const age = parseAge(text);

  // Which Family ID field is being talked about, if any.
  let field = null;
  if (has("DOB")) field = "dob";
  else if (has("INCOME")) field = "income";
  else if (has("CASTE")) field = "caste";
  else if (has("BANK")) field = "bank";
  else if (has("NAME") || has("ADDRESS") || has("MOBILE")) field = "other";

  // The benefit named is the goal. A record named beside it is a clue about the cause.
  let goal = "unknown";
  if (has("KISAN") || (has("FARMER") && has("MONEY"))) { goal = "pm_kisan"; because("KISAN", "FARMER", "MONEY"); }
  else if (has("PENSION")) {
    because("PENSION");
    if (has("WIDOW") || has("DISABLED") || has("GOVT_PENSION")) { goal = "other_pension"; because("WIDOW", "DISABLED", "GOVT_PENSION"); }
    else if (has("OLD") || (age ?? 0) >= 55) { goal = "old_age_pension"; because("OLD"); }
    else goal = "pension";
  } else if (has("RATION")) { goal = "ration_card"; because("RATION"); }
  else if (has("AYUSH")) { goal = "ayushman_card"; because("AYUSH"); }
  else if (has("CERT") && has("CASTE")) { goal = "caste_certificate"; because("CASTE", "CERT"); }
  else if (has("CERT") && has("INCOME")) { goal = "income_certificate"; because("INCOME", "CERT"); }
  else if (has("FAMILY_ID")) {
    because("FAMILY_ID");
    goal = !has("WRONG") && (has("NEW") || (has("WANT") && !field && !has("FIX"))) ? "family_id_new" : "family_id_correction";
  } else if (has("AADHAAR") && (has("BANK") || has("LINK"))) { goal = "bank_seeding"; because("AADHAAR", "BANK", "LINK"); }

  // Not named, but described closely enough. "Monthly government money" does not say which pension, so Saathi asks.
  if (goal === "unknown") {
    if (has("TWO_THOUSAND") && (has("FOUR_MONTHS") || has("FARMING") || has("FARMER"))) { goal = "pm_kisan"; because("TWO_THOUSAND", "FOUR_MONTHS", "FARMING", "FARMER"); }
    else if ((has("FIVE_LAKH") || has("TREATMENT")) && has("CARD")) { goal = "ayushman_card"; because("FIVE_LAKH", "TREATMENT", "CARD"); }
    else if (has("TWELVE") && (has("BANK") || has("PASSBOOK"))) { goal = "bank_seeding"; because("TWELVE", "BANK", "PASSBOOK"); }
    else if (has("DEPOT") || (has("GRAIN") && has("CARD"))) { goal = "ration_card"; because("DEPOT", "GRAIN", "CARD"); }
    else if (has("STATE") && has("MONTHLY")) { goal = (age ?? 0) >= 60 ? "old_age_pension" : "pension"; because("STATE", "MONTHLY"); }
  }

  let symptom = null;
  if (goal !== "unknown") {
    const missing = has("NEG") && has("COME");
    if (has("LOST")) { symptom = "lost_reference"; because("LOST"); }
    else if (has("REJECT")) { symptom = "rejected"; because("REJECT"); }
    else if (goal === "family_id_new") { symptom = "not_started"; because("NEW", "WANT"); }
    else if (has("STOP")) { symptom = "stopped"; because("STOP"); }
    else if (has("WRONG") || (goal === "family_id_correction" && has("FIX")) || (goal === "ration_card" && has("NAME") && has("NEG"))) { symptom = "wrong_data"; because("WRONG", "FIX", "NAME"); }
    else if ((goal === "pm_kisan" || goal === "bank_seeding") && has("MONEY") && (has("NEG") || has("COME"))) { symptom = "payment_missing"; because("MONEY", "NEG"); }
    else if (goal === "pm_kisan" && missing) { symptom = "payment_missing"; because("NEG", "COME"); }
    else if (has("SUBMIT") || has("PENDING")) { symptom = "no_response"; because("SUBMIT", "PENDING"); }
    else if (missing && /pension/.test(goal)) { symptom = "stopped"; because("NEG", "COME"); }
    else if (has("WANT")) { symptom = "not_started"; because("WANT"); }
  }

  // Facts stated in passing ("family ID shows the wrong income, so the pension is stuck").
  const facts = {};
  if (has("FAMILY_ID") && goal !== "family_id_new") facts.family_id = "yes";
  if (goal === "family_id_new") facts.family_id = "no";
  if (has("FAMILY_ID") && has("WRONG")) {
    if (field === "dob") facts.ppp_age_ok = "no";
    if (field === "income") facts.ppp_income_ok = "no";
    if (field === "bank") facts.ppp_bank_ok = "no";
    if (field === "caste") facts.ppp_caste_ok = "no";
  }
  if (has("AADHAAR") && (has("LINK") || has("BANK")) && has("NEG")) facts.bank_seeded = "no";
  if (age !== null && /pension/.test(goal)) facts.age_60 = age >= 60 ? "yes" : "no";

  const confidence = goal === "unknown" ? 0 : Math.min(0.98, 0.6 + (symptom ? 0.25 : 0) + (goal === "pension" || goal === "other_pension" ? 0 : 0.13));
  return { goal, symptom, field: goal === "family_id_correction" || has("FAMILY_ID") ? field : null, beneficiary, age, facts, confidence, evidence: used, language: detectLanguage(text) };
}
