"""Add tracking ids to task updates.

Revision ID: b6a1f2e8d4c9
Revises: 9a2f6d5c1e44
Create Date: 2026-05-05 00:00:00.000000
"""

from alembic import op
import sqlalchemy as sa


revision = "b6a1f2e8d4c9"
down_revision = "9a2f6d5c1e44"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("task_updates", sa.Column("tracking_id", sa.String(length=70), nullable=True))
    op.create_index("ix_task_updates_tracking_id", "task_updates", ["tracking_id"], unique=True)


def downgrade() -> None:
    op.drop_index("ix_task_updates_tracking_id", table_name="task_updates")
    op.drop_column("task_updates", "tracking_id")
