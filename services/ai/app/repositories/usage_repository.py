"""Durable provider response accounting owned exclusively by schema ai."""

import logging
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from uuid import UUID, uuid4

from sqlalchemy import BigInteger, DateTime, Index, Numeric, String, func, select
from sqlalchemy.dialects.postgresql import UUID as PostgreSQLUUID
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Mapped, Session, mapped_column, sessionmaker

from app.core.database import Base
from app.schemas.usage import ModelUsage, UsageResponse, UsageTotals

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class UsageRecord:
    """Safe metadata for one completed provider HTTP response, including unknown usage."""

    model: str
    operation: str
    input_tokens: int | None
    output_tokens: int | None
    total_tokens: int | None
    cost_usd: Decimal | None


class ProviderUsage(Base):
    """Independent events survive business rollback; no prompt or actor identifiers."""

    __tablename__ = "provider_usage"
    __table_args__ = (Index("ix_provider_usage_created_at", "created_at"), {"schema": "ai"})
    id: Mapped[UUID] = mapped_column(PostgreSQLUUID(as_uuid=True), primary_key=True, default=uuid4)
    model: Mapped[str] = mapped_column(String(200))
    operation: Mapped[str] = mapped_column(String(64))
    input_tokens: Mapped[int | None] = mapped_column(BigInteger)
    output_tokens: Mapped[int | None] = mapped_column(BigInteger)
    total_tokens: Mapped[int | None] = mapped_column(BigInteger)
    cost_usd: Mapped[Decimal | None] = mapped_column(Numeric(24, 12))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class UsageRecorder:
    """Best-effort independent writes shared by the API and indexing worker."""

    def __init__(self, factory: sessionmaker[Session]) -> None:
        """Args: AI-only session factory. Returns: None. Raises: none; no connection yet."""
        self._factory = factory

    def record(self, record: UsageRecord) -> None:
        """Args: sanitized provider metadata. Returns: None; commits one event.

        Input: one actual response, before generated-content validation.
        Errors: DB errors emit a constant warning; never log exception/payload or fail AI work.
        """
        try:
            with self._factory.begin() as session:
                session.add(ProviderUsage(**vars(record), created_at=datetime.now(UTC)))
        except SQLAlchemyError:
            logger.warning("AI usage accounting could not persist a provider response")


def usage_snapshot(session: Session, *, days: int, request_id: str) -> UsageResponse:
    """Args: AI session, days 1/7/30, safe request trace. Input: ledger only.

    Returns: persisted UTC-window totals/model breakdown; unknown costs remain explicit.
    Raises: ValueError for invalid days; SQLAlchemyError for unavailable schema/storage.
    """
    if days not in (1, 7, 30):
        raise ValueError("days must be 1, 7 or 30")
    end = datetime.now(UTC)
    start = end - timedelta(days=days)
    statement = (
        select(
            ProviderUsage.model,
            func.count().label("requests"),
            func.sum(ProviderUsage.input_tokens).label("inputs"),
            func.sum(ProviderUsage.output_tokens).label("outputs"),
            func.sum(ProviderUsage.total_tokens).label("tokens"),
            func.sum(ProviderUsage.cost_usd).label("cost"),
            func.count(ProviderUsage.total_tokens).label("measured"),
            func.count(ProviderUsage.cost_usd).label("priced"),
        )
        .where(ProviderUsage.created_at >= start, ProviderUsage.created_at <= end)
        .group_by(ProviderUsage.model)
        .order_by(ProviderUsage.model)
    )
    models = tuple(
        ModelUsage(
            model=row.model,
            request_count=row.requests,
            input_tokens=row.inputs or 0,
            output_tokens=row.outputs or 0,
            total_tokens=row.tokens or 0,
            cost_usd=row.cost,
            unmeasured_requests=row.requests - row.measured,
            unpriced_requests=row.requests - row.priced,
        )
        for row in session.execute(statement)
    )
    known_costs = [item.cost_usd for item in models if item.cost_usd is not None]
    totals = UsageTotals(
        request_count=sum(item.request_count for item in models),
        input_tokens=sum(item.input_tokens for item in models),
        output_tokens=sum(item.output_tokens for item in models),
        total_tokens=sum(item.total_tokens for item in models),
        cost_usd=sum(known_costs, Decimal(0)) if known_costs or not models else None,
        unmeasured_requests=sum(item.unmeasured_requests for item in models),
        unpriced_requests=sum(item.unpriced_requests for item in models),
    )
    return UsageResponse(
        request_id=request_id,
        from_=start,
        to=end,
        recorded_since=session.scalar(
            select(func.min(ProviderUsage.created_at)).where(ProviderUsage.created_at <= end)
        ),
        totals=totals,
        models=models,
    )
