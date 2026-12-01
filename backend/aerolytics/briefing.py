"""Compose independent source results into an auditable current-weather snapshot."""

from concurrent.futures import ThreadPoolExecutor
from dataclasses import asdict
from datetime import datetime, timezone
from hashlib import sha256
from math import cos, radians

from .geometry import distance_nm, near_route, polygon_hits_route, route_points
from .weather import decode_metar
from .flight import arrival_forecast

SEVERITY = {"Severe": 0, "Significant": 1, "Unknown": 2, "Clear": 3}


def coordinates(record):
    """Return valid coordinates, including legitimate zero values."""
    if not isinstance(record, dict):
        return None
    lat, lon = record.get("lat"), record.get("lon")
    if (
        isinstance(lat, (int, float))
        and isinstance(lon, (int, float))
        and -90 <= lat <= 90
        and -180 <= lon <= 180
    ):
        return (lat, lon)
    return None


def sigmet_polygons(record):
    """AWC uses AREA for one ring and AREAS for a list of rings."""
    raw = record.get("coords")
    if not isinstance(raw, list) or not raw:
        return []
    rings = [raw] if isinstance(raw[0], dict) else raw
    polygons = []
    for ring in rings:
        if not isinstance(ring, list) or len(ring) < 3:
            continue
        polygon = [coordinates(point) for point in ring]
        if all(point is not None for point in polygon):
            polygons.append(polygon)
    return polygons


def timestamp(value):
    try:
        if isinstance(value, (int, float)):
            return datetime.fromtimestamp(value, timezone.utc)
        return datetime.fromisoformat(value.replace("Z", "+00:00")).replace(
            tzinfo=timezone.utc
        )
    except (TypeError, ValueError, AttributeError, OverflowError, OSError):
        return None


def query_boxes(route):
    """Bound queries using small geodesic sections; split boxes at the date line."""
    points = route_points(route, 25)
    boxes = []
    for start in range(0, len(points) - 1, 16):
        section = points[start : start + 17]
        south = max(-90, min(p[0] for p in section) - 1)
        north = min(90, max(p[0] for p in section) + 1)
        pad = min(180, 1 / max(0.001, cos(radians(max(abs(south), abs(north))))))
        ref = section[0][1]
        longitudes = [ref + (p[1] - ref + 180) % 360 - 180 for p in section]
        west, east = min(longitudes) - pad, max(longitudes) + pad
        if east - west >= 360:
            spans = [(-180, 180)]
        elif west < -180:
            spans = [(west + 360, 180), (-180, east)]
        elif east > 180:
            spans = [(west, 180), (-180, east - 360)]
        else:
            spans = [(west, east)]
        for left, right in spans:
            boxes.append(f"{south:.3f},{left:.3f},{north:.3f},{right:.3f}")
    return list(dict.fromkeys(boxes))


def normalize(product, record, now):
    raw = (
        record.get("rawOb")
        or record.get("rawTAF")
        or record.get("rawSigmet")
        or record.get("rawAirSigmet")
        or ""
    )
    station = record.get("icaoId") or "En route"
    result = {
        "id": sha256(f"{product}:{raw}:{record}".encode()).hexdigest()[:16],
        "product": product,
        "station": station,
        "raw": raw,
        "coords": coordinates(record),
        "source": "Aviation Weather Center",
        "source_url": "https://aviationweather.gov/data/api/",
        "category": "Unknown",
        "reasons": [],
        "freshness": "unknown",
        "observed_at": None,
    }
    if product == "METAR":
        result.update(decode_metar(raw, now))
    else:
        observed = timestamp(record.get("obsTime") or record.get("issueTime"))
        begin, end = (
            timestamp(record.get("validTimeFrom")),
            timestamp(record.get("validTimeTo")),
        )
        result.update(
            observed_at=observed.isoformat() if observed else None,
            valid_from=begin.isoformat() if begin else None,
            valid_to=end.isoformat() if end else None,
        )
        if product == "TAF":
            periods = []
            for period in record.get("fcsts") or []:
                if not isinstance(period, dict):
                    continue
                beginning, ending = timestamp(period.get("timeFrom")), timestamp(period.get("timeTo"))
                if not beginning or not ending:
                    continue
                visibility = period.get("visib")
                try:
                    visibility = float(str(visibility).rstrip("+"))
                except (TypeError, ValueError):
                    visibility = None
                clouds = period.get("clouds") or []
                ceilings = [c.get("base") for c in clouds if isinstance(c, dict) and c.get("cover") in ("BKN", "OVC", "VV") and isinstance(c.get("base"), (int, float))]
                periods.append({"time_from": beginning.isoformat(), "time_to": ending.isoformat(),
                    "change": period.get("fcstChange"), "probability": period.get("probability"),
                    "wind_kt": period.get("wspd"), "gust_kt": period.get("wgst"),
                    "visibility_sm": visibility, "ceiling_ft": min(ceilings) if ceilings else None,
                    "weather": period.get("wxString") or ""})
            result["forecast_periods"] = periods
        if product in ("TAF", "SIGMET"):
            result["freshness"] = (
                "current" if begin and end and begin <= now < end else "unknown"
            )
            result["reasons"] = (
                ["Forecast report; review the source periods"]
                if product == "TAF"
                else [
                    f"Active {record.get('hazard', 'weather')} SIGMET intersects the corridor"
                ]
            )
            result["category"] = "Severe" if product == "SIGMET" else "Unknown"
        else:
            result["freshness"] = (
                "fresh"
                if observed and 0 <= (now - observed).total_seconds() <= 7200
                else "stale"
            )
            urgent = record.get("pirepType") == "Urgent PIREP" or any(
                "SEV" in str(record.get(k, "")) or "EXTM" in str(record.get(k, ""))
                for k in ("tbInt1", "tbInt2", "icgInt1", "icgInt2")
            )
            result.update(
                category="Severe" if urgent else "Significant",
                reasons=[
                    "Urgent or severe pilot report"
                    if urgent
                    else "Pilot observation near the route; review reported altitude"
                ],
            )
    return result


def build_briefing(route, products, provider, now, departure_at=None, ground_speed_kt=120):
    stations = provider.fetch("stationinfo", {"ids": ",".join(dict.fromkeys(route))})
    lookup = {r.get("icaoId"): r for r in stations.reports if coordinates(r)}
    missing = [code for code in route if code not in lookup]
    if missing:
        raise ValueError("Could not resolve airport coordinates: " + ", ".join(missing))
    coords = [coordinates(lookup[code]) for code in route]
    boxes = query_boxes(coords)
    limited = len(boxes) > 12
    boxes = boxes[:12]
    tasks = []
    for product in products:
        if product == "SIGMET":
            tasks.append((product, {}))
        else:
            tasks.extend(
                (
                    product,
                    {"bbox": box, "hours": "2"}
                    if product in ("METAR", "PIREP")
                    else {"bbox": box},
                )
                for box in boxes
            )

    def fetch(task):
        product, params = task
        return product, provider.fetch(product.lower(), params)

    with ThreadPoolExecutor(max_workers=4) as executor:
        fetched = list(executor.map(fetch, tasks))
    status = {}
    reports = {}
    for product in products:
        results = [result for name, result in fetched if name == product]
        failed = sum(r.status == "unavailable" for r in results)
        truncated = any(len(r.reports) >= 400 for r in results)
        unlocated = 0
        matched = 0
        for result in results:
            for record in result.reports:
                if product == "SIGMET":
                    begin, end = (
                        timestamp(record.get("validTimeFrom")),
                        timestamp(record.get("validTimeTo")),
                    )
                    polygons = sigmet_polygons(record)
                    if not begin or not end or not polygons:
                        unlocated += 1
                        continue
                    relevant = begin <= now < end and any(
                        polygon_hits_route(polygon, coords) for polygon in polygons
                    )
                else:
                    point = coordinates(record)
                    if point is None:
                        unlocated += 1
                        continue
                    relevant = near_route(point, coords)
                if relevant:
                    normalized = normalize(product, record, now)
                    # A report returned by adjacent query boxes appears only once.
                    key = f"{product}:{normalized['station']}"
                    if product not in ("METAR", "TAF"):
                        key += ":" + normalized["raw"]
                    previous = reports.get(key)
                    if previous is None or (normalized.get("observed_at") or "") >= (
                        previous.get("observed_at") or ""
                    ):
                        reports[key] = normalized
                    matched += 1
        state = (
            "unavailable"
            if failed == len(results)
            else "partial"
            if failed or truncated or unlocated or (limited and product != "SIGMET")
            else "available"
            if matched
            else "empty"
        )
        status[product] = {
            "status": state,
            "failed_requests": failed,
            "truncated": truncated,
            "unlocated_reports": unlocated,
            "coverage": "Primarily US and North Atlantic"
            if product == "PIREP"
            else "Provider coverage varies by region",
        }
    ordered = sorted(
        reports.values(), key=lambda r: (SEVERITY[r["category"]], r["station"] or "")
    )
    waypoints = []
    for code in route:
        observations = [
            r for r in ordered if r["product"] == "METAR" and r["station"] == code
        ]
        observation = max(
            observations, key=lambda r: r["observed_at"] or "", default=None
        )
        waypoints.append(
            {
                "icao": code,
                "name": lookup[code].get("site", code),
                "coords": coordinates(lookup[code]),
                "category": observation["category"] if observation else "Unknown",
                "report_id": observation["id"] if observation else None,
            }
        )
    departure_at = departure_at or now
    flight = arrival_forecast(route, coords, ordered, departure_at, ground_speed_kt)
    return {
        "mode": "live",
        "generated_at": now.isoformat(),
        "route": route,
        "departure_at": departure_at.isoformat(),
        "ground_speed_kt": ground_speed_kt,
        "flight": flight,
        "waypoints": waypoints,
        "corridor_nm": 50,
        "distance_nm": round(
            sum(distance_nm(a, b) for a, b in zip(coords, coords[1:]))
        ),
        "route_geometry": route_points(coords),
        "products": status,
        "reports": ordered,
        "warnings": [
            "Current snapshot; station observations do not describe all weather between stations.",
            "SIGMET matching is horizontal; review altitude limits in the source report.",
            *(
                ["Query budget reached; corridor coverage is partial."]
                if limited
                else []
            ),
        ],
    }
