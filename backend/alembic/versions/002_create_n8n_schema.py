"""create n8n schema

Revision ID: 002
Revises: 001
Create Date: 2024-01-02 00:00:00.000000
"""

from alembic import op

revision = "002"
down_revision = "001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # n8n will use its own schema in the shared postgres instance.
    # We just need to create the schema; n8n creates its own tables on first boot.
    op.execute("CREATE SCHEMA IF NOT EXISTS n8n")


def downgrade() -> None:
    op.execute("DROP SCHEMA IF EXISTS n8n CASCADE")
