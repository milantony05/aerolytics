"""Stateless API entry point; optional integrations never block startup."""
from fastapi import FastAPI

app = FastAPI(title='Aerolytics', version='2.0.0')


@app.get('/api/health')
def health() -> dict[str, str]:
    """Check application availability without contacting upstream providers."""
    return {'status': 'ok'}
