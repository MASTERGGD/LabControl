import datetime as dt

import pytest
from fastapi import HTTPException

from models.calendario_academico import CalendarioAcademico
from models.cierre_academico import CierreAcademicoPeriodo, RevisionSesionVencida
from models.catalogo import GrupoAcademico, PeriodoEscolar
from models.docencia import CargaDocente, ClaseDocente
from routers import docencia
from tests.test_cierre_academico import _escenario
from tests.test_proxima_clase_lectiva import _evento


def _configurar(db, monkeypatch, fecha, con_limite=True, restrictivo=False, cerrado=False):
    admin, docente, periodo, carga = _escenario(db)
    periodo.clave = "SEP-DIC 2026"
    carga.dia_semana = fecha.weekday()
    calendario = CalendarioAcademico(periodo_id=periodo.id, estado="PUBLICADO", creado_por_id=admin.id)
    db.add(calendario)
    db.flush()
    _evento(db, calendario, "INICIO_CUATRIMESTRE", "2026-09-01")
    if con_limite:
        _evento(db, calendario, "FIN_ACTIVIDADES_ACADEMICAS", "2026-12-18")
        _evento(db, calendario, "FIN_CUATRIMESTRE", "2026-12-22")
    if restrictivo:
        _evento(db, calendario, "SUSPENSION", fecha.isoformat(), lectivo=False)
    if cerrado:
        db.add(CierreAcademicoPeriodo(periodo_id=periodo.id, estado="CERRADO", configurado_por_id=admin.id))
    db.commit()
    reloj = [dt.datetime.combine(fecha, dt.time(8), tzinfo=docencia.MX)]
    monkeypatch.setattr(docencia, "_ahora_mx", lambda: reloj[0])
    monkeypatch.setattr(docencia, "_validar_dispositivo_captura_offline", lambda *args: None)
    return docente, carga, reloj


@pytest.mark.parametrize("dia,limite,restrictivo,cerrado,permitido", [
    (18, True, False, False, True),
    (19, True, False, False, False),
    (17, True, True, False, False),
    (18, True, False, True, False),
    (19, False, False, False, True),
])
def test_inicio_ordinario_en_limite(db, monkeypatch, dia, limite, restrictivo, cerrado, permitido):
    fecha = dt.date(2026, 12, dia)
    docente, carga, _ = _configurar(db, monkeypatch, fecha, limite, restrictivo, cerrado)
    jornada = docencia.clases_de_hoy(db, docente)
    if dia == 19 and limite:
        assert jornada[0]["motivo_fin_lectivo"] == docencia.AVISO_FIN_LECTIVO
        paquete = docencia.paquete_offline_docente(db, docente)
        assert paquete["operacion"]["jornada"][0]["estado"] == "NO_LECTIVA"
        assert paquete["operacion"]["motivo_fin_lectivo"] == docencia.AVISO_FIN_LECTIVO
    elif not limite:
        assert jornada[0]["aviso_limite_lectivo"] == docencia.AVISO_SIN_LIMITE_LECTIVO
    if permitido:
        assert docencia.iniciar_clase(carga.id, db, docente)["fecha"] == fecha.isoformat()
    else:
        with pytest.raises(HTTPException) as rechazo:
            docencia.iniciar_clase(carga.id, db, docente)
        assert rechazo.value.status_code == 409
        assert db.query(ClaseDocente).count() == 0


@pytest.mark.parametrize("dia,permitido", [(18, True), (19, False)])
def test_extemporanea_evalua_fecha_academica(db, monkeypatch, dia, permitido):
    fecha = dt.date(2026, 12, dia)
    docente, carga, reloj = _configurar(db, monkeypatch, fecha)
    reloj[0] += dt.timedelta(days=2)
    disponibles = docencia.capturas_extemporaneas_disponibles(db, docente)
    assert any(item["fecha"] == fecha.isoformat() for item in disponibles) == permitido
    captura = docencia.CapturaExtemporaneaInput(fecha=fecha, motivo="Captura sintetica de prueba")
    if permitido:
        assert docencia.crear_captura_extemporanea(carga.id, captura, db, docente)["fecha"] == fecha.isoformat()
    else:
        db.add(RevisionSesionVencida(
            carga_id=carga.id, fecha=fecha, docente_id=docente.id, estado="AUTORIZADA",
            autorizada_hasta=dt.datetime(2099, 1, 1), historial=[],
        ))
        db.commit()
        with pytest.raises(HTTPException, match=docencia.AVISO_FIN_LECTIVO):
            docencia.crear_captura_extemporanea(carga.id, captura, db, docente)
        declaracion = docencia.ClaseNoImpartidaInput(fecha=fecha, motivo="Declaracion sintetica")
        with pytest.raises(HTTPException, match=docencia.AVISO_FIN_LECTIVO):
            docencia.declarar_clase_no_impartida(carga.id, declaracion, db, docente)
        assert db.query(ClaseDocente).count() == 0


@pytest.mark.parametrize("dia,permitido", [(18, True), (19, False)])
def test_sincronizacion_evalua_fecha_academica_y_conserva_reintento(db, monkeypatch, dia, permitido):
    fecha = dt.date(2026, 12, dia)
    docente, carga, reloj = _configurar(db, monkeypatch, fecha)
    captura = docencia.InicioOfflineInput(fecha=fecha, capturada_en=reloj[0])
    reloj[0] += dt.timedelta(days=2)
    if permitido:
        primero = docencia.iniciar_clase_offline(carga.id, None, captura, db, docente)
        segundo = docencia.iniciar_clase_offline(carga.id, None, captura, db, docente)
        assert primero["id"] == segundo["id"]
        assert db.query(ClaseDocente).count() == 1
    else:
        with pytest.raises(HTTPException, match=docencia.AVISO_FIN_LECTIVO):
            docencia.iniciar_clase_offline(carga.id, None, captura, db, docente)
        assert db.query(ClaseDocente).count() == 0


def test_retiro_sucesora_y_siguiente_periodo(db, monkeypatch):
    fecha = dt.date(2026, 12, 19)
    docente, carga, reloj = _configurar(db, monkeypatch, fecha)
    carga.estado = "RETIRADO"
    carga.activo = False
    siguiente = PeriodoEscolar(clave="ENE-ABR 2027", activo=True, es_actual=False)
    db.add(siguiente)
    db.flush()
    grupo = GrupoAcademico(periodo_id=siguiente.id, carrera="TIEID", cuatrimestre=4, grupo="A", activo=True)
    db.add(grupo)
    db.flush()
    sucesora = CargaDocente(
        docente_id=docente.id, periodo_id=siguiente.id, grupo_academico_id=grupo.id,
        carga_linaje_id=carga.id, tipo_actividad="CLASE", actividad_nombre="Materia siguiente",
        dia_semana=0, hora_inicio="08:00", hora_fin="09:00", estado="ACTIVO", activo=True,
    )
    db.add(sucesora)
    db.commit()
    with pytest.raises(HTTPException) as rechazo:
        docencia.iniciar_clase(carga.id, db, docente)
    assert rechazo.value.status_code == 404
    reloj[0] = dt.datetime(2027, 1, 4, 8, tzinfo=docencia.MX)
    resultado = docencia.iniciar_clase(sucesora.id, db, docente)
    assert resultado["fecha"] == "2027-01-04"
    assert db.query(ClaseDocente).one().carga_docente_id == sucesora.id
