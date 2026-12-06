"""Compatibilidad de beneficios con múltiples conceptos."""

import sqlalchemy as sa
from alembic import op

revision = "9ef1bfa65210"
down_revision = "41c4a5e8d912"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("cobranza_beneficios") as lote:
        lote.add_column(sa.Column("departamento_id", sa.Integer(), nullable=True))
        lote.create_foreign_key("fk_beneficio_departamento", "departamentos", ["departamento_id"], ["id"])
        lote.alter_column("concepto_id", existing_type=sa.Integer(), nullable=True)
        lote.drop_constraint("uq_cobranza_beneficio_clave", type_="unique")
    op.execute("""
        UPDATE cobranza_beneficios
        SET departamento_id = (
            SELECT departamento_id FROM cobranza_conceptos
            WHERE id = cobranza_beneficios.concepto_id
        )
    """)
    with op.batch_alter_table("cobranza_beneficios") as lote:
        lote.alter_column("departamento_id", existing_type=sa.Integer(), nullable=False)
    op.create_table(
        "cobranza_beneficio_conceptos",
        sa.Column("beneficio_id", sa.Integer(), sa.ForeignKey("cobranza_beneficios.id"), primary_key=True),
        sa.Column("concepto_id", sa.Integer(), sa.ForeignKey("cobranza_conceptos.id"), primary_key=True),
    )
    op.create_index("ix_cobranza_beneficio_conceptos_concepto_id", "cobranza_beneficio_conceptos", ["concepto_id"])
    op.execute("""
        INSERT INTO cobranza_beneficio_conceptos (beneficio_id, concepto_id)
        SELECT id, concepto_id FROM cobranza_beneficios
    """)


def downgrade():
    cambios = op.get_bind().scalar(sa.text("""
        SELECT COUNT(*)
        FROM cobranza_beneficios b
        WHERE b.concepto_id IS NULL
           OR NOT EXISTS (SELECT 1 FROM cobranza_beneficio_conceptos c
                          WHERE c.beneficio_id = b.id AND c.concepto_id = b.concepto_id)
           OR EXISTS (SELECT 1 FROM cobranza_beneficio_conceptos c
                      WHERE c.beneficio_id = b.id AND c.concepto_id <> b.concepto_id)
    """))
    if cambios:
        raise RuntimeError("El esquema anterior no puede conservar las compatibilidades actuales.")
    op.drop_table("cobranza_beneficio_conceptos")
    with op.batch_alter_table("cobranza_beneficios") as lote:
        lote.create_unique_constraint("uq_cobranza_beneficio_clave", ["concepto_id", "clave"])
        lote.alter_column("concepto_id", existing_type=sa.Integer(), nullable=False)
        lote.drop_constraint("fk_beneficio_departamento", type_="foreignkey")
        lote.drop_column("departamento_id")
