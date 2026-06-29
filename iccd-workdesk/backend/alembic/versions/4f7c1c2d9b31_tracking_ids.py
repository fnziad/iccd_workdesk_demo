"""Add public tracking IDs for tasks and subtasks.

Revision ID: 4f7c1c2d9b31
Revises: 8c39a082881f
Create Date: 2026-05-05
"""
from alembic import op
import sqlalchemy as sa


revision = "4f7c1c2d9b31"
down_revision = "8c39a082881f"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("tasks", sa.Column("tracking_id", sa.String(length=50), nullable=True))
    op.create_index("ix_tasks_tracking_id", "tasks", ["tracking_id"], unique=True)
    op.add_column("subtasks", sa.Column("tracking_id", sa.String(length=70), nullable=True))
    op.create_index("ix_subtasks_tracking_id", "subtasks", ["tracking_id"], unique=True)


def downgrade() -> None:
    op.drop_index("ix_subtasks_tracking_id", table_name="subtasks")
    op.drop_column("subtasks", "tracking_id")
    op.drop_index("ix_tasks_tracking_id", table_name="tasks")
    op.drop_column("tasks", "tracking_id")
