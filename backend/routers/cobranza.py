from datetime import date, datetime, time, timedelta, timezone
from hashlib import sha256
import json
import os
import unicodedata
from secrets import token_urlsafe
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Request
from fastapi.encoders import jsonable_encoder
from fastapi.responses import Response
from pydantic import BaseModel, Field, SecretStr, ValidationError, field_validator
from sqlalchemy import BigInteger, String, case, cast, func, literal, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload
from sqlalchemy.orm.attributes import set_committed_value

from database import get_db
from dependencies import get_current_user, hashear_password, verificar_password
from models.catalogo import CatalogoAlumno
from models.cobranza import BeneficioCobro, ConceptoCobro, EventoCobranza, PagoServicio, SerieFolioCobranza, TarifaCobro, TurnoCaja
from models.departamento import Departamento
from models.usuario import RolUsuario, Usuario
from services.auditoria import registrar as auditar, Recurso
from services.corte_cobranza import generar_corte_pdf, sin_respaldo_efectivo
from services.indicadores_cobranza import documentales_del_corte, indicadores_documentales
from services.exportar_consultas_cobranza import (
    bandeja_operativa, beneficios_operativos, cortes_operativos, historial_operativo, movimientos_operativos,
    tabulador_operativo,
)
from services.exportar_reportes_cobranza import ConsultaExportable, descargar_reporte, version_consulta
from services.recibo_cobranza import MEDIOS, generar_recibo_pdf, importe_con_letra
from services.reportes_cobranza import TITULOS, intervalo, operaciones_reporte, reporte_cortes
from services.timezone import MEXICO_TZ, now_mx, today_mx
from services.rate_limit import clear_login_failures, ensure_login_not_locked, register_login_failure
from services.user_permissions import PERM_BECA, PERM_ESPECIAL, es_departamento_finanzas, opera_cobranza_en, tiene_permiso_departamento
from services.user_permissions import (
    PERM_COBRANZA_AUTORIZAR, PERM_COBRANZA_CONSULTAR, PERM_COBRANZA_DEVOLVER, PERM_COBRANZA_SOLICITAR,
)

from services.user_roles import roles_disponibles

router = APIRouter(prefix="/cobranza", tags=["Cobranza"])
MAX_CENTAVOS = 100_000_000
MAX_ARQUEO_CENTAVOS = 10_000_000_000
DENOMINACIONES = (100000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5)


def _exportar_operacion(exportacion, nombre, datos, db, usuario, dep_id, departamental, huella=None):
    contexto = {"departamento": db.get(Departamento, dep_id).nombre,
                "alcance": "Departamental" if departamental else "Individual"}
    return exportacion.responder("Cobranza_" + nombre, datos | contexto, generador=usuario.nombre,
                                 generado=now_mx().strftime("%d/%m/%Y %H:%M h (Ciudad de México)"),
                                 huella=version_consulta([huella, contexto]) if huella else None)


def _acceso(db, usuario, departamento_id, gestionar=False, consultar=False, revisar=False, operar=False):
    dep = db.get(Departamento, departamento_id)
    if not es_departamento_finanzas(dep) or not dep.activo:
        raise HTTPException(404, "Departamento de Finanzas no disponible")
    responsable = usuario.rol == RolUsuario.SUPER_ADMIN or (
        usuario.rol == RolUsuario.ADMINISTRATIVO and dep.responsable_id == usuario.id
    )
    operador = opera_cobranza_en(db, usuario, dep)
    if operar and not operador:
        raise HTTPException(403, "No tienes permiso para operar Cobranza")
    consulta_departamento = consultar and _facultad(db, usuario, dep.id, PERM_COBRANZA_CONSULTAR)
    revision_autorizada = revisar and _facultad(db, usuario, dep.id, PERM_COBRANZA_AUTORIZAR)
    if not responsable and (gestionar or not (operador or consulta_departamento or revision_autorizada)):
        raise HTTPException(403, "No tienes permiso para esta operación de Finanzas")
    return (responsable or consulta_departamento) if consultar else responsable


def _alumno(a):
    return {"id": a.id, "matricula": a.matricula, "periodo": a.periodo,
            "programa": a.carrera, "grupo": a.grupo, "cuatrimestre": a.cuatrimestre, "activo": a.activo,
            "nombre": " ".join(filter(None, (a.nombres, a.apellido_paterno, a.apellido_materno)))}


def _recibo(p):
    fecha = p.creado_en if p.creado_en.tzinfo else p.creado_en.replace(tzinfo=timezone.utc)
    return {
        "id": p.id, "folio": p.folio or f"CJ-{p.id:08d}", "fecha": fecha, "alumno": p.alumno, "matricula": p.matricula,
        "periodo": p.periodo, "concepto": p.concepto, "origen_departamento": p.origen_departamento,
        "cajero": p.cajero, "medio": p.medio, "turno_id": p.turno_id, "beneficio": p.beneficio,
        "importe_centavos": p.importe_centavos, "recibido_centavos": p.recibido_centavos,
        "cambio_centavos": p.recibido_centavos - p.importe_centavos, "referencia": p.referencia,
        "estado": p.estado, "reemplaza_id": p.reemplaza_id,
        "reaplicado": p.reaplicado,
        "transferencia_verificada": p.transferencia_verificada,
        "observaciones_transferencia": p.observaciones_transferencia,
        "observacion_recibo": p.observacion_recibo,
    }


def _reservar_folio(db, usuario):
    """Reserva un folio institucional dentro de la transacción del pago.

    La serie se deja inactiva hasta la ventana aprobada; los pagos anteriores
    siguen usando su representación histórica derivada del ID.
    """
    serie = db.query(SerieFolioCobranza).filter_by(id=1).with_for_update().one_or_none()
    if not serie or not serie.activa:
        return None
    fecha_efectiva = serie.fecha_efectiva
    if fecha_efectiva and fecha_efectiva.tzinfo is None:
        fecha_efectiva = fecha_efectiva.replace(tzinfo=timezone.utc)
    if fecha_efectiva > datetime.now(timezone.utc):
        return None
    consecutivo = serie.siguiente_consecutivo
    serie.siguiente_consecutivo = consecutivo + 1
    return f"{serie.prefijo}{consecutivo}"


class ConceptoIn(BaseModel):
    nombre: str = Field(min_length=2, max_length=150)
    importe_centavos: int | None = Field(default=None, gt=0, le=MAX_CENTAVOS)
    activo: bool = True
    origen_departamento_id: int | None = Field(default=None, gt=0)
    clave: str | None = Field(default=None, max_length=40, pattern=r"^[A-Za-z0-9_-]+$")
    categoria: str | None = Field(default=None, max_length=100)
    descripcion: str | None = Field(default=None, max_length=500)
    inicio: date | None = None
    fin: date | None = None


class TarifaIn(BaseModel):
    importe_centavos: int = Field(gt=0, le=MAX_CENTAVOS)
    inicio: date
    fin: date | None = None
    cerrar_anterior: bool = False


def _precio_vigente(concepto, hoy):
    for tarifa in reversed(concepto.tarifas):
        if tarifa.inicio <= hoy:
            return tarifa.importe_centavos if tarifa.fin is None or hoy <= tarifa.fin else None
    return concepto.importe_centavos or None


def _agregar_tarifa(concepto, datos):
    if datos.fin and datos.fin < datos.inicio:
        raise HTTPException(422, "La vigencia final debe ser igual o posterior a la inicial")
    anterior = None
    for tarifa in concepto.tarifas:
        if (datos.fin and datos.fin < tarifa.inicio) or (tarifa.fin and tarifa.fin < datos.inicio):
            continue
        if datos.cerrar_anterior and tarifa.fin is None and tarifa.inicio < datos.inicio:
            anterior = tarifa
        else:
            raise HTTPException(409, "La vigencia se cruza con otra tarifa del servicio")
    if anterior is not None:
        anterior.fin = datos.inicio - timedelta(days=1)
    nueva = TarifaCobro(importe_centavos=datos.importe_centavos, inicio=datos.inicio, fin=datos.fin)
    concepto.tarifas.append(nueva)
    return nueva


class BeneficioIn(BaseModel):
    concepto_ids: list[int]
    version: str | None = None
    clave: str = Field(min_length=1, max_length=40, pattern=r"^[A-Za-z0-9_-]+$")
    nombre: str = Field(min_length=1, max_length=150)
    puntos_base: int | None = Field(default=None, ge=1, le=10000)
    area_responsable: str = Field(min_length=1, max_length=150)
    requisitos: str | None = Field(default=None, max_length=500)
    inicio: date
    fin: date | None = None
    activo: bool = True


class AplicacionBeneficioIn(BaseModel):
    id: int = Field(gt=0)
    version: str | None = None
    referencia: str | None = Field(default=None, max_length=150)
    autoridad: str | None = Field(default=None, max_length=150)
    puntos_base: int | None = Field(default=None, ge=1, le=10000)
    observaciones: str | None = Field(default=None, max_length=500)


class PagoIn(BaseModel):
    operacion: UUID
    alumno_id: int = Field(gt=0)
    concepto_id: int = Field(gt=0)
    importe_centavos: int = Field(ge=0, le=MAX_CENTAVOS)
    beneficio: AplicacionBeneficioIn | None = None
    medio: Literal["EFECTIVO", "TRANSFERENCIA", "TARJETA"]
    recibido_centavos: int | None = Field(default=None, ge=0, le=MAX_CENTAVOS)
    referencia: str | None = Field(default=None, max_length=120)
    turno_id: int | None = Field(default=None, gt=0)
    reemplaza_id: int | None = Field(default=None, gt=0)
    reaplicar: bool = Field(default=False, strict=True)
    transferido_centavos: int | None = Field(default=None, gt=0, le=MAX_CENTAVOS, strict=True)
    transferencia_verificada: bool = Field(default=False, strict=True)
    observaciones_transferencia: str | None = Field(default=None, max_length=500)
    observacion_recibo: str | None = Field(default=None, max_length=500)

    @field_validator("observacion_recibo")
    @classmethod
    def validar_observacion_recibo(cls, valor):
        if valor is None:
            return None
        if any(unicodedata.category(c) in {"Cc", "Cs"} and c not in "\t\r\n" for c in valor):
            raise ValueError("La observación contiene caracteres de control no admitidos")
        return valor.replace("\r\n", "\n").replace("\r", "\n").strip() or None


@router.get("")
def areas(db: Session = Depends(get_db), usuario: Usuario = Depends(get_current_user)):
    result = []
    for dep in db.query(Departamento).filter(Departamento.activo.is_(True)).order_by(Departamento.id):
        if not es_departamento_finanzas(dep):
            continue
        puede_operar = puede_consultar = True
        puede_autorizar = _facultad(db, usuario, dep.id, PERM_COBRANZA_AUTORIZAR)
        try:
            gestionar = _acceso(db, usuario, dep.id)
            puede_operar = opera_cobranza_en(db, usuario, dep)
        except HTTPException as error:
            if error.status_code != 403:
                raise
            puede_consultar = _facultad(db, usuario, dep.id, PERM_COBRANZA_CONSULTAR)
            if not puede_consultar and not puede_autorizar:
                continue
            gestionar = puede_operar = False
        result.append({"id": dep.id, "nombre": dep.nombre, "gestionar": gestionar, "puede_operar": puede_operar,
                       "control_caja": _requiere_turno(),
                       "puede_consultar": puede_consultar,
                       "consulta_departamental": gestionar or _facultad(db, usuario, dep.id, PERM_COBRANZA_CONSULTAR),
                       "puede_autorizar": puede_autorizar,
                       "puede_configurar_pin": bool(dep.responsable_id == usuario.id and puede_autorizar),
                       "pin_configurado": bool(dep.responsable_id == usuario.id and puede_autorizar and dep.pin_cancelaciones_hash)})
    return result


def _normalizar_busqueda(valor):
    descompuesto = unicodedata.normalize("NFKD", valor or "")
    return " ".join("".join(c for c in descompuesto if not unicodedata.combining(c)).lower().split())


@router.get("/{dep_id}/alumnos")
def buscar_alumnos(dep_id: int, q: str = Query(default="", max_length=120),
                   matricula: str = Query(default="", max_length=30),
                   db: Session = Depends(get_db), usuario: Usuario = Depends(get_current_user)):
    _acceso(db, usuario, dep_id, operar=True)
    termino = _normalizar_busqueda(q)
    consulta = db.query(CatalogoAlumno)
    if db.bind.dialect.name == "sqlite":
        db.connection().connection.driver_connection.create_function(
            "siga_normalizar_busqueda", 1, _normalizar_busqueda,
        )
        normalizar = func.siga_normalizar_busqueda
    else:
        def normalizar(campo):
            return func.lower(func.translate(campo, "ÁÉÍÓÚÜÑáéíóúüñ", "AEIOUUNaeiouun"))
    campos = [cast(normalizar(func.coalesce(campo, "")), String) for campo in (
        CatalogoAlumno.matricula, CatalogoAlumno.nombres, CatalogoAlumno.apellido_paterno, CatalogoAlumno.apellido_materno,
    )]
    matricula_exacta = campos[0] == (termino or _normalizar_busqueda(matricula))
    prioridad = case((matricula_exacta, 0), else_=1)
    if len(termino) >= 2:
        for palabra in termino.split():
            consulta = consulta.filter(or_(*(campo.contains(palabra, autoescape=True) for campo in campos)))
        espacio = literal(" ")
        nombre_completo = func.trim(campos[1] + espacio + campos[2] + espacio + campos[3])
        nombre_invertido = func.trim(campos[2] + espacio + campos[3] + espacio + campos[1])
        inicio_palabra = or_(*((espacio + campo).contains(" " + termino.split()[0], autoescape=True) for campo in campos[1:]))
        prioridad = case((matricula_exacta, 0), (or_(nombre_completo == termino, nombre_invertido == termino), 1),
                         (inicio_palabra, 2), else_=3)
    elif termino or matricula.strip():
        consulta = consulta.filter(matricula_exacta)
    else:
        return []
    alumnos = consulta.order_by(
        prioridad, CatalogoAlumno.activo.desc().nulls_last(), CatalogoAlumno.apellido_paterno,
        CatalogoAlumno.apellido_materno, CatalogoAlumno.nombres, CatalogoAlumno.id.desc(),
    ).limit(25).all()
    return [_alumno(a) for a in alumnos]


@router.get("/{dep_id}/conceptos")
def conceptos(dep_id: int, exportacion: ConsultaExportable = Depends(),
              q: str = Query("", max_length=150), area: str | None = Query(None, pattern=r"^(sin-area|[1-9][0-9]{0,9})$"),
              estado: Literal["activo", "inactivo"] | None = None,
              db: Session = Depends(get_db), usuario: Usuario = Depends(get_current_user)):
    gestionar = _acceso(db, usuario, dep_id, gestionar=exportacion.solicitada)
    rows = db.query(ConceptoCobro).filter_by(departamento_id=dep_id).options(selectinload(ConceptoCobro.tarifas))
    if not gestionar:
        rows = rows.filter_by(activo=True)
    hoy = today_mx()
    nombres_areas = dict(db.query(Departamento.id, Departamento.nombre).all())
    result = []
    for c in rows.order_by(ConceptoCobro.nombre, ConceptoCobro.id):
        precio = _precio_vigente(c, hoy)
        if not gestionar and precio is None:
            continue
        fila = {"id": c.id, "nombre": c.nombre, "clave": c.clave, "categoria": c.categoria,
                "descripcion": c.descripcion, "importe_centavos": precio, "activo": c.activo,
                "origen_departamento_id": c.origen_departamento_id,
                "origen_departamento": nombres_areas.get(c.origen_departamento_id)}
        if gestionar:
            fila["tarifas"] = [{"id": t.id, "importe_centavos": t.importe_centavos, "inicio": t.inicio, "fin": t.fin}
                               for t in c.tarifas]
            fila["tarifa_anterior_centavos"] = c.importe_centavos or None
        result.append(fila)
    if not exportacion.solicitada:
        return result
    nombre_area = ("Sin asignar" if area == "sin-area" else nombres_areas.get(int(area), f"Área {area}")) if area else None
    doc = tabulador_operativo(result, hoy, q.strip(), area, nombre_area, estado)
    salida = _exportar_operacion(exportacion, "tabulador", doc, db, usuario, dep_id, gestionar,
                                version_consulta([hoy, result]))
    return salida if exportacion.formato else {"registros": result, "version_consulta": salida}


def _guardar_concepto(db: Session, concepto: ConceptoCobro, data: ConceptoIn):
    nombre = data.nombre.strip()
    if len(nombre) < 2:
        raise HTTPException(422, "Escribe el nombre del concepto")
    if concepto.id is not None and data.importe_centavos not in (None, concepto.importe_centavos):
        raise HTTPException(409, "Registra una nueva tarifa para cambiar el importe")
    concepto.nombre = nombre
    concepto.activo = data.activo
    for campo in ("clave", "categoria", "descripcion"):
        if campo in data.model_fields_set:
            valor = getattr(data, campo)
            setattr(concepto, campo, (valor.upper() if campo == "clave" else valor.strip()) if valor else None)
    if "origen_departamento_id" in data.model_fields_set:
        origen = db.get(Departamento, data.origen_departamento_id) if data.origen_departamento_id else None
        if data.origen_departamento_id and (not origen or not origen.activo) and data.origen_departamento_id != concepto.origen_departamento_id:
            raise HTTPException(422, "Selecciona un departamento de origen activo")
        concepto.origen_departamento_id = origen.id if origen else None
    db.add(concepto)
    if concepto.id is None:
        if data.importe_centavos is None:
            raise HTTPException(422, "Indica el importe de la tarifa")
        if data.inicio:
            concepto.importe_centavos = 0
            _agregar_tarifa(concepto, TarifaIn(importe_centavos=data.importe_centavos, inicio=data.inicio, fin=data.fin))
        else:
            concepto.importe_centavos = data.importe_centavos
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "La clave ya está registrada o la tarifa cambió durante la edición")
    return {"id": concepto.id}


@router.post("/{dep_id}/conceptos", status_code=201)
def crear_concepto(dep_id: int, data: ConceptoIn, db: Session = Depends(get_db),
                   usuario: Usuario = Depends(get_current_user)):
    _acceso(db, usuario, dep_id, gestionar=True)
    return _guardar_concepto(db, ConceptoCobro(departamento_id=dep_id), data)


@router.put("/{dep_id}/conceptos/{concepto_id}")
def actualizar_concepto(dep_id: int, concepto_id: int, data: ConceptoIn, db: Session = Depends(get_db),
                        usuario: Usuario = Depends(get_current_user)):
    _acceso(db, usuario, dep_id, gestionar=True)
    concepto = db.query(ConceptoCobro).filter_by(id=concepto_id, departamento_id=dep_id).with_for_update().first()
    if concepto is None:
        raise HTTPException(404, "Concepto no encontrado")
    return _guardar_concepto(db, concepto, data)


@router.post("/{dep_id}/conceptos/{concepto_id}/tarifas", status_code=201)
def crear_tarifa(dep_id: int, concepto_id: int, datos: TarifaIn, db: Session = Depends(get_db),
                 usuario: Usuario = Depends(get_current_user)):
    _acceso(db, usuario, dep_id, gestionar=True)
    concepto = db.query(ConceptoCobro).filter_by(id=concepto_id, departamento_id=dep_id).with_for_update().first()
    if concepto is None:
        raise HTTPException(404, "Concepto no encontrado")
    if datos.inicio < today_mx():
        raise HTTPException(422, "La nueva tarifa debe iniciar hoy o en una fecha posterior")
    nueva = _agregar_tarifa(concepto, datos)
    db.commit()
    return {"id": nueva.id}


def _pagos_visibles(db, usuario, dep_id):
    gestionar = _acceso(db, usuario, dep_id, consultar=True)
    filas = db.query(PagoServicio).filter_by(departamento_id=dep_id)
    if not gestionar:
        filas = filas.filter_by(cajero_id=usuario.id)
    return filas


@router.get("/{dep_id}/reportes")
def centro_reportes(
    dep_id: int, respuesta: Response,
    vista: Literal["resumen", "conceptos", "areas", "cortes", "cancelaciones", "beneficios"] = "resumen",
    rango: Literal["hoy", "semana", "mes", "cuatrimestre", "personalizado"] = "mes",
    desde: date | None = None, hasta: date | None = None,
    periodo: str | None = Query(None, min_length=1, max_length=20),
    concepto_id: int | None = Query(None, gt=0),
    area: str | None = Query(None, max_length=150), categoria: str | None = Query(None, max_length=100),
    medio: Literal["EFECTIVO", "TRANSFERENCIA", "TARJETA", "EXENTO"] | None = None,
    cajero: str | None = Query(None, max_length=200), titular: str | None = Query(None, max_length=200),
    formato: Literal["excel", "pdf"] | None = None,
    version: str | None = Query(None, pattern=r"^[0-9a-f]{64}$"),
    db: Session = Depends(get_db), usuario: Usuario = Depends(get_current_user),
):
    departamental = _acceso(db, usuario, dep_id, consultar=True)
    filtros = {"concepto_id": concepto_id, "area": area, "categoria": categoria,
               "medio": medio, "cajero": cajero, "periodo": periodo}
    if vista == "cortes" and (any(filtros.values()) or rango == "cuatrimestre"):
        raise HTTPException(422, "Los cortes se consultan por fecha de cierre y titular")
    if vista != "cortes" and titular:
        raise HTTPException(422, "El filtro titular corresponde al reporte de cortes")
    desde, hasta, inicio, fin = intervalo(rango, desde, hasta, periodo)
    if vista == "cortes":
        consulta = db.query(TurnoCaja).filter_by(departamento_id=dep_id)
        if not departamental:
            consulta = consulta.filter_by(cajero_id=usuario.id)
        datos = reporte_cortes(consulta, inicio, fin, titular, lambda t: _serializar_turno(db, t))
        notas = ["Cifras de los cortes confirmados. Los cortes sin resumen congelado muestran los campos conservados."]
    else:
        datos = operaciones_reporte(_pagos_visibles(db, usuario, dep_id), vista, inicio, fin,
                                    _importe_recibido, _existe_evento, filtros)
        notas = ["Recepciones por fecha de registro y devoluciones por fecha de ejecución. Una rectificación "
                 "por dinero no recibido corrige la fecha original y se documenta en la fecha del evento.",
                 "Las transferencias son ingresos registrados. Estos importes no representan un saldo bancario."]
        if vista in ("conceptos", "areas") or categoria:
            notas.append("El nombre y el área provienen del recibo. Clave y categoría históricas no se guardan; "
                         "la categoría actual permite consultar el catálogo como referencia.")
        if vista == "beneficios":
            notas.append("Tarifa y descuento del recibo. Las reaplicaciones se excluyen y el estado separa las canceladas.")
    filtros_documento = {"Fechas": f"{desde} a {hasta}" if desde else "Sin intervalo · filtrado por periodo del recibo"}
    if concepto_id:
        nombres = {op["nombre"] for op in datos["opciones"]["concepto_id"] if op["valor"] == concepto_id}
        filtros_documento["Concepto"] = ", ".join(sorted(nombres)) or str(concepto_id)
    filtros_documento.update({k: v for k, v in {
        "Periodo escolar del recibo": periodo, "Área responsable": area, "Categoría actual": categoria,
        "Medio": MEDIOS.get(medio, medio), "Usuario de cobro": cajero, "Titular": titular,
    }.items() if v})
    datos.update(titulo=TITULOS[vista], filtros=filtros_documento, notas=notas,
                 departamento=db.get(Departamento, dep_id).nombre,
                 alcance="Departamental" if departamental else "Individual")
    versionado = {k: v for k, v in datos.items() if k != "opciones"}
    datos["version"] = sha256(json.dumps(versionado, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
    datos.update(generado=now_mx().strftime("%d/%m/%Y %H:%M h (Ciudad de México)"), generador=usuario.nombre)
    respuesta.headers["Cache-Control"] = "private, no-store"
    if formato:
        if version is not None and version != datos["version"]:
            raise HTTPException(409, "Cambió el resultado del reporte. Vuelve a consultarlo antes de exportar.")
        return descargar_reporte("Cobranza_" + vista, datos, formato)
    return datos


def _facultad(db, usuario, dep_id, permiso):
    return usuario.rol == RolUsuario.SUPER_ADMIN or (
        usuario.rol == RolUsuario.ADMINISTRATIVO and usuario.departamento_id == dep_id
        and tiene_permiso_departamento(db, usuario, permiso, dep_id)
    )


def _facultades_pago(db, usuario, dep_id):
    return {
        "solicitar": _facultad(db, usuario, dep_id, PERM_COBRANZA_SOLICITAR),
        "autorizar": _facultad(db, usuario, dep_id, PERM_COBRANZA_AUTORIZAR),
        "devolver": _facultad(db, usuario, dep_id, PERM_COBRANZA_DEVOLVER),
    }


def _pago_visible(db, usuario, dep_id, pago_id):
    pago = _pagos_visibles(db, usuario, dep_id).filter_by(id=pago_id).first()
    if pago is None:
        raise HTTPException(404, "Recibo no encontrado")
    return pago


def _eventos_pago(db, pago):
    return db.query(EventoCobranza).filter_by(pago_id=pago.id).order_by(EventoCobranza.id).all()


def _existe_evento(tipo, hasta=None):
    consulta = EventoCobranza.__table__.select().where(
        EventoCobranza.pago_id == PagoServicio.id, EventoCobranza.tipo == tipo,
    )
    if hasta is not None:
        consulta = consulta.where(EventoCobranza.fecha <= hasta)
    return consulta.correlate(PagoServicio.__table__).exists()


def _recepcion_rectificada(medio, hasta=None):
    incidencia = "EFECTIVO_NO_RECIBIDO" if medio == "EFECTIVO" else "BANCO_NO_RECIBIDO"
    return or_(
        _existe_evento("RECTIFICACION", hasta),
        (PagoServicio.estado == "CANCELADO") & _existe_evento("AUTORIZACION", hasta)
        & _existe_evento(incidencia, hasta),
    )


def _importe_recibido(medio, hasta=None):
    return case((
        (PagoServicio.medio == medio) & PagoServicio.reaplicado.is_(False) & ~_recepcion_rectificada(medio, hasta),
        PagoServicio.importe_centavos,
    ), else_=0)


def _suma(columna):
    return func.coalesce(func.sum(columna), 0)


def _ingresos_historial(db, filas):
    recibido = [_importe_recibido(medio) for medio in ("EFECTIVO", "TRANSFERENCIA", "TARJETA")]
    efectivo, transferencias, tarjeta, numero_efectivo, numero_transferencias, reaplicados = filas.with_entities(
        *[_suma(importe) for importe in recibido],
        func.count(case((recibido[0] > 0, 1))),
        func.count(case((recibido[1] > 0, 1))),
        _suma(case((PagoServicio.reaplicado.is_(True), PagoServicio.importe_centavos), else_=0)),
    ).one()
    # Los filtros seleccionan folios por emisión. Sus devoluciones se leen a la fecha de consulta.
    devuelto_efectivo, devuelto_banco, devoluciones_ejecutadas = db.query(
        _suma(case((EventoCobranza.tipo == "DEVOLUCION", EventoCobranza.importe_centavos), else_=0)),
        _suma(case((EventoCobranza.tipo == "DEVOLUCION_BANCARIA", EventoCobranza.importe_centavos), else_=0)),
        func.count(EventoCobranza.id),
    ).filter(
        EventoCobranza.tipo.in_(("DEVOLUCION", "DEVOLUCION_BANCARIA")),
        EventoCobranza.pago_id.in_(filas.with_entities(PagoServicio.id).statement),
    ).one()
    bruto = efectivo + transferencias + tarjeta
    devuelto = devuelto_efectivo + devuelto_banco
    return {
        "efectivo_centavos": efectivo, "transferencias_centavos": transferencias, "tarjeta_centavos": tarjeta,
        "operaciones_efectivo": numero_efectivo, "operaciones_transferencia": numero_transferencias,
        "bruto_centavos": bruto, "devuelto_centavos": devuelto, "neto_centavos": bruto - devuelto,
        "devuelto_efectivo_centavos": devuelto_efectivo, "devuelto_transferencias_centavos": devuelto_banco,
        "reaplicados_centavos": reaplicados, "devoluciones_ejecutadas": devoluciones_ejecutadas,
    }


def _importe_devolucion(db, pago):
    eventos = _eventos_pago(db, pago)
    if any(e.tipo in ("EFECTIVO_NO_RECIBIDO", "BANCO_NO_RECIBIDO", "RECTIFICACION") for e in eventos):
        raise HTTPException(409, "No se registró recepción de dinero para este recibo")
    autorizado = next((e for e in eventos if e.tipo == "AJUSTE_AUTORIZADO"), None)
    if autorizado:
        if not autorizado.importe_centavos:
            raise HTTPException(409, "Finanzas resolvió esta operación sin devolución")
        return autorizado.importe_centavos
    if any(e.tipo == "DINERO_RECIBIDO" for e in eventos):
        raise HTTPException(409, "Finanzas debe autorizar el importe de la devolución")
    if any(e.tipo.startswith("SOL_") or e.tipo in ("SALDO_APLICADO", "REAPLICACION_AUTORIZADA") for e in eventos):
        raise HTTPException(409, "Finanzas debe autorizar el importe de la devolución")
    return pago.importe_centavos


def _saldo_financiero(pago, eventos):
    por_tipo = {e.tipo: e for e in eventos}
    soportado = pago.estado == "CANCELADO" and pago.medio in ("EFECTIVO", "TRANSFERENCIA")
    rectificado = any(t in por_tipo for t in ("RECTIFICACION", "EFECTIVO_NO_RECIBIDO", "BANCO_NO_RECIBIDO"))
    fondos = pago.importe_centavos if soportado and not rectificado else 0
    def importe(tipo):
        return (por_tipo[tipo].importe_centavos or 0) if tipo in por_tipo else 0
    devuelto = importe("DEVOLUCION") + importe("DEVOLUCION_BANCARIA")
    aplicado = importe("SALDO_APLICADO")
    pendiente = max(0, fondos - devuelto - aplicado)
    reservado_devolucion = 0 if devuelto else importe("AJUSTE_AUTORIZADO")
    reservado_reaplicacion = 0 if aplicado else importe("REAPLICACION_AUTORIZADA")
    return {
        "pendiente_centavos": pendiente,
        "disponible_centavos": max(0, pendiente - reservado_devolucion - reservado_reaplicacion),
        "autorizado_reaplicar_centavos": reservado_reaplicacion,
        "autorizado_devolver_centavos": reservado_devolucion,
        "devuelto_centavos": devuelto, "aplicado_centavos": aplicado, "rectificado": rectificado,
    }


def _detalle_operacion(db, pago, usuario):
    eventos = _eventos_pago(db, pago)
    tipos = {e.tipo for e in eventos}
    finanzas = _saldo_financiero(pago, eventos)
    finanzas["solicitudes"] = [{"tipo": e.tipo.removeprefix("SOL_"), "importe_centavos": e.importe_centavos,
                                "puede_autorizar": e.usuario_id != usuario.id and
                                _facultad(db, usuario, pago.departamento_id, PERM_COBRANZA_AUTORIZAR)}
                               for e in eventos if e.tipo in (
        "SOL_RECTIFICACION", "SOL_DEVOLUCION", "SOL_REAPLICACION",
    ) and {"SOL_RECTIFICACION": "RECTIFICACION", "SOL_DEVOLUCION": "AJUSTE_AUTORIZADO",
           "SOL_REAPLICACION": "REAPLICACION_AUTORIZADA"}[e.tipo] not in tipos]
    confirmacion = ("SI" if "DINERO_RECIBIDO" in tipos else "NO" if
                    tipos & {"EFECTIVO_NO_RECIBIDO", "BANCO_NO_RECIBIDO"} else None)
    reemplazado_por = db.query(PagoServicio.id).filter_by(reemplaza_id=pago.id).scalar()
    tratamientos = []
    disponible = finanzas["disponible_centavos"]
    if disponible:
        if disponible == pago.importe_centavos and not tipos & {"SOL_RECTIFICACION", "RECTIFICACION"}:
            tratamientos.append("RECTIFICACION")
        if not tipos & {"SOL_DEVOLUCION", "AJUSTE_AUTORIZADO", "DEVOLUCION", "DEVOLUCION_BANCARIA"}:
            tratamientos.append("DEVOLUCION")
        if confirmacion == "SI" and pago.alumno_id and not reemplazado_por and not tipos & {
            "SOL_REAPLICACION", "REAPLICACION_AUTORIZADA",
        }:
            tratamientos.append("REAPLICACION")
    finanzas["tratamientos_disponibles"] = tratamientos
    autorizacion = next((e for e in eventos if e.tipo == "AJUSTE_AUTORIZADO"), None)
    solicitud = next((e for e in eventos if e.tipo == "SOLICITUD"), None)
    propia = bool(solicitud and solicitud.usuario_id == usuario.id)
    devolucion_autorizada = autorizacion.importe_centavos if autorizacion else (
        pago.importe_centavos if confirmacion is None else None)
    efectivo = "NO_APLICA" if pago.medio != "EFECTIVO" or not pago.importe_centavos else "SIN_DEVOLUCION"
    if any(e.tipo == "DEVOLUCION" for e in eventos):
        efectivo = "DEVUELTO"
    elif any(e.tipo in ("EFECTIVO_NO_RECIBIDO", "RECTIFICACION") for e in eventos):
        efectivo = "NO_RECIBIDO"
    elif pago.estado == "CANCELADO" and efectivo == "SIN_DEVOLUCION":
        efectivo = "SIN_DEVOLUCION" if devolucion_autorizada == 0 else "PENDIENTE"
    return {
        **_recibo(pago), "situacion_efectivo": efectivo, "dinero_recibido": confirmacion,
        "estado_solicitud": ("RECHAZADA" if "RECHAZO" in tipos else "AUTORIZADA" if pago.estado == "CANCELADO"
                             else "PENDIENTE" if "SOLICITUD" in tipos else None),
        "devolucion_autorizada_centavos": devolucion_autorizada,
        "finanzas": finanzas, "alumno_id": pago.alumno_id,
        "puede_solicitar_resolucion": _facultad(db, usuario, pago.departamento_id, PERM_COBRANZA_SOLICITAR),
        "solicitud_propia": propia,
        "puede_autorizar_en_caja": bool(propia and pago.estado == "CANCELACION_PENDIENTE" and
                                        _responsable_autorizador(db, pago.departamento_id, usuario.id)),
        "puede_resolver": bool(solicitud and solicitud.usuario_id != usuario.id and
                              _facultad(db, usuario, pago.departamento_id, PERM_COBRANZA_AUTORIZAR)),
        "situacion_bancaria": (
            "DEVUELTO" if "DEVOLUCION_BANCARIA" in tipos else "NO_RECIBIDO" if confirmacion == "NO" or finanzas["rectificado"]
            else "SIN_DEVOLUCION" if devolucion_autorizada == 0 else "PENDIENTE"
        ) if pago.medio == "TRANSFERENCIA" and pago.estado == "CANCELADO" else None,
        "reemplazado_por": reemplazado_por,
        "eventos": [{campo: getattr(e, campo) for campo in
                     ("id", "tipo", "motivo", "nota", "usuario", "turno_id", "importe_centavos", "referencia_bancaria")}
                    | {"fecha": _fecha_utc(e.fecha)} for e in eventos],
    }


class EventoPagoIn(BaseModel):
    nota: str = Field(max_length=500)
    motivo: Literal["CONCEPTO_INCORRECTO", "ALUMNO_INCORRECTO", "DUPLICADO", "IMPORTE_INCORRECTO",
                    "DESCUENTO_INCORRECTO", "METODO_INCORRECTO", "SERVICIO_NO_REALIZADO", "OTRO"] | None = None
    referencia_bancaria: str | None = Field(default=None, max_length=120)
    efectivo_no_recibido: bool = Field(default=False, strict=True)
    dinero_recibido: bool | None = Field(default=None, strict=True)
    importe_centavos: int | None = Field(default=None, ge=0, le=MAX_CENTAVOS, strict=True)


class ResolucionFinancieraIn(BaseModel):
    tipo: Literal["RECTIFICACION", "DEVOLUCION", "REAPLICACION"]
    nota: str = Field(min_length=1, max_length=500)
    importe_centavos: int | None = Field(default=None, gt=0, le=MAX_CENTAVOS, strict=True)


@router.post("/{dep_id}/pagos/{pago_id}/resolucion-financiera/{etapa}")
def resolver_situacion_financiera(dep_id: int, pago_id: int, etapa: Literal["solicitar", "autorizar"],
                                data: ResolucionFinancieraIn, db: Session = Depends(get_db),
                                usuario: Usuario = Depends(get_current_user)):
    db.query(Departamento).filter_by(id=dep_id).with_for_update().first()
    permiso = PERM_COBRANZA_SOLICITAR if etapa == "solicitar" else PERM_COBRANZA_AUTORIZAR
    if not _facultad(db, usuario, dep_id, permiso):
        raise HTTPException(403, "No tienes permiso para esta resolución")
    candidato = _solicitudes_visibles(db, usuario, dep_id).filter(PagoServicio.id == pago_id).first()
    pago = candidato[0] if candidato else _pago_visible(db, usuario, dep_id, pago_id)
    eventos = _eventos_pago(db, pago)
    por_tipo = {e.tipo: e for e in eventos}
    saldo = _saldo_financiero(pago, eventos)
    tipo_solicitud = "SOL_" + data.tipo
    resultado = {"RECTIFICACION": "RECTIFICACION", "DEVOLUCION": "AJUSTE_AUTORIZADO",
                 "REAPLICACION": "REAPLICACION_AUTORIZADA"}[data.tipo]
    if not saldo["pendiente_centavos"] or resultado in por_tipo:
        raise HTTPException(409, "El recibo no admite esta resolución")
    if data.tipo == "DEVOLUCION" and saldo["devuelto_centavos"]:
        raise HTTPException(409, "Este folio ya tiene una devolución ejecutada")
    solicitud = por_tipo.get(tipo_solicitud)
    if etapa == "solicitar" and solicitud:
        raise HTTPException(409, "Ya existe una solicitud de este tipo")
    if etapa == "autorizar" and (not solicitud or solicitud.usuario_id == usuario.id):
        raise HTTPException(403, "Otra persona autorizada debe resolver esta solicitud")
    importe = solicitud.importe_centavos if etapa == "autorizar" else data.importe_centavos
    if data.tipo == "RECTIFICACION":
        if saldo["disponible_centavos"] != pago.importe_centavos or saldo["pendiente_centavos"] != pago.importe_centavos:
            raise HTTPException(409, "Hay fondos autorizados o aplicados que impiden rectificar la recepción")
        importe = 0
    elif not importe or importe > saldo["disponible_centavos"]:
        raise HTTPException(422, "El importe debe ser positivo y no superar el saldo disponible")
    elif data.tipo == "REAPLICACION":
        if "DINERO_RECIBIDO" not in por_tipo:
            raise HTTPException(409, "La reaplicación requiere una recepción de dinero confirmada")
        if not pago.alumno_id:
            raise HTTPException(409, "La reaplicación requiere un estudiante vinculado")
        if db.query(PagoServicio.id).filter_by(reemplaza_id=pago.id).first():
            raise HTTPException(409, "Este folio ya tiene un recibo corregido vinculado")
    nota = data.nota.strip()
    if not nota:
        raise HTTPException(422, "Escribe una justificación")
    db.add(EventoCobranza(pago_id=pago.id, tipo=tipo_solicitud if etapa == "solicitar" else resultado,
                         nota=nota, importe_centavos=importe, usuario_id=usuario.id, usuario=usuario.nombre,
                         fecha=datetime.now(timezone.utc)))
    db.commit()
    return _detalle_operacion(db, pago, usuario)


def _solicitudes_visibles(db, usuario, dep_id):
    _acceso(db, usuario, dep_id, consultar=True, revisar=True)
    autoriza = _facultad(db, usuario, dep_id, PERM_COBRANZA_AUTORIZAR)
    filas = db.query(PagoServicio, EventoCobranza).join(
        EventoCobranza, (EventoCobranza.pago_id == PagoServicio.id) & (EventoCobranza.tipo == "SOLICITUD"),
    ).filter(PagoServicio.departamento_id == dep_id)
    return filas if autoriza else filas.filter(EventoCobranza.usuario_id == usuario.id)


@router.get("/{dep_id}/cancelaciones")
def cancelaciones(dep_id: int, antes: int | None = Query(default=None, gt=0),
                  estado: Literal["PENDIENTE", "AUTORIZADA", "RECHAZADA"] = "PENDIENTE",
                  exportacion: ConsultaExportable = Depends(),
                  db: Session = Depends(get_db), usuario: Usuario = Depends(get_current_user)):
    filas = _solicitudes_visibles(db, usuario, dep_id)
    # La consulta principal incluye el evento de solicitud. La comprobación de rechazo usa otro alias.
    rechazo = EventoCobranza.__table__.alias()
    estados = {"PENDIENTE": PagoServicio.estado == "CANCELACION_PENDIENTE",
               "AUTORIZADA": PagoServicio.estado == "CANCELADO",
               "RECHAZADA": rechazo.select().where(rechazo.c.pago_id == PagoServicio.id, rechazo.c.tipo == "RECHAZO").exists()}
    totales = filas.with_entities(*(func.count(case((condicion, 1))) for condicion in estados.values())).one()
    filas = filas.filter(estados[estado]).order_by(EventoCobranza.id.desc())
    version = None
    if exportacion.solicitada:
        todos = filas.all()
        ids = filas.order_by(None).with_entities(PagoServicio.id).subquery()
        devoluciones = dict((pago, (efectivo, banco, fecha)) for pago, efectivo, banco, fecha in db.query(
            EventoCobranza.pago_id,
            _suma(case((EventoCobranza.tipo == "DEVOLUCION", EventoCobranza.importe_centavos), else_=0)),
            _suma(case((EventoCobranza.tipo == "DEVOLUCION_BANCARIA", EventoCobranza.importe_centavos), else_=0)),
            func.max(EventoCobranza.fecha),
        ).join(ids, ids.c.id == EventoCobranza.pago_id).filter(
            EventoCobranza.tipo.in_(("DEVOLUCION", "DEVOLUCION_BANCARIA")),
        ).group_by(EventoCobranza.pago_id))
        doc = bandeja_operativa(todos, devoluciones, estado)
        version = _exportar_operacion(exportacion, "cancelaciones", doc, db, usuario, dep_id,
                                     _facultad(db, usuario, dep_id, PERM_COBRANZA_AUTORIZAR))
        if exportacion.formato:
            return version
        resultados = [fila for fila in todos if antes is None or fila[1].id < antes][:31]
    else:
        if antes:
            filas = filas.filter(EventoCobranza.id < antes)
        resultados = filas.limit(31).all()
    return {"totales": dict(zip(estados, totales)), "facultades": _facultades_pago(db, usuario, dep_id),
            "version_consulta": version,
            "siguiente": resultados[29][1].id if len(resultados) > 30 else None,
            "solicitudes": [{**_recibo(pago), "motivo": solicitud.motivo, "solicitante": solicitud.usuario,
                             "solicitado_en": _fecha_utc(solicitud.fecha), "estado_solicitud": estado,
                             "puede_resolver": estado == "PENDIENTE" and solicitud.usuario_id != usuario.id}
                            for pago, solicitud in resultados[:30]]}


@router.get("/{dep_id}/pagos/{pago_id}/detalle")
def detalle_pago(dep_id: int, pago_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(get_current_user)):
    solicitud = _solicitudes_visibles(db, usuario, dep_id).filter(PagoServicio.id == pago_id).first()
    return _detalle_operacion(db, solicitud[0] if solicitud else _pago_visible(db, usuario, dep_id, pago_id), usuario)


def _responsable_autorizador(db, dep_id, solicitante_id):
    dep = db.get(Departamento, dep_id)
    if not dep or not dep.pin_cancelaciones_hash or not dep.responsable_id or dep.responsable_id == solicitante_id:
        return None
    responsable = db.get(Usuario, dep.responsable_id)
    if (responsable and responsable.activo and not responsable.debe_cambiar_password
            and _facultad(db, responsable, dep_id, PERM_COBRANZA_AUTORIZAR)):
        return responsable
    return None


def _registrar_autorizacion(db, pago, autorizador, nota, *, en_caja=False):
    pago.estado = "CANCELADO"
    db.add(EventoCobranza(pago_id=pago.id, tipo="AUTORIZACION", nota=nota, usuario_id=autorizador.id,
                         usuario=autorizador.nombre, fecha=datetime.now(timezone.utc),
                         motivo="AUTORIZACION_EN_CAJA" if en_caja else None))


class AutorizacionEnCajaIn(BaseModel):
    pin: SecretStr


class ConfigurarPinIn(BaseModel):
    contrasena: SecretStr
    pin: SecretStr


def _pin_valido(pin):
    return pin.isascii() and pin.isdigit() and 8 <= len(pin) <= 16


async def _leer_configuracion_pin(request: Request) -> ConfigurarPinIn:
    try:
        return ConfigurarPinIn.model_validate(await request.json())
    except (ValueError, ValidationError):
        raise HTTPException(422, "Completa los datos para configurar el PIN") from None


@router.put("/{dep_id}/pin-cancelaciones")
def configurar_pin_cancelaciones(dep_id: int, request: Request,
                                data: ConfigurarPinIn = Depends(_leer_configuracion_pin),
                                db: Session = Depends(get_db), usuario: Usuario = Depends(get_current_user)):
    _bloquear_caja(db, usuario, dep_id)
    dep = db.get(Departamento, dep_id)
    if dep.responsable_id != usuario.id or not _facultad(db, usuario, dep_id, PERM_COBRANZA_AUTORIZAR):
        raise HTTPException(403, "Solo la persona responsable autorizada puede configurar el PIN")
    pin = data.pin.get_secret_value()
    if not _pin_valido(pin):
        raise HTTPException(422, "El PIN debe tener entre 8 y 16 dígitos")
    contrasena = data.contrasena.get_secret_value()
    clave_limite = f"configurar-pin-cancelaciones:{usuario.id}"
    ensure_login_not_locked(request, clave_limite)
    if (not contrasena or len(contrasena.encode("utf-8")) > 72
            or not verificar_password(contrasena, usuario.password_hash)):
        register_login_failure(request, clave_limite)
        raise HTTPException(403, "La contraseña de SIGA es incorrecta")
    dep.pin_cancelaciones_hash = hashear_password(f"{usuario.id}:{pin}")
    db.commit()
    clear_login_failures(request, clave_limite)
    auditar(db, "CONFIGURAR_PIN_CANCELACIONES", Recurso.DEPARTAMENTO, usuario=usuario, recurso_id=dep_id)
    return {"pin_configurado": True}


async def _leer_autorizacion_en_caja(request: Request) -> AutorizacionEnCajaIn:
    try:
        return AutorizacionEnCajaIn.model_validate(await request.json())
    except (ValueError, ValidationError):
        raise HTTPException(422, "Completa los datos de autorización en caja") from None


@router.post("/{dep_id}/pagos/{pago_id}/autorizar-en-caja")
def autorizar_en_caja(dep_id: int, pago_id: int, request: Request,
                     data: AutorizacionEnCajaIn = Depends(_leer_autorizacion_en_caja),
                     db: Session = Depends(get_db), usuario: Usuario = Depends(get_current_user)):
    _bloquear_caja(db, usuario, dep_id)
    pago = _pago_visible(db, usuario, dep_id, pago_id)
    solicitud = db.query(EventoCobranza).filter_by(pago_id=pago.id, tipo="SOLICITUD").first()
    if not solicitud or solicitud.usuario_id != usuario.id:
        raise HTTPException(403, "La autorización en caja debe iniciarla quien presentó la solicitud")
    if pago.estado != "CANCELACION_PENDIENTE":
        raise HTTPException(409, "La solicitud ya fue resuelta")
    responsable = _responsable_autorizador(db, dep_id, usuario.id)
    if not responsable:
        raise HTTPException(403, "La persona responsable no está habilitada para autorizar esta solicitud en caja")
    pin = data.pin.get_secret_value()
    clave_limite = f"cancelacion-en-caja:{responsable.id}"
    ensure_login_not_locked(request, clave_limite)
    dep = db.get(Departamento, dep_id)
    if not _pin_valido(pin) or not verificar_password(f"{responsable.id}:{pin}", dep.pin_cancelaciones_hash):
        register_login_failure(request, clave_limite)
        raise HTTPException(403, "El PIN de autorización es incorrecto")
    _registrar_autorizacion(db, pago, responsable, "Autorización en caja con el PIN personal. Motivo y justificación en la solicitud.", en_caja=True)
    db.commit()
    clear_login_failures(request, clave_limite)
    return _detalle_operacion(db, pago, usuario)


@router.post("/{dep_id}/pagos/{pago_id}/eventos/{accion}")
def registrar_evento_pago(dep_id: int, pago_id: int, accion: Literal["anotar", "solicitar", "autorizar", "rechazar", "autorizar_ajuste", "devolver", "devolver_banco"],
                         data: EventoPagoIn, db: Session = Depends(get_db), usuario: Usuario = Depends(get_current_user)):
    db.query(Departamento).filter_by(id=dep_id).with_for_update().first()
    revision = accion in ("autorizar", "rechazar", "autorizar_ajuste")
    solicitud_visible = _solicitudes_visibles(db, usuario, dep_id).filter(PagoServicio.id == pago_id).first() if revision else None
    pago = solicitud_visible[0] if solicitud_visible else _pago_visible(db, usuario, dep_id, pago_id)
    nota = data.nota.strip()
    if not nota:
        raise HTTPException(422, "Escribe una justificación u observación")
    if data.efectivo_no_recibido and (accion != "solicitar" or pago.medio != "EFECTIVO"):
        raise HTTPException(422, "La incidencia de efectivo solo aplica a una solicitud sobre un pago en efectivo")
    tipo = {"anotar": "ANOTACION", "solicitar": "SOLICITUD", "autorizar": "AUTORIZACION",
            "rechazar": "RECHAZO", "autorizar_ajuste": "AJUSTE_AUTORIZADO",
            "devolver": "DEVOLUCION", "devolver_banco": "DEVOLUCION_BANCARIA"}[accion]
    motivo = data.motivo if accion == "solicitar" else None
    if accion == "anotar":
        _acceso(db, usuario, dep_id)
    elif not _facultades_pago(db, usuario, dep_id)["autorizar" if revision else "devolver" if accion == "devolver_banco" else accion]:
        raise HTTPException(403, "No tienes permiso para realizar esta acción")
    turno_id = importe = referencia_bancaria = None
    if accion == "solicitar":
        if pago.estado != "REGISTRADO" or db.query(EventoCobranza.id).filter_by(pago_id=pago.id, tipo="SOLICITUD").first():
            raise HTTPException(409, "Este pago ya tiene una cancelación solicitada")
        if not data.motivo:
            raise HTTPException(422, "Selecciona el motivo de cancelación")
        recibido = False if data.efectivo_no_recibido else data.dinero_recibido
        solicita_confirmacion = pago.medio in ("EFECTIVO", "TRANSFERENCIA", "TARJETA") and pago.importe_centavos > 0
        if solicita_confirmacion and recibido is None:
            raise HTTPException(422, "Indica si el dinero fue recibido")
        pago.estado = "CANCELACION_PENDIENTE"
        if solicita_confirmacion:
            registro = "DINERO_RECIBIDO" if recibido else "EFECTIVO_NO_RECIBIDO" if pago.medio == "EFECTIVO" else "BANCO_NO_RECIBIDO"
            db.add(EventoCobranza(pago_id=pago.id, tipo=registro,
                                 nota="Incidencia declarada en la solicitud de cancelación.",
                                 usuario_id=usuario.id, usuario=usuario.nombre, fecha=datetime.now(timezone.utc)))
    elif revision:
        estado_requerido = "CANCELADO" if accion == "autorizar_ajuste" else "CANCELACION_PENDIENTE"
        if pago.estado != estado_requerido:
            raise HTTPException(409, "El pago no tiene una cancelación pendiente")
        solicitud = db.query(EventoCobranza).filter_by(pago_id=pago.id, tipo="SOLICITUD").one()
        if solicitud.usuario_id == usuario.id:
            raise HTTPException(403, "Otra persona autorizada debe aprobar esta cancelación")
        if accion == "autorizar_ajuste":
            tipos = {evento.tipo for evento in _eventos_pago(db, pago)}
            if tipos & {"SOL_RECTIFICACION", "SOL_DEVOLUCION", "SOL_REAPLICACION", "RECTIFICACION", "REAPLICACION_AUTORIZADA", "SALDO_APLICADO"}:
                raise HTTPException(409, "Resuelve el tratamiento desde la solicitud financiera")
            if pago.medio not in ("EFECTIVO", "TRANSFERENCIA") or tipos & {
                "EFECTIVO_NO_RECIBIDO", "BANCO_NO_RECIBIDO", "AJUSTE_AUTORIZADO", "DEVOLUCION", "DEVOLUCION_BANCARIA",
            }:
                raise HTTPException(409, "Esta operación no admite una nueva autorización de devolución")
            if data.importe_centavos is None or data.importe_centavos > pago.importe_centavos:
                raise HTTPException(422, "Indica un importe de devolución hasta el total del recibo")
            importe = data.importe_centavos
        elif accion == "autorizar":
            _registrar_autorizacion(db, pago, usuario, nota)
            db.commit()
            return _detalle_operacion(db, pago, usuario)
        else:
            pago.estado = "REGISTRADO"
    elif accion == "devolver":
        if pago.estado != "CANCELADO" or pago.medio != "EFECTIVO" or not pago.importe_centavos:
            raise HTTPException(409, "Este pago no admite devolución de efectivo")
        if db.query(EventoCobranza.id).filter_by(pago_id=pago.id, tipo="EFECTIVO_NO_RECIBIDO").first():
            raise HTTPException(409, "El efectivo no fue recibido. Revisa la incidencia con Finanzas.")
        if db.query(EventoCobranza.id).filter_by(pago_id=pago.id, tipo="DEVOLUCION").first():
            raise HTTPException(409, "La devolución ya fue registrada")
        turno = _turno_abierto(db, dep_id)
        if not turno or turno.cajero_id != usuario.id:
            raise HTTPException(409, "Abre tu turno de caja para registrar la devolución")
        importe = _importe_devolucion(db, pago)
        if _serializar_turno(db, turno)["esperado_centavos"] < importe:
            raise HTTPException(409, "El efectivo esperado de tu turno es insuficiente para la devolución")
        turno_id = turno.id
        if turno_id != pago.turno_id:
            motivo = "REGULARIZACION"
    elif accion == "devolver_banco":
        if pago.estado != "CANCELADO" or pago.medio != "TRANSFERENCIA" or not pago.importe_centavos:
            raise HTTPException(409, "Este pago no admite devolución bancaria")
        if db.query(EventoCobranza.id).filter_by(pago_id=pago.id, tipo=tipo).first():
            raise HTTPException(409, "La devolución bancaria ya fue registrada")
        referencia_bancaria = (data.referencia_bancaria or "").strip()
        if not _normalizar_referencia_bancaria(referencia_bancaria):
            raise HTTPException(422, "Captura la referencia de la devolución bancaria realizada")
        importe = _importe_devolucion(db, pago)
    db.add(EventoCobranza(pago_id=pago.id, tipo=tipo, motivo=motivo, referencia_bancaria=referencia_bancaria,
                         nota=nota, usuario_id=usuario.id, usuario=usuario.nombre, fecha=datetime.now(timezone.utc),
                         turno_id=turno_id, importe_centavos=importe))
    db.commit()
    return _detalle_operacion(db, pago, usuario)


@router.get("/{dep_id}/pagos")
def historial(dep_id: int, antes: int | None = Query(default=None, gt=0),
              q: str = Query(default="", max_length=120), desde: date | None = None, hasta: date | None = None,
              rango: Literal["hoy", "semana", "mes"] | None = None,
              periodo: str | None = Query(default=None, max_length=20),
              medio: Literal["EFECTIVO", "TRANSFERENCIA", "EXENTO", "TARJETA"] | None = None,
              concepto_id: int | None = Query(default=None, gt=0),
              estado: Literal["REGISTRADO", "CANCELACION_PENDIENTE", "CANCELADO"] | None = None,
              cajero: str | None = Query(default=None, max_length=200),
              cajero_id: int | None = Query(default=None, gt=0),
              beneficio: str | None = Query(default=None, max_length=200),
              turno: int | None = Query(default=None, ge=0),
              pagina: int = Query(default=1, ge=1),
              por_pagina: int | None = None,
              exportacion: ConsultaExportable = Depends(),
              db: Session = Depends(get_db), usuario: Usuario = Depends(get_current_user)):
    filas = _pagos_visibles(db, usuario, dep_id)
    if por_pagina is not None and por_pagina not in (10, 25, 50):
        raise HTTPException(422, "Selecciona 10, 25 o 50 recibos por página")
    conceptos = db.query(ConceptoCobro.id, ConceptoCobro.nombre).filter(
        ConceptoCobro.departamento_id == dep_id,
        or_(ConceptoCobro.activo.is_(True), ConceptoCobro.id.in_(filas.with_entities(PagoServicio.concepto_id).statement)),
    ).order_by(ConceptoCobro.nombre, ConceptoCobro.id).all()
    nombre_beneficio = PagoServicio.beneficio["nombre"].as_string()
    opciones = {
        "cajeros": [{"id": id_, "nombre": nombre} for id_, nombre in filas.with_entities(
            PagoServicio.cajero_id, func.max(PagoServicio.cajero)).group_by(
                PagoServicio.cajero_id, case((PagoServicio.cajero_id.is_(None), PagoServicio.cajero)),
            ).order_by(func.max(PagoServicio.cajero), PagoServicio.cajero_id)],
        "beneficios": [nombre for nombre, in filas.with_entities(nombre_beneficio).filter(
            nombre_beneficio.isnot(None)).distinct().order_by(nombre_beneficio)],
        "turnos": [id_ for id_, in filas.with_entities(PagoServicio.turno_id).filter(
            PagoServicio.turno_id.isnot(None)).distinct().order_by(PagoServicio.turno_id.desc())],
    } if por_pagina else {}
    if estado:
        filas = filas.filter(PagoServicio.estado == estado)
    if cajero_id:
        filas = filas.filter(PagoServicio.cajero_id == cajero_id)
    elif cajero:
        filas = filas.filter(PagoServicio.cajero_id.is_(None), PagoServicio.cajero == cajero)
    if beneficio:
        filas = filas.filter(nombre_beneficio == beneficio)
    if turno is not None:
        filas = filas.filter(PagoServicio.turno_id == (turno or None))
    if concepto_id:
        filas = filas.filter(PagoServicio.concepto_id == concepto_id)
    if medio:
        filas = filas.filter(PagoServicio.medio == medio)
    if periodo:
        filas = filas.filter(PagoServicio.periodo == periodo)
    if rango:
        hoy = today_mx()
        desde = {"hoy": hoy, "semana": hoy - timedelta(days=hoy.weekday()), "mes": hoy.replace(day=1)}[rango]
        hasta = hoy
    termino = q.strip()
    if termino:
        filtros = [PagoServicio.matricula.icontains(termino, autoescape=True),
                   PagoServicio.alumno.icontains(termino, autoescape=True)]
        folio = termino.upper().removeprefix("CJ-")
        if folio.isascii() and folio.isdigit() and len(folio) <= 10 and int(folio) <= 2_147_483_647:
            filtros.append(PagoServicio.id == int(folio))
        filtros.append(PagoServicio.folio == termino.upper())
        filas = filas.filter(or_(*filtros))
    if desde and hasta and desde > hasta:
        raise HTTPException(422, "La fecha inicial debe ser anterior o igual a la final")
    if desde:
        filas = filas.filter(PagoServicio.creado_en >= datetime.combine(desde, time.min, MEXICO_TZ).astimezone(timezone.utc))
    if hasta and hasta < date.max:
        limite = datetime.combine(hasta + timedelta(days=1), time.min, MEXICO_TZ).astimezone(timezone.utc)
        filas = filas.filter(PagoServicio.creado_en < limite)
    cancelado = PagoServicio.estado == "CANCELADO"
    vigente = PagoServicio.estado != "CANCELADO"
    devolucion_pendiente = cancelado & or_(
        (PagoServicio.medio == "EFECTIVO") & ~_existe_evento("DEVOLUCION") & ~_existe_evento("EFECTIVO_NO_RECIBIDO"),
        (PagoServicio.medio == "TRANSFERENCIA") & ~_existe_evento("DEVOLUCION_BANCARIA") & ~_existe_evento("BANCO_NO_RECIBIDO"),
    ) & ~_existe_evento("RECTIFICACION")
    importe_autorizado = db.query(EventoCobranza.importe_centavos).filter(
        EventoCobranza.pago_id == PagoServicio.id, EventoCobranza.tipo == "AJUSTE_AUTORIZADO",
    ).scalar_subquery()
    pendiente_autorizado = case((or_(_existe_evento("DINERO_RECIBIDO"), _existe_evento("SALDO_APLICADO"),
                                    _existe_evento("REAPLICACION_AUTORIZADA"), _existe_evento("SOL_DEVOLUCION"),
                                    _existe_evento("SOL_RECTIFICACION"), _existe_evento("SOL_REAPLICACION")), importe_autorizado),
                                else_=func.coalesce(importe_autorizado, PagoServicio.importe_centavos))
    def monto_si(condicion, columna=PagoServicio.importe_centavos):
        return func.coalesce(func.sum(case((condicion, columna), else_=0)), 0)

    exento = PagoServicio.medio == "EXENTO"
    descuento = PagoServicio.beneficio["descuento_centavos"].as_integer()
    ingresos = _ingresos_historial(db, filas)
    (total, cantidad, exenciones, descuentos, importe_vigente, importe_cancelado,
     numero_cancelado, pendiente, descuento_vigente, efectivo_vigente, transferencia_vigente,
     exenciones_vigentes, cantidad_efectivo, cantidad_transferencias) = filas.with_entities(
        func.coalesce(func.sum(PagoServicio.importe_centavos), 0), func.count(PagoServicio.id),
        func.count(case((exento, 1))), func.coalesce(func.sum(descuento), 0),
        monto_si(vigente & ~exento), monto_si(cancelado), func.count(case((cancelado, 1))),
        monto_si(devolucion_pendiente, pendiente_autorizado), monto_si(vigente, descuento),
        monto_si(vigente & (PagoServicio.medio == "EFECTIVO")),
        monto_si(vigente & (PagoServicio.medio == "TRANSFERENCIA")),
        func.count(case((vigente & exento, 1))),
        func.count(case((vigente & (PagoServicio.medio == "EFECTIVO"), 1))),
        func.count(case((vigente & (PagoServicio.medio == "TRANSFERENCIA"), 1))),
    ).one()
    cobrados = cantidad - exenciones
    promedio = (2 * total + cobrados) // (2 * cobrados) if cobrados else 0
    resumen = {"importe_centavos": total, "cantidad": cantidad, "promedio_centavos": promedio}
    documentales = indicadores_documentales(filas)
    documentales["rectificaciones"] = filas.with_entities(func.count(case((or_(
        (PagoServicio.medio == "EFECTIVO") & _recepcion_rectificada("EFECTIVO"),
        (PagoServicio.medio == "TRANSFERENCIA") & _recepcion_rectificada("TRANSFERENCIA"),
    ), 1)))).scalar()
    beneficios = {"exenciones": exenciones, "descuento_centavos": descuentos, "tarifa_centavos": total + descuentos}
    vigencia = {"ingresos_centavos": importe_vigente, "cancelados_centavos": importe_cancelado,
                "cancelaciones": numero_cancelado, "devoluciones_pendientes_centavos": pendiente,
                "descuentos_centavos": descuento_vigente, "efectivo_centavos": efectivo_vigente,
                "transferencias_centavos": transferencia_vigente, "exenciones": exenciones_vigentes,
                "operaciones_efectivo": cantidad_efectivo, "operaciones_transferencia": cantidad_transferencias,
                "operaciones": cantidad - numero_cancelado}
    departamental = _acceso(db, usuario, dep_id, consultar=True)
    version = None
    if exportacion.solicitada:
        nombres_conceptos = dict(conceptos)
        nombre_cajero = None
        if cajero_id:
            nombre_cajero = filas.with_entities(func.max(PagoServicio.cajero)).scalar() or f"Usuario {cajero_id}"
        filtros_doc = {"Desde": desde, "Hasta": hasta, "Periodo escolar": periodo,
                       "Método": MEDIOS.get(medio, medio), "Concepto": nombres_conceptos.get(concepto_id),
                       "Estado": estado, "Usuario": nombre_cajero or cajero, "Beneficio": beneficio,
                       "Caja vinculada": ("Sin turno" if turno == 0 else f"TC-{turno:06d}") if turno is not None else None,
                       "Búsqueda": "Término de búsqueda aplicado" if termino else None}
        todos = filas.order_by(PagoServicio.creado_en.desc(), PagoServicio.id.desc()).all()
        doc = historial_operativo(todos, filtros_doc, ingresos, resumen, documentales)
        version = _exportar_operacion(exportacion, "historial", doc, db, usuario, dep_id, departamental)
        if exportacion.formato:
            return version
    if por_pagina:
        paginas = max(1, (cantidad + por_pagina - 1) // por_pagina)
        pagina = min(pagina, paginas)
        inicio = (pagina - 1) * por_pagina
        pagos = todos[inicio:inicio + por_pagina] if exportacion.solicitada else filas.order_by(
            PagoServicio.creado_en.desc(), PagoServicio.id.desc()).offset(inicio).limit(por_pagina).all()
        siguiente = None
    else:
        if antes:
            filas = filas.filter(PagoServicio.id < antes)
        pagos = filas.order_by(PagoServicio.id.desc()).limit(31).all()
        siguiente = pagos[29].id if len(pagos) > 30 else None
        pagos = pagos[:30]
        paginas = 1
    return {
        "recibos": [_recibo(p) for p in pagos], "siguiente": siguiente,
        "pagina": pagina, "paginas": paginas, "opciones": opciones,
        "version_consulta": version,
        "documentales": documentales,
        "facultades": _facultades_pago(db, usuario, dep_id),
        "alcance_departamental": departamental,
        "conceptos": [{"id": id_, "nombre": nombre} for id_, nombre in conceptos],
        "resumen": resumen,
        "ingresos": ingresos,
        "beneficios": beneficios,
        "vigencia": vigencia,
    }


@router.get("/{dep_id}/operaciones/{operacion}")
def recuperar_pago(dep_id: int, operacion: UUID, respuesta: Response, db: Session = Depends(get_db),
                   usuario: Usuario = Depends(get_current_user)):
    _acceso(db, usuario, dep_id)
    pago = db.query(PagoServicio).filter_by(departamento_id=dep_id, cajero_id=usuario.id, operacion=str(operacion)).first()
    if not pago:
        raise HTTPException(404, "El cobro todavía no aparece registrado", headers={"Cache-Control": "no-store"})
    respuesta.headers["Cache-Control"] = "no-store"
    return _recibo(pago)


@router.get("/{dep_id}/pagos/{pago_id}/recibo.pdf", response_class=Response)
def descargar_recibo(dep_id: int, pago_id: int, db: Session = Depends(get_db),
                     usuario: Usuario = Depends(get_current_user),
                     formato: Literal["a4-horizontal", "media-carta", "a4-individual", "a4-doble", "a4-triple",
                                      "carta-triple"] = "a4-triple"):
    solicitud = _solicitudes_visibles(db, usuario, dep_id).filter(PagoServicio.id == pago_id).first()
    filas = db.query(PagoServicio).filter_by(departamento_id=dep_id) if solicitud else _pagos_visibles(db, usuario, dep_id)
    pago = filas.filter_by(id=pago_id).with_for_update().first()
    if not pago:
        raise HTTPException(404, "Recibo no encontrado")
    recibo = _recibo(pago)
    if pago.estado == "CANCELADO":
        eventos = {e.tipo: e for e in _eventos_pago(db, pago)}
        recibo["cancelacion"] = {
            "solicitante": eventos["SOLICITUD"].usuario if "SOLICITUD" in eventos else None,
            "motivo": eventos["SOLICITUD"].motivo if "SOLICITUD" in eventos else None,
            "autorizador": eventos["AUTORIZACION"].usuario if "AUTORIZACION" in eventos else None,
            "fecha": _fecha_utc(eventos["AUTORIZACION"].fecha) if "AUTORIZACION" in eventos else None,
        }
    recibo["reimpresion"] = bool(pago.codigo_verificacion)
    if not pago.codigo_verificacion:
        pago.codigo_verificacion = token_urlsafe(24)
    origen = os.getenv("FRONTEND_URL", "").strip().rstrip("/") or "https://siga-utecan.up.railway.app"
    recibo["verificacion_url"] = f"{origen}/verificar-recibo/{pago.codigo_verificacion}"
    recibo["departamento"] = db.get(Departamento, dep_id).nombre
    db.commit()
    return Response(
        generar_recibo_pdf(recibo, formato), media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="Recibo_{recibo["folio"]}.pdf"',
            "Cache-Control": "private, no-store",
        },
    )


@router.get("/verificar/{codigo}")
def verificar_recibo(respuesta: Response, codigo: str = Path(pattern=r"^[A-Za-z0-9_-]{32}$"),
                     db: Session = Depends(get_db)):
    pago = db.query(PagoServicio).filter_by(codigo_verificacion=codigo).first()
    if pago is None:
        raise HTTPException(404, "Recibo no encontrado", headers={"Cache-Control": "no-store"})
    respuesta.headers["Cache-Control"] = "no-store"
    recibo = _recibo(pago)
    return {
        "folio": recibo["folio"], "fecha": recibo["fecha"], "concepto": recibo["concepto"],
        "importe_centavos": recibo["importe_centavos"],
        "estado": {"CANCELADO": "Pago cancelado", "CANCELACION_PENDIENTE": "Cancelación pendiente"}.get(
            pago.estado, "Exención aplicada" if recibo["medio"] == "EXENTO" else "Pago registrado"),
        "importe_con_letra": importe_con_letra(recibo["importe_centavos"]),
        "medio": MEDIOS.get(recibo["medio"]),
    }


class AperturaIn(BaseModel):
    operacion: UUID
    fondo_centavos: int = Field(default=0, ge=0, le=MAX_CENTAVOS, strict=True)
    nota: str | None = Field(default=None, max_length=500)


class CierreIn(BaseModel):
    esperado_centavos: int = Field(strict=True)
    version_corte: str | None = Field(default=None, pattern=r"^[0-9a-f]{64}$")
    contado_centavos: int | None = Field(default=None, ge=0, le=MAX_ARQUEO_CENTAVOS, strict=True)
    denominaciones: dict[int, int] | None = Field(default=None, max_length=len(DENOMINACIONES))
    nota: str | None = Field(default=None, max_length=500)


def _requiere_turno():
    return os.getenv("COBRANZA_REQUIERE_TURNO", "").lower() in ("1", "true")


def _bloquear_caja(db, usuario, dep_id, *, operar=False):
    # Apertura, cobro y cierre comparten el candado de la caja principal.
    db.query(Departamento).filter_by(id=dep_id).populate_existing().with_for_update().first()
    if operar:
        rol_activo = usuario.rol
        actualizado = db.query(Usuario).filter_by(id=usuario.id).populate_existing().with_for_update().first()
        if not actualizado or not actualizado.activo:
            raise HTTPException(403, "La cuenta ya no está habilitada")
        actualizado._rol_principal = actualizado.rol
        if rol_activo not in roles_disponibles(actualizado):
            raise HTTPException(403, "La función ya no está habilitada")
        set_committed_value(actualizado, "rol", rol_activo)
        usuario = actualizado
    _acceso(db, usuario, dep_id, operar=operar)


def _turno_abierto(db, dep_id):
    return db.query(TurnoCaja).filter_by(departamento_id=dep_id, cerrado_en=None).first()


def _fecha_utc(valor):
    return valor.replace(tzinfo=timezone.utc) if valor and not valor.tzinfo else valor


def _serializar_turno(db, turno):
    if turno.corte_snapshot:
        snapshot = turno.corte_snapshot
        movimientos = snapshot.get("movimientos", {})
        resumen = {**snapshot["resumen"], "documentales": documentales_del_corte(snapshot)}
        for clave, lista in (("rectificaciones", "rectificaciones"), ("devoluciones_ejecutadas", "devoluciones")):
            if lista in movimientos:
                resumen.setdefault(clave, len(movimientos[lista]))
        return resumen
    if turno.cerrado_en:
        cobros, recibos = turno.cobros_corte_centavos, turno.recibos_corte
        transferencias = descuentos = exenciones = devoluciones = esperado = None
    else:
        cobros, recibos, transferencias, descuentos, exenciones = db.query(
            _suma(_importe_recibido("EFECTIVO")), func.count(PagoServicio.id),
            _suma(_importe_recibido("TRANSFERENCIA")),
            _suma(PagoServicio.beneficio["descuento_centavos"].as_integer()),
            func.count(case((PagoServicio.medio == "EXENTO", 1))),
        ).filter(PagoServicio.turno_id == turno.id).one()
        devoluciones = db.query(_suma(EventoCobranza.importe_centavos)).filter(
            EventoCobranza.turno_id == turno.id, EventoCobranza.tipo == "DEVOLUCION").scalar()
        esperado = turno.fondo_centavos + cobros - devoluciones
    return {
        "id": turno.id, "folio": f"TC-{turno.id:06d}", "cajero": turno.cajero,
        "abierto_en": _fecha_utc(turno.abierto_en), "cerrado_en": _fecha_utc(turno.cerrado_en),
        "fondo_centavos": turno.fondo_centavos, "cobros_centavos": cobros, "recibos": recibos,
        "devoluciones_centavos": devoluciones,
        "transferencias_centavos": transferencias, "descuentos_centavos": descuentos, "exenciones": exenciones,
        "ingresos_centavos": cobros + transferencias if transferencias is not None else None,
        "esperado_centavos": esperado, "contado_centavos": turno.contado_centavos,
        "diferencia_centavos": None,
        "nota_apertura": turno.nota_apertura, "nota_corte": turno.nota_corte,
        "denominaciones": turno.denominaciones,
        "historico_incompleto": bool(turno.cerrado_en),
    }


@router.get("/{dep_id}/caja")
def caja_actual(dep_id: int, respuesta: Response, db: Session = Depends(get_db), usuario: Usuario = Depends(get_current_user)):
    gestionar = _acceso(db, usuario, dep_id, consultar=True)
    activo = _turno_abierto(db, dep_id)
    propio = activo is not None and activo.cajero_id == usuario.id
    ultimo = None if propio else db.query(TurnoCaja).filter(
        TurnoCaja.departamento_id == dep_id, TurnoCaja.cajero_id == usuario.id, TurnoCaja.cerrado_en.isnot(None),
    ).order_by(TurnoCaja.id.desc()).first()
    respuesta.headers["Cache-Control"] = "no-store"
    return {
        "nombre": "Caja principal", "requiere_turno": _requiere_turno(), "ocupada": activo is not None and not propio,
        "turno": _serializar_turno(db, activo) if propio else None,
        "turno_departamental": _serializar_turno(db, activo) if activo and gestionar and not propio else None,
        "denominaciones": DENOMINACIONES,
        "ultimo_corte": _serializar_turno(db, ultimo) if ultimo else None,
    }


@router.get("/{dep_id}/caja/cortes")
def cortes_caja(dep_id: int, respuesta: Response, antes: int | None = Query(None, gt=0),
                desde: date | None = None, hasta: date | None = None,
                titular: str | None = Query(None, min_length=1, max_length=200),
                resultado: Literal["cuadrada", "faltante", "sobrante"] | None = None,
                exportacion: ConsultaExportable = Depends(),
                db: Session = Depends(get_db), usuario: Usuario = Depends(get_current_user)):
    gestionar = _acceso(db, usuario, dep_id, consultar=True)
    consulta = db.query(TurnoCaja).filter(TurnoCaja.departamento_id == dep_id, TurnoCaja.cerrado_en.isnot(None))
    if not gestionar:
        consulta = consulta.filter_by(cajero_id=usuario.id)
    if desde and hasta and desde > hasta:
        raise HTTPException(422, "La fecha inicial es posterior a la final")
    if desde:
        consulta = consulta.filter(TurnoCaja.cerrado_en >= datetime.combine(desde, time.min, MEXICO_TZ))
    if hasta and hasta < date.max:
        consulta = consulta.filter(TurnoCaja.cerrado_en < datetime.combine(hasta + timedelta(days=1), time.min, MEXICO_TZ))
    if titular:
        consulta = consulta.filter(func.lower(TurnoCaja.cajero).contains(titular.strip().lower(), autoescape=True))
    if resultado:
        diferencia = cast(TurnoCaja.corte_snapshot["resumen"]["diferencia_centavos"].as_string(), BigInteger)
        consulta = consulta.filter({"cuadrada": diferencia == 0, "faltante": diferencia < 0, "sobrante": diferencia > 0}[resultado])
    consulta = consulta.order_by(TurnoCaja.id.desc())
    respuesta.headers["Cache-Control"] = "no-store"
    version = None
    if exportacion.solicitada:
        completos = [_serializar_turno(db, turno) for turno in consulta]
        doc = cortes_operativos(completos, {"Cierre desde": desde, "Cierre hasta": hasta,
                                          "Titular": titular, "Resultado": resultado})
        version = _exportar_operacion(exportacion, "cortes", doc, db, usuario, dep_id, gestionar)
        if exportacion.formato:
            return version
        cortes = [corte for corte in completos if antes is None or corte["id"] < antes][:21]
    else:
        if antes:
            consulta = consulta.filter(TurnoCaja.id < antes)
        cortes = [_serializar_turno(db, turno) for turno in consulta.limit(21)]
    return {"cortes": cortes[:20], "siguiente": cortes[19]["id"] if len(cortes) > 20 else None,
            "version_consulta": version}


@router.post("/{dep_id}/caja/abrir")
def abrir_caja(dep_id: int, data: AperturaIn, db: Session = Depends(get_db), usuario: Usuario = Depends(get_current_user)):
    _bloquear_caja(db, usuario, dep_id, operar=True)
    nota = (data.nota or "").strip() or None
    anterior = db.query(TurnoCaja).filter_by(departamento_id=dep_id, operacion=str(data.operacion)).first()
    if anterior:
        if (anterior.cajero_id, anterior.fondo_centavos, anterior.nota_apertura) != (usuario.id, data.fondo_centavos, nota):
            raise HTTPException(409, "La referencia de apertura ya está en uso")
        return _serializar_turno(db, anterior)
    if data.fondo_centavos != 0:
        raise HTTPException(422, "Los turnos nuevos deben abrir con un fondo inicial de $0.00")
    if _turno_abierto(db, dep_id):
        raise HTTPException(409, "La caja principal ya tiene un turno abierto")
    turno = TurnoCaja(departamento_id=dep_id, cajero_id=usuario.id, cajero=usuario.nombre,
                       operacion=str(data.operacion), fondo_centavos=0,
                      nota_apertura=nota, abierto_en=datetime.now(timezone.utc))
    db.add(turno)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "La caja cambió. Actualiza su estado antes de volver a abrirla.")
    return _serializar_turno(db, turno)


def _obtener_turno(db, dep_id, turno_id, usuario, gestionar=False):
    turno = db.query(TurnoCaja).filter_by(id=turno_id, departamento_id=dep_id).first()
    if turno is None or (not gestionar and turno.cajero_id != usuario.id):
        raise HTTPException(404, "Turno no encontrado")
    return turno


@router.get("/{dep_id}/caja/{turno_id}/movimientos")
def movimientos_turno(dep_id: int, turno_id: int, respuesta: Response, antes: int | None = Query(None, gt=0),
                      al_cierre: bool = False,
                      exportacion: ConsultaExportable = Depends(),
                      db: Session = Depends(get_db), usuario: Usuario = Depends(get_current_user)):
    gestionar = _acceso(db, usuario, dep_id, consultar=True)
    turno = _obtener_turno(db, dep_id, turno_id, usuario, gestionar)
    respuesta.headers["Cache-Control"] = "no-store"
    congelados = al_cierre and turno.corte_snapshot
    version = None
    if congelados:
        movimientos = turno.corte_snapshot["movimientos"]
    else:
        consulta = db.query(PagoServicio).filter_by(departamento_id=dep_id, turno_id=turno_id).order_by(PagoServicio.id.desc())
        if not exportacion.solicitada:
            if antes:
                consulta = consulta.filter(PagoServicio.id < antes)
            consulta = consulta.limit(31)
        movimientos = _movimientos_corte(db, turno_id, [_recibo(pago) for pago in consulta])
    if exportacion.solicitada:
        doc = movimientos_operativos(_serializar_turno(db, turno), movimientos, bool(congelados))
        version = _exportar_operacion(exportacion, "movimientos", doc, db, usuario, dep_id, gestionar)
        if exportacion.formato:
            return version
    recibos = [p for p in movimientos["recibos"] if antes is None or p["id"] < antes][:31]
    return {**movimientos, "recibos": recibos[:30], "siguiente": recibos[29]["id"] if len(recibos) > 30 else None,
            "version_consulta": version}


def _movimientos_corte(db, turno_id, recibos):
    devoluciones = db.query(EventoCobranza).filter_by(turno_id=turno_id, tipo="DEVOLUCION").order_by(EventoCobranza.id).all()
    pagos_rectificados = or_(
        (PagoServicio.medio == "EFECTIVO") & _recepcion_rectificada("EFECTIVO"),
        (PagoServicio.medio == "TRANSFERENCIA") & _recepcion_rectificada("TRANSFERENCIA"),
    )
    rectificaciones = db.query(EventoCobranza, PagoServicio.importe_centavos, PagoServicio.medio).join(
        PagoServicio, PagoServicio.id == EventoCobranza.pago_id,
    ).filter(
        PagoServicio.turno_id == turno_id, pagos_rectificados,
        or_(
            EventoCobranza.tipo == "RECTIFICACION",
            (EventoCobranza.tipo == "AUTORIZACION") & ~_existe_evento("RECTIFICACION"),
        ),
    ).order_by(EventoCobranza.id).all()
    return {"recibos": recibos,
            "rectificaciones": [{"id": e.id, "folio": _recibo(db.get(PagoServicio, e.pago_id))["folio"], "fecha": _fecha_utc(e.fecha),
                                 "tipo": e.tipo, "medio": medio, "importe_centavos": importe, "usuario": e.usuario}
                                for e, importe, medio in rectificaciones],
            "devoluciones": [{"id": e.id, "folio": _recibo(db.get(PagoServicio, e.pago_id))["folio"], "fecha": _fecha_utc(e.fecha), "motivo": e.motivo,
                              "importe_centavos": e.importe_centavos, "usuario": e.usuario} for e in devoluciones]}


def _composicion_corte(db, turno):
    resumen = _serializar_turno(db, turno)
    consulta_pagos = db.query(PagoServicio).filter_by(turno_id=turno.id)
    pagos = consulta_pagos.order_by(PagoServicio.id.desc()).all()
    campos = ("id", "folio", "fecha", "concepto", "medio", "importe_centavos", "estado", "periodo")
    recibos = [{campo: recibo[campo] for campo in campos} for recibo in map(_recibo, pagos)]
    movimientos = _movimientos_corte(db, turno.id, recibos)
    periodos = {pago.periodo for pago in pagos if pago.periodo}
    resumen.update(
        departamento=db.get(Departamento, turno.departamento_id).nombre,
        documentales=indicadores_documentales(consulta_pagos),
        rectificaciones=len(movimientos["rectificaciones"]),
        devoluciones_ejecutadas=len(movimientos["devoluciones"]),
        periodo=next(iter(periodos)) if len(periodos) == 1 and all(p.periodo for p in pagos) else None,
        rectificaciones_efectivo_centavos=sum(e["importe_centavos"] for e in movimientos["rectificaciones"] if e["medio"] == "EFECTIVO"),
        cantidad_movimientos=sum(len(filas) for filas in movimientos.values()),
    )
    eventos = db.query(EventoCobranza.id).filter(or_(
        EventoCobranza.turno_id == turno.id,
        EventoCobranza.pago_id.in_(db.query(PagoServicio.id).filter_by(turno_id=turno.id)),
    )).order_by(EventoCobranza.id).all()
    composicion = jsonable_encoder({"resumen": resumen, "movimientos": movimientos,
                                   "eventos": [fila.id for fila in eventos]})
    version = sha256(json.dumps(composicion, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
    composicion["resumen"]["version_corte"] = version
    return composicion


@router.get("/{dep_id}/caja/{turno_id}/preparar-corte")
def preparar_corte(dep_id: int, turno_id: int, respuesta: Response, db: Session = Depends(get_db),
                   usuario: Usuario = Depends(get_current_user)):
    _bloquear_caja(db, usuario, dep_id, operar=True)
    turno = _obtener_turno(db, dep_id, turno_id, usuario)
    if turno.cerrado_en:
        raise HTTPException(409, "El turno ya tiene un corte registrado")
    respuesta.headers["Cache-Control"] = "no-store"
    resumen = _composicion_corte(db, turno)["resumen"]
    return {**resumen, "sin_respaldo_efectivo": sin_respaldo_efectivo(resumen), "preparado_en": datetime.now(timezone.utc)}


@router.get("/{dep_id}/caja/{turno_id}/corte.pdf")
def descargar_corte(dep_id: int, turno_id: int, db: Session = Depends(get_db),
                    usuario: Usuario = Depends(get_current_user)):
    gestionar = _acceso(db, usuario, dep_id, consultar=True)
    turno = _obtener_turno(db, dep_id, turno_id, usuario, gestionar)
    if not turno.cerrado_en:
        raise HTTPException(404, "El turno todavía no tiene un corte")
    resumen = _serializar_turno(db, turno)
    return Response(generar_corte_pdf(resumen), media_type="application/pdf", headers={
        "Content-Disposition": f'attachment; filename="Corte_{resumen["folio"]}.pdf"',
        "Cache-Control": "private, no-store",
    })


@router.post("/{dep_id}/caja/{turno_id}/cerrar")
def cerrar_caja(dep_id: int, turno_id: int, data: CierreIn,
               db: Session = Depends(get_db), usuario: Usuario = Depends(get_current_user)):
    _bloquear_caja(db, usuario, dep_id, operar=True)
    turno = _obtener_turno(db, dep_id, turno_id, usuario)
    denominaciones = None
    contado = data.contado_centavos
    if data.denominaciones is not None:
        if contado is not None or any(
            valor not in DENOMINACIONES or cantidad < 0 or cantidad > 100_000
            for valor, cantidad in data.denominaciones.items()
        ):
            raise HTTPException(422, "Revisa las denominaciones y cantidades del arqueo")
        denominaciones = {str(valor): cantidad for valor, cantidad in data.denominaciones.items() if cantidad}
        contado = sum(int(valor) * cantidad for valor, cantidad in denominaciones.items())
    if contado is None or contado > MAX_ARQUEO_CENTAVOS:
        raise HTTPException(422, "Captura un total contado válido")
    nota = (data.nota or "").strip() or None
    if turno.cerrado_en:
        resumen = _serializar_turno(db, turno)
        if (resumen.get("version_corte"), resumen["esperado_centavos"]) != (data.version_corte, data.esperado_centavos):
            raise HTTPException(409, "El turno ya tiene un corte registrado")
        if (contado, denominaciones, nota) != (turno.contado_centavos, turno.denominaciones, turno.nota_corte):
            raise HTTPException(409, "El turno ya tiene un corte registrado")
        return resumen
    composicion = _composicion_corte(db, turno)
    resumen = composicion["resumen"]
    if (resumen["version_corte"], resumen["esperado_centavos"]) != (data.version_corte, data.esperado_centavos):
        raise HTTPException(409, "Cambió el contenido del corte o falta su preparación. Actualiza y vuelve a confirmar.")
    if contado != data.esperado_centavos and not nota:
        raise HTTPException(422, "Anota la diferencia encontrada durante el arqueo")
    turno.cobros_corte_centavos = resumen["cobros_centavos"]
    turno.recibos_corte = resumen["recibos"]
    turno.contado_centavos = contado
    turno.nota_corte = nota
    turno.denominaciones = denominaciones
    turno.cerrado_en = datetime.now(timezone.utc)
    resumen.update(cerrado_en=turno.cerrado_en.isoformat(), contado_centavos=contado,
                   diferencia_centavos=contado - resumen["esperado_centavos"], nota_corte=nota, denominaciones=denominaciones)
    turno.corte_snapshot = composicion
    db.commit()
    return _serializar_turno(db, turno)


def _puede_aplicar(db, usuario, dep_id, variable):
    permiso = PERM_ESPECIAL if variable else PERM_BECA
    return tiene_permiso_departamento(db, usuario, permiso, dep_id)


def _beneficios_departamento(db, dep_id):
    return db.query(BeneficioCobro).filter_by(departamento_id=dep_id).options(selectinload(BeneficioCobro.conceptos))


def _datos_beneficio(beneficio):
    datos = {campo: getattr(beneficio, campo) for campo in (
        "id", "clave", "nombre", "puntos_base", "area_responsable", "requisitos", "inicio", "fin", "activo"
    )}
    datos["concepto_ids"] = sorted(c.id for c in beneficio.conceptos)
    return {**datos, "version": version_consulta(datos)}


@router.get("/{dep_id}/beneficios/modelos")
def modelos_beneficios(dep_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(get_current_user)):
    _acceso(db, usuario, dep_id, gestionar=True)
    return [
        {"clave": "BANDA-ESCOLTA", "nombre": "Banda de Guerra y Escolta", "puntos_base": 3000,
         "area_responsable": "Servicios Escolares"},
        {"clave": "PROMEDIO-95", "nombre": "Promedio superior a 9.5", "puntos_base": 5000,
         "area_responsable": "Servicios Escolares"},
        {"clave": "PROMEDIO-10", "nombre": "Promedio de 10", "puntos_base": 10000,
         "area_responsable": "Servicios Escolares"},
        {"clave": "AUTORIZACION", "nombre": "Autorización especial", "puntos_base": None,
         "area_responsable": "Rectoría"},
    ]


@router.get("/{dep_id}/beneficios")
def listar_beneficios(dep_id: int, administrar: bool = False, db: Session = Depends(get_db),
                       disponibilidad: bool = False,
                       exportacion: ConsultaExportable = Depends(),
                       usuario: Usuario = Depends(get_current_user)):
    _acceso(db, usuario, dep_id, gestionar=administrar)
    if exportacion.solicitada and not administrar:
        raise HTTPException(403, "La exportación del catálogo requiere acceso de gestión")
    consulta = _beneficios_departamento(db, dep_id)
    if not administrar:
        hoy = today_mx()
        consulta = consulta.filter(BeneficioCobro.activo.is_(True), BeneficioCobro.inicio <= hoy,
                                  or_(BeneficioCobro.fin.is_(None), BeneficioCobro.fin >= hoy))
    if administrar:
        todos = [_datos_beneficio(b) for b in consulta.order_by(BeneficioCobro.nombre, BeneficioCobro.id)]
        if not exportacion.solicitada:
            return todos
        nombres = dict(db.query(ConceptoCobro.id, ConceptoCobro.nombre).filter_by(departamento_id=dep_id))
        doc = beneficios_operativos(todos, nombres)
        salida = _exportar_operacion(exportacion, "beneficios", doc, db, usuario, dep_id, True)
        return salida if exportacion.formato else {"registros": todos, "version_consulta": salida}
    permisos = {variable: _puede_aplicar(db, usuario, dep_id, variable) for variable in (False, True)}
    vigentes = consulta.order_by(BeneficioCobro.nombre).all()
    beneficios = [_datos_beneficio(b) for b in vigentes if permisos[b.puntos_base is None]]
    if disponibilidad:
        return {
            "beneficios": beneficios,
            "conceptos_sin_permiso": sorted({c.id for b in vigentes if not permisos[b.puntos_base is None]
                                            for c in b.conceptos}),
            "puede_aplicar": any(permisos.values()),
        }
    return beneficios


def _beneficio_auditable(datos):
    return {clave: valor.isoformat() if isinstance(valor, date) else valor
            for clave, valor in datos.items()} if datos else None


def _validar_clave_beneficio(db, dep_id, beneficio, clave, conceptos):
    consulta = _beneficios_departamento(db, dep_id).filter(
        BeneficioCobro.clave == clave, BeneficioCobro.conceptos.any(ConceptoCobro.id.in_(conceptos)),
    )
    if beneficio.id is not None:
        consulta = consulta.filter(BeneficioCobro.id != beneficio.id)
    if consulta.first():
        raise HTTPException(409, "La clave ya está registrada en un concepto seleccionado")


def _guardar_beneficio(db, dep_id, data, usuario, beneficio_id=None):
    _bloquear_caja(db, usuario, dep_id)
    _acceso(db, usuario, dep_id, gestionar=True)
    if data.fin and data.fin < data.inicio:
        raise HTTPException(422, "La vigencia final debe ser igual o posterior a la inicial")
    ids = set(data.concepto_ids)
    conceptos = db.query(ConceptoCobro).filter(ConceptoCobro.departamento_id == dep_id, ConceptoCobro.id.in_(ids)).all()
    if len(conceptos) != len(ids):
        raise HTTPException(422, "Selecciona conceptos de este departamento")
    datos = data.model_dump(exclude={"concepto_ids", "version"})
    for campo in ("nombre", "area_responsable"):
        datos[campo] = datos[campo].strip()
        if not datos[campo]:
            raise HTTPException(422, "Captura el nombre y área responsable")
    datos["clave"] = data.clave.upper()
    beneficio = BeneficioCobro(departamento_id=dep_id) if beneficio_id is None else _beneficios_departamento(db, dep_id).filter(
        BeneficioCobro.id == beneficio_id).first()
    if beneficio is None:
        raise HTTPException(404, "Beneficio no encontrado")
    anterior = _datos_beneficio(beneficio) if beneficio_id else None
    if anterior and data.version != anterior["version"]:
        raise HTTPException(409, "El beneficio cambió. Vuelve a consultar antes de guardar.")
    _validar_clave_beneficio(db, dep_id, beneficio, datos["clave"], ids)
    for campo, valor in datos.items():
        setattr(beneficio, campo, valor)
    beneficio.conceptos = conceptos
    db.add(beneficio)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "La clave ya está registrada en el concepto")
    auditar(db, accion="CAMBIAR_BENEFICIO_COBRANZA", recurso=Recurso.DEPARTAMENTO, usuario=usuario,
            recurso_id=dep_id, detalle={"anterior": _beneficio_auditable(anterior), "actual": _beneficio_auditable(_datos_beneficio(beneficio))})
    return _datos_beneficio(beneficio)


@router.post("/{dep_id}/beneficios", status_code=201)
def crear_beneficio(dep_id: int, data: BeneficioIn, db: Session = Depends(get_db),
                     usuario: Usuario = Depends(get_current_user)):
    return _guardar_beneficio(db, dep_id, data, usuario)


@router.put("/{dep_id}/beneficios/{beneficio_id}")
def editar_beneficio(dep_id: int, beneficio_id: int, data: BeneficioIn, db: Session = Depends(get_db),
                      usuario: Usuario = Depends(get_current_user)):
    return _guardar_beneficio(db, dep_id, data, usuario, beneficio_id)


class CompatibilidadConceptoIn(BaseModel):
    beneficio_ids: list[int]
    version: str


def _compatibilidad_concepto(db, dep_id, concepto_id, usuario):
    _acceso(db, usuario, dep_id, gestionar=True)
    concepto = db.query(ConceptoCobro).filter_by(id=concepto_id, departamento_id=dep_id).first()
    if concepto is None:
        raise HTTPException(404, "Concepto no encontrado")
    beneficios = _beneficios_departamento(db, dep_id).order_by(BeneficioCobro.nombre, BeneficioCobro.id).all()
    datos = [_datos_beneficio(b) for b in beneficios]
    return concepto, beneficios, {"beneficios": datos, "version": version_consulta(datos)}


@router.get("/{dep_id}/conceptos/{concepto_id}/beneficios")
def consultar_compatibilidad(dep_id: int, concepto_id: int, db: Session = Depends(get_db),
                             usuario: Usuario = Depends(get_current_user)):
    return _compatibilidad_concepto(db, dep_id, concepto_id, usuario)[2]


@router.put("/{dep_id}/conceptos/{concepto_id}/beneficios")
def guardar_compatibilidad(dep_id: int, concepto_id: int, data: CompatibilidadConceptoIn, db: Session = Depends(get_db),
                           usuario: Usuario = Depends(get_current_user)):
    _bloquear_caja(db, usuario, dep_id)
    concepto, beneficios, actual = _compatibilidad_concepto(db, dep_id, concepto_id, usuario)
    if data.version != actual["version"]:
        raise HTTPException(409, "Las compatibilidades cambiaron. Vuelve a consultar antes de guardar.")
    nuevos = set(data.beneficio_ids)
    seleccion = [b for b in beneficios if b.id in nuevos]
    if len(seleccion) != len(nuevos):
        raise HTTPException(422, "Selecciona beneficios de este departamento")
    if len({b.clave for b in seleccion}) != len(seleccion):
        raise HTTPException(409, "Dos beneficios seleccionados tienen la misma clave")
    anteriores = [b.id for b in beneficios if concepto in b.conceptos]
    for b in beneficios:
        if b.id in nuevos and concepto not in b.conceptos:
            b.conceptos.append(concepto)
        elif b.id not in nuevos and concepto in b.conceptos:
            b.conceptos.remove(concepto)
    db.commit()
    auditar(db, accion="CAMBIAR_BENEFICIO_COBRANZA", recurso=Recurso.DEPARTAMENTO, usuario=usuario,
            recurso_id=dep_id, detalle={"concepto_id": concepto_id, "anterior": anteriores, "actual": sorted(nuevos)})
    return _compatibilidad_concepto(db, dep_id, concepto_id, usuario)[2]


def _aplicar_beneficio(db, dep_id, usuario, concepto, tarifa, datos):
    if datos is None:
        return None
    beneficio = _beneficios_departamento(db, dep_id).filter(BeneficioCobro.id == datos.id).first()
    hoy = today_mx()
    if (not beneficio or concepto not in beneficio.conceptos or not beneficio.activo or
            beneficio.inicio > hoy or (beneficio.fin and beneficio.fin < hoy)):
        raise HTTPException(409, "El beneficio dejó de estar disponible para este concepto")
    if datos.version is not None and datos.version != _datos_beneficio(beneficio)["version"]:
        raise HTTPException(409, "El beneficio cambió. Revisa y confirma el pago nuevamente.")
    variable = beneficio.puntos_base is None
    if not _puede_aplicar(db, usuario, dep_id, variable):
        raise HTTPException(403, "No tienes permiso para aplicar este beneficio")
    autoridad = (datos.autoridad or "").strip()
    referencia = (datos.referencia or "").strip() or None
    if variable and (not autoridad or datos.puntos_base is None):
        raise HTTPException(422, "Indica quién autorizó el descuento especial y el porcentaje autorizado")
    if not variable and datos.puntos_base is not None:
        raise HTTPException(422, "El porcentaje de una beca fija se toma del tabulador")
    puntos = datos.puntos_base if variable else beneficio.puntos_base
    descuento = (tarifa * puntos + 5000) // 10000
    return {"clave": beneficio.clave, "nombre": beneficio.nombre, "tarifa_centavos": tarifa,
            "puntos_base": puntos, "descuento_centavos": descuento, "referencia": referencia,
            "autoridad": autoridad if variable else beneficio.area_responsable,
            "observaciones": (datos.observaciones or "").strip() or None,
            "solicitud": datos.model_dump(exclude={"version", "observaciones"} if datos.observaciones is None else {"version"})}


def _normalizar_referencia_bancaria(referencia):
    return "".join(c for c in unicodedata.normalize("NFKC", referencia).upper() if c.isalnum())


def _referencia_transferencia_usada(db, clave):
    if db.query(PagoServicio.id).filter_by(referencia_normalizada=clave).first():
        return True
    historicas = db.query(PagoServicio.referencia).filter(
        PagoServicio.medio == "TRANSFERENCIA", PagoServicio.referencia_normalizada.is_(None),
        PagoServicio.referencia.isnot(None),
    )
    return any(_normalizar_referencia_bancaria(ref) == clave for (ref,) in historicas)


class ReferenciaTransferenciaIn(BaseModel):
    referencia: str = Field(max_length=120)


@router.post("/{dep_id}/transferencias/consultar-referencia")
def consultar_referencia_transferencia(dep_id: int, data: ReferenciaTransferenciaIn, respuesta: Response,
                                      db: Session = Depends(get_db), usuario: Usuario = Depends(get_current_user)):
    _acceso(db, usuario, dep_id, operar=True)
    respuesta.headers["Cache-Control"] = "no-store"
    clave = _normalizar_referencia_bancaria(data.referencia)
    return {"usada": bool(clave and _referencia_transferencia_usada(db, clave))}


@router.post("/{dep_id}/pagos")
def cobrar(dep_id: int, data: PagoIn, db: Session = Depends(get_db), usuario: Usuario = Depends(get_current_user)):
    _bloquear_caja(db, usuario, dep_id, operar=True)
    transferencia = data.medio == "TRANSFERENCIA" and data.importe_centavos > 0
    efectivo = data.medio == "EFECTIVO" and data.importe_centavos > 0
    referencia = (data.referencia or "").strip() or None
    if data.reaplicar and (not data.reemplaza_id or not data.importe_centavos or referencia or
                           data.medio not in ("EFECTIVO", "TRANSFERENCIA") or data.recibido_centavos is not None or
                           data.transferido_centavos is not None or data.transferencia_verificada):
        raise HTTPException(422, "La reaplicación requiere un recibo original y no admite una captura nueva de dinero")
    clave = _normalizar_referencia_bancaria(referencia or "") if transferencia and not data.reaplicar else None
    observaciones = (data.observaciones_transferencia or "").strip() or None
    recibido = data.recibido_centavos if data.medio == "EFECTIVO" and not data.reaplicar else data.importe_centavos
    if recibido is None or recibido < data.importe_centavos or (data.importe_centavos == 0 and recibido != 0):
        raise HTTPException(422, "El efectivo recibido no cubre el importe")

    medio = "EXENTO" if data.importe_centavos == 0 else data.medio
    operacion = db.query(PagoServicio).filter_by(departamento_id=dep_id, operacion=str(data.operacion))

    def repetir(pago):
        if (pago.cajero_id, pago.alumno_id, pago.concepto_id, pago.importe_centavos, pago.recibido_centavos, pago.medio, pago.referencia) != (
            usuario.id, data.alumno_id, data.concepto_id, data.importe_centavos, recibido, medio, referencia
        ):
            raise HTTPException(409, "La referencia de operación ya está en uso")
        solicitud = data.beneficio.model_dump() if data.beneficio else None
        if solicitud is not None and solicitud["observaciones"] is None:
            solicitud.pop("observaciones")
        if solicitud is not None:
            solicitud.pop("version", None)
        if (pago.beneficio or {}).get("solicitud") != solicitud:
            raise HTTPException(409, "La referencia de operación corresponde a otro beneficio")
        if "turno_id" in data.model_fields_set and pago.turno_id != data.turno_id:
            raise HTTPException(409, "La referencia pertenece a otro turno")
        if pago.reemplaza_id != data.reemplaza_id or pago.reaplicado != data.reaplicar:
            raise HTTPException(409, "La referencia pertenece a otra operación original")
        if pago.observacion_recibo != data.observacion_recibo:
            raise HTTPException(409, "La operación ya tiene una observación de recibo distinta")
        if transferencia and pago.referencia_normalizada and (
            data.transferido_centavos != pago.importe_centavos or not data.transferencia_verificada
            or pago.observaciones_transferencia != observaciones
        ):
            raise HTTPException(409, "La operación corresponde a otros datos de transferencia")
        return _recibo(pago)

    anterior = operacion.first()
    if anterior:
        return repetir(anterior)
    if data.medio == "TARJETA" or (data.medio == "TRANSFERENCIA" and not transferencia):
        raise HTTPException(422, "Selecciona un método habilitado para el importe del servicio")
    if transferencia and not data.reaplicar:
        if not clave or len(clave) > 512:
            raise HTTPException(422, "Captura una clave de rastreo o referencia bancaria válida")
        if data.transferido_centavos != data.importe_centavos or data.recibido_centavos is not None:
            raise HTTPException(422, "El importe transferido debe coincidir exactamente con el total")
        if not data.transferencia_verificada:
            raise HTTPException(422, "Confirma que verificaste la transferencia conforme al procedimiento de Finanzas")
        if _referencia_transferencia_usada(db, clave):
            raise HTTPException(409, "La referencia bancaria ya está registrada")
    activo = _turno_abierto(db, dep_id)
    turno_id = activo.id if activo and activo.cajero_id == usuario.id and not data.reaplicar else None
    if "turno_id" in data.model_fields_set and data.turno_id != turno_id:
        raise HTTPException(409, "El turno de caja cambió. Actualiza el estado antes de cobrar.")
    if efectivo and activo and turno_id is None and not data.reaplicar:
        raise HTTPException(409, "La caja principal está ocupada por otra persona.")
    if efectivo and turno_id is None and _requiere_turno() and not data.reaplicar:
        raise HTTPException(409, "Abre tu turno de caja antes de cobrar.")
    concepto = db.query(ConceptoCobro).filter_by(id=data.concepto_id, departamento_id=dep_id, activo=True).with_for_update().first()
    anterior = operacion.first()
    if anterior:
        return repetir(anterior)
    tarifa = _precio_vigente(concepto, today_mx()) if concepto else None
    if tarifa is None:
        raise HTTPException(409, "La tarifa cambió o ya no está activa. Actualiza el tabulador.")
    alumno = db.get(CatalogoAlumno, data.alumno_id)
    if not alumno:
        raise HTTPException(404, "Alumno no encontrado")
    if data.reemplaza_id:
        original = _pago_visible(db, usuario, dep_id, data.reemplaza_id)
        if original.estado != "CANCELADO" or db.query(PagoServicio.id).filter_by(reemplaza_id=original.id).first():
            raise HTTPException(409, "El pago original debe estar cancelado y disponible para reemplazo")
        eventos_originales = _eventos_pago(db, original)
        saldo = _saldo_financiero(original, eventos_originales)
        if data.reaplicar:
            if alumno.id != original.alumno_id or data.medio != original.medio:
                raise HTTPException(422, "La reaplicación conserva al estudiante y el método del pago original")
            if data.importe_centavos > saldo["autorizado_reaplicar_centavos"]:
                raise HTTPException(409, "El importe supera el saldo autorizado para reaplicar")
            db.add(EventoCobranza(pago_id=original.id, tipo="SALDO_APLICADO", importe_centavos=data.importe_centavos,
                                 nota="Saldo aplicado a un recibo corregido vinculado.", usuario_id=usuario.id,
                                 usuario=usuario.nombre, fecha=datetime.now(timezone.utc)))
        elif saldo["autorizado_reaplicar_centavos"]:
            raise HTTPException(409, "Hay un saldo autorizado para reaplicar. Úsalo al emitir el recibo corregido.")
        elif saldo["pendiente_centavos"] and any(e.tipo == "DINERO_RECIBIDO" for e in eventos_originales):
            raise HTTPException(409, "Primero resuelve el saldo recibido del recibo original")
    beneficio = _aplicar_beneficio(db, dep_id, usuario, concepto, tarifa, data.beneficio)
    neto = tarifa - (beneficio["descuento_centavos"] if beneficio else 0)
    if neto != data.importe_centavos or (neto == 0 and (not beneficio or beneficio["puntos_base"] != 10000)):
        raise HTTPException(409, "La tarifa o el beneficio cambió. Selecciona el servicio y revisa el pago nuevamente.")
    if beneficio and db.query(PagoServicio.id).filter(PagoServicio.matricula == alumno.matricula,
            PagoServicio.periodo == alumno.periodo, PagoServicio.beneficio_id.isnot(None),
            PagoServicio.estado != "CANCELADO").first():
        raise HTTPException(409, "Este alumno ya usó un beneficio de reinscripción en el cuatrimestre")
    origen = db.get(Departamento, concepto.origen_departamento_id) if concepto.origen_departamento_id else None
    folio = _reservar_folio(db, usuario)
    pago = PagoServicio(departamento_id=dep_id, turno_id=turno_id, operacion=str(data.operacion), alumno_id=alumno.id,
                       folio=folio, concepto_id=concepto.id, cajero_id=usuario.id, matricula=alumno.matricula,
                       alumno=_alumno(alumno)["nombre"], periodo=alumno.periodo, concepto=concepto.nombre,
                       cajero=usuario.nombre, importe_centavos=data.importe_centavos,
                       origen_departamento=origen.nombre if origen else None,
                       recibido_centavos=recibido, medio=medio, referencia=referencia,
                       creado_en=datetime.now(timezone.utc), reemplaza_id=data.reemplaza_id, reaplicado=data.reaplicar,
                       referencia_normalizada=clave, transferencia_verificada=True if transferencia and not data.reaplicar else None,
                       observaciones_transferencia=observaciones if transferencia else None,
                       observacion_recibo=data.observacion_recibo)
    if beneficio:
        pago.beneficio_id = data.beneficio.id
        pago.beneficio = beneficio
    db.add(pago)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        anterior = operacion.first()
        if anterior is None:
            if clave and _referencia_transferencia_usada(db, clave):
                raise HTTPException(409, "La referencia bancaria ya está registrada")
            if beneficio and db.query(PagoServicio.id).filter(PagoServicio.matricula == alumno.matricula,
                    PagoServicio.periodo == alumno.periodo, PagoServicio.beneficio_id.isnot(None),
                    PagoServicio.estado != "CANCELADO").first():
                raise HTTPException(409, "Este alumno ya usó un beneficio de reinscripción en el cuatrimestre")
            raise
        return repetir(anterior)
    return _recibo(pago)
