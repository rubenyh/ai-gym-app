# Coach API image for local runs or any container host (the hosted coach runs on Vercel, RELEASE.md section 9).
# Build from the repo root:  docker build -f services/coach-api/Dockerfile -t coach-api .
FROM python:3.12-slim

WORKDIR /srv
COPY services/coach-api/pyproject.toml ./
COPY services/coach-api/coach_api ./coach_api
RUN pip install --no-cache-dir .

ENV PYTHONUNBUFFERED=1 \
    PORT=8000
USER nobody
EXPOSE 8000
CMD ["sh", "-c", "uvicorn coach_api.main:app_factory --factory --host 0.0.0.0 --port ${PORT}"]
