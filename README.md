# Aerolytics — Your Weather Copilot

**Aviation weather for the route you’re planning.** See airport observations, terminal forecasts, pilot reports, and active advisories in one briefing. Follow each finding back to its original report.

**[Open Aerolytics](https://aerolytics-weather-intelligence.vercel.app)** · [Technical report](docs/project-report.md)

[Dashboard tour](#dashboard-tour) · [Local setup](#local-setup) · [How it works](#how-it-works) · [API](#api) · [Testing](#testing) · [Deployment](#deployment)

## Dashboard tour

### 1. Build a briefing

Choose **Load demo** to explore a synthetic briefing for **Kochi → Bengaluru → Hyderabad**. To see live weather, choose 2–10 airports in flight order and select **Build briefing**. Search by city, airport name, IATA code, or ICAO code. For example, try `Kochi`, `BLR`, or paste `VOCI VOBL VOHS`.

The map shows the route and airport pins, with street and satellite views. The airport weather strip summarizes the latest matched observation at each stop.

![Aerolytics planner with the Kochi to Hyderabad route, weather product controls, and airport severity badges](docs/screenshots/demo1.png)

### 2. Review weather and source evidence

| Product | What it tells you |
| --- | --- |
| **METAR** | Observed airport weather, including wind, visibility, ceiling, and reported conditions when available. |
| **TAF** | Forecast conditions for an airport during published time periods. |
| **PIREP** | Weather reported by pilots near the route, where available. |
| **SIGMET** | Active significant weather advisories with geometry that matches the route corridor. |

Open **Reports** to inspect severity reasons, timestamps, freshness, and the original coded report. Download the briefing as JSON from the same view. In **Sources**, check whether a product returned reports, had partial coverage, or was unavailable.

### 3. Ask a question or add notes

On a live briefing, use **Ask Aero** to ask a question such as *What weather needs attention along this route?* The optional assistant answers from the briefing already on screen. The **Notes** view lets you paste and search NOTAM text in your current tab.

![Aerolytics report list with a selected METAR, original source evidence, and an Ask Aero response](docs/screenshots/demo2.png)

*This screenshot shows a previously captured live briefing. Load a new briefing for current data.*

## Local setup

**Prerequisites:** Python 3.13 and Node.js 22.14+ on the 22.x line, or a newer release supported by Vite. The commands below use Windows PowerShell.

### Start the API

From the repository root:

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
.\.venv\Scripts\python.exe -m uvicorn main:app --app-dir backend --port 8000
```

### Start the dashboard

From the repository root in another terminal:

```powershell
cd frontend
npm ci
npm run dev
```

Open the dashboard and select **Load demo**. The demo needs no API key or live weather request. Map tiles require internet access. [Local dashboard](http://localhost:5173)

To enable Ask Aero, set `GEMINI_API_KEY` in the backend terminal before starting Uvicorn. Keep the key in the server environment.

## How it works

1. **Resolve the route.** The browser submits ordered ICAO codes. FastAPI validates the request and resolves airport coordinates through the Aviation Weather Center.
2. **Match the weather.** The backend checks point reports and valid SIGMET areas against a **50 NM horizontal corridor** along direct legs between airports.
3. **Build the briefing.** The backend deduplicates findings, applies deterministic severity rules, and retains raw source text. Product coverage is reported separately, so a failed source can coexist with usable results from another source.
4. **Explain the evidence.** When configured, Ask Aero submits a signed snapshot to the backend for verification. Gemini explains the available findings, while the dashboard uses the backend’s severity categories.

| Location | Role |
| --- | --- |
| [`frontend/`](frontend/) | React and Vite dashboard, Leaflet map, and airport search. |
| [`backend/aerolytics/`](backend/aerolytics/) | FastAPI routes, weather provider, normalization, corridor geometry, and briefing logic. |
| [`backend/tests/`](backend/tests/) and [`frontend/e2e/`](frontend/e2e/) | API and weather tests, plus browser workflows. |
| [`vercel.json`](vercel.json) | Deployment and routing for the frontend and API. |

Airport autocomplete uses a bundled scheduled-airport catalog. Live reports and station metadata come from the Aviation Weather Center. [OurAirports data](https://ourairports.com/data/) · [Aviation Weather Center Data API](https://aviationweather.gov/data/api/)

### Scope and limitations

**Unknown** means the briefing lacks the data needed to assign a category. The route is an approximation formed by direct legs between airports. TAFs describe airport conditions, and SIGMET matching does not evaluate flight altitude or expected time at position. Notes accept user-supplied NOTAMs without fetching or validating them. Use official briefings and procedures for flight decisions. [Weather policy](docs/project-report.md#6-weather-interpretation-and-reliability) · [Limitations](docs/project-report.md#8-limitations-and-next-steps)

## API

| Endpoint | Purpose |
| --- | --- |
| `GET /api/health` | Check whether the API is running. |
| `GET /api/demo` | Get the fixed synthetic briefing. |
| `POST /api/briefings` | Build a live briefing from ordered ICAO airports and selected products. |
| `POST /api/explain` | Ask a question about a live briefing when Gemini is configured. |

Example request body for `POST /api/briefings`:

```json
{
  "route": ["VOCI", "VOBL", "VOHS"],
  "products": ["METAR", "TAF", "PIREP", "SIGMET"]
}
```

[API and data flow details](docs/project-report.md#5-architecture-and-data-flow)

## Testing

| Area | What was verified |
| --- | --- |
| Backend | **47 tests** covering parser behavior, severity rules, geometry, source failures, and API responses. |
| Frontend | **11 component tests** covering airport search, workflow interactions, and assistant behavior. |
| Core coverage | **97.28%** across weather and geometry with branch tracking enabled. The gate is **90%** for those modules. |
| Browser workflows | Playwright covers the desktop demo, mobile navigation, and map marker alignment. |

<details>
<summary>Run the checks locally</summary>

From the repository root:

```powershell
.\.venv\Scripts\python.exe -m pip install pytest==9.2.0 pytest-cov==7.1.0
.\.venv\Scripts\python.exe -m pytest --cov
cd frontend
npm ci
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

</details>

[CI workflow](.github/workflows/ci.yml) · [Verification details](docs/project-report.md#7-verification-and-deployment)

## Deployment

Import the repository into Vercel with the project root set to the repository root. The configuration serves the Vite dashboard at `/` and routes `/api/*` to FastAPI. On a preview deployment, check the health and demo endpoints, a live briefing, and mobile navigation. Add `GEMINI_API_KEY` as a server environment variable if enabling Ask Aero. [Vercel configuration](vercel.json) · [Deployment checks](docs/project-report.md#7-verification-and-deployment)

## License

Aerolytics is released under the [MIT License](LICENSE).
