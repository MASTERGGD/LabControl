"""Almacena el hash del PIN de autorización presencial de Finanzas."""

from alembic import op
import sqlalchemy as sa

revision = "7b642eb3d9af"
down_revision = "d461cba39f20"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("departamentos", sa.Column("pin_cancelaciones_hash", sa.String(255), nullable=True))


def downgrade():
    op.drop_column("departamentos", "pin_cancelaciones_hash")
