import datetime as dt
from concurrent.futures import ThreadPoolExecutor
from os import environ
from threading import Barrier

import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from database import Base
from models.cierre_academico import ConfirmacionCargaDocente, CierreAcademicoPeriodo
from models.catalogo import CatalogoAlumno
from models.docencia import AsistenciaDocente, CargaDocente, ClaseDocente
from models.departamento import Departamento
from models.laboratorio import Laboratorio
from models.usuario import RolUsuario
from models.sesion import SesionClase
from routers import cierre_academico as cierre
from routers.docencia import historial_clases
from tests.conftest import auth_headers, get_token
from tests.test_cierre_academico import _escenario


def preparar(db, *, inactivo=False):
    admin, docente, periodo, primera = _escenario(db)
    docente.activo = not inactivo
    segunda = CargaDocente(
        docente_id=docente.id, periodo_id=periodo.id, grupo_academico_id=primera.grupo_academico_id,
        tipo_actividad="CLASE", actividad_nombre="Otra carga", dia_semana=2,
        hora_inicio="08:00", hora_fin="09:00", estado="ACTIVO", activo=True,
    )
    hoy = cierre._hoy()
    cierre_periodo = CierreAcademicoPeriodo(
        periodo_id=periodo.id, configurado_por_id=admin.id, estado="CONFIRMACION",
        confirmacion_inicio=hoy - dt.timedelta(days=3), confirmacion_fin=hoy - dt.timedelta(days=1),
    )
    db.add_all([segunda, cierre_periodo])
    db.commit()
    return admin, docente, periodo, primera, segunda


def solicitud(periodo, cargas, huella=None):
    return cierre.CierreAdministrativoMultipleIn(
        periodo_id=periodo.id, cargas=[carga.id for carga in cargas],
        motivo="Adopción parcial documentada", vista_previa=huella,
    )


def test_lote_preserva_clases_y_permite_cierre(db):
    admin, docente, periodo, primera, segunda = preparar(db)
    hoy = cierre._hoy()
    abiertas = [
        ClaseDocente(carga_docente_id=primera.id, fecha=hoy, estado="ABIERTA", tema_impartido="Borrador"),
        ClaseDocente(carga_docente_id=segunda.id, fecha=hoy, estado="CORRECCION", tema_impartido="Original"),
    ]
    db.add_all(abiertas)
    db.commit()
    alumno = CatalogoAlumno(matricula="FICT-01", apellido_paterno="Alumno", apellido_materno="De prueba", nombres="Sintético", carrera="TIEID", cuatrimestre=3, grupo="A", periodo=periodo.clave, activo=True)
    db.add(alumno)
    db.flush()
    parcial = AsistenciaDocente(clase_docente_id=abiertas[0].id, alumno_id=alumno.id, estado="RETARDO", observacion="Registro parcial original")
    db.add(parcial)
    db.commit()
    estados_originales = [(clase.estado, clase.tema_impartido, clase.carga_docente_id) for clase in abiertas]

    entradas = solicitud(periodo, [primera, segunda])
    vista = cierre.cerrar_cargas(entradas, db, admin)
    assert db.query(ConfirmacionCargaDocente).count() == 0
    assert [fila["sesiones_activas"][0]["estado"] for fila in vista["cargas"]] == ["ABIERTA", "CORRECCION"]
    confirmacion = entradas.model_copy(update={"vista_previa": vista["vista_previa"]})
    for _ in range(2):
        resultado = cierre.cerrar_cargas(confirmacion, db, admin)
        assert resultado["resueltas"] == 2
        assert resultado["operaciones_academicas_activas"] == 0
    filas = db.query(ConfirmacionCargaDocente).all()
    assert len({fila.cierre_administrativo["lote_id"] for fila in filas}) == 1
    assert [clase["estado"] for clase in historial_clases(db, docente)] == ["RESUELTA_ADMINISTRATIVA"] * 2
    laboratorio = Laboratorio(nombre="Laboratorio sintético", activo=True)
    db.add(laboratorio)
    db.flush()
    sesion = SesionClase(
        clase_docente_id=abiertas[0].id, laboratorio_id=laboratorio.id, docente_id=docente.id,
        codigo_sesion="TRANSICION-LAB", estado="ABIERTA",
    )
    db.add(sesion)
    db.commit()
    with pytest.raises(HTTPException, match="sesiones de laboratorio"):
        cierre.configurar(cierre.ConfiguracionIn(periodo_id=periodo.id, estado="CERRADO"), db, admin)
    db.rollback()
    sesion.estado = "CERRADA"
    db.commit()
    definitivo = cierre.configurar(cierre.ConfiguracionIn(periodo_id=periodo.id, estado="CERRADO"), db, admin)
    assert definitivo["reporte_final"]["administrativas"] == 2
    assert [(clase.estado, clase.tema_impartido, clase.carga_docente_id) for clase in abiertas] == estados_originales
    assert db.query(ClaseDocente).count() == 2
    db.refresh(parcial)
    assert db.query(AsistenciaDocente).count() == 1
    assert (parcial.estado, parcial.observacion, parcial.clase_docente_id) == ("RETARDO", "Registro parcial original", abiertas[0].id)


def test_lote_parcial_inactivo_y_vista_obsoleta(db):
    admin, docente, periodo, primera, segunda = preparar(db, inactivo=True)
    entrada = solicitud(periodo, [primera])
    with pytest.raises(HTTPException, match="Solo División"):
        cierre.cerrar_cargas(entrada, db, docente)
    vista = cierre.cerrar_cargas(entrada, db, admin)
    db.add(ClaseDocente(carga_docente_id=primera.id, fecha=cierre._hoy(), estado="ABIERTA"))
    db.commit()
    with pytest.raises(HTTPException, match="cambiaron"):
        cierre.cerrar_cargas(entrada.model_copy(update={"vista_previa": vista["vista_previa"]}), db, admin)
    assert db.query(ConfirmacionCargaDocente).count() == 0
    vista = cierre.cerrar_cargas(entrada, db, admin)
    salida = cierre.cerrar_cargas(entrada.model_copy(update={"vista_previa": vista["vista_previa"]}), db, admin)
    assert salida["resueltas"] == 1
    assert salida["total_cargas"] == 2
    with pytest.raises(HTTPException, match="ya fue resuelta"):
        cierre.cerrar_cargas(solicitud(periodo, [primera, segunda]), db, admin)
    cierre.cerrar_carga(segunda.id, cierre.CierreAdministrativoIn(motivo="Sin registro", folio="TEST"), db, admin)
    assert db.query(ConfirmacionCargaDocente).filter_by(carga_docente_id=segunda.id).one().cierre_administrativo["folio"] == "TEST"


def test_concurrencia_lote_postgresql():
    url = environ.get("SIGA_CIERRE_TEST_POSTGRES")
    if not url:
        pytest.skip("Requiere PostgreSQL sintético aislado")
    engine = create_engine(url)
    assert engine.url.host in {"127.0.0.1", "localhost"} and engine.url.database == "siga_cierre_transicion_test"
    Base.metadata.create_all(engine)
    sesiones = sessionmaker(bind=engine)
    try:
        with sesiones() as db:
            admin, _, periodo, primera, segunda = preparar(db)
            admin_id = admin.id
            entrada = solicitud(periodo, [primera, segunda])
            vista = cierre.cerrar_cargas(entrada, db, admin)
            entrada = entrada.model_copy(update={"vista_previa": vista["vista_previa"]})
        barrera = Barrier(2, timeout=10)

        def confirmar():
            with sesiones() as db:
                barrera.wait()
                return cierre.cerrar_cargas(entrada, db, db.get(type(admin), admin_id))["resueltas"]

        with ThreadPoolExecutor(max_workers=2) as ejecutor:
            assert list(ejecutor.map(lambda _: confirmar(), range(2))) == [2, 2]
        with sesiones() as db:
            filas = db.query(ConfirmacionCargaDocente).all()
            assert len(filas) == 2
            assert len({fila.cierre_administrativo["lote_id"] for fila in filas}) == 1
    finally:
        engine.dispose()


def test_division_resuelve_y_docente_conserva_historial(client, db):
    division, docente, periodo, primera, _ = preparar(db)
    area = Departamento(nombre="División de Carrera", clave="DC", responsable_id=division.id)
    db.add(area)
    db.flush()
    division.rol = RolUsuario.ADMINISTRATIVO
    division.departamento_id = area.id
    sesion = ClaseDocente(carga_docente_id=primera.id, fecha=cierre._hoy(), estado="CORRECCION", tema_impartido="Bitácora original")
    db.add(sesion)
    db.commit()
    admin_h = auth_headers(get_token(client, division.email, "Admin123!"))
    docente_h = auth_headers(get_token(client, docente.email, "Docente123!"))
    uri = "/cierre-academico/cierre-administrativo"
    cuerpo = {"periodo_id": periodo.id, "cargas": [primera.id], "motivo": "Transición de prueba"}
    vista = client.post(uri, json=cuerpo, headers=admin_h)
    assert vista.status_code == 200, vista.text
    aplicada = client.post(uri, json={**cuerpo, "vista_previa": vista.json()["vista_previa"]}, headers=admin_h)
    assert aplicada.status_code == 200, aplicada.text
    recarga = client.get("/cierre-academico", params={"periodo_id": periodo.id}, headers=admin_h)
    assert recarga.json()["resueltas"] == 1
    assert recarga.json()["operaciones_academicas_activas"] == 0
    consulta = client.get("/docencia/historial", headers=docente_h)
    assert consulta.json()[0]["estado"] == "RESUELTA_ADMINISTRATIVA"
    assert consulta.json()[0]["estado_original"] == "CORRECCION"
    rechazada = client.post(f"/docencia/clases/{sesion.id}/no-impartida", headers=docente_h,
                            json={"motivo": "Intento sintético", "requiere_reposicion": False})
    assert rechazada.status_code == 409, rechazada.text
    db.refresh(sesion)
    assert sesion.tema_impartido == "Bitácora original"
    assert sesion.estado == "CORRECCION"

def test_cierre_exige_resolver_clases_de_cargas_retiradas(db):
    admin, docente, periodo, original, sucesora = preparar(db)
    original.activo = False
    original.estado = "RETIRADO"
    sucesora.carga_linaje_id = original.id
    retirada = CargaDocente(
        docente_id=docente.id, periodo_id=periodo.id, grupo_academico_id=original.grupo_academico_id,
        tipo_actividad="CLASE", actividad_nombre="Sin sucesora", dia_semana=3,
        hora_inicio="08:00", hora_fin="09:00", estado="RETIRADO", activo=False,
    )
    db.add(retirada)
    db.flush()
    abierta = ClaseDocente(carga_docente_id=original.id, fecha=cierre._hoy(), estado="ABIERTA", tema_impartido="Bitácora original")
    correccion = ClaseDocente(carga_docente_id=retirada.id, fecha=cierre._hoy(), estado="CORRECCION", tema_impartido="Notas históricas")
    alumno = CatalogoAlumno(matricula="FICT-HIST", apellido_paterno="Alumno", apellido_materno="De prueba", nombres="Sintético", carrera="TIEID", cuatrimestre=3, grupo="A", periodo=periodo.clave, activo=True)
    db.add_all([abierta, correccion, alumno])
    db.flush()
    asistencia = AsistenciaDocente(clase_docente_id=correccion.id, alumno_id=alumno.id, estado="RETARDO", observacion="Evidencia original")
    db.add(asistencia)
    db.commit()
    cierre.cerrar_carga(sucesora.id, cierre.CierreAdministrativoIn(motivo="Carga operativa resuelta"), db, admin)
    tablero = cierre.obtener(periodo.id, db=db, current_user=admin)
    assert (tablero["total_cargas"], tablero["resueltas"], tablero["operaciones_academicas_activas"]) == (1, 1, 2)
    por_id = {fila["carga_id"]: fila for fila in tablero["operaciones_historicas"]}
    assert por_id[original.id]["sucesora"]["id"] == sucesora.id
    assert por_id[retirada.id]["sucesora"] is None
    cerrar = cierre.ConfiguracionIn(periodo_id=periodo.id, estado="CERRADO")
    with pytest.raises(HTTPException, match="clases abiertas o en corrección"):
        cierre.configurar(cerrar, db, admin)
    db.rollback()

    entrada = solicitud(periodo, [original, retirada]).model_copy(update={"historicas": True})
    vista = cierre.cerrar_cargas(entrada, db, admin)
    confirmacion = entrada.model_copy(update={"vista_previa": vista["vista_previa"]})
    for _ in range(2):
        salida = cierre.cerrar_cargas(confirmacion, db, admin)
        assert salida["operaciones_academicas_activas"] == 0
        assert (salida["total_cargas"], salida["resueltas"]) == (1, 1)
    assert db.query(ConfirmacionCargaDocente).count() == 3

    laboratorio = Laboratorio(nombre="Laboratorio histórico de prueba", activo=True)
    db.add(laboratorio)
    db.flush()
    sesion = SesionClase(
        clase_docente_id=abierta.id, laboratorio_id=laboratorio.id, docente_id=docente.id,
        codigo_sesion="TRANSICION-HIST", estado="ABIERTA",
    )
    db.add(sesion)
    db.commit()
    with pytest.raises(HTTPException, match="sesiones de laboratorio"):
        cierre.configurar(cerrar, db, admin)
    db.rollback()
    sesion.estado = "CERRADA"
    db.commit()

    final = cierre.configurar(cerrar, db, admin)
    assert final["estado"] == "CERRADO"
    assert final["reporte_final"]["total_cargas"] == 1
    assert len(final["reporte_final"]["operaciones_historicas"]) == 2
    assert (abierta.estado, abierta.carga_docente_id, abierta.tema_impartido) == ("ABIERTA", original.id, "Bitácora original")
    assert (correccion.estado, correccion.carga_docente_id, correccion.tema_impartido) == ("CORRECCION", retirada.id, "Notas históricas")
    assert (asistencia.estado, asistencia.observacion) == ("RETARDO", "Evidencia original")
    assert not original.activo and not retirada.activo

def test_padron_excluye_solo_borradores_sin_evidencia(db):
    admin, docente, periodo, habilitada, borrador = preparar(db)
    borrador.estado = "BORRADOR"
    evidencia = CargaDocente(
        docente_id=docente.id, periodo_id=periodo.id, tipo_actividad="CLASE",
        actividad_nombre="Borrador con evidencia", dia_semana=3, hora_inicio="08:00", hora_fin="09:00",
        estado="BORRADOR", activo=True,
    )
    db.add(evidencia)
    db.flush()
    db.add(ClaseDocente(carga_docente_id=evidencia.id, fecha=cierre._hoy(), estado="CERRADA"))
    db.commit()
    esperado = {habilitada.id, evidencia.id}
    for usuario in (admin, docente):
        tablero = cierre.obtener(periodo.id, db=db, current_user=usuario)
        assert tablero["total_cargas"] == 2
        assert {carga["carga_id"] for carga in tablero["cargas"]} == esperado
    with pytest.raises(HTTPException, match="no está sujeta"):
        cierre.confirmar(borrador.id, cierre.ConfirmacionIn(), db, docente)
    with pytest.raises(HTTPException, match="según el alcance"):
        cierre.cerrar_cargas(solicitud(periodo, [habilitada, borrador]), db, admin)
    assert db.query(ConfirmacionCargaDocente).count() == 0
    lote = solicitud(periodo, [habilitada, evidencia])
    vista = cierre.cerrar_cargas(lote, db, admin)
    cierre.cerrar_cargas(lote.model_copy(update={"vista_previa": vista["vista_previa"]}), db, admin)
    final = cierre.configurar(cierre.ConfiguracionIn(periodo_id=periodo.id, estado="CERRADO"), db, admin)
    assert final["total_cargas"] == final["resueltas"] == 2
    assert borrador.activo and borrador.estado == "BORRADOR"
    assert evidencia.activo and evidencia.estado == "BORRADOR"
