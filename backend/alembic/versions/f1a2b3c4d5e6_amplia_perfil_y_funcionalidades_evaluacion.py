"""Amplía la encuesta institucional sin alterar versiones ya respondidas."""
import json
from alembic import op
import sqlalchemy as sa

revision = "f1a2b3c4d5e7"
down_revision = "f0a1b2c3d4e5"
branch_labels = None
depends_on = None

def upgrade():
    conn = op.get_bind()
    rows = conn.execute(sa.text("SELECT id, preguntas FROM evaluaciones WHERE clave = :clave AND estado = 'BORRADOR' AND NOT EXISTS (SELECT 1 FROM evaluaciones_participaciones p WHERE p.evaluacion_id = evaluaciones.id)"), {"clave": "SIGA-EXPERIENCIA-2026"}).mappings().all()
    funciones = ["Docente", "Tutor académico", "Responsable de tutorías", "Responsable de laboratorio", "Responsable de inventarios", "Presidente de academia", "Responsable de departamento", "Personal administrativo", "Personal de Finanzas", "Personal directivo", "Otra"]
    modulos = ["Inicio y agenda", "Horarios y reservaciones", "Actividades docentes", "Tutorías y seguimiento", "Comunicados", "Espacios institucionales", "Inventario y mantenimiento", "Cobranza", "Servicios escolares", "Calendario académico", "Todavía no he utilizado funcionalidades"]
    for row in rows:
        preguntas = row["preguntas"] if isinstance(row["preguntas"], list) else json.loads(row["preguntas"] or "[]")
        if len(preguntas) != 18: continue
        nuevas = []
        for p in preguntas:
            p = dict(p); numero = int(str(p.get("id", "p0")).lstrip("p") or 0)
            if numero == 1:
                p.update(id="p1", texto="¿Qué funciones desempeña actualmente dentro de la universidad?", tipo="multiple", opciones=funciones)
            elif numero >= 3:
                p["id"] = f"p{numero + 1}"
            nuevas.append(p)
        nuevas.insert(2, {"id": "p3", "texto": "¿Qué módulos o funcionalidades de SIGA ha utilizado durante este cuatrimestre?", "tipo": "multiple", "opciones": modulos})
        conn.execute(sa.text("UPDATE evaluaciones SET preguntas = CAST(:preguntas AS JSON) WHERE id = :id"), {"preguntas": json.dumps(nuevas, ensure_ascii=False), "id": row["id"]})

def downgrade():
    # No se revierte una versión evaluable para evitar perder preguntas nuevas.
    pass
