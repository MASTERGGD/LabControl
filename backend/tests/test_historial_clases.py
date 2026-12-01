import datetime

from dependencies import hashear_password
from models.catalogo import CatalogoAlumno, PeriodoEscolar
from models.docencia import AsistenciaDocente, CargaDocente, ClaseDocente
from models.usuario import RolUsuario, Usuario
from tests.conftest import auth_headers, get_token


def test_historial_paginado_filtra_antes_de_paginar_y_conserva_el_alcance(client, db):
    clave = "DocentePruebas123!"
    docente, ajeno = [
        Usuario(nombre="Docente de prueba", email=f"{alias}@test.mx", activo=True,
                rol=RolUsuario.DOCENTE, password_hash=hashear_password(clave))
        for alias in ("historial", "historial-ajeno")
    ]
    anterior, reciente, vacio = [
        PeriodoEscolar(clave=clave_periodo, activo=True)
        for clave_periodo in ("MAY-AGO 2024", "SEP-DIC 2026", "ENE-ABR 2027")
    ]
    db.add_all([docente, ajeno, anterior, reciente, vacio])
    db.flush()

    def carga(usuario, periodo, nombre):
        return CargaDocente(
            docente_id=usuario.id, periodo_id=periodo.id, actividad_nombre=nombre,
            tipo_actividad="CLASE", dia_semana=1, hora_inicio="08:00", hora_fin="09:00",
        )

    antigua, nueva, privada = [
        carga(docente, anterior, "Materia histórica"),
        carga(docente, reciente, "Materia reciente"),
        carga(ajeno, anterior, "Materia privada"),
    ]
    db.add_all([antigua, nueva, privada])
    db.flush()

    origen = ClaseDocente(carga_docente_id=antigua.id, fecha=datetime.date(2024, 5, 1),
                          estado="NO_IMPARTIDA", motivo_no_impartida="Suspensión",
                          estado_reposicion="PENDIENTE")
    cerrada = ClaseDocente(carga_docente_id=antigua.id, fecha=datetime.date(2024, 5, 2),
                           estado="CERRADA", tema_impartido="Análisis combinado")
    db.add_all([origen, cerrada])
    db.flush()
    db.add_all([
        ClaseDocente(carga_docente_id=antigua.id, fecha=datetime.date(2024, 5, 3), estado="CERRADA"),
        ClaseDocente(carga_docente_id=antigua.id, fecha=datetime.date(2024, 5, 4), estado="CANCELADA"),
        ClaseDocente(carga_docente_id=nueva.id, fecha=datetime.date(2026, 10, 1),
                     estado="PROGRAMADA", es_reposicion=True, clase_origen_id=origen.id,
                     estado_reposicion="PROGRAMADA"),
        ClaseDocente(carga_docente_id=privada.id, fecha=datetime.date(2024, 5, 1),
                     estado="CERRADA", es_reposicion=True, clase_origen_id=origen.id),
    ])
    db.add_all([
        ClaseDocente(carga_docente_id=nueva.id, fecha=datetime.date(2026, 10, 2) + datetime.timedelta(days=i),
                     estado="CERRADA")
        for i in range(501)
    ])
    for indice, estado in enumerate(("PRESENTE", "RETARDO", "JUSTIFICADA", "FALTA")):
        alumno = CatalogoAlumno(matricula=f"HIST-{indice}", apellido_paterno="Prueba",
                               apellido_materno="Prueba", nombres=f"Alumno {indice}", carrera="Prueba",
                               cuatrimestre=1, grupo="A", periodo=anterior.clave)
        db.add(alumno)
        db.flush()
        db.add(AsistenciaDocente(clase_docente_id=cerrada.id, alumno_id=alumno.id, estado=estado))
    db.commit()

    headers = auth_headers(get_token(client, docente.email, clave))
    ajeno_headers = auth_headers(get_token(client, ajeno.email, clave))
    endpoint = "/docencia/historial/paginado"

    def consultar(**params):
        respuesta = client.get(endpoint, params=params, headers=headers)
        assert respuesta.status_code == 200, respuesta.text
        return respuesta.json()

    legacy = client.get("/docencia/historial", headers=headers).json()
    assert isinstance(legacy, list) and len(legacy) == 500
    assert all(item["carga"]["periodo_id"] == reciente.id for item in legacy)

    primera = consultar(por_pagina=10)
    ultima = consultar(pagina=52, por_pagina=10)
    assert primera["total"] == ultima["total"] == 506
    assert primera["resumen"] == ultima["resumen"]
    assert primera["resumen"]["asistencia"] == 75
    assert len(primera["elementos"]) == 10 and len(ultima["elementos"]) == 6
    assert not ({item["id"] for item in primera["elementos"]} & {item["id"] for item in ultima["elementos"]})

    historico = consultar(periodo_id=anterior.id)
    assert historico["total"] == 4
    assert historico["resumen"]["impartidas"] == 2
    assert historico["resumen"]["noImpartidas"] == 1
    assert historico["resumen"]["asistencia"] == 75
    agrupado = consultar(periodo_id=anterior.id, vista="MATERIA")
    assert agrupado["total"] == 1
    assert agrupado["elementos"][0]["grupo"] is None
    assert agrupado["elementos"][0]["resumen"] == historico["resumen"]
    assert historico["accesos"] == {"no_impartidas": 1, "sin_tema": 2}

    combinado = consultar(periodo_id=anterior.id, estado="CERRADA", buscar="ANÁLISIS", desde="2024-05-02", hasta="2024-05-03")
    assert [item["id"] for item in combinado["elementos"]] == [cerrada.id]
    assert combinado["accesos"] == {"no_impartidas": 0, "sin_tema": 0}
    assert consultar(periodo_id=anterior.id, estado="CANCELADA")["total"] == 1
    assert consultar(periodo_id=anterior.id, estado="NO_IMPARTIDA")["elementos"][0]["reposicion"] == {
        "estado": "PROGRAMADA", "estado_reposicion": "PROGRAMADA",
    }
    assert consultar(periodo_id=vacio.id)["elementos"] == []
    assert consultar(buscar="Materia privada")["total"] == 0
    assert client.get(f"/docencia/clases/{origen.id}/exportar.pdf", headers=ajeno_headers).status_code == 404
