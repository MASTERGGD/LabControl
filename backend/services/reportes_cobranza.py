from collections import defaultdict
from datetime import date, datetime, time, timedelta

from fastapi import HTTPException
from sqlalchemy import and_, or_

from models.cobranza import ConceptoCobro, EventoCobranza, PagoServicio, TurnoCaja
from services.duracion_caja import formato_duracion_turno, minutos_turno
from services.indicadores_cobranza import INDICADORES_DOCUMENTALES
from services.timezone import MEXICO_TZ, UTC, as_mx, today_mx


TITULOS = {
    "resumen": "Resumen de ingresos", "conceptos": "Ingresos por concepto",
    "areas": "Ingresos por área responsable", "cortes": "Cortes de caja",
    "cancelaciones": "Cancelaciones y devoluciones", "beneficios": "Becas y descuentos",
}
MEDIOS = {"EFECTIVO": "Efectivo", "TRANSFERENCIA": "Transferencias registradas",
          "TARJETA": "Tarjeta", "EXENTO": "Servicio cubierto"}
EVENTOS = {
    "SOLICITUD": "Solicitud de cancelación", "AUTORIZACION": "Cancelación autorizada",
    "RECHAZO": "Cancelación rechazada", "RECTIFICACION": "Rectificación de recepción",
    "SALDO_APLICADO": "Reaplicación de saldo",
    "DEVOLUCION": "Devolución en efectivo", "DEVOLUCION_BANCARIA": "Devolución bancaria",
}
DEVOLUCIONES = {"DEVOLUCION", "DEVOLUCION_BANCARIA"}
CIFRAS = {"bruto_centavos": "Ingresos brutos recibidos", "efectivo_centavos": "Efectivo recibido",
          "transferencias_centavos": "Ingresos por transferencias registradas", "tarjeta_centavos": "Tarjeta recibida",
          "devuelto_centavos": "Devoluciones ejecutadas", "neto_centavos": "Ingresos netos",
          "recibos": "Recibos emitidos", "vigentes": "Recibos vigentes", "cancelados": "Recibos cancelados",
          "pendientes": "Vigentes con cancelación pendiente", "exentos": "Recibos exentos",
          "reaplicaciones": "Recibos por reaplicación"}
AGRUPADO = {"recibos": "Recibos", "original_centavos": "Importe original conocido",
            "sin_importe_original": "Original no registrado", "descuento_centavos": "Descuentos",
            "efectivo_centavos": "Efectivo", "transferencias_centavos": "Transferencias registradas",
            "tarjeta_centavos": "Tarjeta", "devuelto_centavos": "Devoluciones", "neto_centavos": "Neto"}
DETALLE = {"fecha": "Fecha", "folio": "Folio", "tipo": "Tipo", "concepto": "Concepto",
           "area": "Área responsable registrada", "usuario": "Emisor del recibo", "periodo": "Periodo del recibo",
           "medio": "Medio", "importe_centavos": "Importe", "neto_centavos": "Efecto monetario"}


def intervalo(rango, desde, hasta, periodo):
    hoy = today_mx()
    if rango in ("hoy", "semana", "mes"):
        desde = {"hoy": hoy, "semana": hoy - timedelta(days=hoy.weekday()), "mes": hoy.replace(day=1)}[rango]
        hasta = hoy
    elif rango == "cuatrimestre":
        if not periodo:
            raise HTTPException(422, "Selecciona el periodo escolar del recibo")
        desde = hasta = None
    elif not desde or not hasta:
        raise HTTPException(422, "Indica las dos fechas del intervalo")
    if desde and hasta and (desde > hasta or desde == date.min or hasta == date.max):
        raise HTTPException(422, "El intervalo de fechas no es válido")
    inicio = datetime.combine(desde, time.min, MEXICO_TZ).astimezone(UTC) if desde else None
    fin = datetime.combine(hasta + timedelta(days=1), time.min, MEXICO_TZ).astimezone(UTC) if hasta else None
    return desde, hasta, inicio, fin


def _en_intervalo(columna, inicio, fin):
    return and_(columna >= inicio, columna < fin) if inicio else columna.isnot(None)


def _dia(valor):
    return as_mx(valor).date().isoformat()


def _marca(valor):
    return as_mx(valor).isoformat(timespec="minutes")


def _etiquetas(pago, categoria):
    return {
        "folio": getattr(pago, "folio", None) or f"CJ-{pago.id:08d}", "concepto": pago.concepto,
        "area": pago.origen_departamento or "Sin área histórica",
        "categoria_actual": categoria or "Sin categoría en catálogo",
        "usuario": pago.cajero, "periodo": pago.periodo, "medio": MEDIOS.get(pago.medio, pago.medio),
        "estado": pago.estado,
    }


def _aporte(cifras, medio, recibido=0, devuelto=0):
    if medio in ("EFECTIVO", "TRANSFERENCIA", "TARJETA"):
        clave = {"EFECTIVO": "efectivo_centavos", "TRANSFERENCIA": "transferencias_centavos",
                 "TARJETA": "tarjeta_centavos"}[medio]
        cifras[clave] += recibido
    cifras["bruto_centavos"] += recibido
    cifras["devuelto_centavos"] += devuelto
    cifras["neto_centavos"] += recibido - devuelto


def operaciones_reporte(filas, vista, inicio, fin, importe_recibido, existe_evento, filtros):
    fila_pago = _en_intervalo(PagoServicio.creado_en, inicio, fin)
    fila_evento = _en_intervalo(EventoCobranza.fecha, inicio, fin)
    catalogo = filas.outerjoin(ConceptoCobro, PagoServicio.concepto_id == ConceptoCobro.id)
    opciones = {
        "concepto_id": [{"valor": id_, "nombre": nombre} for id_, nombre in catalogo.with_entities(
            PagoServicio.concepto_id, PagoServicio.concepto).distinct().order_by(PagoServicio.concepto).all()],
        "area": [valor for valor, in filas.with_entities(PagoServicio.origen_departamento).filter(
            PagoServicio.origen_departamento.isnot(None)).distinct().order_by(PagoServicio.origen_departamento)],
        "categoria": [valor for valor, in catalogo.with_entities(ConceptoCobro.categoria).filter(
            ConceptoCobro.categoria.isnot(None)).distinct().order_by(ConceptoCobro.categoria)],
        "cajero": [valor for valor, in filas.with_entities(PagoServicio.cajero).distinct().order_by(PagoServicio.cajero)],
    }
    columnas_filtro = {"concepto_id": PagoServicio.concepto_id, "area": PagoServicio.origen_departamento,
                       "categoria": ConceptoCobro.categoria, "cajero": PagoServicio.cajero,
                       "medio": PagoServicio.medio, "periodo": PagoServicio.periodo}
    catalogo = catalogo.filter(*(columnas_filtro[k] == v for k, v in filtros.items() if v is not None))
    ingresos = sum((importe_recibido(medio) for medio in ("EFECTIVO", "TRANSFERENCIA", "TARJETA")), start=0)
    resultado = catalogo.outerjoin(EventoCobranza, and_(
        EventoCobranza.pago_id == PagoServicio.id, EventoCobranza.tipo.in_(EVENTOS), fila_evento,
    )).filter(or_(fila_pago, EventoCobranza.id.isnot(None))).with_entities(
        PagoServicio, ConceptoCobro.categoria, ingresos, fila_pago, EventoCobranza,
        existe_evento("RECTIFICACION"),
    ).order_by(PagoServicio.id, EventoCobranza.id)

    total = defaultdict(int)
    grupos = defaultdict(lambda: defaultdict(int))
    dias = defaultdict(lambda: defaultdict(int))
    medios = defaultdict(lambda: defaultdict(int))
    estudiantes = defaultdict(set)
    historico = []
    eventos = []
    cuentas_eventos = defaultdict(int)
    ultima_id = None
    for pago, categoria, recibido, emitido, evento, rectificacion_explicita in resultado.yield_per(250):
        etiquetas = _etiquetas(pago, categoria)
        beneficio = pago.beneficio or {}
        if vista == "conceptos":
            grupo = (etiquetas["concepto"], etiquetas["area"], etiquetas["categoria_actual"], pago.concepto_id)
        elif vista == "areas":
            grupo = (etiquetas["area"], etiquetas["categoria_actual"])
        else:
            grupo = (beneficio.get("nombre") or "Beneficio histórico sin nombre", pago.concepto, pago.estado,
                     beneficio.get("clave") or "")
        if pago.id != ultima_id and emitido:
            ultima_id = pago.id
            total["recibos"] += 1
            total["cancelados"] += pago.estado == "CANCELADO"
            total["vigentes"] += pago.estado != "CANCELADO"
            total["pendientes"] += pago.estado == "CANCELACION_PENDIENTE"
            total["reaplicaciones"] += bool(pago.reaplicado)
            total["exentos"] += pago.medio == "EXENTO"
            dia = _dia(pago.creado_en)
            for cifras in (total, dias[dia], medios[pago.medio]):
                _aporte(cifras, pago.medio, recibido=recibido)
            if vista == "resumen":
                historico.append({**etiquetas, "fecha": _marca(pago.creado_en),
                                  "tipo": "Recibo reaplicado" if pago.reaplicado else "Recibo emitido",
                                  "importe_centavos": pago.importe_centavos, "neto_centavos": recibido})
            if vista in ("conceptos", "areas") or (vista == "beneficios" and beneficio and not pago.reaplicado):
                cifras = grupos[grupo]
                cifras["recibos"] += 1
                cifras["exentos"] += pago.medio == "EXENTO"
                if not pago.reaplicado:
                    original = beneficio.get("tarifa_centavos") if beneficio else pago.importe_centavos
                    cifras["sin_importe_original"] += original is None
                    cifras["original_centavos"] += original or 0
                    cifras["descuento_centavos"] += beneficio.get("descuento_centavos", 0)
                if vista == "beneficios":
                    estudiantes[grupo].add(pago.matricula)
                _aporte(cifras, pago.medio, recibido=recibido)
        if evento is not None:
            tipo = EVENTOS[evento.tipo]
            historica = (evento.tipo == "AUTORIZACION" and not rectificacion_explicita and recibido == 0
                         and not pago.reaplicado and pago.importe_centavos > 0 and pago.medio in ("EFECTIVO", "TRANSFERENCIA"))
            if historica:
                tipo += " · recepción rectificada"
                cuentas_eventos["RECTIFICACION"] += 1
            cuentas_eventos[evento.tipo] += 1
            devuelto = (evento.importe_centavos or 0) if evento.tipo in DEVOLUCIONES else 0
            medio_evento = {"DEVOLUCION": "EFECTIVO", "DEVOLUCION_BANCARIA": "TRANSFERENCIA"}.get(evento.tipo, pago.medio)
            if evento.tipo in DEVOLUCIONES:
                for cifras in (total, dias[_dia(evento.fecha)], medios[medio_evento]):
                    _aporte(cifras, medio_evento, devuelto=devuelto)
                if vista in ("conceptos", "areas"):
                    _aporte(grupos[grupo], medio_evento, devuelto=devuelto)
            if vista in ("resumen", "cancelaciones"):
                monto = evento.importe_centavos
                if monto is None and (historica or evento.tipo == "RECTIFICACION"):
                    monto = pago.importe_centavos
                eventos.append({**etiquetas, "fecha": _marca(evento.fecha), "tipo": tipo, "autor": evento.usuario,
                                "importe_centavos": monto, "neto_centavos": -devuelto})
    historico = sorted(historico + eventos, key=lambda r: (r["fecha"], r["folio"]), reverse=True)
    if vista == "resumen":
        columnas, datos = DETALLE | {"autor": "Registró el evento", "estado": "Estado documental"}, historico
    elif vista == "cancelaciones":
        columnas, datos = DETALLE | {"autor": "Registró el evento"}, sorted(eventos, key=lambda r: r["fecha"], reverse=True)
    else:
        dimensiones = {
            "conceptos": {"concepto": "Concepto histórico", "area": "Área histórica", "categoria_actual": "Categoría actual (referencia)"},
            "areas": {"area": "Área histórica", "categoria_actual": "Categoría actual (referencia)"},
            "beneficios": {"beneficio": "Beneficio histórico", "concepto": "Concepto", "estado": "Estado documental"},
        }[vista]
        valores = AGRUPADO if vista != "beneficios" else {
            "recibos": "Aplicaciones", "estudiantes": "Estudiantes distintos", "original_centavos": "Tarifa histórica",
            "sin_importe_original": "Tarifa no registrada", "descuento_centavos": "Descuento documentado",
            "bruto_centavos": "Efectivamente recibido", "exentos": "Servicios cubiertos",
        }
        columnas = dimensiones | valores
        datos = [dict(zip(dimensiones, grupo)) | {k: (len(estudiantes[grupo]) if k == "estudiantes" else cifras[k]) for k in valores}
                 for grupo, cifras in sorted(grupos.items())]
    if vista == "cancelaciones":
        cifras = [(etiqueta, cuentas_eventos[k], False) for k, etiqueta in EVENTOS.items()]
        cifras.append(("Importe devuelto", total["devuelto_centavos"], True))
    elif vista == "beneficios":
        cifras = [(valores[k], sum(f[k] for f in datos), k.endswith("_centavos"))
                  for k in ("recibos", "original_centavos", "descuento_centavos", "bruto_centavos", "exentos")]
        cifras += [
            (INDICADORES_DOCUMENTALES["descuento_vigente_centavos"],
             sum(f["descuento_centavos"] for f in datos if f["estado"] != "CANCELADO"), True),
            (INDICADORES_DOCUMENTALES["descuento_cancelado_centavos"],
             sum(f["descuento_centavos"] for f in datos if f["estado"] == "CANCELADO"), True),
            ("Estudiantes distintos", len(set().union(*estudiantes.values())), False),
        ]
    else:
        cifras = [(etiqueta, total[k], k.endswith("_centavos")) for k, etiqueta in CIFRAS.items()]
        if vista == "resumen":
            cifras += [("Rectificaciones de recepción", cuentas_eventos["RECTIFICACION"], False),
                       ("Eventos de devolución ejecutada", sum(cuentas_eventos[tipo] for tipo in DEVOLUCIONES), False)]
    return {"columnas": columnas, "filas": datos, "opciones": opciones,
            "indicadores": [{"etiqueta": etiqueta, "valor": valor, "moneda": moneda} for etiqueta, valor, moneda in cifras],
            "serie": [{"fecha": dia, **{k: valores[k] for k in ("bruto_centavos", "devuelto_centavos", "neto_centavos")}}
                      for dia, valores in sorted(dias.items())] if vista == "resumen" else [],
            "medios": [{"medio": MEDIOS.get(medio, medio),
                        **{k: valores[k] for k in ("bruto_centavos", "devuelto_centavos", "neto_centavos")}}
                       for medio, valores in sorted(medios.items())] if vista == "resumen" else []}


def reporte_cortes(consulta, inicio, fin, titular, serializar):
    consulta = consulta.filter(_en_intervalo(TurnoCaja.cerrado_en, inicio, fin))
    titulares = [valor for valor, in consulta.with_entities(TurnoCaja.cajero).distinct().order_by(TurnoCaja.cajero)]
    if titular:
        consulta = consulta.filter(TurnoCaja.cajero == titular)
    filas = []
    for turno in consulta.order_by(TurnoCaja.cerrado_en.desc(), TurnoCaja.id.desc()):
        oficial = bool(turno.corte_snapshot)
        valores = serializar(turno) if oficial else {"folio": f"TC-{turno.id:06d}", "contado_centavos": turno.contado_centavos}
        diferencia = valores["diferencia_centavos"] if oficial else None
        minutos = minutos_turno(turno.abierto_en, turno.cerrado_en)
        filas.append({"id": turno.id, "folio": valores["folio"], "titular": turno.cajero,
                      "duracion": formato_duracion_turno(minutos), "duracion_minutos": minutos,
                      "apertura": _marca(turno.abierto_en), "cierre": _marca(turno.cerrado_en),
                      "esperado_centavos": valores["esperado_centavos"] if oficial else None,
                      "contado_centavos": valores["contado_centavos"],
                      "faltante_centavos": max(-diferencia, 0) if oficial else None,
                      "sobrante_centavos": max(diferencia, 0) if oficial else None,
                      "transferencias_centavos": valores["transferencias_centavos"] if oficial else None,
                      "resultado": ("Faltante" if diferencia < 0 else "Sobrante" if diferencia > 0 else "Caja cuadrada")
                      if oficial else "No registrado al cierre"})
    columnas = {"folio": "Folio", "titular": "Titular", "apertura": "Apertura", "cierre": "Cierre",
                "duracion": "Duración", "esperado_centavos": "Efectivo esperado", "contado_centavos": "Efectivo contado",
                "faltante_centavos": "Faltante", "sobrante_centavos": "Sobrante",
                "transferencias_centavos": "Transferencias vinculadas", "resultado": "Resultado"}
    indicadores = [{"etiqueta": "Cortes", "valor": len(filas), "moneda": False}]
    indicadores.extend({"etiqueta": columnas[k], "valor": sum(f[k] for f in filas if f[k] is not None), "moneda": True}
                       for k in ("faltante_centavos", "sobrante_centavos") if any(f[k] is not None for f in filas))
    return {"columnas": columnas, "filas": filas, "indicadores": indicadores, "opciones": {"titular": titulares}}
