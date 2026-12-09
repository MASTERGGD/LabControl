import datetime

from sqlalchemy.orm import Session

from models.calendario_academico import CalendarioAcademico, EventoCalendarioAcademico


PLAZO_CAPTURA_EXTEMPORANEA = datetime.timedelta(days=7)


def calendario_oficial_publicado(db: Session, periodo_id: int):
    return db.query(CalendarioAcademico).filter(
        CalendarioAcademico.periodo_id == periodo_id,
        (CalendarioAcademico.estado == "PUBLICADO") | ((CalendarioAcademico.estado == "CERRADO") & CalendarioAcademico.publicado_en.isnot(None)),
    ).first()


def ultimo_fin_calendario(eventos, tipo: str):
    return eventos.filter(
        EventoCalendarioAcademico.tipo == tipo,
    ).order_by(EventoCalendarioAcademico.fecha_fin.desc()).first()


def limites_proyeccion_lectiva(db: Session, periodo_id: int):
    calendario = calendario_oficial_publicado(db, periodo_id)
    if not calendario:
        return None, None
    eventos = db.query(EventoCalendarioAcademico).filter_by(
        calendario_id=calendario.id, activo=True,
    )
    inicio = eventos.filter_by(tipo="INICIO_CUATRIMESTRE").order_by(
        EventoCalendarioAcademico.fecha_inicio,
    ).first()
    limites = [
        evento.fecha_fin
        for tipo in ("FIN_ACTIVIDADES_ACADEMICAS", "FIN_CUATRIMESTRE")
        if (evento := ultimo_fin_calendario(eventos, tipo)) is not None
    ]
    return inicio.fecha_inicio if inicio else None, min(limites, default=None)


def estado_fecha_academica(db: Session, periodo_id: int | None, fecha: datetime.date) -> dict:
    """Resuelve si una fecha programada exige asistencia.

    Sin calendario publicado se conserva el comportamiento histórico. Cuando hay
    eventos superpuestos, cualquier suspensión prevalece; una reposición explícita
    que requiere asistencia prevalece únicamente si no hay suspensión.
    """
    base = {
        "es_lectiva": True,
        "requiere_asistencia": True,
        "permite_iniciar_clase": True,
        "genera_alertas": True,
        "motivo": None,
        "tipo": None,
        "evento_id": None,
        "calendario_publicado": False,
    }
    if not periodo_id:
        return base
    calendario = calendario_oficial_publicado(db, periodo_id)
    if not calendario:
        return base
    base["calendario_publicado"] = True
    inicio_cuatrimestre = db.query(EventoCalendarioAcademico).filter(
        EventoCalendarioAcademico.calendario_id == calendario.id,
        EventoCalendarioAcademico.activo == True,
        EventoCalendarioAcademico.tipo == "INICIO_CUATRIMESTRE",
    ).order_by(EventoCalendarioAcademico.fecha_inicio.asc()).first()
    if inicio_cuatrimestre and fecha < inicio_cuatrimestre.fecha_inicio:
        return {
            "es_lectiva": False,
            "requiere_asistencia": False,
            "permite_iniciar_clase": False,
            "genera_alertas": False,
            "motivo": f"Antes del inicio de cuatrimestre ({inicio_cuatrimestre.fecha_inicio.strftime('%d/%m/%Y')})",
            "tipo": "ANTES_INICIO_CUATRIMESTRE",
            "evento_id": inicio_cuatrimestre.id,
            "calendario_publicado": True,
        }
    eventos = db.query(EventoCalendarioAcademico).filter(
        EventoCalendarioAcademico.calendario_id == calendario.id,
        EventoCalendarioAcademico.activo == True,
        EventoCalendarioAcademico.fecha_inicio <= fecha,
        EventoCalendarioAcademico.fecha_fin >= fecha,
    ).order_by(EventoCalendarioAcademico.id.desc()).all()
    if not eventos:
        return base
    restrictivos = [e for e in eventos if not e.requiere_asistencia or not e.permite_iniciar_clase]
    evento = restrictivos[0] if restrictivos else eventos[0]
    return {
        "es_lectiva": evento.requiere_asistencia,
        "requiere_asistencia": evento.requiere_asistencia,
        "permite_iniciar_clase": evento.permite_iniciar_clase,
        "genera_alertas": evento.genera_alertas,
        "motivo": evento.titulo,
        "tipo": evento.tipo,
        "evento_id": evento.id,
        "calendario_publicado": True,
    }
