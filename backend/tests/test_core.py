from datetime import datetime, timezone
import pytest
from aerolytics.weather import decode_metar, classify
from aerolytics.geometry import (
    distance_nm,
    near_route,
    route_points,
    polygon_hits_route,
)

NOW = datetime(2026, 11, 30, 12, tzinfo=timezone.utc)


@pytest.mark.parametrize(
    "raw,visibility",
    [
        ("METAR KSFO 301153Z AUTO VRB02KT 3SM BR CLR 15/12 A3012", 3),
        ("SPECI KCVG 301153Z 28024G36KT 3/4SM +TSRA BKN008 OVC020CB 28/23 A3000", 0.75),
        ("VOCB 301153Z 24006KT 5000 HZ FEW015 30/16 Q1011", 5000 / 1609.344),
        ("KRIC 301153Z 00000KT 1 1/2SM CLR 06/M02 A2980", 1.5),
        ("KRIC 301153Z 00000KT M1/4SM VV002 06/M02 A2980", 0.25),
    ],
)
def test_metar_formats(raw, visibility):
    observation = decode_metar(raw, NOW)
    assert observation["visibility_sm"] == pytest.approx(visibility)
    assert observation["station"] != "SPECI"


@pytest.mark.parametrize(
    "wind,visibility,wx,expected",
    [
        (0, 10, "", "Clear"),
        (15, 10, "", "Significant"),
        (25, 10, "", "Severe"),
        (0, 3, "", "Significant"),
        (0, 2.9, "", "Severe"),
        (0, 10, "TS", "Severe"),
        (None, 10, "", "Unknown"),
        (0, None, "", "Unknown"),
    ],
)
def test_severity_boundaries(wind, visibility, wx, expected):
    assert (
        classify({"wind_kt": wind, "visibility_sm": visibility, "weather": wx})[
            "category"
        ]
        == expected
    )


def test_gust_ceiling_and_missing_data():
    assert (
        classify({"wind_kt": 10, "gust_kt": 35, "visibility_sm": 10})["category"]
        == "Severe"
    )
    assert (
        classify({"wind_kt": 0, "visibility_sm": 10, "ceiling_ft": 400})["category"]
        == "Severe"
    )
    assert decode_metar("", NOW)["category"] == "Unknown"
    assert (
        decode_metar("KRIC 291153Z 00000KT 10SM CLR 06/M02 A2980", NOW)["freshness"]
        == "stale"
    )


def test_corridor_crosses_date_line_and_ignores_distant_points():
    route = [(0, 179), (0, -179)]
    assert distance_nm(*route) == pytest.approx(120.08, abs=0.2)
    assert near_route((0.2, 180), route)
    assert not near_route((5, 180), route)
    assert len(route_points(route)) > 2
    assert polygon_hits_route(
        [(1, 179.5), (-1, 179.5), (-1, -179.5), (1, -179.5)], route
    )


def test_zero_length_and_enclosing_polygon():
    assert near_route((0, 0), [(0, 0), (0, 0)])
    assert polygon_hits_route([(-5, -5), (-5, 5), (5, 5), (5, -5)], [(0, 0), (0, 1)])


def test_provider_uses_published_contract():
    import httpx
    from aerolytics.provider import WeatherProvider

    def reply(request):
        assert request.url.path == "/api/data/metar"
        assert request.url.params["format"] == "json"
        return httpx.Response(204)

    with httpx.Client(transport=httpx.MockTransport(reply)) as client:
        WeatherProvider(client).fetch("metar", {"ids": "KSFO"})
