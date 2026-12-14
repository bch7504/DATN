"""Aggregate-only AI accounting contract; never includes user or document content."""

from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class UsageTotals(BaseModel):
    """Measured sums plus explicit counts of responses missing usage or price."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)
    request_count: int = Field(ge=0)
    input_tokens: int = Field(ge=0)
    output_tokens: int = Field(ge=0)
    total_tokens: int = Field(ge=0)
    cost_usd: Decimal | None = Field(ge=0)
    unmeasured_requests: int = Field(ge=0)
    unpriced_requests: int = Field(ge=0)


class ModelUsage(UsageTotals):
    """The same accounting fields grouped by provider model identifier."""

    model: str = Field(min_length=1, max_length=200)


class UsageResponse(BaseModel):
    """Rolling UTC interval and persisted aggregates returned only to Java."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)
    request_id: str
    from_: datetime = Field(alias="from")
    to: datetime
    recorded_since: datetime | None
    totals: UsageTotals
    models: tuple[ModelUsage, ...]
