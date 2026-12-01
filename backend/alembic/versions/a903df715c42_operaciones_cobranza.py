"""Conserva operaciones originales y añade eventos auditados de Cobranza."""

from alembic import op
import sqlalchemy as sa

revision = "a903df715c42"
down_revision = "ef39c7b24d10"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("cobranza_pagos") as pagos:
        pagos.add_column(sa.Column("estado", sa.String(24), nullable=False, server_default="REGISTRADO"))
        pagos.add_column(sa.Column("reemplaza_id", sa.Integer))
        pagos.create_foreign_key("fk_cobranza_pago_reemplazado", "cobranza_pagos", ["reemplaza_id"], ["id"])
    op.drop_index("uq_cobranza_beneficio_alumno_periodo", table_name="cobranza_pagos")
    op.create_index("uq_cobranza_pago_reemplazo", "cobranza_pagos", ["reemplaza_id"], unique=True)
    filtro = sa.text("beneficio_id IS NOT NULL AND estado != 'CANCELADO'")
    op.create_index("uq_cobranza_beneficio_alumno_periodo", "cobranza_pagos", ["matricula", "periodo"],
                    unique=True, postgresql_where=filtro, sqlite_where=filtro)
    op.create_table(
        "cobranza_eventos",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("pago_id", sa.Integer, sa.ForeignKey("cobranza_pagos.id"), nullable=False),
        sa.Column("tipo", sa.String(24), nullable=False),
        sa.Column("motivo", sa.String(80)),
        sa.Column("nota", sa.String(500), nullable=False),
        sa.Column("usuario_id", sa.Integer, sa.ForeignKey("usuarios.id", ondelete="SET NULL")),
        sa.Column("usuario", sa.String(200), nullable=False),
        sa.Column("fecha", sa.DateTime(timezone=True), nullable=False),
        sa.Column("turno_id", sa.Integer, sa.ForeignKey("cobranza_turnos.id")),
        sa.Column("importe_centavos", sa.Integer),
    )
    op.create_index("ix_cobranza_eventos_pago_id", "cobranza_eventos", ["pago_id"])
    op.create_index("ix_cobranza_eventos_turno_id", "cobranza_eventos", ["turno_id"])
    filtro = sa.text("tipo != 'ANOTACION'")
    op.create_index("uq_cobranza_evento_transicion", "cobranza_eventos", ["pago_id", "tipo"],
                    unique=True, postgresql_where=filtro, sqlite_where=filtro)


def downgrade():
    raise RuntimeError("La reversión de esta migración eliminaría el historial de operaciones de Cobranza.")
