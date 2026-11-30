"""Catálogo de beneficios y respaldo histórico en recibos."""

from alembic import op
import sqlalchemy as sa

revision = "ef39c7b24d10"
down_revision = "f5a142cb701e"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "cobranza_beneficios",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("concepto_id", sa.Integer, sa.ForeignKey("cobranza_conceptos.id"), nullable=False),
        sa.Column("clave", sa.String(40), nullable=False),
        sa.Column("nombre", sa.String(150), nullable=False),
        sa.Column("puntos_base", sa.Integer),
        sa.Column("area_responsable", sa.String(150), nullable=False),
        sa.Column("requisitos", sa.String(500)),
        sa.Column("inicio", sa.Date, nullable=False),
        sa.Column("fin", sa.Date),
        sa.Column("activo", sa.Boolean, nullable=False),
        sa.UniqueConstraint("concepto_id", "clave", name="uq_cobranza_beneficio_clave"),
    )
    filtro = sa.text("beneficio_id IS NOT NULL")
    with op.batch_alter_table("cobranza_pagos") as pagos:
        pagos.add_column(sa.Column("beneficio_id", sa.Integer))
        pagos.add_column(sa.Column("beneficio", sa.JSON))
        pagos.create_foreign_key("fk_cobranza_pago_beneficio", "cobranza_beneficios", ["beneficio_id"], ["id"])
        pagos.create_index("uq_cobranza_beneficio_alumno_periodo", ["matricula", "periodo"],
                           unique=True, postgresql_where=filtro, sqlite_where=filtro)


def downgrade():
    with op.batch_alter_table("cobranza_pagos") as pagos:
        pagos.drop_index("uq_cobranza_beneficio_alumno_periodo")
        pagos.drop_constraint("fk_cobranza_pago_beneficio", type_="foreignkey")
        pagos.drop_column("beneficio")
        pagos.drop_column("beneficio_id")
    op.drop_table("cobranza_beneficios")
