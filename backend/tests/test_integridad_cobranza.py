from datetime import datetime, timedelta, timezone
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from database import get_db
from dependencies import get_current_user
from models.cobranza import ConceptoCobro, EventoCobranza, PagoServicio
from models.departamento import Departamento
from models.usuario import RolUsuario, Usuario
from models.usuario_permiso import UsuarioPermiso
from routers import cobranza


@pytest.fixture
def caja(db):
    area = Departamento(nombre="Finanzas de prueba", clave="DAF")
    db.add(area)
    db.flush()
    cajero = Usuario(nombre="Caja", email="integridad@example.test", password_hash="test",
                     rol=RolUsuario.ADMINISTRATIVO, departamento_id=area.id)
    concepto = ConceptoCobro(nombre="Servicio", importe_centavos=27500, departamento_id=area.id)
    db.add_all([cajero, concepto])
    db.flush()
    db.add(UsuarioPermiso(usuario_id=cajero.id, departamento_id=area.id, permiso="cobranza:operar", activo=True))
    db.commit()

    def registrar(fecha, **campos):
        valores = dict(departamento_id=area.id, cajero_id=cajero.id, cajero=cajero.nombre,
                       concepto_id=concepto.id, concepto=concepto.nombre, matricula="PRUEBA",
                       alumno="Estudiante", periodo="PRUEBA", importe_centavos=27500,
                       recibido_centavos=50000, medio="EFECTIVO", operacion=str(uuid4()), creado_en=fecha)
        pago = PagoServicio(**(valores | campos))
        db.add(pago)
        db.commit()
        return pago

    app = FastAPI()
    app.include_router(cobranza.router)
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: cajero
    with TestClient(app) as client:
        yield client, f"/cobranza/{area.id}", registrar


def test_rectificacion_corrige_efectivo_abierto_y_conserva_corte(db, caja):
    client, ruta, registrar = caja
    fecha = datetime(2026, 12, 1, 18, tzinfo=timezone.utc)

    def abrir():
        respuesta = client.post(ruta + "/caja/abrir", json={"operacion": str(uuid4()), "fondo_centavos": 0})
        assert respuesta.status_code == 200
        return respuesta.json()["id"]

    def evento(pago, tipo, momento=fecha):
        db.add(EventoCobranza(pago_id=pago.id, tipo=tipo, fecha=momento, nota="Prueba", usuario="Caja"))
        db.commit()

    turno = abrir()
    pago = registrar(fecha, turno_id=turno, estado="CANCELACION_PENDIENTE")
    evento(pago, "EFECTIVO_NO_RECIBIDO")
    assert client.get(ruta + "/caja").json()["turno"]["esperado_centavos"] == 27500
    pago.estado = "CANCELADO"
    evento(pago, "AUTORIZACION")
    assert client.get(ruta + "/caja").json()["turno"]["esperado_centavos"] == 0
    assert client.get(ruta + "/pagos").json()["ingresos"]["efectivo_centavos"] == 0
    assert client.get(f"{ruta}/caja/{turno}/movimientos").json()["devoluciones"] == []
    version = client.get(f"{ruta}/caja/{turno}/preparar-corte").json()["version_corte"]
    assert client.post(f"{ruta}/caja/{turno}/cerrar", json={
        "esperado_centavos": 0, "contado_centavos": 0, "version_corte": version,
    }).status_code == 200

    turno = abrir()
    pago = registrar(fecha, turno_id=turno, estado="CANCELADO")
    transferencia = registrar(fecha, turno_id=turno, estado="CANCELADO", medio="TRANSFERENCIA")
    version = client.get(f"{ruta}/caja/{turno}/preparar-corte").json()["version_corte"]
    corte = client.post(f"{ruta}/caja/{turno}/cerrar", json={
        "esperado_centavos": 27500, "contado_centavos": 27500, "version_corte": version,
    }).json()
    posterior = datetime.fromisoformat(corte["cerrado_en"]) + timedelta(seconds=1)
    evento(pago, "RECTIFICACION", posterior)
    evento(transferencia, "RECTIFICACION", posterior)
    assert corte["transferencias_centavos"] == 27500
    assert client.get(ruta + "/caja/cortes").json()["cortes"][0] == corte
    assert client.get(ruta + "/pagos").json()["ingresos"]["efectivo_centavos"] == 0
    assert client.get(ruta + "/pagos").json()["ingresos"]["transferencias_centavos"] == 0
    rectificaciones = client.get(f"{ruta}/caja/{turno}/movimientos").json()["rectificaciones"]
    assert [(r["tipo"], r["importe_centavos"]) for r in rectificaciones] == [("RECTIFICACION", 27500)] * 2
    assert client.get(f"{ruta}/caja/{turno}/movimientos", params={"al_cierre": True}).json()["rectificaciones"] == []
    params = {"rango": "personalizado", "desde": fecha.date().isoformat(), "hasta": fecha.date().isoformat()}
    reporte = client.get(ruta + "/reportes", params=params).json()
    assert next(i["valor"] for i in reporte["indicadores"] if i["etiqueta"] == "Ingresos netos") == 0
    eventos_reporte = client.get(ruta + "/reportes", params={**params, "vista": "cancelaciones"}).json()
    assert any("recepción rectificada" in f["tipo"] for f in eventos_reporte["filas"])


def test_reaplicacion_conserva_recibos_y_reconoce_el_ingreso_en_la_fecha_original(caja):
    client, ruta, registrar = caja
    frontera = datetime(2026, 12, 2, 6, tzinfo=timezone.utc)
    turno = client.post(ruta + "/caja/abrir", json={"operacion": str(uuid4()), "fondo_centavos": 0}).json()
    original = registrar(frontera.replace(hour=5, minute=59), estado="CANCELADO",
                         medio="TRANSFERENCIA", recibido_centavos=27500, turno_id=turno["id"])
    corte = client.post(f"{ruta}/caja/{turno['id']}/cerrar", json={
        "esperado_centavos": 0, "contado_centavos": 0,
        "version_corte": client.get(f"{ruta}/caja/{turno['id']}/preparar-corte").json()["version_corte"],
    }).json()
    corregido = registrar(frontera, medio="TRANSFERENCIA", recibido_centavos=27500,
                          reaplicado=True, reemplaza_id=original.id)

    def historial(**filtros):
        return client.get(ruta + "/pagos", params=filtros).json()

    ambos = historial(desde="2026-12-01", hasta="2026-12-02")
    assert [p["id"] for p in ambos["recibos"]] == [corregido.id, original.id]
    assert ambos["resumen"]["importe_centavos"] == 55000
    assert ambos["ingresos"]["transferencias_centavos"] == 27500
    assert historial(hasta="2026-12-01")["ingresos"]["transferencias_centavos"] == 27500
    corregido_solo = historial(desde="2026-12-02", estado="REGISTRADO", medio="TRANSFERENCIA")
    assert corregido_solo["resumen"]["importe_centavos"] == 27500
    assert corregido_solo["ingresos"]["transferencias_centavos"] == 0
    assert ambos["ingresos"]["reaplicados_centavos"] == 27500
    assert ambos["ingresos"]["neto_centavos"] == 27500
    assert client.get(ruta + "/caja/cortes").json()["cortes"] == [corte]
    assert historial(turno=turno["id"])["ingresos"]["bruto_centavos"] == 27500
    reporte = client.get(ruta + "/reportes", params={"rango": "personalizado", "desde": "2026-12-01", "hasta": "2026-12-02"}).json()
    assert [(f["tipo"], f["neto_centavos"]) for f in reporte["filas"]] == [
        ("Recibo reaplicado", 0), ("Recibo emitido", 27500),
    ]
    for dia, monetario in (("2026-12-01", 27500), ("2026-12-02", 0)):
        diario = client.get(ruta + "/reportes", params={"rango": "personalizado", "desde": dia, "hasta": dia}).json()
        assert [fila["neto_centavos"] for fila in diario["filas"]] == [monetario]
    assert client.get(ruta + "/reportes", params={"rango": "cuatrimestre", "periodo": "OTRO"}).json()["filas"] == []

def test_historial_aisla_dinero_y_devoluciones_de_otra_area(db, caja):
    client, ruta, registrar = caja
    otro = Departamento(nombre="Otra Finanzas", clave="FINANZAS")
    db.add(otro)
    db.flush()
    concepto = ConceptoCobro(nombre="Otro servicio", importe_centavos=27500, departamento_id=otro.id)
    db.add(concepto)
    db.flush()
    fecha = datetime(2026, 12, 1, 18, tzinfo=timezone.utc)
    propio = registrar(fecha)
    ajeno = registrar(fecha, departamento_id=otro.id, concepto_id=concepto.id, estado="CANCELADO")
    db.add(EventoCobranza(pago_id=ajeno.id, tipo="DEVOLUCION", fecha=fecha,
                         nota="Prueba", usuario="Caja", importe_centavos=27500))
    db.commit()

    respuesta = client.get(ruta + "/pagos").json()
    assert [pago["id"] for pago in respuesta["recibos"]] == [propio.id]
    assert respuesta["ingresos"]["neto_centavos"] == 27500
    assert respuesta["ingresos"]["devuelto_centavos"] == 0
    assert client.get(f"/cobranza/{otro.id}/pagos").status_code == 403
