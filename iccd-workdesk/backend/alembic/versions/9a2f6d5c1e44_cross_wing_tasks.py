"""Add cross-wing task marker.

Revision ID: 9a2f6d5c1e44
Revises: 4f7c1c2d9b31
Create Date: 2026-05-05 00:00:00.000000
"""

from alembic import op
import sqlalchemy as sa


revision = "9a2f6d5c1e44"
down_revision = "4f7c1c2d9b31"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("tasks", sa.Column("is_cross_wing", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.create_index("ix_tasks_is_cross_wing", "tasks", ["is_cross_wing"], unique=False)
    op.alter_column("tasks", "is_cross_wing", server_default=None)


def downgrade() -> None:
    op.drop_index("ix_tasks_is_cross_wing", table_name="tasks")
    op.drop_column("tasks", "is_cross_wing")
