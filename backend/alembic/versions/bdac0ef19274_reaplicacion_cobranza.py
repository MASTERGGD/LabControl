"""Identifica recibos emitidos con saldo reaplicado."""

from alembic import op
import sqlalchemy as sa

revision = "bdac0ef19274"
down_revision = "7b642eb3d9af"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("cobranza_pagos", sa.Column("reaplicado", sa.Boolean(), nullable=False, server_default=sa.false()))


def downgrade():
    raise RuntimeError("La reaplicación debe conservar su trazabilidad.")
