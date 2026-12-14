"""Synthetic tests of historical provider accounting and inference-key scoping."""

import hashlib
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import httpx
import pytest

from app.clients.openrouter_history import OpenRouterHistoryClient
from app.core.config import Settings
from app.core.errors import ServiceError


def settings() -> Settings:
    """Args: none. Returns: synthetic keys/config only. Raises: validation errors."""
    return Settings(
        _env_file=None,
        INTERNAL_SERVICE_TOKEN="synthetic-service-token-123",
        OPENROUTER_API_KEY="synthetic-inference-key",
        OPENROUTER_MANAGEMENT_API_KEY="synthetic-management-key",
        OPENROUTER_BASE_URL="https://provider.invalid/v1",
    )


def test_history_uses_management_auth_and_key_hash_with_completed_utc_days() -> None:
    """Args: none. Returns: None. Raises: assertion if scope/date/cost/count is wrong."""
    today = datetime.now(UTC).date()

    def handler(request: httpx.Request) -> httpx.Response:
        """Args: synthetic read. Returns: documented activity rows. Raises: assertion."""
        assert request.method == "GET" and request.url.path == "/v1/activity"
        assert request.headers["Authorization"] == "Bearer synthetic-management-key"
        assert (
            request.url.params["api_key_hash"]
            == hashlib.sha256(b"synthetic-inference-key").hexdigest()
        )
        rows = []
        for age in (0, 1, 2, 8):
            rows.append(
                {
                    "date": str(today - timedelta(days=age)),
                    "model": "test-model",
                    "requests": 2,
                    "prompt_tokens": 100,
                    "completion_tokens": 20,
                    "reasoning_tokens": 5,
                    "usage": "0.003456",
                }
            )
        return httpx.Response(200, json={"data": rows})

    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        report = OpenRouterHistoryClient(settings(), client).snapshot(
            days=7, request_id="req-history-1"
        )
    assert report.totals.request_count == 4
    assert report.totals.input_tokens == 200 and report.totals.output_tokens == 40
    assert report.totals.total_tokens == 240  # no extra reasoning-token sum
    assert report.totals.cost_usd == Decimal("0.006912")
    assert report.to.hour == 0 and report.to.date() == today
    assert report.from_.date() == today - timedelta(days=7)
    assert report.models[0].model == "test-model"


@pytest.mark.parametrize("status", (401, 403, 429, 500))
def test_history_permission_or_provider_failure_never_becomes_empty_usage(status: int) -> None:
    """Args: provider status. Returns: None. Raises: assertion on fabricated empty report."""

    def handler(request: httpx.Request) -> httpx.Response:
        """Args: request. Returns: synthetic provider failure. Raises: none."""
        return httpx.Response(status, json={"error": {"message": "synthetic"}})

    with (
        httpx.Client(transport=httpx.MockTransport(handler)) as client,
        pytest.raises(ServiceError) as error,
    ):
        OpenRouterHistoryClient(settings(), client).snapshot(days=30, request_id="req-history-2")
    assert error.value.code == "OPENROUTER_HISTORY_UNAVAILABLE"


def test_history_missing_fields_is_not_a_zero_report() -> None:
    """Args: none. Returns: None. Raises: assertion if malformed data is accepted."""

    def handler(request: httpx.Request) -> httpx.Response:
        """Args: request. Returns: malformed synthetic envelope. Raises: none."""
        return httpx.Response(
            200, json={"data": [{"date": "2026-01-01", "model": "test", "requests": -1}]}
        )

    with (
        httpx.Client(transport=httpx.MockTransport(handler)) as client,
        pytest.raises(ServiceError),
    ):
        OpenRouterHistoryClient(settings(), client).snapshot(days=7, request_id="req-history-3")
