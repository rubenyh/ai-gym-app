# Coach API image. Build from the repo root so the exercise catalog is in the context:
#   docker build -f services/coach-api/Dockerfile -t coach-api .
FROM python:3.12-slim

WORKDIR /srv
COPY services/coach-api/pyproject.toml ./
COPY services/coach-api/coach_api ./coach_api
RUN pip install --no-cache-dir .
COPY app/assets/catalog/exercises.v1.json ./catalog/exercises.v1.json

# The default catalog path assumes the repo layout; inside the image it lives here.
ENV COACH_CATALOG_PATH=/srv/catalog/exercises.v1.json \
    PYTHONUNBUFFERED=1 \
    PORT=8000
USER nobody
EXPOSE 8000
CMD ["sh", "-c", "uvicorn coach_api.main:app_factory --factory --host 0.0.0.0 --port ${PORT}"]
