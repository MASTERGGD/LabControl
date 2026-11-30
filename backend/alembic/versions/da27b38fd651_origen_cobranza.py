"""Área de origen de los servicios y de los nuevos cobros."""

from alembic import op
import sqlalchemy as sa

revision = "da27b38fd651"
down_revision = "c80ba3d91ef2"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("cobranza_conceptos") as lote:
        lote.add_column(sa.Column("origen_departamento_id", sa.Integer, nullable=True))
        lote.create_foreign_key("fk_cobranza_concepto_origen", "departamentos",
                               ["origen_departamento_id"], ["id"], ondelete="SET NULL")
    op.add_column("cobranza_pagos", sa.Column("origen_departamento", sa.String(150), nullable=True))


def downgrade():
    op.drop_column("cobranza_pagos", "origen_departamento")
    with op.batch_alter_table("cobranza_conceptos") as lote:
        lote.drop_constraint("fk_cobranza_concepto_origen", type_="foreignkey")
        lote.drop_column("origen_departamento_id")
