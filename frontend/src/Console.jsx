import React, { lazy, Suspense, useRef, useState } from "react";
import {
  Plane,
  ArrowUpRight,
  ArrowRight,
  RefreshCw,
  Layers,
  FileText,
  Radar,
  ShieldCheck,
  Search,
  Sparkles,
  ChevronRight,
  Download,
  AlertCircle,
  Navigation,
  Radio,
  Clock3,
} from "lucide-react";
const RouteMap = lazy(() => import("./RouteMap.jsx"));
const PRODUCTS = ["METAR", "TAF", "PIREP", "SIGMET"];
async function readApiResponse(response, fallback) {
  const contentType = response.headers?.get?.("content-type");
  if (contentType && !contentType.includes("application/json")) {
    throw new Error(fallback);
  }
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error(fallback);
  }
  if (!response.ok) {
    throw new Error(typeof result.detail === "string" ? result.detail : fallback);
  }
  return result;
}
const time = (value) =>
  value
    ? new Date(value).toLocaleString("en-GB", {
        timeZone: "UTC",
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }) + " UTC"
    : "Time unavailable";
function Badge({ value }) {
  return <span className={`badge ${value?.toLowerCase()}`}>{value}</span>;
}

function Notams() {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [association, setAssociation] = useState("Entire route");
  const index = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1;
  return (
    <section className="panel notams">
      <div className="section-heading">
        <div>
          <span className="eyebrow">MANUAL REPORTS</span>
          <h2>NOTAM workspace</h2>
        </div>
        <FileText size={20} />
      </div>
      <p className="muted">User supplied · not validated</p>
      <label className="field-label" htmlFor="association">
        Airport or route association
      </label>
      <input
        id="association"
        value={association}
        onChange={(e) => setAssociation(e.target.value)}
        maxLength={80}
      />
      <label className="field-label" htmlFor="notams">
        Paste NOTAM text
      </label>
      <textarea
        id="notams"
        value={text}
        maxLength={20000}
        onChange={(e) => setText(e.target.value)}
        placeholder="Paste the original report here. Text stays in this browser tab."
        rows={4}
      />
      <div className="search-field">
        <Search size={16} />
        <input
          aria-label="Search NOTAMs"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find a runway, identifier, or phrase"
        />
      </div>
      {text && (
        <div className="notam-result">
          <small>{association || "Unassigned"}</small>
          <pre>
            {index < 0 ? (
              text
            ) : (
              <>
                {text.slice(0, index)}
                <mark>{text.slice(index, index + query.length)}</mark>
                {text.slice(index + query.length)}
              </>
            )}
          </pre>
          {query && index < 0 && <p>No matching text.</p>}
        </div>
      )}
    </section>
  );
}

export default function App() {
  const [route, setRoute] = useState("KSFO KSBA KLAX");
  const [products, setProducts] = useState(PRODUCTS);
  const [data, setData] = useState(null);
  const [selected, setSelected] = useState(null);
  const [filter, setFilter] = useState("All");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [explanation, setExplanation] = useState("");
  const [question, setQuestion] = useState("");
  const [explaining, setExplaining] = useState(false);
  const active = useRef(null);
  async function load(demo = false) {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setLoading(true);
    setError("");
    setExplanation("");
    setData(null);
    setSelected(null);
    const requested = {
      route: route
        .trim()
        .toUpperCase()
        .split(/[\s,]+/),
      products,
    };
    try {
      const response = await fetch(
        demo ? "/api/demo" : "/api/briefings",
        demo
          ? { signal: controller.signal }
          : {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(requested),
              signal: controller.signal,
            },
      );
      const result = await readApiResponse(
        response,
        response.status >= 500
          ? "The server could not build the briefing. Try again or load the demo."
          : "Use 2–10 distinct consecutive ICAO airports and select at least one product.",
      );
      setData(result);
      setSelected(result.reports[0] || null);
      setFilter("All");
    } catch (e) {
      if (e.name !== "AbortError") setError(e.message);
    } finally {
      if (active.current === controller) setLoading(false);
    }
  }
  async function explain(askedQuestion = "") {
    setExplaining(true);
    setExplanation("");
    try {
      const response = await fetch("/api/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          route: data.route,
          products: Object.keys(data.products),
          question: askedQuestion,
        }),
      });
      const result = await readApiResponse(
        response,
        "The explanation service is unavailable. Try again later.",
      );
      setExplanation(
        result.text + "\n\nSource snapshot: " + time(result.generated_at),
      );
    } catch (e) {
      setExplanation(e.message);
    } finally {
      setExplaining(false);
    }
  }
  function download() {
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "aerolytics-briefing.json";
    link.click();
    URL.revokeObjectURL(url);
  }
  const reports =
    data?.reports.filter((r) => filter === "All" || r.product === filter) || [];
  const severe =
    data?.reports.filter((r) => r.category === "Severe").length || 0;
  return (
    <div className="app-shell">
      <aside className="rail">
        <a className="brand-symbol" href="#main" aria-label="Aerolytics home">
          <Plane size={26} />
        </a>
        <div className="rail-line" />
        <a href="#main" className="rail-active" aria-label="Briefing">
          <Radar />
        </a>
        <a href="#reports" aria-label="Reports">
          <Layers />
        </a>
        <a href="#notes" aria-label="NOTAM workspace">
          <FileText />
        </a>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="wordmark">
            aerolytics<span>WEATHER INTELLIGENCE</span>
          </div>
          <div className="top-meta">
            <span className="status-dot" /> CURRENT SNAPSHOT{" "}
            <span className="divider" /> <span>UTC STANDARD</span>
          </div>
          <a
            className="repo-link"
            href="https://github.com/milantony05/aerolytics"
            target="_blank"
            rel="noreferrer"
          >
            Project <ArrowUpRight size={15} />
          </a>
        </header>
        <main id="main">
          <div className="page-heading">
            <div>
              <div className="breadcrumb">
                WORKSPACE <ChevronRight size={12} /> PRE-FLIGHT BRIEFING
              </div>
              <h1>Your route. A clearer picture.</h1>
              <p>
                Weather reports, route context, and the evidence behind every
                finding.
              </p>
            </div>
            <button
              className="secondary demo-button"
              onClick={() => load(true)}
              disabled={loading}
            >
              <Radar size={17} /> Load demo
            </button>
          </div>
          <div className="main-grid">
            <div className="left-column">
              <section className="panel route-builder">
                <div className="section-heading">
                  <div>
                    <span className="eyebrow">01 / FLIGHT PLAN</span>
                    <h2>Build your briefing</h2>
                  </div>
                  <Navigation size={21} />
                </div>
                <label className="field-label" htmlFor="route">
                  Route airports
                </label>
                <input
                  id="route"
                  className="route-input"
                  value={route}
                  onChange={(e) => setRoute(e.target.value.toUpperCase())}
                  maxLength={60}
                  spellCheck={false}
                />
                <p className="input-hint">
                  2–10 ICAO airports, in route order. Separate with spaces.
                </p>
                <div className="route-preview">
                  {route
                    .trim()
                    .split(/[\s,]+/)
                    .slice(0, 10)
                    .map((code, i) => (
                      <React.Fragment key={i}>
                        {i > 0 && <ArrowRight size={13} />}
                        <span>{code}</span>
                      </React.Fragment>
                    ))}
                </div>
                <fieldset>
                  <legend className="field-label">Report products</legend>
                  <div className="product-select">
                    {PRODUCTS.map((product) => (
                      <label
                        key={product}
                        className={products.includes(product) ? "checked" : ""}
                      >
                        <input
                          type="checkbox"
                          checked={products.includes(product)}
                          onChange={() =>
                            setProducts((old) =>
                              old.includes(product)
                                ? old.filter((p) => p !== product)
                                : [...old, product],
                            )
                          }
                        />
                        {product}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="corridor-note">
                  <Radar size={16} />
                  <span>
                    50 NM corridor <b>·</b> current conditions
                  </span>
                </div>
                <button
                  className="primary"
                  disabled={loading || !products.length}
                  onClick={() => load(false)}
                >
                  {loading ? (
                    <RefreshCw size={17} className="spin" />
                  ) : (
                    <Plane size={17} />
                  )}{" "}
                  {loading ? "Gathering reports…" : "Build briefing"}
                  <ArrowRight size={17} />
                </button>
                {error && (
                  <div className="error" role="alert">
                    <AlertCircle size={18} />
                    {error}
                  </div>
                )}
              </section>
              <section className="panel source-panel">
                <div className="section-heading">
                  <h2>Source availability</h2>
                  <Radio size={18} />
                </div>
                {PRODUCTS.map((product) => (
                  <div className="source-row" key={product}>
                    <span>
                      <span
                        className={`small-dot ${data?.products[product]?.status || ""}`}
                      />
                      {product}
                    </span>
                    <span className="source-state">
                      {data?.products[product]?.status || "Not requested"}
                    </span>
                  </div>
                ))}
                <p className="input-hint">
                  PIREP coverage is primarily US and North Atlantic. Missing
                  reports do not mean clear conditions.
                </p>
              </section>
              <div className="principle">
                <ShieldCheck size={21} />
                <p>
                  <strong>Evidence comes first.</strong>
                  <br />
                  Every finding links to its source report. Categories are a
                  published demonstration policy, not flight clearance.
                </p>
              </div>
            </div>
            <div className="right-column">
              <section className="map-panel">
                <div className="map-header">
                  <div>
                    <span className="eyebrow">02 / ROUTE OVERVIEW</span>
                    <h2>
                      {data ? data.route.join(" → ") : "The route in context"}
                    </h2>
                  </div>
                  <span
                    className={`mode-label ${data?.mode === "demo" ? "demo" : ""}`}
                  >
                    {data?.mode === "demo"
                      ? "DEMO DATA"
                      : data
                        ? "LIVE SOURCES"
                        : "AWAITING BRIEFING"}
                  </span>
                </div>
                <div className="map-container">
                  <Suspense
                    fallback={
                      <div className="map-placeholder">Loading map…</div>
                    }
                  >
                    <RouteMap data={data} onSelect={setSelected} />
                  </Suspense>
                  {!data && (
                    <div className="map-empty">
                      <div className="radar-icon">
                        <Radar size={32} />
                      </div>
                      <h3>A briefing built around your route</h3>
                      <p>
                        Choose your airports, or explore a sample flight
                        <br />
                        along the California coast.
                      </p>
                    </div>
                  )}
                </div>
                <div className="map-footer">
                  <span>
                    <span className="legend-line" /> Route corridor · 50 NM
                  </span>
                  <span>
                    {data ? `${data.distance_nm.toLocaleString()} NM` : "— NM"}{" "}
                    <b> / </b>{" "}
                    {data ? time(data.generated_at) : "No snapshot loaded"}
                  </span>
                </div>
              </section>
              <div className="metrics">
                <div>
                  <span>REPORTS IN CORRIDOR</span>
                  <strong>
                    {data?.reports.length ?? "—"}
                    <small> sourced reports</small>
                  </strong>
                </div>
                <div>
                  <span>SEVERE FINDINGS</span>
                  <strong className={severe ? "severe-text" : ""}>
                    {data ? severe : "—"}
                    <small> review first</small>
                  </strong>
                </div>
                <div>
                  <span>ROUTE WAYPOINTS</span>
                  <strong>
                    {data?.waypoints.length ?? "—"}
                    <small> airports</small>
                  </strong>
                </div>
              </div>
              {data && (
                <div className="airport-strip">
                  {data.waypoints.map((airport, i) => (
                    <button
                      key={`${airport.icao}-${i}`}
                      onClick={() =>
                        setSelected(
                          data.reports.find(
                            (r) => r.id === airport.report_id,
                          ) || null,
                        )
                      }
                    >
                      <span>
                        {i === 0
                          ? "DEPARTURE"
                          : i === data.waypoints.length - 1
                            ? "ARRIVAL"
                            : "WAYPOINT"}
                      </span>
                      <strong>{airport.icao}</strong>
                      <Badge value={airport.category} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div id="reports" className="report-grid">
            <section className="panel findings">
              <div className="section-heading">
                <div>
                  <span className="eyebrow">03 / REPORT REVIEW</span>
                  <h2>
                    Prioritized findings{" "}
                    <span className="count">{reports.length}</span>
                  </h2>
                </div>
                <button
                  className="icon-button"
                  aria-label="Download briefing JSON"
                  disabled={!data}
                  onClick={download}
                >
                  <Download size={19} />
                </button>
              </div>
              <div className="tabs" role="group" aria-label="Filter reports">
                {["All", ...PRODUCTS].map((product) => (
                  <button
                    key={product}
                    aria-pressed={filter === product}
                    className={filter === product ? "active" : ""}
                    onClick={() => setFilter(product)}
                  >
                    {product}
                  </button>
                ))}
              </div>
              {loading ? (
                <div className="empty-state" role="status">
                  <RefreshCw className="spin" />
                  Retrieving selected products…
                </div>
              ) : !reports.length ? (
                <div className="empty-state">
                  <Layers size={28} />
                  <h3>
                    {data
                      ? "No reports in this view"
                      : "Your reports will appear here"}
                  </h3>
                  <p>
                    {data
                      ? "Review source availability before drawing conclusions."
                      : "Build a briefing to see conditions ordered by category."}
                  </p>
                </div>
              ) : (
                <div className="report-list">
                  {reports.map((report) => (
                    <button
                      key={report.id}
                      className={`report-row ${selected?.id === report.id ? "selected" : ""}`}
                      onClick={() => setSelected(report)}
                      aria-label={`${report.product} ${report.station} ${report.category}`}
                    >
                      <span
                        className={`report-indicator ${report.category.toLowerCase()}`}
                      />
                      <div>
                        <div className="report-title">
                          <strong>{report.station}</strong>
                          <span>{report.product}</span>
                        </div>
                        <p>{report.reasons[0]}</p>
                        <small>
                          {time(report.observed_at)} · {report.freshness}
                        </small>
                      </div>
                      <Badge value={report.category} />
                      <ChevronRight size={16} />
                    </button>
                  ))}
                </div>
              )}
            </section>
            <section className="panel evidence">
              <div className="section-heading">
                <div>
                  <span className="eyebrow">SOURCE DETAIL</span>
                  <h2>
                    {selected
                      ? `${selected.station} · ${selected.product}`
                      : "Inspect the evidence"}
                  </h2>
                </div>
                <FileText size={20} />
              </div>
              {selected ? (
                <>
                  <div className="evidence-status">
                    <Badge value={selected.category} />
                    <span>{selected.freshness}</span>
                  </div>
                  <ul className="reasons">
                    {selected.reasons.map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                  {selected.product === "METAR" && (
                    <div className="observation-grid">
                      <div>
                        Wind
                        <strong>
                          {selected.wind_kt ?? "—"} <small>kt</small>
                        </strong>
                      </div>
                      <div>
                        Visibility
                        <strong>
                          {selected.visibility_sm?.toFixed(1) ?? "—"}{" "}
                          <small>SM</small>
                        </strong>
                      </div>
                      <div>
                        Ceiling
                        <strong>
                          {selected.ceiling_ft ?? "—"} <small>ft</small>
                        </strong>
                      </div>
                    </div>
                  )}
                  <span className="field-label">Original report</span>
                  <pre className="raw-report">
                    {selected.raw || "Source text unavailable"}
                  </pre>
                  <div className="provenance">
                    <ShieldCheck size={15} />
                    <span>
                      {selected.source}
                      <br />
                      {time(selected.observed_at)}
                      <br />
                      <small>Report {selected.id}</small>
                    </span>
                  </div>
                </>
              ) : (
                <div className="empty-state">
                  <FileText size={30} />
                  <p>
                    Select a finding to inspect its reasons, timestamp, and
                    original report.
                  </p>
                </div>
              )}
            </section>
          </div>
          {data && (
            <div className="coverage-note">
              <AlertCircle size={18} />
              <div>
                {data.warnings.map((w) => (
                  <p key={w}>{w}</p>
                ))}
              </div>
            </div>
          )}
          <div className="bottom-grid">
            <div id="notes">
              <Notams />
            </div>
            <section className="panel ai-panel">
              <div className="section-heading">
                <div>
                  <span className="eyebrow">OPTIONAL ASSISTANCE</span>
                  <h2>A second way to read it</h2>
                </div>
                <Sparkles size={21} />
              </div>
              <p>
                Ask for a short explanation of a fresh, sourced briefing.
                Deterministic categories remain the authority in this workspace.
              </p>
              <button
                className="secondary"
                disabled={!data || data.mode === "demo" || explaining}
                onClick={() => explain()}
              >
                <Sparkles size={16} />
                {explaining ? "Writing explanation…" : "Explain this briefing"}
              </button>
              {data?.mode === "live" && (
                <div className="ai-question">
                  <label className="field-label" htmlFor="briefing-question">
                    Question about this briefing
                  </label>
                  <input
                    id="briefing-question"
                    value={question}
                    onChange={(event) => setQuestion(event.target.value)}
                    maxLength={300}
                    placeholder="What does the report say about visibility?"
                  />
                  <button
                    className="secondary"
                    disabled={explaining || !question.trim()}
                    onClick={() => explain(question)}
                  >
                    <Sparkles size={16} /> Ask Gemini
                  </button>
                </div>
              )}
              <p className="input-hint">
                Ask about sourced weather reports in a live briefing. The server
                needs a Gemini key and re-fetches sources; its snapshot may be
                newer.
              </p>
              {explanation && (
                <div className="explanation" aria-live="polite">
                  {explanation}
                </div>
              )}
              <div className="ai-decoration">
                <span>OBSERVE</span>
                <ArrowRight size={14} />
                <span>CLASSIFY</span>
                <ArrowRight size={14} />
                <span>EXPLAIN</span>
              </div>
            </section>
          </div>
          <footer>
            <span>
              AEROLYTICS <b>/</b> SOURCE-LED WEATHER BRIEFING
            </span>
            <span>
              Portfolio demonstration · Verify official reports before
              operational use.
            </span>
          </footer>
        </main>
      </div>
    </div>
  );
}
