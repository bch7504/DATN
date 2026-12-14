"""Read historical aggregates for StudyFlow's inference key, never account-wide activity."""

import hashlib
from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal

import httpx
from pydantic import BaseModel, Field, ValidationError

from app.core.config import Settings
from app.core.errors import ServiceError
from app.schemas.usage import ModelUsage, UsageResponse, UsageTotals


class ActivityRow(BaseModel):
    """Provider's documented per-day/model/endpoint metadata; content fields ignored."""

    day: date = Field(alias="date")
    model: str = Field(min_length=1, max_length=200)
    requests: int = Field(ge=1, strict=True)
    prompt_tokens: int | None = Field(default=None, ge=0, strict=True)
    completion_tokens: int | None = Field(default=None, ge=0, strict=True)
    cost: Decimal | None = Field(default=None, alias="usage", ge=0)


class ActivityResponse(BaseModel):
    """Bounded documented Activity envelope."""

    data: tuple[ActivityRow, ...] = Field(max_length=50000)


class OpenRouterHistoryClient:
    """Server-only read adapter. Uses a separate Management key, not the inference key."""

    def __init__(self, settings: Settings, http_client: httpx.Client | None = None) -> None:
        """Args: trusted settings, optional synthetic HTTP client. Returns: None.

        Errors: none; does not connect or expose credentials at construction.
        """
        self._settings = settings
        self._client = http_client

    def snapshot(self, *, days: int, request_id: str) -> UsageResponse:
        """Args: days 1/7/30, safe trace. Input: provider Activity for current key only.

        Returns: completed UTC-day aggregates with actual OpenRouter usage cost.
        Errors: ValueError for days; safe 503 ServiceError for config/auth/transport/schema.
        Side effects: one read-only provider request; no ledger insert or model invocation.
        """
        if days not in (1, 7, 30):
            raise ValueError("days must be 1, 7 or 30")
        management = self._settings.openrouter_management_api_key
        inference = self._settings.openrouter_api_key
        if management is None or not management.get_secret_value().strip() or inference is None:
            raise ServiceError(
                status_code=503,
                code="OPENROUTER_HISTORY_NOT_CONFIGURED",
                message="Configure OPENROUTER_MANAGEMENT_API_KEY on the AI server to read history",
            )
        client = self._client or httpx.Client(timeout=15, follow_redirects=False)
        try:
            response = client.get(
                str(self._settings.openrouter_base_url).rstrip("/") + "/activity",
                headers={"Authorization": "Bearer " + management.get_secret_value()},
                params={
                    "api_key_hash": hashlib.sha256(
                        inference.get_secret_value().encode()
                    ).hexdigest()
                },
            )
            response.raise_for_status()
            if len(response.content) > 10_000_000:
                raise ValueError("Activity payload is too large")
            activity = ActivityResponse.model_validate_json(response.content)
        except (httpx.HTTPError, ValidationError, ValueError) as error:
            raise ServiceError(
                status_code=503,
                code="OPENROUTER_HISTORY_UNAVAILABLE",
                message="OpenRouter history unavailable; verify Management key permissions",
            ) from error
        finally:
            if self._client is None:
                client.close()
        end = datetime.combine(datetime.now(UTC).date(), time.min, UTC)
        start = end - timedelta(days=days)
        grouped: dict[str, list[ActivityRow]] = {}
        for row in activity.data:
            if start.date() <= row.day < end.date():
                grouped.setdefault(row.model, []).append(row)
        models: list[ModelUsage] = []
        for model, rows in sorted(grouped.items()):
            measured = [
                row
                for row in rows
                if row.prompt_tokens is not None and row.completion_tokens is not None
            ]
            priced = [row for row in rows if row.cost is not None]
            inputs = sum(row.prompt_tokens for row in measured)
            outputs = sum(row.completion_tokens for row in measured)
            models.append(
                ModelUsage(
                    model=model,
                    request_count=sum(row.requests for row in rows),
                    input_tokens=inputs,
                    output_tokens=outputs,
                    total_tokens=inputs + outputs,
                    cost_usd=sum((row.cost for row in priced), Decimal(0)) if priced else None,
                    unmeasured_requests=sum(
                        row.requests
                        for row in rows
                        if row.prompt_tokens is None or row.completion_tokens is None
                    ),
                    unpriced_requests=sum(row.requests for row in rows if row.cost is None),
                )
            )
        known_costs = [row.cost_usd for row in models if row.cost_usd is not None]
        totals = UsageTotals(
            request_count=sum(row.request_count for row in models),
            input_tokens=sum(row.input_tokens for row in models),
            output_tokens=sum(row.output_tokens for row in models),
            total_tokens=sum(row.total_tokens for row in models),
            cost_usd=sum(known_costs, Decimal(0)) if known_costs or not models else None,
            unmeasured_requests=sum(row.unmeasured_requests for row in models),
            unpriced_requests=sum(row.unpriced_requests for row in models),
        )
        return UsageResponse(
            request_id=request_id,
            from_=start,
            to=end,
            recorded_since=start if models else None,
            totals=totals,
            models=tuple(models),
        )
