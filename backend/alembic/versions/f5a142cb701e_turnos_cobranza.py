"""Turnos y cortes de caja. Los recibos anteriores conservan turno nulo."""

from alembic import op
import sqlalchemy as sa

revision = "f5a142cb701e"
down_revision = "ed531af69c04"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "cobranza_turnos",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("departamento_id", sa.Integer, sa.ForeignKey("departamentos.id"), nullable=False),
        sa.Column("cajero_id", sa.Integer, sa.ForeignKey("usuarios.id", ondelete="SET NULL")),
        sa.Column("cajero", sa.String(200), nullable=False),
        sa.Column("operacion", sa.String(36), nullable=False),
        sa.Column("fondo_centavos", sa.BigInteger, nullable=False),
        sa.Column("abierto_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("nota_apertura", sa.String(500)),
        sa.Column("cerrado_en", sa.DateTime(timezone=True)),
        sa.Column("cobros_corte_centavos", sa.BigInteger),
        sa.Column("recibos_corte", sa.Integer),
        sa.Column("contado_centavos", sa.BigInteger),
        sa.Column("nota_corte", sa.String(500)),
        sa.Column("denominaciones", sa.JSON),
        sa.UniqueConstraint("departamento_id", "operacion", name="uq_cobranza_apertura_operacion"),
    )
    abiertos = sa.text("cerrado_en IS NULL")
    op.create_index("uq_cobranza_turno_abierto", "cobranza_turnos", ["departamento_id"],
                    unique=True, postgresql_where=abiertos, sqlite_where=abiertos)
    op.create_index("ix_cobranza_turnos_departamento_id", "cobranza_turnos", ["departamento_id", "id"])
    with op.batch_alter_table("cobranza_pagos") as pagos:
        pagos.add_column(sa.Column("turno_id", sa.Integer, nullable=True))
        pagos.create_foreign_key("fk_cobranza_pago_turno", "cobranza_turnos", ["turno_id"], ["id"])
        pagos.create_index("ix_cobranza_pagos_turno_id", ["turno_id"])


def downgrade():
    with op.batch_alter_table("cobranza_pagos") as pagos:
        pagos.drop_index("ix_cobranza_pagos_turno_id")
        pagos.drop_constraint("fk_cobranza_pago_turno", type_="foreignkey")
        pagos.drop_column("turno_id")
    op.drop_table("cobranza_turnos")
