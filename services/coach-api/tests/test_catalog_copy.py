"""The service ships its own copy of the app's exercise catalog; both must stay byte-identical."""

import filecmp
from pathlib import Path

from coach_api.config import DEFAULT_CATALOG

APP_CATALOG = Path(__file__).resolve().parents[3] / "app" / "assets" / "catalog" / "exercises.v1.json"


def test_service_catalog_matches_app_catalog():
    assert filecmp.cmp(DEFAULT_CATALOG, APP_CATALOG, shallow=False), (
        "Copy app/assets/catalog/exercises.v1.json to services/coach-api/coach_api/assets/")
