"""Identidad de conceptos y vigencias del tabulador de Cobranza."""

from alembic import op
import sqlalchemy as sa

revision = "ed531af69c04"
down_revision = "da27b38fd651"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("cobranza_conceptos") as lote:
        lote.add_column(sa.Column("clave", sa.String(40), nullable=True))
        lote.add_column(sa.Column("categoria", sa.String(100), nullable=True))
        lote.add_column(sa.Column("descripcion", sa.String(500), nullable=True))
        lote.create_unique_constraint("uq_cobranza_concepto_clave", ["departamento_id", "clave"])
    op.create_table(
        "cobranza_tarifas",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("concepto_id", sa.Integer, sa.ForeignKey("cobranza_conceptos.id"), nullable=False),
        sa.Column("importe_centavos", sa.Integer, nullable=False),
        sa.Column("inicio", sa.Date, nullable=False),
        sa.Column("fin", sa.Date, nullable=True),
        sa.CheckConstraint("importe_centavos > 0", name="ck_cobranza_tarifa_importe"),
        sa.CheckConstraint("fin IS NULL OR fin >= inicio", name="ck_cobranza_tarifa_fechas"),
        sa.UniqueConstraint("concepto_id", "inicio", name="uq_cobranza_tarifa_inicio"),
    )


def downgrade():
    op.drop_table("cobranza_tarifas")
    with op.batch_alter_table("cobranza_conceptos") as lote:
        lote.drop_constraint("uq_cobranza_concepto_clave", type_="unique")
        lote.drop_column("descripcion")
        lote.drop_column("categoria")
        lote.drop_column("clave")
