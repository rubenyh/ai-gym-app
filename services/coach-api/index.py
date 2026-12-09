"""Vercel entrypoint (zero-config FastAPI detection looks for `app` in index.py). Local runs keep using
`uvicorn coach_api.main:app_factory --factory`."""

from coach_api.main import app_factory

app = app_factory()
