"""Conservar la composición confirmada de los cortes de caja."""

from alembic import op
import sqlalchemy as sa

revision = "41c4a5e8d912"
down_revision = "e3f07cb39a61"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("cobranza_turnos", sa.Column("corte_snapshot", sa.JSON(), nullable=True))


def downgrade():
    op.drop_column("cobranza_turnos", "corte_snapshot")
