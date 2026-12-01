"""Consulta del historial académico sin cargar detalles fuera de la página."""
import re

from sqlalchemy import case, func

from models.catalogo import GrupoAcademico, PeriodoEscolar
from models.docencia import AsistenciaDocente, CargaDocente, ClaseDocente


def _normalizar(valor):
    return " ".join((valor or "").lower().split())


def observacion_sin_correcciones(valor):
    return "\n".join(
        linea for linea in (valor or "").splitlines() if not linea.startswith("[Correcci")
    ).strip() or None


def _tiene_nota(clase):
    observacion = observacion_sin_correcciones(clase.observacion_general)
    if clase.estado != "NO_IMPARTIDA":
        return bool(clase.incidencias or observacion)

    motivo = _normalizar(clase.motivo_no_impartida)
    if clase.incidencias and _normalizar(clase.incidencias) != motivo:
        return True
    omitidas = {"", "clase no impartida", motivo, f"clase no impartida: {motivo}"}
    for linea in (observacion or "").splitlines():
        nota = _normalizar(linea)
        if nota in omitidas:
            continue
        prefijo = re.match(r"^reposici[oó]n no requerida:\s*", nota)
        if not prefijo or nota[prefijo.end():] not in {"", motivo}:
            return True
    return False


def _coincide_especial(clase, especial):
    if especial == "INCIDENCIAS":
        return _tiene_nota(clase)
    if especial == "EXTEMPORANEAS":
        return bool(clase.es_extemporanea)
    if especial == "CON_TAREA":
        return bool((clase.tarea_asignada or "").strip())
    if especial == "CON_PENDIENTE":
        return bool((clase.tema_pendiente or "").strip())
    if especial == "SIN_TEMA":
        return clase.estado != "NO_IMPARTIDA" and not clase.tema_impartido
    return True


def _resumen(clases):
    cerradas = [clase for clase in clases if clase.estado == "CERRADA"]
    no_impartidas = sum(clase.estado == "NO_IMPARTIDA" for clase in clases)
    concluidas = len(cerradas) + no_impartidas
    listas = sum(clase.total_lista or 0 for clase in cerradas)
    computadas = sum(clase.asistencia_computada or 0 for clase in cerradas)
    return {
        "total": len(clases),
        "impartidas": len(cerradas),
        "noImpartidas": no_impartidas,
        "concluidas": concluidas,
        "pendientes": len(clases) - concluidas,
        "en_captura": sum(clase.estado == "ABIERTA" for clase in clases),
        "asistencia": (200 * computadas + listas) // (2 * listas) if listas else None,
    }


def consultar_historial(db, consulta_propia, serializar, *, periodo_id, buscar,
                        estado, especial, desde, hasta, vista, pagina, por_pagina):
    base = consulta_propia
    if periodo_id is not None:
        base = base.filter(CargaDocente.periodo_id == periodo_id)
    if desde is not None:
        base = base.filter(ClaseDocente.fecha >= desde)
    if hasta is not None:
        base = base.filter(ClaseDocente.fecha <= hasta)

    cerradas = base.filter(ClaseDocente.estado == "CERRADA").with_entities(ClaseDocente.id)
    listas = db.query(
        AsistenciaDocente.clase_docente_id,
        func.count().label("total_lista"),
        func.sum(case((AsistenciaDocente.estado.in_(("PRESENTE", "RETARDO", "JUSTIFICADA")), 1), else_=0))
        .label("asistencia_computada"),
    ).filter(AsistenciaDocente.clase_docente_id.in_(cerradas.statement)).group_by(
        AsistenciaDocente.clase_docente_id
    ).subquery()

    filas = base.outerjoin(GrupoAcademico, CargaDocente.grupo_academico_id == GrupoAcademico.id).outerjoin(
        PeriodoEscolar, CargaDocente.periodo_id == PeriodoEscolar.id
    ).outerjoin(listas, listas.c.clase_docente_id == ClaseDocente.id).with_entities(
        ClaseDocente.id, ClaseDocente.fecha, ClaseDocente.estado, ClaseDocente.tema_impartido,
        ClaseDocente.actividades_realizadas, ClaseDocente.tarea_asignada, ClaseDocente.tema_pendiente,
        ClaseDocente.motivo_no_impartida, ClaseDocente.incidencias, ClaseDocente.observacion_general,
        ClaseDocente.es_extemporanea, CargaDocente.actividad_nombre, CargaDocente.hora_inicio,
        CargaDocente.periodo_id, PeriodoEscolar.clave.label("periodo"), GrupoAcademico.cuatrimestre,
        GrupoAcademico.grupo, GrupoAcademico.carrera, listas.c.total_lista, listas.c.asistencia_computada,
    ).order_by(ClaseDocente.fecha.desc(), ClaseDocente.inicio.desc().nulls_last(), ClaseDocente.id.desc())

    texto = buscar.strip().lower()
    coincidencias = []
    grupos = {}
    accesos = {"no_impartidas": 0, "sin_tema": 0}
    for fila in filas.yield_per(500):
        grupo = f"{fila.cuatrimestre}° {fila.grupo}" if fila.grupo is not None else None
        if texto and texto not in " ".join(valor or "" for valor in (
            fila.actividad_nombre, grupo, fila.carrera, fila.tema_impartido,
            fila.actividades_realizadas, fila.tarea_asignada, fila.tema_pendiente, fila.motivo_no_impartida,
        )).lower():
            continue
        # Los accesos rápidos reemplazan estado y filtro especial.
        accesos["no_impartidas"] += fila.estado == "NO_IMPARTIDA"
        accesos["sin_tema"] += _coincide_especial(fila, "SIN_TEMA")
        if (estado and estado != fila.estado) or not _coincide_especial(fila, especial):
            continue
        coincidencias.append(fila)
        if vista == "MATERIA":
            clave = (_normalizar(fila.actividad_nombre), _normalizar(grupo), fila.periodo_id)
            bloque = grupos.setdefault(clave, {
                "key": f"{clave[2]}::{clave[0]}::{clave[1]}",
                "nombre": fila.actividad_nombre, "grupo": grupo, "periodo": fila.periodo, "clases": [],
            })
            bloque["clases"].append(fila)

    fuente = sorted(grupos.values(), key=lambda g: (_normalizar(g["nombre"]), _normalizar(g["grupo"]), g["key"])) \
        if vista == "MATERIA" else coincidencias
    total = len(fuente)
    pagina = min(pagina, max(1, (total + por_pagina - 1) // por_pagina))
    inicio = (pagina - 1) * por_pagina
    visibles = fuente[inicio:inicio + por_pagina]
    if vista == "MATERIA":
        filas_visibles = [fila for grupo in visibles for fila in grupo["clases"]]
    else:
        filas_visibles = visibles

    detalles = {}
    ids = [fila.id for fila in filas_visibles]
    for inicio_lote in range(0, len(ids), 500):
        lote = ids[inicio_lote:inicio_lote + 500]
        for clase in consulta_propia.filter(ClaseDocente.id.in_(lote)):
            detalles[clase.id] = serializar(clase)
        reposiciones = consulta_propia.filter(
            ClaseDocente.clase_origen_id.in_(lote), ClaseDocente.es_reposicion.is_(True),
            ClaseDocente.estado != "CANCELADA",
            (ClaseDocente.estado_reposicion.is_(None) | (ClaseDocente.estado_reposicion != "CANCELADA")),
        ).order_by(ClaseDocente.fecha.desc(), ClaseDocente.id.desc()).with_entities(
            ClaseDocente.clase_origen_id, ClaseDocente.estado, ClaseDocente.estado_reposicion,
        )
        for reposicion in reposiciones:
            if reposicion.clase_origen_id in detalles:
                detalles[reposicion.clase_origen_id].setdefault("reposicion", {
                    "estado": reposicion.estado, "estado_reposicion": reposicion.estado_reposicion,
                })

    def registros(filas_pagina):
        return [detalles[fila.id] for fila in filas_pagina if fila.id in detalles]

    if vista == "MATERIA":
        elementos = [{
            **grupo,
            "resumen": _resumen(grupo["clases"]),
            "ultima_fecha": grupo["clases"][0].fecha,
            "clases": registros(sorted(grupo["clases"], key=lambda fila: (fila.fecha, fila.hora_inicio, fila.id), reverse=True)),
        } for grupo in visibles]
    else:
        elementos = registros(visibles)
    return {
        "elementos": elementos, "pagina": pagina, "total": total,
        "resumen": _resumen(coincidencias), "accesos": accesos,
    }
