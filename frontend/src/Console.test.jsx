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
    vi.fn().mockResolvedValue({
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

test("weather briefing stays simple and assistant receives flight question", async () => {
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
  expect(
    screen.queryByLabelText("Ground speed in knots"),
  ).not.toBeInTheDocument();
  await userEvent.click(
    screen.getByRole("button", { name: /build briefing/i }),
  );
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  expect(
    JSON.parse(fetch.mock.calls[0][1].body).ground_speed_kt,
  ).toBeUndefined();
  await userEvent.click(
    screen.getByRole("button", { name: /open weather assistant/i }),
  );
  await userEvent.type(
    screen.getByLabelText("Ask a question about your route"),
    "Weather at KLAX on arrival if I depart at 10:00 UTC at 180 knots?",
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

test("a failed rebuild keeps the previous briefing available", async () => {
  render(<App />);
  await userEvent.click(screen.getByRole("button", { name: "Load demo" }));
  expect(await screen.findByText("DEMO DATA")).toBeInTheDocument();
  fetch.mockRejectedValueOnce(new Error("Connection lost"));
  const route = screen.getByRole("combobox", { name: "Route airports" });
  await userEvent.type(route, "{Enter}");
  expect(await screen.findByRole("alert")).toHaveTextContent("Connection lost");
  await userEvent.click(screen.getByRole("button", { name: "Reports view" }));
  expect(screen.getByText("KLAX RAW REPORT")).toBeInTheDocument();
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

test("help owns repository link and Aero formats emphasis", async () => {
  const live = { ...demo, mode: "live", snapshot_token: "signed" };
  fetch
    .mockResolvedValueOnce({
      ok: true,
      headers: { get: () => "application/json" },
      json: async () => live,
    })
    .mockResolvedValueOnce({
      ok: true,
      headers: { get: () => "application/json" },
      json: async () => ({ text: "**KLAX:** Rain\n* Check TAF\n" + "x".repeat(650) }),
    })
    .mockResolvedValueOnce({
      ok: true,
      headers: { get: () => "application/json" },
      json: async () => ({ text: "More detail" }),
    });
  render(<App />);
  expect(
    screen.getByRole("button", { name: "Open weather assistant" }),
  ).toHaveTextContent("Ask Aero");
  expect(
    screen.queryByRole("link", { name: /GitHub/i }),
  ).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Help view" }));
  expect(
    screen.getByRole("link", { name: /source on GitHub/i }),
  ).toHaveAttribute("href", "https://github.com/milantony05/aerolytics");
  await userEvent.click(screen.getByRole("button", { name: "Plan view" }));
  await userEvent.click(
    screen.getByRole("button", { name: /build briefing/i }),
  );
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  await userEvent.click(
    screen.getByRole("button", { name: "Open weather assistant" }),
  );
  await userEvent.click(
    screen.getByRole("button", { name: /which reports need attention/i }),
  );
  expect(await screen.findByText("KLAX:")).toHaveProperty("tagName", "STRONG");
  expect(screen.getByText(/• Check TAF/)).toBeInTheDocument();
  expect(JSON.parse(fetch.mock.calls[1][1].body).snapshot_token).toBe("signed");
  await userEvent.type(screen.getByLabelText("Ask a question about your route"), "And KLAX?");
  await userEvent.click(screen.getByRole("button", { name: "Send question" }));
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(3));
  const history = JSON.parse(fetch.mock.calls[2][1].body).history;
  expect(history.at(-1).role).toBe("assistant");
  expect(history.at(-1).text.length).toBe(500);
});
