import json
from pathlib import Path
from fastapi.testclient import TestClient
from aerolytics.app import app


def test_vercel_routes_api_before_frontend():
    config = json.loads(Path("vercel.json").read_text())
    assert config["services"]["api"]["root"] == "backend"
    assert config["services"]["api"]["entrypoint"] == "main:app"
    assert config["rewrites"][0]["source"] == "/api/(.*)"


def test_health_and_demo_do_not_require_network(monkeypatch):
    import httpx

    def fail(*args, **kwargs):
        raise AssertionError("Unexpected network request")

    monkeypatch.setattr(httpx.Client, "get", fail)
    client = TestClient(app)
    assert client.request("GET", "/api/health").status_code == 200
    response = client.request("GET", "/api/demo")
    assert response.status_code == 200 and response.json()["mode"] == "demo"
