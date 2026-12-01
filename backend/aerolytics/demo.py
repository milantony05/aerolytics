"""Offline, visibly labeled synthetic briefing for repeatable portfolio demonstrations."""

from datetime import datetime, timezone
from .briefing import build_briefing
from .provider import SourceResult

DEMO_TIME = datetime(2026, 11, 30, 12, tzinfo=timezone.utc)


class DemoProvider:
    def fetch(self, product, parameters):
        stations = [
            {
                "icaoId": "VOHS",
                "site": "Hyderabad Rajiv Gandhi International",
                "lat": 17.241,
                "lon": 78.429,
            },
            {
                "icaoId": "VOBL",
                "site": "Bengaluru Kempegowda International",
                "lat": 13.198,
                "lon": 77.706,
            },
            {
                "icaoId": "VOCI",
                "site": "Kochi Cochin International",
                "lat": 10.154,
                "lon": 76.407,
            },
        ]
        if product == "stationinfo":
            return SourceResult("available", stations)
        if product == "metar":
            raw = [
                "VOHS 301156Z 28012KT 9999 FEW020 25/16 Q1012",
                "VOBL 301153Z 25018G22KT 6000 BR BKN008 27/24 Q1008",
                "VOCI 301153Z 26025G35KT 3000 +TSRA BKN004 28/26 Q1005",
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
                        "rawTAF": "TAF VOHS 301120Z 3012/0118 28012KT 9999 FEW020 FM301800 29015KT 9999 SCT025",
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
        ["VOCI", "VOBL", "VOHS"],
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
