"""Pruebas concurrentes sobre un PostgreSQL 18 local de uso exclusivo."""

import os
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from uuid import uuid4

import pytest
from fastapi import FastAPI, Depends, HTTPException, Request
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from database import Base, get_db
from dependencies import get_current_user
from models.catalogo import CatalogoAlumno
from models.cobranza import ConceptoCobro, TarifaCobro
from models.departamento import Departamento
from models.usuario import RolUsuario, Usuario
from models.usuario_permiso import UsuarioPermiso
from routers import cobranza, departamentos, usuarios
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


def _abrir(client, ruta, usuario):
    return client.post(ruta + "/caja/abrir", headers=_para(usuario),
                       json={"operacion": str(uuid4()), "fondo_centavos": 0})


def _en_paralelo(primera, segunda):
    inicio = Barrier(2)

    def ejecutar(accion):
        inicio.wait(timeout=10)
        return accion()

    with ThreadPoolExecutor(max_workers=2) as executor:
        tareas = [executor.submit(ejecutar, accion) for accion in (primera, segunda)]
        return tuple(tarea.result(timeout=25) for tarea in tareas)


def test_aperturas_simultaneas_y_titularidad(caja_pg):
    client, ruta, _, caja, suplente, _, _, _ = caja_pg
    primero, segundo = _en_paralelo(
        lambda: _abrir(client, ruta, caja), lambda: _abrir(client, ruta, suplente),
    )
    assert sorted([primero.status_code, segundo.status_code]) == [200, 409]
    titular, otra = (caja, suplente) if primero.status_code == 200 else (suplente, caja)
    turno = client.get(ruta + "/caja", headers=_para(titular)).json()["turno"]
    assert client.get(ruta + "/caja", headers=_para(otra)).json()["ocupada"] is True
    cierre = f"{ruta}/caja/{turno['id']}/cerrar"
    conteo = {"esperado_centavos": 0, "contado_centavos": 0}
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
