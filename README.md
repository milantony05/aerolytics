# Aerolytics | Aviation Weather Briefing

Aerolytics combines airport observations, forecasts, pilot reports, and weather advisories into one route briefing. Every finding links back to the original report so you can see what triggered its severity category.

**[Open the dashboard](https://aerolytics-weather-intelligence.vercel.app)** · **[Read the technical report](docs/project-report.md)**

[Demo](#demo) · [Features](#features) · [Local setup](#local-setup) · [Architecture](#architecture) · [Testing](#testing) · [Deployment](#deployment) · [License](#license)

## Demo

### 🗺️ Plan a route

Select **Load demo** for Kochi → Bengaluru → Hyderabad. The sample uses synthetic weather and works without an API key. To build a live briefing, choose 2–10 airports in flight order, select the reports you want, and click **Build briefing**. Search for a city or airport name, use an IATA code such as `BLR`, or enter ICAO codes directly, such as `VOCI VOBL VOHS`.

![Aerolytics route planner with a map and airport weather categories for Kochi, Bengaluru, and Hyderabad](docs/screenshots/demo1.png)

### 🔎 Inspect the findings

Open **Reports** to see why a finding was flagged and read its raw weather report. The **Sources** view shows which products returned results and where coverage was partial or unavailable. **Ask Aero** can explain a live briefing when Gemini is configured.

![Aerolytics Reports view showing a selected METAR and the Ask Aero explanation panel](docs/screenshots/demo2.png)

*The Reports screenshot captures a past briefing. Conditions shown are historical.*

## Features

| Area | Capabilities |
| --- | --- |
| **Route planner** | Airport autocomplete by city, name, IATA, or ICAO. Street and satellite maps with airport pins and a 50 NM weather corridor. |
| **Weather products** | METAR observations, TAF terminal forecasts, PIREPs, and active SIGMETs. |
| **Weather evidence** | Prioritized findings, severity reasons, timestamps, freshness, source status, original report text, and JSON export. |
| **Notes and explanations** | Paste and search your own NOTAM text in the current browser tab. Ask Aero answers from an available live snapshot. |

Severity categories follow documented application rules, and missing observations appear as **Unknown**. Use official briefings and procedures for flight decisions. [Weather policy and limitations](docs/project-report.md#6-weather-interpretation-and-reliability)

## Local setup

Use **Python 3.13** and **Node.js 22.14+ on the 22.x line**, or a newer Node release supported by Vite. The commands below use Windows PowerShell.

**1. Start the API** from the repository root.

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
.\.venv\Scripts\python.exe -m uvicorn main:app --app-dir backend --port 8000
```

**2. Start the dashboard** from the repository root in a second terminal.

```powershell
cd frontend
npm ci
npm run dev
```

**3. Open the dashboard.** Select **Load demo** for sample data. Map tiles require an internet connection. To enable Ask Aero, set `GEMINI_API_KEY` in the backend terminal before starting Uvicorn. [Open localhost:5173](http://localhost:5173)

## Architecture

| Layer | Responsibility |
| --- | --- |
| **React, Vite, and Leaflet** | Render the route, report list, source status, and optional chat panel. |
| **FastAPI and Python** | Resolve station coordinates, fetch and normalize reports, match the route corridor, and apply severity rules. |
| **Aviation Weather Center and OurAirports** | The Aviation Weather Center provides live weather and station metadata. A bundled OurAirports dataset powers autocomplete. |
| **Optional Gemini** | Explains evidence from the signed live briefing snapshot. Weather severity is computed by the backend. |

[Aviation Weather Center API](https://aviationweather.gov/data/api/) · [OurAirports data](https://ourairports.com/data/) · [Architecture and API details](docs/project-report.md#5-architecture-and-data-flow)

## Testing

The project report records **47 backend tests**, **11 frontend component tests**, and **97.28% measured coverage** for weather and geometry with branch tracking enabled. Playwright covers the desktop demo, mobile navigation, and map marker alignment. [Verification details](docs/project-report.md#7-verification-and-deployment)

<details>
<summary>Run the test and build commands</summary>

From the repository root:

```powershell
.\.venv\Scripts\python.exe -m pip install pytest==9.2.0 pytest-cov==7.1.0
.\.venv\Scripts\python.exe -m pytest --cov
cd frontend
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

</details>

## Deployment

Vercel serves the Vite dashboard at `/` and routes `/api/*` to FastAPI under the same domain. Set the project root to the repository root and add `GEMINI_API_KEY` to the server environment if enabling Ask Aero. Verify `/api/health`, `/api/demo`, and a live briefing on a preview deployment. [Vercel configuration](vercel.json) · [Deployment checks](docs/project-report.md#7-verification-and-deployment)

## License

Aerolytics is licensed under the MIT License. [License text](LICENSE)
