# Saathi

**Your voice. Your language. Your companion.**

Saathi is a voice-first assistance platform for accessing useful information and service workflows through natural conversations. It is designed around Hindi and Hinglish, with replaceable language and data-provider adapters.

The project prioritizes understandable workflows, source-backed answers, explicit consent, and safe human escalation over unverified AI claims.

> **Project status:** active prototype. Some integrations are optional, simulated in demo mode, or awaiting provider-backed acceptance. Saathi is not presented as a production-ready emergency, healthcare, or government-service system.

## What it does

The current codebase brings together:

- A responsive Next.js interface and operator dashboard.
- Hindi/Hinglish intent routing, entity handling, and a synthetic regression benchmark.
- Specialist adapters for weather and government mandi data.
- Source provenance, retrieval timestamps, and explicit demo/live labelling.
- Browser and backend speech paths, including local Vosk Hindi speech recognition and eSpeak NG synthesis.
- Optional hosted speech and document-processing integrations.
- A FastAPI backend with bounded request handling, capability-aware readiness, and provider boundaries.
- Consent and human-escalation interfaces.
- Automated backend and frontend checks.

Capabilities that require external credentials, live provider access, persistent infrastructure, or real-world evaluation must be configured and verified separately. A passing local test or CI run does not prove that a hosted integration is operational.

## Safety and data integrity

- The language model is not treated as the source of truth for prices, weather, eligibility, deadlines, or application status.
- Factual responses should identify their source and retrieval time.
- Simulated data must be labelled as simulated.
- Secrets belong in server-side environment variables, never in source files or browser-visible variables.
- Use synthetic data for development and demonstrations.
- Obtain explicit consent before storing personal information or initiating outbound contact.
- Household persistence must remain disabled until authentication, authorization, database policies, and isolation tests have been verified.
- The prototype does not provide medical diagnosis or treatment advice.

## Repository layout

| Path | Purpose |
| --- | --- |
| `backend/` | FastAPI application, routing, provider adapters, and backend tests |
| `frontend/` | Next.js application and frontend contract tests |
| `docs/` | Architecture, local setup, deployment, provider, and evaluation documentation |
| `supabase/` | Database migrations and schema proposals |
| `streamlit_app/` | Standalone demonstration interface |
| `.github/workflows/` | Continuous integration and dependency checks |

## Requirements

- Node.js 24 or newer
- Python 3.11 or newer
- Git

Some optional local capabilities need additional system packages or model files. See [Local development](docs/LOCAL_DEMO.md) and [Open-source-first architecture](docs/OPEN_SOURCE_FIRST.md).

## Run locally

### Backend

```bash
cd backend
python -m venv .venv
# Activate the virtual environment for your operating system.
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### Frontend

In a separate terminal:

```bash
cd frontend
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). For the dashboard, visit [http://localhost:3000/dashboard](http://localhost:3000/dashboard).

The default demo configuration is designed to keep synthetic/demo behavior explicit. Do not add real personal data or production credentials to a local demo.

### Docker Compose

From the repository root:

```bash
docker compose up --build
```

For local model-backed reasoning, speech model setup, resource requirements, and optional integrations, follow [docs/LOCAL_DEMO.md](docs/LOCAL_DEMO.md).

## Verification

Run backend tests:

```bash
cd backend
pytest -q
```

Run frontend checks:

```bash
cd frontend
npm ci
npm run lint
npx tsc --noEmit
npm run build
```

The repository CI workflow runs the configured checks on GitHub Actions. Report only checks that were actually executed, and verify the exact commit when reviewing CI results.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Local development and demo](docs/LOCAL_DEMO.md)
- [Open-source-first architecture](docs/OPEN_SOURCE_FIRST.md)
- [API contracts](docs/API_CONTRACTS.md)
- [Evaluation methodology](docs/EVALUATION.md)
- [Deployment guide](docs/DEPLOYMENT.md)
- [Provider verification](docs/PROVIDER_VERIFICATION.md)
- [Contributing](CONTRIBUTING.md)
- [Security policy](SECURITY.md)

## Community roadmap

This roadmap is the shared checklist for contributors. Pick an open issue, discuss substantial changes before starting, and link your pull request to the issue. Tick a box only when its acceptance criteria are met and the evidence is available; update this section in the same pull request. Items are grouped by dependency, not by contributor skill.

### Phase 1 — Foundation and safe persistence

- [x] Deterministic demo harness and core demo-path regression coverage — [#25](https://github.com/kaustubhdua/Saathi/issues/25)
- [x] Request correlation IDs and baseline observability — [#23](https://github.com/kaustubhdua/Saathi/issues/23)
- [x] Deployment/readiness baseline and rollback documentation — [#24](https://github.com/kaustubhdua/Saathi/issues/24)
- [ ] Restore the Saathi Supabase project, audit schema/RLS, and prove household isolation before enabling durable persistence — [#27](https://github.com/kaustubhdua/Saathi/issues/27)
- [ ] Implement real Supabase memory and consent repositories after the live RLS gate passes — [#2](https://github.com/kaustubhdua/Saathi/issues/2)
- [ ] Add durable call and webhook event persistence with replay protection — [#11](https://github.com/kaustubhdua/Saathi/issues/11)
- [ ] Build household memory and task workflows with strict isolation and consent — [#13](https://github.com/kaustubhdua/Saathi/issues/13)
- [ ] Establish ordered database migrations, disposable-database validation and safe rollback procedures — [#131](https://github.com/kaustubhdua/Saathi/issues/131)
- [ ] Add an offline-first app shell with explicit stale-data and reconnect behavior — [#126](https://github.com/kaustubhdua/Saathi/issues/126)

### Phase 2 — Trusted information and language quality

- [x] Verified mandi data adapter with provenance and ambiguity handling — [#18](https://github.com/kaustubhdua/Saathi/issues/18)
- [ ] Build a versioned, source-backed government scheme catalogue — [#17](https://github.com/kaustubhdua/Saathi/issues/17)
- [ ] Evaluate Hindi and Haryanvi speech quality with a reproducible synthetic benchmark — [#16](https://github.com/kaustubhdua/Saathi/issues/16)
- [ ] Add live-provider acceptance checks for provenance, freshness, failure and safe fallback behavior — [#121](https://github.com/kaustubhdua/Saathi/issues/121)
- [ ] Add a privacy-conscious feedback and correction workflow for sourced answers — [#129](https://github.com/kaustubhdua/Saathi/issues/129)
- [ ] Add explicit user-controlled language, script, text-size and reduced-motion preferences — [#128](https://github.com/kaustubhdua/Saathi/issues/128)

### Phase 3 — Human support and assisted workflows

- [ ] Add private document OCR, confidence scoring and human review — [#19](https://github.com/kaustubhdua/Saathi/issues/19)
- [ ] Build volunteer escalation, assignment, authorization and resolution tracking — [#20](https://github.com/kaustubhdua/Saathi/issues/20)
- [ ] Implement consent-gated reminders, quiet hours, retry limits and audit trails — [#21](https://github.com/kaustubhdua/Saathi/issues/21)
- [ ] Implement consent withdrawal, data export/deletion and retention controls — [#119](https://github.com/kaustubhdua/Saathi/issues/119)

### Phase 4 — Quality, accessibility and security

- [ ] Add end-to-end voice and security integration gates — [#22](https://github.com/kaustubhdua/Saathi/issues/22)
- [ ] Add browser E2E tests for core user journeys and provider/permission failure states — [#118](https://github.com/kaustubhdua/Saathi/issues/118)
- [ ] Complete keyboard, screen-reader and WCAG 2.2 AA accessibility review — [#117](https://github.com/kaustubhdua/Saathi/issues/117)
- [ ] Verify shared production rate limiting and trusted proxy/client identity — [#120](https://github.com/kaustubhdua/Saathi/issues/120)
- [ ] Publish a threat model and add abuse-case regression tests for voice, household and webhook boundaries — [#127](https://github.com/kaustubhdua/Saathi/issues/127)

### Phase 5 — Operational readiness

- [ ] Complete monitoring, backup/restore, incident response and rollback acceptance — [#122](https://github.com/kaustubhdua/Saathi/issues/122)
- [x] Complete initial deployment health/readiness baseline — [#24](https://github.com/kaustubhdua/Saathi/issues/24)
- [ ] Re-run release acceptance against the exact candidate commit and record external provider/database evidence.
- [ ] Add reproducible dependency, vulnerability, license and CI supply-chain checks — [#130](https://github.com/kaustubhdua/Saathi/issues/130)
- [ ] Establish frontend/backend performance budgets and regression measurements — [#132](https://github.com/kaustubhdua/Saathi/issues/132)
- [ ] Publish machine-checkable API contracts and a compatibility/deprecation policy — [#133](https://github.com/kaustubhdua/Saathi/issues/133)

### Phase 6 — UI/UX design and visual quality

- [ ] Establish reusable design tokens and an accessible component library — [#134](https://github.com/kaustubhdua/Saathi/issues/134)
- [ ] Redesign the landing page and first-time visitor journey — [#135](https://github.com/kaustubhdua/Saathi/issues/135)
- [ ] Improve dashboard information architecture and responsive navigation — [#136](https://github.com/kaustubhdua/Saathi/issues/136)
- [ ] Add purposeful micro-interactions and motion with reduced-motion support — [#137](https://github.com/kaustubhdua/Saathi/issues/137)
- [ ] Add cross-device visual regression coverage for key UI states — [#147](https://github.com/kaustubhdua/Saathi/issues/147)

### Phase 7 — Assistant functionality and user journeys

- [ ] Improve conversation streaming, history, retry and interruption recovery — [#138](https://github.com/kaustubhdua/Saathi/issues/138)
- [ ] Build guided onboarding with explicit permission and consent checkpoints — [#139](https://github.com/kaustubhdua/Saathi/issues/139)
- [ ] Add guided weather, mandi and government-scheme assistant workflows — [#145](https://github.com/kaustubhdua/Saathi/issues/145)
- [ ] Build task and reminder management screens on top of the consent-gated task engine — [#146](https://github.com/kaustubhdua/Saathi/issues/146)

### Phase 8 — ML training and model evaluation

- [ ] Build a versioned Hindi/Hinglish intent and entity training pipeline — [#140](https://github.com/kaustubhdua/Saathi/issues/140)
- [ ] Establish model evaluation, calibration and regression release gates — [#141](https://github.com/kaustubhdua/Saathi/issues/141)

### Phase 9 — Voice datasets and speech models

- [ ] Create a consent-safe Hindi/Hinglish speech dataset and annotation workflow — [#142](https://github.com/kaustubhdua/Saathi/issues/142)
- [ ] Benchmark and selectively fine-tune Hindi/Hinglish speech recognition (ASR) — [#143](https://github.com/kaustubhdua/Saathi/issues/143)
- [ ] Evaluate and adapt natural Hindi/Hinglish text-to-speech voices — [#144](https://github.com/kaustubhdua/Saathi/issues/144)

### How to contribute to the roadmap

1. Open the linked issue and check whether someone is already working on it.
2. Comment with your proposed approach for substantial changes; avoid duplicate work.
3. Implement a focused change with tests and documentation.
4. In your pull request, link the issue using `Closes #123` where appropriate.
5. Tick the matching roadmap checkbox only after the issue's acceptance criteria are met and the change is merged.
6. Never use real personal data, production credentials, or live outbound calls in tests.

A checked item means the repository has evidence for the stated scope; it does not automatically mean the entire platform is production-ready.

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md), open an issue for substantial changes, and submit focused pull requests with tests or clear verification notes.

## License

This project is licensed under the MIT License. See [LICENSE](LICENSE) for the full text.
