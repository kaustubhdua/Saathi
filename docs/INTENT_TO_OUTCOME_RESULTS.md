# Intent-to-outcome engine: results

Measured 22–23 December 2026 on one Windows computer. All people, papers and numbers are fictional. No real citizen has tested this.

| Measure | First run | After fixing what it found |
| --- | --- | --- |
| Goal named correctly, 109 sentences written by another model | 78% | 83% |
| Symptom named correctly, same sentences | 63% | 90% |
| Wrong goal acted on, same sentences | 1 of 109 | 0 of 109 |
| Simulated people reaching the right first step, switching language | 22 of 26 | 26 of 26 |
| Document fields read correctly (56 rendered papers, 120 fields) | 51 | 119 |
| Records recovered after failing connections (200 seeded runs) | 200 | – |
| Events lost / repeat submissions accepted | 0 / 0 (294 repeats tried) | – |
| False "completed" claims refused | 14 of 14 cases judged correctly | – |
| Instructions shown without an official source | 0 of 31 | 0 of 31 |

Questions per person: 2.7, against 4.7 if a form asked everything.

## How far to trust this

- The second column was tuned on the same data, so it is not a prediction. The first column is.
- The author's own "held-out" set scores 100%. It is a coverage check only: the same person wrote the sentences and the vocabulary.
- The independent sentences are mostly English and Hinglish. The model's Hindi was largely unreadable and was dropped; 109 of 180 were kept, by hand, before scoring.
- When the goal is missed, the engine normally asks "which pension?" or "what do you need help with?".
- The papers are clean renders with added tilt, blur, dimness and low resolution, not photographs of real papers. One date was misread as another valid date, so every field is shown for confirmation.
- One simulated person was corrected between runs because the scenario contradicted itself. The other three failures were engine bugs.
- "Sourced" means each instruction links to an official page and quote read on 22 December 2026. It does not prove the page is right or still current.
- A question picker based on information gain was tried. It saved nothing (2.77 against 2.73 questions), so it was removed.
- The connection test uses an in-memory server. The browser demo uses the real one.

## Not measured or not working

- **Verified outcomes with a department: none.** No permitted government API was available. Saathi records evidence and says verification is pending.
- Real speech, in any language. The demo types its sentences. Haryanvi replies have not been reviewed by a native speaker.
- Turning saved recordings into text needs a Vosk model on the server; none was installed here.
- Other Indian languages are guesses, not support. On 20 author-written sentences in Punjabi, Bengali, Tamil, Telugu and Gujarati, a small local model (qwen2.5-coder:7b) picked the right service 16 times, never picked a wrong one, said "unknown" 3 times, and failed once on the first request. About 6 seconds each. The person confirms every guess. No native speaker has checked this.

## Pages

`bench/pages.mjs` opens every page in Chrome at 320, 390, 768 and 1280 pixels, in 48 states, and runs the axe accessibility rules (WCAG 2.2 AA and best practice) plus checks for sideways scroll, text under 14px and targets under 44px. It found no problems on the last run. Automated rules catch only part of accessibility: no screen-reader user or older person has tried it.

## Repeat it

From `frontend`: `node bench/intent.mjs independent`, `node bench/journeys.mjs`, `node bench/resilience.mjs`, `node bench/documents.mjs`, and, with both servers running, `node bench/demo.mjs http://localhost:3000` and `node bench/pages.mjs http://localhost:3000`. The last three need Chrome.

## Answering questions, and problems that never name the scheme

Saathi answers a question only from the checked facts, with the official page and the date it was read. If it has no such fact it says so. If official pages disagree, as they do on the pension amount, the answer says that too. This runs on the phone and needs no internet.

The test questions were written by a local model (qwen2.5-coder:7b) that had not seen the word lists. Meaningless sentences were removed and a few labels corrected by hand before scoring. The model's Hindi was mostly unusable, so these numbers are mainly about English and Roman-script Hindi.

| Set | Questions | Right | No answer | Wrong |
| --- | --- | --- | --- | --- |
| First set, first run | 107 | 71 | 26 | 10 |
| Second set, first run, after fixing causes found in the first | 82 | 61 | 13 | 8 |
| Both sets after tuning on them | 189 | 185 | 4 | 0 |
| Hindi and Haryanvi written by the author, first run | 17 | 13 | 4 | 0 |

The second row is the honest estimate for new questions: about three in four right and one in ten answered on the wrong point. The page repeats the question and names the service above each answer so a wrong reading can be seen.

When the phone cannot tell which service a sentence is about, Saathi offers to ask its server. Nothing is sent before the person agrees, long ID numbers are masked first, and the person confirms the guess. The server model can only pick from a fixed list. On 36 sentences that never name the scheme, the phone alone named 11 correctly at first; with the server guess, 34. The one counted wrong named a pension without its type, and Saathi asks which. The same person wrote the test situations and the model's service descriptions, so expect less in real use. Of 10 author-written Hindi and Haryanvi sentences, 3 rose to 8; both misses were Haryanvi and both ended as "could not tell". A guess took about 5 seconds, at most 10.5, on this computer.

The phone now also recognises common descriptions by itself, without internet: "two thousand every four months", "the depot", "the free treatment card", "twelve digits not joined to the passbook". On 25 further unseen sentences this moved it from 10 right to 19, with one more where it asks which pension and none wrong. The 36 sentences above went from 11 to 32, but they were seen while the rules were written. "Monthly money from the government" always leads to a question, because it does not say which pension.

Repeat with `node bench/questions.mjs` and, with both servers and Ollama running, `node bench/unnamed.mjs http://localhost:3000`. Data and first-run results are in `frontend/bench/data` and `frontend/bench/results`.
