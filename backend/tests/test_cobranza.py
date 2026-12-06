from datetime import timedelta
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from types import SimpleNamespace
from uuid import uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from database import get_db
from dependencies import get_current_user, hashear_password
from models.auditoria import AuditLog
from models.catalogo import CatalogoAlumno
from models.cobranza import PagoServicio
from models.departamento import Departamento
from models.usuario import RolUsuario, Usuario
from models.usuario_permiso import UsuarioPermiso
from routers import cobranza, departamentos, usuarios
from services.user_permissions import permisos_efectivos
from services.timezone import today_mx


def test_caja_valida_permiso_importe_y_reintento(db, monkeypatch):
    area = Departamento(nombre="Dirección de Administración y Finanzas", clave="DAF")
    escolares = Departamento(nombre="Servicios Escolares", clave="DSE")
    db.add_all([area, escolares])
    db.flush()
    responsable = Usuario(nombre="Responsable", email="responsable@example.test", password_hash="test",
                          rol=RolUsuario.ADMINISTRATIVO, departamento_id=area.id)
    cajero = Usuario(nombre="Caja", email="caja@example.test", password_hash="test",
                     rol=RolUsuario.ADMINISTRATIVO, departamento_id=area.id)
    alumno = CatalogoAlumno(matricula="TEST001", nombres="Álumno", apellido_paterno="Prueba",
                            apellido_materno="Caja", carrera="Sistemas", cuatrimestre=1, grupo="A",
                            periodo="SEP-DIC 2026")
    db.add_all([responsable, cajero, alumno])
    db.flush()
    area.responsable_id = responsable.id
    db.commit()
    ruta = f"/cobranza/{area.id}"
    actor = cajero
    app = FastAPI()
    app.include_router(cobranza.router)
    app.include_router(departamentos.router)
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: actor

    with TestClient(app) as client:
        assert client.get(ruta + "/alumnos", params={"matricula": "TEST001"}).status_code == 403
        asignacion = {"usuario_id": cajero.id, "permiso": "cobranza:operar", "activo": True}
        permisos = f"/departamentos/{area.id}/permisos"
        assert client.patch(permisos, json=asignacion).status_code == 403
        actor = responsable
        assert client.patch(permisos, json=asignacion).json()["puede_cobrar"]
        tarifa = {"nombre": "Constancia", "importe_centavos": 18000}
        alta = client.post(ruta + "/conceptos", json={**tarifa, "origen_departamento_id": escolares.id, "clave": "DOC-001"})
        assert alta.status_code == 201
        concepto_id = alta.json()["id"]
        assert client.post(ruta + "/conceptos", json={**tarifa, "clave": "doc-001"}).status_code == 409
        actor = cajero
        assert client.post(ruta + "/conceptos", json=tarifa).status_code == 403
        busqueda = client.get(ruta + "/alumnos", params={"matricula": "test001"})
        assert busqueda.json()[0]["id"] == alumno.id
        for termino in ("alum", "PRUEBA alumno", "caja", "TEST001"):
            coincidencias = client.get(ruta + "/alumnos", params={"q": termino})
            assert [fila["id"] for fila in coincidencias.json()] == [alumno.id]
        assert client.get(ruta + "/alumnos", params={"q": "%%"}).json() == []
        pago = {"operacion": str(uuid4()), "alumno_id": alumno.id, "concepto_id": concepto_id,
                "medio": "EFECTIVO", "importe_centavos": 18000, "recibido_centavos": 20000}
        assert client.post(ruta + "/pagos", json={**pago, "medio": "TRANSFERENCIA",
                                                   "referencia": "PRUEBA"}).status_code == 422
        assert client.post(ruta + "/pagos", json={**pago, "recibido_centavos": 10000}).status_code == 422
        recibo = client.post(ruta + "/pagos", json=pago).json()
        assert recibo["origen_departamento"] == "Servicios Escolares"
        assert client.get(ruta + "/operaciones/" + pago["operacion"]).json() == recibo
        assert client.get(ruta + "/pagos", params={"q": recibo["folio"]}).json()["recibos"] == [recibo]
        hoy = client.get(ruta + "/pagos", params={"rango": "hoy"}).json()
        assert hoy["resumen"] == {"importe_centavos": 18000, "cantidad": 1, "promedio_centavos": 18000}
        filtros_historial = {"por_pagina": 10, "pagina": 2, "estado": "REGISTRADO",
                             "cajero_id": cajero.id, "turno": 0, "medio": "EFECTIVO"}
        filtrado = client.get(ruta + "/pagos", params=filtros_historial).json()
        assert filtrado["recibos"] == [recibo]
        assert filtrado["pagina"] == filtrado["paginas"] == 1
        assert filtrado["opciones"]["cajeros"] == [{"id": cajero.id, "nombre": recibo["cajero"]}]
        assert filtrado["vigencia"]["operaciones"] == 1
        cancelados = client.get(ruta + "/pagos", params={**filtros_historial, "estado": "CANCELADO"}).json()
        assert cancelados["recibos"] == []
        assert cancelados["vigencia"]["ingresos_centavos"] == 0
        assert client.get(ruta + "/pagos", params={"por_pagina": 11}).status_code == 422
        assert client.get(ruta + "/pagos", params={"periodo": alumno.periodo}).json()["resumen"] == hoy["resumen"]
        otro_periodo = client.get(ruta + "/pagos", params={"periodo": "ENE-ABR 2026"}).json()
        assert otro_periodo["recibos"] == []
        assert otro_periodo["resumen"]["cantidad"] == 0
        antes = client.get(ruta + "/pagos", params={"rango": "hoy", "antes": recibo["id"]}).json()
        assert antes["recibos"] == []
        assert antes["resumen"] == hoy["resumen"]
        assert client.get(ruta + "/pagos", params={"q": "TEST001"}).json()["recibos"] == [recibo]
        assert client.get(ruta + "/pagos", params={"hasta": "2000-01-01"}).json()["recibos"] == []
        actor = responsable
        assert client.get(ruta + "/operaciones/" + pago["operacion"]).status_code == 404
        actor = cajero
        assert recibo["cambio_centavos"] == 2000
        ruta_pdf = ruta + f"/pagos/{recibo['id']}/recibo.pdf"
        pdf = client.get(ruta_pdf)
        assert pdf.status_code == 200
        assert pdf.headers["content-type"] == "application/pdf"
        assert recibo["folio"] in pdf.headers["content-disposition"]
        assert pdf.content.startswith(b"%PDF-")
        for formato, dimensiones in (
            ("media-carta", b"612 396"),
            ("a4-individual", b"595.2756 841.8898"),
            ("a4-doble", b"595.2756 841.8898"),
            ("a4-triple", b"595.2756 841.8898"),
            ("carta-triple", b"612 792"),
        ):
            variante = client.get(ruta_pdf, params={"formato": formato})
            assert variante.status_code == 200
            assert b"/MediaBox [ 0 0 " + dimensiones + b" ]" in variante.content
        pago_guardado = db.get(PagoServicio, recibo["id"])
        codigo = pago_guardado.codigo_verificacion
        assert len(codigo) == 32
        assert client.get(ruta_pdf).status_code == 200
        assert pago_guardado.codigo_verificacion == codigo
        verificacion = client.get("/cobranza/verificar/" + codigo)
        assert verificacion.status_code == 200
        assert verificacion.headers["cache-control"] == "no-store"
        assert verificacion.json() == {
            "folio": recibo["folio"], "fecha": recibo["fecha"], "concepto": "Constancia",
            "importe_centavos": 18000, "estado": "Pago registrado",
            "importe_con_letra": "CIENTO OCHENTA PESOS 00/100 M.N.", "medio": "Efectivo",
        }
        assert client.get("/cobranza/verificar/" + "A" * 32).status_code == 404
        assert client.post(ruta + "/pagos", json=pago).json() == recibo

        actor = responsable
        assert client.put(ruta + f"/conceptos/{concepto_id}", json={
            **tarifa, "importe_centavos": 20000,
        }).status_code == 409
        actor = cajero
        assert client.get(ruta + "/pagos").json()["recibos"] == [recibo]
        actor = responsable
        assert client.patch(permisos, json={"usuario_id": responsable.id, "permiso": "cobranza:operar", "activo": True}).status_code == 200
        otro_recibo = client.post(ruta + "/pagos", json={**pago, "operacion": str(uuid4())}).json()
        assert otro_recibo["id"] != recibo["id"]
        assert client.get(ruta + "/pagos", params={"rango": "hoy"}).json()["resumen"]["cantidad"] == 2
        assert client.patch(permisos, json={"usuario_id": responsable.id,
                            "permiso": "cobranza:consultar_departamento", "activo": True}).status_code == 200
        assert client.get(ruta + "/pagos", params={"rango": "hoy"}).json()["resumen"]["cantidad"] == 2
        actor = cajero
        assert client.get(ruta + "/pagos", params={"rango": "hoy"}).json()["resumen"]["cantidad"] == 1
        actor = responsable
        hoy = today_mx()
        tarifas = ruta + f"/conceptos/{concepto_id}/tarifas"
        assert client.post(tarifas, json={"importe_centavos": 21000, "inicio": (hoy + timedelta(days=1)).isoformat()}).status_code == 201
        assert client.post(tarifas, json={"importe_centavos": 23000, "inicio": (hoy + timedelta(days=2)).isoformat()}).status_code == 409
        catalogo = client.get(ruta + "/conceptos").json()
        assert catalogo[0]["importe_centavos"] == 18000
        assert catalogo[0]["tarifas"][0]["importe_centavos"] == 21000
        actor = cajero
        assert client.post(ruta + "/pagos", json={**pago, "operacion": str(uuid4()),
                                                "importe_centavos": 21000, "recibido_centavos": 21000}).status_code == 409
        monkeypatch.setattr(cobranza, "today_mx", lambda: hoy + timedelta(days=1))
        assert client.get(ruta + "/conceptos").json()[0]["importe_centavos"] == 21000
        assert client.post(ruta + "/pagos", json={**pago, "operacion": str(uuid4())}).status_code == 409
        assert client.get(ruta + "/operaciones/" + pago["operacion"]).json() == recibo
        actor = responsable
        futuro = client.post(ruta + "/conceptos", json={
            "nombre": "Servicio futuro", "clave": "FUT-001", "importe_centavos": 10000,
            "inicio": (hoy + timedelta(days=3)).isoformat(),
        })
        assert futuro.status_code == 201
        catalogo = {fila["id"]: fila for fila in client.get(ruta + "/conceptos").json()}
        assert catalogo[futuro.json()["id"]]["importe_centavos"] is None
        assert catalogo[futuro.json()["id"]]["tarifas"][0]["importe_centavos"] == 10000
        assert not client.patch(permisos, json={**asignacion, "activo": False}).json()["puede_cobrar"]
        cambios = db.query(AuditLog).filter_by(accion="CAMBIAR_PERMISO_DEPARTAMENTO", recurso_id=area.id).all()
        cambios = [registro for registro in cambios if registro.detalle["permiso"] == "cobranza:operar"]
        assert [(r.usuario_id, r.detalle["usuario_id"], r.detalle["activo"]) for r in cambios] == [
            (responsable.id, cajero.id, True), (responsable.id, responsable.id, True),
            (responsable.id, cajero.id, False),
        ]
        actor = cajero
        assert client.get(ruta + "/pagos").status_code == 403
        assert client.get(ruta_pdf).status_code == 403
        app.dependency_overrides.pop(get_current_user)
        assert client.get("/cobranza/verificar/" + codigo).status_code == 200


def test_observacion_del_recibo_persiste_y_se_reimprime_sin_edicion(db, monkeypatch):
    area = Departamento(nombre="Finanzas", clave="DAF")
    db.add(area)
    db.flush()
    operador = Usuario(nombre="Caja", email="recibos@prueba.test", password_hash="test",
                       rol=RolUsuario.ADMINISTRATIVO, departamento_id=area.id)
    alumno = CatalogoAlumno(matricula="OBS001", nombres="Estudiante", apellido_paterno="Prueba", apellido_materno="Caja",
                            carrera="Sistemas", cuatrimestre=1, grupo="A", periodo="SEP-DIC 2026")
    db.add_all([operador, alumno])
    db.flush()
    area.responsable_id = operador.id
    db.add(UsuarioPermiso(usuario_id=operador.id, departamento_id=area.id, permiso="cobranza:operar", activo=True))
    db.commit()
    monkeypatch.setattr(cobranza, "_requiere_turno", lambda: False)

    app = FastAPI()
    app.include_router(cobranza.router)
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: operador
    ruta = f"/cobranza/{area.id}"
    renderizados = []
    generar = cobranza.generar_recibo_pdf

    def capturar_pdf(recibo, formato):
        renderizados.append((recibo["observacion_recibo"], recibo["reimpresion"]))
        return generar(recibo, formato)

    monkeypatch.setattr(cobranza, "generar_recibo_pdf", capturar_pdf)
    with TestClient(app) as client:
        concepto = client.post(ruta + "/conceptos", json={"nombre": "Constancia", "importe_centavos": 18000}).json()
        pago = {"operacion": str(uuid4()), "alumno_id": alumno.id, "concepto_id": concepto["id"],
                "medio": "EFECTIVO", "importe_centavos": 18000, "recibido_centavos": 18000}
        assert client.post(ruta + "/pagos", json={**pago, "observacion_recibo": "Á" * 501}).status_code == 422
        assert client.post(ruta + "/pagos", json={**pago, "observacion_recibo": "texto\u0000"}).status_code == 422
        assert db.query(PagoServicio).count() == 0
        anterior = client.post(ruta + "/pagos", json={**pago, "observacion_recibo": " \r\n "})
        assert anterior.status_code == 200
        assert anterior.json()["observacion_recibo"] is None
        assert client.post(ruta + "/pagos", json=pago).json() == anterior.json()

        inicio = 'Primera <b>línea</b> & "texto"\nSegunda línea, ñ.'
        observacion = inicio + " Á" * ((500 - len(inicio)) // 2) + ("Z" if (500 - len(inicio)) % 2 else "")
        assert len(observacion) == 500
        solicitud = {**pago, "operacion": str(uuid4()), "observacion_recibo": observacion}
        alta = client.post(ruta + "/pagos", json=solicitud)
        assert alta.status_code == 200
        recibo = alta.json()
        assert recibo["observacion_recibo"] == observacion
        assert client.post(ruta + "/pagos", json=solicitud).json() == recibo
        for cambio in (None, "Otra observación"):
            repetido = client.post(ruta + "/pagos", json={**solicitud, "observacion_recibo": cambio})
            assert repetido.status_code == 409
        assert db.query(PagoServicio).count() == 2
        db.expire_all()
        assert client.get(ruta + "/operaciones/" + solicitud["operacion"]).json() == recibo
        url = ruta + f"/pagos/{recibo['id']}/recibo.pdf"
        for formato in ("a4-triple", "carta-triple"):
            pdf = client.get(url, params={"formato": formato, "observacion_recibo": "Intento de reemplazo"})
            assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF-")
        assert renderizados == [(observacion, False), (observacion, True)]
        codigo = db.get(PagoServicio, recibo["id"]).codigo_verificacion
        assert "observacion_recibo" not in client.get("/cobranza/verificar/" + codigo).json()


def test_control_caja_reconcilia_y_conserva_el_corte(db, monkeypatch, admin_user):
    area = Departamento(nombre="Finanzas", clave="DAF")
    db.add(area)
    db.flush()
    responsable = Usuario(nombre="Responsable", email="responsable@prueba.test", password_hash="test",
                          rol=RolUsuario.ADMINISTRATIVO, departamento_id=area.id)
    cajero = Usuario(nombre="Caja", email="caja@prueba.test", password_hash="test",
                     rol=RolUsuario.ADMINISTRATIVO, departamento_id=area.id)
    alumno = CatalogoAlumno(matricula="CAJA001", nombres="Alumno", apellido_paterno="Prueba", apellido_materno="Caja",
                            carrera="Sistemas", cuatrimestre=1, grupo="A", periodo="SEP-DIC 2026")
    suplente = Usuario(nombre="Suplente", email="suplente@prueba.test", password_hash="test",
                       rol=RolUsuario.ADMINISTRATIVO, departamento_id=area.id)
    db.add_all([responsable, cajero, suplente, alumno])
    db.flush()
    area.responsable_id = responsable.id
    db.commit()

    ruta = f"/cobranza/{area.id}"
    app = FastAPI()
    app.include_router(cobranza.router)
    app.include_router(departamentos.router)
    app.include_router(usuarios.router)
    app.dependency_overrides[get_db] = lambda: db
    actor = responsable
    app.dependency_overrides[get_current_user] = lambda: actor
    monkeypatch.delenv("COBRANZA_REQUIERE_TURNO", raising=False)

    with TestClient(app) as client:
        asignacion = {"usuario_id": cajero.id, "permiso": "cobranza:operar", "activo": True}
        assert client.patch(f"/departamentos/{area.id}/permisos", json=asignacion).status_code == 200
        concepto = client.post(ruta + "/conceptos", json={"nombre": "Constancia", "importe_centavos": 15000}).json()
        assert client.get("/cobranza").json()[0]["puede_operar"] is False
        assert "cobranza:supervisar" in permisos_efectivos(db, responsable)
        assert "cobranza:operar" not in permisos_efectivos(db, responsable)
        assert client.post(ruta + "/caja/abrir", json={
            "operacion": str(uuid4()), "fondo_centavos": 0,
        }).status_code == 403
        actor = cajero
        assert "cobranza:operar" in permisos_efectivos(db, cajero)
        pago = {"operacion": str(uuid4()), "alumno_id": alumno.id, "concepto_id": concepto["id"],
                "medio": "EFECTIVO", "importe_centavos": 15000, "recibido_centavos": 20000, "turno_id": None}
        assert client.post(ruta + "/pagos", json=pago).json()["turno_id"] is None
        monkeypatch.setenv("COBRANZA_REQUIERE_TURNO", "1")
        pago["operacion"] = str(uuid4())
        assert client.post(ruta + "/pagos", json=pago).status_code == 409
        apertura = {"operacion": str(uuid4())}
        assert client.post(ruta + "/caja/abrir", json={**apertura, "fondo_centavos": 50000}).status_code == 422
        turno = client.post(ruta + "/caja/abrir", json=apertura).json()
        assert turno["fondo_centavos"] == turno["esperado_centavos"] == 0
        assert client.post(ruta + "/caja/abrir", json=apertura).json() == turno
        assert client.post(ruta + "/caja/abrir", json={**apertura, "operacion": str(uuid4())}).status_code == 409
        assert client.post(ruta + "/pagos", json=pago).status_code == 409
        pago["turno_id"] = turno["id"]
        recibo = client.post(ruta + "/pagos", json=pago).json()
        assert recibo["cambio_centavos"] == 5000
        assert recibo["turno_id"] == turno["id"]
        caja = client.get(ruta + "/caja").json()
        assert caja["turno"]["esperado_centavos"] == 15000
        assert caja["turno"]["recibos"] == 1

        base_turno = ruta + f"/caja/{turno['id']}"
        actor = responsable
        state = client.get(ruta + "/caja")
        assert state.headers["cache-control"] == "no-store"
        assert state.json()["turno_departamental"]["id"] == turno["id"]
        assert state.json()["ultimo_corte"] is None
        permisos = f"/departamentos/{area.id}/permisos"
        assert client.patch(permisos, json={**asignacion, "activo": False}).status_code == 409
        assert client.patch(permisos, json={**asignacion, "usuario_id": suplente.id}).status_code == 200
        assert client.get(ruta + f"/pagos/{recibo['id']}/recibo.pdf").status_code == 200
        actor = suplente
        assert client.post(ruta + "/caja/abrir", json={
            "operacion": str(uuid4()), "fondo_centavos": 0,
        }).status_code == 409
        actor = admin_user
        assert "cobranza:operar" in permisos_efectivos(db, admin_user)
        assert client.post(ruta + "/caja/abrir", json={
            "operacion": str(uuid4()), "fondo_centavos": 0,
        }).status_code == 409
        assert client.delete(f"/usuarios/{cajero.id}").status_code == 409
        assert client.put(f"/usuarios/{cajero.id}", json={"activo": False}).status_code == 409
        otra_area = client.post("/departamentos", json={"nombre": "Otra área", "clave": "OTRA"})
        assert otra_area.status_code == 201
        assert client.put(f"/usuarios/{cajero.id}", json={
            "departamento_id": otra_area.json()["id"],
        }).status_code == 409
        assert client.delete(f"/departamentos/{area.id}").status_code == 409
        actor = responsable
        monkeypatch.delenv("COBRANZA_REQUIERE_TURNO")
        assert client.post(ruta + "/pagos", json={**pago, "turno_id": None, "operacion": str(uuid4())}).status_code == 403
        monkeypatch.setenv("COBRANZA_REQUIERE_TURNO", "1")
        assert client.get(base_turno + "/movimientos").json()["recibos"] == [recibo]
        cierre = {"esperado_centavos": 15000, "denominaciones": {"10000": 1}}
        assert client.post(base_turno + "/cerrar", json=cierre).status_code == 403
        actor = cajero
        cierre["version_corte"] = client.get(base_turno + "/preparar-corte").json()["version_corte"]
        assert client.post(base_turno + "/cerrar", json={**cierre, "esperado_centavos": 50000}).status_code == 409
        assert client.post(base_turno + "/cerrar", json=cierre).status_code == 422
        cierre["nota"] = "Diferencia observada durante el conteo"
        corte = client.post(base_turno + "/cerrar", json=cierre).json()
        assert corte["diferencia_centavos"] == -5000
        assert corte["contado_centavos"] == 10000
        assert client.get(ruta + "/caja").json()["ultimo_corte"] == corte
        assert client.post(base_turno + "/cerrar", json=cierre).json() == corte
        assert client.post(ruta + "/pagos", json=pago).json() == recibo
        assert client.post(ruta + "/pagos", json={**pago, "operacion": str(uuid4())}).status_code == 409
        assert client.get(ruta + "/caja/cortes").json()["cortes"] == [corte]
        actor = responsable
        assert client.get(ruta + "/caja/cortes").json()["cortes"] == [corte]
        assert client.patch(permisos, json={**asignacion, "activo": False}).status_code == 200
        assert "cobranza:operar" not in permisos_efectivos(db, cajero)
        actor = suplente
        assert client.post(ruta + "/caja/abrir", json={
            "operacion": str(uuid4()), "fondo_centavos": 0,
        }).status_code == 200


def test_beneficios_de_reinscripcion_se_aplican_una_vez_por_cuatrimestre(db, monkeypatch):
    monkeypatch.delenv("COBRANZA_REQUIERE_TURNO", raising=False)
    area = Departamento(nombre="Finanzas", clave="DAF")
    db.add(area)
    db.flush()
    responsable = Usuario(nombre="Responsable", email="becas@prueba.test", password_hash="test",
                          rol=RolUsuario.ADMINISTRATIVO, departamento_id=area.id)
    db.add(responsable)
    db.flush()
    area.responsable_id = responsable.id
    db.add(UsuarioPermiso(usuario_id=responsable.id, departamento_id=area.id, permiso="cobranza:operar", activo=True))
    alumnos = [CatalogoAlumno(matricula=f"BECA{i}", nombres="Alumno", apellido_paterno="Prueba",
                              apellido_materno="Beca", carrera="Sistemas", cuatrimestre=1, grupo="A",
                              periodo="SEP-DIC 2026") for i in range(5)]
    db.add_all(alumnos)
    db.commit()
    app = FastAPI()
    app.include_router(cobranza.router)
    app.include_router(departamentos.router)
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: responsable
    ruta = f"/cobranza/{area.id}"

    with TestClient(app) as client:
        concepto = client.post(ruta + "/conceptos", json={"nombre": "Reinscripción", "importe_centavos": 150000}).json()
        inicio = today_mx().isoformat()
        ofertas = [None]
        for clave, puntos in (("BANDA", 3000), ("PROMEDIO", 5000), ("EXENTO", 10000), ("ESPECIAL", None)):
            alta = client.post(ruta + "/beneficios", json={"concepto_ids": [concepto["id"]], "clave": clave,
                               "nombre": clave, "puntos_base": puntos, "area_responsable": "Servicios Escolares", "inicio": inicio})
            assert alta.status_code == 201
            ofertas.append(alta.json())
        assert client.get(ruta + "/beneficios").json() == []
        assert client.get(ruta + "/beneficios", params={"disponibilidad": True}).json() == {
            "beneficios": [], "conceptos_sin_permiso": [concepto["id"]], "puede_aplicar": False,
        }
        denegado = {"operacion": str(uuid4()), "alumno_id": alumnos[0].id, "concepto_id": concepto["id"],
                    "medio": "EFECTIVO", "importe_centavos": 105000, "recibido_centavos": 105000,
                    "beneficio": {"id": ofertas[1]["id"], "referencia": "Prueba"}}
        assert client.post(ruta + "/pagos", json=denegado).status_code == 403
        for permiso in ("cobranza:aplicar_beca", "cobranza:aplicar_especial"):
            assert client.patch(f"/departamentos/{area.id}/permisos", json={
                "usuario_id": responsable.id, "permiso": permiso, "activo": True,
            }).status_code == 200
        assert len(client.get(ruta + "/beneficios").json()) == 4
        disponibilidad = client.get(ruta + "/beneficios", params={"disponibilidad": True}).json()
        assert len(disponibilidad["beneficios"]) == 4
        assert disponibilidad["conceptos_sin_permiso"] == []
        assert disponibilidad["puede_aplicar"] is True
        recibos = []
        for i, neto in enumerate((150000, 105000, 75000, 0, 116250)):
            pago = {"operacion": str(uuid4()), "alumno_id": alumnos[i].id, "concepto_id": concepto["id"],
                    "medio": "EFECTIVO", "importe_centavos": neto, "recibido_centavos": neto}
            if i:
                pago["beneficio"] = {"id": ofertas[i]["id"]}
            if i == 1:
                pago["beneficio"]["observaciones"] = "  Autorización cotejada  "
            if i in (1, 2, 4):
                del pago["recibido_centavos"]
                pago.update(medio="TRANSFERENCIA", transferido_centavos=neto,
                            referencia=f"BENEFICIO-{i}", transferencia_verificada=True)
            if i == 4:
                pago["beneficio"].update({"autoridad": "Rectoría", "puntos_base": 2250})
                for campo in ("autoridad", "puntos_base"):
                    incompleto = {k: v for k, v in pago["beneficio"].items() if k != campo}
                    assert client.post(ruta + "/pagos", json={**pago, "beneficio": incompleto}).status_code == 422
            alta = client.post(ruta + "/pagos", json=pago)
            assert alta.status_code == 200, alta.text
            recibos.append(alta.json())
            assert alta.json()["importe_centavos"] == neto
            if i == 1:
                assert alta.json()["beneficio"]["observaciones"] == "Autorización cotejada"
            if i:
                assert alta.json()["beneficio"]["descuento_centavos"] == 150000 - neto
                assert alta.json()["beneficio"]["referencia"] is None
                assert client.post(ruta + "/pagos", json=pago).json() == alta.json()
                assert client.post(ruta + "/pagos", json={**pago, "operacion": str(uuid4())}).status_code == 409
            assert client.get(ruta + f"/pagos/{alta.json()['id']}/recibo.pdf").content.startswith(b"%PDF-")
        assert recibos[3]["medio"] == "EXENTO"
        historial = client.get(ruta + "/pagos").json()
        assert historial["resumen"]["importe_centavos"] == 446250
        assert historial["ingresos"]["efectivo_centavos"] == 150000
        assert historial["ingresos"]["transferencias_centavos"] == 296250
        assert historial["ingresos"]["bruto_centavos"] == 446250
        assert historial["beneficios"] == {"exenciones": 1, "descuento_centavos": 303750, "tarifa_centavos": 750000}
        assert client.post(ruta + f"/conceptos/{concepto['id']}/tarifas", json={
            "importe_centavos": 170000, "inicio": (today_mx() + timedelta(days=1)).isoformat(),
        }).status_code == 201
        historial_beca = client.get(ruta + "/pagos", params={"q": recibos[1]["folio"]}).json()
        assert historial_beca["recibos"][0]["beneficio"]["tarifa_centavos"] == 150000
        assert historial_beca["recibos"][0]["beneficio"]["descuento_centavos"] == 45000
        assert historial_beca["ingresos"]["bruto_centavos"] == 105000
        reporte_becas = client.get(ruta + "/reportes", params={"vista": "beneficios", "rango": "hoy"})
        assert reporte_becas.status_code == 200, reporte_becas.text
        filas_becas = reporte_becas.json()["filas"]
        assert sum(f["exentos"] for f in filas_becas) == 1
        assert sum(f["descuento_centavos"] for f in filas_becas) == 303750
        assert sum(f["original_centavos"] for f in filas_becas) == 600000
        assert sum(f["bruto_centavos"] for f in filas_becas) == 296250
        assert client.patch(f"/departamentos/{area.id}/permisos", json={
            "usuario_id": responsable.id, "permiso": "cobranza:solicitar_cancelacion", "activo": True,
        }).status_code == 200
        exencion = ruta + f"/pagos/{recibos[3]['id']}/eventos/solicitar"
        pendiente = client.post(exencion, json={"motivo": "CONCEPTO_INCORRECTO", "nota": "Servicio equivocado"})
        assert pendiente.status_code == 200
        assert pendiente.json()["situacion_efectivo"] == "NO_APLICA"
        assert pendiente.json()["dinero_recibido"] is None


def test_cancelaciones_auditadas_y_devoluciones_conservan_el_corte(db, monkeypatch):
    from models.cobranza import TurnoCaja
    monkeypatch.setenv("COBRANZA_REQUIERE_TURNO", "true")
    area = Departamento(nombre="Dirección de Administración y Finanzas", clave="DAF")
    db.add(area)
    db.flush()
    clave_pruebas = "Prueba-de-autorizacion"
    responsable = Usuario(nombre="Responsable", email="autoriza@example.test", password_hash=hashear_password(clave_pruebas),
                          rol=RolUsuario.ADMINISTRATIVO, departamento_id=area.id)
    cajero = Usuario(nombre="Caja", email="solicita@example.test", password_hash="test",
                     rol=RolUsuario.ADMINISTRATIVO, departamento_id=area.id)
    alumno = CatalogoAlumno(matricula="TEST009", nombres="Alumno", apellido_paterno="Prueba",
                            apellido_materno="Caja", carrera="Sistemas", cuatrimestre=1, grupo="A",
                            periodo="SEP-DIC 2026")
    db.add_all([responsable, cajero, alumno])
    db.flush()
    area.responsable_id = responsable.id
    db.commit()
    actor = responsable
    app = FastAPI()
    app.include_router(cobranza.router)
    app.include_router(departamentos.router)
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: actor
    ruta = f"/cobranza/{area.id}"

    with TestClient(app) as client:
        for usuario, permisos in (
            (cajero, ("operar", "solicitar_cancelacion", "autorizar_cancelacion", "registrar_devolucion", "aplicar_beca")),
            (responsable, ("consultar_departamento", "autorizar_cancelacion")),
        ):
            for permiso in permisos:
                assert client.patch(f"/departamentos/{area.id}/permisos", json={
                    "usuario_id": usuario.id, "permiso": f"cobranza:{permiso}", "activo": True,
                }).status_code == 200
        ruta_pin = ruta + "/pin-cancelaciones"
        pin_anterior = "01234587"
        pin_vigente = "90761382"
        assert client.put(ruta_pin, json={"contrasena": "incorrecta", "pin": pin_anterior}).status_code == 403
        assert client.put(ruta_pin, json={"contrasena": clave_pruebas, "pin": pin_anterior}).json() == {"pin_configurado": True}
        assert client.put(ruta_pin, json={"contrasena": clave_pruebas, "pin": pin_vigente}).json() == {"pin_configurado": True}
        assert area.pin_cancelaciones_hash != pin_vigente
        concepto = client.post(ruta + "/conceptos", json={"nombre": "Reinscripción", "importe_centavos": 35000}).json()
        beneficio = client.post(ruta + "/beneficios", json={
            "concepto_ids": [concepto["id"]], "clave": "BECA", "nombre": "Beca", "puntos_base": 3000,
            "area_responsable": "Servicios Escolares", "inicio": today_mx().isoformat(),
        }).json()
        actor = cajero
        assert client.put(ruta_pin, json={"contrasena": clave_pruebas, "pin": pin_anterior}).status_code == 403
        turno = client.post(ruta + "/caja/abrir", json={"operacion": str(uuid4())}).json()
        # Reproduce un turno histórico abierto antes del cambio de política.
        db.get(TurnoCaja, turno["id"]).fondo_centavos = 100000
        db.commit()
        solicitud = {"operacion": str(uuid4()), "alumno_id": alumno.id, "concepto_id": concepto["id"],
                     "importe_centavos": 24500, "recibido_centavos": 24500, "medio": "EFECTIVO",
                     "beneficio": {"id": beneficio["id"]}}
        primero = client.post(ruta + "/pagos", json=solicitud).json()
        assert client.post(ruta + "/pagos", json=solicitud).json()["folio"] == primero["folio"]
        url = ruta + f"/pagos/{primero['id']}"
        assert client.get(url + "/recibo.pdf").status_code == 200
        codigo = db.get(PagoServicio, primero["id"]).codigo_verificacion
        verificacion_url = "/cobranza/verificar/" + codigo
        assert client.get(verificacion_url).json()["estado"] == "Pago registrado"
        nota = {"nota": "Comprobante cotejado"}
        assert client.post(url + "/eventos/anotar", json=nota).json()["eventos"][0]["tipo"] == "ANOTACION"
        actor = responsable
        datos = {"motivo": "ALUMNO_INCORRECTO", "nota": "Se seleccionó otro alumno", "dinero_recibido": True}
        assert client.post(url + "/eventos/solicitar", json=datos).status_code == 403
        actor = cajero
        assert client.post(url + "/eventos/solicitar", json={k: v for k, v in datos.items() if k != "dinero_recibido"}).status_code == 422
        assert client.post(url + "/eventos/solicitar", json={**datos, "nota": " "}).status_code == 422
        assert client.post(url + "/eventos/solicitar", json=datos).json()["estado"] == "CANCELACION_PENDIENTE"
        assert client.get(url + "/detalle").json()["solicitud_propia"] is True
        assert client.get(url + "/detalle").json()["puede_autorizar_en_caja"] is True
        assert client.post(url + "/eventos/solicitar", json=datos).status_code == 409
        assert client.post(url + "/eventos/autorizar", json=nota).status_code == 403
        assert client.post(url + "/eventos/rechazar", json=nota).status_code == 403
        ruta_en_caja = url + "/autorizar-en-caja"
        credenciales = {"pin": pin_vigente}
        invalida = client.post(ruta_en_caja, json={"contrasena": clave_pruebas})
        assert invalida.status_code == 422
        assert clave_pruebas not in invalida.text
        assert client.post(ruta_en_caja, json={"pin": pin_anterior}).status_code == 403
        assert client.get(url + "/detalle").json()["estado"] == "CANCELACION_PENDIENTE"
        actor = responsable
        assert client.post(ruta_en_caja, json=credenciales).status_code == 403
        actor = cajero
        autorizado = client.post(ruta_en_caja, json=credenciales).json()
        assert (autorizado["folio"], autorizado["estado"], autorizado["situacion_efectivo"]) == (
            primero["folio"], "CANCELADO", "PENDIENTE",
        )
        for formato in ("a4-triple", "carta-triple"):
            assert client.get(url + "/recibo.pdf", params={"formato": formato}).status_code == 200
        verificacion = client.get(verificacion_url)
        assert verificacion.status_code == 200
        assert verificacion.headers["cache-control"] == "no-store"
        assert verificacion.json()["estado"] == "Pago cancelado"
        assert db.get(PagoServicio, primero["id"]).codigo_verificacion == codigo
        assert autorizado["eventos"][-1]["usuario"] == responsable.nombre
        assert autorizado["eventos"][-1]["motivo"] == "AUTORIZACION_EN_CAJA"
        assert autorizado["solicitud_propia"] is True
        assert clave_pruebas not in str(autorizado)
        assert pin_vigente not in str(autorizado)
        assert client.post(ruta_en_caja, json=credenciales).status_code == 409
        actor = responsable
        assert client.post(url + "/eventos/devolver", json=nota).status_code == 403
        assert client.post(url + "/eventos/autorizar_ajuste", json={**nota, "importe_centavos": 24500}).status_code == 200
        assert client.get(url + "/recibo.pdf").content.startswith(b"%PDF-")
        actor = cajero
        assert client.get(ruta + "/caja").json()["turno"]["esperado_centavos"] == 124500
        assert client.post(url + "/eventos/devolver", json=nota).json()["situacion_efectivo"] == "DEVUELTO"
        assert client.post(url + "/eventos/devolver", json=nota).status_code == 409
        assert client.get(ruta + "/caja").json()["turno"]["esperado_centavos"] == 100000
        corregido = {**solicitud, "operacion": str(uuid4()), "reemplaza_id": primero["id"]}
        segundo = client.post(ruta + "/pagos", json=corregido).json()
        assert segundo["reemplaza_id"] == primero["id"]
        assert segundo["folio"] != primero["folio"]
        assert client.post(ruta + "/pagos", json={**corregido, "operacion": str(uuid4())}).status_code == 409
        segundo_url = ruta + f"/pagos/{segundo['id']}"
        assert client.post(segundo_url + "/eventos/solicitar", json={
            "motivo": "DESCUENTO_INCORRECTO", "nota": "El porcentaje no correspondía", "dinero_recibido": True,
        }).status_code == 200
        cierre = ruta + f"/caja/{turno['id']}/cerrar"
        arqueo = {"esperado_centavos": 124500, "contado_centavos": 124500}
        arqueo["version_corte"] = client.get(cierre.replace("/cerrar", "/preparar-corte")).json()["version_corte"]
        corte = client.post(cierre, json=arqueo).json()
        actor = responsable
        assert client.post(segundo_url + "/eventos/autorizar", json=nota).status_code == 200
        assert client.post(segundo_url + "/eventos/autorizar_ajuste", json={**nota, "importe_centavos": 24500}).status_code == 200
        actor = cajero
        assert client.post(segundo_url + "/eventos/devolver", json=nota).status_code == 409
        sin_efectivo = client.post(ruta + "/caja/abrir", json={"operacion": str(uuid4()), "fondo_centavos": 0}).json()
        rechazo = client.post(segundo_url + "/eventos/devolver", json=nota)
        assert rechazo.status_code == 409
        assert "insuficiente" in rechazo.json()["detail"]
        assert client.post(ruta + f"/caja/{sin_efectivo['id']}/cerrar", json={
            "esperado_centavos": 0, "contado_centavos": 0,
            "version_corte": client.get(ruta + f"/caja/{sin_efectivo['id']}/preparar-corte").json()["version_corte"],
        }).status_code == 200
        siguiente = client.post(ruta + "/caja/abrir", json={"operacion": str(uuid4())}).json()
        db.get(TurnoCaja, siguiente["id"]).fondo_centavos = 50000
        db.commit()
        devuelto = client.post(segundo_url + "/eventos/devolver", json=nota).json()
        assert devuelto["eventos"][-1]["turno_id"] == siguiente["id"]
        assert devuelto["eventos"][-1]["motivo"] == "REGULARIZACION"
        assert client.get(ruta + "/caja").json()["turno"]["esperado_centavos"] == 25500
        assert client.post(cierre, json=arqueo).json() == corte
        transferencia = {
            "operacion": str(uuid4()), "alumno_id": alumno.id, "concepto_id": concepto["id"],
            "importe_centavos": 35000, "medio": "TRANSFERENCIA", "transferido_centavos": 35000,
            "referencia": "SIGA-123 456", "transferencia_verificada": True,
            "observaciones_transferencia": "Cotejada por Finanzas",
        }
        for cambios in ({"referencia": " -- "}, {"transferido_centavos": 34999}, {"transferido_centavos": 35001},
                        {"transferencia_verificada": False}):
            assert client.post(ruta + "/pagos", json={**transferencia, **cambios}).status_code == 422
        alta = client.post(ruta + "/pagos", json=transferencia)
        assert alta.status_code == 200, alta.text
        transferencia_registrada = alta.json()
        assert transferencia_registrada["referencia"] == "SIGA-123 456"
        assert transferencia_registrada["turno_id"] == siguiente["id"]
        assert transferencia_registrada["cambio_centavos"] == 0
        assert client.post(ruta + "/pagos", json=transferencia).json() == transferencia_registrada
        assert client.post(ruta + "/pagos", json={**transferencia, "operacion": str(uuid4()),
                                                 "referencia": "siga123456"}).status_code == 409
        assert client.post(ruta + "/transferencias/consultar-referencia",
                           json={"referencia": "ＳＩＧＡ 123456"}).json() == {"usada": True}
        turno = client.get(ruta + "/caja").json()["turno"]
        assert (turno["esperado_centavos"], turno["transferencias_centavos"], turno["cobros_centavos"]) == (25500, 35000, 0)
        filtro_transferencias = client.get(ruta + "/pagos", params={"medio": "TRANSFERENCIA"}).json()
        assert filtro_transferencias["recibos"] == [transferencia_registrada]
        assert filtro_transferencias["vigencia"]["operaciones_transferencia"] == 1
        assert filtro_transferencias["vigencia"]["operaciones_efectivo"] == 0
        assert filtro_transferencias["ingresos"]["efectivo_centavos"] == 0
        assert filtro_transferencias["ingresos"]["transferencias_centavos"] == 35000
        url_banco = ruta + f"/pagos/{transferencia_registrada['id']}"
        assert client.get(url_banco + "/recibo.pdf").content.startswith(b"%PDF-")
        assert client.post(url_banco + "/eventos/solicitar", json=datos).status_code == 200
        actor = responsable
        assert client.post(url_banco + "/eventos/autorizar", json=nota).json()["situacion_bancaria"] == "PENDIENTE"
        vigencia = client.get(ruta + "/pagos", params={"medio": "TRANSFERENCIA", "concepto_id": concepto["id"]}).json()["vigencia"]
        assert (vigencia["ingresos_centavos"], vigencia["cancelados_centavos"], vigencia["cancelaciones"],
                vigencia["devoluciones_pendientes_centavos"]) == (0, 35000, 1, 0)
        assert vigencia["operaciones_transferencia"] == 0
        assert client.post(url_banco + "/eventos/devolver_banco", json=nota).status_code == 403
        actor = cajero
        assert client.post(url_banco + "/eventos/devolver", json=nota).status_code == 409
        devolucion = {**nota, "referencia_bancaria": "REEMBOLSO 321"}
        assert client.post(url_banco + "/eventos/devolver_banco", json=devolucion).status_code == 409
        actor = responsable
        assert client.post(url_banco + "/eventos/autorizar_ajuste", json={**nota, "importe_centavos": 35001}).status_code == 422
        assert client.post(url_banco + "/eventos/autorizar_ajuste", json={**nota, "importe_centavos": 17500}).status_code == 200
        assert client.get(ruta + "/pagos", params={"q": transferencia_registrada["folio"]}).json()[
            "vigencia"]["devoluciones_pendientes_centavos"] == 17500
        actor = cajero
        devuelta = client.post(url_banco + "/eventos/devolver_banco", json=devolucion).json()
        assert devuelta["situacion_bancaria"] == "DEVUELTO"
        assert devuelta["eventos"][-1]["importe_centavos"] == 17500
        assert client.post(url_banco + "/eventos/devolver_banco", json=devolucion).status_code == 409
        assert client.get(ruta + "/pagos", params={"q": transferencia_registrada["folio"]}).json()[
            "vigencia"]["devoluciones_pendientes_centavos"] == 0
        assert client.get(ruta + "/caja").json()["turno"]["esperado_centavos"] == 25500
        segundo_cierre = ruta + f"/caja/{siguiente['id']}/cerrar"
        conteo = {"esperado_centavos": 25500, "contado_centavos": 25500}
        conteo["version_corte"] = client.get(segundo_cierre.replace("/cerrar", "/preparar-corte")).json()["version_corte"]
        segundo_corte = client.post(segundo_cierre, json=conteo).json()
        assert segundo_corte["transferencias_centavos"] == 35000
        assert segundo_corte["esperado_centavos"] == 25500
        sin_turno = client.post(ruta + "/pagos", json={
            **transferencia, "operacion": str(uuid4()), "referencia": "SIN-TURNO-1",
        })
        assert sin_turno.status_code == 200, sin_turno.text
        assert sin_turno.json()["turno_id"] is None
        assert client.post(segundo_cierre, json=conteo).json() == segundo_corte
        url_rechazo = ruta + f"/pagos/{sin_turno.json()['id']}"
        assert client.post(url_rechazo + "/eventos/solicitar", json={**datos, "motivo": "METODO_INCORRECTO"}).status_code == 200
        pendientes = client.get(ruta + "/cancelaciones").json()
        assert pendientes["totales"]["PENDIENTE"] == 1
        assert pendientes["solicitudes"][0]["puede_resolver"] is False
        actor = responsable
        assert client.get(ruta + "/cancelaciones").json()["solicitudes"][0]["puede_resolver"] is True
        rechazada = client.post(url_rechazo + "/eventos/rechazar", json=nota).json()
        assert (rechazada["estado"], rechazada["estado_solicitud"]) == ("REGISTRADO", "RECHAZADA")
        actor = cajero
        assert client.get(ruta + "/cancelaciones", params={"estado": "RECHAZADA"}).json()["totales"]["RECHAZADA"] == 1
        assert client.post(url_rechazo + "/eventos/solicitar", json=datos).status_code == 409
        assert client.get(ruta + "/pagos", params={"q": sin_turno.json()["folio"]}).json()["vigencia"]["ingresos_centavos"] == 35000

        actor = responsable
        otro = client.post(ruta + "/conceptos", json={"nombre": "Credencial", "importe_centavos": 15000}).json()
        actor = cajero
        turno_incidencia = client.post(ruta + "/caja/abrir", json={"operacion": str(uuid4()), "fondo_centavos": 0}).json()
        efectivo = client.post(ruta + "/pagos", json={
            "operacion": str(uuid4()), "alumno_id": alumno.id, "concepto_id": otro["id"],
            "importe_centavos": 15000, "recibido_centavos": 15000, "medio": "EFECTIVO",
        }).json()
        url_incidencia = ruta + f"/pagos/{efectivo['id']}"
        incidencia = {**datos, "dinero_recibido": False}
        assert client.post(url_incidencia + "/eventos/solicitar", json=incidencia).json()["situacion_efectivo"] == "NO_RECIBIDO"
        vigente = client.get(ruta + "/pagos", params={"concepto_id": otro["id"], "medio": "EFECTIVO"}).json()
        assert vigente["vigencia"]["ingresos_centavos"] == 15000
        actor = responsable
        assert client.post(url_incidencia + "/eventos/autorizar", json=nota).json()["estado"] == "CANCELADO"
        assert client.put(ruta + f"/conceptos/{otro['id']}", json={"nombre": "Credencial", "activo": False}).status_code == 200
        actor = cajero
        historico = client.get(ruta + "/pagos", params={"concepto_id": otro["id"], "medio": "EFECTIVO"}).json()
        assert {"id": otro["id"], "nombre": "Credencial"} in historico["conceptos"]
        assert [pago["id"] for pago in historico["recibos"]] == [efectivo["id"]]
        assert historico["vigencia"]["ingresos_centavos"] == 0
        assert historico["vigencia"]["cancelados_centavos"] == 15000
        assert historico["vigencia"]["devoluciones_pendientes_centavos"] == 0
        assert client.post(url_incidencia + "/eventos/devolver", json=nota).status_code == 409
        assert client.post(ruta + f"/caja/{turno_incidencia['id']}/cerrar", json={
            "esperado_centavos": 0, "contado_centavos": 0,
            "version_corte": client.get(ruta + f"/caja/{turno_incidencia['id']}/preparar-corte").json()["version_corte"],
        }).json()["diferencia_centavos"] == 0
        actor = SimpleNamespace(rol=RolUsuario.SUPER_ADMIN)
        cambiar_responsable = f"/departamentos/{area.id}/responsable"
        assert client.patch(cambiar_responsable, json={"responsable_id": cajero.id}).status_code == 200
        assert client.patch(cambiar_responsable, json={"responsable_id": responsable.id}).status_code == 200
        assert area.pin_cancelaciones_hash is None

        actor = responsable
        correccion = client.post(ruta + "/conceptos", json={"nombre": "Servicio corregido", "importe_centavos": 17500}).json()
        actor = cajero
        origen = client.post(ruta + "/pagos", json={
            **transferencia, "operacion": str(uuid4()), "referencia": "REAPLICACION-PRUEBA",
        }).json()
        url_origen = ruta + f"/pagos/{origen['id']}"
        assert client.post(url_origen + "/eventos/solicitar", json=datos).status_code == 200
        actor = responsable
        assert client.post(url_origen + "/eventos/autorizar", json=nota).status_code == 200
        actor = cajero
        financiera = url_origen + "/resolucion-financiera"
        aplicar = {**nota, "tipo": "REAPLICACION", "importe_centavos": 17500}
        assert client.post(financiera + "/solicitar", json=aplicar).status_code == 200
        assert client.post(financiera + "/autorizar", json=aplicar).status_code == 403
        actor = responsable
        assert client.post(financiera + "/autorizar", json=aplicar).json()["finanzas"]["autorizado_reaplicar_centavos"] == 17500
        actor = cajero
        emision = {
            "operacion": str(uuid4()), "alumno_id": alumno.id, "concepto_id": correccion["id"],
            "medio": "TRANSFERENCIA", "importe_centavos": 17500, "reemplaza_id": origen["id"], "reaplicar": True,
        }
        nuevo = client.post(ruta + "/pagos", json=emision)
        assert nuevo.status_code == 200, nuevo.text
        assert nuevo.json()["reaplicado"] is True
        assert nuevo.json()["turno_id"] is None
        assert client.post(ruta + "/pagos", json=emision).json() == nuevo.json()
        assert client.post(ruta + "/pagos", json={**emision, "operacion": str(uuid4())}).status_code == 409
        saldo = client.get(url_origen + "/detalle").json()["finanzas"]
        assert (saldo["pendiente_centavos"], saldo["aplicado_centavos"]) == (17500, 17500)
        devolver_saldo = {**nota, "tipo": "DEVOLUCION", "importe_centavos": 17500}
        assert client.post(financiera + "/solicitar", json={**devolver_saldo, "importe_centavos": 17501}).status_code == 422
        assert client.post(financiera + "/solicitar", json=devolver_saldo).status_code == 200
        actor = responsable
        assert client.post(financiera + "/autorizar", json=devolver_saldo).status_code == 200
        actor = cajero
        assert client.post(url_origen + "/eventos/devolver_banco", json=devolucion).json()["finanzas"]["pendiente_centavos"] == 0
        original_monetario = client.get(ruta + "/pagos", params={"q": origen["folio"]}).json()["ingresos"]
        assert (original_monetario["bruto_centavos"], original_monetario["devuelto_centavos"],
                original_monetario["neto_centavos"]) == (35000, 17500, 17500)
        corregido_monetario = client.get(ruta + "/pagos", params={"q": nuevo.json()["folio"]}).json()["ingresos"]
        assert (corregido_monetario["bruto_centavos"], corregido_monetario["reaplicados_centavos"]) == (0, 17500)

        entrada_error = client.post(ruta + "/pagos", json={
            **transferencia, "operacion": str(uuid4()), "referencia": "RECTIFICACION-PRUEBA",
        }).json()
        url_error = ruta + f"/pagos/{entrada_error['id']}"
        assert client.post(url_error + "/eventos/solicitar", json=datos).status_code == 200
        actor = responsable
        assert client.post(url_error + "/eventos/autorizar", json=nota).status_code == 200
        actor = cajero
        rectificar = {**nota, "tipo": "RECTIFICACION"}
        assert client.post(url_error + "/resolucion-financiera/solicitar", json=rectificar).status_code == 200
        actor = responsable
        rectificada = client.post(url_error + "/resolucion-financiera/autorizar", json=rectificar).json()
        assert rectificada["dinero_recibido"] == "SI"
        assert rectificada["finanzas"]["rectificado"] is True
        assert rectificada["finanzas"]["pendiente_centavos"] == 0
        actor = cajero
        assert client.post(url_error + "/eventos/devolver_banco", json=devolucion).status_code == 409

        motor = db.get_bind()
        identidad = SimpleNamespace(id=cajero.id, departamento_id=area.id, rol=cajero.rol, nombre=cajero.nombre)

        def sesion_independiente():
            with Session(motor) as sesion:
                yield sesion

        app.dependency_overrides[get_db] = sesion_independiente
        app.dependency_overrides[get_current_user] = lambda: identidad
        barrera = Barrier(2)
        consulta_original = cobranza._referencia_transferencia_usada

        def coordinar_referencia(sesion, clave):
            usada = consulta_original(sesion, clave)
            if clave == "SIMULTANEA" and not usada:
                barrera.wait(timeout=10)
            return usada

        monkeypatch.setattr(cobranza, "_referencia_transferencia_usada", coordinar_referencia)

        def cobrar_en_paralelo(referencia):
            return client.post(ruta + "/pagos", json={
                **transferencia, "operacion": str(uuid4()), "referencia": referencia,
            }).status_code

        with ThreadPoolExecutor(max_workers=2) as ejecutor:
            assert sorted(ejecutor.map(cobrar_en_paralelo, ("SIMUL-TANEA", "simultanea"))) == [200, 409]
