"""Synthetic provider, persistence and internal HTTP contract tests; no real data/keys."""

from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import httpx
import pytest
from fastapi import FastAPI
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.dependencies import get_database_session
from app.clients.openrouter import OpenRouterClient
from app.repositories.usage_repository import (
    ProviderUsage,
    UsageRecord,
    UsageRecorder,
    usage_snapshot,
)


@pytest.fixture
def usage_factory() -> Iterator[sessionmaker[Session]]:
    """Args: none. Yields: isolated ledger sessions. Raises: SQLAlchemyError on setup."""
    engine = create_engine(
        "sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False}
    )
    with engine.connect() as connection:
        connection.exec_driver_sql("ATTACH DATABASE ':memory:' AS ai")
    ProviderUsage.__table__.create(engine)
    yield sessionmaker(engine)
    engine.dispose()


def test_ledger_sums_cost_and_tokens_without_counting_unknowns_as_free(
    usage_factory: sessionmaker[Session],
) -> None:
    """Args: isolated DB. Returns: None. Raises: assertion on time/cost/nullable drift."""
    recorder = UsageRecorder(usage_factory)
    recorder.record(UsageRecord("model-a", "answer", 10, 5, 15, Decimal("0.001234")))
    recorder.record(UsageRecord("model-a", "answer", None, None, None, None))
    recorder.record(UsageRecord("model-b", "embedding", 8, 0, 8, Decimal("0")))
    with usage_factory.begin() as session:
        session.add(
            ProviderUsage(
                model="old-model",
                operation="embedding",
                input_tokens=100,
                output_tokens=0,
                total_tokens=100,
                cost_usd=Decimal("5"),
                created_at=datetime.now(UTC) - timedelta(days=8),
            )
        )
    with usage_factory() as session:
        result = usage_snapshot(session, days=7, request_id="req-usage-1")
    assert result.totals.request_count == 3
    assert result.totals.total_tokens == 23
    assert result.totals.cost_usd == Decimal("0.001234")
    assert result.totals.unpriced_requests == result.totals.unmeasured_requests == 1
    assert result.models[1].cost_usd == 0
    assert result.models[0].model == "model-a"
    assert "old-model" not in [row.model for row in result.models]
    assert result.recorded_since is not None


@pytest.mark.anyio
async def test_provider_records_embeddings_and_invalid_generated_output(
    usage_factory: sessionmaker[Session],
) -> None:
    """Args: isolated DB. Returns: None. Raises: assertion if rejected output hides usage."""

    def handler(request: httpx.Request) -> httpx.Response:
        """Args: synthetic request. Returns: usage-bearing provider response. Raises: none."""
        if request.url.path.endswith("embeddings"):
            return httpx.Response(
                200,
                json={
                    "object": "list",
                    "model": "embed-test",
                    "data": [{"index": 0, "object": "embedding", "embedding": [1.0, 0.0]}],
                    "usage": {"prompt_tokens": 8, "total_tokens": 8, "cost": 0},
                },
            )
        return httpx.Response(
            200,
            json={
                "id": "test-completion",
                "created": 0,
                "object": "chat.completion",
                "model": "chat-test",
                "choices": [
                    {
                        "index": 0,
                        "finish_reason": "stop",
                        "message": {"role": "assistant", "content": "invalid-json"},
                    }
                ],
                "usage": {
                    "prompt_tokens": 10,
                    "completion_tokens": 5,
                    "total_tokens": 15,
                    "cost": 0.001234,
                    "completion_tokens_details": {"reasoning_tokens": 3},
                },
            },
        )

    provider = OpenRouterClient(
        api_key="synthetic-usage-key",
        base_url="https://provider.invalid/v1",
        chat_model="chat-test",
        embedding_model="embed-test",
        embedding_dimensions=2,
        http_client=httpx.AsyncClient(transport=httpx.MockTransport(handler)),
        usage_recorder=UsageRecorder(usage_factory).record,
    )
    try:
        await provider.embed(("synthetic text",))
        with pytest.raises(RuntimeError, match="invalid structured content"):
            await provider.classify_intent(message="synthetic question")
    finally:
        await provider.close()
    with usage_factory() as session:
        report = usage_snapshot(session, days=1, request_id="req-usage-2")
    assert report.totals.request_count == 2
    assert report.totals.total_tokens == 23  # reasoning is already in completion_tokens
    assert report.totals.cost_usd == Decimal("0.001234")


@pytest.mark.anyio
async def test_missing_provider_usage_is_unknown_not_free() -> None:
    """Args: none. Returns: None. Raises: assertion on fabricated zeros/cost."""
    records: list[UsageRecord] = []

    def handler(request: httpx.Request) -> httpx.Response:
        """Args: synthetic request. Returns: embedding with no usage. Raises: none."""
        return httpx.Response(
            200,
            json={
                "object": "list",
                "model": "embed-test",
                "data": [{"index": 0, "object": "embedding", "embedding": [1.0, 0.0]}],
            },
        )

    provider = OpenRouterClient(
        api_key="synthetic-key",
        base_url="https://provider.invalid/v1",
        chat_model="chat-test",
        embedding_model="embed-test",
        embedding_dimensions=2,
        http_client=httpx.AsyncClient(transport=httpx.MockTransport(handler)),
        usage_recorder=records.append,
    )
    try:
        await provider.embed(("synthetic",))
    finally:
        await provider.close()
    assert records[0].total_tokens is None
    assert records[0].cost_usd is None


@pytest.mark.anyio
async def test_internal_usage_contract_auth_validation_and_storage_failure(
    application: FastAPI,
    valid_headers: dict[str, str],
    usage_factory: sessionmaker[Session],
) -> None:
    """Args: synthetic app/auth/ledger. Returns: None. Raises: assertion on boundary drift."""

    def session_dependency() -> Iterator[Session]:
        """Args: none. Yields: isolated read session. Raises: SQLAlchemyError."""
        with usage_factory() as session:
            yield session

    application.dependency_overrides[get_database_session] = session_dependency
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=application), base_url="http://test"
    ) as client:
        success = await client.get("/internal/v1/usage?days=7", headers=valid_headers)
        assert success.status_code == 200
        data = success.json()
        assert data["totals"]["costUsd"] == "0"
        assert data["totals"]["requestCount"] == 0
        assert data["models"] == [] and data["recordedSince"] is None
        assert data["requestId"] == valid_headers["X-Request-Id"]
        assert (
            await client.get(
                "/internal/v1/usage",
                headers={**valid_headers, "Authorization": "Bearer invalid-synthetic-key"},
            )
        ).status_code == 401
        for days in (0, 2, 31, "bad"):
            assert (
                await client.get(f"/internal/v1/usage?days={days}", headers=valid_headers)
            ).status_code == 422
        assert (
            await client.get("/internal/v1/usage?source=OTHER", headers=valid_headers)
        ).status_code == 422
        history = await client.get("/internal/v1/usage?source=OPENROUTER", headers=valid_headers)
        assert history.status_code == 503
        assert history.json()["error"]["code"] == "OPENROUTER_HISTORY_NOT_CONFIGURED"
        with usage_factory() as session:
            ProviderUsage.__table__.drop(session.get_bind())
        unavailable = await client.get("/internal/v1/usage", headers=valid_headers)
        assert unavailable.status_code == 503
        assert unavailable.json()["error"]["code"] == "USAGE_STORAGE_UNAVAILABLE"


def test_business_rollback_does_not_erase_usage(usage_factory: sessionmaker[Session]) -> None:
    """Args: isolated sessions. Returns: None. Raises: assertion on erased charge metadata."""
    with usage_factory() as business_session:
        UsageRecorder(usage_factory).record(UsageRecord("model", "answer", 2, 1, 3, None))
        business_session.rollback()
    with usage_factory() as session:
        assert len(list(session.scalars(select(ProviderUsage)))) == 1
        assert usage_snapshot(session, days=7, request_id="req-test").totals.cost_usd is None
