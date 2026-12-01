from datetime import datetime, timezone
from fastapi.testclient import TestClient
from aerolytics.app import app
from aerolytics.briefing import build_briefing
from aerolytics.provider import SourceResult

NOW = datetime(2026, 11, 30, 12, tzinfo=timezone.utc)


class FakeProvider:
    def fetch(self, product, parameters):
        if product == "stationinfo":
            return SourceResult(
                "available",
                [
                    {"icaoId": "KSFO", "lat": 37.62, "lon": -122.38},
                    {"icaoId": "KLAX", "lat": 33.94, "lon": -118.41},
                ],
            )
        if product == "metar":
            return SourceResult(
                "available",
                [
                    {
                        "icaoId": "KSFO",
                        "lat": 37.62,
                        "lon": -122.38,
                        "rawOb": "KSFO 301153Z 28008KT 10SM CLR 15/12 A3012",
                    }
                ]
                * 2,
            )
        return SourceResult("unavailable", error="Provider unavailable")


def test_partial_results_and_deduplication():
    result = build_briefing(["KSFO", "KLAX"], ["METAR", "TAF"], FakeProvider(), NOW)
    assert result["products"]["TAF"]["status"] == "unavailable"
    assert len(result["reports"]) == 1
    assert result["waypoints"][1]["category"] == "Unknown"
    assert result["reports"][0]["category"] == "Clear"


def test_unknown_airport_fails_without_guessed_coordinates():
    import pytest

    with pytest.raises(ValueError, match="ZZZZ"):
        build_briefing(["ZZZZ", "KLAX"], ["METAR"], FakeProvider(), NOW)


def test_api_validation_and_demo():
    client = TestClient(app)
    assert (
        client.post(
            "/api/briefings", json={"route": ["KSFO"], "products": ["METAR"]}
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/briefings", json={"route": ["KSFO", "KLAX"], "products": ["INVALID"]}
        ).status_code
        == 422
    )
    demo = client.get("/api/demo").json()
    assert demo["mode"] == "demo"
    assert demo["route"] == ["VOCI", "VOBL", "VOHS"]
    assert [stop["icao"] for stop in demo["waypoints"]] == demo["route"]
    assert all(stop["coords"] for stop in demo["waypoints"])


def test_explanation_disabled_without_key(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    assert (
        TestClient(app)
        .post("/api/explain", json={"route": ["KSFO", "KLAX"], "products": ["METAR"]})
        .status_code
        == 503
    )
