from datetime import UTC, datetime

import httpx
import pytest
from aerolytics.app import app
from aerolytics.briefing import (
    build_briefing,
    coordinates,
    normalize,
    query_boxes,
    timestamp,
)
from aerolytics.geometry import near_route, polygon_hits_route
from aerolytics.provider import SourceResult
from aerolytics.weather import classify, decode_metar
from fastapi.testclient import TestClient
from test_briefing import NOW, FakeProvider


def test_month_rollover():
    value = decode_metar(
        "KRIC 312353Z 00000KT 10SM CLR 06/M02 A2980",
        datetime(2026, 11, 1, 0, 30, tzinfo=UTC),
    )
    assert value["observed_at"].startswith("2026-10-31")


def test_polygon_far_away_and_invalid_polygon():
    assert not polygon_hits_route([], [(0, 0), (0, 1)])
    assert not polygon_hits_route([(10, 10), (10, 11), (11, 11)], [(0, 0), (0, 1)])
    assert not near_route((0, 10), [(0, 0), (0, 1)])


@pytest.mark.parametrize("raw", ["", "garbage", "METAR KSFO NIL"])
def test_invalid_metars_remain_unknown(raw):
    assert decode_metar(raw, NOW)["category"] == "Unknown"


def test_cloud_and_precipitation_thresholds():
    assert (
        classify({"wind_kt": 0, "visibility_sm": 10, "ceiling_ft": 500})["category"]
        == "Significant"
    )
    assert (
        classify({"wind_kt": 0, "visibility_sm": 10, "weather": "-RA"})["category"]
        == "Significant"
    )


def test_coordinate_and_time_validation():
    assert coordinates({"lat": 0, "lon": 0}) == (0, 0)
    for value in ({}, {"lat": 91, "lon": 0}, {"lat": "0", "lon": 0}):
        assert coordinates(value) is None
    assert timestamp("bad") is None
    assert timestamp(None) is None
    assert timestamp("2026-11-30T12:00:00Z") == NOW
    for route in ([(0, 179), (0, -179)], [(0, -179), (0, 179)], [(89, 0), (89, 180)]):
        for box in query_boxes(route):
            south, west, north, east = map(float, box.split(","))
            assert -90 <= south <= north <= 90 and -180 <= west <= east <= 180


def test_pirep_urgency_and_taf_validity():
    assert (
        normalize(
            "PIREP", {"pirepType": "Urgent PIREP", "obsTime": NOW.timestamp()}, NOW
        )["category"]
        == "Severe"
    )
    assert normalize("PIREP", {"rawOb": "routine"}, NOW)["freshness"] == "stale"
    assert (
        normalize(
            "TAF",
            {
                "validTimeFrom": NOW.timestamp() - 60,
                "validTimeTo": NOW.timestamp() + 60,
            },
            NOW,
        )["freshness"]
        == "current"
    )


def test_valid_sigmet_is_filtered_to_route_and_expired_is_excluded():
    class Sigmets(FakeProvider):
        def fetch(self, product, params):
            if product != "sigmet":
                return super().fetch(product, params)
            base = {
                "validTimeFrom": NOW.timestamp() - 60,
                "validTimeTo": NOW.timestamp() + 60,
                "coords": [
                    {"lat": 37, "lon": -123},
                    {"lat": 37, "lon": -121},
                    {"lat": 39, "lon": -121},
                    {"lat": 39, "lon": -123},
                ],
                "rawSigmet": "ACTIVE",
            }
            return SourceResult(
                "available",
                [
                    base,
                    {
                        **base,
                        "validTimeTo": NOW.timestamp() - 1,
                        "rawSigmet": "EXPIRED",
                    },
                ],
            )

    result = build_briefing(["KSFO", "KLAX"], ["SIGMET"], Sigmets(), NOW)
    assert len(result["reports"]) == 1
    assert result["reports"][0]["raw"] == "ACTIVE"


def test_live_sigmet_multipolygons_do_not_crash_briefing():
    class MultiPolygon(FakeProvider):
        def fetch(self, product, params):
            if product != "sigmet":
                return super().fetch(product, params)
            return SourceResult(
                "available",
                [
                    {
                        "validTimeFrom": NOW.timestamp() - 60,
                        "validTimeTo": NOW.timestamp() + 60,
                        "geom": "AREAS",
                        "coords": [
                            [
                                {"lat": 0, "lon": 0},
                                {"lat": 0, "lon": 1},
                                {"lat": 1, "lon": 0},
                            ],
                            [
                                {"lat": 37, "lon": -123},
                                {"lat": 37, "lon": -121},
                                {"lat": 39, "lon": -121},
                                {"lat": 39, "lon": -123},
                            ],
                        ],
                        "rawSigmet": "MULTI",
                    },
                    {
                        "validTimeFrom": NOW.timestamp() - 60,
                        "validTimeTo": NOW.timestamp() + 60,
                        "geom": "AREAS",
                        "coords": None,
                        "rawSigmet": "INVALID",
                    },
                ],
            )

    result = build_briefing(["KSFO", "KLAX"], ["SIGMET"], MultiPolygon(), NOW)
    assert [report["raw"] for report in result["reports"]] == ["MULTI"]
    assert result["products"]["SIGMET"]["status"] == "partial"
    assert result["products"]["SIGMET"]["unlocated_reports"] == 1


def test_ai_provider_failure_and_success_do_not_edit_classification(monkeypatch):
    import aerolytics.app as module
    from aerolytics.demo import demo_briefing

    monkeypatch.setenv("GEMINI_API_KEY", "test")
    evidence = demo_briefing()
    monkeypatch.setattr(module, "briefing", lambda request: evidence)
    original = [r["category"] for r in evidence["reports"]]

    class Client:
        prompt = ""
        config = None

        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            pass

        def post(self, *args, **kwargs):
            Client.prompt = kwargs["json"]["contents"][0]["parts"][0]["text"]
            Client.config = kwargs["json"]["generationConfig"]
            return httpx.Response(
                200,
                json={
                    "candidates": [
                        {"content": {"parts": [{"text": "Sourced explanation"}]}}
                    ]
                },
                request=httpx.Request("POST", "https://example.test"),
            )

    client = TestClient(app)
    monkeypatch.setattr(module.httpx, "Client", Client)
    response = client.post(
        "/api/explain",
        json={
            "route": ["KSFO", "KLAX"],
            "products": ["METAR"],
            "question": "What is the wind at KSFO?",
            "history": [{"role": "you", "text": "Tell me about KSFO"}],
        },
    )
    assert response.status_code == 200
    assert "What is the wind at KSFO?" in Client.prompt
    assert "wind_kt" in Client.prompt
    assert "Tell me about KSFO" in Client.prompt
    assert "Route distance (NM)" in Client.prompt
    assert "weather along the route" in Client.prompt.lower()
    assert Client.config["thinkingConfig"]["thinkingBudget"] == 0
    assert Client.config["maxOutputTokens"] >= 1000
    assert [r["category"] for r in evidence["reports"]] == original

    def truncated(*args, **kwargs):
        return httpx.Response(
            200,
            json={
                "candidates": [
                    {
                        "finishReason": "MAX_TOKENS",
                        "content": {"parts": [{"text": "At KLAX, arrival is"}]},
                    }
                ]
            },
            request=httpx.Request("POST", "https://example.test"),
        )

    monkeypatch.setattr(Client, "post", truncated)
    incomplete = client.post(
        "/api/explain", json={"route": ["KSFO", "KLAX"], "products": ["TAF"]}
    )
    assert incomplete.status_code == 200
    assert incomplete.json()["fallback"] is True
    assert "briefing shows" in incomplete.json()["text"]

    def fail(*args, **kwargs):
        raise httpx.ReadTimeout("timeout")

    monkeypatch.setattr(Client, "post", fail)
    failure = client.post(
        "/api/explain", json={"route": ["KSFO", "KLAX"], "products": ["METAR"]}
    )
    assert failure.status_code == 200
    assert failure.json()["fallback"] is True


def test_signed_snapshot_answers_without_refetching_coordinates(monkeypatch):
    import aerolytics.app as module
    from aerolytics.demo import demo_briefing

    monkeypatch.setenv("GEMINI_API_KEY", "test")
    evidence = demo_briefing()
    evidence["signature"] = module.snapshot_signature(evidence, "test")

    def no_refetch(request):
        raise AssertionError("chat must use the loaded briefing")

    monkeypatch.setattr(module, "briefing", no_refetch)

    class FailedGemini:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            pass

        def post(self, *args, **kwargs):
            raise httpx.ReadTimeout("timeout")

    monkeypatch.setattr(module.httpx, "Client", FailedGemini)
    client = TestClient(app)
    payload = {"route": evidence["route"], "products": ["METAR"], "snapshot": evidence}
    response = client.post("/api/explain", json=payload)
    assert response.status_code == 200
    assert response.json()["fallback"] is True
    evidence["distance_nm"] = 9999
    tampered = client.post("/api/explain", json=payload)
    assert tampered.status_code == 422
    evidence["reports"] = []
    evidence.pop("signature")
    evidence["signature"] = module.snapshot_signature(evidence, "test")
    empty = client.post("/api/explain", json=payload)
    assert empty.status_code == 200
    assert "no weather reports are available" in empty.json()["text"].lower()


def test_only_latest_station_observation_is_presented_as_current():
    class History(FakeProvider):
        def fetch(self, product, params):
            if product != "metar":
                return super().fetch(product, params)
            return SourceResult(
                "available",
                [
                    {
                        "icaoId": "KSFO",
                        "lat": 37.62,
                        "lon": -122.38,
                        "rawOb": "KSFO 301053Z 28030KT 2SM RA BKN004 15/12 A3012",
                    },
                    {
                        "icaoId": "KSFO",
                        "lat": 37.62,
                        "lon": -122.38,
                        "rawOb": "KSFO 301153Z 28008KT 10SM CLR 15/12 A3012",
                    },
                ],
            )

    result = build_briefing(["KSFO", "KLAX"], ["METAR"], History(), NOW)
    assert len(result["reports"]) == 1
    assert result["reports"][0]["category"] == "Clear"
