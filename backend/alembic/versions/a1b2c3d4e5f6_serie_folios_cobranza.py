"""Prepara la serie institucional de folios de Cobranza.

La fila inicial queda inactiva para permitir activación controlada posterior.
"""
from alembic import op
import sqlalchemy as sa

revision = "a1b2c3d4e5f6"
down_revision = ("z7a8b9c0d1e2", "9ef1bfa65210")
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "cobranza_series_folio",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("prefijo", sa.String(length=20), nullable=False),
        sa.Column("siguiente_consecutivo", sa.BigInteger(), nullable=False),
        sa.Column("fecha_efectiva", sa.DateTime(timezone=True), nullable=False),
        sa.Column("activa", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("activada_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("activada_por_id", sa.Integer(), nullable=True),
        sa.ForeignKeyConstraint(["activada_por_id"], ["usuarios.id"], ondelete="SET NULL"),
    )
    op.add_column("cobranza_pagos", sa.Column("folio", sa.String(length=64), nullable=True))
    op.create_index("ix_cobranza_pagos_folio", "cobranza_pagos", ["folio"], unique=True)
    op.execute(sa.text(
        "INSERT INTO cobranza_series_folio "
        "(id, prefijo, siguiente_consecutivo, fecha_efectiva, activa) "
        "VALUES (1, 'UTECAN-', 12990, '2026-12-16T00:00:00-06:00', false)"
    ))


def downgrade():
    op.drop_index("ix_cobranza_pagos_folio", table_name="cobranza_pagos")
    op.drop_column("cobranza_pagos", "folio")
    op.drop_table("cobranza_series_folio")
