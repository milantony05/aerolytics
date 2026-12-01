from datetime import datetime, timezone

from aerolytics.flight import arrival_forecast
from aerolytics.briefing import normalize
from aerolytics.app import app
from fastapi.testclient import TestClient


def test_arrival_matches_prevailing_taf_period_and_reports_assumptions():
    start = datetime(2026, 12, 1, 8, tzinfo=timezone.utc)
    route = [(0, 0), (0, 1)]
    reports = [{"product": "TAF", "station": "KBBB", "id": "taf-1", "forecast_periods": [
        {"time_from": "2026-12-01T08:00:00+00:00", "time_to": "2026-12-01T10:00:00+00:00", "change": None, "wind_kt": 8, "visibility_sm": 6, "weather": ""},
        {"time_from": "2026-12-01T10:00:00+00:00", "time_to": "2026-12-01T12:00:00+00:00", "change": "FM", "wind_kt": 16, "visibility_sm": 3, "weather": "RA"},
    ]}]
    result = arrival_forecast(["KAAA", "KBBB"], route, reports, start, 30)
    assert result[1]["eta"].startswith("2026-12-01T10:00")
    assert result[1]["forecast"]["wind_kt"] == 16
    assert result[1]["forecast"]["report_id"] == "taf-1"


def test_arrival_outside_taf_window_is_unknown():
    start = datetime(2026, 12, 1, 8, tzinfo=timezone.utc)
    result = arrival_forecast(["KAAA", "KBBB"], [(0, 0), (0, 1)], [], start, 120)
    assert result[1]["forecast"] is None
    assert "No TAF" in result[1]["forecast_status"]


def test_awc_taf_periods_keep_numeric_forecast_and_conditional_change():
    now = datetime(2026, 12, 1, 8, tzinfo=timezone.utc)
    record = {"icaoId": "KSFO", "rawTAF": "TAF KSFO ...", "fcsts": [{
        "timeFrom": now.timestamp(), "timeTo": now.timestamp() + 3600,
        "fcstChange": "FM", "wspd": 13, "visib": "6+", "wxString": "-RA",
        "clouds": [{"cover": "OVC", "base": 1500}],
    }, {"timeFrom": now.timestamp(), "timeTo": now.timestamp() + 3600,
         "fcstChange": "TEMPO", "visib": "2", "clouds": []}]}
    periods = normalize("TAF", record, now)["forecast_periods"]
    assert periods[0]["visibility_sm"] == 6
    assert periods[0]["ceiling_ft"] == 1500
    assert periods[1]["change"] == "TEMPO"


def test_flight_request_validates_utc_departure_and_speed():
    client = TestClient(app)
    base = {"route": ["KSFO", "KLAX"], "products": ["TAF"]}
    for update in ({"departure_at": "2026-12-01T08:00:00"}, {"ground_speed_kt": 0}):
        assert client.post("/api/briefings", json={**base, **update}).status_code == 422
