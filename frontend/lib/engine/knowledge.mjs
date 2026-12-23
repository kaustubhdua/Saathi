// Verified rule pack. Every requirement Saathi states must resolve to a claim here,
// and every claim to an official page that was read on `checkedOn`.
// To change a rule: read the source again, update the claim AND its date.

export const PACK_VERSION = "2026-12-22";
export const STALE_AFTER_DAYS = 90;

export const SOURCES = {
  gazette2022: { title: "Haryana Gazette, 7 July 2022: procedure for new Old Age Samman Allowance cases", url: "https://cdnbbsr.s3waas.gov.in/s392bbd31f8e0e43a7da8a6295b251725f/uploads/2022/07/2022072744.pdf" },
  gazette2023: { title: "Haryana Gazette, 5 April 2023: income limit", url: "https://cdnbbsr.s3waas.gov.in/s392bbd31f8e0e43a7da8a6295b251725f/uploads/2023/04/2023041084.pdf" },
  gazette2024: { title: "Haryana Gazette, 8 July 2024: retirees with a small pension", url: "https://cdnbbsr.s3waas.gov.in/s392bbd31f8e0e43a7da8a6295b251725f/uploads/2024/07/202407091260933721.pdf" },
  sjeOldAge: { title: "Social Justice & Empowerment, Haryana: Old Age Samman Allowance", url: "https://socialjusticehry.gov.in/old-age-samman-allowance-scheme/" },
  hppaOldAge: { title: "Haryana Parivar Pehchan Authority: Old Age Samman Allowance", url: "https://hppa.haryana.gov.in/Old-age-Samman.html" },
  hppaFaq: { title: "Haryana Parivar Pehchan Authority: FAQ", url: "https://hppa.haryana.gov.in/FAQ.html" },
  hppaEdit: { title: "Haryana Parivar Pehchan Authority: edit family details", url: "https://hppa.haryana.gov.in/Edit-Detail.html" },
  hppaIncome: { title: "Haryana Parivar Pehchan Authority: income certificate", url: "https://hppa.haryana.gov.in/income-certificate.html" },
  myschemeOldAge: { title: "myScheme: Old Age Samman Allowance", url: "https://www.myscheme.gov.in/schemes/oasas" },
  pensionPortal: { title: "Haryana pension portal", url: "https://pension.socialjusticehry.gov.in/" },
  pmkisan: { title: "PM-KISAN portal", url: "https://pmkisan.gov.in/" },
  pibSeeding: { title: "PIB, 5 August 2025: Aadhaar seeding for PM-KISAN", url: "https://www.pib.gov.in/PressReleaseIframePage.aspx?PRID=2152566" },
  cpgrams: { title: "CPGRAMS: FAQ", url: "https://pgportal.gov.in/Home/Faq" },
};

const c = (source, quote, en, hi) => ({ source, quote, text: { en, hi }, checkedOn: "2026-12-22" });

export const CLAIMS = {
  // Old age allowance
  oa_ppn_required: c("gazette2022", "required to have a Parivar Pehchan Number", "The old-age allowance needs a Family ID (Parivar Pehchan Patra).", "बुढ़ापा सम्मान भत्ते के लिए परिवार पहचान पत्र (फैमिली आईडी) होना ज़रूरी है।"),
  oa_data_decides: c("gazette2022", "will not require any further verification", "Age, income, residence and bank account are taken from the Family ID record.", "उम्र, आमदनी, निवास और बैंक खाता फैमिली आईडी के रिकॉर्ड से लिए जाते हैं।"),
  oa_no_form: c("hppaOldAge", "No need to fill application forms.", "New cases need no application form: verified Family ID data and your consent are what count.", "नए मामलों में अलग फॉर्म की ज़रूरत नहीं: फैमिली आईडी का सत्यापित रिकॉर्ड और आपकी सहमति ही देखी जाती है।"),
  oa_consent: c("gazette2022", "contacted by the concerned District Social Welfare Officer office", "The District Social Welfare Officer's office contacts the eligible person for consent.", "पात्र व्यक्ति से ज़िला समाज कल्याण अधिकारी का दफ़्तर सहमति लेने के लिए संपर्क करता है।"),
  oa_pension_id: c("gazette2022", "Pension ID will be issued", "After consent, a Pension ID is issued by the 7th of the next month.", "सहमति के बाद अगले महीने की 7 तारीख तक पेंशन आईडी जारी होती है।"),
  oa_age: c("sjeOldAge", "of age 60 years or more", "The person must be 60 or older.", "उम्र 60 साल या उससे ज़्यादा होनी चाहिए।"),
  oa_income: c("gazette2023", "to ₹3,00,000/- per annum", "Income of the person and spouse together must not be above ₹3,00,000 a year.", "पति-पत्नी की कुल सालाना आमदनी ₹3,00,000 से ज़्यादा नहीं होनी चाहिए।"),
  oa_other_pension: c("gazette2024", "shall be entitled, subject to eligibility", "A government retiree whose pension is smaller than the allowance may get only the difference.", "जिस सरकारी सेवानिवृत्त की पेंशन भत्ते से कम है, उसे सिर्फ़ बीच का अंतर मिल सकता है।"),
  oa_amount: c("hppaOldAge", "Rs. 3,200/- is provided", "The authority's page gives ₹3,200 a month.", "प्राधिकरण के पेज पर ₹3,200 महीना लिखा है।"),
  oa_age_proof: c("myschemeOldAge", "Age Proof (any one of the following)", "Age proof can be a birth certificate, a school certificate or a voter card.", "उम्र का सबूत: जन्म प्रमाण पत्र, स्कूल का सर्टिफिकेट या वोटर कार्ड।"),
  oa_status: c("pensionPortal", "Old Age Samman Allowance", "Pension records can be looked up on the Haryana pension portal.", "पेंशन का रिकॉर्ड हरियाणा पेंशन पोर्टल पर देखा जा सकता है।"),
  // Family ID
  ppp_where: c("hppaFaq", "authorized centers", "A Family ID is made at a CSC, a SARAL Kendra or by a PPP operator.", "फैमिली आईडी CSC, सरल केंद्र या PPP ऑपरेटर से बनती है।"),
  ppp_aadhaar: c("hppaFaq", "An Aadhar card having address of State of Haryana", "Every family member needs an Aadhaar card with a Haryana address.", "परिवार के हर सदस्य का आधार कार्ड चाहिए, जिस पर हरियाणा का पता हो।"),
  ppp_signed: c("hppaFaq", "a signed document (signed by the HOF family) must be uploaded", "The form signed by the head of family must be uploaded; the Family ID comes only after that.", "मुखिया के हस्ताक्षर वाला फॉर्म अपलोड होना ज़रूरी है; फैमिली आईडी उसके बाद ही बनती है।"),
  ppp_free: c("hppaEdit", "No application fee or monetary charge", "Making or correcting a Family ID is free.", "फैमिली आईडी बनवाना या ठीक करवाना मुफ़्त है।"),
  ppp_self_fix: c("hppaFaq", "Click the Correction Module button", "Correct it yourself: meraparivar.haryana.gov.in, Citizen Login, Correction Module, then choose the member.", "खुद ठीक करें: meraparivar.haryana.gov.in, Citizen Login, Correction Module, फिर सदस्य चुनें।"),
  ppp_assisted_fix: c("hppaEdit", "reach out to his/her nearest CSC, SARAL Kendra or PPP Operator", "Ask the nearest CSC, SARAL Kendra or PPP operator to correct it.", "नज़दीकी CSC, सरल केंद्र या PPP ऑपरेटर से ठीक करवाएँ।"),
  ppp_income_recheck: c("hppaFaq", "data shall pushed to sector committees for re-verification", "If you disagree with the verified income, you can ask for it to be checked again.", "सत्यापित आमदनी से सहमत न हों तो दोबारा जाँच की माँग कर सकते हैं।"),
  ppp_grievance: c("hppaFaq", "To raise grievance, related to edit the incorrect information", "Complain about wrong Family ID data at meraparivar.haryana.gov.in/ReportGrievance.", "गलत जानकारी की शिकायत meraparivar.haryana.gov.in/ReportGrievance पर करें।"),
  ppp_helpline: c("hppaEdit", "Helpline : 0172-4880500", "Family ID helpline: 0172-4880500, Monday to Saturday, 9 am to 6 pm.", "फैमिली आईडी हेल्पलाइन: 0172-4880500, सोमवार से शनिवार, सुबह 9 से शाम 6।"),
  // Certificates that depend on the Family ID
  inc_requires: c("hppaFaq", "Parivar Pehchan Number (PPN) that has verified income", "An income certificate is issued only when the Family ID has a verified income.", "आय प्रमाण पत्र तभी मिलता है जब फैमिली आईडी में आमदनी सत्यापित हो।"),
  inc_where: c("hppaFaq", "To obtain an income certificate, go to the SARAL portal", "Apply for the income certificate on saralharyana.gov.in.", "आय प्रमाण पत्र के लिए saralharyana.gov.in पर आवेदन करें।"),
  inc_validity: c("hppaIncome", "valid for the current financial year", "An income certificate is valid for the financial year in which it was issued.", "आय प्रमाण पत्र उसी वित्तीय वर्ष तक मान्य है जिसमें जारी हुआ।"),
  caste_requires: c("hppaFaq", "Parivar Pehchan Number (PPN) that has verified caste", "A caste certificate is issued only when the Family ID has a verified caste.", "जाति प्रमाण पत्र तभी मिलता है जब फैमिली आईडी में जाति सत्यापित हो।"),
  caste_where: c("hppaFaq", "physically visit the Saral Center or use the SARAL portal", "Apply for the caste certificate at a SARAL centre or on saralharyana.gov.in.", "जाति प्रमाण पत्र के लिए सरल केंद्र जाएँ या saralharyana.gov.in पर आवेदन करें।"),
  ration_requires: c("hppaFaq", "register with Parivar Pehchan Number for availing the BPL Ration Card", "A BPL ration card needs a Family ID.", "BPL राशन कार्ड के लिए फैमिली आईडी ज़रूरी है।"),
  ration_where: c("hppaFaq", "Food and Civil Supplies department website to check the eligibility", "Check eligibility on saralharyana.gov.in or the Food and Civil Supplies website.", "पात्रता saralharyana.gov.in या खाद्य एवं आपूर्ति विभाग की वेबसाइट पर देखें।"),
  ration_members: c("hppaFaq", "automatically updated in your Ration card", "Ration card members follow the Family ID: correct the member there first.", "राशन कार्ड के सदस्य फैमिली आईडी से आते हैं: पहले वहाँ ठीक करवाएँ।"),
  ayush_requires: c("hppaFaq", "Verified Income of the family should be less than 1.8 Lacs", "An Ayushman card needs a verified family income below ₹1.8 lakh in the Family ID.", "आयुष्मान कार्ड के लिए फैमिली आईडी में सत्यापित आमदनी ₹1.8 लाख से कम होनी चाहिए।"),
  ayush_where: c("hppaFaq", "visit nearest Govt Hospital or Ayushman Card center", "Get it activated at a government hospital, an Ayushman centre or beneficiary.nha.gov.in.", "सरकारी अस्पताल, आयुष्मान केंद्र या beneficiary.nha.gov.in पर चालू करवाएँ।"),
  // PM-KISAN
  pmk_ekyc: c("pmkisan", "eKYC is MANDATORY for PMKISAN Registered Farmers", "eKYC is compulsory for registered farmers.", "पंजीकृत किसानों के लिए eKYC ज़रूरी है।"),
  pmk_seeding: c("pibSeeding", "Aadhaar-based payment has been made mandatory", "The instalment goes only to the bank account linked with Aadhaar.", "किस्त सिर्फ़ आधार से जुड़े बैंक खाते में आती है।"),
  pmk_land: c("pibSeeding", "land seeding was made mandatory", "The land record must be linked to the PM-KISAN registration.", "ज़मीन का रिकॉर्ड पीएम किसान पंजीकरण से जुड़ा होना चाहिए।"),
  pmk_failure: c("pibSeeding", "major reasons for transaction failure", "Payments mostly fail because the bank has removed the Aadhaar link, never made it, or the account is closed.", "भुगतान ज़्यादातर इसलिए रुकता है कि बैंक में आधार की लिंक हट गई, बनी नहीं, या खाता बंद है।"),
  pmk_status: c("pmkisan", "Know Your Status", "See the exact reason under Know Your Status on pmkisan.gov.in.", "सही कारण pmkisan.gov.in पर Know Your Status में देखें।"),
  pmk_register: c("pmkisan", "New Farmer Registration", "Register under New Farmer Registration on pmkisan.gov.in.", "pmkisan.gov.in पर New Farmer Registration में पंजीकरण करें।"),
  // Escalation
  cpg_lodge: c("cpgrams", "can also be filled through Common Service Centre", "You can file a grievance on pgportal.gov.in, by post or through a CSC.", "शिकायत pgportal.gov.in पर, डाक से या CSC से दर्ज कर सकते हैं।"),
  cpg_time: c("cpgrams", "21 days.", "The stated time limit for a CPGRAMS grievance is 21 days.", "CPGRAMS शिकायत के निपटारे की समय-सीमा 21 दिन लिखी है।"),
};

// Published disagreements between official pages. Shown to the user, never averaged away.
export const SOURCE_CONFLICTS = [
  { id: "oa_amount", goals: ["old_age_pension"], sources: ["hppaOldAge", "myschemeOldAge"], text: { en: "Official pages disagree on the amount: the Family ID authority says ₹3,200 a month, myScheme still says ₹3,000.", hi: "सरकारी पेज राशि पर अलग-अलग हैं: फैमिली आईडी प्राधिकरण ₹3,200 महीना लिखता है, myScheme अब भी ₹3,000।" } },
  { id: "oa_route", goals: ["old_age_pension"], sources: ["hppaOldAge", "myschemeOldAge"], text: { en: "myScheme still describes a SARAL application form. The Family ID authority says no form is needed. Ask the District Social Welfare Officer before filling anything.", hi: "myScheme पर अब भी सरल पोर्टल का फॉर्म लिखा है। फैमिली आईडी प्राधिकरण कहता है फॉर्म की ज़रूरत नहीं। कुछ भरने से पहले ज़िला समाज कल्याण अधिकारी से पूछ लें।" } },
];

const t = (en, hi) => ({ en, hi });
const req = (node, claim) => ({ node, claim });

// Nodes of the cross-department dependency graph. `fact` is the twin fact that satisfies the node.
export const NODES = {
  aadhaar_haryana: { kind: "document", dept: "UIDAI", fact: "aadhaar_haryana", title: t("Aadhaar with a Haryana address", "हरियाणा के पते वाला आधार"), requires: [], steps: ["ppp_aadhaar"] },
  family_id: { kind: "record", dept: "Family ID (HPPA)", fact: "family_id", title: t("Make a Family ID", "फैमिली आईडी बनवाएँ"), requires: [req("aadhaar_haryana", "ppp_aadhaar")], steps: ["ppp_where", "ppp_signed", "ppp_free"], submits: true },
  ppp_age: { kind: "record", dept: "Family ID (HPPA)", fact: "ppp_age_ok", field: "dob", title: t("Correct the birth date in the Family ID", "फैमिली आईडी में जन्मतिथि ठीक करवाएँ"), check: t("Check the birth date in the Family ID", "फैमिली आईडी में जन्मतिथि देखें"), requires: [req("family_id", "oa_ppn_required")], steps: ["ppp_assisted_fix", "ppp_self_fix", "ppp_free"], submits: true },
  ppp_income: { kind: "record", dept: "Family ID (HPPA)", fact: "ppp_income_ok", field: "income", title: t("Get the income corrected or verified in the Family ID", "फैमिली आईडी में आमदनी ठीक या सत्यापित करवाएँ"), check: t("Check that the income in the Family ID is right and verified", "फैमिली आईडी में आमदनी सही और सत्यापित है या नहीं, देखें"), requires: [req("family_id", "oa_ppn_required")], steps: ["ppp_assisted_fix", "ppp_self_fix", "ppp_income_recheck", "ppp_free"], submits: true },
  ppp_bank: { kind: "record", dept: "Family ID (HPPA)", fact: "ppp_bank_ok", field: "bank", title: t("Correct the bank account in the Family ID", "फैमिली आईडी में बैंक खाता ठीक करवाएँ"), check: t("Check the bank account in the Family ID", "फैमिली आईडी में बैंक खाता देखें"), requires: [req("family_id", "oa_ppn_required")], steps: ["ppp_assisted_fix", "ppp_self_fix", "ppp_free"], submits: true },
  ppp_caste: { kind: "record", dept: "Family ID (HPPA)", fact: "ppp_caste_ok", field: "caste", title: t("Get the caste corrected or verified in the Family ID", "फैमिली आईडी में जाति ठीक या सत्यापित करवाएँ"), check: t("Check that the caste in the Family ID is verified", "फैमिली आईडी में जाति सत्यापित है या नहीं, देखें"), requires: [req("family_id", "caste_requires")], steps: ["ppp_assisted_fix", "ppp_self_fix", "ppp_free"], submits: true },
  ppp_other: { kind: "record", dept: "Family ID (HPPA)", fact: "ppp_other_ok", field: "other", title: t("Correct the details in the Family ID", "फैमिली आईडी की जानकारी ठीक करवाएँ"), requires: [req("family_id", "ppp_assisted_fix")], steps: ["ppp_assisted_fix", "ppp_self_fix", "ppp_free"], submits: true },
  oa_consent: { kind: "action", dept: "Social Justice & Empowerment", fact: "oa_consent", title: t("Give consent to the District Social Welfare Officer", "ज़िला समाज कल्याण अधिकारी को सहमति दें"), requires: [req("ppp_age", "oa_data_decides"), req("ppp_income", "oa_data_decides"), req("ppp_bank", "oa_data_decides")], steps: ["oa_consent", "oa_no_form"], submits: true },
  old_age_pension: { kind: "outcome", dept: "Social Justice & Empowerment", fact: "oa_pension_id", title: t("Pension ID issued and money received", "पेंशन आईडी जारी और पैसा आना"), requires: [req("oa_consent", "oa_consent")], steps: ["oa_pension_id", "oa_status"] },
  income_certificate: { kind: "outcome", dept: "SARAL", fact: "income_certificate", title: t("Apply for the income certificate", "आय प्रमाण पत्र के लिए आवेदन करें"), requires: [req("family_id", "inc_requires"), req("ppp_income", "inc_requires")], steps: ["inc_where", "inc_validity"], submits: true },
  caste_certificate: { kind: "outcome", dept: "SARAL", fact: "caste_certificate", title: t("Apply for the caste certificate", "जाति प्रमाण पत्र के लिए आवेदन करें"), requires: [req("family_id", "caste_requires"), req("ppp_caste", "caste_requires")], steps: ["caste_where"], submits: true },
  ration_card: { kind: "outcome", dept: "Food & Civil Supplies", fact: "ration_card", title: t("Get the ration card issued or corrected", "राशन कार्ड बनवाएँ या ठीक करवाएँ"), requires: [req("family_id", "ration_requires")], steps: ["ration_where", "ration_members"], submits: true },
  ayushman_card: { kind: "outcome", dept: "State Health Authority", fact: "ayushman_card", title: t("Get the Ayushman card activated", "आयुष्मान कार्ड चालू करवाएँ"), requires: [req("family_id", "ayush_requires"), req("ppp_income", "ayush_requires")], steps: ["ayush_where"], submits: true },
  bank_seeding: { kind: "record", dept: "Your bank", fact: "bank_seeded", title: t("Link Aadhaar with the bank account", "बैंक खाते से आधार जुड़वाएँ"), check: t("Ask the bank whether Aadhaar is linked for payments", "बैंक से पूछें कि भुगतान के लिए आधार जुड़ा है या नहीं"), requires: [], steps: ["pmk_failure"], submits: true },
  pmk_registration: { kind: "record", dept: "PM-KISAN", fact: "pmk_registered", title: t("Register for PM-KISAN", "पीएम किसान में पंजीकरण करें"), requires: [], steps: ["pmk_register"], submits: true },
  pmk_land: { kind: "record", dept: "Agriculture / Revenue", fact: "pmk_land_ok", title: t("Get the land record linked to PM-KISAN", "ज़मीन का रिकॉर्ड पीएम किसान से जुड़वाएँ"), check: t("Check whether the land record is linked", "ज़मीन का रिकॉर्ड जुड़ा है या नहीं, देखें"), requires: [req("pmk_registration", "pmk_land")], steps: ["pmk_land", "pmk_status"], submits: true },
  pmk_ekyc: { kind: "record", dept: "PM-KISAN", fact: "pmk_ekyc_ok", title: t("Complete PM-KISAN eKYC", "पीएम किसान की eKYC पूरी करें"), check: t("Check whether eKYC is done", "eKYC हुई है या नहीं, देखें"), requires: [req("pmk_registration", "pmk_ekyc")], steps: ["pmk_ekyc", "pmk_status"], submits: true },
  pm_kisan: { kind: "outcome", dept: "PM-KISAN", fact: "pmk_paid", title: t("Instalment received", "किस्त खाते में आना"), requires: [req("pmk_ekyc", "pmk_ekyc"), req("pmk_land", "pmk_land"), req("bank_seeding", "pmk_seeding")], steps: ["pmk_status"] },
};

// Conditions a person either meets or does not. They are not tasks.
export const GATES = {
  old_age_pension: [
    { fact: "age_60", claim: "oa_age" },
    { fact: "income_under_3l", claim: "oa_income" },
  ],
};

export const GOALS = {
  old_age_pension: { title: t("Old-age allowance", "बुढ़ापा सम्मान भत्ता"), target: "old_age_pension", help: ["ppp_helpline", "ppp_grievance", "cpg_lodge", "cpg_time"] },
  pension: { title: t("A pension", "पेंशन"), target: null },
  other_pension: { title: t("Another pension (widow, disability, government)", "दूसरी पेंशन (विधवा, दिव्यांग, सरकारी)"), target: null },
  family_id_new: { title: t("New Family ID", "नई फैमिली आईडी"), target: "family_id", help: ["ppp_helpline"] },
  family_id_correction: { title: t("Family ID correction", "फैमिली आईडी में सुधार"), target: "ppp_field", help: ["ppp_helpline", "ppp_grievance"] },
  income_certificate: { title: t("Income certificate", "आय प्रमाण पत्र"), target: "income_certificate", help: ["ppp_helpline"] },
  caste_certificate: { title: t("Caste certificate", "जाति प्रमाण पत्र"), target: "caste_certificate", help: ["ppp_helpline"] },
  ration_card: { title: t("Ration card", "राशन कार्ड"), target: "ration_card", help: ["ppp_helpline"] },
  ayushman_card: { title: t("Ayushman card", "आयुष्मान कार्ड"), target: "ayushman_card", help: ["ppp_helpline"] },
  pm_kisan: { title: t("PM-KISAN instalment", "पीएम किसान की किस्त"), target: "pm_kisan", help: ["pmk_status", "cpg_lodge", "cpg_time"] },
  bank_seeding: { title: t("Aadhaar link with the bank", "बैंक से आधार जुड़वाना"), target: "bank_seeding", help: [] },
  unknown: { title: t("Not understood yet", "अभी समझ नहीं आया"), target: null },
};

export function claimView(id, lang = "hi", today = new Date()) {
  const claim = CLAIMS[id];
  if (!claim) throw new Error(`unknown_claim:${id}`);
  const source = SOURCES[claim.source];
  const age = Math.floor((today - new Date(`${claim.checkedOn}T00:00:00Z`)) / 86400000);
  return { id, text: claim.text[lang] ?? claim.text.hi, quote: claim.quote, url: source.url, source: source.title, checkedOn: claim.checkedOn, stale: age > STALE_AFTER_DAYS };
}
