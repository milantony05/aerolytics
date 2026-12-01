"""Deterministic METAR normalization and documented demonstration severity policy."""

from datetime import datetime, timedelta, timezone
from metar import Metar
import re


def classify(observation: dict) -> dict:
    """Use the highest matched hazard; missing required values stay Unknown."""
    wind = observation.get("wind_kt")
    visibility = observation.get("visibility_sm")
    gust = observation.get("gust_kt") or 0
    ceiling = observation.get("ceiling_ft")
    weather = observation.get("weather", "")
    reasons = []
    severe = []
    if max(wind or 0, gust) >= 25:
        severe.append("Wind or gusts at least 25 kt")
    if visibility is not None and visibility < 3:
        severe.append("Visibility below 3 statute miles")
    if ceiling is not None and ceiling < 500:
        severe.append("Ceiling below 500 ft")
    if any(code in weather for code in ("TS", "FC", "VA", "FZ")):
        severe.append(
            "Thunderstorm, funnel cloud, ash, or freezing precipitation reported"
        )
    if max(wind or 0, gust) >= 15:
        reasons.append("Wind or gusts at least 15 kt")
    if visibility is not None and visibility < 5:
        reasons.append("Visibility below 5 statute miles")
    if ceiling is not None and ceiling < 1000:
        reasons.append("Ceiling below 1,000 ft")
    if any(code in weather for code in ("RA", "SN", "FG")):
        reasons.append("Rain, snow, or fog reported")
    if severe:
        return {"category": "Severe", "reasons": severe}
    if wind is None or visibility is None:
        return {
            "category": "Unknown",
            "reasons": ["Wind or visibility is unavailable", *reasons],
        }
    return {
        "category": "Significant" if reasons else "Clear",
        "reasons": reasons
        or ["No threshold in the published demonstration policy was exceeded"],
    }


def decode_metar(raw: str, now: datetime) -> dict:
    """Preserve raw evidence and use python-metar for coded observation syntax."""
    result = {
        "raw": raw,
        "station": None,
        "wind_kt": None,
        "gust_kt": None,
        "visibility_sm": None,
        "ceiling_ft": None,
        "temperature_c": None,
        "weather": "",
        "observed_at": None,
        "freshness": "unknown",
    }
    try:
        token = re.search(r"\b(\d{2})\d{4}Z\b", raw)
        reference = now
        if token and int(token.group(1)) > now.day + 1:
            reference = now.replace(day=1) - timedelta(days=1)
        obs = Metar.Metar(raw, month=reference.month, year=reference.year, strict=True)
        observed = obs.time.replace(tzinfo=timezone.utc)
        if observed > now + timedelta(days=1):
            previous = now.replace(day=1) - timedelta(days=1)
            obs = Metar.Metar(
                raw, month=previous.month, year=previous.year, strict=True
            )
            observed = obs.time.replace(tzinfo=timezone.utc)
        result.update(
            station=obs.station_id,
            wind_kt=obs.wind_speed.value("KT") if obs.wind_speed else None,
            gust_kt=obs.wind_gust.value("KT") if obs.wind_gust else None,
            visibility_sm=obs.vis.value("SM") if obs.vis else None,
            temperature_c=obs.temp.value("C") if obs.temp else None,
            weather=" ".join(
                "".join(part or "" for part in group) for group in obs.weather
            ),
            observed_at=observed.isoformat(),
            freshness="fresh"
            if timedelta(0) <= now - observed <= timedelta(hours=2)
            else "stale",
        )
        ceilings = [
            height.value("FT")
            for cover, height, *_ in obs.sky
            if cover in ("BKN", "OVC", "VV") and height is not None
        ]
        result["ceiling_ft"] = min(ceilings) if ceilings else None
    except Exception:
        result["parse_error"] = "Report could not be decoded completely"
    result.update(classify(result))
    return result
