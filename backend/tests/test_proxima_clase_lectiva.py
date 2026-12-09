import datetime

import pytest

from models.calendario_academico import CalendarioAcademico, EventoCalendarioAcademico
from models.catalogo import PeriodoEscolar
from models.cierre_academico import CierreAcademicoPeriodo
from routers import docencia
from tests.test_cierre_academico import _escenario


def _evento(db, calendario, tipo, inicio, fin=None, lectivo=True):
    db.add(EventoCalendarioAcademico(
        calendario_id=calendario.id, tipo=tipo, titulo=tipo,
        fecha_inicio=datetime.date.fromisoformat(inicio),
        fecha_fin=datetime.date.fromisoformat(fin or inicio),
        activo=True, requiere_asistencia=lectivo, permite_iniciar_clase=lectivo,
        creado_por_id=calendario.creado_por_id,
    ))


@pytest.mark.parametrize(
    "ahora,fin_lectivo,fin_periodo,estado,calendario_estado,carga_estado,esperado,fecha",
    [
        ("12-06T18:00", None, "12-18", None, "PUBLICADO", "ACTIVO", "PROGRAMADA", "2026-12-07"),
        ("12-08T18:00", None, "12-18", None, "PUBLICADO", "ACTIVO", "SIN_CLASES_RESTANTES", None),
        ("12-07T07:59", "12-07", "12-18", None, "PUBLICADO", "ACTIVO", "PROGRAMADA", "2026-12-07"),
        ("12-07T08:00", "12-07", "12-18", None, "PUBLICADO", "ACTIVO", "SIN_CLASES_RESTANTES", None),
        ("12-07T09:00", "12-23", "12-18", None, "PUBLICADO", "ACTIVO", "SIN_CLASES_RESTANTES", None),
        ("12-08T18:00", None, "12-18", "PRECIERRE", "PUBLICADO", "ACTIVO", "SIN_CLASES_RESTANTES", None),
        ("12-08T18:00", None, "12-18", "CONFIRMACION", "PUBLICADO", "ACTIVO", "SIN_CLASES_RESTANTES", None),
        ("12-06T18:00", None, "12-18", "CERRADO", "PUBLICADO", "ACTIVO", "PERIODO_CERRADO", None),
        ("12-06T18:00", None, None, None, "PUBLICADO", "ACTIVO", "SIN_LIMITE_OFICIAL", None),
        ("12-06T18:00", None, "12-18", None, "BORRADOR", "ACTIVO", "SIN_LIMITE_OFICIAL", None),
        ("12-06T18:00", None, "12-18", None, "PUBLICADO", "RETIRADA", "SIN_CARGAS", None),
        ("12-06T18:00", None, "12-18", None, "PUBLICADO", "BORRADOR", "SIN_CARGAS", None),
        ("01-02T18:00", None, "12-18", None, "PUBLICADO", "ACTIVO", "SIN_CARGAS", None),
        ("12-29T18:00", None, None, None, "PUBLICADO", "ACTIVO", "SIN_CLASES_RESTANTES", None),
    ],
)
def test_proxima_clase_respeta_limites(
    db, monkeypatch, ahora, fin_lectivo, fin_periodo, estado, calendario_estado, carga_estado, esperado, fecha,
):
    admin, docente, periodo, carga = _escenario(db)
    periodo.clave = "SEP-DIC 2026"
    periodo_siguiente = PeriodoEscolar(clave="ENE-ABR 2027", activo=True, es_actual=False)
    carga.dia_semana = 0
    carga.estado = carga_estado
    calendario = CalendarioAcademico(periodo_id=periodo.id, estado=calendario_estado, creado_por_id=admin.id)
    db.add_all([calendario, periodo_siguiente])
    db.flush()
    _evento(db, calendario, "INICIO_CUATRIMESTRE", "2026-09-01")
    _evento(db, calendario, "EXAMENES_EXTRAORDINARIOS", "2026-12-08", "2026-12-18", lectivo=False)
    _evento(db, calendario, "REPOSICION", "2026-12-21")
    if fin_lectivo:
        _evento(db, calendario, "FIN_ACTIVIDADES_ACADEMICAS", f"2026-{fin_lectivo}")
    if fin_periodo:
        _evento(db, calendario, "FIN_CUATRIMESTRE", f"2026-{fin_periodo}")
    if ahora.startswith("12-29"):
        _evento(db, calendario, "FIN_CUATRIMESTRE", "2027-01-11")
    if estado:
        db.add(CierreAcademicoPeriodo(periodo_id=periodo.id, estado=estado, configurado_por_id=admin.id))
    db.commit()
    anio = 2027 if ahora.startswith("01") else 2026
    local = datetime.datetime.fromisoformat(f"{anio}-{ahora}").replace(tzinfo=docencia.MX)
    monkeypatch.setattr(docencia, "_ahora_mx", lambda: local)

    respuesta = docencia.dashboard_docente(db, docente)

    assert respuesta["estado_proxima_clase"] == esperado
    if fecha:
        assert respuesta["proxima_clase"]["fecha"] == fecha
        assert respuesta["proxima_clase"]["inicio"].endswith("-06:00")
    else:
        assert respuesta["proxima_clase"] is None
