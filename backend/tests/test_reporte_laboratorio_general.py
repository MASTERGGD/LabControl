import datetime as dt

import pytest
from fastapi import HTTPException
from openpyxl import load_workbook

from models.laboratorio import Computadora
from models.sesion import AsignacionPC, SesionClase
from models.usuario import RolUsuario
from routers import reportes


def test_corte_local_duracion_asistencia_y_excel(db, lab, docente_user, monkeypatch):
    monkeypatch.setattr(reportes, "_utcnow", lambda: dt.datetime(2026, 12, 20, 18))
    inicio = dt.datetime(2026, 12, 1, 6)
    for codigo, fecha, estado, horas in (
        ("REAL", inicio, "CERRADA", 2),
        ("LARGA", inicio, "CERRADA", 57.4),
        ("ABIERTA", inicio, "ABIERTA", 1),
        ("INCOMPLETA", inicio, "CERRADA", None),
        ("FUERA", inicio - dt.timedelta(seconds=1), "CERRADA", 1),
    ):
        fin = fecha + dt.timedelta(hours=horas) if horas is not None else None
        db.add(SesionClase(laboratorio_id=lab.id, docente_id=docente_user.id, codigo_sesion=codigo,
                           inicio=fecha, estado=estado, fin_real=fin if estado == "CERRADA" else None,
                           fin_estimado=fin if estado == "ABIERTA" else None))
    pc = Computadora(laboratorio_id=lab.id, numero=1, codigo="PC-1")
    db.add(pc)
    db.flush()
    sesion = db.query(SesionClase).filter_by(codigo_sesion="REAL").one()
    for _ in range(2):
        db.add(AsignacionPC(sesion_id=sesion.id, computadora_id=pc.id, alumno_matricula="P-1",
                            alumno_nombre="Persona de prueba"))
    db.commit()

    datos = reportes._datos_mes(db, lab.id, 12, 2026)
    assert datos["periodo"]["parcial"] is True
    assert datos["sesiones"]["total"] == 4
    assert datos["sesiones"]["horas_total"] == 2
    assert datos["sesiones"]["horas_estimadas"] == 1
    assert datos["sesiones"]["duraciones_por_revisar"] == datos["sesiones"]["incompletas"] == 1
    assert datos["sesiones"]["promedio_minutos"] == 120
    assert datos["alumnos"]["total_unicos"] == datos["alumnos"]["asistencias"] == 1
    assert datos["sesiones"]["horas_pico"][(1, 0)] == 4

    excel = load_workbook(reportes._build_excel(datos), data_only=True)
    assert len(excel.sheetnames) == 7
    assert excel["Resumen"]["E6"].value == 2
    filas = list(excel["Sesiones por Docente"].values)[2:]
    assert any(f[6] == 57.4 and f[10] == "REVISAR" for f in filas)
    assert any("PC-1" in f for f in excel["Inventario"].values)
    vacio = load_workbook(reportes._build_excel(reportes._datos_mes(db, lab.id, 10, 2026)))
    assert "Sin sesiones" in vacio["Sesiones por Docente"]["A3"].value


def test_comparativo_aplica_el_laboratorio_y_periodo(db, lab, admin_user, docente_user, monkeypatch):
    monkeypatch.setattr(reportes, "_utcnow", lambda: dt.datetime(2026, 12, 20, 18))
    datos = reportes.reporte_comparativo(lab.id, "MAY–AGO 2026", db=db, current_user=admin_user)
    assert datos["cuatrimestre_actual"]["nombre"] == "MAY-AGO 2026"
    assert datos["corte"]["parcial"] is False
    with pytest.raises(HTTPException, match="403"):
        reportes.reporte_comparativo(lab.id, db=db, current_user=docente_user)
    docente_user.rol = RolUsuario.RESPONSABLE_LAB
    docente_user.laboratorio_id = lab.id
    assert reportes.reporte_comparativo(db=db, current_user=docente_user)["labs"] == [
        {"id": lab.id, "nombre": lab.nombre},
    ]
    with pytest.raises(HTTPException, match="403"):
        reportes.reporte_comparativo(lab.id + 1, db=db, current_user=docente_user)
