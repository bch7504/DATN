"""Persist safe token and actual USD-cost metadata for API and worker calls.

Revision ID: 20261214_0007. Revises: 20261023_0006.
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20261214_0007"
down_revision: str = "20261023_0006"
branch_labels: None = None
depends_on: None = None


def upgrade() -> None:
    """Args: none. Input: migrated ai schema. Returns: None; creates ledger/index.

    Raises: SQLAlchemyError on DDL failure; no existing data is changed or backfilled.
    """
    op.create_table(
        "provider_usage",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("model", sa.String(200), nullable=False),
        sa.Column("operation", sa.String(64), nullable=False),
        sa.Column("input_tokens", sa.BigInteger(), nullable=True),
        sa.Column("output_tokens", sa.BigInteger(), nullable=True),
        sa.Column("total_tokens", sa.BigInteger(), nullable=True),
        sa.Column("cost_usd", sa.Numeric(24, 12), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "input_tokens >= 0 AND output_tokens >= 0 AND total_tokens >= 0",
            name="nonnegative_tokens",
        ),
        sa.CheckConstraint("cost_usd >= 0", name="nonnegative_cost"),
        schema="ai",
    )
    op.create_index("ix_provider_usage_created_at", "provider_usage", ["created_at"], schema="ai")


def downgrade() -> None:
    """Args: none. Returns: None; removes ledger. Raises: SQLAlchemyError on DDL failure."""
    op.drop_index("ix_provider_usage_created_at", table_name="provider_usage", schema="ai")
    op.drop_table("provider_usage", schema="ai")
