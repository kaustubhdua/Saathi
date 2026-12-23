// Every page in real Chrome at four widths: axe accessibility rules, sideways scroll, text size, touch targets.
// node bench/pages.mjs [url] [screenshot folder]
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium } from "playwright-core";

const url = process.argv[2] ?? "http://localhost:3000", shots = process.argv[3];
const axe = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
if (shots) mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
let problems = 0, checked = 0;
const report = (where, what) => { problems++; console.log(`✗ ${where}: ${what}`); };

async function check(p, where) {
  checked++;
  await p.waitForTimeout(300); // let a colour change finish before measuring it
  await p.evaluate(axe);
  const r = await p.evaluate(async () => {
    const found = await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] });
    const seen = (e) => { const b = e.getBoundingClientRect(); return b.width > 1 && b.height > 1 && e.checkVisibility(); };
    const small = [...document.querySelectorAll("body *")].filter((e) => seen(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 14);
    // A link inside a sentence is exempt; everything else a thumb must hit is at least 44px tall.
    const inSentence = (e) => e.tagName === "A" && getComputedStyle(e).display === "inline";
    const low = [...document.querySelectorAll("a,button,input,select,textarea")].filter((e) => seen(e) && !inSentence(e) && !e.closest(".skip") && e.getBoundingClientRect().height < 43.5);
    return { axe: found.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.html.slice(0, 110)).join(" | ")}`), wide: document.documentElement.scrollWidth - innerWidth, small: small.map((e) => e.textContent.slice(0, 40)), low: low.map((e) => e.outerHTML.slice(0, 90)) };
  });
  r.axe.forEach((v) => report(where, v));
  if (r.wide > 0) report(where, `scrolls sideways by ${r.wide}px`);
  if (r.small.length) report(where, `text under 14px: ${r.small.slice(0, 3).join(" | ")}`);
  if (r.low.length) report(where, `target under 44px: ${r.low.slice(0, 3).join(" | ")}`);
  if (shots) await p.screenshot({ path: `${shots}/${where.replace(/\W+/g, "-")}.png`, fullPage: true });
}

for (const [width, height] of [[320, 640], [390, 844], [768, 1024], [1280, 860]]) {
  const ctx = await browser.newContext({ viewport: { width, height } }), p = await ctx.newPage();
  p.setDefaultTimeout(20_000);
  p.on("pageerror", (e) => report(String(width), e.message));
  p.on("response", (r) => r.status() >= 400 && !r.url().endsWith("/nope") && report(String(width), `${r.status()} ${r.url()}`));
  const open = async (path) => { await p.goto(url + path); await p.waitForLoadState("networkidle"); };
  await open("/"); await check(p, `home en ${width}`);
  // The path on the front page must follow the rules engine, not a script.
  const held = async (want) => { const t = await p.locator(".trail-result").innerText(); if (!t.includes(want)) report(`home ${width}`, `expected "${want}", got "${t.slice(0, 90)}"`); };
  await held("Family ID office");
  await p.locator(".trail-step button").filter({ hasText: /birth date/i }).click(); await held("Social welfare office");
  await p.getByRole("button", { name: "हिंदी" }).click(); await check(p, `home hi ${width}`);
  await open("/dashboard"); await check(p, `ask ${width}`);
  await p.getByRole("button", { name: "Ask Saathi" }).click(); await p.locator(".answer-text").waitFor(); await check(p, `ask fact ${width}`);
  await p.getByRole("tab", { name: "Mandi price" }).click(); await p.locator(".answer-text").waitFor({ state: "detached" }); await p.getByRole("button", { name: "Ask Saathi" }).click();
  await p.getByRole("button", { name: "Ask Saathi" }).click(); await p.locator(".source.is-old").waitFor(); if ((await p.locator(".source").innerText()).includes("DEMO DATA") && !(await p.locator(".answer-text").innerText()).includes("नमूना")) report(`ask ${width}`, "example data is not called an example in the answer"); await check(p, `ask answered ${width}`);
  await open("/login"); await check(p, `login ${width}`);
  await open("/nope"); await check(p, `not found ${width}`);
  // Front page words must arrive as a case once the person agrees to keep a record.
  await open("/"); await p.locator(".hero textarea").fill("ताऊ की पेंशन खातर कागज दिए थे, किमे ना होया"); await p.locator(".hero .btn").click();
  await p.waitForURL("**/journey"); await p.locator(".jr-start .btn").first().waitFor(); await check(p, `journey start ${width}`);
  await p.locator(".jr-start .btn").first().click(); await p.locator(".jr-question h3").waitFor(); await check(p, `journey question ${width}`);
  const say = async (t) => { await p.locator(".jr-say textarea").fill(t); await p.locator(".jr-say .btn").click(); };
  await say("फीस लगती है क्या?"); await p.locator(".jr-answer").waitFor(); await check(p, `journey no fact ${width}`);
  await say("बुढ़ापा पेंशन कितनी मिलती है?"); await p.locator(".jr-answer .jr-claims").getByText("3,200").waitFor(); await check(p, `journey fact ${width}`);
  // The server guess is answered here by a stand-in, so the check does not depend on a model being installed.
  await p.route("**/intent/assist", (r) => r.fulfill({ json: { goal: "ayushman_card", symptom: null, person: "grandmother" } }));
  await p.locator(".jr-answer .link").click(); await p.getByRole("button", { name: /नया काम|New work/ }).click(); await say("बड़े बाबू ने बोला पहले वो वाला कार्ड लाओ");
  await p.getByRole("button", { name: /सर्वर से पूछें|Ask the server/ }).click(); await p.getByText(/क्या बात इसकी है|Is it about this/).waitFor(); await check(p, `journey guess ${width}`);
  await ctx.close();
}
await browser.close();
console.log(`${checked} page states checked, ${problems} problem${problems === 1 ? "" : "s"}`);
process.exitCode = problems ? 1 : 0;
