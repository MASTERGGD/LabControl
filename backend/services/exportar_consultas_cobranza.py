from datetime import datetime

from services.duracion_caja import formato_duracion_turno, minutos_turno
from services.indicadores_cobranza import INDICADORES_DOCUMENTALES
from services.recibo_cobranza import MEDIOS, MOTIVOS_CANCELACION
from services.timezone import as_mx


ESTADOS = {"REGISTRADO": "Registrado", "CANCELADO": "Cancelado", "CANCELACION_PENDIENTE": "Cancelación pendiente",
           "PENDIENTE": "Pendiente", "AUTORIZADA": "Autorizada", "RECHAZADA": "Rechazada"}


def folio_pago(pago):
    return getattr(pago, "folio", None) or f"CJ-{pago.id:08d}"


def marca(valor):
    if isinstance(valor, str):
        valor = datetime.fromisoformat(valor)
    return as_mx(valor).isoformat(timespec="minutes") if valor else None


def documento(titulo, columnas, filas, filtros, indicadores=(), notas=()):
    return {"titulo": titulo, "columnas": columnas, "filas": filas,
            "filtros": {k: v for k, v in filtros.items() if v is not None and v != ""},
            "indicadores": [{"etiqueta": k, "valor": v, "moneda": m} for k, v, m in indicadores],
            "notas": list(notas)}


def historial_operativo(pagos, filtros, ingresos, resumen, documentales):
    columnas = {"fecha": "Fecha de emisión", "folio": "Folio", "concepto": "Concepto", "area": "Área registrada",
                "periodo": "Periodo escolar", "usuario": "Usuario", "medio": "Método", "turno": "Caja vinculada",
                "importe_centavos": "Importe documental", "descuento_centavos": "Descuento",
                "estado": "Estado documental", "aplicado": "Saldo reaplicado"}
    filas = [{"fecha": marca(p.creado_en), "folio": folio_pago(p), "concepto": p.concepto,
              "area": p.origen_departamento, "periodo": p.periodo, "usuario": p.cajero,
              "medio": MEDIOS.get(p.medio, p.medio), "turno": f"TC-{p.turno_id:06d}" if p.turno_id else None,
              "importe_centavos": p.importe_centavos, "descuento_centavos": (p.beneficio or {}).get("descuento_centavos"),
              "estado": ESTADOS.get(p.estado, p.estado), "aplicado": "Sí" if p.reaplicado else "No"} for p in pagos]
    claves = [("Ingresos brutos recibidos", "bruto_centavos"), ("Efectivo recibido", "efectivo_centavos"),
              ("Transferencias registradas", "transferencias_centavos"), ("Tarjeta recibida", "tarjeta_centavos"),
              ("Devoluciones ejecutadas", "devuelto_centavos"), ("Ingresos netos", "neto_centavos")]
    return documento("Historial de pagos", columnas, filas, filtros,
                     [(titulo, ingresos[clave], True) for titulo, clave in claves] + [
                         ("Importe documental", resumen["importe_centavos"], True),
                         *((nombre, documentales[k], k.endswith("_centavos"))
                           for k, nombre in INDICADORES_DOCUMENTALES.items()),
                         ("Recibos con recepción rectificada", documentales["rectificaciones"], False),
                         ("Eventos de devolución ejecutada", ingresos["devoluciones_ejecutadas"], False),
                     ], ["La fecha filtra los recibos emitidos. Las devoluciones corresponden a esos recibos al consultar.",
                         "Los importes documentales incluyen recibos corregidos. Los descuentos por estado se cuentan en el recibo original. Las reaplicaciones no duplican ingresos ni descuentos."])


def bandeja_operativa(resultados, devoluciones, estado):
    estados = {"PENDIENTE": "Pendientes", "AUTORIZADA": "Autorizadas", "RECHAZADA": "Rechazadas"}
    columnas = {"folio": "Folio", "fecha": "Solicitud de cancelación", "concepto": "Concepto",
                "medio": "Método", "estado": "Estado", "motivo": "Motivo", "solicitante": "Solicitante",
                "importe_centavos": "Importe documental", "fecha_devolucion": "Devolución ejecutada",
                "devuelto_efectivo_centavos": "Devuelto en efectivo", "devuelto_banco_centavos": "Devuelto por banco"}
    filas = []
    for pago, solicitud in resultados:
        efectivo, banco, fecha = devoluciones.get(pago.id, (0, 0, None))
        filas.append({"folio": folio_pago(pago), "fecha": marca(solicitud.fecha), "concepto": pago.concepto,
                      "medio": MEDIOS.get(pago.medio, pago.medio), "estado": ESTADOS[estado],
                      "motivo": MOTIVOS_CANCELACION.get(solicitud.motivo, solicitud.motivo), "solicitante": solicitud.usuario,
                      "importe_centavos": pago.importe_centavos, "fecha_devolucion": marca(fecha),
                      "devuelto_efectivo_centavos": efectivo, "devuelto_banco_centavos": banco})
    return documento("Cancelaciones y devoluciones", columnas, filas, {"Estado de las solicitudes": estados[estado]},
                     [("Solicitudes consultadas", len(filas), False),
                      ("Devuelto en efectivo", sum(f["devuelto_efectivo_centavos"] for f in filas), True),
                      ("Devuelto por banco", sum(f["devuelto_banco_centavos"] for f in filas), True)],
                     ["Las solicitudes y cancelaciones identifican el estado del recibo. Solo se muestran como devoluciones las ya ejecutadas."])


def cortes_operativos(cortes, filtros):
    columnas = {"folio": "Folio", "cajero": "Titular", "apertura": "Apertura", "cierre": "Cierre",
                "duracion": "Duración", "esperado_centavos": "Efectivo esperado", "contado_centavos": "Efectivo contado",
                "diferencia_centavos": "Diferencia", "transferencias_centavos": "Transferencias vinculadas",
                "resultado": "Resultado"}
    filas = []
    for corte in cortes:
        diferencia = corte["diferencia_centavos"]
        resultado = "No registrado al cierre" if diferencia is None else (
            "Faltante" if diferencia < 0 else "Sobrante" if diferencia > 0 else "Caja cuadrada")
        if corte.get("historico_incompleto"):
            resultado = "No registrado al cierre"
            corte = {**corte, "esperado_centavos": None, "diferencia_centavos": None, "transferencias_centavos": None}
        minutos = minutos_turno(corte["abierto_en"], corte["cerrado_en"])
        filas.append({**{k: corte[k] for k in columnas if k in corte}, "apertura": marca(corte["abierto_en"]),
                      "duracion": formato_duracion_turno(minutos), "duracion_minutos": minutos,
                      "cierre": marca(corte["cerrado_en"]), "resultado": resultado})
    return documento("Historial de cortes de caja", columnas, filas, filtros, [("Cortes consultados", len(filas), False)],
                     ["Las transferencias se muestran como información complementaria. Los cortes históricos identificados conservan la lectura disponible."])


def movimientos_operativos(turno, movimientos, al_cierre):
    columnas = {"fecha": "Fecha", "folio": "Recibo", "concepto": "Concepto", "tipo": "Movimiento",
                "medio": "Método", "usuario": "Usuario", "importe_centavos": "Importe del registro", "estado": "Estado"}
    filas = [{**{k: p.get(k) for k in columnas}, "fecha": marca(p["fecha"]),
              "medio": MEDIOS.get(p["medio"], p["medio"]), "usuario": p.get("cajero"),
              "estado": ESTADOS.get(p["estado"], p["estado"]), "tipo": "Recibo"} for p in movimientos["recibos"]]
    for clave, etiqueta in (("devoluciones", "Devolución en efectivo"), ("rectificaciones", "Rectificación de recepción")):
        for e in movimientos[clave]:
            filas.append({**{k: e.get(k) for k in columnas}, "fecha": marca(e["fecha"]), "tipo": etiqueta,
                          "medio": MEDIOS.get(e.get("medio"), e.get("medio")) if clave == "rectificaciones" else "Efectivo"})
    filas.sort(key=lambda fila: (fila["fecha"], fila["folio"]), reverse=True)
    vista = "Composición confirmada al cierre" if al_cierre and not turno.get("historico_incompleto") else (
        "Caja activa · consulta al momento de generar" if not turno["cerrado_en"] else "Turno cerrado · movimientos disponibles")
    claves = [("Fondo inicial", "fondo_centavos"), ("Cobros en efectivo", "cobros_centavos"),
              ("Devoluciones en efectivo", "devoluciones_centavos"), ("Efectivo esperado", "esperado_centavos"),
              ("Transferencias vinculadas", "transferencias_centavos")]
    return documento("Consulta de movimientos de caja", columnas, filas,
                     {"Folio de caja": turno["folio"], "Titular": turno["cajero"], "Vista": vista},
                     [(etiqueta, turno[clave], True) for etiqueta, clave in claves] +
                     [("Recibos vinculados", len(movimientos["recibos"]), False),
                      ("Rectificaciones de recepción", len(movimientos["rectificaciones"]), False),
                      ("Devoluciones en efectivo ejecutadas", len(movimientos["devoluciones"]), False)],
                     ["Consulta operativa. No sustituye el comprobante oficial del corte.",
                      "La lista conserva recibos y eventos por separado. Los importes de sus filas no se totalizan como efectivo físico."])


def tabulador_operativo(conceptos, hoy, q, area, nombre_area, estado):
    columnas = {"clave": "Clave", "nombre": "Concepto", "categoria": "Categoría",
                "origen_departamento": "Área responsable", "importe_centavos": "Tarifa vigente", "estado": "Estado"}
    filas = [{**{k: c[k] for k in columnas if k in c},
              "estado": "Activo" if c["activo"] else "Inactivo"} for c in conceptos
             if (not q or any(q.lower() in (c[k] or "").lower() for k in ("clave", "nombre")))
             and (not area or str(c["origen_departamento_id"] or "sin-area") == area)
             and (not estado or c["activo"] == (estado == "activo"))]
    return documento("Tabulador institucional · servicios y tarifas", columnas, filas,
                     {"Fecha de referencia": hoy.isoformat(), "Concepto o clave": q, "Área responsable": nombre_area,
                      "Estado": estado}, [("Conceptos consultados", len(filas), False)])


def beneficios_operativos(beneficios, conceptos):
    columnas = {"nombre": "Beneficio", "clave": "Clave", "concepto": "Concepto",
                "porcentaje": "Descuento (%)", "modalidad": "Modalidad", "area_responsable": "Área responsable",
                "fecha_inicio": "Inicio de vigencia", "fecha_fin": "Fin de vigencia", "estado": "Estado"}
    filas = [{**{k: b[k] for k in columnas if k in b},
              "concepto": ", ".join(conceptos[id_] for id_ in b["concepto_ids"] if id_ in conceptos) or "Sin conceptos compatibles",
              "modalidad": "Variable" if b["puntos_base"] is None else "Fija",
              "porcentaje": None if b["puntos_base"] is None else b["puntos_base"] / 100,
              "fecha_inicio": b["inicio"].isoformat(), "fecha_fin": b["fin"].isoformat() if b["fin"] else None,
              "estado": "Activo" if b["activo"] else "Inactivo"} for b in beneficios]
    return documento("Catálogo de becas y descuentos", columnas, filas, {"Vista": "Catálogo institucional completo"},
                     [("Beneficios consultados", len(filas), False)])
