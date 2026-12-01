import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi, test, expect, beforeEach } from "vitest";
import App from "./Console.jsx";
vi.mock("./RouteMap.jsx", () => ({ default: () => <div>Route map</div> }));
const demo = {
  mode: "demo",
  route: ["KSFO", "KSBA", "KLAX"],
  generated_at: "2026-11-30T12:00:00Z",
  departure_at: "2026-11-30T12:00:00Z",
  ground_speed_kt: 120,
  distance_nm: 305,
  route_geometry: [],
  warnings: [],
  waypoints: [
    { icao: "KSFO", category: "Clear" },
    { icao: "KSBA", category: "Significant" },
    { icao: "KLAX", category: "Severe" },
  ],
  flight: [
    { icao: "KSFO", eta: "2026-11-30T12:00:00Z", forecast: null },
    { icao: "KSBA", eta: "2026-11-30T13:00:00Z", forecast: null },
    { icao: "KLAX", eta: "2026-11-30T14:30:00Z", forecast: null },
  ],
  products: {
    METAR: { status: "available" },
    TAF: { status: "available" },
    PIREP: { status: "empty" },
    SIGMET: { status: "empty" },
  },
  reports: [
    {
      id: "one",
      product: "METAR",
      station: "KLAX",
      category: "Severe",
      reasons: ["Thunderstorm"],
      raw: "KLAX RAW REPORT",
      freshness: "fresh",
      source: "Fixture",
    },
  ],
};
beforeEach(() =>
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue({
        ok: true,
        headers: { get: () => "application/json" },
        json: async () => demo,
      }),
  ),
);

test("demo resets route input and shows a route preview", async () => {
  render(<App />);
  await userEvent.clear(screen.getByLabelText("Route airports"));
  await userEvent.type(screen.getByLabelText("Route airports"), "KJFK KBOS");
  await userEvent.click(screen.getByRole("button", { name: /load demo/i }));
  expect(await screen.findByText("DEMO DATA")).toBeInTheDocument();
  expect(screen.getByLabelText("Route airports")).toHaveValue("KSFO KSBA KLAX");
});

test("reports and notes are separate navigable views", async () => {
  render(<App />);
  await userEvent.click(screen.getByRole("button", { name: /load demo/i }));
  await userEvent.click(screen.getByRole("button", { name: /reports view/i }));
  expect(await screen.findByText("Prioritized findings")).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: /download briefing as json/i }),
  ).toHaveAttribute("title", expect.stringMatching(/JSON/));
  await userEvent.click(screen.getByRole("button", { name: /notes view/i }));
  await userEvent.type(
    screen.getByLabelText("Paste NOTAM text"),
    "RUNWAY CLOSED",
  );
  expect(screen.getByText(/User supplied/)).toBeInTheDocument();
});

test("flight settings and assistant question reach the API", async () => {
  const live = { ...demo, mode: "live" };
  fetch
    .mockResolvedValueOnce({
      ok: true,
      headers: { get: () => "application/json" },
      json: async () => live,
    })
    .mockResolvedValueOnce({
      ok: true,
      headers: { get: () => "application/json" },
      json: async () => ({
        text: "Forecast available [taf-1]",
        generated_at: live.generated_at,
      }),
    });
  render(<App />);
  await userEvent.clear(screen.getByLabelText("Ground speed in knots"));
  await userEvent.type(screen.getByLabelText("Ground speed in knots"), "180");
  await userEvent.click(
    screen.getByRole("button", { name: /build briefing/i }),
  );
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  expect(JSON.parse(fetch.mock.calls[0][1].body).ground_speed_kt).toBe(180);
  await userEvent.click(
    screen.getByRole("button", { name: /open weather assistant/i }),
  );
  await userEvent.type(
    screen.getByLabelText("Ask a question about your route"),
    "Weather at KLAX on arrival?",
  );
  await userEvent.click(screen.getByRole("button", { name: /send question/i }));
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  expect(JSON.parse(fetch.mock.calls[1][1].body).question).toContain("KLAX");
});

test("non JSON errors are readable", async () => {
  fetch.mockResolvedValue({
    ok: false,
    status: 500,
    headers: { get: () => "text/plain" },
    text: async () => "Internal Server Error",
  });
  render(<App />);
  await userEvent.click(
    screen.getByRole("button", { name: /build briefing/i }),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent(
    /server could not build/i,
  );
});

test("menu and map controls expose their actions", async () => {
  render(<App />);
  await userEvent.click(screen.getByRole("button", { name: "Expand menu" }));
  expect(
    screen.getByRole("button", { name: "Collapse menu" }),
  ).toBeInTheDocument();
  await userEvent.click(
    screen.getByRole("button", { name: "Expand route map" }),
  );
  expect(
    screen.getByRole("button", { name: "Close expanded map" }),
  ).toBeInTheDocument();
  await userEvent.click(
    screen.getByRole("button", { name: "Switch to satellite imagery" }),
  );
  expect(
    screen.getByRole("button", { name: "Switch to street map" }),
  ).toBeInTheDocument();
});
