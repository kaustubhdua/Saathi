import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { planFor } from "../lib/engine/dialogue.mjs";
import { GOALS, NODES } from "../lib/engine/knowledge.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const css = read("app/globals.css"), copy = read("app/journey/copy.ts"), home = read("components/Home.tsx"), trail = read("components/FileTrail.tsx");
const colour = (name) => { const v = css.match(new RegExp(`--${name}:(#[0-9a-f]+)`))[1].slice(1); return v.length === 3 ? [...v].map((c) => c + c).join("") : v; };
const light = (hex) => { const [r, g, b] = hex.match(/../g).map((x) => parseInt(x, 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [light(colour(a)), light(colour(b))].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

test("text colours meet WCAG AA on every ground they are used on", () => {
  for (const [ink, grounds] of Object.entries({ ink: ["sheet", "paper", "saffron-pale", "tape-pale"], muted: ["sheet", "sheet2", "paper"], green: ["sheet", "sheet2", "paper"], green2: ["sheet", "paper", "tape-pale"], tape: ["paper", "tape-pale"], stamp: ["paper", "stamp-pale"] }))
    for (const ground of grounds) assert.ok(contrast(ink, ground) >= 4.5, `${ink} on ${ground}: ${contrast(ink, ground).toFixed(2)}`);
  for (const ground of ["sheet", "paper"]) assert.ok(contrast("field", ground) >= 3, `field border on ${ground}`);
});

test("every office the engine can name has words people use", () => {
  for (const dept of new Set(Object.values(NODES).map((n) => n.dept))) assert.ok(copy.includes(`"${dept}": t(`) || copy.includes(` ${dept}: t(`), dept);
});

test("the front page path comes from the rules engine and starts at the wrong birth date", () => {
  assert.match(trail, /planFor\(/);
  const start = Object.fromEntries([...trail.match(/const START[^{]*\{([^}]*)\}/)[1].matchAll(/(\w+): (true|false)/g)].map(([, k, v]) => [k, v === "true"]));
  const plan = (over) => planFor({ people: { uncle: { facts: Object.fromEntries(Object.entries({ aadhaar_haryana: true, age_60: true, income_under_3l: true, ...start, ...over }).map(([k, v]) => [k, { value: v ? "yes" : "no" }])) } }, actions: {}, cases: {}, docs: {} }, { goal: "old_age_pension", field: null, person: "uncle" });
  assert.equal(plan({}).nextStep, "ppp_age");
  assert.equal(plan({ ppp_age_ok: true }).nextStep, "oa_consent");
  assert.equal(plan({ ppp_age_ok: true, oa_consent: true }).nextStep, GOALS.old_age_pension.target);
});

test("the front page says what is unproved, and hands words over without a request", () => {
  assert.match(home, /No real citizen has tested Saathi yet/);
  assert.match(home, /no department has confirmed a result/);
  assert.match(home, /It is not a government service/);
  assert.match(home, /sessionStorage\.setItem\("saathi-start"/);
  assert.doesNotMatch(home, /fetch\(/);
});

test("no stylesheet sets text below 14px", () => {
  for (const file of ["app/globals.css", "app/home.css", "app/journey/journey.css"]) for (const [, size] of read(file).matchAll(/font(?:-size)?:[^;}]*?(\d+)px/g)) assert.ok(Number(size) >= 14 || Number(size) === 0, `${file}: ${size}px`);
  assert.ok(!readdirSync(new URL("../components/", import.meta.url)).some((f) => /Acid|Stepper|SaathiHero/.test(f)));
});
