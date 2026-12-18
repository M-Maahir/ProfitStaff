"""Shared Pytest fixtures."""

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.schemas.request import MarginCalculateRequest


FIXTURES_DIR = Path(__file__).parent / "fixtures"


@pytest.fixture
def client() -> TestClient:
    return TestClient(app)


@pytest.fixture
def excel_example() -> dict:
    path = FIXTURES_DIR / "excel_example.json"
    return json.loads(path.read_text(encoding="utf-8"))


@pytest.fixture
def excel_request(excel_example: dict) -> MarginCalculateRequest:
    return MarginCalculateRequest.model_validate(excel_example["request"])
