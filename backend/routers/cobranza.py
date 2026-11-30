from datetime import date, datetime, time, timedelta, timezone
import os
import unicodedata
from secrets import token_urlsafe
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Path, Query
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import String, case, cast, func, literal, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from database import get_db
from dependencies import get_current_user
from models.catalogo import CatalogoAlumno
from models.cobranza import ConceptoCobro, PagoServicio, TarifaCobro
from models.departamento import Departamento
from models.usuario import RolUsuario, Usuario
from services.recibo_cobranza import MEDIOS, generar_recibo_pdf, importe_con_letra
from services.timezone import MEXICO_TZ, today_mx
from services.user_permissions import PERM_COBRANZA, es_departamento_finanzas, tiene_permiso_departamento

router = APIRouter(prefix="/cobranza", tags=["Cobranza"])
MAX_CENTAVOS = 100_000_000


def _acceso(db, usuario, departamento_id, gestionar=False):
    dep = db.get(Departamento, departamento_id)
    if not es_departamento_finanzas(dep) or not dep.activo:
        raise HTTPException(404, "Departamento de Finanzas no disponible")
    responsable = usuario.rol == RolUsuario.SUPER_ADMIN or (
        usuario.rol == RolUsuario.ADMINISTRATIVO and dep.responsable_id == usuario.id
    )
    operador = (
        usuario.departamento_id == dep.id
        and usuario.rol == RolUsuario.ADMINISTRATIVO
        and tiene_permiso_departamento(db, usuario, PERM_COBRANZA, dep.id)
    )
    if not responsable and (gestionar or not operador):
        raise HTTPException(403, "No tienes permiso para esta operación de Finanzas")
    return responsable


def _alumno(a):
    return {"id": a.id, "matricula": a.matricula, "periodo": a.periodo,
            "programa": a.carrera, "grupo": a.grupo, "cuatrimestre": a.cuatrimestre, "activo": a.activo,
            "nombre": " ".join(filter(None, (a.nombres, a.apellido_paterno, a.apellido_materno)))}


def _recibo(p):
    fecha = p.creado_en if p.creado_en.tzinfo else p.creado_en.replace(tzinfo=timezone.utc)
    return {
        "id": p.id, "folio": f"CJ-{p.id:08d}", "fecha": fecha, "alumno": p.alumno, "matricula": p.matricula,
        "periodo": p.periodo, "concepto": p.concepto, "origen_departamento": p.origen_departamento,
        "cajero": p.cajero, "medio": p.medio,
        "importe_centavos": p.importe_centavos, "recibido_centavos": p.recibido_centavos,
        "cambio_centavos": p.recibido_centavos - p.importe_centavos, "referencia": p.referencia,
    }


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


class PagoIn(BaseModel):
    operacion: UUID
    alumno_id: int = Field(gt=0)
    concepto_id: int = Field(gt=0)
    importe_centavos: int = Field(gt=0, le=MAX_CENTAVOS)
    medio: Literal["EFECTIVO", "TRANSFERENCIA", "TARJETA"]
    recibido_centavos: int | None = Field(default=None, gt=0, le=MAX_CENTAVOS)
    referencia: str | None = Field(default=None, max_length=120)


@router.get("")
def areas(db: Session = Depends(get_db), usuario: Usuario = Depends(get_current_user)):
    result = []
    for dep in db.query(Departamento).filter(Departamento.activo.is_(True)).order_by(Departamento.id):
        if not es_departamento_finanzas(dep):
            continue
        try:
            gestionar = _acceso(db, usuario, dep.id)
        except HTTPException as error:
            if error.status_code != 403:
                raise
            continue
        result.append({"id": dep.id, "nombre": dep.nombre, "gestionar": gestionar})
    return result


def _normalizar_busqueda(valor):
    descompuesto = unicodedata.normalize("NFKD", valor or "")
    return " ".join("".join(c for c in descompuesto if not unicodedata.combining(c)).lower().split())


@router.get("/{dep_id}/alumnos")
def buscar_alumnos(dep_id: int, q: str = Query(default="", max_length=120),
                   matricula: str = Query(default="", max_length=30),
                   db: Session = Depends(get_db), usuario: Usuario = Depends(get_current_user)):
    _acceso(db, usuario, dep_id)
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
def conceptos(dep_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(get_current_user)):
    gestionar = _acceso(db, usuario, dep_id)
    rows = db.query(ConceptoCobro).filter_by(departamento_id=dep_id).options(selectinload(ConceptoCobro.tarifas))
    if not gestionar:
        rows = rows.filter_by(activo=True)
    hoy = today_mx()
    nombres_areas = dict(db.query(Departamento.id, Departamento.nombre).all())
    result = []
    for c in rows.order_by(ConceptoCobro.nombre):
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
    return result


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
    gestionar = _acceso(db, usuario, dep_id)
    filas = db.query(PagoServicio).filter_by(departamento_id=dep_id)
    if not gestionar:
        filas = filas.filter_by(cajero_id=usuario.id)
    return filas


@router.get("/{dep_id}/pagos")
def historial(dep_id: int, antes: int | None = Query(default=None, gt=0),
              q: str = Query(default="", max_length=120), desde: date | None = None, hasta: date | None = None,
              rango: Literal["hoy", "semana", "mes"] | None = None,
              periodo: str | None = Query(default=None, max_length=20),
              db: Session = Depends(get_db), usuario: Usuario = Depends(get_current_user)):
    filas = _pagos_visibles(db, usuario, dep_id)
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
        filas = filas.filter(or_(*filtros))
    if desde and hasta and desde > hasta:
        raise HTTPException(422, "La fecha inicial debe ser anterior o igual a la final")
    if desde:
        filas = filas.filter(PagoServicio.creado_en >= datetime.combine(desde, time.min, MEXICO_TZ).astimezone(timezone.utc))
    if hasta and hasta < date.max:
        limite = datetime.combine(hasta + timedelta(days=1), time.min, MEXICO_TZ).astimezone(timezone.utc)
        filas = filas.filter(PagoServicio.creado_en < limite)
    total, cantidad = filas.with_entities(
        func.coalesce(func.sum(PagoServicio.importe_centavos), 0), func.count(PagoServicio.id),
    ).one()
    promedio = (2 * total + cantidad) // (2 * cantidad) if cantidad else 0
    if antes:
        filas = filas.filter(PagoServicio.id < antes)
    pagos = filas.order_by(PagoServicio.id.desc()).limit(31).all()
    return {
        "recibos": [_recibo(p) for p in pagos[:30]], "siguiente": pagos[29].id if len(pagos) > 30 else None,
        "resumen": {"importe_centavos": total, "cantidad": cantidad, "promedio_centavos": promedio},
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
                     formato: Literal["a4-horizontal", "media-carta", "a4-individual", "a4-doble"] = "a4-horizontal"):
    pago = _pagos_visibles(db, usuario, dep_id).filter_by(id=pago_id).with_for_update().first()
    if not pago:
        raise HTTPException(404, "Recibo no encontrado")
    recibo = _recibo(pago)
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
        "importe_centavos": recibo["importe_centavos"], "estado": "Pago registrado",
        "importe_con_letra": importe_con_letra(recibo["importe_centavos"]),
        "medio": MEDIOS.get(recibo["medio"]),
    }


@router.post("/{dep_id}/pagos")
def cobrar(dep_id: int, data: PagoIn, db: Session = Depends(get_db), usuario: Usuario = Depends(get_current_user)):
    _acceso(db, usuario, dep_id)
    efectivo = data.medio == "EFECTIVO"
    referencia = (data.referencia or "").strip() or None
    recibido = data.recibido_centavos if efectivo else data.importe_centavos
    if recibido is None or recibido < data.importe_centavos:
        raise HTTPException(422, "El efectivo recibido no cubre el importe")
    if not efectivo and not referencia:
        raise HTTPException(422, "Registra la referencia del pago")

    operacion = db.query(PagoServicio).filter_by(departamento_id=dep_id, operacion=str(data.operacion))

    def repetir(pago):
        if (pago.cajero_id, pago.alumno_id, pago.concepto_id, pago.importe_centavos, pago.recibido_centavos, pago.medio, pago.referencia) != (
            usuario.id, data.alumno_id, data.concepto_id, data.importe_centavos, recibido, data.medio, referencia
        ):
            raise HTTPException(409, "La referencia de operación ya está en uso")
        return _recibo(pago)

    anterior = operacion.first()
    if anterior:
        return repetir(anterior)
    if not efectivo:
        raise HTTPException(422, "Los cobros nuevos se registran únicamente en efectivo")
    concepto = db.query(ConceptoCobro).filter_by(id=data.concepto_id, departamento_id=dep_id, activo=True).with_for_update().first()
    anterior = operacion.first()
    if anterior:
        return repetir(anterior)
    if not concepto or _precio_vigente(concepto, today_mx()) != data.importe_centavos:
        raise HTTPException(409, "La tarifa cambió o ya no está activa. Actualiza el tabulador.")
    alumno = db.get(CatalogoAlumno, data.alumno_id)
    if not alumno:
        raise HTTPException(404, "Alumno no encontrado")
    origen = db.get(Departamento, concepto.origen_departamento_id) if concepto.origen_departamento_id else None
    pago = PagoServicio(departamento_id=dep_id, operacion=str(data.operacion), alumno_id=alumno.id,
                       concepto_id=concepto.id, cajero_id=usuario.id, matricula=alumno.matricula,
                       alumno=_alumno(alumno)["nombre"], periodo=alumno.periodo, concepto=concepto.nombre,
                       cajero=usuario.nombre, importe_centavos=data.importe_centavos,
                       origen_departamento=origen.nombre if origen else None,
                       recibido_centavos=recibido, medio=data.medio, referencia=referencia,
                       creado_en=datetime.now(timezone.utc))
    db.add(pago)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        anterior = operacion.first()
        if anterior is None:
            raise
        return repetir(anterior)
    return _recibo(pago)
