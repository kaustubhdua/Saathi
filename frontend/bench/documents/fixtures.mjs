// Fictional papers. No emblem, no real person, no Aadhaar number, and a visible "fictional" mark on every one.
const people = [
  { name: "Dhanpat Singh", hi: "धनपत सिंह", father: "Ramphal Singh", dob: "14/08/1969", trueDob: "14/08/1961", village: "Kheri Kalpit, District Hisar, Haryana", income: "96,000", account: "50100000004321", bank: "Kalpit Gramin Bank" },
  { name: "Santosh Devi", hi: "संतोष देवी", father: "Ram Niwas", dob: "02/03/1958", trueDob: "02/03/1958", village: "Village Namuna, Tehsil Hansi, Haryana", income: "1,40,000", account: "33400000008765", bank: "Namuna Sahkari Bank" },
];
const rows = (r) => `<table>${r.map(([a, b]) => `<tr><td>${a}</td><td><b>${b}</b></td></tr>`).join("")}</table>`;
const iso = (d) => d.split("/").reverse().join("-");
export const fixtures = people.flatMap((p, i) => {
  const hindi = i === 1;
  const L = (en, hi) => (hindi ? `${hi} / ${en}` : en);
  return [
    { id: `family_id_${i}`, kind: "family_id", expect: { name: p.name, dob: iso(p.dob) }, html: `<h1>${L("Parivar Pehchan Patra", "परिवार पहचान पत्र")}</h1><p>Family ID printout</p>${rows([[L("Family ID", "फैमिली आईडी"), "FICT0A12"], [L("Name", "नाम"), p.name], [L("Father's name", "पिता का नाम"), p.father], [L("Date of birth", "जन्म तिथि"), p.dob], [L("Address", "पता"), p.village]])}` },
    { id: `school_${i}`, kind: "school_certificate", expect: { name: p.name, dob: iso(p.trueDob) }, html: `<h1>Government School, Kalpit Nagar</h1><h2>School Leaving Certificate</h2>${rows([["Admission No", "0417"], ["Name of student", p.name], ["Father's name", p.father], ["Date of birth", p.trueDob], ["Class passed", "VIII"]])}<p>Head Teacher</p>` },
    { id: `birth_${i}`, kind: "birth_certificate", expect: { name: p.name, dob: iso(p.trueDob) }, html: `<h1>${L("Birth Certificate", "जन्म प्रमाण पत्र")}</h1>${rows([[L("Name", "नाम"), p.name], [L("Date of birth", "जन्म तिथि"), p.trueDob], [L("Place of birth", "जन्म स्थान"), "Kalpit"]])}` },
    { id: `income_${i}`, kind: "income_certificate", expect: { name: p.name, income: Number(p.income.replace(/,/g, "")), issued: "2026-05-11" }, html: `<h1>${L("Income Certificate", "आय प्रमाण पत्र")}</h1><p>This is to certify that the annual income of the family is as below.</p>${rows([[L("Name", "नाम"), p.name], [L("Annual income", "वार्षिक आय"), `Rs. ${p.income}`], [L("Date of issue", "जारी करने की तिथि"), "11/05/2026"]])}` },
    { id: `bank_${i}`, kind: "bank_passbook", expect: { name: p.name, account: p.account.slice(-4) }, html: `<h1>${p.bank}</h1><h2>Savings Account Pass Book</h2>${rows([["Name", p.name], ["Account No", p.account], ["IFSC", "KALP0000001"], ["Branch", "Kalpit Nagar"]])}` },
    { id: `ack_${i}`, kind: "acknowledgement", expect: { reference: `FICT-2026-0041${7 + i}`, issued: "2026-12-22" }, html: `<h1>${L("Acknowledgement", "पावती")}</h1><p>Your request for correction of date of birth in Family ID has been received.</p>${rows([["Applicant", p.name], ["Request No", `FICT-2026-0041${7 + i}`], ["Received on", "22/12/2026"]])}` },
    { id: `reject_${i}`, kind: "rejection", expect: { reference: `FICT-2026-0032${i}`, reason: /birth/i }, html: `<h1>Application Rejected</h1>${rows([["Application No", `FICT-2026-0032${i}`], ["Applicant", p.name], ["Reason for rejection", "Date of birth does not match the record"], ["Date", "10/12/2026"]])}` },
  ];
});
export const CONDITIONS = {
  clean: "",
  tilted: "transform:rotate(1.8deg);filter:blur(.5px)",
  dim: "filter:brightness(.62) contrast(.75);",
  low_resolution: "", // rendered at one third size, as from an old phone
};
export const page = (body, style = "") => `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#d9d6cf}main{width:900px;min-height:640px;margin:40px;padding:50px;box-sizing:border-box;background:#fdfcf7;font:26px/1.6 "Nirmala UI",Arial;color:#222;${style}}h1{font-size:36px;margin:0 0 8px}h2{font-size:28px;margin:0}table{margin:26px 0;border-collapse:collapse}td{padding:8px 40px 8px 0}small{color:#944;font-size:18px}</style><main>${body}<small>FICTIONAL SAMPLE. NOT A GOVERNMENT DOCUMENT.</small></main>`;
