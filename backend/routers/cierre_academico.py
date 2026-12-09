import datetime
import hashlib
import json
from uuid import uuid4
from typing import Optional
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, model_validator
from sqlalchemy.orm import Session, selectinload

from database import get_db
from dependencies import get_current_user
from models.cierre_academico import CierreAcademicoPeriodo, ConfirmacionCargaDocente, RevisionSesionVencida
from models.calendario_academico import CalendarioAcademico, EventoCalendarioAcademico, HistorialCalendarioAcademico
from models.catalogo import PeriodoEscolar
from models.docencia import CargaDocente, ClaseDocente
from models.horario import Reservacion
from models.laboratorio import Laboratorio
from models.practica_laboratorio import PracticaLaboratorio
from models.sesion import SesionClase
from models.tutoria import ReporteTutor
from models.usuario import RolUsuario, Usuario
from services.calendario_academico import PLAZO_CAPTURA_EXTEMPORANEA, estado_fecha_academica
from services.resolucion_academica import ESTADOS_ACTIVOS, estado_operativo, resoluciones_academicas
from services.revision_sesion import ahora_utc, registrar_evento
from routers.docencia import _carga_linaje_ids, _clase_existente_en_linaje, _periodo_actual, _validar_carga_actual
from services.user_permissions import puede_gestionar_materias

router = APIRouter(prefix="/cierre-academico", tags=["Cierre académico"])
MX = ZoneInfo("America/Mexico_City")
RESUELTAS = {"CONFIRMADA_DOCENTE", "CERRADA_ADMINISTRATIVA"}


class ConfiguracionIn(BaseModel):
    periodo_id: int
    estado: str
    confirmacion_inicio: Optional[datetime.date] = None
    confirmacion_fin: Optional[datetime.date] = None
    observaciones: Optional[str] = Field(None, max_length=2000)

    @model_validator(mode="after")
    def validar(self):
        self.estado = self.estado.upper()
        if self.estado not in {"ACTIVO", "PRECIERRE", "CONFIRMACION", "CERRADO"}:
            raise ValueError("Estado no válido")
        if self.estado == "CONFIRMACION" and (not self.confirmacion_inicio or not self.confirmacion_fin):
            raise ValueError("Define la ventana de confirmación docente")
        if self.confirmacion_inicio and self.confirmacion_fin and self.confirmacion_fin < self.confirmacion_inicio:
            raise ValueError("La fecha final debe ser posterior a la inicial")
        return self


class ConfirmacionIn(BaseModel):
    observaciones: Optional[str] = Field(None, max_length=2000)


class ReaperturaIn(BaseModel):
    motivo: str = Field(..., min_length=5, max_length=1000)
    horas: int = Field(24, ge=1, le=168)


class CierreAdministrativoIn(BaseModel):
    motivo: str = Field(..., min_length=5, max_length=1000)
    folio: Optional[str] = Field(None, max_length=100)


def _hoy():
    return datetime.datetime.now(MX).date()


def _ahora():
    return datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)


def _normalizar_periodo(valor):
    return "".join(ch for ch in (valor or "").upper() if ch.isalnum())


def _reservaciones_periodo(db, clave):
    buscada = _normalizar_periodo(clave)
    return [r for r in db.query(Reservacion).all() if _normalizar_periodo(r.cuatrimestre) == buscada]


def _fecha_fin_actividades(db, periodo_id):
    base = db.query(EventoCalendarioAcademico).join(CalendarioAcademico).filter(
        CalendarioAcademico.periodo_id == periodo_id,
        EventoCalendarioAcademico.activo == True,
    )
    fin_actividades = base.filter(
        EventoCalendarioAcademico.tipo == "FIN_ACTIVIDADES_ACADEMICAS",
    ).order_by(EventoCalendarioAcademico.fecha_fin.desc()).first()
    return fin_actividades or base.filter(
        EventoCalendarioAcademico.tipo == "FIN_CUATRIMESTRE",
    ).order_by(EventoCalendarioAcademico.fecha_fin.desc()).first()


def _validar_inicio_cierre(db, periodo_id):
    evento = _fecha_fin_actividades(db, periodo_id)
    if not evento:
        raise HTTPException(409, "Configura en el calendario oficial la fecha de fin de actividades académicas antes de comenzar el cierre")
    hoy = _hoy()
    if hoy <= evento.fecha_fin:
        raise HTTPException(409, f"El cierre estará disponible después del {evento.fecha_fin.strftime('%d/%m/%Y')}, al terminar las actividades académicas")


def _fechas_lectivas(db, periodo_id):
    inicio = db.query(EventoCalendarioAcademico).join(CalendarioAcademico).filter(
        CalendarioAcademico.periodo_id == periodo_id,
        EventoCalendarioAcademico.activo.is_(True),
        EventoCalendarioAcademico.tipo == "INICIO_CUATRIMESTRE",
    ).order_by(EventoCalendarioAcademico.fecha_inicio).first()
    fin = _fecha_fin_actividades(db, periodo_id)
    if not inicio or not fin:
        return None
    fecha = inicio.fecha_inicio
    limite = min(fin.fecha_fin, _hoy())
    fechas = {dia: [] for dia in range(7)}
    while fecha <= limite:
        estado = estado_fecha_academica(db, periodo_id, fecha)
        if not estado["calendario_publicado"]:
            return None
        if estado["requiere_asistencia"]:
            fechas[fecha.weekday()].append(fecha.isoformat())
        fecha += datetime.timedelta(days=1)
    return fechas


def _resumen_carga(db, carga, fechas_lectivas=None, *, ahora=None):
    clases = db.query(ClaseDocente).filter(
        ClaseDocente.carga_docente_id == carga.id,
    ).options(selectinload(ClaseDocente.asistencias)).order_by(ClaseDocente.fecha.desc()).all()
    reportes = db.query(ReporteTutor).filter(ReporteTutor.carga_docente_id == carga.id).all()
    resoluciones = resoluciones_academicas(db, [carga.id])
    abiertas = sum(estado_operativo(c, resoluciones) in ESTADOS_ACTIVOS for c in clases)
    incidencias = sum(1 for c in clases if c.incidencia_requiere_seguimiento)
    reportes_pendientes = sum(1 for r in reportes if r.estado not in {"ATENDIDO", "CERRADO", "CERRADO_ADMINISTRATIVO", "CANCELADO"})
    ahora = ahora or datetime.datetime.now(MX)
    esperadas = fechas_lectivas.get(carga.dia_semana, []) if fechas_lectivas is not None else None
    if esperadas and carga.hora_fin:
        hoy = ahora.date().isoformat()
        if hoy in esperadas and ahora.time() < datetime.time.fromisoformat(carga.hora_fin):
            esperadas = [fecha for fecha in esperadas if fecha != hoy]
    por_fecha = {clase.fecha.isoformat(): clase for clase in clases if not clase.es_reposicion}
    con_asistencia = {fecha for fecha, clase in por_fecha.items() if clase.asistencias}
    no_impartidas = {fecha: clase for fecha, clase in por_fecha.items() if clase.estado == "NO_IMPARTIDA" or clase.motivo_no_impartida}
    reposiciones = {}
    for clase in clases:
        if clase.es_reposicion and clase.clase_origen_id and clase.estado != "CANCELADA" and clase.estado_reposicion != "CANCELADA":
            reposiciones.setdefault(clase.clase_origen_id, clase)
    detalle_no_impartidas = []
    for fecha, clase in sorted(no_impartidas.items()):
        reposicion = reposiciones.get(clase.id)
        estado = clase.estado_reposicion
        if reposicion:
            estado = {"CERRADA": "REALIZADA", "NO_IMPARTIDA": "NO_IMPARTIDA"}.get(
                reposicion.estado, reposicion.estado_reposicion or estado,
            )
        detalle_no_impartidas.append({
            "fecha": fecha, "motivo": clase.motivo_no_impartida,
            "estado_reposicion": estado, "fecha_reposicion": reposicion.fecha.isoformat() if reposicion else None,
        })
    faltantes = [fecha for fecha in esperadas or [] if fecha not in con_asistencia and fecha not in no_impartidas]
    vencidas = [
        fecha for fecha in faltantes
        if fecha not in por_fecha and ahora > datetime.datetime.fromisoformat(f"{fecha}T{carga.hora_fin}").replace(tzinfo=MX) + PLAZO_CAPTURA_EXTEMPORANEA
    ] if faltantes and carga.hora_fin else []
    return {
        "fechas_captura_vencida": vencidas,
        "clases_esperadas": len(esperadas) if esperadas is not None else None,
        "asistencias_registradas": sum(fecha in con_asistencia and fecha not in no_impartidas for fecha in esperadas or []),
        "fechas_sin_registro": faltantes,
        "fechas_no_impartidas": sorted(no_impartidas),
        "detalle_no_impartidas": detalle_no_impartidas,
        "clases_registradas": len(clases),
        "clases_cerradas": sum(1 for c in clases if c.estado == "CERRADA"),
        "clases_abiertas": abiertas,
        "incidencias_seguimiento": incidencias,
        "reportes_tutoria_pendientes": reportes_pendientes,
        "puede_confirmar": len(clases) > 0 and abiertas == 0,
        "motivo_bloqueo": (
            "SIN_CLASES_REGISTRADAS" if not clases
            else "CLASES_ABIERTAS" if abiertas
            else None
        ),
        "sesiones": [{
            "id": clase.id,
            "fecha": clase.fecha.isoformat(),
            "estado": estado_operativo(clase, resoluciones),
            "estado_original": clase.estado,
            "hora_inicio": clase.hora_inicio_reposicion or carga.hora_inicio,
            "hora_fin": clase.hora_fin_reposicion or carga.hora_fin,
            "tema_impartido": clase.tema_impartido,
            "incidencia_requiere_seguimiento": clase.incidencia_requiere_seguimiento,
            "incidencia_tipo": clase.incidencia_tipo,
            "es_extemporanea": clase.es_extemporanea,
        } for clase in clases],
    }


def _ser_confirmacion(db, carga, confirmacion=None, fechas_lectivas=None):
    resumen = _resumen_carga(db, carga, fechas_lectivas)
    return {
        "id": confirmacion.id if confirmacion else None, "carga_id": carga.id,
        "materia": carga.actividad_nombre,
        "materia_id": carga.materia_id,
        "grupo_id": carga.grupo_academico_id,
        "programa_educativo": carga.grupo_academico.carrera if carga.grupo_academico else None,
        "dia_semana": carga.dia_semana,
        "hora_inicio": carga.hora_inicio,
        "hora_fin": carga.hora_fin,
        "grupo": f"{carga.grupo_academico.cuatrimestre}° {carga.grupo_academico.grupo}" if carga.grupo_academico else None,
        "docente_id": carga.docente_id, "docente": carga.docente.nombre if carga.docente else None,
        "estado": confirmacion.estado if confirmacion else "PENDIENTE_REVISION",
        "cierre_administrativo": confirmacion.cierre_administrativo if confirmacion else None,
        "observaciones": confirmacion.observaciones if confirmacion else None,
        "confirmado_en": confirmacion.confirmado_en.isoformat() if confirmacion and confirmacion.confirmado_en else None,
        "reabierta_hasta": confirmacion.reabierta_hasta.isoformat() if confirmacion and confirmacion.reabierta_hasta else None,
        "motivo_reapertura": confirmacion.motivo_reapertura if confirmacion else None,
        "resumen": resumen,
    }


def _cargas_periodo(db, periodo_id):
    return db.query(CargaDocente).filter(
        CargaDocente.periodo_id == periodo_id, CargaDocente.activo.is_(True), CargaDocente.tipo_actividad == "CLASE",
    )


def _padron_cierre(db, periodo_id):
    return _cargas_periodo(db, periodo_id).filter(
        (CargaDocente.estado != "BORRADOR") | CargaDocente.clases.any(),
    )


def _operaciones_periodo(db, periodo_id):
    return db.query(ClaseDocente).join(CargaDocente).filter(
        CargaDocente.periodo_id == periodo_id, CargaDocente.tipo_actividad == "CLASE",
        ClaseDocente.estado.in_(ESTADOS_ACTIVOS),
    )


def _operaciones_historicas(db, periodo_id, confirmaciones):
    clases = _operaciones_periodo(db, periodo_id).filter(CargaDocente.activo.is_(False)).options(
        selectinload(ClaseDocente.carga).selectinload(CargaDocente.docente),
    ).order_by(ClaseDocente.fecha, ClaseDocente.id).all()
    originales = {clase.carga_docente_id: clase.carga for clase in clases}
    linajes = {carga.carga_linaje_id or carga.id for carga in originales.values()}
    sucesoras = {}
    if linajes:
        for carga in _cargas_periodo(db, periodo_id).filter(CargaDocente.carga_linaje_id.in_(linajes)).order_by(CargaDocente.id.desc()):
            sucesoras.setdefault(carga.carga_linaje_id, carga)
    resoluciones = resoluciones_academicas(db, set(originales))
    filas = {}
    for clase in clases:
        carga = originales[clase.carga_docente_id]
        if carga.id not in filas:
            sucesora = sucesoras.get(carga.carga_linaje_id or carga.id)
            confirmacion = confirmaciones.get(carga.id)
            filas[carga.id] = {
                "carga_id": carga.id, "docente_id": carga.docente_id, "docente": carga.docente.nombre,
                "materia": carga.actividad_nombre, "grupo": None,
                "dia_semana": carga.dia_semana, "hora_inicio": carga.hora_inicio, "hora_fin": carga.hora_fin,
                "estado_carga": carga.estado,
                "sucesora": {"id": sucesora.id, "materia": sucesora.actividad_nombre,
                             "dia_semana": sucesora.dia_semana, "hora_inicio": sucesora.hora_inicio,
                             "hora_fin": sucesora.hora_fin} if sucesora and sucesora.id > carga.id else None,
                "cierre_administrativo": confirmacion.cierre_administrativo if confirmacion else None,
                "sesiones": [],
            }
        filas[carga.id]["sesiones"].append({
            "id": clase.id, "fecha": clase.fecha.isoformat(), "estado_original": clase.estado,
            "estado": estado_operativo(clase, resoluciones),
        })
    return list(filas.values())


def _sesiones_abiertas(db, periodo_id, reservaciones):
    reservas = [r.id for r in reservaciones]
    clases = db.query(ClaseDocente.id).join(CargaDocente).filter(CargaDocente.periodo_id == periodo_id)
    sesiones = db.query(SesionClase, Laboratorio.nombre).join(
        Laboratorio, Laboratorio.id == SesionClase.laboratorio_id,
    ).filter(
        (SesionClase.reservacion_id.in_(reservas) | SesionClase.clase_docente_id.in_(clases)),
        SesionClase.estado != "CERRADA",
    ).all()
    practicas = db.query(PracticaLaboratorio, Laboratorio.nombre).join(
        PracticaLaboratorio.reservacion,
    ).join(Reservacion.laboratorio).filter(
        PracticaLaboratorio.reservacion_id.in_(reservas), PracticaLaboratorio.estado.in_(("EN_CURSO", "PREPARADA")),
    ).all()
    return [{
        "id": item.id, "reservacion_id": item.reservacion_id, "laboratorio": laboratorio,
        "tipo": tipo, "estado": item.estado,
    } for tipo, filas in (("Sesión", sesiones), ("Práctica", practicas)) for item, laboratorio in filas]


def _motivo_previo_revision(revision):
    for evento in revision.historial or []:
        if evento["estado"] == "EN_REVISION" and evento["usuario_id"] == revision.docente_id:
            if evento.get("solicitud"):
                datos = evento["solicitud"]
                return datos["observaciones"] if datos.get("categoria") == "OTRO" else datos["motivo"]
            motivo = evento["motivo"].strip()
            if motivo.startswith("Qué ocurrió: "):
                return motivo.removeprefix("Qué ocurrió: ").split("\n\nQué solicito a División: ", 1)[0]
            return motivo
    return None


def _ser_revision(revision):
    estado = revision.estado
    ahora = ahora_utc()
    if estado == "AUTORIZADA":
        if revision.autorizada_hasta < ahora:
            estado = "AUTORIZACION_VENCIDA"
        elif revision.autorizada_desde and revision.autorizada_desde > ahora:
            estado = "AUTORIZACION_PROGRAMADA"
    if estado == "CAPTURA_INICIADA" and revision.clase and revision.clase.estado in {"CERRADA", "NO_IMPARTIDA"}:
        estado = "REGULARIZADA"
    return {
        "id": revision.id, "fecha": revision.fecha.isoformat(), "estado": estado,
        "autorizada_desde": revision.autorizada_desde.isoformat() + "Z" if revision.autorizada_desde else None,
        "autorizada_hasta": revision.autorizada_hasta.isoformat() + "Z" if revision.autorizada_hasta else None,
        "motivo_previo": _motivo_previo_revision(revision),
        "historial": revision.historial,
    }


def _ser_cierre(db, cierre, usuario, *, solo_propias=False):
    administra = not solo_propias and puede_gestionar_materias(db, usuario)
    cargas = _padron_cierre(db, cierre.periodo_id)
    if not administra:
        cargas = cargas.filter(CargaDocente.docente_id == usuario.id)
    confirmaciones = {c.carga_docente_id: c for c in db.query(ConfirmacionCargaDocente).filter_by(cierre_id=cierre.id)}
    fechas = _fechas_lectivas(db, cierre.periodo_id)
    cargas = cargas.order_by(CargaDocente.id).all()
    revisiones = {}
    for revision in db.query(RevisionSesionVencida).options(selectinload(RevisionSesionVencida.clase)).filter(
        RevisionSesionVencida.carga_id.in_([carga.id for carga in cargas]),
    ).order_by(RevisionSesionVencida.fecha):
        if administra or revision.docente_id == usuario.id:
            revisiones.setdefault(revision.carga_id, []).append(_ser_revision(revision))
    filas = []
    for carga in cargas:
        fila = _ser_confirmacion(db, carga, confirmaciones.get(carga.id), fechas)
        fila["revisiones_sesion"] = revisiones.get(carga.id, [])
        if fila["estado"] == "CERRADA_ADMINISTRATIVA":
            for revision in fila["revisiones_sesion"]:
                if revision["estado"] in {"EN_REVISION", "ESPERA_DOCENTE", "AUTORIZADA", "AUTORIZACION_PROGRAMADA", "CAPTURA_INICIADA"}:
                    revision["estado_original"] = revision["estado"]
                    revision["estado"] = "RESUELTA_ADMINISTRATIVA"
        excluidas = {r["fecha"] for r in fila["revisiones_sesion"] if r["estado"] == "NO_CORRESPONDIA"}
        resumen = fila["resumen"]
        faltantes = resumen["fechas_sin_registro"]
        resumen["fechas_sin_registro"] = [fecha for fecha in faltantes if fecha not in excluidas]
        if resumen["clases_esperadas"] is not None:
            resumen["clases_esperadas"] -= len(excluidas.intersection(faltantes))
        filas.append(fila)
    historicas = _operaciones_historicas(db, cierre.periodo_id, confirmaciones) if administra else []
    activas_historicas = sum(
        sesion["estado"] in ESTADOS_ACTIVOS for fila in historicas for sesion in fila["sesiones"]
    )
    reservaciones = _reservaciones_periodo(db, cierre.periodo.clave) if administra else []
    sesiones = _sesiones_abiertas(db, cierre.periodo_id, reservaciones) if administra else []
    return {
        "id": cierre.id, "periodo_id": cierre.periodo_id, "periodo": cierre.periodo.clave,
        "estado": cierre.estado,
        "cerrado_en": cierre.cerrado_en.isoformat() if cierre.cerrado_en else None,
        "confirmacion_inicio": cierre.confirmacion_inicio.isoformat() if cierre.confirmacion_inicio else None,
        "confirmacion_fin": cierre.confirmacion_fin.isoformat() if cierre.confirmacion_fin else None,
        "observaciones": cierre.observaciones, "puede_administrar": administra,
        "confirmacion_vigente": cierre.estado == "CONFIRMACION" and bool(
            cierre.confirmacion_inicio and cierre.confirmacion_fin
            and cierre.confirmacion_inicio <= _hoy() <= cierre.confirmacion_fin
        ),
        "permite_cierre_administrativo": administra and cierre.estado == "CONFIRMACION"
        and cierre.confirmacion_fin is not None and _hoy() > cierre.confirmacion_fin,
        "historial_plazos": (cierre.historial_plazos or []) if administra else [],
        "reporte_final": cierre.reporte_final if administra else None,
        "resueltas": sum(f["estado"] in RESUELTAS for f in filas),
        "administrativas": sum(f["estado"] == "CERRADA_ADMINISTRATIVA" for f in filas),
        "total_cargas": len(filas), "confirmadas": sum(1 for f in filas if f["estado"] == "CONFIRMADA_DOCENTE"),
        "con_pendientes": sum(1 for f in filas if f["estado"] not in RESUELTAS and not f["resumen"]["puede_confirmar"]),
        "operaciones_academicas_activas": sum(f["resumen"]["clases_abiertas"] for f in filas) + activas_historicas,
        "operaciones_historicas": historicas,
        "laboratorios": {
            "reservaciones": len(reservaciones),
            "reservaciones_archivadas": sum(1 for r in reservaciones if r.estado == "ARCHIVADA"),
            "sesiones_abiertas": len(sesiones),
            "puede_cerrar": not sesiones,
            "detalle_abiertas": sesiones,
        },
        "cargas": filas,
    }


@router.get("")
def obtener(periodo_id: int, solo_propias: bool = False, db: Session = Depends(get_db), current_user: Usuario = Depends(get_current_user)):
    cierre = db.query(CierreAcademicoPeriodo).filter(CierreAcademicoPeriodo.periodo_id == periodo_id).first()
    if cierre:
        return _ser_cierre(db, cierre, current_user, solo_propias=solo_propias)
    if current_user.rol == RolUsuario.DOCENTE or puede_gestionar_materias(db, current_user):
        periodo = db.get(PeriodoEscolar, periodo_id)
        if periodo:
            cierre_activo = CierreAcademicoPeriodo(periodo=periodo, periodo_id=periodo_id, estado="ACTIVO")
            return _ser_cierre(db, cierre_activo, current_user, solo_propias=solo_propias)
    return None


MOTIVOS_REGULARIZACION = {
    "IMPARTIDA": "Clase impartida sin registro", "CAMBIO_HORARIO": "Cambio de horario",
    "NO_IMPARTIDA": "Clase no impartida", "SIN_EVIDENCIA": "Sin evidencia suficiente", "OTRO": "Otro motivo",
}
PETICIONES_REGULARIZACION = {
    "AUTORIZAR_CAPTURA": "Autorización de captura", "REVISAR_SESION": "Revisión de la sesión",
}


class SolicitudRevisionIn(BaseModel):
    fecha: datetime.date
    motivo: Optional[str] = Field(None, min_length=5, max_length=2000)
    peticion: Optional[str] = Field(None, min_length=5, max_length=900)
    aclaracion: Optional[str] = Field(None, max_length=900)
    categoria: Optional[str] = None
    tramite: Optional[str] = None
    observaciones: Optional[str] = Field(None, max_length=900)


class DecisionRevisionIn(BaseModel):
    decision: str
    motivo: Optional[str] = Field(None, max_length=2000)
    horas: int = Field(48, ge=1, le=168)


def _motivo_revision(motivo):
    motivo = (motivo or "").strip()
    if len(motivo) < 5:
        raise HTTPException(422, "Indica un motivo de al menos cinco caracteres")
    return motivo


@router.post("/cargas/{carga_id}/revision-sesion")
def solicitar_revision_sesion(carga_id: int, data: SolicitudRevisionIn, db: Session = Depends(get_db), current_user: Usuario = Depends(get_current_user)):
    carga = db.query(CargaDocente).filter_by(
        id=carga_id, docente_id=current_user.id, activo=True, tipo_actividad="CLASE", estado="ACTIVO",
    ).first()
    if not carga or not carga.grupo_academico_id:
        raise HTTPException(404, "Carga docente no encontrada")
    _validar_carga_actual(db, carga)
    cierre = db.query(CierreAcademicoPeriodo).filter_by(periodo_id=carga.periodo_id).first()
    if cierre and cierre.estado == "CERRADO":
        raise HTTPException(409, "El cuatrimestre ya está cerrado")
    fecha = data.fecha.isoformat()
    resumen = _resumen_carga(db, carga, _fechas_lectivas(db, carga.periodo_id))
    if fecha not in resumen["fechas_captura_vencida"] or _clase_existente_en_linaje(db, carga, data.fecha):
        raise HTTPException(409, "La fecha debe corresponder a una sesión vencida sin registro")
    revision = db.query(RevisionSesionVencida).filter_by(carga_id=carga.id, fecha=data.fecha).first()
    estado_previo = _ser_revision(revision)["estado"] if revision else None
    if revision:
        if revision.docente_id != current_user.id or estado_previo not in {"ESPERA_DOCENTE", "AUTORIZACION_VENCIDA"}:
            raise HTTPException(409, "Esta sesión ya tiene una revisión registrada")
    else:
        revision = RevisionSesionVencida(carga_id=carga.id, docente_id=current_user.id, fecha=data.fecha)
        db.add(revision)
    solicitud = None
    if data.tramite is not None or data.categoria is not None:
        peticion = PETICIONES_REGULARIZACION.get(data.tramite)
        hechos = MOTIVOS_REGULARIZACION.get(data.categoria)
        if not hechos and data.categoria is None and estado_previo == "AUTORIZACION_VENCIDA":
            hechos = _motivo_previo_revision(revision)
        if not hechos or not peticion or estado_previo == "ESPERA_DOCENTE":
            raise HTTPException(422, "Selecciona el motivo y la solicitud válidos")
        observaciones = (data.observaciones or "").strip()
        if data.categoria == "OTRO" and not observaciones:
            raise HTTPException(422, "Describe el motivo en Observaciones")
        solicitud = {"categoria": data.categoria, "tramite": data.tramite, "motivo": hechos,
                     "peticion": peticion, "observaciones": observaciones}
        motivo = f"Motivo reportado: {hechos}\n\nSolicitud: {peticion}"
        if observaciones:
            motivo += f"\n\nObservaciones: {observaciones}"
    elif data.peticion is not None:
        hechos = _motivo_previo_revision(revision) if estado_previo == "AUTORIZACION_VENCIDA" else None
        if not hechos or data.motivo is not None:
            raise HTTPException(422, "La reutilización requiere una explicación previa de esta sesión")
        peticion = _motivo_revision(data.peticion)
        motivo = f"Motivo registrado: {hechos}\n\nQué solicito a División: {peticion}"
        if data.aclaracion and data.aclaracion.strip():
            motivo += f"\n\nAclaración: {data.aclaracion.strip()}"
    else:
        motivo = _motivo_revision(data.motivo)
    revision.autorizada_desde = None
    revision.autorizada_hasta = None
    registrar_evento(revision, "EN_REVISION", current_user, motivo)
    if solicitud:
        revision.historial = [*revision.historial[:-1], {**revision.historial[-1], "solicitud": solicitud}]
    db.commit()
    return _ser_revision(revision)


@router.post("/cargas/{carga_id}/revision-sesion/{revision_id}/decision")
def decidir_revision_sesion(carga_id: int, revision_id: int, data: DecisionRevisionIn, db: Session = Depends(get_db), current_user: Usuario = Depends(get_current_user)):
    if not puede_gestionar_materias(db, current_user):
        raise HTTPException(403, "Solo División puede decidir sobre la revisión")
    if data.decision not in {"ESPERA_DOCENTE", "AUTORIZADA", "NO_CORRESPONDIA", "SIN_EVIDENCIA"}:
        raise HTTPException(422, "Selecciona una decisión válida")
    carga = db.get(CargaDocente, carga_id)
    if not carga:
        raise HTTPException(404, "Carga docente no encontrada")
    db.query(PeriodoEscolar.id).filter_by(id=carga.periodo_id).with_for_update().one()
    revision = db.query(RevisionSesionVencida).filter_by(id=revision_id, carga_id=carga_id).first()
    if not revision:
        raise HTTPException(404, "Revisión no encontrada")
    if current_user.rol == RolUsuario.DOCENTE and revision.docente_id == current_user.id:
        raise HTTPException(403, "La decisión corresponde a División de Carrera")
    if revision.estado not in {"EN_REVISION", "ESPERA_DOCENTE", "AUTORIZADA"} or revision.clase_id:
        raise HTTPException(409, "Esta revisión ya fue resuelta")
    cierre = db.query(CierreAcademicoPeriodo).filter_by(periodo_id=carga.periodo_id).first()
    if cierre and cierre.estado == "CERRADO":
        raise HTTPException(409, "El cuatrimestre ya está cerrado")
    motivo = (data.motivo or "").strip()
    if data.decision != "AUTORIZADA":
        motivo = _motivo_revision(motivo)
    revision.autorizada_desde = None
    if data.decision == "AUTORIZADA":
        _validar_carga_actual(db, carga)
        resumen = _resumen_carga(db, carga, _fechas_lectivas(db, carga.periodo_id))
        if (not carga.activo or carga.estado != "ACTIVO" or revision.docente_id != carga.docente_id
            or revision.fecha.isoformat() not in resumen["fechas_captura_vencida"]
            or _clase_existente_en_linaje(db, carga, revision.fecha)):
            raise HTTPException(409, "La fecha ya no está disponible para autorizar captura")
        revision.autorizada_hasta = ahora_utc() + datetime.timedelta(hours=data.horas)
    else:
        revision.autorizada_hasta = None
    registrar_evento(revision, data.decision, current_user, motivo or "Captura autorizada para esta sesión")
    db.commit()
    return _ser_revision(revision)


class VentanaExtraordinariaIn(BaseModel):
    periodo_id: int
    fecha_desde: datetime.date
    fecha_hasta: datetime.date
    abre: datetime.datetime
    cierra: datetime.datetime
    alcance: str
    valores: list[str] = Field(default_factory=list)
    motivo: str = Field(min_length=5, max_length=2000)
    vista_previa: Optional[str] = Field(None, max_length=64)


def _ventana_utc(valor):
    return (valor if valor.tzinfo else valor.replace(tzinfo=MX)).astimezone(datetime.timezone.utc).replace(tzinfo=None)


@router.post("/ventanas-extraordinarias")
def ventana_extraordinaria(data: VentanaExtraordinariaIn, db: Session = Depends(get_db), current_user: Usuario = Depends(get_current_user)):
    if not puede_gestionar_materias(db, current_user):
        raise HTTPException(403, "Solo División puede abrir una ventana extraordinaria")
    periodo = db.query(PeriodoEscolar).filter_by(id=data.periodo_id).with_for_update().first()
    actual = _periodo_actual(db)
    cierre = db.query(CierreAcademicoPeriodo).filter_by(periodo_id=data.periodo_id).first()
    if not periodo or not actual or actual.id != periodo.id or (cierre and cierre.estado == "CERRADO"):
        raise HTTPException(409, "La ventana debe corresponder al cuatrimestre vigente y abierto")
    abre, cierra = _ventana_utc(data.abre), _ventana_utc(data.cierra)
    ahora = ahora_utc()
    if cierra <= max(abre, ahora):
        raise HTTPException(422, "El fin de la ventana debe ser posterior a su inicio y a la hora actual")
    if not data.fecha_desde <= data.fecha_hasta <= _hoy():
        raise HTTPException(422, "Indica un rango de fechas de clase válido, hasta hoy")
    if data.alcance not in {"TODOS", "DOCENTE", "GRUPO", "PROGRAMA"} or (data.alcance != "TODOS" and not data.valores):
        raise HTTPException(422, "Selecciona el alcance y su destinatario")
    seleccion = set(data.valores)
    motivo = _motivo_revision(data.motivo)
    cargas = _cargas_periodo(db, periodo.id).filter(
        CargaDocente.estado == "ACTIVO", CargaDocente.grupo_academico_id.isnot(None),
    ).order_by(CargaDocente.id).all()
    resueltas = {r.carga_docente_id for r in db.query(ConfirmacionCargaDocente).filter(
        ConfirmacionCargaDocente.cierre_id == cierre.id, ConfirmacionCargaDocente.estado.in_(RESUELTAS),
    )} if cierre else set()
    revisiones = {(r.carga_id, r.fecha): r for r in db.query(RevisionSesionVencida).filter(
        RevisionSesionVencida.carga_id.in_([carga.id for carga in cargas]),
        RevisionSesionVencida.fecha.between(data.fecha_desde, data.fecha_hasta),
    )}
    fechas = _fechas_lectivas(db, periodo.id)
    candidatas = []
    incluidas = set()
    for carga in cargas:
        if carga.id in resueltas or not carga.docente.activo:
            continue
        destinatarios = {"DOCENTE": str(carga.docente_id), "GRUPO": str(carga.grupo_academico_id), "PROGRAMA": carga.grupo_academico.carrera}
        if data.alcance != "TODOS" and destinatarios[data.alcance] not in seleccion:
            continue
        pendientes = [
            datetime.date.fromisoformat(texto) for texto in _resumen_carga(db, carga, fechas)["fechas_captura_vencida"]
            if data.fecha_desde.isoformat() <= texto <= data.fecha_hasta.isoformat()
        ]
        if not pendientes:
            continue
        registradas = {fila.fecha for fila in db.query(ClaseDocente.fecha).filter(
            ClaseDocente.carga_docente_id.in_(_carga_linaje_ids(db, carga)), ClaseDocente.fecha.in_(pendientes),
        )}
        for fecha in pendientes:
            clave_linaje = (carga.carga_linaje_id or carga.id, fecha)
            if fecha in registradas or clave_linaje in incluidas:
                continue
            revision = revisiones.get((carga.id, fecha))
            if revision and (revision.docente_id != carga.docente_id or _ser_revision(revision)["estado"] not in {"EN_REVISION", "AUTORIZACION_VENCIDA"}):
                continue
            candidatas.append((carga, fecha, revision))
            incluidas.add(clave_linaje)
    huella = hashlib.sha256(json.dumps({
        "periodo": periodo.id, "abre": abre.isoformat(), "cierra": cierra.isoformat(), "motivo": motivo,
        "alcance": data.alcance, "valores": sorted(seleccion),
        "fecha_desde": data.fecha_desde.isoformat(), "fecha_hasta": data.fecha_hasta.isoformat(),
        "sesiones": [(c.id, c.docente_id, f.isoformat()) for c, f, _ in candidatas],
    }, sort_keys=True).encode()).hexdigest()
    resultado = {"vista_previa": huella, "sesiones": len(candidatas), "docentes": len({c.docente_id for c, _, _ in candidatas})}
    if data.vista_previa is None:
        return resultado
    if not candidatas or data.vista_previa != huella:
        raise HTTPException(409, "El alcance cambió. Genera de nuevo la vista previa")
    ventana_id = str(uuid4())
    for carga, fecha, revision in candidatas:
        if not revision:
            revision = RevisionSesionVencida(carga_id=carga.id, docente_id=carga.docente_id, fecha=fecha)
            db.add(revision)
        revision.autorizada_desde = abre
        revision.autorizada_hasta = cierra
        registrar_evento(revision, "AUTORIZADA", current_user, motivo)
        revision.historial = [*revision.historial[:-1], {**revision.historial[-1], "ventana_id": ventana_id}]
    db.commit()
    return {**resultado, "ventana_id": ventana_id}


@router.put("")
def configurar(data: ConfiguracionIn, db: Session = Depends(get_db), current_user: Usuario = Depends(get_current_user)):
    if not puede_gestionar_materias(db, current_user):
        raise HTTPException(403, "Solo División de Carrera puede configurar el cierre")
    periodo = db.query(PeriodoEscolar).filter(PeriodoEscolar.id == data.periodo_id).with_for_update().first()
    if not periodo: raise HTTPException(404, "Periodo no encontrado")
    cierre = db.query(CierreAcademicoPeriodo).filter(CierreAcademicoPeriodo.periodo_id == periodo.id).first()
    if cierre and cierre.estado == "CERRADO":
        if data.estado != "CERRADO":
            raise HTTPException(409, "El cuatrimestre ya está cerrado. Solo se permiten reaperturas individuales de cargas para corrección.")
        return _ser_cierre(db, cierre, current_user)
    estado_actual = cierre.estado if cierre else "ACTIVO"
    transiciones = {
        "ACTIVO": {"ACTIVO", "PRECIERRE"},
        "PRECIERRE": {"PRECIERRE", "CONFIRMACION"},
        "CONFIRMACION": {"CONFIRMACION", "CERRADO"},
    }
    if data.estado not in transiciones.get(estado_actual, {estado_actual}):
        nombres = {"ACTIVO": "periodo en curso", "PRECIERRE": "pre-cierre", "CONFIRMACION": "confirmación docente", "CERRADO": "cierre definitivo"}
        raise HTTPException(409, f"No se puede pasar de {nombres.get(estado_actual, estado_actual)} a {nombres.get(data.estado, data.estado)}; completa primero la etapa actual")
    if data.estado == "PRECIERRE" and estado_actual == "ACTIVO":
        _validar_inicio_cierre(db, periodo.id)
    if not cierre:
        cierre = CierreAcademicoPeriodo(periodo_id=periodo.id, configurado_por_id=current_user.id)
        db.add(cierre)
    if data.estado == "CONFIRMACION":
        if estado_actual == "CONFIRMACION" and (
            data.confirmacion_inicio != cierre.confirmacion_inicio or data.confirmacion_fin < cierre.confirmacion_fin
        ):
            raise HTTPException(409, "Conserva la fecha inicial y amplía la fecha límite")
        if (cierre.confirmacion_inicio, cierre.confirmacion_fin) != (data.confirmacion_inicio, data.confirmacion_fin):
            cierre.historial_plazos = [*(cierre.historial_plazos or []), {
                "inicio": data.confirmacion_inicio.isoformat(), "fin": data.confirmacion_fin.isoformat(),
                "usuario_id": current_user.id, "fecha": _ahora().isoformat(),
            }]
    cierre.estado = data.estado
    if data.confirmacion_inicio is not None:
        cierre.confirmacion_inicio = data.confirmacion_inicio
    if data.confirmacion_fin is not None:
        cierre.confirmacion_fin = data.confirmacion_fin
    cierre.observaciones = data.observaciones
    if data.estado == "CERRADO":
        resueltas = db.query(ConfirmacionCargaDocente.carga_docente_id).filter(
            ConfirmacionCargaDocente.cierre_id == cierre.id, ConfirmacionCargaDocente.estado.in_(RESUELTAS),
        )
        pendientes = _padron_cierre(db, periodo.id).filter(CargaDocente.id.notin_(resueltas)).count()
        if pendientes:
            raise HTTPException(409, f"Faltan {pendientes} cargas por resolver")
        activas = _operaciones_periodo(db, periodo.id).all()
        excepciones = resoluciones_academicas(db, {clase.carga_docente_id for clase in activas})
        if any(estado_operativo(clase, excepciones) in ESTADOS_ACTIVOS for clase in activas):
            raise HTTPException(409, "Hay clases abiertas o en corrección sin resolución administrativa")
        reservaciones = _reservaciones_periodo(db, periodo.clave)
        sesiones_abiertas = _sesiones_abiertas(db, periodo.id, reservaciones)
        if sesiones_abiertas:
            raise HTTPException(409, f"Faltan {len(sesiones_abiertas)} sesiones de laboratorio por cerrar")
        for reservacion in reservaciones:
            if reservacion.estado == "PROGRAMADA":
                reservacion.estado = "ARCHIVADA"
        cierre.cerrado_por_id = current_user.id; cierre.cerrado_en = _ahora()
        calendario = db.query(CalendarioAcademico).filter_by(periodo_id=periodo.id).first()
        if calendario and calendario.estado != "CERRADO":
            anterior = calendario.estado
            calendario.estado = "CERRADO"
            calendario.cerrado_en = cierre.cerrado_en
            calendario.version += 1
            db.add(HistorialCalendarioAcademico(
                calendario_id=calendario.id, accion="CIERRE_CUATRIMESTRE",
                motivo="Calendario archivado al cerrar el cuatrimestre",
                datos_anteriores={"estado": anterior}, datos_nuevos={"estado": "CERRADO"},
                usuario_id=current_user.id,
            ))
        reporte = _ser_cierre(db, cierre, current_user)
        reporte.pop("reporte_final")
        cierre.reporte_final = reporte
    db.commit(); db.refresh(cierre)
    return _ser_cierre(db, cierre, current_user)


@router.post("/cargas/{carga_id}/confirmar")
def confirmar(carga_id: int, data: ConfirmacionIn, db: Session = Depends(get_db), current_user: Usuario = Depends(get_current_user)):
    carga = db.query(CargaDocente).filter(CargaDocente.id == carga_id, CargaDocente.docente_id == current_user.id).first()
    if not carga: raise HTTPException(404, "Carga docente no encontrada")
    db.query(PeriodoEscolar.id).filter_by(id=carga.periodo_id).with_for_update().one()
    if not _padron_cierre(db, carga.periodo_id).filter(CargaDocente.id == carga.id).first():
        raise HTTPException(409, "La carga no está sujeta a confirmación académica")
    cierre = db.query(CierreAcademicoPeriodo).filter(CierreAcademicoPeriodo.periodo_id == carga.periodo_id).first()
    if not cierre or cierre.estado not in {"CONFIRMACION", "CERRADO"}:
        raise HTTPException(409, "El periodo no está en confirmación docente")
    conf = db.query(ConfirmacionCargaDocente).filter(
        ConfirmacionCargaDocente.cierre_id == cierre.id,
        ConfirmacionCargaDocente.carga_docente_id == carga.id,
    ).first()
    if cierre.estado == "CERRADO" and not (
        conf and conf.estado == "REABIERTA" and conf.reabierta_hasta and conf.reabierta_hasta >= _ahora()
    ):
        raise HTTPException(409, "El cuatrimestre está cerrado y esta carga no tiene una reapertura vigente")
    if conf and conf.estado == "CERRADA_ADMINISTRATIVA":
        raise HTTPException(409, "División ya resolvió esta carga administrativamente")
    hoy = _hoy()
    if cierre.estado == "CONFIRMACION" and (
        hoy < cierre.confirmacion_inicio or hoy > cierre.confirmacion_fin
    ):
        raise HTTPException(409, "La ventana de confirmación no está vigente")
    resumen = _resumen_carga(db, carga)
    if not resumen["puede_confirmar"]:
        detalle = "Registra al menos una clase antes de confirmar" if not resumen["clases_registradas"] else "Cierra las clases abiertas antes de confirmar"
        raise HTTPException(409, detalle)
    if not conf:
        conf = ConfirmacionCargaDocente(cierre_id=cierre.id, carga_docente_id=carga.id, docente_id=current_user.id)
        db.add(conf)
    conf.estado = "CONFIRMADA_DOCENTE"; conf.observaciones = data.observaciones
    conf.resumen_json = resumen; conf.confirmado_en = _ahora(); conf.reabierta_hasta = None
    db.commit(); return _ser_confirmacion(db, carga, conf)


class CierreAdministrativoMultipleIn(BaseModel):
    historicas: bool = False
    periodo_id: int
    cargas: list[int] = Field(min_length=1)
    motivo: str = Field(min_length=5, max_length=1000)
    vista_previa: Optional[str] = Field(None, max_length=64)


@router.post("/cierre-administrativo")
def cerrar_cargas(data: CierreAdministrativoMultipleIn, db: Session = Depends(get_db), current_user: Usuario = Depends(get_current_user)):
    return _resolver_cargas(db, current_user, data)


def _resolver_cargas(db, usuario, data, *, folio=None, individual=False):
    if not puede_gestionar_materias(db, usuario):
        raise HTTPException(403, "Solo División puede resolver cargas administrativamente")
    periodo = db.query(PeriodoEscolar).filter_by(id=data.periodo_id).with_for_update().first()
    if not periodo:
        raise HTTPException(404, "Periodo no encontrado")
    motivo = data.motivo.strip()
    if len(motivo) < 5:
        raise HTTPException(422, "Indica el motivo del cierre administrativo")
    ids = sorted(set(data.cargas))
    if len(ids) != len(data.cargas):
        raise HTTPException(422, "La selección contiene cargas repetidas")
    elegibles = _padron_cierre(db, periodo.id)
    if data.historicas:
        elegibles = db.query(CargaDocente).filter(
            CargaDocente.periodo_id == periodo.id, CargaDocente.tipo_actividad == "CLASE",
            CargaDocente.activo.is_(False),
        )
    cargas = elegibles.filter(CargaDocente.id.in_(ids)).order_by(CargaDocente.id).all()
    if len(cargas) != len(ids) or len({carga.docente_id for carga in cargas}) != 1:
        raise HTTPException(409, "Selecciona cargas del mismo docente y periodo según el alcance indicado")
    cierre = db.query(CierreAcademicoPeriodo).filter_by(periodo_id=periodo.id).first()
    if not cierre:
        raise HTTPException(409, "El cierre administrativo se habilita al vencer la confirmación docente")
    previas = {fila.carga_docente_id: fila for fila in db.query(ConfirmacionCargaDocente).filter(
        ConfirmacionCargaDocente.cierre_id == cierre.id,
        ConfirmacionCargaDocente.carga_docente_id.in_(ids),
    )}
    solicitante = usuario.id
    huella_confirmada = data.vista_previa
    if huella_confirmada and len(previas) == len(ids) and all(
        fila.estado == "CERRADA_ADMINISTRATIVA"
        and (fila.cierre_administrativo or {}).get("vista_previa") == huella_confirmada
        and fila.cierre_administrativo.get("usuario_id") == solicitante
        and fila.cierre_administrativo.get("motivo") == motivo
        and fila.cierre_administrativo.get("cargas") == ids
        for fila in previas.values()
    ):
        return _ser_cierre(db, cierre, usuario)
    if cierre.estado != "CONFIRMACION" or not cierre.confirmacion_fin or _hoy() <= cierre.confirmacion_fin:
        raise HTTPException(409, "El cierre administrativo se habilita al vencer la confirmación docente")
    if any(fila.estado in RESUELTAS for fila in previas.values()):
        raise HTTPException(409, "Una carga seleccionada ya fue resuelta")
    evidencia = {}
    clases = db.query(ClaseDocente).options(selectinload(ClaseDocente.asistencias)).filter(
        ClaseDocente.carga_docente_id.in_(ids),
    ).order_by(ClaseDocente.id).all()
    for clase in clases:
        evidencia[clase.id] = {
            "clase": {col.name: getattr(clase, col.name) for col in ClaseDocente.__table__.columns},
            "asistencias": [
                {col.name: getattr(asistencia, col.name) for col in asistencia.__table__.columns}
                for asistencia in sorted(clase.asistencias, key=lambda item: item.id)
            ],
        }
    fechas = _fechas_lectivas(db, periodo.id)
    filas = []
    for carga in cargas:
        previa = previas.get(carga.id)
        resumen = _resumen_carga(db, carga, fechas)
        sesiones = [sesion for sesion in resumen["sesiones"] if sesion["estado"] in ESTADOS_ACTIVOS]
        if data.historicas and not sesiones:
            raise HTTPException(409, "Una carga histórica seleccionada no tiene operaciones activas")
        filas.append({
            "carga_id": carga.id, "materia": carga.actividad_nombre,
            "grupo": carga.grupo_academico_id, "estado_carga": carga.estado,
            "estado_resolucion": previa.estado if previa else "PENDIENTE_REVISION",
            "resumen": resumen, "sesiones_activas": sesiones,
        })
    huella = hashlib.sha256(json.dumps({
        "periodo": periodo.id, "docente": cargas[0].docente_id, "historicas": data.historicas,
        "responsable": solicitante, "motivo": motivo, "plazo": cierre.confirmacion_fin.isoformat(),
        "cargas": filas, "evidencia": evidencia,
    }, sort_keys=True, default=str).encode()).hexdigest()
    if not individual and not huella_confirmada:
        return {"vista_previa": huella, "cargas": filas}
    if not individual and huella != huella_confirmada:
        raise HTTPException(409, "Las cargas cambiaron. Genera otra vista previa.")
    if individual and filas[0]["sesiones_activas"]:
        raise HTTPException(409, "Revisa las clases activas y confirma su alcance en la vista previa")
    lote = str(uuid4())
    fecha = _ahora().isoformat()
    for carga, fila in zip(cargas, filas, strict=True):
        conf = previas.get(carga.id)
        if not conf:
            conf = ConfirmacionCargaDocente(cierre_id=cierre.id, carga_docente_id=carga.id, docente_id=carga.docente_id)
            db.add(conf)
        conf.estado = "CERRADA_ADMINISTRATIVA"
        conf.resumen_json = fila["resumen"]
        conf.cierre_administrativo = {
            "motivo": motivo, "folio": folio, "usuario_id": solicitante, "responsable": usuario.nombre,
            "fecha": fecha, "lote_id": lote, "vista_previa": huella, "cargas": ids,
            "periodo_id": periodo.id, "docente_id": carga.docente_id, "historicas": data.historicas,
            "estado_carga": fila["estado_carga"], "estado_resolucion": fila["estado_resolucion"],
            "sesiones_resueltas": fila["sesiones_activas"], "resumen_original": fila["resumen"],
        }
    db.commit()
    return _ser_cierre(db, cierre, usuario)


@router.post("/cargas/{carga_id}/cierre-administrativo")
def cerrar_carga(carga_id: int, data: CierreAdministrativoIn, db: Session = Depends(get_db), current_user: Usuario = Depends(get_current_user)):
    if not puede_gestionar_materias(db, current_user):
        raise HTTPException(403, "Solo División puede resolver cargas administrativamente")
    carga = db.query(CargaDocente).filter_by(id=carga_id, activo=True, tipo_actividad="CLASE").first()
    if not carga:
        raise HTTPException(404, "Carga activa de clase no encontrada")
    solicitud = CierreAdministrativoMultipleIn(periodo_id=carga.periodo_id, cargas=[carga_id], motivo=data.motivo)
    return _resolver_cargas(db, current_user, solicitud, folio=(data.folio or "").strip() or None, individual=True)


@router.post("/cargas/{carga_id}/reabrir")
def reabrir(carga_id: int, data: ReaperturaIn, db: Session = Depends(get_db), current_user: Usuario = Depends(get_current_user)):
    if not puede_gestionar_materias(db, current_user): raise HTTPException(403, "Solo División puede reabrir una carga")
    conf = db.query(ConfirmacionCargaDocente).filter(ConfirmacionCargaDocente.carga_docente_id == carga_id).order_by(ConfirmacionCargaDocente.id.desc()).first()
    if not conf: raise HTTPException(404, "Confirmación no encontrada")
    db.query(PeriodoEscolar.id).filter_by(id=conf.carga.periodo_id).with_for_update().one()
    db.refresh(conf)
    if conf.estado == "CERRADA_ADMINISTRATIVA":
        raise HTTPException(409, "La carga tiene un cierre administrativo")
    conf.estado = "REABIERTA"; conf.motivo_reapertura = data.motivo
    conf.reabierta_hasta = _ahora() + datetime.timedelta(hours=data.horas); conf.reabierta_por_id = current_user.id
    db.commit(); return _ser_confirmacion(db, conf.carga, conf)
