"""Pruebas concurrentes sobre un PostgreSQL 18 local de uso exclusivo."""

import os
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing, contextmanager
from datetime import datetime, timedelta, timezone
from threading import Barrier
from uuid import uuid4

import pytest
from fastapi import FastAPI, Depends, HTTPException, Request
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from database import Base, get_db
from dependencies import get_current_user, hashear_password
from models.catalogo import CatalogoAlumno
from models.cobranza import BeneficioCobro, ConceptoCobro, EventoCobranza, PagoServicio, TarifaCobro, TurnoCaja
from models.departamento import Departamento
from models.usuario import RolUsuario, Usuario
from models.usuario_permiso import UsuarioPermiso
from routers import auth, cobranza, departamentos, usuarios
from services.timezone import today_mx


@pytest.fixture
def caja_pg(monkeypatch):
    destino = os.getenv("SIGA_COBRANZA_POSTGRES_TEST_URL")
    if not destino:
        pytest.skip("Se requiere PostgreSQL 18 local con base exclusiva de pruebas")
    url = make_url(destino)
    if (
        url.get_backend_name() != "postgresql"
        or url.host != "127.0.0.1"
        or url.database != "siga_cobranza_release_test"
        or url.query
    ):
        pytest.fail("El destino debe ser la base exclusiva en 127.0.0.1", pytrace=False)

    esquema = "cobranza_test_" + uuid4().hex
    control = create_engine(url)
    motor = create_engine(url, connect_args={
        "options": f"-csearch_path={esquema} -clock_timeout=6000 -cstatement_timeout=15000",
    })
    try:
        with control.begin() as con:
            assert int(con.scalar(text("SHOW server_version_num"))) // 10000 == 18
            con.execute(text(f"CREATE SCHEMA {esquema}"))
        Base.metadata.create_all(motor)
        with Session(motor) as db:
            area = Departamento(nombre="Finanzas", clave="DAF")
            db.add(area)
            db.flush()
            personas = [
                Usuario(nombre=rol, email=f"{rol.lower()}@example.test", password_hash="prueba",
                        rol=RolUsuario.SUPER_ADMIN if rol == "Admin" else RolUsuario.ADMINISTRATIVO,
                        departamento_id=area.id)
                for rol in ("Caja", "Suplente", "Admin")
            ]
            alumno = CatalogoAlumno(matricula="PG001", nombres="Estudiante", apellido_paterno="Prueba",
                                    apellido_materno="PG", carrera="Sistemas", cuatrimestre=1,
                                    grupo="A", periodo="PRUEBA")
            concepto = ConceptoCobro(nombre="Servicio", importe_centavos=27500, departamento_id=area.id)
            db.add_all([*personas, alumno, concepto])
            db.flush()
            caja, suplente, admin = [persona.id for persona in personas]
            for titular, permisos in (
                (caja, ("operar", "solicitar_cancelacion", "registrar_devolucion")),
                (suplente, ("operar",)),
            ):
                db.add_all([UsuarioPermiso(usuario_id=titular, departamento_id=area.id,
                                          permiso=f"cobranza:{permiso}", activo=True) for permiso in permisos])
            db.add(TarifaCobro(concepto_id=concepto.id, inicio=today_mx(), importe_centavos=27500))
            area_id, alumno_id, concepto_id = area.id, alumno.id, concepto.id
            db.commit()

        def nueva_sesion():
            with Session(motor) as sesion:
                yield sesion

        def actor(request: Request, db: Session = Depends(get_db)):
            usuario = db.get(Usuario, int(request.headers["x-prueba-actor"]))
            if not usuario or not usuario.activo:
                raise HTTPException(401, "Cuenta de prueba inactiva")
            return usuario

        app = FastAPI()
        for router in (cobranza.router, departamentos.router, usuarios.router):
            app.include_router(router)
        app.dependency_overrides[get_db] = nueva_sesion
        app.dependency_overrides[get_current_user] = actor
        monkeypatch.setenv("COBRANZA_REQUIERE_TURNO", "true")
        with TestClient(app) as client:
            yield client, f"/cobranza/{area_id}", area_id, caja, suplente, admin, alumno_id, concepto_id
    finally:
        motor.dispose()
        try:
            with control.begin() as con:
                con.execute(text(f"DROP SCHEMA IF EXISTS {esquema} CASCADE"))
        finally:
            control.dispose()


def _para(usuario):
    return {"x-prueba-actor": str(usuario)}


def test_ciclo_real_de_sesion_y_caja_entre_jornadas(caja_pg, monkeypatch):
    fixture, ruta, area, cajero, supervisora, _, alumno, concepto = caja_pg
    clave = "Clave-local-sintetica-2026!"
    with closing(fixture.app.dependency_overrides[get_db]()) as sesiones:
        db = next(sesiones)
        url = db.get_bind().url
        esquema = db.scalar(text("SELECT current_schema()"))
        hash_clave = hashear_password(clave)
        for usuario_id in (cajero, supervisora):
            db.get(Usuario, usuario_id).password_hash = hash_clave
        db.get(Departamento, area).responsable_id = supervisora
        suplencia = db.query(UsuarioPermiso).filter_by(usuario_id=supervisora, permiso="cobranza:operar").one()
        suplencia.activo = False
        db.add(UsuarioPermiso(usuario_id=cajero, departamento_id=area, permiso="cobranza:aplicar_beca", activo=True))
        beca = BeneficioCobro(departamento_id=area, conceptos=[db.get(ConceptoCobro, concepto)], clave="TOTAL", nombre="Beca sintética",
                             puntos_base=10000, area_responsable="Finanzas", inicio=today_mx())
        db.add(beca)
        db.flush()
        beneficio = beca.id
        db.commit()

    @contextmanager
    def iniciar_backend():
        motor = create_engine(url, connect_args={"options": f"-csearch_path={esquema}"})
        app = FastAPI()
        app.include_router(auth.router)
        app.include_router(cobranza.router)

        def nueva_sesion():
            with Session(motor) as db:
                yield db

        app.dependency_overrides[get_db] = nueva_sesion
        try:
            with TestClient(app) as client:
                yield client
        finally:
            motor.dispose()

    def entrar(client, cuenta):
        respuesta = client.post("/auth/login", data={"username": f"{cuenta}@example.test", "password": clave})
        assert respuesta.status_code == 200, respuesta.text
        return {"Authorization": "Bearer " + respuesta.json()["access_token"]}

    def pagar(client, identidad, **datos):
        return client.post(ruta + "/pagos", headers=identidad, json={
            "operacion": str(uuid4()), "alumno_id": alumno, "concepto_id": concepto,
            "medio": "EFECTIVO", "importe_centavos": 27500, "recibido_centavos": 27500, **datos,
        })

    def transferir(client, identidad, referencia):
        return pagar(client, identidad, medio="TRANSFERENCIA", recibido_centavos=None,
                     transferido_centavos=27500, referencia=referencia, transferencia_verificada=True)

    def estado(client, identidad):
        respuesta = client.get(ruta + "/caja", headers=identidad)
        assert respuesta.status_code == 200, respuesta.text
        return respuesta.json()

    with iniciar_backend() as client:
        identidad = entrar(client, "caja")
        assert estado(client, identidad)["requiere_turno"] is True
        assert pagar(client, identidad).status_code == 409
        transferencia = transferir(client, identidad, "FUERA-DE-TURNO")
        assert transferencia.status_code == 200, transferencia.text
        assert transferencia.json()["turno_id"] is None
        exencion = pagar(client, identidad, importe_centavos=0, recibido_centavos=0, beneficio={"id": beneficio})
        assert exencion.status_code == 200, exencion.text
        assert (exencion.json()["medio"], exencion.json()["turno_id"]) == ("EXENTO", None)
        historial = client.get(ruta + "/pagos", headers=identidad).json()
        assert {(p["medio"], p["turno_id"]) for p in historial["recibos"]} == {
            ("TRANSFERENCIA", None), ("EXENTO", None),
        }

        apertura = client.post(ruta + "/caja/abrir", headers=identidad, json={"operacion": str(uuid4())})
        assert apertura.status_code == 200, apertura.text
        turno = apertura.json()["id"]
        assert apertura.json()["fondo_centavos"] == apertura.json()["esperado_centavos"] == 0
        primer_pago = pagar(client, identidad, turno_id=turno)
        assert primer_pago.status_code == 200, primer_pago.text
        assert client.post("/auth/sessions/logout", headers=identidad, json={"session_id": "prueba"}).status_code == 200
        assert client.get(ruta + "/caja", headers=identidad).status_code == 401
        identidad = entrar(client, "caja")
        assert estado(client, identidad)["turno"]["id"] == turno

    with closing(fixture.app.dependency_overrides[get_db]()) as sesiones:
        db = next(sesiones)
        jornada_previa = datetime.now(timezone.utc) - timedelta(days=1)
        db.get(TurnoCaja, turno).abierto_en = jornada_previa
        db.get(PagoServicio, primer_pago.json()["id"]).creado_en = jornada_previa
        db.commit()

    with iniciar_backend() as client:
        restaurado = estado(client, identidad)["turno"]
        assert (restaurado["id"], restaurado["esperado_centavos"]) == (turno, 27500)
        assert pagar(client, identidad, turno_id=turno).status_code == 200
        transferencia = transferir(client, identidad, "DENTRO-DE-TURNO")
        assert transferencia.status_code == 200, transferencia.text
        assert transferencia.json()["turno_id"] == turno
        suma = estado(client, identidad)["turno"]
        assert (suma["esperado_centavos"], suma["transferencias_centavos"]) == (55000, 27500)

        historial_antes = client.get(ruta + "/pagos", headers=identidad).json()
        ingresos = historial_antes["ingresos"]
        assert (ingresos["efectivo_centavos"], ingresos["transferencias_centavos"],
                ingresos["operaciones_transferencia"], ingresos["bruto_centavos"]) == (55000, 55000, 2, 110000)

        supervisar = entrar(client, "suplente")
        consulta = estado(client, supervisar)
        assert consulta["turno"] is None and consulta["turno_departamental"]["id"] == turno
        assert pagar(client, supervisar, turno_id=turno).status_code == 403
        assert client.post(ruta + "/caja/abrir", headers=supervisar, json={"operacion": str(uuid4())}).status_code == 403
        cierre = f"{ruta}/caja/{turno}/cerrar"
        arqueo = {"esperado_centavos": 55000, "contado_centavos": 55000}
        arqueo["version_corte"] = client.get(cierre.replace("/cerrar", "/preparar-corte"), headers=identidad).json()["version_corte"]
        assert client.post(cierre, headers=supervisar, json=arqueo).status_code == 403
        confirmacion = client.post(cierre, headers=identidad, json=arqueo)
        assert confirmacion.status_code == 200, confirmacion.text
        corte = confirmacion.json()
        assert (corte["esperado_centavos"], corte["contado_centavos"],
                corte["diferencia_centavos"], corte["transferencias_centavos"]) == (55000, 55000, 0, 27500)
        comprobante = client.get(cierre.replace("/cerrar", "/corte.pdf"), headers=supervisar)
        assert comprobante.status_code == 200 and comprobante.content.startswith(b"%PDF")
        assert client.get(ruta + "/pagos", headers=identidad).json()["ingresos"] == ingresos
        assert estado(client, identidad)["ultimo_corte"]["id"] == turno
        nuevo = client.post(ruta + "/caja/abrir", headers=identidad, json={"operacion": str(uuid4())})
        assert nuevo.status_code == 200, nuevo.text
        nueva_caja = nuevo.json()
        assert nueva_caja["id"] != turno
        assert (nueva_caja["fondo_centavos"], nueva_caja["esperado_centavos"],
                nueva_caja["transferencias_centavos"], nueva_caja["recibos"]) == (0, 0, 0, 0)
        historial_despues = client.get(ruta + "/pagos", headers=identidad).json()
        assert historial_despues["ingresos"] == ingresos
        assert sorted(p["id"] for p in historial_despues["recibos"]) == sorted(p["id"] for p in historial_antes["recibos"])
        transferencias = [p for p in historial_despues["recibos"] if p["medio"] == "TRANSFERENCIA"]
        assert {p["turno_id"] for p in transferencias} == {turno, None}


def _abrir(client, ruta, usuario):
    return client.post(ruta + "/caja/abrir", headers=_para(usuario),
                       json={"operacion": str(uuid4()), "fondo_centavos": 0})


def test_compatibilidad_multiple_administra_una_relacion_y_revalida_capturas(caja_pg):
    client, ruta, area, caja, _, admin, alumno, concepto = caja_pg
    gestor, operadora = _para(admin), _para(caja)
    with closing(client.app.dependency_overrides[get_db]()) as sesiones:
        db = next(sesiones)
        db.add(UsuarioPermiso(usuario_id=caja, departamento_id=area, permiso="cobranza:aplicar_beca", activo=True))
        otro = ConceptoCobro(departamento_id=area, nombre="Otra modalidad", importe_centavos=60000)
        db.add(otro)
        db.flush()
        otro_id = otro.id
        db.add(TarifaCobro(concepto_id=otro_id, inicio=today_mx(), importe_centavos=60000))
        db.commit()
    atributos = {"clave": "BECA", "nombre": "Beneficio sintético", "puntos_base": 5000,
                 "area_responsable": "Finanzas", "inicio": today_mx().isoformat()}
    ruta_beneficios = ruta + "/beneficios"
    alta = client.post(ruta_beneficios, headers=gestor, json={**atributos, "concepto_ids": [concepto, otro_id]})
    assert alta.status_code == 201, alta.text
    beneficio = alta.json()
    assert set(beneficio["concepto_ids"]) == {concepto, otro_id}
    enlace = f"{ruta}/conceptos/{otro_id}/beneficios"
    assert client.get(enlace, headers=operadora).status_code == 403
    turno = _abrir(client, ruta, caja).json()["id"]

    def pagar(concepto_id, monto, version, operacion=None):
        return client.post(ruta + "/pagos", headers=operadora, json={
            "operacion": operacion or str(uuid4()), "alumno_id": alumno, "concepto_id": concepto_id,
            "turno_id": turno, "medio": "EFECTIVO", "importe_centavos": monto, "recibido_centavos": monto,
            "beneficio": {"id": beneficio["id"], "version": version},
        })

    vista = client.get(enlace, headers=gestor).json()
    payload = {"beneficio_ids": [], "version": vista["version"]}
    assert client.put(enlace, headers=gestor, json=payload).status_code == 200
    assert client.put(enlace, headers=gestor, json=payload).status_code == 409
    assert pagar(otro_id, 30000, beneficio["version"]).status_code == 409
    editar = f"{ruta_beneficios}/{beneficio['id']}"
    actual = client.get(ruta_beneficios, headers=gestor, params={"administrar": True}).json()[0]
    ayer = (today_mx() - timedelta(days=1)).isoformat()
    vencido = client.put(editar, headers=gestor, json={
        **atributos, "concepto_ids": [concepto, otro_id], "version": actual["version"], "inicio": ayer, "fin": ayer,
    })
    assert vencido.status_code == 200, vencido.text
    assert client.get(ruta_beneficios, headers=operadora).json() == []
    assert pagar(otro_id, 30000, vencido.json()["version"]).status_code == 409
    vigente = client.put(editar, headers=gestor, json={
        **atributos, "concepto_ids": [concepto, otro_id], "version": vencido.json()["version"], "puntos_base": 2500,
    }).json()
    assert pagar(otro_id, 30000, beneficio["version"]).status_code == 409
    operacion = str(uuid4())
    realizado = pagar(otro_id, 45000, vigente["version"], operacion)
    assert realizado.status_code == 200, realizado.text
    assert realizado.json()["beneficio"]["tarifa_centavos"] == 60000
    assert pagar(concepto, 20625, vigente["version"]).status_code == 409
    vista = client.get(enlace, headers=gestor).json()
    assert client.put(enlace, headers=gestor, json={"beneficio_ids": [], "version": vista["version"]}).status_code == 200
    assert pagar(otro_id, 45000, vigente["version"], operacion).json()["folio"] == realizado.json()["folio"]
    historial = client.get(ruta + "/pagos", headers=operadora).json()
    assert len(historial["recibos"]) == 1
    assert historial["recibos"][0]["beneficio"]["descuento_centavos"] == 15000
    assert client.get(ruta + "/caja", headers=operadora).json()["turno"]["esperado_centavos"] == 45000
    actual = client.get(ruta_beneficios, headers=gestor, params={"administrar": True}).json()[0]
    cambio = {**atributos, "concepto_ids": [concepto], "version": actual["version"]}
    ediciones = _en_paralelo(
        lambda: client.put(editar, headers=gestor, json={**cambio, "puntos_base": 6000}),
        lambda: client.put(editar, headers=gestor, json={**cambio, "puntos_base": 7000}),
    )
    assert sorted(r.status_code for r in ediciones) == [200, 409]
    assert client.get(ruta + "/pagos", headers=operadora).json()["recibos"] == historial["recibos"]


def test_exencion_confirmada_es_idempotente_y_no_incrementa_efectivo(caja_pg):
    client, ruta, area, caja, _, admin, alumno, concepto = caja_pg
    with closing(client.app.dependency_overrides[get_db]()) as sesiones:
        db = next(sesiones)
        db.add(UsuarioPermiso(usuario_id=caja, departamento_id=area, permiso="cobranza:aplicar_beca", activo=True))
        beca = BeneficioCobro(departamento_id=area, conceptos=[db.get(ConceptoCobro, concepto)], clave="EXENTO", nombre="Exención sintética",
                             puntos_base=10000, area_responsable="Finanzas", inicio=today_mx())
        db.add(beca)
        db.flush()
        beneficio = beca.id
        db.commit()
    turno = _abrir(client, ruta, caja).json()["id"]
    identidad = _para(caja)
    solicitud = {"operacion": str(uuid4()), "alumno_id": alumno, "concepto_id": concepto,
                 "turno_id": turno, "medio": "EFECTIVO", "importe_centavos": 0, "recibido_centavos": 0,
                 "beneficio": {"id": beneficio}}
    primero = client.post(ruta + "/pagos", headers=identidad, json=solicitud)
    segundo = client.post(ruta + "/pagos", headers=identidad, json=solicitud)
    assert primero.status_code == segundo.status_code == 200, (primero.text, segundo.text)
    assert primero.json()["folio"] == segundo.json()["folio"]
    assert (primero.json()["medio"], primero.json()["importe_centavos"]) == ("EXENTO", 0)
    caja_actual = client.get(ruta + "/caja", headers=identidad).json()["turno"]
    assert caja_actual["esperado_centavos"] == 0
    historial = client.get(ruta + "/pagos", headers=identidad).json()
    assert [p["folio"] for p in historial["recibos"]] == [primero.json()["folio"]]
    reporte = client.get(ruta + "/reportes", headers=_para(admin), params={"vista": "resumen", "rango": "hoy"}).json()
    totales = {i["etiqueta"]: i["valor"] for i in reporte["indicadores"]}
    assert (totales["Ingresos brutos recibidos"], totales["Recibos emitidos"], totales["Recibos exentos"]) == (0, 1, 1)


def test_exportaciones_operativas_respetan_version_alcance_y_paginacion(caja_pg):
    from io import BytesIO
    from openpyxl import load_workbook

    client, ruta, area, caja, suplente, admin, alumno, concepto = caja_pg
    operadora, supervisar = _para(caja), _para(admin)
    turno = _abrir(client, ruta, caja).json()["id"]
    movimientos = f"/caja/{turno}/movimientos"

    def cobrar():
        respuesta = client.post(ruta + "/pagos", headers=operadora, json={
            "operacion": str(uuid4()), "alumno_id": alumno, "turno_id": turno, "medio": "EFECTIVO",
            "concepto_id": concepto, "importe_centavos": 27500, "recibido_centavos": 27500,
        })
        assert respuesta.status_code == 200, respuesta.text
        return respuesta.json()["id"]

    def consultar(consulta, perfil=supervisar, **filtros):
        respuesta = client.get(ruta + consulta, headers=perfil, params={"exportable": True, **filtros})
        assert respuesta.status_code == 200, respuesta.text
        return respuesta.json()

    def descargar(consulta, version, perfil=supervisar, **filtros):
        return client.get(ruta + consulta, headers=perfil, params={
            "formato": "excel", "version": version, **filtros,
        })

    def hoja(respuesta):
        assert respuesta.status_code == 200, respuesta.text
        excel = load_workbook(BytesIO(respuesta.content))
        detalle = excel["Detalle del reporte"]
        assert detalle.auto_filter.ref
        return list(detalle.values)

    version_anterior = consultar(movimientos)["version_consulta"]
    for _ in range(31):
        recibido = cobrar()
    assert descargar(movimientos, version_anterior).status_code == 409
    consulta = consultar(movimientos)
    assert len(consulta["recibos"]) < 31
    assert len(hoja(descargar(movimientos, consulta["version_consulta"]))) == 32
    assert client.get(ruta + movimientos, headers=_para(suplente), params={"exportable": True}).status_code in (403, 404)
    historial = consultar("/pagos", medio="EFECTIVO", por_pagina=10)
    filas = hoja(descargar("/pagos", historial["version_consulta"], medio="EFECTIVO"))
    assert len(filas) == 32 and isinstance(filas[1][0], datetime) and filas[1][8] == 275
    assert "PG001" not in str(filas) and "Estudiante" not in str(filas)
    assert len(hoja(descargar("/pagos", consultar("/pagos", _para(suplente))["version_consulta"], _para(suplente)))) == 1
    preparado = client.get(ruta + f"/caja/{turno}/preparar-corte", headers=operadora).json()
    cierre = client.post(ruta + f"/caja/{turno}/cerrar", headers=operadora, json={
        "esperado_centavos": 31 * 27500, "contado_centavos": 31 * 27500,
        "version_corte": preparado["version_corte"],
    })
    assert cierre.status_code == 200, cierre.text
    solicitud = client.post(ruta + f"/pagos/{recibido}/eventos/solicitar", headers=operadora, json={
        "nota": "Observación sintética privada", "motivo": "ALUMNO_INCORRECTO", "dinero_recibido": True,
    })
    assert solicitud.status_code == 200, solicitud.text
    with closing(client.app.dependency_overrides[get_db]()) as sesiones:
        db = next(sesiones)
        db.add(BeneficioCobro(departamento_id=area, conceptos=[db.get(ConceptoCobro, concepto)], clave="TEST", nombre="Beca sintética",
                             puntos_base=1250, area_responsable="Finanzas", inicio=today_mx()))
        db.commit()
    for consulta, filtros, esperado in (
        ("/cancelaciones", {"estado": "PENDIENTE"}, 2),
        ("/cancelaciones", {"estado": "RECHAZADA"}, 1),
        ("/caja/cortes", {"resultado": "cuadrada"}, 2),
        ("/conceptos", {"q": "Servicio", "estado": "activo", "area": "sin-area"}, 2),
        ("/beneficios", {"administrar": True}, 2),
    ):
        version = consultar(consulta, **filtros)["version_consulta"]
        assert len(hoja(descargar(consulta, version, **filtros))) == esperado


def test_reportes_financieros_separan_flujo_cortes_y_alcance(caja_pg):
    from io import BytesIO

    from openpyxl import load_workbook

    client, ruta, area, caja, suplente, admin, alumno, concepto = caja_pg
    identidad = _para(caja)
    supervisar = _para(admin)
    primera = today_mx() - timedelta(days=3)
    posterior = primera + timedelta(days=1)
    sesion = client.app.dependency_overrides[get_db]
    with closing(sesion()) as sesiones:
        db = next(sesiones)
        db.query(TarifaCobro).filter_by(concepto_id=concepto).one().importe_centavos = 10000
        db.get(ConceptoCobro, concepto).nombre = "Reinscripción"
        banco = ConceptoCobro(nombre="Servicio bancario anterior", categoria="Certificaciones",
                             importe_centavos=50000, departamento_id=area)
        db.add(banco)
        db.flush()
        banco_id = banco.id
        db.add(TarifaCobro(concepto_id=banco_id, inicio=today_mx(), importe_centavos=50000))
        db.commit()

    def pago(medio, turno_id, monto, extra=None):
        respuesta = client.post(ruta + "/pagos", headers=identidad, json={
            "operacion": str(uuid4()), "alumno_id": alumno, "turno_id": turno_id, "medio": medio,
            "concepto_id": concepto if medio == "EFECTIVO" else banco_id, "importe_centavos": monto,
            **({"recibido_centavos": monto} if medio == "EFECTIVO" else extra),
        })
        assert respuesta.status_code == 200, respuesta.text
        return respuesta.json()["id"]

    turno = _abrir(client, ruta, caja).json()["id"]
    recibos = [pago("EFECTIVO", turno, 10000) for _ in range(10)]
    bancaria = {"transferido_centavos": 50000, "referencia": "REP-BANCO-1", "transferencia_verificada": True}
    ligado = pago("TRANSFERENCIA", turno, 50000, bancaria)
    base_turno = f"{ruta}/caja/{turno}"
    preparado = client.get(base_turno + "/preparar-corte", headers=identidad).json()
    cierre = client.post(base_turno + "/cerrar", headers=identidad, json={
        "esperado_centavos": 100000, "contado_centavos": 100000, "version_corte": preparado["version_corte"],
    })
    assert cierre.status_code == 200, cierre.text
    assert (cierre.json()["diferencia_centavos"], cierre.json()["transferencias_centavos"]) == (0, 50000)
    sin_turno = pago("TRANSFERENCIA", None, 50000, {**bancaria, "referencia": "REP-BANCO-2"})
    assert _abrir(client, ruta, caja).json()["fondo_centavos"] == 0
    with closing(sesion()) as sesiones:
        db = next(sesiones)
        db.get(ConceptoCobro, banco_id).activo = False
        db.get(ConceptoCobro, banco_id).nombre = "Nombre actual distinto"
        db.query(TarifaCobro).filter_by(concepto_id=banco_id).one().importe_centavos = 65000
        for id_ in [*recibos, ligado]:
            fila = db.get(PagoServicio, id_)
            fila.creado_en = datetime.combine(primera, datetime.min.time(), timezone.utc).replace(hour=12)
            fila.origen_departamento = "Servicios Escolares"
        db.get(PagoServicio, ligado).estado = "CANCELADO"
        db.add(EventoCobranza(tipo="AUTORIZACION", pago_id=ligado, usuario_id=admin, usuario="Admin",
                             fecha=datetime.combine(posterior, datetime.min.time(), timezone.utc).replace(hour=11),
                             nota="Autorización sintética por otra cuenta"))
        db.add(EventoCobranza(tipo="DEVOLUCION_BANCARIA", pago_id=ligado, usuario_id=admin, usuario="Admin",
                             fecha=datetime.combine(posterior, datetime.min.time(), timezone.utc).replace(hour=12),
                             importe_centavos=50000, nota="Devolución sintética posterior"))
        db.commit()

    def reporte(vista, dia, perfil=supervisar, **otros):
        r = client.get(ruta + "/reportes", headers=perfil, params={
            "vista": vista, "rango": "personalizado", "desde": dia.isoformat(), "hasta": dia.isoformat(), **otros,
        })
        assert r.status_code == 200, r.text if r.status_code != 200 else ""
        return r

    recibido = reporte("resumen", primera).json()
    totales = {i["etiqueta"]: i["valor"] for i in recibido["indicadores"]}
    assert (totales["Ingresos brutos recibidos"], totales["Ingresos netos"], totales["Recibos emitidos"]) == (150000, 150000, 11)
    assert reporte("resumen", primera, _para(suplente)).json()["filas"] == []
    devolucion = reporte("resumen", posterior).json()
    assert devolucion["serie"] == [{"fecha": posterior.isoformat(), "bruto_centavos": 0,
                                   "devuelto_centavos": 50000, "neto_centavos": -50000}]
    cancelaciones = reporte("cancelaciones", posterior).json()
    for datos in (devolucion, cancelaciones):
        assert datos["columnas"]["usuario"] == "Emisor del recibo"
        assert datos["columnas"]["autor"] == "Registró el evento"
        por_tipo = {evento["tipo"]: evento for evento in datos["filas"]}
        evento = por_tipo["Devolución bancaria"]
        assert (evento["tipo"], evento["usuario"], evento["autor"]) == ("Devolución bancaria", "Caja", "Admin")
        autorizado = por_tipo["Cancelación autorizada"]
        assert (autorizado["usuario"], autorizado["autor"]) == ("Caja", "Admin")
    hoja_evento = load_workbook(BytesIO(reporte(
        "cancelaciones", posterior, formato="excel", version=cancelaciones["version"],
    ).content), read_only=True)["Detalle del reporte"]
    encabezados, *valores = list(hoja_evento.values)
    for fila in valores:
        celdas = dict(zip(encabezados, fila))
        assert celdas["Emisor del recibo"] == "Caja"
        assert celdas["Registró el evento"] == "Admin"
    anteriores = reporte("conceptos", primera, concepto_id=banco_id).json()["filas"]
    assert len(anteriores) == 1 and anteriores[0]["concepto"] == "Servicio bancario anterior"
    assert anteriores[0]["original_centavos"] == anteriores[0]["neto_centavos"] == 50000
    reinscripcion = reporte("conceptos", primera, concepto_id=concepto).json()["filas"][0]
    assert (reinscripcion["concepto"], reinscripcion["categoria_actual"]) == ("Reinscripción", "Sin categoría en catálogo")
    assert reporte("areas", primera, area="Servicios Escolares").json()["filas"][0]["neto_centavos"] > 0
    cortes = reporte("cortes", today_mx()).json()["filas"]
    assert len(cortes) == 1 and cortes[0]["esperado_centavos"] == 100000 and cortes[0]["transferencias_centavos"] == 50000
    assert cortes[0]["faltante_centavos"] == cortes[0]["sobrante_centavos"] == 0
    assert any(f["folio"] == f"CJ-{sin_turno:08d}" for f in reporte("resumen", today_mx()).json()["filas"])
    assert reporte("resumen", primera, formato="pdf").content.startswith(b"%PDF")
    excel = load_workbook(BytesIO(reporte("resumen", primera, formato="excel", version=recibido["version"]).content), read_only=True)
    assert dict(list(excel["Indicadores"].values)[1:])["Ingresos netos"] == 1500
    assert len(list(excel["Detalle del reporte"].values)) == 12
    assert excel["Detalle del reporte"]["A2"].value == datetime.combine(primera, datetime.min.time()).replace(hour=6)
    assert client.get(ruta + "/reportes", headers=supervisar,
                      params={"formato": "excel", "version": "0" * 64}).status_code == 409
    assert client.get("/cobranza/999999/reportes", headers=identidad).status_code == 404


def _en_paralelo(primera, segunda):
    inicio = Barrier(2)

    def ejecutar(accion):
        inicio.wait(timeout=10)
        return accion()

    with ThreadPoolExecutor(max_workers=2) as executor:
        tareas = [executor.submit(ejecutar, accion) for accion in (primera, segunda)]
        return tuple(tarea.result(timeout=25) for tarea in tareas)


@pytest.mark.parametrize(("contado", "resultado"), [(0, "cuadrada"), (30000, "sobrante"), (15000, "faltante")])
def test_corte_confirmado_pdf_e_historial(caja_pg, contado, resultado):
    client, ruta, _, caja, suplente, admin, alumno, concepto = caja_pg
    identidad = _para(caja)
    apertura = _abrir(client, ruta, caja).json()
    path = f"{ruta}/caja/{apertura['id']}"
    if resultado != "cuadrada":
        cobro = client.post(ruta + "/pagos", headers=identidad, json={
            "operacion": str(uuid4()), "alumno_id": alumno, "concepto_id": concepto,
            "turno_id": apertura["id"], "medio": "EFECTIVO", "importe_centavos": 27500, "recibido_centavos": 27500,
        })
        assert cobro.status_code == 200, cobro.text
    preparar = client.get(path + "/preparar-corte", headers=identidad)
    assert preparar.status_code == 200, preparar.text
    resumen = preparar.json()
    assert resumen["sin_respaldo_efectivo"] is (resultado == "cuadrada")
    datos = {"esperado_centavos": resumen["esperado_centavos"], "version_corte": resumen["version_corte"],
             "contado_centavos": contado}
    assert client.post(path + "/cerrar", headers=identidad, json={**datos, "contado_centavos": -1}).status_code == 422
    assert client.post(path + "/cerrar", headers=identidad, json={**datos, "version_corte": None}).status_code == 409
    if resultado != "cuadrada":
        assert client.post(path + "/cerrar", headers=identidad, json=datos).status_code == 422
        datos["nota"] = "Diferencia sintética registrada"
    primero, segundo = _en_paralelo(
        lambda: client.post(path + "/cerrar", headers=identidad, json=datos),
        lambda: client.post(path + "/cerrar", headers=identidad, json=datos),
    )
    assert primero.status_code == segundo.status_code == 200, (primero.text, segundo.text)
    assert primero.json() == segundo.json()
    corte = primero.json()
    assert "sin_respaldo_efectivo" not in corte
    assert corte["diferencia_centavos"] == contado - resumen["esperado_centavos"]
    assert (corte["fondo_centavos"], corte["recibos"]) == (0, 0 if resultado == "cuadrada" else 1)
    assert client.get(path + "/corte.pdf", headers=_para(suplente)).status_code == 404
    fecha_cierre = today_mx().isoformat()
    for perfil in (identidad, _para(admin)):
        historial = client.get(ruta + "/caja/cortes", headers=perfil,
                               params={"resultado": resultado, "desde": fecha_cierre, "hasta": fecha_cierre, "titular": "Caja"})
        assert historial.status_code == 200, historial.text
        assert historial.json()["cortes"] == [corte]
        pdf = client.get(path + "/corte.pdf", headers=perfil)
        assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF")
        assert corte["folio"] in pdf.headers["content-disposition"]
    assert _abrir(client, ruta, caja).json()["id"] != apertura["id"]


def test_corte_rechaza_cambios_en_operaciones_con_o_sin_cambio_de_efectivo(caja_pg):
    client, ruta, _, caja, _, _, alumno, concepto = caja_pg
    identidad = _para(caja)
    turno = _abrir(client, ruta, caja).json()["id"]
    path = f"{ruta}/caja/{turno}"

    def preparar():
        return client.get(path + "/preparar-corte", headers=identidad).json()

    def cobrar(**datos):
        return client.post(ruta + "/pagos", headers=identidad, json={
            "operacion": str(uuid4()), "alumno_id": alumno, "concepto_id": concepto, "turno_id": turno,
            "importe_centavos": 27500, **datos,
        })

    for medio, datos in (
        ("TRANSFERENCIA", {"transferido_centavos": 27500, "referencia": "TRANSFERENCIA-ENSAYO", "transferencia_verificada": True}),
        ("EFECTIVO", {"recibido_centavos": 27500}),
    ):
        antes = preparar()
        with ThreadPoolExecutor(max_workers=1) as executor:
            alta = executor.submit(cobrar, medio=medio, **datos).result(timeout=25)
        assert alta.status_code == 200, alta.text
        despues = preparar()
        assert despues["version_corte"] != antes["version_corte"]
        assert despues["esperado_centavos"] == antes["esperado_centavos"] + (27500 if medio == "EFECTIVO" else 0)
        stale = client.post(path + "/cerrar", headers=identidad, json={
            "version_corte": antes["version_corte"], "esperado_centavos": antes["esperado_centavos"],
            "contado_centavos": antes["esperado_centavos"],
        })
        assert stale.status_code == 409, stale.text
    assert client.get(ruta + "/caja", headers=identidad).json()["turno"]["id"] == turno
    resumen = preparar()
    ingreso, cierre = _en_paralelo(
        lambda: cobrar(medio="TRANSFERENCIA", transferido_centavos=27500,
                       referencia="TRANSFERENCIA-SIMULTANEA", transferencia_verificada=True),
        lambda: client.post(path + "/cerrar", headers=identidad, json={
            "version_corte": resumen["version_corte"], "esperado_centavos": resumen["esperado_centavos"],
            "contado_centavos": resumen["esperado_centavos"],
        }),
    )
    assert sorted([ingreso.status_code, cierre.status_code]) == [200, 409]
    if cierre.status_code == 200:
        assert cierre.json()["transferencias_centavos"] == 27500
    else:
        assert preparar()["transferencias_centavos"] == 55000


def test_aperturas_simultaneas_y_titularidad(caja_pg):
    client, ruta, _, caja, suplente, _, alumno, concepto = caja_pg
    primero, segundo = _en_paralelo(
        lambda: _abrir(client, ruta, caja), lambda: _abrir(client, ruta, suplente),
    )
    assert sorted([primero.status_code, segundo.status_code]) == [200, 409]
    titular, otra = (caja, suplente) if primero.status_code == 200 else (suplente, caja)
    turno = client.get(ruta + "/caja", headers=_para(titular)).json()["turno"]
    assert client.get(ruta + "/caja", headers=_para(otra)).json()["ocupada"] is True
    pago_ajeno = client.post(ruta + "/pagos", headers=_para(otra), json={
        "operacion": str(uuid4()), "alumno_id": alumno, "concepto_id": concepto, "turno_id": None,
        "medio": "EFECTIVO", "importe_centavos": 27500, "recibido_centavos": 27500,
    })
    assert pago_ajeno.status_code == 409
    assert "ocupada por otra persona" in pago_ajeno.json()["detail"]
    cierre = f"{ruta}/caja/{turno['id']}/cerrar"
    conteo = {"esperado_centavos": 0, "contado_centavos": 0}
    conteo["version_corte"] = client.get(cierre.replace("/cerrar", "/preparar-corte"), headers=_para(titular)).json()["version_corte"]
    assert client.post(cierre, headers=_para(otra), json=conteo).status_code == 404
    assert client.post(cierre, headers=_para(titular), json=conteo).status_code == 200


@pytest.mark.parametrize("cambio", ["revocar", "inactivar"])
def test_apertura_se_serializa_con_cambio_de_acceso(caja_pg, cambio):
    client, ruta, area, caja, _, admin, _, _ = caja_pg

    def cambiar():
        if cambio == "revocar":
            return client.patch(f"/departamentos/{area}/permisos", headers=_para(admin), json={
                "usuario_id": caja, "permiso": "cobranza:operar", "activo": False,
            })
        return client.put(f"/usuarios/{caja}", headers=_para(admin), json={"activo": False})

    apertura, mutacion = _en_paralelo(lambda: _abrir(client, ruta, caja), cambiar)
    if apertura.status_code == 200:
        assert mutacion.status_code == 409, mutacion.text
        turno = client.get(ruta + "/caja", headers=_para(caja)).json()["turno"]
        assert turno["id"] == apertura.json()["id"]
        assert client.post(f"{ruta}/caja/{turno['id']}/cerrar", headers=_para(caja), json={
            "esperado_centavos": 0, "contado_centavos": 0,
            "version_corte": client.get(f"{ruta}/caja/{turno['id']}/preparar-corte", headers=_para(caja)).json()["version_corte"],
        }).status_code == 200
    else:
        assert mutacion.status_code == 200, mutacion.text
        assert apertura.status_code in ((403,) if cambio == "revocar" else (401, 403)), apertura.text
        assert client.get(ruta + "/caja", headers=_para(admin)).json()["ocupada"] is False


def test_cobros_y_devoluciones_concurrentes_conservan_corte(caja_pg):
    client, ruta, _, caja, _, admin, alumno, concepto = caja_pg
    headers = _para(caja)
    administrador = _para(admin)

    def iniciar():
        respuesta = _abrir(client, ruta, caja)
        assert respuesta.status_code == 200, respuesta.text
        return respuesta.json()["id"]

    def cobrar(operacion, turno):
        return client.post(ruta + "/pagos", headers=headers, json={
            "operacion": operacion, "alumno_id": alumno, "concepto_id": concepto, "turno_id": turno,
            "medio": "EFECTIVO", "importe_centavos": 27500, "recibido_centavos": 50000,
        })

    turno = iniciar()
    operacion = str(uuid4())
    uno, dos = _en_paralelo(lambda: cobrar(operacion, turno), lambda: cobrar(operacion, turno))
    assert (uno.status_code, dos.status_code) == (200, 200)
    assert uno.json() == dos.json()
    assert uno.json()["cambio_centavos"] == 22500
    conteo = {"esperado_centavos": 27500, "contado_centavos": 27500}
    corte_ruta = f"{ruta}/caja/{turno}/cerrar"
    conteo["version_corte"] = client.get(corte_ruta.replace("/cerrar", "/preparar-corte"), headers=headers).json()["version_corte"]
    corte = client.post(corte_ruta, headers=headers, json=conteo)
    assert corte.status_code == 200, corte.text

    eventos = f"{ruta}/pagos/{uno.json()['id']}/eventos"
    nota = {"nota": "Incidencia sintética"}
    assert client.post(eventos + "/solicitar", headers=headers, json={
        **nota, "motivo": "ALUMNO_INCORRECTO", "dinero_recibido": True,
    }).status_code == 200
    assert client.post(eventos + "/autorizar", headers=administrador, json=nota).status_code == 200
    assert client.post(eventos + "/autorizar_ajuste", headers=administrador, json={
        **nota, "importe_centavos": 27500,
    }).status_code == 200
    nuevo = iniciar()
    assert cobrar(str(uuid4()), nuevo).status_code == 200

    def devolver():
        return client.post(eventos + "/devolver", headers=headers, json=nota)

    operacion_nueva = str(uuid4())
    ingreso, salida = _en_paralelo(lambda: cobrar(operacion_nueva, nuevo), devolver)
    assert ingreso.status_code == 200, ingreso.text
    assert salida.status_code == 200, salida.text
    assert devolver().status_code == 409
    assert cobrar(operacion_nueva, nuevo).json() == ingreso.json()
    caja_actual = client.get(ruta + "/caja", headers=headers).json()["turno"]
    assert (caja_actual["esperado_centavos"], caja_actual["recibos"]) == (27500, 2)
    assert client.post(corte_ruta, headers=headers, json=conteo).json() == corte.json()
    historial = client.get(ruta + "/pagos", headers=headers).json()["ingresos"]
    assert (historial["bruto_centavos"], historial["devuelto_centavos"], historial["neto_centavos"]) == (
        82500, 27500, 55000,
    )


def test_homologacion_documental_congela_el_corte_y_reconcilia_exportaciones(caja_pg, tmp_path):
    from io import BytesIO

    from openpyxl import load_workbook

    client, ruta, area, caja, _, admin, _, concepto = caja_pg
    identidad = _para(caja)
    turno_id = _abrir(client, ruta, caja).json()["id"]
    sesion = client.app.dependency_overrides[get_db]
    ahora = datetime.now(timezone.utc)

    # Siete folios sintéticos: normal, transferencia, exento, pendiente con descuento,
    # rectificado con descuento, devuelto y reaplicado con copia documental del descuento.
    casos = [
        ("EFECTIVO", "REGISTRADO", 100000, None, False),
        ("TRANSFERENCIA", "REGISTRADO", 80000, None, False),
        ("EXENTO", "REGISTRADO", 0, 25000, False),
        ("EFECTIVO", "CANCELACION_PENDIENTE", 20000, 5000, False),
        ("EFECTIVO", "CANCELADO", 30000, 30000, False),
        ("EFECTIVO", "CANCELADO", 10000, None, False),
        ("EFECTIVO", "REGISTRADO", 100000, 30000, True),
    ]
    with closing(sesion()) as sesiones:
        db = next(sesiones)
        pagos = [
            PagoServicio(departamento_id=area, turno_id=turno_id, operacion=str(uuid4()), concepto_id=concepto,
                         matricula=f"SINT-{i}", alumno="Persona de prueba", periodo="PRUEBA", concepto="Servicio de prueba",
                         cajero_id=caja, cajero="Caja", importe_centavos=importe, recibido_centavos=importe,
                         medio=medio, estado=estado, reaplicado=reaplicado, creado_en=ahora,
                         beneficio={"nombre": "Beneficio de prueba", "descuento_centavos": descuento,
                                    "tarifa_centavos": importe + descuento} if descuento is not None else None)
            for i, (medio, estado, importe, descuento, reaplicado) in enumerate(casos)
        ]
        db.add_all(pagos)
        db.flush()
        primer_id = pagos[0].id
        rectificado_id = pagos[4].id
        db.add_all([
            EventoCobranza(pago_id=rectificado_id, tipo="RECTIFICACION", usuario="Admin", nota="Sin recepción",
                           fecha=ahora, importe_centavos=30000),
            EventoCobranza(pago_id=pagos[5].id, tipo="DEVOLUCION", usuario="Admin", nota="Devolución de prueba",
                           fecha=ahora, turno_id=turno_id, importe_centavos=10000),
        ])
        db.commit()

    consulta = client.get(ruta + "/pagos", headers=identidad, params={"exportable": True})
    assert consulta.status_code == 200, consulta.text
    datos = consulta.json()
    assert datos["documentales"] == {"emitidos": 7, "vigentes": 5, "cancelados": 2, "pendientes": 1,
                                     "exentos": 1, "reaplicaciones": 1, "descuento_vigente_centavos": 30000,
                                     "descuento_cancelado_centavos": 30000, "rectificaciones": 1}
    assert datos["ingresos"]["bruto_centavos"] == 210000
    assert datos["ingresos"]["neto_centavos"] == 200000
    assert datos["ingresos"]["devoluciones_ejecutadas"] == 1

    tc_prueba = client.get(ruta + "/pagos", headers=identidad, params={"q": f"CJ-{rectificado_id:08d}"}).json()
    assert tc_prueba["documentales"]["emitidos"] == tc_prueba["documentales"]["rectificaciones"] == 1
    assert tc_prueba["documentales"]["descuento_cancelado_centavos"] == 30000
    assert tc_prueba["documentales"]["descuento_vigente_centavos"] == tc_prueba["ingresos"]["bruto_centavos"] == 0

    for formato, extension in (("excel", "xlsx"), ("pdf", "pdf")):
        exportado = client.get(ruta + "/pagos", headers=identidad,
                               params={"formato": formato, "version": datos["version_consulta"]})
        assert exportado.status_code == 200, exportado.text
        (tmp_path / f"historial-indicadores.{extension}").write_bytes(exportado.content)
        if formato == "excel":
            libro = load_workbook(BytesIO(exportado.content), read_only=True)
            indicadores = dict(list(libro["Indicadores"].values)[1:])
            assert indicadores["Recibos vigentes"] == datos["documentales"]["vigentes"]
            assert indicadores["Descuentos en recibos cancelados"] == datos["documentales"]["descuento_cancelado_centavos"] / 100
            assert indicadores["Ingresos netos"] == datos["ingresos"]["neto_centavos"] / 100
            libro.close()

    beneficios = client.get(ruta + "/reportes", headers=_para(admin), params={"vista": "beneficios", "rango": "hoy"}).json()
    totales = {i["etiqueta"]: i["valor"] for i in beneficios["indicadores"]}
    assert totales["Descuentos en recibos vigentes"] == 30000
    assert totales["Descuentos en recibos cancelados"] == 30000

    base = f"{ruta}/caja/{turno_id}"
    preparado = client.get(base + "/preparar-corte", headers=identidad).json()
    assert preparado["esperado_centavos"] == 120000
    assert preparado["cantidad_movimientos"] == 9
    respuesta = client.post(base + "/cerrar", headers=identidad, json={
        "esperado_centavos": 120000, "contado_centavos": 120000, "version_corte": preparado["version_corte"],
    })
    assert respuesta.status_code == 200, respuesta.text
    corte = respuesta.json()
    assert corte["documentales"]["emitidos"] == 7
    assert corte["rectificaciones"] == corte["devoluciones_ejecutadas"] == 1

    with closing(sesion()) as sesiones:
        db = next(sesiones)
        db.get(PagoServicio, primer_id).estado = "CANCELADO"
        # Un cierre anterior con composición pero sin importe de descuento por folio.
        historico = TurnoCaja(departamento_id=area, cajero_id=caja, cajero="Caja", operacion=str(uuid4()),
                             abierto_en=ahora, cerrado_en=ahora, fondo_centavos=0, contado_centavos=0,
                             corte_snapshot={"resumen": {**corte, "id": 999, "folio": "TC-000999",
                                                        "recibos": 1, "documentales": None},
                                             "movimientos": {"recibos": [{"id": rectificado_id, "estado": "CANCELADO"}]}})
        historico.corte_snapshot["resumen"].pop("documentales")
        sin_snapshot = TurnoCaja(departamento_id=area, cajero_id=caja, cajero="Caja",
                                 operacion=str(uuid4()), abierto_en=ahora, cerrado_en=ahora,
                                 fondo_centavos=0, contado_centavos=100, cobros_corte_centavos=0,
                                 recibos_corte=0)
        db.add_all([historico, sin_snapshot])
        db.commit()
        historico_id = historico.id
        sin_snapshot_id = sin_snapshot.id
    historial = client.get(ruta + "/caja/cortes", headers=identidad).json()["cortes"]
    assert next(c for c in historial if c["id"] == turno_id) == corte
    doc_historico = next(c for c in historial if c["folio"] == "TC-000999")["documentales"]
    assert doc_historico["emitidos"] == doc_historico["cancelados"] == 1
    assert "descuento_cancelado_centavos" not in doc_historico
    antiguo = next(c for c in historial if c["id"] == sin_snapshot_id)
    assert antiguo["contado_centavos"] == 100
    assert antiguo["esperado_centavos"] is antiguo["diferencia_centavos"] is None
    cuadrados = client.get(ruta + "/caja/cortes", headers=identidad, params={"resultado": "cuadrada"}).json()
    assert sin_snapshot_id not in {c["id"] for c in cuadrados["cortes"]}

    pdf = client.get(base + "/corte.pdf", headers=identidad)
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF")
    (tmp_path / "corte-indicadores.pdf").write_bytes(pdf.content)
    legado = client.get(f"{ruta}/caja/{historico_id}/corte.pdf", headers=identidad)
    assert legado.status_code == 200
    (tmp_path / "corte-indicadores-legado.pdf").write_bytes(legado.content)
