"""Bounded AWC requests with explicit availability rather than silent fallbacks."""

from dataclasses import dataclass, field
from typing import Any, Literal

import httpx


@dataclass(frozen=True)
class SourceResult:
    status: Literal["available", "empty", "unavailable"]
    reports: list[dict[str, Any]] = field(default_factory=list)
    error: str | None = None


class WeatherProvider:
    """Inject the HTTP client to keep source contracts independently testable."""

    def __init__(self, client: httpx.Client):
        self.client = client

    def fetch(self, product: str, parameters: dict[str, str]) -> SourceResult:
        try:
            response = self.client.get(
                f"https://aviationweather.gov/api/data/{product}",
                params={**parameters, "format": "json"},
                headers={"User-Agent": "Aerolytics/2.0"},
                timeout=10,
            )
            if response.status_code == 204:
                return SourceResult("empty")
            response.raise_for_status()
            reports = response.json()
            if not isinstance(reports, list) or any(
                not isinstance(r, dict) for r in reports
            ):
                return SourceResult("unavailable", error="Unexpected source response")
            return SourceResult("available" if reports else "empty", reports)
        except (httpx.HTTPError, ValueError):
            return SourceResult(
                "unavailable", error="Weather source could not be retrieved"
            )
