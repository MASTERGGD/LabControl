import datetime
import json
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from io import BytesIO
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from database import get_db
from dependencies import get_current_user, require_roles
from models.evaluacion import Evaluacion, EvaluacionParticipacion, EvaluacionRespuesta, EstadoEvaluacion
from models.usuario import Usuario, RolUsuario
from models.departamento import Departamento
from services.user_permissions import permisos_efectivos

router = APIRouter(prefix="/evaluaciones", tags=["Evaluaciones"])
ADMIN = require_roles(RolUsuario.SUPER_ADMIN)

class Envio(BaseModel):
    respuestas: list[dict] = Field(default_factory=list)

class Configuracion(BaseModel):
    estado: str | None = None
    fecha_inicio: datetime.datetime | None = None
    fecha_fin: datetime.datetime | None = None
    perfiles: list[str] | None = None

def ahora(): return datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)

def perfiles_usuario(db: Session, usuario: Usuario) -> set[str]:
    perfiles = {usuario.rol.value}
    try: perfiles.update(json.loads(usuario.roles_adicionales or "[]"))
    except (TypeError, ValueError): pass
    permisos = set(permisos_efectivos(db, usuario) or [])
    if any(p.startswith("inventario:") for p in permisos): perfiles.add("RESPONSABLE_INVENTARIOS")
    if any(p.startswith("cobranza:") for p in permisos): perfiles.add("PERSONAL_FINANZAS")
    if "tutoria:manage" in permisos: perfiles.add("RESPONSABLE_TUTORIAS")
    if "materias:manage" in permisos: perfiles.add("PRESIDENTE_ACADEMIA")
    if usuario.departamento_id and db.query(Departamento).filter_by(id=usuario.departamento_id, responsable_id=usuario.id, activo=True).first(): perfiles.add("RESPONSABLE_DEPARTAMENTO")
    return {str(p) for p in perfiles}

def elegible(db: Session, evaluacion: Evaluacion, usuario: Usuario) -> bool:
    return not evaluacion.perfiles or bool(perfiles_usuario(db, usuario) & set(evaluacion.perfiles))

@router.get("/pendiente")
def pendiente(db: Session = Depends(get_db), usuario: Usuario = Depends(get_current_user)):
    q = db.query(Evaluacion).filter(Evaluacion.estado == EstadoEvaluacion.ACTIVA)
    for e in q.all():
        if e.fecha_inicio and ahora() < e.fecha_inicio: continue
        if e.fecha_fin and ahora() > e.fecha_fin: continue
        if not elegible(db, e, usuario): continue
        if not db.query(EvaluacionParticipacion).filter_by(evaluacion_id=e.id, usuario_id=usuario.id).first():
            return {"id": e.id, "titulo": e.titulo, "descripcion": e.descripcion, "preguntas": e.preguntas}
    return None

@router.post("/{evaluacion_id}/responder")
def responder(evaluacion_id: int, data: Envio, db: Session = Depends(get_db), usuario: Usuario = Depends(get_current_user)):
    e = db.get(Evaluacion, evaluacion_id)
    if not e or e.estado != EstadoEvaluacion.ACTIVA: raise HTTPException(404, "La evaluación no está disponible")
    if not elegible(db, e, usuario): raise HTTPException(403, "No elegible")
    if db.query(EvaluacionParticipacion).filter_by(evaluacion_id=e.id, usuario_id=usuario.id).first(): raise HTTPException(409, "Ya existe una participación")
    validos = {str(p.get("id")): p for p in (e.preguntas or [])}
    for r in data.respuestas:
        p = validos.get(str(r.get("pregunta_id")))
        if not p: raise HTTPException(422, "Pregunta inválida")
        valor = r.get("valor")
        valores = valor if isinstance(valor, list) else [valor]
        opciones = p.get("opciones") or []
        if opciones and (not valores or any(v not in opciones for v in valores)): raise HTTPException(422, "Opción inválida")
    try:
        marca = ahora()
        db.add(EvaluacionParticipacion(evaluacion_id=e.id, usuario_id=usuario.id, respondida_en=marca))
        db.flush()
        for r in data.respuestas:
            # La respuesta no conserva la marca precisa de envío: evita correlación
            # temporal con la tabla de participación, que sí es operacional.
            valores = r.get("valor") if isinstance(r.get("valor"), list) else [r.get("valor")]
            for valor in valores:
                db.add(EvaluacionRespuesta(evaluacion_id=e.id, pregunta_id=str(r["pregunta_id"]), valor=str(valor) if valor is not None else None, opcion=valor if isinstance(valor, str) else None, respondida_en=marca.replace(hour=0, minute=0, second=0, microsecond=0)))
        db.commit()
    except IntegrityError:
        db.rollback(); raise HTTPException(409, "Ya existe una participación")
    return {"ok": True}

@router.get("/admin", dependencies=[Depends(ADMIN)])
def listar(db: Session = Depends(get_db)):
    return [{"id": e.id, "clave": e.clave, "titulo": e.titulo, "estado": e.estado.value, "fecha_inicio": e.fecha_inicio, "fecha_fin": e.fecha_fin, "perfiles": e.perfiles or [], "preguntas": e.preguntas or [], "participaciones": db.query(EvaluacionParticipacion).filter_by(evaluacion_id=e.id).count(), "respuestas": db.query(EvaluacionRespuesta).filter_by(evaluacion_id=e.id).count()} for e in db.query(Evaluacion).order_by(Evaluacion.id.desc()).all()]

@router.patch("/admin/{evaluacion_id}", dependencies=[Depends(ADMIN)])
def configurar(evaluacion_id: int, data: Configuracion, db: Session = Depends(get_db)):
    e = db.get(Evaluacion, evaluacion_id)
    if not e: raise HTTPException(404, "No encontrada")
    if db.query(EvaluacionRespuesta).filter_by(evaluacion_id=e.id).first() and data.estado is None:
        raise HTTPException(409, "No se puede modificar una evaluación con respuestas")
    if data.estado is not None:
        try: nuevo = EstadoEvaluacion(data.estado)
        except ValueError: raise HTTPException(422, "Estado inválido")
        if nuevo == EstadoEvaluacion.ACTIVA and e.estado not in (EstadoEvaluacion.BORRADOR, EstadoEvaluacion.PROGRAMADA): raise HTTPException(409, "Transición inválida")
        if nuevo == EstadoEvaluacion.FINALIZADA and e.estado not in (EstadoEvaluacion.ACTIVA, EstadoEvaluacion.PROGRAMADA): raise HTTPException(409, "Transición inválida")
        e.estado = nuevo
    if data.fecha_inicio is not None: e.fecha_inicio = data.fecha_inicio
    if data.fecha_fin is not None: e.fecha_fin = data.fecha_fin
    if data.perfiles is not None: e.perfiles = data.perfiles
    db.commit(); return {"id": e.id, "estado": e.estado.value}

@router.get("/admin/{evaluacion_id}/resultados", dependencies=[Depends(ADMIN)])
def resultados(evaluacion_id: int, db: Session = Depends(get_db)):
    e = db.get(Evaluacion, evaluacion_id)
    if not e: raise HTTPException(404, "No encontrada")
    total = db.query(EvaluacionParticipacion).filter_by(evaluacion_id=e.id).count()
    usuarios = db.query(Usuario).filter(Usuario.activo == True).all()
    elegibles = sum(1 for u in usuarios if elegible(db, e, u))
    filas = db.query(EvaluacionRespuesta).filter_by(evaluacion_id=e.id).all()
    agregados = {}; no_aplica = {}; promedios = {}
    escala = {"Totalmente en desacuerdo": 1, "En desacuerdo": 2, "Ni de acuerdo ni en desacuerdo": 3, "De acuerdo": 4, "Totalmente de acuerdo": 5}
    for f in filas:
        if f.opcion is None: continue
        agregados.setdefault(f.pregunta_id, {})[f.opcion] = agregados.setdefault(f.pregunta_id, {}).get(f.opcion, 0) + 1
        if f.opcion in ("No aplica / No tengo elementos para opinar", "No tengo elementos para opinar", "No podría determinarlo"): no_aplica[f.pregunta_id] = no_aplica.get(f.pregunta_id, 0) + 1
        if f.opcion in escala: promedios.setdefault(f.pregunta_id, []).append(escala[f.opcion])
    promedios = {k: {"promedio": round(sum(v)/len(v), 2), "denominador": len(v)} for k,v in promedios.items()}
    # Sin relación directa identidad-respuesta, el denominador observable es la
    # participación registrada; no se inventa una precisión por pregunta.
    denominadores = {pid: total for pid in agregados}
    porcentajes = {pid: {op: round(n / denominadores[pid] * 100, 2) if denominadores[pid] else 0 for op,n in opciones.items()} for pid,opciones in agregados.items()}
    protegido = total < 5
    ultima = db.query(EvaluacionParticipacion.respondida_en).filter_by(evaluacion_id=e.id).order_by(EvaluacionParticipacion.respondida_en.desc()).first()
    ultima = ultima[0] if ultima else None
    return {"evaluacion_id": e.id, "estado": e.estado.value, "usuarios_elegibles": elegibles, "participaciones": total, "respuestas_validas": len(filas), "ultima_actualizacion": ultima, "resultados": {} if protegido else agregados, "porcentajes": {} if protegido else porcentajes, "promedios": {} if protegido else promedios, "no_aplica": {} if protegido else no_aplica, "denominadores": {} if protegido else denominadores, "privacidad": {"protegido": protegido, "minimo_detalle": 5, "motivo": "Se requiere un mínimo de cinco participantes para mostrar distribuciones detalladas." if protegido else None}, "seleccion_multiple": {"porcentajes_sobre": "participaciones_con_respuesta_registrada", "puede_superar_100": True}, "segmentacion": {"permitida": False, "minimo": 5}}

@router.get("/admin/{evaluacion_id}/exportar", dependencies=[Depends(ADMIN)])
def exportar(evaluacion_id: int, db: Session = Depends(get_db)):
    e = db.get(Evaluacion, evaluacion_id)
    if not e: raise HTTPException(404, "No encontrada")
    from openpyxl import Workbook
    wb = Workbook(); ws = wb.active; ws.title = "Resumen"
    total = db.query(EvaluacionParticipacion).filter_by(evaluacion_id=e.id).count()
    ws.append(["Evaluación", e.titulo]); ws.append(["Participaciones", total]); ws.append([])
    ws.append(["Privacidad", "Las distribuciones detalladas se reservan hasta alcanzar cinco participantes."])
    if total < 5:
        ws.append(["Resultados detallados", "Protegidos por privacidad: se requieren al menos cinco participantes."])
        out = BytesIO(); wb.save(out); out.seek(0)
        return StreamingResponse(out, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", headers={"Content-Disposition": f'attachment; filename="evaluacion-{e.id}.xlsx"'})
    ws.append(["Pregunta", "Opción", "Cantidad"])
    filas = db.query(EvaluacionRespuesta).filter_by(evaluacion_id=e.id).all(); conteo = {}
    for f in filas: conteo[(f.pregunta_id, f.opcion or f.valor or "(sin respuesta)")] = conteo.get((f.pregunta_id, f.opcion or f.valor or "(sin respuesta)"), 0) + 1
    textos = {str(p.get("id")): p.get("texto") for p in (e.preguntas or [])}
    for (pid, opcion), n in conteo.items(): ws.append([textos.get(pid, pid), opcion, n])
    out = BytesIO(); wb.save(out); out.seek(0)
    return StreamingResponse(out, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", headers={"Content-Disposition": f'attachment; filename="evaluacion-{e.id}.xlsx"'})
