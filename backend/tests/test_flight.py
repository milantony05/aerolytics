from datetime import datetime, timezone

from aerolytics.flight import arrival_forecast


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
