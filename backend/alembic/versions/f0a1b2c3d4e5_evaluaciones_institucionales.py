"""Módulo base de evaluaciones institucionales."""
from alembic import op
import sqlalchemy as sa

revision = "f0a1b2c3d4e5"
down_revision = "a1b2c3d4e5f6"
branch_labels = None
depends_on = None

def upgrade():
    op.create_table("evaluaciones",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("clave", sa.String(120), nullable=False),
        sa.Column("titulo", sa.String(240), nullable=False),
        sa.Column("descripcion", sa.Text()),
        sa.Column("estado", sa.Enum("BORRADOR", "PROGRAMADA", "ACTIVA", "FINALIZADA", name="estadoevaluacion"), nullable=False),
        sa.Column("fecha_inicio", sa.DateTime()), sa.Column("fecha_fin", sa.DateTime()),
        sa.Column("perfiles", sa.JSON(), nullable=False), sa.Column("preguntas", sa.JSON(), nullable=False),
        sa.Column("creado_por_id", sa.Integer(), sa.ForeignKey("usuarios.id")),
        sa.Column("creado_en", sa.DateTime(), nullable=False), sa.UniqueConstraint("clave"))
    op.create_table("evaluaciones_participaciones",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("evaluacion_id", sa.Integer(), sa.ForeignKey("evaluaciones.id", ondelete="CASCADE"), nullable=False),
        sa.Column("usuario_id", sa.Integer(), sa.ForeignKey("usuarios.id", ondelete="CASCADE"), nullable=False),
        sa.Column("respondida_en", sa.DateTime(), nullable=False),
        sa.UniqueConstraint("evaluacion_id", "usuario_id", name="uq_evaluacion_usuario"))
    op.create_table("evaluaciones_respuestas",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("evaluacion_id", sa.Integer(), sa.ForeignKey("evaluaciones.id", ondelete="CASCADE"), nullable=False),
        sa.Column("pregunta_id", sa.String(80), nullable=False), sa.Column("valor", sa.Text()),
        sa.Column("opcion", sa.String(160)), sa.Column("respondida_en", sa.DateTime(), nullable=False))
    op.create_index("ix_evaluaciones_clave", "evaluaciones", ["clave"])
    op.create_index("ix_evaluaciones_respuestas_evaluacion_id", "evaluaciones_respuestas", ["evaluacion_id"])

def downgrade():
    op.drop_index("ix_evaluaciones_respuestas_evaluacion_id", table_name="evaluaciones_respuestas")
    op.drop_table("evaluaciones_respuestas"); op.drop_table("evaluaciones_participaciones")
    op.drop_index("ix_evaluaciones_clave", table_name="evaluaciones"); op.drop_table("evaluaciones")
    sa.Enum(name="estadoevaluacion").drop(op.get_bind(), checkfirst=True)
