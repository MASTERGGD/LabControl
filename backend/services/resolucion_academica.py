from models.cierre_academico import ConfirmacionCargaDocente

ESTADOS_ACTIVOS = {"ABIERTA", "CORRECCION"}
RESUELTA_ADMINISTRATIVA = "RESUELTA_ADMINISTRATIVA"


def resoluciones_academicas(db, carga_ids):
    if not carga_ids:
        return {}
    registros = db.query(ConfirmacionCargaDocente).filter(
        ConfirmacionCargaDocente.carga_docente_id.in_(carga_ids),
        ConfirmacionCargaDocente.estado == "CERRADA_ADMINISTRATIVA",
    ).all()
    return {
        (registro.carga_docente_id, sesion["id"]): sesion["estado"]
        for registro in registros
        for sesion in (registro.cierre_administrativo or {}).get("sesiones_resueltas", [])
    }


def estado_operativo(clase, resoluciones):
    estado = clase.estado
    if estado in ESTADOS_ACTIVOS and resoluciones.get((clase.carga_docente_id, clase.id)) == estado:
        return RESUELTA_ADMINISTRATIVA
    return estado
