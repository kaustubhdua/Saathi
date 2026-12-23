// The complete demonstration in real Chrome, against running servers: node bench/demo.mjs [url] [screenshot folder]
// Every person, paper and number in it is fictional. Text is typed: this script has no microphone.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const url = `${process.argv[2] ?? "http://localhost:3000"}/journey`;
const shots = process.argv[3] ?? fileURLToPath(new URL("./results/demo/", import.meta.url));
const paper = (id) => fileURLToPath(new URL(`./documents/images/${id}.png`, import.meta.url));
mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
const problems = [];
async function phone(name) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: "hi-IN" });
  const p = await ctx.newPage(); p.setDefaultTimeout(20_000);
  p.on("response", (r) => r.status() >= 400 && !(r.status() === 410 && /journey\/sync/.test(r.url())) && problems.push(`${name}: ${r.status()} ${r.url()}`)); // 410 is the deleted-record answer
  p.on("pageerror", (e) => problems.push(`${name}: ${e.message}`));
  p.on("console", (m) => m.type() === "error" && !/ERR_INTERNET_DISCONNECTED|Failed to load resource|Parameter not found/.test(m.text()) && problems.push(`${name}: ${m.text()}`));
  await p.goto(url);
  await p.getByRole("button", { name: "मंज़ूर है, शुरू करें" }).click();
  return { ctx, p };
}
let n = 0;
const shot = (p, name) => p.screenshot({ path: `${shots}/${String(++n).padStart(2, "0")}-${name}.png`, fullPage: true });
const step = (t) => console.log(`✓ ${t}`);
const say = async (p, t) => { await p.locator(".jr-say textarea").fill(t); await p.locator(".jr-say .btn").click(); await p.waitForFunction(() => document.querySelector(".jr-say textarea").value === ""); };
const question = (p) => p.locator(".jr-question h3").textContent({ timeout: 1500 }).catch(() => null);

const A = await phone("phone A"); let p = A.p;
await shot(p, "ready");
await say(p, "ताऊ की बुढ़ापा पेंशन खातर कागज दिए थे तीन महीने पहल्यां, किमे ना होया");
await p.locator(".jr-understood", { hasText: "बुढ़ापा सम्मान भत्ता" }).waitFor();
assert.match(await p.locator(".jr-understood").first().textContent(), /ताऊ/);
step("Haryanvi sentence understood: old-age allowance, for an uncle, no answer"); await shot(p, "understood");

const asked = [];
for (let q; asked.length < 8 && (q = await question(p)); ) {
  asked.push(q);
  const before = q;
  if (/जन्मतिथि|birth date/.test(q)) await say(p, asked.length % 2 ? "I don't know" : "बेरा कोनी");
  else if (/उमर|उम्र|old/.test(q)) await say(p, "65 साल के सैं");
  else if (/सहमति|consent/.test(q)) await say(p, "ना, कोए नी आया");
  else if (/फैमिली आईडी.*(बण|बनी)|Is there a Family ID/.test(q)) await say(p, "हां सै");
  else await say(p, "Yes");
  await p.waitForFunction((b) => document.querySelector(".jr-question h3")?.textContent !== b, before);
}
console.log("  asked:", asked.join(" | "));
step(`${asked.length} questions answered in Haryanvi, Hindi and English without losing the case`); await shot(p, "questions-done");
await p.getByRole("button", { name: "हिंदी" }).click();

for (const id of ["family_id_0", "school_0"]) {
  await p.locator(".jr-file input").setInputFiles(paper(id));
  await p.getByRole("button", { name: "सही है, सेव करें" }).waitFor({ timeout: 90_000 });
  if (id === "family_id_0") await shot(p, "paper-read");
  await p.getByRole("button", { name: "सही है, सेव करें" }).click();
  await p.getByRole("button", { name: "सही है, सेव करें" }).waitFor({ state: "detached" });
}
await p.locator(".jr-findings .is-problem").first().waitFor();
step("two fictional papers read on the phone; the birth dates disagree"); await shot(p, "conflict-found");
for (let b; (b = p.locator(".jr-findings").getByRole("button", { name: "हाँ, दर्ज करें" }).first()), await b.count(); ) await Promise.all([b.click(), p.waitForTimeout(400)]);
const current = p.locator(".jr-steps .is-current");
assert.match(await current.textContent(), /जन्म/);
step("plan changed: correct the birth date in the Family ID first, do not apply again"); await shot(p, "plan");

await p.getByRole("button", { name: "चालू करें, कोड बनाएँ" }).click();
const code = (await p.locator(".jr-code").textContent()).trim();
await p.locator(".jr-sync", { hasText: "सिंक हो गया" }).waitFor();
const B = await phone("phone B");
await B.p.getByRole("button", { name: "मेरे पास कोड है" }).click();
await B.p.locator(".form input").fill(code); await B.p.locator(".form .btn").first().click();
await B.p.locator(".jr-steps .is-current", { hasText: "जन्म" }).waitFor();
step("second phone joined with the paper code and shows the same case");

await p.waitForTimeout(1500); // the service worker finishes keeping the page
await A.ctx.setOffline(true);
await p.reload();
await p.locator(".jr-net.is-off").waitFor(); await current.waitFor();
step("internet lost and page reopened: the case is still there"); await shot(p, "offline");
const submit = async (q, ref) => { const c = q.locator(".jr-steps .is-current"); await c.getByRole("button", { name: "मैंने यह जमा कर दिया" }).click(); await c.locator("input").fill(ref); await c.getByRole("button", { name: "सेव करें" }).click(); };
await submit(p, "FICT-2026-00999");
await p.locator(".status", { hasText: "FICT-2026-00999" }).waitFor();
await say(p, "भाई का राशन कार्ड बणवाणा सै");
await p.locator(".jr-tabs", { hasText: "राशन" }).waitFor();
assert.match(await p.locator(".jr-understood").first().textContent(), /भाई/);
step("offline: a submission and a new request were both recorded");
await submit(B.p, "FICT-2026-00417");
await B.p.locator(".status", { hasText: "FICT-2026-00417" }).waitFor();
await B.p.locator(".jr-sync", { hasText: "सिंक हो गया" }).waitFor(); await B.p.waitForTimeout(1800);

await A.ctx.setOffline(false);
await p.locator(".warn", { hasText: "दोहरी एंट्री रोकी गई" }).waitFor({ timeout: 30_000 });
await shot(p, "duplicate-stopped");
await p.locator(".jr-tabs button", { hasText: "भत्ता" }).click();
await p.locator(".status", { hasText: "FICT-2026-00417" }).waitFor();
assert.equal(await p.locator(".status", { hasText: "FICT-2026-00999" }).count(), 0);
step("internet back: work resumed by itself, the repeat submission was refused, the first reference kept");

await p.locator(".jr-file input").setInputFiles(paper("ack_0"));
await p.getByRole("button", { name: "सही है, सेव करें" }).click({ timeout: 60_000 });
await p.getByRole("button", { name: "हाँ, जोड़ें" }).click();
await p.getByRole("button", { name: "हाँ, जोड़ें" }).waitFor({ state: "detached" });
const status = await p.locator(".status").first().textContent();
console.log("  status shown:", status);
assert.match(status, /विभाग|सरकारी|पुष्टि|जाँच/);
step("acknowledgement attached, and the page still says the result is not verified"); await shot(p, "verification-pending");
await p.getByRole("button", { name: "English" }).click(); await shot(p, "english");
await p.setViewportSize({ width: 1280, height: 900 }); await shot(p, "desktop");
const overflow = []; for (const w of [320, 390, 768, 1280]) { await p.setViewportSize({ width: w, height: 800 }); if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) overflow.push(w); }
assert.deepEqual(overflow, [], "page scrolls sideways");
await p.getByRole("button", { name: "Delete everything" }).first().click();
await Promise.all([p.waitForEvent("load"), p.getByRole("button", { name: "Yes, delete everything" }).click()]);
await p.getByRole("button", { name: "मंज़ूर है, शुरू करें" }).waitFor();
await B.p.getByRole("button", { name: "अभी सिंक करें" }).click();
await B.p.locator(".jr-sync", { hasText: "मिटा दिया गया" }).waitFor();
step("everything deleted from the phone and the server; the other phone is told");
await browser.close();
console.log(problems.length ? `Browser errors:\n${problems.join("\n")}` : "No browser errors");
if (problems.length) process.exitCode = 1;
