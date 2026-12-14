"""Service-authenticated aggregate accounting; only Java exposes this to Admin."""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.api.dependencies import get_database_session, get_request_settings
from app.clients.openrouter_history import OpenRouterHistoryClient
from app.core.config import Settings
from app.core.errors import ServiceError
from app.core.security import RequestContext, require_internal_request
from app.repositories.usage_repository import usage_snapshot
from app.schemas.usage import UsageResponse

router = APIRouter(tags=["usage"])


@router.get("/usage", response_model=UsageResponse)
def get_usage(
    context: Annotated[RequestContext, Depends(require_internal_request)],
    session: Annotated[Session, Depends(get_database_session)],
    settings: Annotated[Settings, Depends(get_request_settings)],
    days: Annotated[int, Query(ge=1, le=30)] = 7,
    source: Annotated[Literal["LOCAL", "OPENROUTER"], Query()] = "LOCAL",
) -> UsageResponse:
    """Args: internal credential/trace, AI session/settings, days=7, source=LOCAL.

    Returns: 200 aggregate metadata with nullable actual USD cost; no content.
    Raises: 401/400 auth/schema, 422 invalid period, 503 unavailable ledger.
    """
    if days not in (1, 7, 30):
        raise ServiceError(
            status_code=422, code="INVALID_USAGE_PERIOD", message="days must be 1, 7 or 30"
        )
    if source == "OPENROUTER":
        return OpenRouterHistoryClient(settings).snapshot(days=days, request_id=context.request_id)
    try:
        return usage_snapshot(session, days=days, request_id=context.request_id)
    except SQLAlchemyError as error:
        raise ServiceError(
            status_code=503,
            code="USAGE_STORAGE_UNAVAILABLE",
            message="AI usage accounting is unavailable",
        ) from error
