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

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md), open an issue for substantial changes, and submit focused pull requests with tests or clear verification notes.

## License

No repository license is currently declared. Until a license is added and confirmed by the maintainers, all rights are reserved by default and reuse should not be assumed to be permitted.
