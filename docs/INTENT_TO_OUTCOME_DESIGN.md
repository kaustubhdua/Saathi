# Intent-to-outcome engine: design

Status: implemented. Measured results are in [INTENT_TO_OUTCOME_RESULTS.md](INTENT_TO_OUTCOME_RESULTS.md).

## The gap

| Product type | What it does well | Where the citizen is left alone |
| --- | --- | --- |
| Scheme chatbots (Kisan e-Mitra, Jugalbandi-style bots) | Answer questions in many languages | Nothing persists as a task; each question starts again |
| Scheme finders (myScheme) | Eligibility, documents, steps for one scheme | One scheme at a time; does not notice that another department's record is blocking it |
| Service portals (UMANG, SARAL) | Submit and track one application by ID | Needs the right service and the ID; useless if the person applied for the wrong thing |
| Workflow automation (RPA, browser agents) | Click through forms | "Clicked" is reported as "done"; stops when offline |

This table describes the published purpose of those products. We did not run a hands-on comparison.

**The specific gap:** nobody turns "I submitted something and nothing happened" into *which record, in which department, is blocking this*, then keeps that diagnosis alive across languages, devices and dead zones, and refuses to call it finished without evidence.

The Haryana old-age allowance shows why it matters. myScheme documents a SARAL application form. But the gazette of 7 July 2022 moved sanctioning to Family ID (PPP) data, and the Family ID authority says no form is needed at all. A person whose Family ID holds a wrong birth date can apply forever and nothing will happen. The fix is in another department.

## Decisions

1. **The engine runs in the browser.** Everything needed offline (understanding, planning, document checks, state) is dependency-free JavaScript in `frontend/lib/engine`. The same files run in Node for tests and benchmarks. *Rejected:* server-side engine with an offline cache, because the conversation would stop when the signal does.
2. **Deterministic first, model optional.** Rules decide facts. A language model may only map an unsupported language onto a closed set of labels, and the user confirms the result. *Rejected:* LLM planner, because it can invent a government requirement.
3. **Every requirement is an edge with a source.** A graph edge cannot exist without an official URL, a short supporting quote and the date it was read.
4. **Event log, not records.** State is a fold over immutable events. That gives merge, history and correction for free.
5. **The server cannot read the data.** Events are encrypted on the device (AES-256-GCM). The server sees random IDs, ciphertext and a keyed action tag used only to block duplicates.
6. **Completion needs evidence.** Saying "done" moves a task to *claimed*, never to *complete*.

## Shape

```
speech / text ──> text.mjs ──> intent.mjs ──> dialogue.mjs ──> events
                                   │               │
                      what is still unknown     │
                                                   v
 image ──> OCR on device ──> documents.mjs ──> twin.mjs (state = fold of events)
                                                   │
                           knowledge.mjs ──> graph.mjs ──> ordered plan with sources
                                                   │
                                            outcome.mjs ──> verification level
                                                   │
                  vault (encrypted IndexedDB) <──> sync.mjs <──> /api/v1/journey/sync
```

## What it deliberately does not do

- It does not submit anything to a government system, log in to one, or check status on one. No permitted API was available, so none is claimed.
- It does not decide eligibility. It reports what the published rule says and what the person's own papers say.
- It does not edit or "fix" a document. It stores a hash of the original file and the fields read from it.
- It does not store full Aadhaar or bank account numbers. Only the last four digits are kept.
