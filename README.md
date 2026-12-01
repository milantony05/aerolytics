# Aerolytics

A route weather briefing with a focused planner, stateless FastAPI API, deterministic METAR categories, and a grounded Gemini assistant.

## Run locally

Use Python 3.13 and Node 22.14 or newer.

```powershell
uv venv .venv --python 3.13
uv pip install --python .venv/Scripts/python.exe -r backend/requirements.txt pytest==9.2.0 pytest-cov==7.1.0
.venv/Scripts/python.exe -m uvicorn main:app --app-dir backend --port 8000
# Another terminal:
cd frontend
npm ci
npm run dev
```

Open http://localhost:5173. Load demo works without a key or weather network access (map tiles require internet). Demo reports are synthetic and explicitly labeled. The dashboard uses a dark theme. NOTAM text stays in the current tab.

## Verify

```powershell
.venv/Scripts/python.exe -m pytest --cov
cd frontend
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

The backend and component tests cover provider failures, severity rules, corridor geometry, waypoint timing, TAF matching, navigation, and assistant requests. The coverage gate is 90% for weather parsing/classification and spherical geometry; measured combined coverage is 97%. Live source checks are separate from deterministic tests.

## Architecture

Browser → same-origin `/api/briefings` → source adapters → normalization → corridor filtering → evidence-backed response.

The API accepts 2–10 ordered four-letter ICAO airports and selected METAR, TAF, PIREP and SIGMET products. Airport coordinates come from AWC station metadata. Requests use at most twelve geographic query boxes per product with four concurrent workers and ten-second upstream timeouts. Budget truncation and missing geometry are reported as partial coverage. Duplicate reports are removed and only the newest METAR/TAF for each station is retained.

Airport suggestions use a bundled snapshot of scheduled airports from [OurAirports](https://ourairports.com/data/), with city names and IATA and ICAO codes. You can also enter ICAO codes directly.

The briefing form asks only for route airports and weather products. If the user asks the assistant about an ETA, they can include a UTC departure time and assumed constant ground speed. The assistant receives great-circle distances between airport waypoints and relevant TAF evidence; it must ask for missing flight inputs instead of assuming them. This does not predict actual aircraft progress or weather along the entire route.

Core modules under `backend/aerolytics` separate provider I/O, METAR interpretation, spherical geometry, briefing assembly, demo fixtures, and HTTP endpoints. Dependencies are injected into the briefing builder. No database, shared conversation history, or persistent server state is required. `backend/requirements.txt` is the only Python dependency list; the frontend uses `package.json` and its lockfile.

## Category policy

Severe: wind/gust at least 25 kt, visibility below 3 SM, ceiling below 500 ft, or TS/FC/VA/FZ weather codes. Significant: wind/gust at least 15 kt, visibility below 5 SM, ceiling below 1,000 ft, or rain/snow/fog. Highest matched severe hazard wins. Missing wind or visibility otherwise produces Unknown. Clear means no rule was triggered, not flight clearance. METAR older than two hours is labeled stale. TAF is presented for source review rather than assigned a METAR severity.

## Limits

Current observations plus airport TAF forecasts; no altitude-aware route clearance or continuous en-route forecast. Assistant ETA calculations are approximate because speed, routing, and wind change. Station observations cannot establish continuous weather coverage between stations. Corridor radius is 50 NM; polygon proximity uses ten-NM route sampling, so near-boundary spatial results are approximate. PIREP coverage is primarily US/North Atlantic. NOTAM text is unvalidated user input. Optional AI wording can be wrong and never changes deterministic categories.

The authoritative AWC OpenAPI schema and a live station request confirmed `/api/data`; an explanatory documentation page showed a conflicting `/api/site` path. The implementation follows the schema. A bounded live test retrieved METAR, TAF and PIREP; SIGMET was unavailable during that test and correctly remained unavailable.

## Vercel

Import this repository with the repository root as the project root. `vercel.json` declares Vercel Services: frontend at `/`, FastAPI at `/api/*`. Services/Python support must be available on the account. Use Preview first; verify `/api/health`, `/api/demo`, a live briefing, and mobile navigation before production promotion. Runtime state is ephemeral. Keep secrets out of browser environment variables.

Optionally set `GEMINI_API_KEY` as a server environment variable. Local Uvicorn does not automatically load `.env`; set it in your shell. After a live briefing loads, Ask Aero answers from the signed briefing snapshot, so later provider failures do not erase an answerable briefing. It receives normalized facts, waypoint distances, product availability, the question, and up to six previous chat turns. If Gemini fails, the API returns a short deterministic summary of available findings or says that no reports are available. Pasted NOTAM text is never sent. The assistant is bounded to briefing evidence and cannot assign severity or guarantee weather. Configure account-level rate/spend limits before exposing paid AI functionality publicly.

The user deployed [the production site](https://aerolytics-weather-intelligence.vercel.app). `/api/health` and `/api/demo` were observed working there; a live briefing failed on a multi-polygon SIGMET response. The regression fix is covered locally and needs verification after Vercel redeploys the new commit.

## Interview walkthrough

Explain the coded-report problem, then demonstrate a no-key sample, a severe finding and its raw evidence, source failure handling, and dark/mobile layouts. Discuss why missing data is separate from Clear, why geometry uses nautical miles and handles the date line, and why AI is optional. Cite measured tests and coverage, not claims of operational aviation certification.
