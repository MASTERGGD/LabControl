"""Expediente Académico Integral — consolidación institucional del alumno."""
import datetime
import io
from html import escape
from pathlib import Path
from collections import defaultdict
import math
import os
from typing import Optional
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import cm
from reportlab.pdfgen import canvas as pdfcanvas
from reportlab.platypus import (
    Image as RLImage, KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle,
)

from database import get_db
from dependencies import get_current_user
from models.catalogo import CatalogoAlumno, GrupoAcademico, InscripcionAlumno, PeriodoEscolar
from models.calendario_academico import CalendarioAcademico, EventoCalendarioAcademico
from models.docencia import (
    AsistenciaDocente, CargaDocente, ClaseDocente, SeguimientoAlumnoDocente,
)
from models.tutoria import (
    AsignacionTutoria, Canalizacion, GrupoTutorado, RegistroSesionAlumno,
    ReporteTutor, SesionTutoria,
)
from models.usuario import RolUsuario, Usuario
from models.promocion_academica import PromocionAcademicaAlumno
from services.resolucion_academica import ESTADOS_ACTIVOS, estado_operativo, resoluciones_academicas
from services.user_permissions import (
    puede_consultar_expediente,
)
from services.tutoria_sync import sincronizar_grupos_tutoria
from services.auditoria import Accion, Recurso, registrar


router = APIRouter(prefix="/expediente-academico", tags=["Expediente Académico"])
ESTADOS_ASISTENCIA = ("PRESENTE", "FALTA", "RETARDO", "JUSTIFICADA")
ESTADOS_ABIERTOS = {"PENDIENTE", "ENVIADO", "RECIBIDO", "EN_SEGUIMIENTO", "SIN_TUTOR"}
MX_TIMEZONE = ZoneInfo("America/Mexico_City")

# Umbrales institucionales centralizados para que todas las vistas apliquen
# exactamente las mismas reglas de negocio.
UMBRAL_ASISTENCIA_RIESGO = 80.0
UMBRAL_ASISTENCIA_ATENCION = 90.0
UMBRAL_PROMEDIO_RIESGO = 7.0
UMBRAL_PROMEDIO_ATENCION = 8.0
UMBRAL_RACHA_RIESGO = 3
UMBRAL_RACHA_ATENCION = 2
UMBRAL_MATERIAS_ALTAS_ROJO = 2
MINIMO_CLASES_SEMAFORO = 3
MINIMO_REGISTROS_TENDENCIA = 5
# Política configurable por despliegue. El valor institucional por defecto es
# 50%; Coordinación Académica es responsable de autorizar cualquier cambio.
UMBRAL_COBERTURA_MINIMA = float(os.getenv("SIGA_UMBRAL_COBERTURA_MINIMA", "50"))


def _numero_pdf(valor) -> str:
    if valor is None:
        return "—"
    if isinstance(valor, float) and valor.is_integer():
        return str(int(valor))
    return str(valor)


class _CanvasExpediente(pdfcanvas.Canvas):
    """Segunda pasada para total de páginas y encabezado mínimo repetido."""
    def __init__(self, *args, folio: str, matricula: str, alumno: str, **kwargs):
        super().__init__(*args, **kwargs)
        self._paginas_guardadas = []
        self._folio = folio
        self._matricula = matricula
        self._alumno = alumno

    def showPage(self):
        self._paginas_guardadas.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        total = len(self._paginas_guardadas)
        for estado in self._paginas_guardadas:
            self.__dict__.update(estado)
            self._dibujar_identificacion(total)
            super().showPage()
        super().save()

    def _dibujar_identificacion(self, total: int):
        self.saveState()
        gris = colors.HexColor("#475569")
        borde = colors.HexColor("#CBD5E1")
        self.setFillColor(gris)
        self.setStrokeColor(borde)
        self.setFont("Helvetica", 6.8)
        if self._pageNumber > 1:
            self.drawString(1.35 * cm, letter[1] - 0.72 * cm, f"UTECAN · {self._matricula} · {self._alumno}")
            self.drawRightString(letter[0] - 1.35 * cm, letter[1] - 0.72 * cm, self._folio)
            self.line(1.35 * cm, letter[1] - 0.9 * cm, letter[0] - 1.35 * cm, letter[1] - 0.9 * cm)
        self.drawRightString(letter[0] - 1.35 * cm, 0.67 * cm, f"Página {self._pageNumber} de {total}")
        self.restoreState()


class EliminarAcuerdoPruebaInput(BaseModel):
    motivo: str = Field(..., min_length=8, max_length=300)


def _iso_utc(fecha: datetime.datetime | None) -> str | None:
    """Los DateTime persistidos son UTC sin tzinfo; la API debe declararlos como UTC."""
    if fecha is None:
        return None
    if fecha.tzinfo is None:
        fecha = fecha.replace(tzinfo=datetime.timezone.utc)
    return fecha.astimezone(datetime.timezone.utc).isoformat().replace("+00:00", "Z")


def _fecha_hora_clase_mx(fecha: datetime.date, hora: str | None) -> str:
    """Combina la fecha académica con la hora oficial y conserva la zona de México."""
    if not hora:
        return fecha.isoformat()
    try:
        hora_local = datetime.time.fromisoformat(hora)
    except ValueError:
        return fecha.isoformat()
    return datetime.datetime.combine(fecha, hora_local, tzinfo=MX_TIMEZONE).isoformat()


def _nombre_alumno(alumno: CatalogoAlumno) -> str:
    return " ".join(filter(None, [
        alumno.apellido_paterno, alumno.apellido_materno, alumno.nombres,
    ])).strip()


def _clave_materia(carga: CargaDocente) -> str:
    return (
        f"materia:{carga.materia_id}" if carga.materia_id
        else f"actividad:{carga.actividad_nombre.strip().upper()}:{carga.docente_id}"
    )


def _estado_materia(
    porcentaje: float | None, promedio: float | None,
    clases_registradas: int = MINIMO_CLASES_SEMAFORO,
    evidencias_registradas: int = 0,
    faltas: int = 0,
    faltas_consecutivas: int = 0,
) -> str:
    """Clasifica el seguimiento preventivo solo con asistencia del cuatrimestre."""
    if clases_registradas == 0:
        return "SIN_DATOS"
    if clases_registradas < MINIMO_CLASES_SEMAFORO:
        return "BASE_INSUFICIENT"
    if porcentaje is not None and porcentaje < UMBRAL_ASISTENCIA_RIESGO:
        # Una sola falta en las primeras tres o cuatro clases requiere atención,
        # pero todavía no constituye por sí misma un patrón de riesgo alto.
        if clases_registradas >= 5 or faltas >= 2 or faltas_consecutivas >= UMBRAL_RACHA_RIESGO:
            return "RIESGO_ALTO"
        return "RIESGO_MEDIO"
    if porcentaje is not None and porcentaje < UMBRAL_ASISTENCIA_ATENCION:
        return "RIESGO_MEDIO"
    if porcentaje is not None:
        return "REGULAR"
    return "SIN_DATOS"


def _momento_clase(clase: ClaseDocente, carga: CargaDocente | None):
    hora = carga.hora_inicio if carga else None
    try:
        hora_clase = datetime.time.fromisoformat(hora) if hora else datetime.time.min
    except ValueError:
        hora_clase = datetime.time.min
    return datetime.datetime.combine(clase.fecha, hora_clase), clase.id


def _racha_reciente_por_materia(
    asistencias: list[AsistenciaDocente],
    clase_por_id: dict[int, ClaseDocente],
    carga_por_id: dict[int, CargaDocente],
) -> dict:
    """Obtiene la mayor racha vigente de FALTA, separada por materia."""
    por_materia = defaultdict(list)
    nombres = {}
    for asistencia in asistencias:
        clase = clase_por_id.get(asistencia.clase_docente_id)
        carga = carga_por_id.get(clase.carga_docente_id) if clase else None
        if not clase or not carga:
            continue
        clave = _clave_materia(carga)
        nombres[clave] = carga.actividad_nombre
        por_materia[clave].append((asistencia, clase, carga))

    rachas = []
    for clave, registros in por_materia.items():
        registros.sort(
            key=lambda item: _momento_clase(item[1], item[2]), reverse=True,
        )
        cantidad = 0
        fechas = []
        for asistencia, clase, _carga in registros:
            if asistencia.estado != "FALTA":
                break
            cantidad += 1
            fechas.append(clase.fecha)
        if cantidad:
            rachas.append({
                "materia_clave": clave,
                "materia": nombres[clave],
                "cantidad": cantidad,
                "desde": min(fechas).isoformat(),
                "hasta": max(fechas).isoformat(),
            })
    if not rachas:
        return {
            "cantidad": 0, "materia": None, "materia_clave": None,
            "desde": None, "hasta": None,
            "registros_analizados": len(asistencias),
        }
    resultado = max(rachas, key=lambda item: (item["cantidad"], item["hasta"]))
    resultado["registros_analizados"] = len(asistencias)
    return resultado


def _clasificar_panorama(
    porcentaje: float | None,
    promedio: float | None,
    racha: dict,
    acuerdos_pendientes: int,
    reportes_abiertos: int,
    registros_asistencia: int = 0,
    cobertura_sesiones: float | None = None,
    semana_academica: int | None = None,
    faltas: int = 0,
) -> tuple[str, list[str]]:
    razones_riesgo = []
    razones_atencion = []
    if porcentaje is not None and porcentaje < UMBRAL_ASISTENCIA_RIESGO:
        razon = f"Asistencia de {porcentaje}% (menor a {UMBRAL_ASISTENCIA_RIESGO:g}%)"
        if registros_asistencia >= 5 or faltas >= 2 or racha["cantidad"] >= UMBRAL_RACHA_RIESGO:
            razones_riesgo.append(razon)
        else:
            razones_atencion.append(f"{razon}; señal preventiva con muestra inicial")
    elif porcentaje is not None and porcentaje < UMBRAL_ASISTENCIA_ATENCION:
        razones_atencion.append(f"Asistencia de {porcentaje}% (menor a {UMBRAL_ASISTENCIA_ATENCION:g}%)")
    if racha["cantidad"] >= UMBRAL_RACHA_RIESGO:
        razones_riesgo.append(f"{racha['cantidad']} faltas consecutivas en {racha['materia']}")
    elif racha["cantidad"] >= UMBRAL_RACHA_ATENCION:
        razones_atencion.append(f"{racha['cantidad']} faltas consecutivas en {racha['materia']}")
    if acuerdos_pendientes:
        razones_atencion.append(f"{acuerdos_pendientes} acuerdo(s) pendiente(s)")
    if reportes_abiertos:
        razones_atencion.append(f"{reportes_abiertos} reporte(s) abierto(s)")

    if cobertura_sesiones is not None and cobertura_sesiones < UMBRAL_COBERTURA_MINIMA and not acuerdos_pendientes and not reportes_abiertos:
        contexto = f"Semana {semana_academica} · " if semana_academica else ""
        return "BASE_INSUFICIENT", [
            f"{contexto}aún no hay base suficiente: {cobertura_sesiones:g}% de sesiones capturadas"
        ]

    # Los acuerdos y reportes conservan su valor preventivo desde el primer
    # registro. Los porcentajes académicos necesitan una base mínima para no
    # convertir una sola clase en un semáforo definitivo.
    if registros_asistencia < MINIMO_CLASES_SEMAFORO and not acuerdos_pendientes and not reportes_abiertos:
        if registros_asistencia == 0:
            return "SIN_DATOS", ["Sin asistencias registradas"]
        return "BASE_INSUFICIENT", [
            f"Base preliminar: {registros_asistencia} de {MINIMO_CLASES_SEMAFORO} clases mínimas"
        ]

    if razones_riesgo:
        return "RIESGO", razones_riesgo + razones_atencion
    if razones_atencion:
        return "ATENCION", razones_atencion
    if porcentaje is None:
        return "SIN_DATOS", ["Sin asistencias registradas"]
    return "REGULAR", ["Sin indicadores preventivos en los registros disponibles"]


def _alerta_inmediata(racha: dict) -> dict:
    if racha.get("registros_analizados", 0) < MINIMO_CLASES_SEMAFORO:
        nivel = "GRIS"
        razones = [f"Base preliminar: {racha.get('registros_analizados', 0)} de {MINIMO_CLASES_SEMAFORO} clases mínimas"]
    elif racha["cantidad"] >= UMBRAL_RACHA_RIESGO:
        nivel = "ROJO"
        razones = [f"{racha['cantidad']} faltas consecutivas en {racha['materia']}"]
    elif racha["cantidad"] >= UMBRAL_RACHA_ATENCION:
        nivel = "AMARILLO"
        razones = [f"{racha['cantidad']} faltas consecutivas en {racha['materia']}"]
    else:
        nivel = "VERDE"
        razones = ["Sin rachas recientes de faltas por materia"]
    return {"nivel": nivel, "razones": razones, "racha": racha}


def _resumen_asistencia_ventana(
    asistencias: list[AsistenciaDocente],
    clase_por_id: dict[int, ClaseDocente],
    fecha_inicio: datetime.date,
    fecha_fin: datetime.date,
) -> dict:
    registros = [
        asistencia for asistencia in asistencias
        if (clase := clase_por_id.get(asistencia.clase_docente_id))
        and fecha_inicio <= clase.fecha <= fecha_fin
    ]
    conteos = {estado.lower(): 0 for estado in ESTADOS_ASISTENCIA}
    for asistencia in registros:
        if asistencia.estado in ESTADOS_ASISTENCIA:
            conteos[asistencia.estado.lower()] += 1
    asistio = conteos["presente"] + conteos["retardo"] + conteos["justificada"]
    porcentaje = round(asistio * 100 / len(registros), 1) if registros else None
    return {
        "desde": fecha_inicio.isoformat(),
        "hasta": fecha_fin.isoformat(),
        "registros": len(registros),
        "porcentaje": porcentaje,
        **conteos,
    }


def _tendencias_asistencia(
    asistencias: list[AsistenciaDocente],
    clases: list[ClaseDocente],
    asistencia_global: float | None,
) -> dict:
    if not clases:
        return {
            "fecha_referencia": None,
            "ultimos_7_dias": None,
            "ultimos_30_dias": None,
            "variacion_7_dias_vs_global": None,
            "variacion_30_dias_vs_global": None,
        }
    fecha_referencia = max(clase.fecha for clase in clases)
    clase_por_id = {clase.id: clase for clase in clases}
    ultimos_7 = _resumen_asistencia_ventana(
        asistencias, clase_por_id,
        fecha_referencia - datetime.timedelta(days=6), fecha_referencia,
    )
    ultimos_30 = _resumen_asistencia_ventana(
        asistencias, clase_por_id,
        fecha_referencia - datetime.timedelta(days=29), fecha_referencia,
    )
    def variacion(periodo):
        if periodo["porcentaje"] is None or asistencia_global is None:
            return None
        return round(periodo["porcentaje"] - asistencia_global, 1)
    return {
        "fecha_referencia": fecha_referencia.isoformat(),
        "ultimos_7_dias": ultimos_7,
        "ultimos_30_dias": ultimos_30,
        "variacion_7_dias_vs_global": variacion(ultimos_7),
        "variacion_30_dias_vs_global": variacion(ultimos_30),
    }


def _calidad_datos(
    materias: list[dict],
    clases: list[ClaseDocente],
    asistencias: list[AsistenciaDocente],
) -> dict:
    materias_sin_asistencia = [
        materia["materia"] for materia in materias
        if materia["asistencias_registradas"] == 0
    ]
    actualizaciones_asistencia = [
        asistencia.actualizado_en for asistencia in asistencias
        if asistencia.actualizado_en
    ]
    advertencias = []
    if not clases:
        advertencias.append("No hay clases registradas para el grupo actual")
    if materias_sin_asistencia:
        advertencias.append(
            f"{len(materias_sin_asistencia)} {'materia' if len(materias_sin_asistencia) == 1 else 'materias'} sin asistencias capturadas"
        )
    if not advertencias:
        advertencias.append("Sin advertencias de captura en el periodo actual")
    return {
        "calculado_en": datetime.datetime.now(datetime.timezone.utc).isoformat().replace("+00:00", "Z"),
        "ultima_clase": max((clase.fecha for clase in clases), default=None).isoformat() if clases else None,
        "ultima_actualizacion_asistencia": _iso_utc(max(actualizaciones_asistencia)) if actualizaciones_asistencia else None,
        "materias_sin_asistencia": materias_sin_asistencia,
        "materias_sin_evidencias": [],
        "advertencias": advertencias,
    }


def _cumplimiento_sesiones(
    db: Session,
    periodo_id: int | None,
    cargas: list[CargaDocente],
    clases: list[ClaseDocente],
    fecha_corte: datetime.date | None = None,
) -> dict:
    """Compara ocurrencias lectivas del horario con clases registradas.

    El cálculo requiere un calendario publicado con hitos oficiales de inicio y
    fin. Suspensiones o recesos prevalecen sobre cualquier evento lectivo.
    """
    base = {
        "disponible": False,
        "estado": "SIN_CALENDARIO",
        "porcentaje": None,
        "sesiones_esperadas": 0,
        "sesiones_registradas": 0,
        "sesiones_sin_registro": 0,
        "sesiones_adicionales": 0,
        "sesiones_pendientes": [],
        "fecha_inicio": None,
        "fecha_corte": None,
        "fecha_fin_oficial": None,
        "mensaje": "Se requiere un calendario académico publicado con fechas oficiales de inicio y fin",
    }
    if not periodo_id or not cargas:
        return base
    calendario = db.query(CalendarioAcademico).filter(
        CalendarioAcademico.periodo_id == periodo_id,
        CalendarioAcademico.estado == "PUBLICADO",
    ).first()
    if not calendario:
        return base
    eventos = db.query(EventoCalendarioAcademico).filter(
        EventoCalendarioAcademico.calendario_id == calendario.id,
        EventoCalendarioAcademico.activo == True,
    ).all()
    inicios = [
        evento.fecha_inicio for evento in eventos
        if evento.tipo == "INICIO_CUATRIMESTRE"
    ]
    finales = [
        evento.fecha_fin for evento in eventos
        if evento.tipo in {"FIN_ACTIVIDADES_ACADEMICAS", "FIN_CUATRIMESTRE"}
    ]
    if not inicios or not finales:
        return {
            **base,
            "estado": "CALENDARIO_INCOMPLETO",
            "mensaje": "El calendario publicado no define inicio y fin oficiales del periodo",
        }
    fecha_inicio = min(inicios)
    fecha_fin_oficial = max(finales)
    hoy_mx = datetime.datetime.now(MX_TIMEZONE).date()
    corte = min(fecha_corte or hoy_mx, fecha_fin_oficial)
    if corte < fecha_inicio:
        return {
            **base,
            "estado": "PERIODO_NO_INICIADO",
            "fecha_inicio": fecha_inicio.isoformat(),
            "fecha_corte": corte.isoformat(),
            "fecha_fin_oficial": fecha_fin_oficial.isoformat(),
            "mensaje": "El periodo académico todavía no inicia",
        }

    def requiere_asistencia(fecha):
        aplicables = [
            evento for evento in eventos
            if evento.fecha_inicio <= fecha <= evento.fecha_fin
        ]
        restrictivos = [
            evento for evento in aplicables
            if not evento.requiere_asistencia or not evento.permite_iniciar_clase
        ]
        if restrictivos:
            return False
        return True

    esperadas = set()
    for carga in cargas:
        fecha = fecha_inicio
        while fecha <= corte:
            if fecha.weekday() == carga.dia_semana and requiere_asistencia(fecha):
                esperadas.add((carga.id, fecha))
            fecha += datetime.timedelta(days=1)
    registradas = {(clase.carga_docente_id, clase.fecha) for clase in clases}
    registradas_esperadas = esperadas & registradas
    adicionales = registradas - esperadas
    total_esperadas = len(esperadas)
    total_registradas = len(registradas_esperadas)
    porcentaje = round(total_registradas * 100 / total_esperadas, 1) if total_esperadas else None
    cargas_por_id = {carga.id: carga for carga in cargas}
    sesiones_pendientes = []
    for carga_id, fecha in sorted(esperadas - registradas, key=lambda item: (item[1], item[0])):
        carga = cargas_por_id.get(carga_id)
        if not carga:
            continue
        grupo = carga.grupo_academico
        sesiones_pendientes.append({
            "carga_docente_id": carga.id,
            "fecha": fecha.isoformat(),
            "hora_inicio": carga.hora_inicio,
            "hora_fin": carga.hora_fin,
            "materia": carga.actividad_nombre,
            "docente": carga.docente.nombre if carga.docente else "Docente sin identificar",
            "grupo": f"{grupo.cuatrimestre}° {grupo.grupo}" if grupo else None,
            "estado": "SIN_LISTA_CAPTURADA",
        })
    return {
        "disponible": True,
        "estado": "CALCULADO",
        "porcentaje": porcentaje,
        "sesiones_esperadas": total_esperadas,
        "sesiones_registradas": total_registradas,
        "sesiones_sin_registro": max(0, total_esperadas - total_registradas),
        "sesiones_adicionales": len(adicionales),
        "sesiones_pendientes": sesiones_pendientes,
        "fecha_inicio": fecha_inicio.isoformat(),
        "fecha_corte": corte.isoformat(),
        "fecha_fin_oficial": fecha_fin_oficial.isoformat(),
        "mensaje": "Sesiones registradas respecto de las sesiones lectivas esperadas según horario y calendario oficial",
    }


def _acceso_institucional(db: Session, usuario: Usuario) -> bool:
    return puede_consultar_expediente(db, usuario)


def _ids_alumnos_accesibles(db: Session, usuario: Usuario):
    """IDs visibles: únicamente tutorados para DOCENTE; acceso global institucional."""
    if _acceso_institucional(db, usuario):
        return None
    # La asignación tutorial activa es el hecho que concede acceso. El usuario
    # puede tener LAB_ADMIN u otro rol principal y ejercer además como tutor.
    tutorados = {
        row[0] for row in (
            db.query(AsignacionTutoria.alumno_id)
            .join(GrupoTutorado, GrupoTutorado.id == AsignacionTutoria.grupo_tutorado_id)
            .filter(
                GrupoTutorado.tutor_id == usuario.id,
                GrupoTutorado.activo == True,
                AsignacionTutoria.activo == True,
            ).distinct().all()
        )
    }
    if tutorados:
        return tutorados
    # Un docente sin grupo tutorado puede abrir el módulo, pero no obtiene
    # alumnos ni expedientes. Los demás roles sin permiso reciben 403.
    if usuario.rol == RolUsuario.DOCENTE:
        return set()
    raise HTTPException(403, "No tienes autorización para consultar el expediente académico")


def _obtener_alumno_autorizado(db: Session, alumno_id: int, usuario: Usuario) -> CatalogoAlumno:
    alumno = db.query(CatalogoAlumno).filter(CatalogoAlumno.id == alumno_id).first()
    if not alumno:
        raise HTTPException(404, "Alumno no encontrado")
    ids = _ids_alumnos_accesibles(db, usuario)
    if ids is not None and alumno.id not in ids:
        raise HTTPException(403, "No tienes acceso al expediente de este alumno")
    return alumno


@router.delete("/acuerdos/{acuerdo_id}", summary="Eliminar un acuerdo capturado durante pruebas")
def eliminar_acuerdo_prueba(
    acuerdo_id: int,
    data: EliminarAcuerdoPruebaInput,
    request: Request,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    """Depuración excepcional y auditada; no es una operación cotidiana del expediente."""
    if not _acceso_institucional(db, current_user):
        raise HTTPException(403, "Solo un responsable institucional puede depurar acuerdos de prueba")
    acuerdo = db.query(SeguimientoAlumnoDocente).filter(
        SeguimientoAlumnoDocente.id == acuerdo_id,
        SeguimientoAlumnoDocente.tipo == "ACUERDO",
    ).first()
    if not acuerdo:
        raise HTTPException(404, "Acuerdo no encontrado")
    if db.query(ReporteTutor).filter(ReporteTutor.seguimiento_docente_id == acuerdo.id).first():
        raise HTTPException(409, "El acuerdo está vinculado a un reporte de Tutoría y no puede eliminarse")

    detalle_auditoria = {
        "motivo": data.motivo.strip(),
        "alumno_id": acuerdo.alumno_id,
        "docente_id": acuerdo.docente_id,
        "carga_docente_id": acuerdo.carga_docente_id,
        "titulo": acuerdo.titulo,
        "detalle": acuerdo.detalle,
        "estado": acuerdo.estado,
        "creado_en": acuerdo.creado_en.isoformat(),
    }
    db.delete(acuerdo)
    db.commit()
    registrar(
        db, accion=Accion.ELIMINAR_ACUERDO_PRUEBA, recurso=Recurso.ACUERDO,
        usuario=current_user, recurso_id=acuerdo_id, detalle=detalle_auditoria,
        request=request,
    )
    return {"ok": True, "mensaje": "Acuerdo de prueba eliminado; la acción quedó en auditoría"}


def _grupo_y_cargas(
    db: Session, alumno: CatalogoAlumno, periodo_id: Optional[int] = None,
):
    consulta = (
        db.query(InscripcionAlumno)
        .join(GrupoAcademico, GrupoAcademico.id == InscripcionAlumno.grupo_academico_id)
        .filter(
            InscripcionAlumno.alumno_id == alumno.id,
            InscripcionAlumno.estado == "ACTIVO",
            GrupoAcademico.activo == True,
        )
    )
    if periodo_id is not None:
        consulta = consulta.filter(GrupoAcademico.periodo_id == periodo_id)
    inscripcion = consulta.order_by(InscripcionAlumno.inscrito_en.desc()).first()
    grupo = (
        db.query(GrupoAcademico).filter(GrupoAcademico.id == inscripcion.grupo_academico_id).first()
        if inscripcion else None
    )
    cargas = (
        db.query(CargaDocente).filter(
            CargaDocente.grupo_academico_id == grupo.id,
            CargaDocente.tipo_actividad == "CLASE",
            or_(CargaDocente.activo == True, CargaDocente.clases.any()),
        ).order_by(CargaDocente.actividad_nombre, CargaDocente.dia_semana).all()
        if grupo else []
    )
    return grupo, cargas


def _agrupar_materias(db: Session, alumno: CatalogoAlumno, cargas: list[CargaDocente]):
    resoluciones = resoluciones_academicas(db, [carga.id for carga in cargas])
    grupos = {}
    for carga in cargas:
        clave = _clave_materia(carga)
        if clave not in grupos:
            docente = db.query(Usuario).filter(Usuario.id == carga.docente_id).first()
            grupos[clave] = {
                "clave": clave,
                "materia_id": carga.materia_id,
                "materia": carga.actividad_nombre,
                "docente_id": carga.docente_id,
                "docente": docente.nombre if docente else None,
                "carga_ids": [],
                "horarios": [],
            }
        grupos[clave]["carga_ids"].append(carga.id)
        grupos[clave]["horarios"].append({
            "dia_semana": carga.dia_semana,
            "hora_inicio": carga.hora_inicio,
            "hora_fin": carga.hora_fin,
        })

    materias = []
    for item in grupos.values():
        carga_ids = item["carga_ids"]
        cargas_materia = [carga for carga in cargas if carga.id in carga_ids]
        carga_por_id = {carga.id: carga for carga in cargas_materia}
        candidatas = db.query(ClaseDocente).filter(
            ClaseDocente.carga_docente_id.in_(carga_ids),
        ).all()
        # Una clase puede existir en la carga anterior y en su versión vigente.
        # Consolidamos por linaje y fecha, dando prioridad al acta cerrada.
        por_linaje_fecha = {}
        for clase in candidatas:
            carga = carga_por_id.get(clase.carga_docente_id)
            if not carga:
                continue
            linaje = carga.carga_linaje_id or carga.id
            clave_sesion = (linaje, clase.fecha)
            preferencia = (clase.estado == "CERRADA", clase.fin is not None, clase.id)
            actual = por_linaje_fecha.get(clave_sesion)
            if actual is None or preferencia > actual[0]:
                por_linaje_fecha[clave_sesion] = (preferencia, clase)
        sesiones = [fila[1] for fila in por_linaje_fecha.values()]
        clases_abiertas = sum(estado_operativo(clase, resoluciones) in ESTADOS_ACTIVOS for clase in sesiones)
        clases = [clase for clase in sesiones if clase.estado == "CERRADA"]
        clase_ids = [c.id for c in clases]
        asistencias = (
            db.query(AsistenciaDocente).filter(
                AsistenciaDocente.clase_docente_id.in_(clase_ids),
                AsistenciaDocente.alumno_id == alumno.id,
            ).all() if clase_ids else []
        )
        conteos = {estado.lower(): 0 for estado in ESTADOS_ASISTENCIA}
        for asistencia in asistencias:
            if asistencia.estado in ESTADOS_ASISTENCIA:
                conteos[asistencia.estado.lower()] += 1
        total = len(asistencias)
        asistio = conteos["presente"] + conteos["retardo"] + conteos["justificada"]
        porcentaje = round(asistio * 100 / total, 1) if total else None
        faltas_detalle = []
        clase_por_id = {clase.id: clase for clase in clases}
        for asistencia in asistencias:
            if asistencia.estado != "FALTA":
                continue
            clase = clase_por_id.get(asistencia.clase_docente_id)
            carga = carga_por_id.get(clase.carga_docente_id) if clase else None
            if clase and carga:
                faltas_detalle.append({
                    "fecha": clase.fecha.isoformat(),
                    "hora_inicio": carga.hora_inicio,
                    "hora_fin": carga.hora_fin,
                })
        faltas_detalle.sort(key=lambda falta: (falta["fecha"], falta["hora_inicio"]))

        registros = db.query(SeguimientoAlumnoDocente).filter(
            SeguimientoAlumnoDocente.carga_docente_id.in_(carga_ids),
            SeguimientoAlumnoDocente.alumno_id == alumno.id,
        ).order_by(SeguimientoAlumnoDocente.creado_en.desc()).all()
        calificaciones = [r for r in registros if r.tipo == "CALIFICACION" and r.calificacion is not None]
        promedio = (
            round(sum(r.calificacion for r in calificaciones) / len(calificaciones), 1)
            if calificaciones else None
        )
        acuerdos = [r for r in registros if r.tipo == "ACUERDO"]
        racha = _racha_reciente_por_materia(
            asistencias,
            {clase.id: clase for clase in clases},
            carga_por_id,
        )
        estado = _estado_materia(
            porcentaje, promedio, total, len(calificaciones),
            conteos["falta"], racha["cantidad"],
        )

        materias.append({
            **item,
            "clases_registradas": len(clases),
            "clases_abiertas": clases_abiertas,
            "asistencias_registradas": total,
            "sin_registro": max(0, len(clases) - total),
            "faltas_detalle": faltas_detalle,
            **conteos,
            "porcentaje_asistencia": porcentaje,
            "promedio_evidencias": promedio,
            "evaluaciones_registradas": len(calificaciones),
            "acuerdos_pendientes": sum(1 for r in acuerdos if r.estado == "PENDIENTE"),
            "faltas_consecutivas": racha["cantidad"],
            "estado": estado,
            "evaluaciones": [{
                "id": r.id, "titulo": r.titulo, "detalle": r.detalle,
                "calificacion": r.calificacion, "fecha": r.creado_en.isoformat(),
            } for r in calificaciones],
        })
    return materias


def _semaforo(materias, acuerdos, reportes):
    razones = []
    asistencia_global = None
    total_regs = sum(m["asistencias_registradas"] for m in materias)
    total_asistio = sum(
        m["presente"] + m["retardo"] + m["justificada"] for m in materias
    )
    total_faltas = sum(m.get("falta", 0) for m in materias)
    if total_regs:
        asistencia_global = round(total_asistio * 100 / total_regs, 1)
    riesgos_altos = sum(1 for m in materias if m["estado"] == "RIESGO_ALTO")
    riesgos_medios = sum(1 for m in materias if m["estado"] == "RIESGO_MEDIO")
    acuerdos_vencidos = sum(
        1 for a in acuerdos
        if a.estado == "PENDIENTE" and a.fecha_revision and a.fecha_revision < datetime.date.today()
    )
    reportes_abiertos = sum(1 for r in reportes if r.estado in ESTADOS_ABIERTOS)
    reportes_altos = sum(
        1 for r in reportes if r.estado in ESTADOS_ABIERTOS and r.prioridad == "ALTA"
    )
    base_suficiente = total_regs >= MINIMO_CLASES_SEMAFORO
    riesgo_porcentaje_consolidado = bool(
        base_suficiente and asistencia_global is not None
        and asistencia_global < UMBRAL_ASISTENCIA_RIESGO
        and (total_regs >= 5 or total_faltas >= 2)
    )

    if riesgo_porcentaje_consolidado:
        razones.append(f"Asistencia global crítica de {asistencia_global}%")
    elif base_suficiente and asistencia_global is not None and asistencia_global < UMBRAL_ASISTENCIA_RIESGO:
        razones.append(f"Asistencia global preventiva de {asistencia_global}% con muestra inicial")
    if riesgos_altos:
        razones.append(f"{riesgos_altos} materia(s) en riesgo alto")
    if riesgos_medios:
        razones.append(f"{riesgos_medios} materia(s) en riesgo medio")
    if acuerdos_vencidos:
        razones.append(f"{acuerdos_vencidos} acuerdo(s) vencido(s)")
    if reportes_altos:
        razones.append(f"{reportes_altos} reporte(s) de prioridad alta abierto(s)")
    elif reportes_abiertos:
        razones.append(f"{reportes_abiertos} reporte(s) abierto(s)")
    if (base_suficiente and asistencia_global is not None
            and UMBRAL_ASISTENCIA_RIESGO <= asistencia_global < UMBRAL_ASISTENCIA_ATENCION):
        razones.append(f"Asistencia global preventiva de {asistencia_global}%")

    if riesgos_altos >= UMBRAL_MATERIAS_ALTAS_ROJO or reportes_altos or riesgo_porcentaje_consolidado:
        nivel = "ROJO"
    elif riesgos_altos or riesgos_medios or acuerdos_vencidos or reportes_abiertos or (
        base_suficiente and asistencia_global is not None and asistencia_global < UMBRAL_ASISTENCIA_ATENCION
    ):
        nivel = "AMARILLO"
        if not razones:
            razones.append("Existen indicadores académicos que requieren observación")
    elif not base_suficiente:
        nivel = "GRIS"
        razones.append(f"Base preliminar: {total_regs} de {MINIMO_CLASES_SEMAFORO} asistencias mínimas")
    else:
        nivel = "VERDE"
        razones.append("Sin indicadores críticos en los registros disponibles")
    return nivel, razones, asistencia_global


def _calcular_patron_asistencia(
    cargas: list[CargaDocente],
    clases: list[ClaseDocente],
    asistencias: list[AsistenciaDocente],
    excluir_justificadas: bool = False,
):
    carga_por_id = {carga.id: carga for carga in cargas}
    clase_por_id = {clase.id: clase for clase in clases}
    registros = []
    for asistencia in asistencias:
        if excluir_justificadas and asistencia.estado == "JUSTIFICADA":
            continue
        clase = clase_por_id.get(asistencia.clase_docente_id)
        carga = carga_por_id.get(clase.carga_docente_id) if clase else None
        if not clase or not carga:
            continue
        registros.append({
            "fecha": clase.fecha,
            "dia_semana": clase.fecha.weekday(),
            "hora_inicio": carga.hora_inicio,
            "hora_fin": carga.hora_fin,
            "materia": carga.actividad_nombre,
            "estado": asistencia.estado,
        })

    bloques = defaultdict(list)
    dias_semana = defaultdict(list)
    fechas = defaultdict(list)
    for registro in registros:
        bloques[(registro["hora_inicio"], registro["hora_fin"])].append(registro)
        dias_semana[registro["dia_semana"]].append(registro)
        fechas[registro["fecha"]].append(registro)

    def resumir(items):
        conteos = {estado.lower(): 0 for estado in ESTADOS_ASISTENCIA}
        for item in items:
            conteos[item["estado"].lower()] += 1
        total = len(items)
        asistio = conteos["presente"] + conteos["retardo"] + conteos["justificada"]
        return {
            "total": total,
            **conteos,
            "porcentaje_asistencia": round(asistio * 100 / total, 1) if total else None,
        }

    resumen_bloques = [
        {
            "hora_inicio": hora_inicio,
            "hora_fin": hora_fin,
            **resumir(items),
        }
        for (hora_inicio, hora_fin), items in sorted(bloques.items())
    ]
    nombres_dias = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"]
    mapa = []
    for dia_num in sorted(dias_semana):
        items_dia = dias_semana[dia_num]
        celdas = []
        for (hora_inicio, hora_fin), items_bloque in sorted(bloques.items()):
            coincidentes = [
                item for item in items_dia
                if item["hora_inicio"] == hora_inicio and item["hora_fin"] == hora_fin
            ]
            celdas.append({
                "hora_inicio": hora_inicio,
                "hora_fin": hora_fin,
                **resumir(coincidentes),
            })
        mapa.append({
            "dia_num": dia_num,
            "dia": nombres_dias[dia_num],
            "bloques": celdas,
        })

    ausencias_parciales = []
    ausencias_completas = 0
    primera_hora_ausente_luego_asistio = 0
    for fecha, items in sorted(fechas.items(), reverse=True):
        ordenados = sorted(items, key=lambda item: item["hora_inicio"])
        tiene_falta = any(item["estado"] == "FALTA" for item in ordenados)
        tiene_asistencia = any(
            item["estado"] in {"PRESENTE", "RETARDO", "JUSTIFICADA"}
            for item in ordenados
        )
        if tiene_falta and tiene_asistencia:
            if ordenados[0]["estado"] == "FALTA" and any(
                item["estado"] in {"PRESENTE", "RETARDO", "JUSTIFICADA"}
                for item in ordenados[1:]
            ):
                primera_hora_ausente_luego_asistio += 1
            ausencias_parciales.append({
                "fecha": fecha.isoformat(),
                "primera_hora_ausente": ordenados[0]["estado"] == "FALTA",
                "registros": [{
                    "hora_inicio": item["hora_inicio"],
                    "hora_fin": item["hora_fin"],
                    "materia": item["materia"],
                    "estado": item["estado"],
                } for item in ordenados],
            })
        elif tiene_falta and not tiene_asistencia:
            ausencias_completas += 1

    horas = sorted({registro["hora_inicio"] for registro in registros})
    horas_tempranas = set(horas[:2])
    faltas = [registro for registro in registros if registro["estado"] == "FALTA"]
    faltas_tempranas = sum(
        1 for registro in faltas if registro["hora_inicio"] in horas_tempranas
    )
    concentracion = round(faltas_tempranas * 100 / len(faltas), 1) if faltas else 0
    if len(registros) >= 20 and len(faltas) >= 3:
        confianza = "ALTA"
    elif len(registros) >= 8 and len(faltas) >= 2:
        confianza = "MEDIA"
    else:
        confianza = "BAJA"

    if primera_hora_ausente_luego_asistio >= 2:
        hallazgo = (
            f"En {primera_hora_ausente_luego_asistio} días faltó a su primera clase "
            "registrada y asistió a clases posteriores."
        )
    elif faltas and concentracion >= 60:
        hallazgo = f"El {concentracion}% de sus faltas se concentra en los dos primeros horarios."
    elif faltas:
        hallazgo = "No se observa una concentración horaria suficientemente clara."
    else:
        hallazgo = "No hay faltas en los registros analizados."
    if confianza == "BAJA":
        hallazgo += " Aún hay pocos registros para establecer una tendencia."

    return {
        "resumen": {
            "registros_analizados": len(registros),
            "faltas": len(faltas),
            "faltas_tempranas": faltas_tempranas,
            "porcentaje_faltas_tempranas": concentracion,
            "dias_ausencia_parcial": len(ausencias_parciales),
            "dias_ausencia_completa": ausencias_completas,
            "primera_hora_ausente_luego_asistio": primera_hora_ausente_luego_asistio,
            "confianza": confianza,
            "hallazgo": hallazgo,
        },
        "bloques": resumen_bloques,
        "mapa_semanal": mapa,
        "ausencias_parciales": ausencias_parciales[:20],
    }


def _grupos_accesibles(db: Session, usuario: Usuario):
    ids = _ids_alumnos_accesibles(db, usuario)
    consulta = (
        db.query(GrupoAcademico)
        .join(
            InscripcionAlumno,
            InscripcionAlumno.grupo_academico_id == GrupoAcademico.id,
        )
        .filter(
            GrupoAcademico.activo == True,
            InscripcionAlumno.estado == "ACTIVO",
        )
    )
    if ids is not None:
        if not ids:
            return []
        consulta = consulta.filter(InscripcionAlumno.alumno_id.in_(ids))
    return consulta.distinct().order_by(
        GrupoAcademico.periodo_id.desc(), GrupoAcademico.carrera,
        GrupoAcademico.cuatrimestre, GrupoAcademico.grupo,
    ).all()


@router.get("/panorama/grupos", summary="Grupos accesibles para seguimiento académico")
def panorama_grupos(
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    ids_accesibles = _ids_alumnos_accesibles(db, current_user)
    grupos = _grupos_accesibles(db, current_user)
    resultado = []
    for grupo in grupos:
        alumnos_query = db.query(InscripcionAlumno.alumno_id).filter(
            InscripcionAlumno.grupo_academico_id == grupo.id,
            InscripcionAlumno.estado == "ACTIVO",
        )
        if ids_accesibles is not None:
            alumnos_query = alumnos_query.filter(
                InscripcionAlumno.alumno_id.in_(ids_accesibles),
            )
        total = alumnos_query.distinct().count()
        cargas_grupo = db.query(CargaDocente).filter(
            CargaDocente.grupo_academico_id == grupo.id,
            CargaDocente.tipo_actividad == "CLASE",
            CargaDocente.activo == True,
        ).all()
        # Una materia puede ocupar varios bloques semanales. El panorama debe
        # contar identidades académicas, no filas de horario.
        materias = len({_clave_materia(carga) for carga in cargas_grupo})
        periodo = grupo.periodo.clave if grupo.periodo else None
        resultado.append({
            "id": grupo.id,
            "carrera": grupo.carrera,
            "cuatrimestre": grupo.cuatrimestre,
            "grupo": grupo.grupo,
            "turno": grupo.turno,
            "periodo": periodo,
            "total_alumnos": total,
            "materias": materias,
        })
    return resultado


@router.get("/panorama/riesgos", summary="Resumen de riesgo académico de los grupos accesibles")
def panorama_riesgos_division(
    periodo_id: Optional[int] = Query(default=None, gt=0),
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    """Consolida el semáforo de los grupos visibles sin ampliar permisos del expediente."""
    grupos = _grupos_accesibles(db, current_user)
    periodo_etiqueta = None
    if periodo_id is not None:
        periodo = db.query(PeriodoEscolar).filter(PeriodoEscolar.id == periodo_id).first()
        if not periodo:
            raise HTTPException(404, "Periodo académico no encontrado")
        periodo_etiqueta = periodo.clave
        grupos = [grupo for grupo in grupos if grupo.periodo_id == periodo_id]
    elif grupos and grupos[0].periodo:
        periodo_etiqueta = grupos[0].periodo.clave

    grupos_resultado = []
    alumnos_por_id = {}
    prioridad = {"RIESGO": 0, "ATENCION": 1, "BASE_INSUFICIENT": 2, "SIN_DATOS": 3, "REGULAR": 4}
    for grupo in grupos:
        panorama = panorama_alumnos_grupo(
            grupo_id=grupo.id,
            materia_clave=None,
            q="",
            estado="TODOS",
            pagina=1,
            limite=100,
            db=db,
            current_user=current_user,
        )
        # Los grupos suelen ser pequeños, pero se recorren las páginas restantes
        # para que el concentrado no omita casos en grupos numerosos.
        alumnos_grupo = list(panorama["alumnos"])
        for pagina in range(2, panorama["paginacion"]["paginas"] + 1):
            pagina_data = panorama_alumnos_grupo(
                grupo_id=grupo.id,
                materia_clave=None,
                q="",
                estado="TODOS",
                pagina=pagina,
                limite=100,
                db=db,
                current_user=current_user,
            )
            alumnos_grupo.extend(pagina_data["alumnos"])

        contexto = {
            "id": grupo.id,
            "carrera": grupo.carrera,
            "cuatrimestre": grupo.cuatrimestre,
            "grupo": grupo.grupo,
            "turno": grupo.turno,
            "periodo": grupo.periodo.clave if grupo.periodo else None,
        }
        resumen = panorama["resumen"]
        grupos_resultado.append({
            **contexto,
            "total_alumnos": resumen["total_alumnos"],
            "alumnos_riesgo": resumen["alumnos_riesgo"],
            "alumnos_atencion": resumen["alumnos_atencion"],
            "base_insuficiente": resumen["base_insuficiente"],
            "sin_datos": resumen["sin_datos"],
            "clases_registradas": resumen["clases_registradas"],
        })
        for alumno in alumnos_grupo:
            fila = {
                **alumno,
                "grupo_id": grupo.id,
                "carrera": grupo.carrera,
                "cuatrimestre": grupo.cuatrimestre,
                "grupo": grupo.grupo,
                "periodo": grupo.periodo.clave if grupo.periodo else None,
                "grupos": [],
            }
            clave = str(alumno["id"])
            existente = alumnos_por_id.get(clave)
            informacion_grupo = {"id": grupo.id, "carrera": grupo.carrera, "cuatrimestre": grupo.cuatrimestre, "grupo": grupo.grupo}
            if existente:
                existente["grupos"].append(informacion_grupo)
                if prioridad.get(alumno["estado"], 99) < prioridad.get(existente["estado"], 99):
                    fila["grupos"] = existente["grupos"]
                    alumnos_por_id[clave] = fila
            else:
                fila["grupos"] = [informacion_grupo]
                alumnos_por_id[clave] = fila

    alumnos_unicos = list(alumnos_por_id.values())
    totales = {estado: sum(1 for alumno in alumnos_unicos if alumno["estado"] == estado) for estado in prioridad}
    grupos_resultado.sort(key=lambda fila: (
        -fila["alumnos_riesgo"], -fila["alumnos_atencion"],
        str(fila["carrera"] or "").lower(), fila["cuatrimestre"], str(fila["grupo"] or "").lower(),
    ))
    alumnos_unicos.sort(key=lambda fila: (
        prioridad.get(fila["estado"], 99),
        str(fila["carrera"] or "").lower(), fila["cuatrimestre"], str(fila["grupo"] or "").lower(),
        str(fila["nombre"] or "").lower(),
    ))
    return {
        "periodo": periodo_etiqueta,
        "resumen": {
            "grupos": len(grupos_resultado),
            "alumnos": len(alumnos_unicos),
            "alumnos_riesgo": totales["RIESGO"],
            "alumnos_atencion": totales["ATENCION"],
            "base_insuficiente": totales["BASE_INSUFICIENT"],
            "sin_datos": totales["SIN_DATOS"],
            "regulares": totales["REGULAR"],
        },
        "grupos": grupos_resultado,
        "alumnos": alumnos_unicos,
    }


@router.get(
    "/panorama/grupos/{grupo_id}/alumnos",
    summary="Indicadores y alumnos paginados de un grupo",
)
def panorama_alumnos_grupo(
    grupo_id: int,
    materia_clave: Optional[str] = Query(default=None, max_length=250),
    q: str = Query(default="", max_length=100),
    estado: str = Query(default="TODOS", pattern="^(TODOS|RIESGO|ATENCION|REGULAR|BASE_INSUFICIENT|SIN_DATOS|CON_REPORTES|CON_ACUERDOS)$"),
    pagina: int = Query(default=1, ge=1),
    limite: int = Query(default=25, ge=10, le=100),
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    grupos_permitidos = {grupo.id for grupo in _grupos_accesibles(db, current_user)}
    if grupo_id not in grupos_permitidos:
        raise HTTPException(403, "No tienes acceso académico a este grupo")
    grupo = db.query(GrupoAcademico).filter(GrupoAcademico.id == grupo_id).first()

    ids_accesibles = _ids_alumnos_accesibles(db, current_user)
    consulta_alumnos = (
        db.query(CatalogoAlumno)
        .join(
            InscripcionAlumno,
            InscripcionAlumno.alumno_id == CatalogoAlumno.id,
        )
        .filter(
            InscripcionAlumno.grupo_academico_id == grupo_id,
            InscripcionAlumno.estado == "ACTIVO",
            CatalogoAlumno.activo == True,
        )
    )
    if ids_accesibles is not None:
        consulta_alumnos = consulta_alumnos.filter(
            CatalogoAlumno.id.in_(ids_accesibles),
        )
    alumnos = consulta_alumnos.distinct().all()
    alumno_ids = [alumno.id for alumno in alumnos]

    todas_cargas = db.query(CargaDocente).filter(
        CargaDocente.grupo_academico_id == grupo_id,
        CargaDocente.tipo_actividad == "CLASE",
        CargaDocente.activo == True,
    ).all()
    materias_disponibles = []
    for clave in dict.fromkeys(_clave_materia(carga) for carga in todas_cargas):
        cargas_materia = [carga for carga in todas_cargas if _clave_materia(carga) == clave]
        docentes = sorted({carga.docente.nombre for carga in cargas_materia if carga.docente})
        materias_disponibles.append({
            "clave": clave,
            "nombre": cargas_materia[0].actividad_nombre,
            "docentes": docentes,
            "cargas": len(cargas_materia),
        })
    materias_disponibles.sort(key=lambda materia: materia["nombre"].lower())
    if materia_clave and materia_clave not in {materia["clave"] for materia in materias_disponibles}:
        raise HTTPException(422, "La materia seleccionada no pertenece al grupo")
    cargas = [
        carga for carga in todas_cargas
        if not materia_clave or _clave_materia(carga) == materia_clave
    ]
    carga_ids = [carga.id for carga in cargas]
    clases = (
        db.query(ClaseDocente).filter(
            ClaseDocente.carga_docente_id.in_(carga_ids),
        ).all() if carga_ids else []
    )
    cumplimiento_sesiones = _cumplimiento_sesiones(
        db, grupo.periodo_id, cargas, clases,
    )
    fecha_inicio_cobertura = (
        datetime.date.fromisoformat(cumplimiento_sesiones["fecha_inicio"])
        if cumplimiento_sesiones.get("fecha_inicio") else None
    )
    fecha_corte_cobertura = (
        datetime.date.fromisoformat(cumplimiento_sesiones["fecha_corte"])
        if cumplimiento_sesiones.get("fecha_corte") else None
    )
    semana_academica = (
        max(1, ((fecha_corte_cobertura - fecha_inicio_cobertura).days // 7) + 1)
        if fecha_inicio_cobertura and fecha_corte_cobertura and fecha_corte_cobertura >= fecha_inicio_cobertura
        else None
    )
    clase_ids = [clase.id for clase in clases]
    clase_por_id = {clase.id: clase for clase in clases}
    carga_por_id = {carga.id: carga for carga in cargas}
    asistencias = (
        db.query(AsistenciaDocente).filter(
            AsistenciaDocente.clase_docente_id.in_(clase_ids),
            AsistenciaDocente.alumno_id.in_(alumno_ids),
        ).all() if clase_ids and alumno_ids else []
    )
    seguimientos = (
        db.query(SeguimientoAlumnoDocente).filter(
            SeguimientoAlumnoDocente.carga_docente_id.in_(carga_ids),
            SeguimientoAlumnoDocente.alumno_id.in_(alumno_ids),
        ).all() if carga_ids and alumno_ids else []
    )
    reportes = (
        db.query(ReporteTutor).filter(
            ReporteTutor.alumno_id.in_(alumno_ids),
        ).all() if alumno_ids and not materia_clave else []
    )

    asistencia_por_alumno = defaultdict(list)
    for asistencia in asistencias:
        asistencia_por_alumno[asistencia.alumno_id].append(asistencia)
    seguimiento_por_alumno = defaultdict(list)
    for registro in seguimientos:
        seguimiento_por_alumno[registro.alumno_id].append(registro)
    reportes_por_alumno = defaultdict(list)
    for reporte in reportes:
        reportes_por_alumno[reporte.alumno_id].append(reporte)

    filas = []
    for alumno in alumnos:
        registros_asistencia = asistencia_por_alumno[alumno.id]
        conteos = {estado_asistencia.lower(): 0 for estado_asistencia in ESTADOS_ASISTENCIA}
        for asistencia in registros_asistencia:
            if asistencia.estado in ESTADOS_ASISTENCIA:
                conteos[asistencia.estado.lower()] += 1
        total_asistencia = len(registros_asistencia)
        asistio = conteos["presente"] + conteos["retardo"] + conteos["justificada"]
        porcentaje = round(asistio * 100 / total_asistencia, 1) if total_asistencia else None

        racha = _racha_reciente_por_materia(
            registros_asistencia, clase_por_id, carga_por_id,
        )

        registros = seguimiento_por_alumno[alumno.id]
        calificaciones = [
            registro.calificacion for registro in registros
            if registro.tipo == "CALIFICACION" and registro.calificacion is not None
        ]
        promedio = (
            round(sum(calificaciones) / len(calificaciones), 1)
            if calificaciones else None
        )
        acuerdos_pendientes = sum(
            1 for registro in registros
            if registro.tipo == "ACUERDO" and registro.estado == "PENDIENTE"
        )
        reportes_abiertos = sum(
            1 for reporte in reportes_por_alumno[alumno.id]
            if reporte.estado in ESTADOS_ABIERTOS
        )
        semaforo, razones_estado = _clasificar_panorama(
            porcentaje, promedio, racha, acuerdos_pendientes, reportes_abiertos,
            total_asistencia,
            cumplimiento_sesiones.get("porcentaje") if cumplimiento_sesiones.get("disponible") else None,
            semana_academica,
            faltas=conteos["falta"],
        )
        filas.append({
            "id": alumno.id,
            "matricula": alumno.matricula,
            "nombre": _nombre_alumno(alumno),
            "asistencia": porcentaje,
            "promedio_evidencias": promedio,
            "faltas": conteos["falta"],
            "retardos": conteos["retardo"],
            "justificadas": conteos["justificada"],
            "faltas_consecutivas": racha["cantidad"],
            "racha_faltas": racha,
            "acuerdos_pendientes": acuerdos_pendientes,
            "reportes_abiertos": reportes_abiertos,
            "estado": semaforo,
            "razones_estado": razones_estado,
        })

    todas_filas = filas
    termino = q.strip().lower()
    if termino:
        filas = [
            fila for fila in filas
            if termino in fila["nombre"].lower() or termino in fila["matricula"].lower()
        ]
    if estado == "CON_REPORTES":
        filas = [fila for fila in filas if fila["reportes_abiertos"] > 0]
    elif estado == "CON_ACUERDOS":
        filas = [fila for fila in filas if fila["acuerdos_pendientes"] > 0]
    elif estado != "TODOS":
        filas = [fila for fila in filas if fila["estado"] == estado]
    prioridad = {"RIESGO": 0, "ATENCION": 1, "BASE_INSUFICIENT": 2, "SIN_DATOS": 3, "REGULAR": 4}
    filas.sort(key=lambda fila: (prioridad[fila["estado"]], fila["nombre"]))

    total_filtrado = len(filas)
    inicio = (pagina - 1) * limite
    paginadas = filas[inicio:inicio + limite]
    total_registros = len(asistencias)
    asistencia_global = (
        round(
            sum(
                1 for asistencia in asistencias
                if asistencia.estado in {"PRESENTE", "RETARDO", "JUSTIFICADA"}
            ) * 100 / total_registros,
            1,
        ) if total_registros else None
    )
    promedios = [
        fila["promedio_evidencias"] for fila in todas_filas
        if fila["promedio_evidencias"] is not None
    ]
    return {
        "grupo": {
            "id": grupo.id, "carrera": grupo.carrera,
            "cuatrimestre": grupo.cuatrimestre, "grupo": grupo.grupo,
            "turno": grupo.turno,
            "periodo": grupo.periodo.clave if grupo.periodo else None,
        },
        "materias": materias_disponibles,
        "materia_seleccionada": next(
            (materia for materia in materias_disponibles if materia["clave"] == materia_clave),
            None,
        ),
        "alcance": "MATERIA" if materia_clave else "GRUPO",
        "resumen": {
            "total_alumnos": len(alumnos),
            "asistencia_global": asistencia_global,
            "promedio_evidencias": (
                round(sum(promedios) / len(promedios), 1) if promedios else None
            ),
            "alumnos_riesgo": sum(1 for fila in todas_filas if fila["estado"] == "RIESGO"),
            "alumnos_atencion": sum(1 for fila in todas_filas if fila["estado"] == "ATENCION"),
            "sin_datos": sum(1 for fila in todas_filas if fila["estado"] == "SIN_DATOS"),
            "base_insuficiente": sum(1 for fila in todas_filas if fila["estado"] == "BASE_INSUFICIENT"),
            "faltas_totales": sum(fila["faltas"] for fila in todas_filas),
            "acuerdos_pendientes": sum(fila["acuerdos_pendientes"] for fila in todas_filas),
            "reportes_abiertos": sum(fila["reportes_abiertos"] for fila in todas_filas),
            "alumnos_con_reportes": sum(1 for fila in todas_filas if fila["reportes_abiertos"] > 0),
            "alumnos_con_acuerdos": sum(1 for fila in todas_filas if fila["acuerdos_pendientes"] > 0),
            "materias": len({
                carga.materia_id or carga.actividad_nombre.strip().upper()
                for carga in cargas
            }),
            "clases_registradas": len(clases),
            "cobertura_asistencia": (
                round(total_registros * 100 / (len(alumnos) * len(clases)), 1)
                if alumnos and clases else 0
            ),
            "cobertura_asistencia_detalle": {
                "registros_capturados": total_registros,
                "registros_esperados": len(alumnos) * len(clases),
                "alumnos": len(alumnos),
                "clases_registradas": len(clases),
                "descripcion": "Completitud del pase de lista sobre las clases registradas",
            },
            "cumplimiento_sesiones": cumplimiento_sesiones,
            "minimo_clases_semaforo": MINIMO_CLASES_SEMAFORO,
            "umbral_cobertura": UMBRAL_COBERTURA_MINIMA,
            "semana_academica": semana_academica,
            "calculado_en": datetime.datetime.now(datetime.timezone.utc).isoformat().replace("+00:00", "Z"),
        },
        "alumnos": paginadas,
        "paginacion": {
            "pagina": pagina,
            "limite": limite,
            "total": total_filtrado,
            "paginas": max(1, math.ceil(total_filtrado / limite)),
        },
    }


@router.get("/alumnos", summary="Buscar alumnos accesibles para expediente")
def buscar_alumnos(
    q: str = Query(default="", max_length=100),
    carrera: Optional[str] = None,
    grupo: Optional[str] = None,
    periodo: Optional[str] = None,
    limite: int = Query(default=30, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    consulta = db.query(CatalogoAlumno).filter(CatalogoAlumno.activo == True)
    ids = _ids_alumnos_accesibles(db, current_user)
    if ids is not None:
        if not ids:
            return []
        consulta = consulta.filter(CatalogoAlumno.id.in_(ids))
    termino = q.strip()
    if termino:
        patron = f"%{termino}%"
        consulta = consulta.filter(or_(
            CatalogoAlumno.matricula.ilike(patron),
            CatalogoAlumno.nombres.ilike(patron),
            CatalogoAlumno.apellido_paterno.ilike(patron),
            CatalogoAlumno.apellido_materno.ilike(patron),
        ))
    if carrera:
        consulta = consulta.filter(CatalogoAlumno.carrera == carrera)
    if grupo:
        consulta = consulta.filter(CatalogoAlumno.grupo == grupo)
    if periodo:
        consulta = consulta.filter(CatalogoAlumno.periodo == periodo)
    alumnos = consulta.order_by(
        CatalogoAlumno.apellido_paterno, CatalogoAlumno.apellido_materno,
        CatalogoAlumno.nombres,
    ).limit(limite).all()
    return [{
        "id": a.id, "matricula": a.matricula, "nombre": _nombre_alumno(a),
        "carrera": a.carrera, "cuatrimestre": a.cuatrimestre,
        "grupo": a.grupo, "periodo": a.periodo,
    } for a in alumnos]


@router.get(
    "/alumnos/{alumno_id}/timeline",
    summary="Línea de tiempo académica paginada",
)
def timeline_alumno(
    alumno_id: int,
    tipo: str = Query(
        default="TODOS",
        pattern="^(TODOS|ASISTENCIA|EVALUACION|ACUERDO|REPORTE|TUTORIA)$",
    ),
    materia_clave: Optional[str] = Query(default=None, max_length=120),
    fecha_inicio: Optional[datetime.date] = None,
    fecha_fin: Optional[datetime.date] = None,
    pagina: int = Query(default=1, ge=1),
    limite: int = Query(default=20, ge=10, le=50),
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    if fecha_inicio and fecha_fin and fecha_fin < fecha_inicio:
        raise HTTPException(422, "La fecha final debe ser igual o posterior a la inicial")
    alumno = _obtener_alumno_autorizado(db, alumno_id, current_user)
    _grupo, cargas = _grupo_y_cargas(db, alumno)
    cargas_por_id = {carga.id: carga for carga in cargas}
    if materia_clave:
        cargas_por_id = {
            carga_id: carga for carga_id, carga in cargas_por_id.items()
            if _clave_materia(carga) == materia_clave
        }
    carga_ids = list(cargas_por_id)
    offset = (pagina - 1) * limite
    max_por_fuente = pagina * limite + 1
    eventos = []
    inicio_dt = datetime.datetime.combine(fecha_inicio, datetime.time.min) if fecha_inicio else None
    fin_dt = datetime.datetime.combine(fecha_fin, datetime.time.max) if fecha_fin else None

    if tipo in {"TODOS", "ASISTENCIA"} and carga_ids:
        consulta = (
            db.query(AsistenciaDocente, ClaseDocente)
            .join(ClaseDocente, ClaseDocente.id == AsistenciaDocente.clase_docente_id)
            .filter(
                AsistenciaDocente.alumno_id == alumno.id,
                ClaseDocente.carga_docente_id.in_(carga_ids),
                AsistenciaDocente.estado.in_({"FALTA", "RETARDO", "JUSTIFICADA"}),
            )
        )
        if fecha_inicio:
            consulta = consulta.filter(ClaseDocente.fecha >= fecha_inicio)
        if fecha_fin:
            consulta = consulta.filter(ClaseDocente.fecha <= fecha_fin)
        for asistencia, clase in consulta.order_by(
            ClaseDocente.fecha.desc(), ClaseDocente.id.desc(),
        ).limit(max_por_fuente).all():
            carga = cargas_por_id[clase.carga_docente_id]
            eventos.append({
                "id": f"asistencia:{asistencia.id}",
                "tipo": "ASISTENCIA",
                "fecha": _fecha_hora_clase_mx(clase.fecha, carga.hora_inicio),
                "titulo": asistencia.estado.title(),
                "descripcion": carga.actividad_nombre,
                "estado": asistencia.estado,
                "materia": carga.actividad_nombre,
                "materia_clave": _clave_materia(carga),
            })

    if tipo in {"TODOS", "EVALUACION", "ACUERDO"} and (carga_ids or not materia_clave):
        tipos_seguimiento = []
        # Las calificaciones se conservan para consulta histórica explícita,
        # pero no forman parte del historial preventivo del cuatrimestre.
        if tipo == "EVALUACION":
            tipos_seguimiento.append("CALIFICACION")
        if tipo in {"TODOS", "ACUERDO"}:
            tipos_seguimiento.append("ACUERDO")
        consulta = db.query(SeguimientoAlumnoDocente).filter(
            SeguimientoAlumnoDocente.alumno_id == alumno.id,
            SeguimientoAlumnoDocente.tipo.in_(tipos_seguimiento),
        )
        if materia_clave:
            consulta = consulta.filter(SeguimientoAlumnoDocente.carga_docente_id.in_(carga_ids))
        if inicio_dt:
            consulta = consulta.filter(SeguimientoAlumnoDocente.creado_en >= inicio_dt)
        if fin_dt:
            consulta = consulta.filter(SeguimientoAlumnoDocente.creado_en <= fin_dt)
        for registro in consulta.order_by(
            SeguimientoAlumnoDocente.creado_en.desc(),
            SeguimientoAlumnoDocente.id.desc(),
        ).limit(max_por_fuente).all():
            carga = cargas_por_id.get(registro.carga_docente_id) or registro.carga
            es_evaluacion = registro.tipo == "CALIFICACION"
            eventos.append({
                "id": f"{'evaluacion' if es_evaluacion else 'acuerdo'}:{registro.id}",
                "tipo": "EVALUACION" if es_evaluacion else "ACUERDO",
                "fecha": _iso_utc(registro.creado_en),
                "titulo": (
                    f"{carga.actividad_nombre}: {registro.titulo}"
                    if es_evaluacion else registro.titulo
                ),
                "descripcion": (
                    f"Calificación informativa: {registro.calificacion}"
                    if es_evaluacion else registro.detalle
                ),
                "estado": None if es_evaluacion else registro.estado,
                "materia": carga.actividad_nombre,
                "materia_clave": _clave_materia(carga),
            })

    if not materia_clave and tipo in {"TODOS", "REPORTE"}:
        consulta = db.query(ReporteTutor).filter(ReporteTutor.alumno_id == alumno.id)
        if inicio_dt:
            consulta = consulta.filter(ReporteTutor.creado_en >= inicio_dt)
        if fin_dt:
            consulta = consulta.filter(ReporteTutor.creado_en <= fin_dt)
        for reporte in consulta.order_by(
            ReporteTutor.creado_en.desc(), ReporteTutor.id.desc(),
        ).limit(max_por_fuente).all():
            eventos.append({
                "id": f"reporte:{reporte.id}", "tipo": "REPORTE",
                "fecha": _iso_utc(reporte.creado_en), "titulo": reporte.titulo,
                "descripcion": reporte.detalle, "estado": reporte.estado,
                "materia": None, "materia_clave": None,
            })

    if not materia_clave and tipo in {"TODOS", "TUTORIA"}:
        consulta = (
            db.query(RegistroSesionAlumno, SesionTutoria)
            .join(SesionTutoria, SesionTutoria.id == RegistroSesionAlumno.sesion_id)
            .filter(RegistroSesionAlumno.alumno_id == alumno.id)
        )
        if fecha_inicio:
            consulta = consulta.filter(SesionTutoria.fecha >= fecha_inicio)
        if fecha_fin:
            consulta = consulta.filter(SesionTutoria.fecha <= fecha_fin)
        for registro, sesion in consulta.order_by(
            SesionTutoria.fecha.desc(), SesionTutoria.id.desc(),
        ).limit(max_por_fuente).all():
            eventos.append({
                "id": f"tutoria:{sesion.id}:{registro.id}", "tipo": "TUTORIA",
                "fecha": sesion.fecha.isoformat(),
                "titulo": f"Sesión de tutoría {sesion.tipo_sesion.lower()}",
                "descripcion": registro.tema or registro.comentarios,
                "estado": "ASISTIÓ" if registro.asistio else "NO ASISTIÓ",
                "materia": None, "materia_clave": None,
            })

    eventos.sort(key=lambda evento: evento["fecha"] or "", reverse=True)
    visibles = eventos[offset:offset + limite]
    return {
        "items": visibles,
        "paginacion": {
            "pagina": pagina,
            "limite": limite,
            "hay_mas": len(eventos) > offset + limite,
        },
        "filtros": {
            "tipo": tipo, "materia_clave": materia_clave,
            "fecha_inicio": fecha_inicio.isoformat() if fecha_inicio else None,
            "fecha_fin": fecha_fin.isoformat() if fecha_fin else None,
        },
    }


@router.get("/alumnos/{alumno_id}", summary="Expediente académico integral del alumno")
def expediente_alumno(
    alumno_id: int,
    request: Request,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
    periodo_id: Optional[int] = Query(default=None),
):
    sincronizar_grupos_tutoria(db)
    db.commit()
    alumno = _obtener_alumno_autorizado(db, alumno_id, current_user)
    registrar(
        db, Accion.CONSULTAR_EXPEDIENTE, Recurso.ALUMNO,
        usuario=current_user, recurso_id=alumno.id, request=request,
        detalle={"origen": "EXPEDIENTE_ACADEMICO", "alcance": "ACADEMICO"},
    )
    if periodo_id is not None:
        periodo = db.query(PeriodoEscolar).filter(PeriodoEscolar.id == periodo_id).first()
        if not periodo:
            raise HTTPException(status_code=404, detail="Periodo escolar no encontrado")
    else:
        periodo = db.query(PeriodoEscolar).filter(PeriodoEscolar.es_actual == True).first()
        if not periodo:
            periodo = db.query(PeriodoEscolar).filter(PeriodoEscolar.clave == alumno.periodo).first()

    grupo, cargas = _grupo_y_cargas(db, alumno, periodo.id if periodo else None)
    materias = _agrupar_materias(db, alumno, cargas)
    inscripcion_vigente = grupo is not None
    carga_ids = [carga.id for carga in cargas]

    acuerdos_query = db.query(SeguimientoAlumnoDocente).filter(
        SeguimientoAlumnoDocente.alumno_id == alumno.id,
        SeguimientoAlumnoDocente.tipo == "ACUERDO",
    )
    reportes_query = db.query(ReporteTutor).filter(ReporteTutor.alumno_id == alumno.id)
    if carga_ids:
        acuerdos_query = acuerdos_query.filter(SeguimientoAlumnoDocente.carga_docente_id.in_(carga_ids))
        reportes_query = reportes_query.filter(ReporteTutor.carga_docente_id.in_(carga_ids))
    elif periodo:
        acuerdos_query = acuerdos_query.filter(False)
        reportes_query = reportes_query.filter(False)
    acuerdos = acuerdos_query.order_by(SeguimientoAlumnoDocente.creado_en.desc()).all()
    reportes = reportes_query.order_by(ReporteTutor.creado_en.desc()).all()

    asignacion = None
    if grupo:
        asignacion = (
            db.query(AsignacionTutoria)
            .join(GrupoTutorado, GrupoTutorado.id == AsignacionTutoria.grupo_tutorado_id)
            .filter(
                AsignacionTutoria.alumno_id == alumno.id,
                AsignacionTutoria.activo == True,
                GrupoTutorado.activo == True,
                GrupoTutorado.periodo == periodo.clave,
                GrupoTutorado.cuatrimestre == grupo.cuatrimestre,
                GrupoTutorado.grupo == grupo.grupo,
            ).order_by(AsignacionTutoria.asignado_en.desc()).first()
        )
    grupo_tutorado = (
        db.query(GrupoTutorado).filter(GrupoTutorado.id == asignacion.grupo_tutorado_id).first()
        if asignacion else None
    )
    tutor = (
        db.query(Usuario).filter(Usuario.id == grupo_tutorado.tutor_id).first()
        if grupo_tutorado else None
    )
    canalizaciones = (
        db.query(Canalizacion).filter(
            Canalizacion.alumno_id == alumno.id,
            Canalizacion.grupo_tutorado_id == grupo_tutorado.id,
        ).order_by(Canalizacion.fecha_solicitud.desc()).all()
        if grupo_tutorado else []
    )
    sesiones = []
    if grupo_tutorado:
        registros_sesion = (
            db.query(RegistroSesionAlumno, SesionTutoria)
            .join(SesionTutoria, SesionTutoria.id == RegistroSesionAlumno.sesion_id)
            .filter(
                RegistroSesionAlumno.alumno_id == alumno.id,
                SesionTutoria.grupo_tutorado_id == grupo_tutorado.id,
            ).order_by(SesionTutoria.fecha.desc()).all()
        )
        sesiones = [{
            "id": sesion.id, "fecha": sesion.fecha.isoformat(),
            "tipo": sesion.tipo_sesion, "asistio": registro.asistio,
            "tema": registro.tema, "comentarios": registro.comentarios,
            "requiere_canalizacion": registro.requiere_canalizacion,
        } for registro, sesion in registros_sesion]

    nivel, razones, asistencia_global = _semaforo(materias, acuerdos, reportes)
    if not inscripcion_vigente and periodo:
        nivel = "GRIS"
        razones = [f"No tiene inscripción activa en {periodo.clave}; no se calculan alertas para este periodo."]
        asistencia_global = None
    clases_patron = []
    asistencias_patron = []
    if carga_ids:
        clases_patron = db.query(ClaseDocente).filter(
            ClaseDocente.carga_docente_id.in_(carga_ids),
        ).all()
        ids_clases_patron = [clase.id for clase in clases_patron]
        asistencias_patron = (
            db.query(AsistenciaDocente).filter(
                AsistenciaDocente.alumno_id == alumno.id,
                AsistenciaDocente.clase_docente_id.in_(ids_clases_patron),
            ).all() if ids_clases_patron else []
        )
    racha_reciente = _racha_reciente_por_materia(
        asistencias_patron,
        {clase.id: clase for clase in clases_patron},
        {carga.id: carga for carga in cargas},
    )
    alerta_inmediata = _alerta_inmediata(racha_reciente)
    tendencias_asistencia = _tendencias_asistencia(
        asistencias_patron, clases_patron, asistencia_global,
    )
    tendencias_asistencia["calculable"] = len(asistencias_patron) >= MINIMO_REGISTROS_TENDENCIA
    tendencias_asistencia["registros_total"] = len(asistencias_patron)
    tendencias_asistencia["minimo_registros"] = MINIMO_REGISTROS_TENDENCIA
    calidad_datos = _calidad_datos(
        materias, clases_patron, asistencias_patron,
    )
    total_evaluaciones = sum(m["evaluaciones_registradas"] for m in materias)
    promedios = [m["promedio_evidencias"] for m in materias if m["promedio_evidencias"] is not None]
    inscripciones_historial = (db.query(InscripcionAlumno).join(GrupoAcademico).filter(
        InscripcionAlumno.alumno_id == alumno.id,
    ).order_by(GrupoAcademico.periodo_id, GrupoAcademico.cuatrimestre).all())
    promociones_historial = {p.inscripcion_origen_id: p for p in db.query(PromocionAcademicaAlumno).filter(
        PromocionAcademicaAlumno.alumno_id == alumno.id,
    ).all()}
    trayectoria_por_curso = {}
    for inscripcion_h in inscripciones_historial:
        grupo_h = inscripcion_h.grupo_academico
        promo_h = promociones_historial.get(inscripcion_h.id)
        fila_trayectoria = {
            "inscripcion_id": inscripcion_h.id, "periodo_id": grupo_h.periodo_id,
            "periodo": grupo_h.periodo.clave, "carrera": grupo_h.carrera,
            "cuatrimestre": grupo_h.cuatrimestre, "grupo": grupo_h.grupo,
            "estado_inscripcion": inscripcion_h.estado,
            "inscrito_en": inscripcion_h.inscrito_en.isoformat() if inscripcion_h.inscrito_en else None,
            "resolucion": promo_h.resolucion if promo_h else None,
            "estado_promocion": promo_h.estado if promo_h else None,
            "periodo_destino": promo_h.periodo_destino.clave if promo_h else None,
            "observaciones": promo_h.observaciones if promo_h else None,
        }
        # Una corrección de catálogo puede crear otro grupo interno que se ve
        # idéntico para el usuario. La trayectoria académica muestra una sola
        # fila por periodo/cuatrimestre/grupo y conserva esos movimientos como
        # historial técnico, sin confundirlos con cuatrimestres cursados.
        clave_curso = (
            (grupo_h.periodo.clave or "").strip().upper(),
            grupo_h.cuatrimestre,
            (grupo_h.grupo or "").strip().upper(),
        )
        trayectoria_por_curso.setdefault(clave_curso, []).append(fila_trayectoria)
    trayectoria = []
    for filas_curso in trayectoria_por_curso.values():
        filas_ordenadas = sorted(
            filas_curso,
            key=lambda fila: (
                fila["estado_inscripcion"] == "ACTIVO",
                fila.get("inscrito_en") or "",
                fila["inscripcion_id"],
            ),
            reverse=True,
        )
        vigente = dict(filas_ordenadas[0])
        vigente["cambios_inscripcion"] = [
            {
                "inscripcion_id": anterior["inscripcion_id"],
                "estado": anterior["estado_inscripcion"],
                "inscrito_en": anterior.get("inscrito_en"),
                "carrera": anterior.get("carrera"),
            }
            for anterior in filas_ordenadas[1:]
        ]
        trayectoria.append(vigente)
    trayectoria.sort(key=lambda fila: (fila["periodo_id"], fila["cuatrimestre"], fila.get("inscrito_en") or ""))
    return {
        "alumno": {
            "id": alumno.id, "matricula": alumno.matricula,
            "nombre": _nombre_alumno(alumno), "carrera": alumno.carrera,
            "cuatrimestre": alumno.cuatrimestre, "grupo": alumno.grupo,
            "periodo": alumno.periodo,
        },
        "vigencia": {
            "periodo_id": periodo.id if periodo else None,
            "periodo": periodo.clave if periodo else alumno.periodo,
            "inscrito": inscripcion_vigente,
            "estado": "INSCRITO" if inscripcion_vigente else "NO_INSCRITO",
            "mensaje": (
                None if inscripcion_vigente else
                f"No tiene inscripción activa en {periodo.clave if periodo else 'el periodo consultado'}. "
                "Su información de cuatrimestres anteriores se conserva en Trayectoria e Historial."
            ),
        },
        "grupo_academico": {
            "id": grupo.id, "carrera": grupo.carrera, "cuatrimestre": grupo.cuatrimestre,
            "grupo": grupo.grupo, "turno": grupo.turno,
        } if grupo else None,
        "tutoria": {
            "grupo_tutorado_id": grupo_tutorado.id if grupo_tutorado else None,
            "tutor_id": tutor.id if tutor else None,
            "tutor_nombre": tutor.nombre if tutor else None,
            "puede_gestionar": bool(tutor and tutor.id == current_user.id),
            "estado_seguimiento": asignacion.estado_seguimiento if asignacion else None,
            "sesiones": sesiones,
            "reportes": [{
                "id": r.id, "titulo": r.titulo, "categoria": r.categoria,
                "prioridad": r.prioridad, "estado": r.estado,
                "creado_en": r.creado_en.isoformat(), "resultado": r.resultado,
                "canalizacion_id": r.canalizacion_id,
            } for r in reportes],
            "canalizaciones": [{
                "id": c.id, "estado": c.estado, "motivo": c.motivo,
                "fecha_solicitud": c.fecha_solicitud.isoformat(),
                "area_atencion": c.area_atencion,
            } for c in canalizaciones],
        },
        "resumen": {
            "materias_inscritas": len(materias),
            "asistencia_global": asistencia_global,
            "promedio_evidencias": round(sum(promedios) / len(promedios), 1) if promedios else None,
            "evaluaciones_registradas": total_evaluaciones,
            "materias_riesgo": sum(1 for m in materias if m["estado"] in {"RIESGO_ALTO", "RIESGO_MEDIO"}),
            "acuerdos_pendientes": sum(1 for a in acuerdos if a.estado == "PENDIENTE"),
            "reportes_abiertos": sum(1 for r in reportes if r.estado in ESTADOS_ABIERTOS),
            "canalizaciones_activas": sum(1 for c in canalizaciones if c.estado in {"PENDIENTE", "EN_SEGUIMIENTO"}),
            "semaforo": nivel, "razones_semaforo": razones,
            "base_suficiente": len(asistencias_patron) >= MINIMO_CLASES_SEMAFORO,
            "clases_con_asistencia": len(asistencias_patron),
            "minimo_clases_semaforo": MINIMO_CLASES_SEMAFORO,
            "alerta_inmediata": alerta_inmediata,
            "tendencias_asistencia": tendencias_asistencia,
            "calidad_datos": calidad_datos,
            "umbrales": {
                "asistencia_riesgo": UMBRAL_ASISTENCIA_RIESGO,
                "asistencia_atencion": UMBRAL_ASISTENCIA_ATENCION,
                "promedio_riesgo": UMBRAL_PROMEDIO_RIESGO,
                "promedio_atencion": UMBRAL_PROMEDIO_ATENCION,
                "racha_riesgo": UMBRAL_RACHA_RIESGO,
                "racha_atencion": UMBRAL_RACHA_ATENCION,
                "materias_riesgo_alto_para_rojo": UMBRAL_MATERIAS_ALTAS_ROJO,
            },
        },
        "materias": materias,
        "patrones_asistencia": {
            "incluyendo_justificadas": _calcular_patron_asistencia(
                cargas, clases_patron, asistencias_patron,
            ),
            "excluyendo_justificadas": _calcular_patron_asistencia(
                cargas, clases_patron, asistencias_patron,
                excluir_justificadas=True,
            ),
        },
        "acuerdos": [{
            "id": a.id, "titulo": a.titulo, "detalle": a.detalle,
            "estado": a.estado,
            "fecha_revision": a.fecha_revision.isoformat() if a.fecha_revision else None,
            "resultado": a.resultado_atencion,
            # La carga del propio acuerdo conserva su contexto aunque el horario
            # pertenezca a otro periodo o ya se encuentre archivado.
            "tipo_contexto": "MATERIA" if a.carga and a.carga.tipo_actividad == "CLASE" else "GENERAL",
            "materia": a.carga.actividad_nombre if a.carga and a.carga.tipo_actividad == "CLASE" else None,
            "grupo": (
                f"{a.carga.grupo_academico.cuatrimestre}° {a.carga.grupo_academico.grupo}"
                if a.carga and a.carga.grupo_academico else None
            ),
            "periodo": a.carga.periodo.clave if a.carga and a.carga.periodo else None,
            "docente_id": a.docente_id,
            "docente": a.docente.nombre if a.docente else None,
            "creado_en": a.creado_en.isoformat(),
            "atendido_en": a.atendido_en.isoformat() if a.atendido_en else None,
        } for a in acuerdos],
        "timeline_paginada": True,
        "trayectoria_academica": trayectoria,
        "nota_calificaciones": (
            "Las calificaciones mostradas son evidencias registradas por docentes. "
            "Todavía no representan calificaciones oficiales bimestrales."
        ),
    }


def _crear_pdf_expediente(data: dict, generado_por: str, folio: str, opciones: dict) -> io.BytesIO:
    """Construye un documento preventivo estable, separado de la interfaz web."""
    salida = io.BytesIO()
    alumno = data["alumno"]
    resumen = data["resumen"]
    estilos_base = getSampleStyleSheet()
    verde = colors.HexColor("#047857")
    gris = colors.HexColor("#475569")
    borde = colors.HexColor("#CBD5E1")
    claro = colors.HexColor("#F8FAFC")
    estilos = {
        "titulo": ParagraphStyle("TituloExp", parent=estilos_base["Title"], fontName="Helvetica-Bold", fontSize=16, leading=19, textColor=colors.HexColor("#0F172A"), alignment=TA_LEFT, spaceAfter=4),
        "subtitulo": ParagraphStyle("SubtituloExp", parent=estilos_base["Normal"], fontName="Helvetica-Bold", fontSize=8.5, leading=11, textColor=gris, spaceBefore=5, spaceAfter=3),
        "seccion": ParagraphStyle("SeccionExp", parent=estilos_base["Heading2"], fontName="Helvetica-Bold", fontSize=11, leading=14, textColor=verde, spaceBefore=8, spaceAfter=5),
        "normal": ParagraphStyle("NormalExp", parent=estilos_base["Normal"], fontSize=8.2, leading=11, textColor=colors.HexColor("#1E293B")),
        "pequeno": ParagraphStyle("PequenoExp", parent=estilos_base["Normal"], fontSize=7, leading=9, textColor=gris),
        "centro": ParagraphStyle("CentroExp", parent=estilos_base["Normal"], fontSize=8, leading=10, alignment=TA_CENTER),
    }
    doc = SimpleDocTemplate(
        salida, pagesize=letter, leftMargin=1.35 * cm, rightMargin=1.35 * cm,
        topMargin=1.45 * cm, bottomMargin=1.55 * cm,
        title=f"Reporte académico individual - {alumno['matricula']}",
        author="SIGA UTECAN",
        subject="Documento de seguimiento preventivo no oficial",
        keywords=f"{folio}, {alumno['matricula']}, {alumno.get('periodo') or ''}, seguimiento preventivo",
    )

    def encabezado_pie(canvas, documento):
        canvas.saveState()
        canvas.setStrokeColor(borde)
        canvas.line(doc.leftMargin, 1.05 * cm, letter[0] - doc.rightMargin, 1.05 * cm)
        canvas.setFont("Helvetica", 6.8)
        canvas.setFillColor(gris)
        canvas.drawString(doc.leftMargin, 0.67 * cm, f"{alumno['matricula']} · Documento preventivo · {folio}")
        canvas.restoreState()

    contenido = []
    logo_path = Path(__file__).resolve().parent.parent / "assets" / "tutoria" / "utecan_logo.jpg"
    logo = RLImage(str(logo_path), width=2.45 * cm, height=1.18 * cm) if logo_path.exists() else Paragraph("<b>UTECAN</b>", estilos["normal"])
    encabezado = Table([
        [logo, Paragraph("<b>SIGA · UTECAN</b><br/><font size='8'>Seguimiento académico institucional</font>", estilos["normal"]), Paragraph(f"<b>Folio</b><br/>{escape(folio)}", estilos["pequeno"])],
    ], colWidths=[2.8 * cm, 10.6 * cm, 5.2 * cm])
    encabezado.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("ALIGN", (2, 0), (2, 0), "RIGHT"), ("LINEBELOW", (0, 0), (-1, -1), 1, verde), ("BOTTOMPADDING", (0, 0), (-1, -1), 7)]))
    def texto(valor, estilo="normal"):
        return Paragraph(escape(str(valor if valor is not None else "—")), estilos[estilo])

    def fecha_pdf(valor, con_hora=False):
        if not valor:
            return "—"
        fecha = datetime.datetime.fromisoformat(str(valor).replace("Z", "+00:00"))
        if fecha.tzinfo is not None:
            fecha = fecha.astimezone(MX_TIMEZONE)
        return fecha.strftime("%d/%m/%Y · %H:%M h" if con_hora else "%d/%m/%Y")

    def porcentaje(valor):
        return f"{_numero_pdf(valor)}%" if valor is not None else "—"

    ancho = 18.6 * cm
    colores_estado = {
        "ROJO": "#991B1B", "AMARILLO": "#854D0E", "VERDE": "#047857", "GRIS": "#475569",
    }
    estados_materia = {
        "RIESGO_ALTO": ("Riesgo alto", "ROJO"),
        "RIESGO_MEDIO": ("Riesgo medio", "AMARILLO"),
        "REGULAR": ("Regular", "VERDE"),
        "BASE_INSUFICIENTE": ("Muestra insuficiente", "GRIS"),
        "SIN_DATOS": ("Sin datos", "GRIS"),
    }
    materias = sorted(data.get("materias", []), key=lambda m: (
        list(estados_materia).index(m["estado"]) if m["estado"] in estados_materia else len(estados_materia),
        m["porcentaje_asistencia"] if m["porcentaje_asistencia"] is not None else float("inf"),
        m["materia"].casefold(),
    ))
    con_datos = [m for m in materias if m["asistencias_registradas"] > 0]
    registros = sum(m["asistencias_registradas"] for m in con_datos)
    cerradas = sum(m["clases_registradas"] for m in materias)
    abiertas = sum(m.get("clases_abiertas", 0) for m in materias)
    totales = {campo: sum(m.get(campo, 0) for m in con_datos)
               for campo in ("presente", "falta", "retardo", "justificada")}
    asistencia_global = resumen["asistencia_global"]
    vigencia = data.get("vigencia") or {}
    grupo = data.get("grupo_academico") or (alumno if not vigencia else {})
    datos_id = [
        alumno["matricula"], grupo.get("carrera"),
        f"{grupo['cuatrimestre']}° {grupo['grupo']}" if grupo.get("cuatrimestre") and grupo.get("grupo") else None,
        vigencia.get("periodo") or alumno.get("periodo"),
    ]
    contenido.extend([
        encabezado, Spacer(1, 4),
        Paragraph("REPORTE ACADÉMICO INDIVIDUAL", estilos["titulo"]),
        Paragraph("Seguimiento preventivo y acompañamiento tutorial", estilos["normal"]),
        Spacer(1, 4), Paragraph(f"<b>{escape(alumno['nombre'])}</b>", estilos["normal"]),
        texto(" · ".join(str(v) for v in datos_id if v)),
        texto("Tutor: " + (data.get("tutoria", {}).get("tutor_nombre") or "Sin tutor asignado")),
        Spacer(1, 5),
    ])
    leyenda = Table([[Paragraph(
        "<b>DOCUMENTO INFORMATIVO · USO INSTITUCIONAL RESTRINGIDO</b><br/>"
        "Documento de seguimiento preventivo. No constituye constancia oficial de calificaciones, historial académico "
        "ni certificación de estudios. Los indicadores son auxiliares y pueden variar conforme se registre nueva información. "
        "Contiene datos personales y académicos. Su distribución se limita a personal autorizado y medios institucionales.",
        estilos["pequeno"],
    )]], colWidths=[ancho])
    leyenda.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), claro), ("BOX", (0, 0), (-1, -1), 0.55, borde),
        ("LINEBEFORE", (0, 0), (0, -1), 2, verde), ("PADDING", (0, 0), (-1, -1), 5),
    ]))
    calidad = resumen.get("calidad_datos") or {}
    contenido.extend([leyenda, Spacer(1, 4), Paragraph(
        f"Generado por: <b>{escape(generado_por)}</b> · {fecha_pdf(datetime.datetime.now(MX_TIMEZONE), True)}",
        estilos["pequeno"],
    )])

    def tabla_academica(filas, medidas, total=False):
        tabla = Table(filas, repeatRows=1, colWidths=[m * cm for m in medidas])
        tabla.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), verde), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"), ("FONTSIZE", (0, 0), (-1, -1), 7),
            ("GRID", (0, 0), (-1, -1), 0.3, borde), ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, claro]),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("ALIGN", (1, 1), (-1, -1), "CENTER"),
            ("PADDING", (0, 0), (-1, -1), 3.5),
        ]))
        if total:
            tabla.setStyle(TableStyle([
                ("BACKGROUND", (0, -1), (-1, -1), colors.HexColor("#E2E8F0")),
                ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"),
            ]))
        return tabla

    if opciones.get("resumen", True):
        contenido.append(Paragraph("Resumen preventivo", estilos["seccion"]))
        nivel = resumen["semaforo"]
        estado = {"ROJO": "Riesgo alto", "AMARILLO": "Requiere atención", "VERDE": "Seguimiento regular", "GRIS": "Información insuficiente"}.get(nivel, nivel)
        kpis = [
            ("Estado académico", estado, colores_estado.get(nivel, colores_estado["GRIS"])),
            ("Asistencia global observada", porcentaje(asistencia_global), "#1E293B"),
            ("Materias en riesgo", f"{resumen['materias_riesgo']} de {len(materias)}" if materias else "—", "#1E293B"),
            ("Acuerdos pendientes", resumen["acuerdos_pendientes"], "#1E293B"),
            ("Reportes abiertos", resumen["reportes_abiertos"], "#1E293B"),
            ("Canalizaciones activas", resumen["canalizaciones_activas"], "#1E293B"),
        ]
        celdas = [
            Paragraph(f"{label}<br/><font size='10' color='{color}'><b>{escape(str(valor))}</b></font>", estilos["pequeno"])
            for label, valor, color in kpis
        ]
        tabla = Table([celdas[:3], celdas[3:]], colWidths=[ancho / 3] * 3)
        tabla.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), claro), ("GRID", (0, 0), (-1, -1), 0.35, borde),
            ("PADDING", (0, 0), (-1, -1), 4),
        ]))
        contenido.append(tabla)

        contenido.append(Paragraph("Cobertura de información académica", estilos["seccion"]))
        cobertura = (
            f"<b>Materias con registros:</b> {len(con_datos)} de {len(materias)}"
            f" · <b>Clases cerradas con registro del alumno:</b> {f'{registros} de {cerradas}' if cerradas else '—'}"
            f" · <b>Listas abiertas o en corrección:</b> {abiertas}"
        )
        contenido.append(Paragraph(cobertura, estilos["pequeno"]))
        sin_datos = [m["materia"] for m in materias if not m["asistencias_registradas"]]
        if sin_datos:
            contenido.append(Paragraph("<b>Materias sin registros:</b> " + escape(", ".join(sin_datos)), estilos["pequeno"]))
        contenido.extend([
            texto(f"Última clase registrada: {fecha_pdf(calidad.get('ultima_clase'))} · Última actualización: {fecha_pdf(calidad.get('ultima_actualizacion_asistencia'), True)}", "pequeno"),
            texto("La cobertura usa clases cerradas registradas. El total de clases programadas queda fuera de este indicador.", "pequeno"),
        ])

        contenido.append(Paragraph("Asistencia observada · escala de 0 a 100%", estilos["seccion"]))
        tendencias = resumen.get("tendencias_asistencia") or {}
        ventanas = [
            ("Global", {"porcentaje": asistencia_global, "registros": registros, "falta": totales["falta"]}, None),
            ("Últimos 30 días", tendencias.get("ultimos_30_dias"), tendencias.get("variacion_30_dias_vs_global")),
            ("Últimos 7 días", tendencias.get("ultimos_7_dias"), tendencias.get("variacion_7_dias_vs_global")),
        ]
        filas = []
        for indice, (label, ventana, variacion) in enumerate(ventanas):
            ventana = ventana or {}
            valor = ventana.get("porcentaje") if indice == 0 or tendencias.get("calculable") else None
            barra = Table([["", ""]], colWidths=[(valor or 0) * cm / 25, (100 - (valor or 0)) * cm / 25], rowHeights=[4])
            barra.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (0, 0), gris), ("BACKGROUND", (1, 0), (1, 0), borde),
                ("PADDING", (0, 0), (-1, -1), 0),
            ]))
            detalle = "Información insuficiente"
            if valor is not None:
                detalle = f"{ventana['registros']} registros · {ventana['falta']} faltas"
                if variacion is not None:
                    detalle += f" · {variacion:+g} pp respecto a la global"
            filas.append([texto(label, "pequeno"), barra if valor is not None else "", texto(porcentaje(valor), "pequeno"), texto(detalle, "pequeno")])
        tabla = Table(filas, colWidths=[3.1 * cm, 4.5 * cm, 1.5 * cm, 9.5 * cm])
        tabla.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("PADDING", (0, 0), (-1, -1), 2)]))
        contenido.extend([tabla, texto(
            f"Corte de las ventanas: {fecha_pdf(tendencias.get('fecha_referencia'))}. "
            "La global usa listas cerradas. Las ventanas recientes pueden compartir registros e incluir listas abiertas.",
            "pequeno",
        )])
        motivos = resumen.get("razones_semaforo") or []
        alerta = resumen.get("alerta_inmediata") or {}
        contexto = list(alerta.get("razones") or []) if alerta.get("nivel") in {"ROJO", "AMARILLO"} else []
        if tendencias.get("calculable") and (tendencias.get("variacion_7_dias_vs_global") or 0) < 0:
            contexto.append(f"Asistencia de 7 días: {abs(tendencias['variacion_7_dias_vs_global']):g} pp por debajo de la global")
        if resumen["canalizaciones_activas"]:
            contexto.append(f"Canalizaciones activas: {resumen['canalizaciones_activas']}")
        if motivos or contexto:
            contenido.append(Paragraph("Motivos de atención prioritaria", estilos["seccion"]))
            if motivos:
                contenido.append(Paragraph("<b>Fundamento del estado académico:</b> " + escape(" · ".join(motivos)), estilos["pequeno"]))
            if contexto:
                contenido.append(Paragraph("<b>Contexto de seguimiento:</b> " + escape(" · ".join(contexto)), estilos["pequeno"]))

    if opciones.get("materias", True):
        contenido.append(Paragraph("Panorama académico por materia", estilos["seccion"]))
        filas = [["Materia", "Docente", "Cerradas", "Asistencia", "Faltas", "Consec.", "Estado académico"]]
        for m in materias:
            hay = m["asistencias_registradas"] > 0
            etiqueta, tono = estados_materia.get(m["estado"] if hay else "SIN_DATOS", estados_materia["SIN_DATOS"])
            filas.append([
                texto(m["materia"], "pequeno"), texto(m.get("docente"), "pequeno"),
                m["clases_registradas"], porcentaje(m["porcentaje_asistencia"]) if hay and m["estado"] != "BASE_INSUFICIENTE" else "—",
                m["falta"] if hay else "—", m.get("faltas_consecutivas", "—") if hay else "—",
                Paragraph(f"<font color='{colores_estado[tono]}'><b>{etiqueta}</b></font>", estilos["pequeno"]),
            ])
        contenido.append(tabla_academica(filas, [4.8, 4.0, 1.7, 1.8, 1.4, 1.6, 3.3]))

    if opciones.get("asistencia") and (materias or not opciones.get("omitir_vacias", True)):
        titulo_asistencia = Paragraph("Asistencia detallada", estilos["seccion"])
        filas = [["Materia", "Cerradas", "Presentes", "Faltas", "Retardos", "Justificadas", "Asistencia"]]
        for m in materias:
            hay = m["asistencias_registradas"] > 0
            filas.append([
                texto(m["materia"], "pequeno"), m["clases_registradas"],
                *(m[campo] if hay else "—" for campo in totales),
                porcentaje(m["porcentaje_asistencia"]) if hay else "—",
            ])
        filas.append(["Total", cerradas, *(v if registros else "—" for v in totales.values()), porcentaje(asistencia_global)])
        tabla_asistencia = tabla_academica(filas, [6.0, 2.0, 2.2, 2.0, 2.1, 2.4, 1.9], total=True)
        nota_asistencia = texto("La asistencia global incluye presentes, retardos y justificadas sobre los registros de listas cerradas.", "pequeno")
        bloque_asistencia = [titulo_asistencia, tabla_asistencia, nota_asistencia]
        contenido.append(KeepTogether(bloque_asistencia))

    if opciones.get("acuerdos"):
        bloque_acuerdos = [Paragraph("Acuerdos de seguimiento", estilos["seccion"])]
        filas = [["Fecha", "Materia/contexto", "Acuerdo", "Estado", "Revisión"]]
        for acuerdo in data.get("acuerdos", []):
            filas.append([fecha_pdf(acuerdo["creado_en"]), texto(acuerdo.get("materia") or "General", "pequeno"), Paragraph(escape(acuerdo["titulo"]), estilos["pequeno"]), acuerdo["estado"], fecha_pdf(acuerdo.get("fecha_revision"))])
        if len(filas) == 1:
            if not opciones.get("omitir_vacias", True):
                bloque_acuerdos.append(Paragraph("No hay acuerdos registrados.", estilos["normal"]))
        else:
            tabla = Table(filas, repeatRows=1, splitInRow=1, colWidths=[2.2 * cm, 4.0 * cm, 7.0 * cm, 2.4 * cm, 2.4 * cm])
            tabla.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, 0), verde), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white), ("GRID", (0, 0), (-1, -1), 0.3, borde), ("FONTSIZE", (0, 0), (-1, -1), 7), ("VALIGN", (0, 0), (-1, -1), "TOP"), ("PADDING", (0, 0), (-1, -1), 4)]))
            bloque_acuerdos.append(tabla)
        if len(bloque_acuerdos) > 1:
            contenido.append(KeepTogether(bloque_acuerdos))

    if opciones.get("tutoria"):
        tutoria = data.get("tutoria", {})
        sesiones = tutoria.get("sesiones") or []
        reportes = tutoria.get("reportes") or []
        canalizaciones = tutoria.get("canalizaciones") or []
        tiene_tutoria = bool(sesiones or reportes or canalizaciones)
        if tiene_tutoria or not opciones.get("omitir_vacias", True):
            bloque_tutoria = [
                Paragraph("Seguimiento tutorial", estilos["seccion"]),
                Paragraph(f"<b>Tutor:</b> {escape(tutoria.get('tutor_nombre') or 'Sin tutor asignado')}", estilos["normal"]),
            ]
            resumen_tutoria = Table([[
                Paragraph(f"<b>{len(sesiones)}</b><br/><font size='7'>Sesiones tutoriales</font>", estilos["centro"]),
                Paragraph(f"<b>{len(reportes)}</b><br/><font size='7'>Reportes registrados</font>", estilos["centro"]),
                Paragraph(f"<b>{len(canalizaciones)}</b><br/><font size='7'>Canalizaciones</font>", estilos["centro"]),
            ]], colWidths=[6.2 * cm, 6.2 * cm, 6.2 * cm])
            resumen_tutoria.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#ECFDF5")),
                ("GRID", (0, 0), (-1, -1), 0.35, borde),
                ("TEXTCOLOR", (0, 0), (-1, -1), verde),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("PADDING", (0, 0), (-1, -1), 6),
            ]))
            bloque_tutoria.extend([
                Spacer(1, 0.12 * cm), resumen_tutoria,
                Paragraph("Los conteos corresponden a registros distintos. El detalle se presenta por tipo de actividad.", estilos["pequeno"]),
            ])

            def agregar_tabla_tutoria(titulo, encabezados, filas, anchos):
                tabla = Table([encabezados, *filas], repeatRows=1, splitInRow=1, colWidths=anchos, hAlign="LEFT")
                tabla.setStyle(TableStyle([
                    ("BACKGROUND", (0, 0), (-1, 0), verde),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, 0), 7),
                    ("GRID", (0, 0), (-1, -1), 0.3, borde),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, claro]),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("ALIGN", (0, 1), (0, -1), "LEFT"),
                    ("PADDING", (0, 0), (-1, -1), 4),
                ]))
                bloque_tutoria.append(KeepTogether([Paragraph(titulo, estilos["subtitulo"]), tabla]))

            if sesiones:
                filas_sesiones = []
                for sesion in sesiones[:30]:
                    detalles = []
                    if sesion.get("tema"):
                        detalles.append(f"<b>Tema:</b> {escape(sesion['tema'])}")
                    if sesion.get("comentarios") and sesion["comentarios"] != sesion.get("tema"):
                        detalles.append(f"<b>Notas:</b> {escape(sesion['comentarios'])}")
                    filas_sesiones.append([
                        Paragraph(escape(fecha_pdf(sesion.get("fecha"))), estilos["pequeno"]),
                        Paragraph(escape(str(sesion.get("tipo") or "Sesión").replace("_", " ").title()), estilos["pequeno"]),
                        Paragraph("Asistió" if sesion.get("asistio") else "No asistió", estilos["pequeno"]),
                        Paragraph("<br/>".join(detalles) or "Sin notas registradas", estilos["pequeno"]),
                    ])
                tabla_sesiones = Table(
                    [["Fecha", "Modalidad", "Asistencia", "Actividad y notas capturadas"], *filas_sesiones],
                    repeatRows=1, splitInRow=1, colWidths=[3.3 * cm, 2.8 * cm, 2.5 * cm, 10.0 * cm], hAlign="LEFT",
                )
                tabla_sesiones.setStyle(TableStyle([
                    ("BACKGROUND", (0, 0), (-1, 0), verde),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, 0), 7),
                    ("GRID", (0, 0), (-1, -1), 0.3, borde),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, claro]),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("PADDING", (0, 0), (-1, -1), 4),
                ]))
                bloque_tutoria.append(KeepTogether([
                    Paragraph("Sesiones tutoriales", estilos["subtitulo"]), tabla_sesiones,
                ]))
                if len(sesiones) > 30:
                    bloque_tutoria.append(Paragraph("Se muestran las 30 sesiones más recientes.", estilos["pequeno"]))
            elif not opciones.get("omitir_vacias", True):
                bloque_tutoria.append(Paragraph("No hay sesiones tutoriales registradas.", estilos["pequeno"]))

            if reportes:
                filas_reportes = [[
                    Paragraph(escape(fecha_pdf(reporte.get("creado_en"))), estilos["pequeno"]),
                    Paragraph(escape(reporte.get("titulo") or "Sin título"), estilos["pequeno"]),
                    Paragraph(escape(str(reporte.get("categoria") or "General").replace("_", " ").title()), estilos["pequeno"]),
                    Paragraph(escape(str(reporte.get("estado") or "Sin estado").replace("_", " ").capitalize()), estilos["pequeno"]),
                ] for reporte in reportes]
                agregar_tabla_tutoria(
                    "Reportes vinculados", ["Fecha", "Tema del reporte", "Categoría", "Estado"],
                    filas_reportes, [3.1 * cm, 8.0 * cm, 3.7 * cm, 3.8 * cm],
                )
            elif not opciones.get("omitir_vacias", True):
                bloque_tutoria.append(Paragraph("No hay reportes vinculados.", estilos["pequeno"]))

            if canalizaciones:
                filas_canalizaciones = [[
                    Paragraph(escape(fecha_pdf(canalizacion.get("fecha_solicitud"))), estilos["pequeno"]),
                    Paragraph(escape(canalizacion.get("area_atencion") or "Sin área asignada"), estilos["pequeno"]),
                    Paragraph(escape(canalizacion.get("motivo") or "Sin motivo registrado"), estilos["pequeno"]),
                    Paragraph(escape(str(canalizacion.get("estado") or "Sin estado").replace("_", " ").capitalize()), estilos["pequeno"]),
                ] for canalizacion in canalizaciones]
                agregar_tabla_tutoria(
                    "Canalizaciones vinculadas", ["Fecha", "Área de atención", "Motivo", "Estado"],
                    filas_canalizaciones, [3.1 * cm, 4.0 * cm, 7.5 * cm, 4.0 * cm],
                )
            elif not opciones.get("omitir_vacias", True):
                bloque_tutoria.append(Paragraph("No hay canalizaciones registradas.", estilos["pequeno"]))

            contenido.extend(bloque_tutoria)

    if opciones.get("trayectoria"):
        trayectoria = data.get("trayectoria_academica") or []
        if trayectoria or not opciones.get("omitir_vacias", True):
            filas = [["Periodo", "Cuatrimestre", "Grupo", "Situación académica", "Resolución"]]
            filas.extend([[
                t.get("periodo") or "—", f"{t.get('cuatrimestre') or '—'}°", t.get("grupo") or "—",
                "Inscripción vigente" if t.get("estado_inscripcion") == "ACTIVO" else "Periodo concluido" if t.get("estado_inscripcion") == "CONCLUIDA" else "Inscripción anterior",
                (t.get("resolucion") or ("En curso" if t.get("estado_inscripcion") == "ACTIVO" else "Sin resolución")).replace("_", " "),
            ] for t in trayectoria])
            tabla = Table(filas, repeatRows=1, colWidths=[4.0 * cm, 3.0 * cm, 2.5 * cm, 4.0 * cm, 5.1 * cm])
            tabla.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, 0), verde), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white), ("GRID", (0, 0), (-1, -1), 0.3, borde), ("FONTSIZE", (0, 0), (-1, -1), 7), ("PADDING", (0, 0), (-1, -1), 4)]))
            contenido.append(KeepTogether([
                Paragraph("Trayectoria académica", estilos["seccion"]),
                tabla,
            ]))

    if opciones.get("observaciones"):
        bloque_observaciones = [
            Paragraph("Observaciones de la revisión", estilos["seccion"]),
            Paragraph("Anote comentarios, acuerdos o información complementaria de la revisión.", estilos["pequeno"]),
            Spacer(1, 0.12 * cm),
        ]
        lineas = Table(
            [[""] for _ in range(5)],
            colWidths=[doc.width], rowHeights=[0.72 * cm] * 5, hAlign="LEFT",
        )
        lineas.setStyle(TableStyle([
            ("LINEBELOW", (0, 0), (-1, -1), 0.55, gris),
            ("LEFTPADDING", (0, 0), (-1, -1), 0),
            ("RIGHTPADDING", (0, 0), (-1, -1), 0),
            ("TOPPADDING", (0, 0), (-1, -1), 0),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
        ]))
        bloque_observaciones.extend([lineas, Spacer(1, 0.35 * cm)])

        ancho_firma = doc.width / 2
        firmas = Table(
            [[Paragraph("Revisó", estilos["pequeno"]), Paragraph("Enterado (tutor)", estilos["pequeno"])], ["", ""]],
            colWidths=[ancho_firma, ancho_firma], rowHeights=[0.4 * cm, 0.65 * cm], hAlign="LEFT",
        )
        firmas.setStyle(TableStyle([
            ("LINEBELOW", (0, 1), (-1, 1), 0.55, gris),
            ("VALIGN", (0, 0), (-1, -1), "BOTTOM"),
            ("LEFTPADDING", (0, 0), (-1, -1), 0),
            ("RIGHTPADDING", (0, 0), (-1, -1), 0),
            ("TOPPADDING", (0, 0), (-1, -1), 0),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
        ]))
        fecha_revision = Table(
            [[Paragraph("Fecha:", estilos["normal"]), ""]],
            colWidths=[1.4 * cm, doc.width - 1.4 * cm], rowHeights=[0.65 * cm], hAlign="LEFT",
        )
        fecha_revision.setStyle(TableStyle([
            ("LINEBELOW", (1, 0), (1, 0), 0.55, gris),
            ("VALIGN", (0, 0), (-1, -1), "BOTTOM"),
            ("LEFTPADDING", (0, 0), (-1, -1), 0),
            ("RIGHTPADDING", (0, 0), (-1, -1), 0),
            ("TOPPADDING", (0, 0), (-1, -1), 0),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
        ]))
        bloque_observaciones.extend([
            firmas, Spacer(1, 0.15 * cm), fecha_revision,
            Paragraph("Las firmas registran conocimiento del seguimiento y no convierten este documento en constancia oficial.", estilos["pequeno"]),
        ])
        contenido.append(KeepTogether(bloque_observaciones))

    doc.build(
        contenido, onFirstPage=encabezado_pie, onLaterPages=encabezado_pie,
        canvasmaker=lambda *args, **kwargs: _CanvasExpediente(*args, folio=folio, matricula=alumno["matricula"], alumno=alumno["nombre"], **kwargs),
    )
    salida.seek(0)
    return salida


@router.get("/alumnos/{alumno_id}/exportar.pdf", summary="Exportar expediente preventivo del alumno")
def exportar_expediente_alumno_pdf(
    alumno_id: int,
    request: Request,
    periodo_id: Optional[int] = Query(default=None),
    incluir_acuerdos: bool = Query(default=False),
    incluir_tutoria: bool = Query(default=False),
    incluir_asistencia: bool = Query(default=False),
    incluir_trayectoria: bool = Query(default=False),
    incluir_observaciones: bool = Query(default=False),
    omitir_secciones_vacias: bool = Query(default=True),
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    data = expediente_alumno(
        alumno_id, request, db, current_user, periodo_id=periodo_id,
    )
    ahora = datetime.datetime.now(MX_TIMEZONE)
    folio = f"EXP-{data['alumno']['matricula']}-{ahora.strftime('%Y%m%d-%H%M%S')}"
    salida = _crear_pdf_expediente(data, current_user.nombre, folio, {
        "resumen": True, "materias": True,
        "acuerdos": incluir_acuerdos, "tutoria": incluir_tutoria,
        "asistencia": incluir_asistencia,
        "trayectoria": incluir_trayectoria, "observaciones": incluir_observaciones,
        "omitir_vacias": omitir_secciones_vacias,
    })
    registrar(
        db, accion=Accion.EXPORTAR_EXPEDIENTE_PDF, recurso=Recurso.ALUMNO,
        usuario=current_user, recurso_id=alumno_id,
        detalle={"folio": folio, "acuerdos": incluir_acuerdos, "tutoria": incluir_tutoria, "asistencia": incluir_asistencia, "trayectoria": incluir_trayectoria, "observaciones": incluir_observaciones},
        request=request,
    )
    return StreamingResponse(
        salida, media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="Expediente_{data["alumno"]["matricula"]}_{ahora.strftime("%Y-%m-%d")}.pdf"', "X-Expediente-Folio": folio},
    )
