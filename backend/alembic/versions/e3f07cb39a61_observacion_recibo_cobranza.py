"""Guarda la observación original del recibo de Cobranza."""

from alembic import op
import sqlalchemy as sa

revision = "e3f07cb39a61"
down_revision = "bdac0ef19274"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("cobranza_pagos", sa.Column("observacion_recibo", sa.String(500), nullable=True))


def downgrade():
    op.drop_column("cobranza_pagos", "observacion_recibo")
