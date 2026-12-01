"""Estimate waypoint times from a user speed and select published TAF periods."""

from datetime import datetime, timedelta

from .geometry import distance_nm


def arrival_forecast(route, coords, reports, departure_at, ground_speed_kt):
    """Match the prevailing TAF interval at each estimated airport arrival.

    Assumes constant ground speed and direct legs. This is a schedule estimate,
    not a prediction of actual aircraft progress or weather between airports.
    """
    elapsed_nm = 0.0
    result = []
    for index, (code, point) in enumerate(zip(route, coords)):
        if index:
            elapsed_nm += distance_nm(coords[index - 1], point)
        eta = departure_at + timedelta(hours=elapsed_nm / ground_speed_kt)
        candidates = [r for r in reports if r["product"] == "TAF" and r["station"] == code]
        match = None
        conditional = []
        for report in candidates:
            for period in report.get("forecast_periods", []):
                try:
                    begin = datetime.fromisoformat(period["time_from"])
                    end = datetime.fromisoformat(period["time_to"])
                except (ValueError, TypeError, KeyError):
                    continue
                if begin <= eta < end:
                    if period.get("change") in (None, "FM"):
                        match = {**period, "report_id": report["id"]}
                    else:
                        conditional.append(period.get("change"))
        result.append({
            "icao": code,
            "eta": eta.isoformat(),
            "distance_from_departure_nm": round(elapsed_nm),
            "forecast": match,
            "forecast_status": (
                "TAF period matched; conditional changes may apply"
                if match and conditional else "TAF period matched" if match
                else "No TAF period covers this estimated time"
            ),
            "conditional_changes": conditional,
        })
    return result
