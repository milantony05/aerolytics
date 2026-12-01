"""Offline, visibly labeled synthetic briefing for repeatable portfolio demonstrations."""

from datetime import datetime, timezone
from .briefing import build_briefing
from .provider import SourceResult

DEMO_TIME = datetime(2026, 11, 30, 12, tzinfo=timezone.utc)


class DemoProvider:
    def fetch(self, product, parameters):
        stations = [
            {
                "icaoId": "KSFO",
                "site": "San Francisco International",
                "lat": 37.619,
                "lon": -122.375,
            },
            {
                "icaoId": "KSBA",
                "site": "Santa Barbara Municipal",
                "lat": 34.426,
                "lon": -119.84,
            },
            {
                "icaoId": "KLAX",
                "site": "Los Angeles International",
                "lat": 33.943,
                "lon": -118.408,
            },
        ]
        if product == "stationinfo":
            return SourceResult("available", stations)
        if product == "metar":
            raw = [
                "KSFO 301156Z 28012KT 10SM FEW020 16/12 A3012",
                "KSBA 301153Z 25018G22KT 4SM BR BKN008 15/13 A3008",
                "KLAX 301153Z 26025G35KT 2SM +TSRA BKN004 18/16 A3005",
            ]
            return SourceResult(
                "available",
                [
                    {**station, "rawOb": report}
                    for station, report in zip(stations, raw)
                ],
            )
        if product == "taf":
            return SourceResult(
                "available",
                [
                    {
                        **stations[0],
                        "rawTAF": "TAF KSFO 301120Z 3012/0118 28012KT P6SM FEW020 FM301800 29015KT P6SM SCT025",
                        "issueTime": DEMO_TIME.timestamp() - 2400,
                        "validTimeFrom": DEMO_TIME.timestamp(),
                        "validTimeTo": DEMO_TIME.timestamp() + 86400,
                        "fcsts": [{"timeFrom": DEMO_TIME.timestamp(),
                                   "timeTo": DEMO_TIME.timestamp() + 21600,
                                   "fcstChange": None, "wspd": 12,
                                   "visib": "6+", "wxString": None,
                                   "clouds": [{"cover": "FEW", "base": 2000}]}],
                    }
                ],
            )
        return SourceResult("empty")


def demo_briefing():
    result = build_briefing(
        ["KSFO", "KSBA", "KLAX"],
        ["METAR", "TAF", "PIREP", "SIGMET"],
        DemoProvider(),
        DEMO_TIME,
    )
    result["mode"] = "demo"
    result["warnings"].insert(
        0, "Synthetic demonstration reports dated 30 November 2026; not live weather."
    )
    for report in result["reports"]:
        report["source"] = "Synthetic demonstration fixture"
    return result
