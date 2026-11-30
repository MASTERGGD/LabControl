"""Código público de verificación de recibos de Cobranza."""

from alembic import op
import sqlalchemy as sa

revision = "c80ba3d91ef2"
down_revision = "f19b4d820c35"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("cobranza_pagos", sa.Column("codigo_verificacion", sa.String(32), nullable=True))
    op.create_index("ix_cobranza_pagos_codigo_verificacion", "cobranza_pagos", ["codigo_verificacion"], unique=True)


def downgrade():
    op.drop_index("ix_cobranza_pagos_codigo_verificacion", table_name="cobranza_pagos")
    op.drop_column("cobranza_pagos", "codigo_verificacion")
