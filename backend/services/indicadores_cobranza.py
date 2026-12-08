from sqlalchemy import case, func

from models.cobranza import PagoServicio


INDICADORES_DOCUMENTALES = {
    "emitidos": "Recibos emitidos",
    "vigentes": "Recibos vigentes",
    "cancelados": "Recibos cancelados",
    "pendientes": "Vigentes con cancelación pendiente",
    "exentos": "Recibos exentos",
    "reaplicaciones": "Recibos por reaplicación",
    "descuento_vigente_centavos": "Descuentos en recibos vigentes",
    "descuento_cancelado_centavos": "Descuentos en recibos cancelados",
}


def indicadores_documentales(filas):
    """Resume la consulta de recibos antes de paginar y sin unir filas de eventos."""
    cancelado = PagoServicio.estado == "CANCELADO"
    descuento = tipo_descuento_documental()
    columnas = (
        func.count(PagoServicio.id),
        func.count(case((~cancelado, 1))),
        func.count(case((cancelado, 1))),
        func.count(case((PagoServicio.estado == "CANCELACION_PENDIENTE", 1))),
        func.count(case((PagoServicio.medio == "EXENTO", 1))),
        func.count(case((PagoServicio.reaplicado.is_(True), 1))),
        func.coalesce(func.sum(case((~cancelado, descuento), else_=0)), 0),
        func.coalesce(func.sum(case((cancelado, descuento), else_=0)), 0),
    )
    return dict(zip(INDICADORES_DOCUMENTALES, filas.with_entities(*columnas).one()))


def tipo_descuento_documental():
    return case((PagoServicio.reaplicado.is_(False),
                 PagoServicio.beneficio["descuento_centavos"].as_integer()), else_=0)


def documentales_del_corte(snapshot):
    resumen = snapshot["resumen"]
    if "documentales" in resumen:
        return resumen["documentales"]
    recibos = snapshot.get("movimientos", {}).get("recibos")
    if recibos is None or len(recibos) != resumen.get("recibos"):
        return {}
    estados = [recibo.get("estado") for recibo in recibos]
    folios = {recibo.get("id") for recibo in recibos}
    if None in folios or len(folios) != len(recibos) or not set(estados) <= {
        "REGISTRADO", "CANCELADO", "CANCELACION_PENDIENTE",
    }:
        return {}
    return {"emitidos": len(estados), "vigentes": len(estados) - estados.count("CANCELADO"),
            "cancelados": estados.count("CANCELADO"), "pendientes": estados.count("CANCELACION_PENDIENTE"),
            "exentos": resumen.get("exenciones")}
