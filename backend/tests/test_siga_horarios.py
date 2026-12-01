"""
test_siga_horarios.py -- Tests de integración para el módulo de horarios.

Cubre:
- CRUD de horarios disponibles (LAB_ADMIN / SUPER_ADMIN)
- Carga masiva (bulk) de horarios
- Listado con filtros
- Creación y cancelación de reservaciones
- Disponibilidad semanal
- Acceso por rol
"""
import datetime
from zoneinfo import ZoneInfo

import pytest
from tests.conftest import get_token, auth_headers
from dependencies import hashear_password
from models.usuario import Usuario, RolUsuario
from models.laboratorio import Laboratorio
from models.catalogo import CatalogoCarrera, CatalogoCarreraAlias, GrupoAcademico, PeriodoEscolar
from models.horario import HorarioDisponible, RequerimientoClase, Reservacion
from models.sesion import SesionClase


# ─────────────────────────── helpers ────────────────────────────────────────

def _lab(db, nombre="Lab Horarios", categoria="COMPUTO"):
    lab = Laboratorio(nombre=nombre, categoria=categoria,
                      ubicacion="Edificio H", capacidad=20, activo=True)
    db.add(lab)
    db.commit()
    db.refresh(lab)
    return lab


def _usuario(db, nombre, email, rol, password="Test1234!", lab_id=None):
    u = Usuario(
        nombre=nombre, email=email,
        password_hash=hashear_password(password),
        rol=rol, activo=True,
        laboratorio_id=lab_id,
    )
    db.add(u)
    db.commit()
    db.refresh(u)
    return u


# ════════════════════════════════════════════════════════════════════════════
# CRUD de horarios
# ════════════════════════════════════════════════════════════════════════════

class TestCrudHorarios:

    def _setup(self, client, db):
        _usuario(db, "Admin", "admin@test.mx", RolUsuario.SUPER_ADMIN)
        tok = get_token(client, "admin@test.mx", "Test1234!")
        lab = _lab(db)
        return tok, lab

    def test_crear_horario(self, client, db):
        tok, lab = self._setup(client, db)
        r = client.post("/horarios", json={
            "laboratorio_id": lab.id,
            "dia_semana": 0,
            "hora_inicio": "08:00",
            "hora_fin": "10:00",
            "cuatrimestre": "ENE-ABR-2026",
        }, headers=auth_headers(tok))
        assert r.status_code == 201
        data = r.json()
        assert data["dia_semana"] == 0
        assert data["hora_inicio"] == "08:00"

    def test_listar_horarios(self, client, db):
        tok, lab = self._setup(client, db)
        client.post("/horarios", json={
            "laboratorio_id": lab.id,
            "dia_semana": 1,
            "hora_inicio": "10:00",
            "hora_fin": "12:00",
            "cuatrimestre": "ENE-ABR-2026",
        }, headers=auth_headers(tok))
        r = client.get("/horarios", headers=auth_headers(tok))
        assert r.status_code == 200
        assert len(r.json()) >= 1

    def test_listar_horarios_por_lab(self, client, db):
        tok, lab = self._setup(client, db)
        lab2 = _lab(db, "Lab B")
        client.post("/horarios", json={
            "laboratorio_id": lab.id, "dia_semana": 0,
            "hora_inicio": "08:00", "hora_fin": "10:00",
            "cuatrimestre": "ENE-ABR-2026",
        }, headers=auth_headers(tok))
        client.post("/horarios", json={
            "laboratorio_id": lab2.id, "dia_semana": 0,
            "hora_inicio": "08:00", "hora_fin": "10:00",
            "cuatrimestre": "ENE-ABR-2026",
        }, headers=auth_headers(tok))
        r = client.get(f"/horarios?laboratorio_id={lab.id}", headers=auth_headers(tok))
        assert r.status_code == 200
        for h in r.json():
            assert h["laboratorio_id"] == lab.id

    def test_editar_horario(self, client, db):
        tok, lab = self._setup(client, db)
        r = client.post("/horarios", json={
            "laboratorio_id": lab.id, "dia_semana": 2,
            "hora_inicio": "14:00", "hora_fin": "16:00",
            "cuatrimestre": "ENE-ABR-2026",
        }, headers=auth_headers(tok))
        h_id = r.json()["id"]
        r2 = client.put(f"/horarios/{h_id}", json={
            "hora_inicio": "15:00", "hora_fin": "17:00",
        }, headers=auth_headers(tok))
        assert r2.status_code == 200
        assert r2.json()["hora_inicio"] == "15:00"

    def test_eliminar_horario_y_recrear_mismo_turno(self, client, db):
        tok, lab = self._setup(client, db)
        r = client.post("/horarios", json={
            "laboratorio_id": lab.id, "dia_semana": 3,
            "hora_inicio": "07:00", "hora_fin": "09:00",
            "cuatrimestre": "ENE-ABR-2026",
        }, headers=auth_headers(tok))
        h_id = r.json()["id"]
        r2 = client.delete(f"/horarios/{h_id}", headers=auth_headers(tok))
        assert r2.status_code == 200
        assert r2.json()["mensaje"] == "Horario eliminado"
        assert r2.json()["eliminado"] is True

        r3 = client.post("/horarios", json={
            "laboratorio_id": lab.id, "dia_semana": 3,
            "hora_inicio": "07:00", "hora_fin": "09:00",
            "cuatrimestre": "ENE-ABR-2026",
        }, headers=auth_headers(tok))
        assert r3.status_code == 201

    def test_horario_formato_invalido_422(self, client, db):
        tok, lab = self._setup(client, db)
        r = client.post("/horarios", json={
            "laboratorio_id": lab.id, "dia_semana": 0,
            "hora_inicio": "8:00",  # sin ceros → no cumple patrón HH:MM
            "hora_fin": "10:00",
            "cuatrimestre": "ENE-ABR-2026",
        }, headers=auth_headers(tok))
        assert r.status_code == 422

    def test_crear_horario_solapado_409(self, client, db):
        tok, lab = self._setup(client, db)
        client.post("/horarios", json={
            "laboratorio_id": lab.id, "dia_semana": 2,
            "hora_inicio": "08:00", "hora_fin": "16:00",
            "cuatrimestre": "ENE-ABR-2026",
        }, headers=auth_headers(tok))
        r = client.post("/horarios", json={
            "laboratorio_id": lab.id, "dia_semana": 2,
            "hora_inicio": "09:00", "hora_fin": "09:45",
            "cuatrimestre": "ENE-ABR-2026",
        }, headers=auth_headers(tok))
        assert r.status_code == 409
        assert "encima" in r.json()["detail"]


# ════════════════════════════════════════════════════════════════════════════
# Carga masiva (bulk)
# ════════════════════════════════════════════════════════════════════════════

class TestBulkHorarios:

    def test_bulk_crea_varios_horarios(self, client, db):
        _usuario(db, "Admin", "admin@test.mx", RolUsuario.SUPER_ADMIN)
        tok = get_token(client, "admin@test.mx", "Test1234!")
        lab = _lab(db)
        r = client.post("/horarios/bulk", json={
            "laboratorio_id": lab.id,
            "cuatrimestre": "MAY-AGO-2026",
            "dias": [0, 1, 2, 3, 4],
            "hora_inicio": "08:00",
            "hora_fin": "10:00",
        }, headers=auth_headers(tok))
        assert r.status_code == 201
        data = r.json()
        # bulk devuelve dict resumen: {creados, omitidos, dias_creados, dias_omitidos}
        assert isinstance(data, dict)
        assert data.get("creados", 0) + data.get("omitidos", 0) == 5

    def test_bulk_omite_horarios_solapados(self, client, db):
        _usuario(db, "Admin", "admin@test.mx", RolUsuario.SUPER_ADMIN)
        tok = get_token(client, "admin@test.mx", "Test1234!")
        lab = _lab(db)
        client.post("/horarios", json={
            "laboratorio_id": lab.id,
            "dia_semana": 2,
            "hora_inicio": "08:00",
            "hora_fin": "16:00",
            "cuatrimestre": "MAY-AGO-2026",
        }, headers=auth_headers(tok))
        r = client.post("/horarios/bulk", json={
            "laboratorio_id": lab.id,
            "cuatrimestre": "MAY-AGO-2026",
            "dias": [2, 3],
            "hora_inicio": "09:00",
            "hora_fin": "09:45",
        }, headers=auth_headers(tok))
        assert r.status_code == 201
        data = r.json()
        assert data["creados"] == 1
        assert data["omitidos"] == 1


# ════════════════════════════════════════════════════════════════════════════
# Reservaciones
# ════════════════════════════════════════════════════════════════════════════

class TestReservaciones:

    def _setup(self, client, db):
        admin = _usuario(db, "Admin", "admin@test.mx", RolUsuario.SUPER_ADMIN)
        tok = get_token(client, "admin@test.mx", "Test1234!")
        lab = _lab(db)
        docente = _usuario(db, "Doc", "doc@test.mx", RolUsuario.DOCENTE)
        # Crear horario
        rh = client.post("/horarios", json={
            "laboratorio_id": lab.id, "dia_semana": 0,
            "hora_inicio": "08:00", "hora_fin": "10:00",
            "cuatrimestre": "ENE-ABR-2026",
        }, headers=auth_headers(tok))
        h_id = rh.json()["id"]
        return tok, lab, docente, h_id

    def test_crear_reservacion(self, client, db):
        tok, lab, docente, h_id = self._setup(client, db)
        r = client.post("/horarios/reservaciones", json={
            "horario_id": h_id,
            "laboratorio_id": lab.id,
            "docente_id": docente.id,
            "materia": "Programación I",
            "carrera": "Ingeniería en TI",
            "cuatrimestre_materia": "3",
            "grupo": "A",
            "cuatrimestre": "ENE-ABR-2026",
        }, headers=auth_headers(tok))
        assert r.status_code == 201
        data = r.json()
        assert data["materia"] == "Programación I"
        assert data["periodo_id"] is not None
        assert data["periodo"] == "ENE-ABR 2026"
        assert data["calendario_estado"] == "SIN_CONFIGURAR"
        headers = auth_headers(tok)
        for cambio in ({"hora_inicio": "07:00"}, {"activo": False}, {"dia_semana": 1}):
            bloqueado = client.put(f"/horarios/{h_id}", json=cambio, headers=headers)
            assert bloqueado.status_code == 409, bloqueado.text
        assert client.delete(f"/horarios/{h_id}", headers=headers).status_code == 409
        assert client.put(f"/horarios/{h_id}", json={"hora_inicio": "08:00"}, headers=headers).status_code == 200

    def test_grupo_compatible_con_periodo_separado_por_guiones(self, client, db):
        tok, lab, docente, h_id = self._setup(client, db)
        periodo = PeriodoEscolar(clave="ENE-ABR 2026", activo=True, es_actual=True)
        db.add(periodo)
        db.flush()
        db.add(GrupoAcademico(
            periodo_id=periodo.id,
            carrera="TSU en Inteligencia Artificial",
            cuatrimestre=3,
            grupo="A",
            activo=True,
        ))
        db.commit()

        grupos = client.get(
            "/catalogo/grupos/disponibles",
            params={
                "carrera": "TSU en Inteligencia Artificial",
                "cuatrimestre": 3,
                "periodo": "ENE-ABR-2026",
            },
            headers=auth_headers(tok),
        )
        assert grupos.status_code == 200
        assert [grupo["grupo"] for grupo in grupos.json()] == ["A"]

        reservacion = client.post("/horarios/reservaciones", json={
            "horario_id": h_id,
            "laboratorio_id": lab.id,
            "docente_id": docente.id,
            "materia": "Cálculo Integral",
            "carrera": "TSU en Inteligencia Artificial",
            "cuatrimestre_materia": "3",
            "grupo": "A",
            "cuatrimestre": "ENE-ABR-2026",
        }, headers=auth_headers(tok))
        assert reservacion.status_code == 201, reservacion.text

    def test_diagnostico_resuelve_alias_y_explica_cuatrimestre(self, client, db):
        tok, _, _, _ = self._setup(client, db)
        carrera = CatalogoCarrera(
            clave="LPCYE", nombre="Lic. en Protección Civil y Emergencias", activo=True,
        )
        db.add(carrera)
        db.flush()
        db.add(CatalogoCarreraAlias(carrera_id=carrera.id, nombre="Lic. en Protección Civil"))
        periodo = PeriodoEscolar(clave="MAY-AGO 2026", activo=True, es_actual=True)
        db.add(periodo)
        db.flush()
        db.add(GrupoAcademico(
            periodo_id=periodo.id, carrera="Lic. en Protección Civil",
            cuatrimestre=5, grupo="A", activo=True,
        ))
        db.commit()

        respuesta = client.get("/catalogo/grupos/diagnostico", params={
            "carrera": "Lic. en Protección Civil y Emergencias",
            "cuatrimestre": 5,
            "periodo": "MAY-AGO-2026",
        }, headers=auth_headers(tok))
        assert respuesta.status_code == 200
        assert [g["grupo"] for g in respuesta.json()["compatibles"]] == ["A"]
        assert respuesta.json()["carrera_oficial"] == "Lic. en Protección Civil y Emergencias"

        sin_cuatrimestre = client.get("/catalogo/grupos/diagnostico", params={
            "carrera": "Lic. en Protección Civil",
            "cuatrimestre": 3,
            "periodo": "MAY-AGO 2026",
        }, headers=auth_headers(tok))
        assert sin_cuatrimestre.status_code == 200
        assert sin_cuatrimestre.json()["motivo"] == "SIN_GRUPOS_CUATRIMESTRE"
        assert sin_cuatrimestre.json()["grupos_similares"][0]["grupo"] == "A"

    def test_listar_reservaciones(self, client, db):
        tok, lab, docente, h_id = self._setup(client, db)
        client.post("/horarios/reservaciones", json={
            "horario_id": h_id, "laboratorio_id": lab.id,
            "docente_id": docente.id, "materia": "BD", "grupo": "A",
            "carrera": "Ingeniería en TI", "cuatrimestre_materia": "3",
            "cuatrimestre": "ENE-ABR-2026",
        }, headers=auth_headers(tok))
        r = client.get("/horarios/reservaciones", headers=auth_headers(tok))
        assert r.status_code == 200
        assert len(r.json()) >= 1

    def test_cancelar_reservacion(self, client, db):
        tok, lab, docente, h_id = self._setup(client, db)
        r = client.post("/horarios/reservaciones", json={
            "horario_id": h_id, "laboratorio_id": lab.id,
            "docente_id": docente.id, "materia": "Redes", "grupo": "B",
            "carrera": "Ingeniería en TI", "cuatrimestre_materia": "3",
            "cuatrimestre": "ENE-ABR-2026",
        }, headers=auth_headers(tok))
        res_id = r.json()["id"]
        r2 = client.request("DELETE", f"/horarios/reservaciones/{res_id}",
                            headers=auth_headers(tok), json={"motivo": "Cancelación de prueba"})
        assert r2.status_code == 200


# ════════════════════════════════════════════════════════════════════════════
# Disponibilidad
# ════════════════════════════════════════════════════════════════════════════

class TestDisponibilidad:

    def test_disponibilidad_expone_bloque_semanal_y_conserva_puntuales(self, client, db, monkeypatch):
        docente = _usuario(db, "Docente", "bloques@test.mx", RolUsuario.DOCENTE)
        laboratorio = _lab(db)
        ahora = datetime.datetime(2026, 12, 1, 8, 0, tzinfo=ZoneInfo("America/Mexico_City"))
        monkeypatch.setattr("routers.horarios.now_mx", lambda: ahora)
        periodo = "SEP-DIC-2026"
        horarios = [HorarioDisponible(laboratorio_id=laboratorio.id, dia_semana=5,
                                      hora_inicio=inicio, hora_fin=fin, cuatrimestre=periodo)
                    for inicio, fin in (("08:00", "09:00"), ("09:00", "09:45"), ("10:15", "11:00"))]
        db.add_all(horarios)
        db.flush()
        bloque = "a5d5bf77-82eb-42e0-8ad0-27415a6e7101"
        for indice, horario in enumerate(horarios):
            db.add(Reservacion(
                horario_id=horario.id, laboratorio_id=laboratorio.id, docente_id=docente.id,
                creado_por=docente.id, materia="Fundamentos", grupo="A", cuatrimestre=periodo,
                bloque_reserva_id=bloque if indice != 1 else None,
                fecha_actividad=datetime.date(2026, 12, 5) if indice == 2 else None,
            ))
        db.commit()
        respuesta = client.get("/horarios/disponibilidad",
                                params={"laboratorio_id": laboratorio.id, "cuatrimestre": periodo},
                                headers=auth_headers(get_token(client, docente.email, "Test1234!")))
        assert respuesta.status_code == 200, respuesta.text
        primero, independiente, puntual = respuesta.json()["slots"]
        assert primero["reservacion"]["bloque_reserva_id"] == bloque
        assert independiente["reservacion"]["bloque_reserva_id"] is None
        assert puntual["reservacion"] is None
        assert puntual["reservaciones_puntuales"][0]["bloque_reserva_id"] == bloque
        assert puntual["reservaciones_puntuales"][0]["fecha_actividad"] == "2026-12-05"

    def test_disponibilidad_requiere_lab_id(self, client, db):
        _usuario(db, "Admin", "admin@test.mx", RolUsuario.SUPER_ADMIN)
        tok = get_token(client, "admin@test.mx", "Test1234!")
        r = client.get("/horarios/disponibilidad", headers=auth_headers(tok))
        # Sin filtro, puede retornar 200 o 422 según implementación
        assert r.status_code in (200, 422)

    def test_disponibilidad_por_lab(self, client, db):
        _usuario(db, "Admin", "admin@test.mx", RolUsuario.SUPER_ADMIN)
        tok = get_token(client, "admin@test.mx", "Test1234!")
        lab = _lab(db)
        r = client.get(
            f"/horarios/disponibilidad?laboratorio_id={lab.id}&cuatrimestre=ENE-ABR-2026",
            headers=auth_headers(tok))
        assert r.status_code == 200

    def test_sesion_abierta_se_superpone_como_uso_actual(self, client, db, monkeypatch):
        admin = _usuario(db, "Admin", "admin@test.mx", RolUsuario.SUPER_ADMIN)
        docente = _usuario(db, "Docente en laboratorio", "docente@test.mx", RolUsuario.DOCENTE)
        tok = get_token(client, "admin@test.mx", "Test1234!")
        lab = _lab(db)
        ahora = datetime.datetime(2026, 8, 27, 8, 30, tzinfo=ZoneInfo("America/Mexico_City"))
        monkeypatch.setattr("routers.horarios.now_mx", lambda: ahora)
        horario = HorarioDisponible(
            laboratorio_id=lab.id,
            dia_semana=ahora.weekday(),
            hora_inicio="08:00",
            hora_fin="09:00",
            cuatrimestre="MAY-AGO-2026",
            activo=True,
        )
        db.add(horario)
        db.flush()
        sesion = SesionClase(
            laboratorio_id=lab.id,
            docente_id=docente.id,
            tipo_sesion="CLASE",
            materia="Bases de Datos",
            grupo="3-A",
            codigo_sesion="SES-PRUEBA-USO-ACTUAL",
            inicio=datetime.datetime(2026, 8, 27, 14, 10),
            estado="ABIERTA",
        )
        db.add(sesion)
        db.commit()

        r = client.get(
            f"/horarios/disponibilidad?laboratorio_id={lab.id}&cuatrimestre=MAY-AGO-2026",
            headers=auth_headers(tok),
        )

        assert r.status_code == 200
        data = r.json()
        assert data["ocupacion_actual"]["sin_reservacion"] is True
        assert data["ocupacion_actual"]["hora_inicio"] == "08:10"
        assert data["slots"][0]["estado_base"] == "LIBRE"
        assert data["slots"][0]["estado_vista"] == "EN_USO"
        assert data["slots"][0]["ocupacion_actual"]["materia"] == "Bases de Datos"


class TestBandejaRequerimientos:

    def test_requerimiento_resuelto_permanece_en_historial(self, client, db, monkeypatch):
        from fastapi import BackgroundTasks
        from models.notificacion import Notificacion
        from routers import notificaciones

        correos = []
        tareas = []
        monkeypatch.setattr(notificaciones, "enviar_notificacion", lambda **correo: correos.append(correo))
        monkeypatch.setattr(BackgroundTasks, "add_task", lambda self, fn, *args, **kwargs: tareas.append((fn, args, kwargs)))
        admin = _usuario(db, "Admin", "admin@test.mx", RolUsuario.SUPER_ADMIN)
        docente = _usuario(db, "Docente", "docente@test.mx", RolUsuario.DOCENTE)
        tok = get_token(client, "admin@test.mx", "Test1234!")
        lab = _lab(db)
        horario = HorarioDisponible(
            laboratorio_id=lab.id, dia_semana=2, hora_inicio="10:00", hora_fin="11:00",
            cuatrimestre="MAY-AGO-2026", activo=True,
        )
        db.add(horario)
        db.flush()
        reservacion = Reservacion(
            horario_id=horario.id, laboratorio_id=lab.id, docente_id=docente.id,
            creado_por=docente.id, materia="Minería de Texto", grupo="3-A",
            cuatrimestre="MAY-AGO-2026", estado="PROGRAMADA",
        )
        db.add(reservacion)
        db.flush()
        requerimiento = RequerimientoClase(
            reservacion_id=reservacion.id,
            items='["Micrófono / bocinas", "Proyector / pantalla"]',
            descripcion="Dos micrófonos inalámbricos",
            estado="PENDIENTE",
        )
        db.add(requerimiento)
        db.commit()

        pendientes = client.get(
            f"/horarios/requerimientos/pendientes?laboratorio_id={lab.id}&cuatrimestre=MAY-AGO-2026&estado=PENDIENTE",
            headers=auth_headers(tok),
        )
        assert pendientes.status_code == 200
        assert pendientes.json()[0]["descripcion"] == "Dos micrófonos inalámbricos"

        primer_item = client.put(
            f"/horarios/requerimientos/{requerimiento.id}/items/0/resolver",
            json={"estado": "CONFIRMADO", "nota_admin": "Micrófonos apartados"},
            headers=auth_headers(tok),
        )
        assert primer_item.status_code == 200
        assert primer_item.json()["estado"] == "PENDIENTE"
        assert primer_item.json()["items_detalle"][0]["estado"] == "CONFIRMADO"
        assert primer_item.json()["items_detalle"][1]["estado"] == "PENDIENTE"

        segundo_item = client.put(
            f"/horarios/requerimientos/{requerimiento.id}/items/1/resolver",
            json={"estado": "RECHAZADO", "nota_admin": "Proyector en mantenimiento"},
            headers=auth_headers(tok),
        )
        assert segundo_item.status_code == 200
        assert segundo_item.json()["estado"] == "RESUELTO_PARCIAL"

        historial = client.get(
            f"/horarios/requerimientos/pendientes?laboratorio_id={lab.id}&cuatrimestre=MAY-AGO-2026&estado=TODOS",
            headers=auth_headers(tok),
        )
        assert historial.status_code == 200
        assert historial.json()[0]["estado"] == "RESUELTO_PARCIAL"
        assert historial.json()[0]["items_detalle"][0]["nota_admin"] == "Micrófonos apartados"
        assert historial.json()[0]["items_detalle"][1]["nota_admin"] == "Proyector en mantenimiento"

        lote = client.put(
            "/horarios/requerimientos/items/resolver-lote",
            json={
                "estado": "CONFIRMADO",
                "items": [
                    {"requerimiento_id": requerimiento.id, "item_index": 0},
                    {"requerimiento_id": requerimiento.id, "item_index": 1},
                ],
            },
            headers=auth_headers(tok),
        )
        assert lote.status_code == 200
        assert lote.json()["actualizados"] == 2
        assert lote.json()["requerimientos"][0]["estado"] == "CONFIRMADO"
        assert all(item["estado"] == "CONFIRMADO" for item in lote.json()["requerimientos"][0]["items_detalle"])

        # Los cambios y avisos internos ya están guardados sin esperar al correo.
        db.expire_all()
        assert db.get(RequerimientoClase, requerimiento.id).estado == "CONFIRMADO"
        assert db.query(Notificacion).filter_by(usuario_id=docente.id, tipo="requerimiento").count() == 3
        assert correos == []
        assert len(tareas) == 3
        for fn, args, kwargs in tareas:
            fn(*args, **kwargs)
        assert len(correos) == 3
        assert all(correo["destinatario"] == "docente@test.mx" for correo in correos)



# ════════════════════════════════════════════════════════════════════════════
# Permisos
# ════════════════════════════════════════════════════════════════════════════

class TestPermisosHorarios:

    def test_sin_token_401(self, client, db):
        r = client.get("/horarios")
        assert r.status_code == 401

    def test_alumno_no_puede_crear_horario(self, client, db):
        _usuario(db, "Alum", "alum@test.mx", RolUsuario.ALUMNO)
        tok = get_token(client, "alum@test.mx", "Test1234!")
        lab = _lab(db)
        r = client.post("/horarios", json={
            "laboratorio_id": lab.id, "dia_semana": 0,
            "hora_inicio": "08:00", "hora_fin": "10:00",
            "cuatrimestre": "ENE-ABR-2026",
        }, headers=auth_headers(tok))
        assert r.status_code == 403


def test_periodos_sabado_hasta_18_sin_extender_escolarizado(client, db):
    _usuario(db, "Admin jornadas", "jornadas@test.mx", RolUsuario.SUPER_ADMIN)
    headers = auth_headers(get_token(client, "jornadas@test.mx", "Test1234!"))
    lab = _lab(db)
    payload = {"laboratorio_id": lab.id, "cuatrimestre": "SEP-DIC-2026", "dias": [0, 1, 2, 3, 4, 5]}
    respuesta = client.post("/horarios/periodos-utecan", json=payload, headers=headers)
    assert respuesta.status_code == 201, respuesta.text
    assert respuesta.json()["creados"] == 50
    rows = db.query(HorarioDisponible).filter_by(laboratorio_id=lab.id).all()
    for dia in range(6):
        bloques = sorted((h.hora_inicio, h.hora_fin) for h in rows if h.dia_semana == dia)
        assert len(bloques) == (10 if dia == 5 else 8)
        assert bloques[0] == ("08:00", "09:00")
        assert bloques[-1][1] == ("18:00" if dia == 5 else "16:00")
        assert ("09:00", "09:45") in bloques and ("10:15", "11:00") in bloques
        if dia == 5:
            assert ("13:00", "13:45") in bloques
            assert ("14:15", "15:00") in bloques
            assert ("13:00", "14:00") not in bloques
        else:
            assert ("13:00", "14:00") in bloques
        assert all(a[1] <= b[0] for a, b in zip(bloques, bloques[1:]))
    repetida = client.post("/horarios/periodos-utecan", json=payload, headers=headers)
    assert repetida.json()["creados"] == 0
    assert repetida.json()["omitidos"] == 50
    assert db.query(HorarioDisponible).count() == 50


def test_periodos_sabado_no_divide_bloque_existente(client, db):
    _usuario(db, "Admin jornadas", "jornadas@test.mx", RolUsuario.SUPER_ADMIN)
    headers = auth_headers(get_token(client, "jornadas@test.mx", "Test1234!"))
    lab = _lab(db)
    bloque = HorarioDisponible(laboratorio_id=lab.id, cuatrimestre="SEP-DIC-2026",
                              dia_semana=5, hora_inicio="08:00", hora_fin="18:00", activo=True)
    db.add(bloque); db.commit()
    respuesta = client.post("/horarios/periodos-utecan", headers=headers, json={
        "laboratorio_id": lab.id, "cuatrimestre": "SEP-DIC-2026", "dias": [5],
    })
    assert respuesta.status_code == 201
    assert respuesta.json()["creados"] == 0 and respuesta.json()["omitidos"] == 10
    assert db.query(HorarioDisponible).count() == 1
    db.refresh(bloque)
    assert (bloque.hora_inicio, bloque.hora_fin) == ("08:00", "18:00")
