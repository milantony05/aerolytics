import httpx
import pytest

from aerolytics.provider import WeatherProvider


@pytest.mark.parametrize(
    "status,payload,expected",
    [
        (200, '[{"icaoId":"KSFO"}]', "available"),
        (204, "", "empty"),
        (429, "", "unavailable"),
        (200, "invalid", "unavailable"),
        (200, '{"error":"bad"}', "unavailable"),
    ],
)
def test_provider_distinguishes_missing_and_failed_data(status, payload, expected):
    transport = httpx.MockTransport(
        lambda request: httpx.Response(status, text=payload)
    )
    with httpx.Client(transport=transport) as client:
        result = WeatherProvider(client).fetch("metar", {"ids": "KSFO"})
    assert result.status == expected
    assert result.reports == ([{"icaoId": "KSFO"}] if expected == "available" else [])


def test_timeout_is_not_empty_weather():
    def timeout(request):
        raise httpx.ReadTimeout("timeout")

    with httpx.Client(transport=httpx.MockTransport(timeout)) as client:
        result = WeatherProvider(client).fetch("metar", {"ids": "KSFO"})
    assert result.status == "unavailable"


def test_application_imports_without_ai_key(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    from aerolytics.app import app
    from fastapi.testclient import TestClient

    assert TestClient(app).get("/api/health").status_code == 200
