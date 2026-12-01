# Aerolytics project report

**Milan Tony · Aviation weather briefing · 1 December 2026**

[Live application](https://aerolytics-weather-intelligence.vercel.app) · [Repository overview](../README.md) · [Original hackathon brief](1_Aero-Weather%20Briefing%20App.docx)

## 1. Project summary

Aerolytics brings airport observations, forecasts, pilot reports, and significant weather advisories into one route briefing. Enter airports in flight order, select the products to include, and inspect the resulting findings on a map or in a prioritized list. Each finding retains its original report and explains why it received its category. A separate Sources view shows where coverage is missing or incomplete.

The project began as a METAR parser for a 24-hour hackathon and evolved into a React and FastAPI application on Vercel. Its main engineering challenge was handling incomplete and inconsistent source data without turning missing information into a favorable result. Severity and corridor matching happen in deterministic code. Ask Aero, the optional Gemini assistant, explains evidence from the assembled briefing.

## 2. Origin and requirements

The hackathon brief describes the work of collecting and interpreting coded reports before a flight. It asks for an intuitive interface, visualization and prioritization, selectable briefing products, and a consolidated weather view along a supplied flight plan. It calls out METAR, TAF, and NOTAM handling, favors public Aviation Weather Center data, and assumes development or demonstration on a Windows laptop with internet access.

| Requirement | Delivered behavior | Scope boundary |
| --- | --- | --- |
| Decode and prioritize airport weather | Normalized METAR observations, explicit reasons, UTC timestamps, and Clear, Significant, Severe, or Unknown categories | Aerolytics uses its own published thresholds. Some challenge examples classify differently under that policy. |
| Request individual products or a combination | Selectable METAR, TAF, PIREP, and SIGMET with per-product status | NOTAMs are handled separately as user-supplied text. |
| Consolidate findings for a supplied flight plan | Two to ten ordered airport waypoints and a 50 NM horizontal corridor | The route is represented by direct great-circle legs between airports. It does not import a filed flight plan or interpret airway, procedure, or altitude constraints. |
| Show results at a glance and allow source inspection | Street and satellite map, airport status badges, severity-sorted findings, original report text, and JSON export | Airport and point-report markers can be inspected. Polygon matching happens on the server. |
| Handle NOTAM material | Paste and search NOTAM text in the Notes view | No automated retrieval, validation, or integration with severity or AI. Notes are held in the current browser tab. |
| Explore automation | Optional plain-language questions grounded in a live briefing | AI can summarize evidence and discuss approximate timing. Its output does not change the map or classifications. |

## 3. Development from prototype to deployment

| Phase | Work and decisions |
| --- | --- |
| Hackathon prototype | Started with METAR decoding, added a TAF parser and a unified weather endpoint, integrated PIREPs, and put results on a Leaflet map. Git history records several stabilization passes and early API tests. |
| Weather and geometry redesign | Separated provider requests, parser and policy, geometry, and response assembly. Added tests for source failures, report freshness, partial products, and routes crossing the antimeridian. |
| Browser experience | Moved to a Vite dashboard with Plan, Reports, Sources, Notes, and Help views. Added a deterministic demo, airport search by city and code, accessible controls, a resizable map, and a dedicated mobile navigation mode. |
| Deployment | Replaced the old Docker deployment files with Vercel Services configuration for a frontend and FastAPI backend on one domain. The local development proxy retains the same API paths. |
| Production fixes | Tightened multi-area SIGMET handling and improved error messages. Reused signed briefing snapshots in Ask Aero after repeated station lookups caused follow-up requests to fail. Bounded chat history after long replies exceeded the next request's input limits. |
| Final presentation | Narrowed the planner to route and weather products, kept a static centered departure marker, added severity colors, and changed the demo to Kochi → Bengaluru → Hyderabad. |

Representative Git commits include `90af123` for the initial METAR outline, `dafd853` for normalization and spherical corridors, `c127237` for the dashboard, `87257e4` for signed snapshot bytes, and `e9d3e1a` for mobile navigation.

## 4. User workflow

1. Open **Plan**. Select airports by city, name, IATA code, or ICAO code, or type ICAO codes directly in order. The bundled autocomplete directory covers scheduled airports and translates selections to ICAO. Live coordinates come from Aviation Weather Center station metadata. [Airport catalog source](https://ourairports.com/data/)
2. Choose products and select **Build briefing**. Or select **Load demo** to see a fixed synthetic snapshot for `VOCI VOBL VOHS`. The demo works without a Gemini key or live weather calls. Street and satellite tiles still require network access.
3. Inspect the map and the airport weather strip. The strip shows the latest matched METAR category for each route airport, separate from nearby reports elsewhere along the corridor.
4. Open **Reports** for severity reasons, timestamps, freshness, source text, and JSON download. Open **Sources** to distinguish an empty response from incomplete or unavailable coverage.
5. Use **Notes** to paste and find NOTAM text. Use **Ask Aero** on a live briefing for an explanation of the weather evidence when the server has Gemini configured.

![Synthetic route dashboard for Kochi, Bengaluru, and Hyderabad](screenshots/demo1.png)

*Figure 1. The synthetic route demo shows the corridor, airport pins, and example severity categories.*

![Live findings and source evidence with the Ask Aero panel open](screenshots/demo2.png)

*Figure 2. A captured live briefing shows prioritized findings, the original METAR, and an Ask Aero answer. Conditions in the screenshot are historical.*

## 5. Architecture and data flow

```mermaid
flowchart LR
  UI["React dashboard / Leaflet"] --> API["FastAPI"]
  API --> P["Weather provider adapter"]
  P --> AWC["Aviation Weather Center"]
  P --> B["Briefing assembly"]
  B --> G["Route and corridor geometry"]
  B --> W["Normalization and severity"]
  G --> B
  W --> B
  B --> UI
  UI --> X["Ask Aero endpoint"]
  X --> M["Google Gemini"]
```

| Layer | Implementation and responsibility |
| --- | --- |
| Dashboard | React, Vite, Leaflet, and React Leaflet. The browser renders route geometry, findings, source availability, notes, and an optional chat panel. |
| HTTP/API | FastAPI and Pydantic validate routes and product choices. Vercel serves the app and API on the same origin. Vite proxies `/api` locally. |
| Provider and assembly | `provider.py` distinguishes HTTP 204 from errors, malformed responses, and timeouts. `briefing.py` resolves stations, queries products, filters the route, and assembles evidence. |
| Weather policy | `weather.py` uses python-metar to decode observations and applies explicit thresholds. The original coded report remains available even when decoding is incomplete. |
| Spatial analysis | `geometry.py` computes great-circle distances and distance to finite route legs. It samples route edges for SIGMET proximity and supports antimeridian crossings. |
| Timing and demo | `flight.py` estimates airport arrival times from direct legs and a constant speed and matches TAF periods. `demo.py` injects an in-memory provider and fixed timestamp through the normal briefing path. |

### What a live request does

1. Normalize and validate 2–10 ICAO airport identifiers. Reject adjacent duplicates and reject a route if any waypoint cannot be resolved.
2. Build regional query boxes and cap them at twelve for each geographically queried product. Use four workers and a ten-second timeout for upstream requests. Fetch SIGMETs separately and apply the spatial filter locally.
3. Match geolocated observations and forecasts to the 50 NM corridor. Require a usable geometry and a currently valid time window for SIGMETs. Normalize one-area and multi-area provider geometries.
4. Preserve raw evidence, deduplicate overlapping query results, retain the newest METAR and TAF for each station, and sort findings by category.
5. Return ordered waypoint coordinates, route geometry, distance, reports, freshness, coverage counts, and warnings. Where possible, return usable products even when another upstream request fails. [Aviation Weather Center Data API](https://aviationweather.gov/data/api/)

### API surface

| Method and path | Purpose |
| --- | --- |
| `GET /api/health` | Application readiness response without a provider call. |
| `GET /api/demo` | Deterministic synthetic briefing using the same normalized response shape. |
| `POST /api/briefings` | Build a route snapshot from `route` and `products`. Optional API fields `departure_at` and `ground_speed_kt` support waypoint timing. |
| `POST /api/explain` | Explain a live snapshot using an optional signed snapshot token, question, and bounded conversation history. Requires a server-side Gemini key. |

## 6. Weather interpretation and reliability

| METAR category | Policy |
| --- | --- |
| Severe | Wind or gusts ≥25 kt, visibility <3 statute miles, ceiling <500 ft, or thunderstorm, funnel cloud, volcanic ash, or freezing precipitation codes. |
| Unknown | Missing wind or visibility when no Severe trigger is present. A waypoint without a matching METAR is also Unknown. |
| Significant | Wind or gusts ≥15 kt, visibility <5 statute miles, ceiling <1,000 ft, or rain, snow, or fog with required data available and no Severe trigger. |
| Clear | Meteorological observation has the required wind and visibility values and no policy trigger. |

A METAR is fresh when its UTC observation time falls within the preceding two hours. Tests cover month rollover, units, and malformed reports. TAF remains forecast evidence and is not assigned a METAR category. The implementation categorizes matched active SIGMETs as Severe and treats urgent or severe PIREPs as Severe. Other matched PIREPs are Significant. The Sources view distinguishes **Available**, **No reports**, **Partial coverage**, and **Source unavailable**.

The API can match published TAF intervals to estimated airport arrival times. This is a schedule approximation. It uses direct legs and constant ground speed, defaults to the request time and 120 kt when optional inputs are absent, and keeps conditional changes separate from prevailing periods. The main planner does not require timing inputs.

### Ask Aero

When enabled, the API adds a signed token carrying the briefing's original serialized bytes. The browser returns the opaque token on follow-ups. The server verifies the signature before using its contents, avoiding another weather fetch on the normal dashboard path and keeping each chat tied to the original snapshot. The token authenticates the contents and does not encrypt them. It is excluded from the JSON download. The application requires no database or shared conversation state.

The Gemini prompt uses up to 40 prioritized reports, selected TAF periods, waypoint distances, source status, and up to six recent turns. Model failures or incomplete responses produce a short deterministic summary when findings exist. Empty snapshots receive a plain no-reports response. Missing API credentials disable the explanation endpoint while leaving briefing and demo available.

## 7. Verification and deployment

| Check | Evidence |
| --- | --- |
| Backend tests | 47 passed in the documentation review run. Tests cover request validation, provider failures, METAR boundaries, corridor checks, TAF timing, partial coverage, and explanation fallback. |
| Core coverage | 97.28% combined statement and branch coverage for `weather.py` and `geometry.py`, measured with branch-aware coverage enabled. The gate is 90% for those two modules. |
| Frontend component tests | 11 passed in the documentation review run. Tests cover route selection, autocomplete, sources and navigation, errors, and chat history. |
| Browser checks | Playwright scenarios cover the desktop demo, mobile navigation, and map marker alignment. The phone sidebar fix was verified at a 390 px viewport. |

GitHub Actions runs backend coverage, frontend tests, the production build, and Chromium scenarios. The repository's `vercel.json` maps Vite at `/` and FastAPI at `/api/*`. Deployment uses the repository root with the frontend and backend defined as separate services. Keep the optional `GEMINI_API_KEY` server-side. For a deployment smoke check, load the health and demo endpoints, build a live route, inspect source availability, and try mobile navigation and Ask Aero when enabled. [Vercel Services documentation](https://vercel.com/docs/services)

## 8. Limitations and next steps

Aerolytics is a portfolio demonstration for reviewing evidence. Its severity labels are application rules. Use official briefings and procedures for flight decisions. TAFs describe terminal conditions, station observations leave coverage gaps between airports, and provider coverage can vary. PIREPs primarily cover the United States and North Atlantic. SIGMET matching is horizontal, and 10 NM sampling makes the polygon check approximate near a corridor boundary. The current implementation does not match SIGMETs against a flight altitude or time at position. [Aviation Weather Center product coverage](https://aviationweather.gov/data/api/#schema)

Potential extensions are authorized NOTAM ingestion with source and validity tracking, flight plan import with airway and altitude information, and operational telemetry or shared rate limits for a higher-traffic public deployment. Each would need explicit source, behavior, and testing requirements before it expands the current scope.
