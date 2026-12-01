import { lazy, Suspense, useState } from "react";
import {
  Plane,
  Layers,
  Radio,
  FileText,
  PanelLeftClose,
  PanelLeftOpen,
  ArrowRight,
  Download,
  Search,
  MessageCircle,
  X,
  Send,
  Expand,
  Minimize2,
  Satellite,
  MapPinned,
  AlertCircle,
  ExternalLink,
  Sparkles,
} from "lucide-react";
const RouteMap = lazy(() => import("./RouteMap.jsx"));
const PRODUCTS = ["METAR", "TAF", "PIREP", "SIGMET"];
const REPO = "https://github.com/milantony05/aerolytics";
const demoRoute = "KSFO KSBA KLAX";
const utc = (value) =>
  value
    ? new Date(value).toLocaleString("en-GB", {
        timeZone: "UTC",
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }) + " UTC"
    : "—";
const label = (status) =>
  ({
    available: "Available",
    empty: "No reports",
    partial: "Partial coverage",
    unavailable: "Source unavailable",
  })[status] || "Not requested";

async function readResponse(response, fallback) {
  if (
    response.headers?.get?.("content-type")?.includes("application/json") ===
    false
  )
    throw new Error(fallback);
  let body;
  try {
    body = await response.json();
  } catch {
    throw new Error(fallback);
  }
  if (!response.ok)
    throw new Error(typeof body.detail === "string" ? body.detail : fallback);
  return body;
}

function Notes() {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const index = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1;
  return (
    <div className="notes-card">
      <div className="section-kicker">YOUR WORKSPACE</div>
      <h2>NOTAM notes</h2>
      <p>
        Paste a notice to keep it beside the briefing. This text stays in this
        browser tab and is not validated or sent to Gemini.
      </p>
      <label htmlFor="notams">Paste NOTAM text</label>
      <textarea
        id="notams"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows="8"
        placeholder="Paste the original notice here…"
        maxLength={20000}
      />
      <label htmlFor="notam-search">Search your notes</label>
      <div className="search-control">
        <Search size={16} />
        <input
          id="notam-search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Runway, identifier, or phrase"
        />
      </div>
      {text && (
        <pre className="notam-paper">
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
      )}
      {query && index < 0 && text && <p>No matching text.</p>}
      <span className="small-note">User supplied · not validated</span>
    </div>
  );
}

export default function App() {
  const [view, setView] = useState("plan");
  const [expanded, setExpanded] = useState(false);
  const [route, setRoute] = useState(demoRoute);
  const [products, setProducts] = useState(PRODUCTS);
  const [departure, setDeparture] = useState(() =>
    new Date().toISOString().slice(0, 16),
  );
  const [speed, setSpeed] = useState("120");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const [productFilter, setProductFilter] = useState("All");
  const [mapExpanded, setMapExpanded] = useState(false);
  const [satellite, setSatellite] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState([]);
  const [asking, setAsking] = useState(false);
  const requestBody = () => ({
    route: route
      .trim()
      .toUpperCase()
      .split(/[\s,]+/),
    products,
    departure_at: new Date(`${departure}Z`).toISOString(),
    ground_speed_kt: Number(speed),
  });
  async function load(isDemo = false) {
    setLoading(true);
    setError("");
    setData(null);
    setSelected(null);
    setMessages([]);
    try {
      const response = await fetch(
        isDemo ? "/api/demo" : "/api/briefings",
        isDemo
          ? undefined
          : {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(requestBody()),
            },
      );
      const result = await readResponse(
        response,
        response.status >= 500
          ? "The server could not build the briefing. Try again or load the demo."
          : "Check the airports, UTC departure time, speed, and products.",
      );
      setData(result);
      setSelected(result.reports?.[0] || null);
      setView("plan");
      if (isDemo) {
        setRoute(result.route.join(" "));
        setSpeed(String(result.ground_speed_kt || 120));
        setDeparture(result.departure_at.slice(0, 16));
        setProducts(Object.keys(result.products));
      }
    } catch (cause) {
      setError(cause.message);
    } finally {
      setLoading(false);
    }
  }
  async function ask(preset) {
    const text = (preset || question).trim();
    if (!text || !data || data.mode === "demo") return;
    setMessages((old) => [...old, { role: "you", text }]);
    setQuestion("");
    setAsking(true);
    try {
      const response = await fetch("/api/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          route: data.route,
          products: Object.keys(data.products),
          departure_at: data.departure_at,
          ground_speed_kt: data.ground_speed_kt,
          question: text,
          history: messages.slice(-6),
        }),
      });
      const answer = await readResponse(
        response,
        "The assistant is unavailable right now.",
      );
      setMessages((old) => [...old, { role: "assistant", text: answer.text }]);
    } catch (cause) {
      setMessages((old) => [
        ...old,
        { role: "assistant", text: cause.message },
      ]);
    } finally {
      setAsking(false);
    }
  }
  function download() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "aerolytics-briefing.json";
    a.click();
    URL.revokeObjectURL(url);
  }
  const arrival = data?.flight?.at(-1);
  const filtered =
    data?.reports?.filter(
      (r) => productFilter === "All" || r.product === productFilter,
    ) || [];
  const nav = [
    ["plan", MapPinned, "Plan view"],
    ["reports", Layers, "Reports view"],
    ["sources", Radio, "Sources view"],
    ["notes", FileText, "Notes view"],
  ];
  return (
    <div className={`shell ${expanded ? "nav-expanded" : ""}`}>
      <aside className="side-nav" aria-label="Main navigation">
        <div className="nav-brand">
          <span className="brand-mark">
            <Plane size={22} />
          </span>
          {expanded && <strong>Aerolytics</strong>}
        </div>
        <button
          className="nav-toggle"
          title={expanded ? "Collapse menu" : "Expand menu"}
          aria-label={expanded ? "Collapse menu" : "Expand menu"}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? (
            <PanelLeftClose size={20} />
          ) : (
            <PanelLeftOpen size={20} />
          )}
        </button>
        <div className="nav-items">
          {nav.map(([key, Icon, name]) => (
            <button
              key={key}
              aria-label={name}
              title={name}
              className={view === key ? "active" : ""}
              onClick={() => setView(key)}
            >
              <Icon size={20} />
              {expanded && <span>{name.replace(" view", "")}</span>}
            </button>
          ))}
        </div>
        <div className="nav-bottom">{expanded ? "FLIGHT WEATHER" : "AW"}</div>
      </aside>
      <div className="surface">
        <header className="header">
          <div>
            <span className="header-logo">AEROLYTICS</span>
            <span className="header-divider" />
            <span className="header-sub">WEATHER INTELLIGENCE</span>
          </div>
          <div className="header-right">
            <span className="live-dot" />{" "}
            {data?.mode === "demo"
              ? "SAMPLE BRIEFING"
              : data
                ? "LIVE BRIEFING"
                : "READY TO PLAN"}
          </div>
        </header>
        <main className={`page page-${view}`}>
          {view === "plan" && (
            <div className="landing">
              <div className="hero-line">
                <div>
                  <div className="section-kicker">
                    A CLEARER VIEW OF THE SKIES <span className="kicker-line" />
                  </div>
                  <h1>
                    Know the route.
                    <br />
                    <em>Read the weather.</em>
                  </h1>
                  <p>
                    Build a weather briefing from airport reports, then see what
                    the forecast says near your estimated arrival.
                  </p>
                </div>
                <div className="hero-stat">
                  <span>FLIGHT BRIEFING / 01</span>
                  <strong>{data ? `${data.distance_nm} NM` : "50 NM"}</strong>
                  <small>{data ? "route distance" : "weather corridor"}</small>
                </div>
              </div>
              <div className="landing-grid">
                <section className="planner card">
                  <div className="card-top">
                    <div>
                      <span className="section-kicker">01 / YOUR FLIGHT</span>
                      <h2>Plan a route</h2>
                    </div>
                    <Plane size={22} />
                  </div>
                  <label htmlFor="route">
                    Route airports{" "}
                    <span title="Enter 2 to 10 ICAO airport codes in flight order, separated by spaces.">
                      ⓘ
                    </span>
                  </label>
                  <input
                    id="route"
                    aria-label="Route airports"
                    className="route-input"
                    value={route}
                    onChange={(e) => setRoute(e.target.value.toUpperCase())}
                    placeholder="KSFO KSBA KLAX"
                    spellCheck={false}
                  />
                  <small>2–10 ICAO codes · in flight order</small>
                  <div className="two-fields">
                    <div>
                      <label htmlFor="departure">Departure time (UTC)</label>
                      <input
                        id="departure"
                        type="datetime-local"
                        value={departure}
                        onChange={(e) => setDeparture(e.target.value)}
                      />
                    </div>
                    <div>
                      <label htmlFor="speed">Ground speed in knots</label>
                      <input
                        id="speed"
                        type="number"
                        min="60"
                        max="600"
                        value={speed}
                        onChange={(e) => setSpeed(e.target.value)}
                      />
                    </div>
                  </div>
                  <p className="assumption">
                    ETA assumes direct legs and a constant ground speed. Set
                    your own speed and departure time.
                  </p>
                  <fieldset>
                    <legend>
                      Weather reports{" "}
                      <span title="METAR: current observations. TAF: airport forecasts. PIREP: pilot reports. SIGMET: significant weather alerts.">
                        ⓘ
                      </span>
                    </legend>
                    <div className="product-chips">
                      {PRODUCTS.map((p) => (
                        <label
                          key={p}
                          className={products.includes(p) ? "on" : ""}
                          title={
                            {
                              METAR: "Current airport observations",
                              TAF: "Airport forecasts near your arrival time",
                              PIREP: "Pilot reports near the route",
                              SIGMET: "Active significant weather alerts",
                            }[p]
                          }
                        >
                          <input
                            type="checkbox"
                            checked={products.includes(p)}
                            onChange={() =>
                              setProducts((old) =>
                                old.includes(p)
                                  ? old.filter((x) => x !== p)
                                  : [...old, p],
                              )
                            }
                          />
                          {p}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <div className="planner-actions">
                    <button
                      className="primary-action"
                      onClick={() => load(false)}
                      disabled={loading || !products.length}
                    >
                      {loading ? "Building briefing…" : "Build briefing"}
                      <ArrowRight size={18} />
                    </button>
                    <button
                      className="sample-action"
                      onClick={() => load(true)}
                      disabled={loading}
                      title="Load an offline sample route and synthetic weather"
                    >
                      Load demo
                    </button>
                  </div>
                  {error && (
                    <div role="alert" className="form-error">
                      <AlertCircle size={18} />
                      {error}
                    </div>
                  )}
                </section>
                <section
                  className={`map-card ${mapExpanded ? "map-expanded" : ""}`}
                >
                  <div className="map-card-head">
                    <div>
                      <span className="section-kicker">
                        02 / ROUTE AT A GLANCE
                      </span>
                      <h2>
                        {data
                          ? data.route.join("  →  ")
                          : "Your flight, in context"}
                      </h2>
                    </div>
                    <div className="map-actions">
                      <span
                        className={`data-tag ${data?.mode === "demo" ? "sample" : ""}`}
                      >
                        {data?.mode === "demo"
                          ? "DEMO DATA"
                          : data
                            ? "LIVE SOURCES"
                            : "AWAITING BRIEFING"}
                      </span>
                      <button
                        title={
                          satellite
                            ? "Switch to street map"
                            : "Switch to satellite imagery"
                        }
                        aria-label={
                          satellite
                            ? "Switch to street map"
                            : "Switch to satellite imagery"
                        }
                        onClick={() => setSatellite(!satellite)}
                      >
                        <Satellite size={18} />
                      </button>
                      <button
                        title={
                          mapExpanded
                            ? "Close expanded map"
                            : "Expand route map"
                        }
                        aria-label={
                          mapExpanded
                            ? "Close expanded map"
                            : "Expand route map"
                        }
                        onClick={() => setMapExpanded(!mapExpanded)}
                      >
                        {mapExpanded ? (
                          <Minimize2 size={18} />
                        ) : (
                          <Expand size={18} />
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="map-stage">
                    <Suspense
                      fallback={
                        <div className="map-fallback">Loading map…</div>
                      }
                    >
                      <RouteMap
                        data={data}
                        onSelect={(r) => {
                          setSelected(r);
                          setView("reports");
                        }}
                        satellite={satellite}
                      />
                    </Suspense>
                    {!data && (
                      <div className="map-overlay">
                        <div className="map-overlay-icon">
                          <Plane size={31} />
                        </div>
                        <h3>A journey begins here.</h3>
                        <p>
                          Enter your airports or load a sample to see your route
                          unfold.
                        </p>
                      </div>
                    )}
                  </div>
                  <div className="map-caption">
                    <span>
                      <span className="route-key" /> Route corridor · 50 NM
                    </span>
                    <span>
                      {data
                        ? `${data.distance_nm} NM · ${utc(data.generated_at)}`
                        : "Select a route to begin"}
                    </span>
                  </div>
                </section>
              </div>
              <div className="arrival-ribbon">
                <div className="ribbon-intro">
                  <span className="section-kicker">03 / ARRIVAL OUTLOOK</span>
                  <strong>
                    {data ? "At each airport" : "The next part of the story"}
                  </strong>
                  <small>
                    {data
                      ? "Estimated times · published TAF periods"
                      : "Your route summary will appear here"}
                  </small>
                </div>
                {data?.flight?.map((stop, i) => (
                  <div
                    className="arrival-stop"
                    key={`${stop.icao}-${i}`}
                    title={
                      stop.forecast
                        ? `${stop.forecast_status}. Weather code: ${stop.forecast.weather || "none reported"}. Ceiling: ${stop.forecast.ceiling_ft ?? "unknown"} ft. Source report: ${stop.forecast.report_id}`
                        : stop.forecast_status
                    }
                  >
                    <span>
                      {i === 0
                        ? "DEPARTURE"
                        : i === data.flight.length - 1
                          ? "DESTINATION"
                          : "WAYPOINT"}
                    </span>
                    <strong>{stop.icao}</strong>
                    <small>{utc(stop.eta)}</small>
                    <em>
                      {stop.forecast
                        ? `${stop.forecast.visibility_sm ?? "—"} SM visibility · ${stop.forecast.wind_kt ?? "—"} kt wind`
                        : "Forecast unavailable"}
                    </em>
                  </div>
                ))}
              </div>
            </div>
          )}
          {view === "reports" && (
            <div className="subpage">
              <div className="subpage-head">
                <div>
                  <span className="section-kicker">
                    EVIDENCE / WEATHER REPORTS
                  </span>
                  <h1>Prioritized findings</h1>
                  <p>
                    See the original report and the reason behind each category.
                  </p>
                </div>
                <button
                  className="outline-button"
                  title="Download the full briefing as a JSON file"
                  aria-label="Download briefing as JSON"
                  onClick={download}
                  disabled={!data}
                >
                  <Download size={17} /> Download JSON
                </button>
              </div>
              <div className="report-layout">
                <section className="card report-list">
                  <div className="filter-tabs">
                    {["All", ...PRODUCTS].map((p) => (
                      <button
                        key={p}
                        className={productFilter === p ? "active" : ""}
                        onClick={() => setProductFilter(p)}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                  {!data ? (
                    <div className="empty-content">
                      Build a route briefing to see reports.
                    </div>
                  ) : filtered.length ? (
                    filtered.map((r) => (
                      <button
                        className={`report-item ${selected?.id === r.id ? "selected" : ""}`}
                        key={r.id}
                        onClick={() => setSelected(r)}
                      >
                        <span
                          className={`severity-dot ${r.category.toLowerCase()}`}
                        />
                        <span>
                          <strong>{r.station}</strong>
                          <small>
                            {r.product} · {r.reasons?.[0] || "Review report"}
                          </small>
                        </span>
                        <em>{r.category}</em>
                      </button>
                    ))
                  ) : (
                    <div className="empty-content">
                      No reports in this view. Check source availability.
                    </div>
                  )}
                </section>
                <section className="card report-detail">
                  <span className="section-kicker">SOURCE EVIDENCE</span>
                  <h2>
                    {selected
                      ? `${selected.station} · ${selected.product}`
                      : "Choose a report"}
                  </h2>
                  {selected ? (
                    <>
                      <span
                        className={`severity-badge ${selected.category.toLowerCase()}`}
                      >
                        {selected.category}
                      </span>
                      <p>{selected.reasons?.join(" · ")}</p>
                      <div className="detail-grid">
                        {[
                          ["Observed", utc(selected.observed_at)],
                          ["Freshness", selected.freshness],
                          ["Source", selected.source],
                        ].map(([k, v]) => (
                          <div key={k}>
                            <small>{k}</small>
                            <strong>{v}</strong>
                          </div>
                        ))}
                      </div>
                      <h3>Original report</h3>
                      <pre>{selected.raw || "Source text unavailable"}</pre>
                    </>
                  ) : (
                    <p>Select a finding on the left to inspect its evidence.</p>
                  )}
                </section>
              </div>
            </div>
          )}
          {view === "sources" && (
            <div className="subpage">
              <div className="subpage-head">
                <div>
                  <span className="section-kicker">DATA / PROVENANCE</span>
                  <h1>Source availability</h1>
                  <p>
                    Missing coverage is shown explicitly. It never means clear
                    conditions.
                  </p>
                </div>
              </div>
              <div className="source-grid">
                {PRODUCTS.map((p) => (
                  <div className="card source-card" key={p}>
                    <div className="source-icon">
                      <Radio size={19} />
                    </div>
                    <span>{p}</span>
                    <strong>{label(data?.products?.[p]?.status)}</strong>
                    <small>
                      {data?.products?.[p]?.coverage ||
                        "Build a briefing to check coverage"}
                    </small>
                  </div>
                ))}
              </div>
              <div className="source-note">
                <AlertCircle size={18} />
                TAFs describe conditions near an airport, not weather along the
                full route. ETAs use your speed and departure time; actual
                arrival may differ. PIREPs primarily cover the US and North
                Atlantic.
              </div>
            </div>
          )}
          {view === "notes" && (
            <div className="subpage">
              <div className="subpage-head">
                <div>
                  <span className="section-kicker">WORKSPACE / NOTES</span>
                  <h1>Keep the context together.</h1>
                  <p>
                    Your own NOTAM text, available for quick reference alongside
                    the weather.
                  </p>
                </div>
              </div>
              <Notes />
            </div>
          )}
          <footer className="footer">
            AEROLYTICS{" "}
            <span>
              Weather briefing · Current snapshot and airport forecasts
            </span>
            <a href={REPO} target="_blank" rel="noreferrer">
              GitHub repository <ExternalLink size={14} />
            </a>
          </footer>
        </main>
      </div>
      <div className="chat-anchor">
        {chatOpen && (
          <section className="chat-panel" aria-label="Weather assistant">
            <div className="chat-head">
              <div className="chat-avatar">
                <Sparkles size={18} />
              </div>
              <div>
                <strong>Ask Aerolytics</strong>
                <small>Route and forecast assistant</small>
              </div>
              <button
                aria-label="Close weather assistant"
                title="Close assistant"
                onClick={() => setChatOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="chat-messages">
              <div className="chat-welcome">
                <strong>What would you like to know?</strong>
                <p>
                  Ask about a report, your ETA, or the TAF period near arrival.
                  Answers cite the briefing evidence.
                </p>
              </div>
              {data?.mode === "live" && messages.length === 0 && (
                <div className="chat-suggestions">
                  {[
                    "When do we reach the destination?",
                    "What does the destination TAF say at arrival?",
                    "Which reports need attention?",
                  ].map((prompt) => (
                    <button
                      key={prompt}
                      onClick={() => ask(prompt)}
                      disabled={asking}
                    >
                      {prompt} <ArrowRight size={13} />
                    </button>
                  ))}
                </div>
              )}
              {messages.map((m, i) => (
                <div className={`chat-bubble ${m.role}`} key={i}>
                  {m.text}
                </div>
              ))}
              {asking && (
                <div className="chat-bubble assistant">
                  Reading the briefing…
                </div>
              )}
            </div>
            <div className="chat-compose">
              <label htmlFor="chat-question">
                Ask a question about your route
              </label>
              <div>
                <input
                  id="chat-question"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") ask();
                  }}
                  placeholder={
                    data?.mode === "live"
                      ? "Weather at the destination on arrival?"
                      : "Build a live briefing first"
                  }
                  disabled={data?.mode !== "live"}
                  maxLength={300}
                />
                <button
                  aria-label="Send question"
                  title="Send your question to Gemini with the sourced briefing"
                  onClick={() => ask()}
                  disabled={asking || !question.trim() || data?.mode !== "live"}
                >
                  <Send size={17} />
                </button>
              </div>
              <small>
                {data?.mode === "demo"
                  ? "Demo data is synthetic. Build a live briefing to ask questions."
                  : data
                    ? "Estimated arrivals use your flight settings."
                    : "Build a live briefing to enable the assistant."}
              </small>
            </div>
          </section>
        )}
        <button
          className="chat-launch"
          aria-label={
            chatOpen ? "Close weather assistant" : "Open weather assistant"
          }
          title={
            chatOpen
              ? "Close weather assistant"
              : "Open the Gemini weather assistant"
          }
          onClick={() => setChatOpen(!chatOpen)}
        >
          {chatOpen ? <X size={22} /> : <MessageCircle size={23} />}
          <span>{chatOpen ? "Close" : "Ask Gemini"}</span>
        </button>
      </div>
    </div>
  );
}
