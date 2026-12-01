# Aerolytics

**Aviation weather by route, with the original reports behind every finding.**

[Open the live app](https://aerolytics-weather-intelligence.vercel.app) · [Run locally](#run-locally) · [Full project report](docs/project-report.md)

Aerolytics turns coded aviation weather reports into a route briefing you can scan. Pick airports, see what matters along the route, and open the raw evidence behind each result. Built by **Milan Tony**, the project started as a hackathon METAR parser and grew into a deployed React and FastAPI application.

![Aerolytics sample dashboard showing the Kochi, Bengaluru, and Hyderabad route and airport weather categories](docs/screenshots/demo1.png)

*The Kochi → Bengaluru → Hyderabad demo uses synthetic weather so anyone can explore the dashboard.*

## Try the demo

1. Select **Load demo**. Start with the map and the airport weather strip.
2. Open **Reports** and select a finding to see the category, reason, UTC timestamp, and original coded text.
3. Open **Sources** to see which products returned reports and where coverage is partial or unavailable.
4. Build a live briefing to try **Ask Aero** when the server has Gemini configured.

![Aerolytics live findings showing a selected METAR and the Ask Aero explanation panel](docs/screenshots/demo2.png)

*The live Reports view puts the original METAR beside a plain-language Ask Aero response. This screenshot captures historical conditions.*

## What you can do

| Feature | What it provides |
| --- | --- |
| **Plan a route** | Select 2–10 airports by city, airport name, IATA code, or ICAO code. Try `Kochi`, `BLR`, or enter `VOCI VOBL VOHS` directly. |
| **Compare weather products** | Pull METAR observations, TAF terminal forecasts, PIREPs, and active SIGMETs. Review relevant findings in a 50 NM corridor. |
| **Inspect the evidence** | See what triggered a severity category, inspect the raw report, check freshness and source coverage, and export the briefing as JSON. |
| **Ask or annotate** | Ask Aero explains available evidence from a live snapshot. Paste and search your own NOTAM text in the Notes view. |

Aerolytics is a portfolio demonstration. Use official sources and procedures for flight decisions. Its severity categories follow the project's documented rules, and missing observations are shown as **Unknown**. [Policy and limitations](docs/project-report.md#6-weather-interpretation-and-reliability)

## Run locally

Use **Python 3.13** and **Node.js 22.14+ on the 22.x line**, or a newer Node release supported by Vite. From the repository root on Windows PowerShell:

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
.\.venv\Scripts\python.exe -m uvicorn main:app --app-dir backend --port 8000
```

In a second terminal:

```powershell
cd frontend
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173). The demo works without an API key or a live weather connection. Map tiles require internet access. For Ask Aero, set `GEMINI_API_KEY` in the backend terminal before starting Uvicorn. The key belongs on the server.

## Architecture and verification

```text
React / Vite / Leaflet → FastAPI → Aviation Weather Center
                              ↳ Optional Gemini explanation
```

The backend resolves airport coordinates, checks the route corridor, applies weather rules, and assembles the reports. The dashboard presents the results, and Ask Aero receives bounded evidence from the signed snapshot. Airport autocomplete uses a bundled scheduled-airport catalog. [Aviation Weather Center API](https://aviationweather.gov/data/api/) · [OurAirports data](https://ourairports.com/data/)

| Check | Verified result |
| --- | --- |
| Backend | 47 tests passed |
| Frontend | 11 component tests passed |
| Weather and geometry | 97.28% measured coverage with branch tracking enabled, against a 90% gate |
| Browser workflows | Playwright covers desktop and mobile navigation, demo loading, and marker alignment |

<details>
<summary>Run verification locally</summary>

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

## Deployment and license

The production deployment uses one Vercel project. The repository-root configuration serves the Vite frontend at `/` and routes `/api/*` to FastAPI. The project report covers source behavior, architectural decisions, testing, and deployment smoke checks. [Vercel configuration](vercel.json) · [Project report](docs/project-report.md) · [MIT license](LICENSE)
