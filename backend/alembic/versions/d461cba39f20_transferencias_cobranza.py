"""Permite registrar transferencias verificadas y sus devoluciones."""

from alembic import op
import sqlalchemy as sa

revision = "d461cba39f20"
down_revision = "a903df715c42"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("cobranza_pagos", sa.Column("referencia_normalizada", sa.String(512)))
    op.add_column("cobranza_pagos", sa.Column("transferencia_verificada", sa.Boolean()))
    op.add_column("cobranza_pagos", sa.Column("observaciones_transferencia", sa.String(500)))
    op.create_index("uq_cobranza_transferencia_referencia", "cobranza_pagos", ["referencia_normalizada"], unique=True)
    op.add_column("cobranza_eventos", sa.Column("referencia_bancaria", sa.String(120)))


def downgrade():
    raise RuntimeError("Revertir esta migración eliminaría información bancaria auditada de Cobranza.")
