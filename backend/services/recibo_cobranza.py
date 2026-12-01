from io import BytesIO
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfgen.canvas import Canvas
from reportlab.platypus import Image, KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from services.timezone import as_mx

LOGO = Path(__file__).resolve().parents[1] / "assets" / "tutoria" / "utecan_logo.jpg"
VERDE = colors.HexColor("#075B47")
TEXTO = colors.HexColor("#172B27")
SECUNDARIO = colors.HexColor("#435A53")
BORDE = colors.HexColor("#CCDAD4")
CLARO = colors.HexColor("#EDF6F1")
MEDIOS = {"EFECTIVO": "Efectivo", "TRANSFERENCIA": "Transferencia", "TARJETA": "Tarjeta", "EXENTO": "Exención de pago"}
MOTIVOS_CANCELACION = {
    "CONCEPTO_INCORRECTO": "Concepto incorrecto", "ALUMNO_INCORRECTO": "Estudiante incorrecto",
    "DUPLICADO": "Pago duplicado", "IMPORTE_INCORRECTO": "Importe incorrecto",
    "DESCUENTO_INCORRECTO": "Descuento incorrecto", "METODO_INCORRECTO": "Método de pago incorrecto",
    "SERVICIO_NO_REALIZADO": "Servicio no realizado", "OTRO": "Otro motivo",
}

UNIDADES = (
    "cero", "un", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve",
    "diez", "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete",
    "dieciocho", "diecinueve", "veinte", "veintiún", "veintidós", "veintitrés",
    "veinticuatro", "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve",
)
DECENAS = ("", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa")
CENTENAS = ("", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos",
            "seiscientos", "setecientos", "ochocientos", "novecientos")


def _numero_con_letra(numero):
    if numero < 30:
        return UNIDADES[numero]
    if numero < 100:
        decena, resto = divmod(numero, 10)
        return DECENAS[decena] + (" y " + UNIDADES[resto] if resto else "")
    if numero == 100:
        return "cien"
    if numero < 1_000:
        centena, resto = divmod(numero, 100)
        return CENTENAS[centena] + (" " + _numero_con_letra(resto) if resto else "")
    if numero < 1_000_000:
        miles, resto = divmod(numero, 1_000)
        prefijo = "mil" if miles == 1 else _numero_con_letra(miles) + " mil"
    else:
        millones, resto = divmod(numero, 1_000_000)
        prefijo = "un millón" if millones == 1 else _numero_con_letra(millones) + " millones"
    return prefijo + (" " + _numero_con_letra(resto) if resto else "")


def importe_con_letra(centavos):
    enteros, fraccion = divmod(centavos, 100)
    moneda = "peso" if enteros == 1 else "pesos"
    if enteros >= 1_000_000 and enteros % 1_000_000 == 0:
        moneda = "de pesos"
    return f"{_numero_con_letra(enteros)} {moneda} {fraccion:02d}/100 M.N.".upper()


def _pesos(centavos):
    enteros, fraccion = divmod(centavos, 100)
    return f"${enteros:,}.{fraccion:02d}"


class _HojaA4(Canvas):
    def __init__(self, *args, formato, **kwargs):
        super().__init__(*args, **kwargs)
        self.formato = formato

    def showPage(self):
        ancho, alto = A4
        escala = (ancho - 40) / 576
        x = (ancho - 612 * escala) / 2
        original_y = alto - 20 - 396 * escala
        self.endForm()
        self.setPageSize(A4)
        posiciones = [(original_y, "ORIGINAL · ESTUDIANTE")]
        if self.formato == "a4-doble":
            posiciones.append((alto / 2 - 20 - 396 * escala, "COPIA · CAJA"))
            self.setStrokeColor(BORDE)
            self.setDash(4, 3)
            self.line(20, alto / 2, ancho - 20, alto / 2)
            self.setDash()
        for y, leyenda in posiciones:
            self.saveState()
            self.translate(x, y)
            self.scale(escala, escala)
            self.doForm(f"recibo-{self.getPageNumber()}")
            self.restoreState()
            self.setFont("Helvetica-Bold", 8)
            self.setFillColor(VERDE)
            self.drawString(x + 18 * escala, y + 2, leyenda)
        super().showPage()


def generar_recibo_pdf(recibo, formato="a4-horizontal"):
    buffer = BytesIO()
    compacto = formato != "a4-horizontal"
    hoja_a4 = formato in {"a4-individual", "a4-doble"}
    doc = SimpleDocTemplate(
        buffer, pagesize=(612, 396) if compacto else landscape(A4),
        leftMargin=12 if compacto else 22, rightMargin=12 if compacto else 22,
        topMargin=18 if compacto else 27, bottomMargin=29 if compacto else 52,
        title=f"Recibo de pago {recibo['folio']}",
        author="Universidad Tecnológica de Candelaria",
    )
    normal = ParagraphStyle("Recibo", fontName="Helvetica", fontSize=9 if compacto else 11,
                            leading=11 if compacto else 14, textColor=TEXTO)
    etiqueta = ParagraphStyle("Etiqueta", parent=normal, fontSize=8 if compacto else 9,
                              leading=10 if compacto else 12, textColor=SECUNDARIO)
    negrita = ParagraphStyle("Valor", parent=normal, fontName="Helvetica-Bold")
    universidad = ParagraphStyle("Universidad", parent=negrita, fontSize=12 if compacto else 15,
                                 leading=15 if compacto else 18)
    titulo = ParagraphStyle("Título", parent=negrita, fontSize=15 if compacto else 20,
                            leading=18 if compacto else 24, textColor=VERDE)
    total = ParagraphStyle("Total", parent=titulo, fontSize=17 if compacto else 23,
                           leading=20 if compacto else 26, alignment=2)
    centro = ParagraphStyle("Centro", parent=etiqueta, alignment=1)
    firma_nombre = ParagraphStyle("Firma", parent=negrita, alignment=1)
    folio = ParagraphStyle("Folio", parent=negrita, fontSize=12 if compacto else 15,
                           leading=15 if compacto else 18, alignment=1, textColor=VERDE)
    estado = ParagraphStyle("Estado", parent=folio, fontSize=9 if compacto else 11, leading=13)
    derecha = ParagraphStyle("Derecha", parent=normal, alignment=2)
    cabecera = ParagraphStyle("Cabecera", parent=negrita, textColor=colors.white)
    cabecera_derecha = ParagraphStyle("Cabecera derecha", parent=cabecera, alignment=2)

    def p(valor, estilo=normal):
        return Paragraph(escape(str(valor)), estilo)

    ancho = doc.width - 12

    def tabla(filas, proporciones, reglas=()):
        resultado = Table(filas, colWidths=[ancho * parte for parte in proporciones], hAlign="LEFT")
        resultado.setStyle(TableStyle([
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("TOPPADDING", (0, 0), (-1, -1), 4 if compacto else 6),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4 if compacto else 6),
            *reglas,
        ]))
        return resultado

    def recuadro(contenido, ancho_celda, marco=False):
        caja = Table([[contenido]], colWidths=[ancho_celda], cornerRadii=[4] * 4)
        reglas = [("BACKGROUND", (0, 0), (-1, -1), CLARO)]
        if marco:
            reglas.append(("BOX", (0, 0), (-1, -1), .6, VERDE))
        caja.setStyle(TableStyle(reglas))
        return caja

    logo = Image(str(LOGO), width=113 if compacto else 142, height=36 if compacto else 44,
                 kind="proportional") if LOGO.is_file() else p("UTECAN", universidad)
    departamento = recibo.get("departamento")
    if not departamento or departamento.casefold() == "direccion de administracion y finanzas":
        departamento = "Dirección de Administración y Finanzas"
    encabezado = tabla(
        [[logo, [p("Universidad Tecnológica de Candelaria", universidad),
                 p(departamento, etiqueta)],
          recuadro([p("FOLIO DE RECIBO", centro), p(recibo["folio"], folio)], ancho * .22 - 12, marco=True)]],
        [.23, .55, .22],
        [("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("LINEBELOW", (0, 0), (-1, 0), .7, VERDE)],
    )
    fecha = as_mx(recibo["fecha"]).strftime("%d/%m/%Y · %H:%M h")
    estado_pago = {"CANCELADO": "CANCELADO", "CANCELACION_PENDIENTE": "CANCELACIÓN PENDIENTE"}.get(
        recibo.get("estado"), "EXENCIÓN APLICADA" if recibo["medio"] == "EXENTO" else "PAGO REGISTRADO")
    identificacion = tabla(
        [[[p("RECIBO INTERNO DE PAGO", titulo), p(f"Fecha del pago: {fecha}", etiqueta)],
          recuadro(p(estado_pago, estado), ancho * .22 - 12)]],
        [.78, .22],
        [("VALIGN", (1, 0), (1, 0), "MIDDLE")],
    )
    estudiante = tabla(
        [[p("DATOS DEL ESTUDIANTE", negrita), "", ""],
         [[p("Nombre del estudiante", etiqueta), p(recibo["alumno"], negrita)],
          [p("Matrícula", etiqueta), p(recibo["matricula"], negrita)],
          [p("Periodo escolar", etiqueta), p(recibo["periodo"], negrita)]]],
        [.50, .27, .23],
        [("SPAN", (0, 0), (2, 0)), ("BACKGROUND", (0, 0), (-1, 0), CLARO)],
    )
    pagado = _pesos(recibo["importe_centavos"])
    beneficio = recibo.get("beneficio")
    tarifa = _pesos(beneficio["tarifa_centavos"]) if beneficio else pagado
    conceptos = tabla(
        [[p("CONCEPTO", cabecera), p("CANT.", cabecera_derecha),
          p("PRECIO UNIT.", cabecera_derecha), p("IMPORTE", cabecera_derecha)],
         [p(recibo["concepto"]), p("1", derecha), p(tarifa, derecha), p(tarifa, derecha)]],
        [.55, .10, .17, .18],
        [("BACKGROUND", (0, 0), (-1, 0), VERDE), ("BACKGROUND", (0, 1), (-1, 1), CLARO)],
    )
    resumen = tabla(
        [[[p("IMPORTE CON LETRA", etiqueta), p(importe_con_letra(recibo["importe_centavos"]), negrita)],
          p("TOTAL PAGADO", negrita), p(pagado, total)]],
        [.61, .15, .24],
        [("BACKGROUND", (1, 0), (2, 0), CLARO), ("VALIGN", (1, 0), (2, 0), "MIDDLE")],
    )
    campos_pago = [("Forma de pago", MEDIOS.get(recibo["medio"], recibo["medio"]))]
    if cancelacion := recibo.get("cancelacion"):
        if motivo := MOTIVOS_CANCELACION.get(cancelacion["motivo"]):
            campos_pago.append(("Motivo de cancelación", motivo))
        if cancelacion["solicitante"]:
            campos_pago.append(("Solicitó cancelación", cancelacion["solicitante"]))
        if cancelacion["autorizador"]:
            campos_pago.append(("Autorizó cancelación", cancelacion["autorizador"]))
        if cancelacion["fecha"]:
            campos_pago.append(("Fecha de cancelación", as_mx(cancelacion["fecha"]).strftime("%d/%m/%Y %H:%M")))
    if beneficio:
        campos_pago.append(("Beneficio", beneficio["nombre"]))
        campos_pago.append(("Descuento", _pesos(beneficio["descuento_centavos"])))
    if recibo["referencia"]:
        campos_pago.append(("Referencia bancaria" if recibo["medio"] == "TRANSFERENCIA" else "Referencia", recibo["referencia"]))
    if recibo.get("reaplicado"):
        campos_pago.append(("Saldo reaplicado", pagado))
        campos_pago.append(("Folio original", f"CJ-{recibo['reemplaza_id']:08d}"))
    elif recibo["medio"] == "TRANSFERENCIA":
        campos_pago.append(("Importe transferido", pagado))
        if recibo.get("transferencia_verificada"):
            campos_pago.append(("Verificación", "Confirmada por el operador"))
    if recibo["medio"] == "EFECTIVO" and not recibo.get("reaplicado"):
        campos_pago.extend([
            ("Efectivo recibido", _pesos(recibo["recibido_centavos"])),
            ("Cambio entregado", _pesos(recibo["cambio_centavos"])),
        ])
    ancho_pago = ancho * .38 - 12
    pago = Table([[p(campo, etiqueta), p(valor, negrita)] for campo, valor in campos_pago],
                 colWidths=[ancho_pago * .48, ancho_pago * .52], hAlign="LEFT")
    pago.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("TOPPADDING", (0, 0), (-1, -1), 0), ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
    ]))
    firma = [p("Registró", centro), p(recibo["cajero"], firma_nombre),
             Spacer(1, 9 if compacto else 15), p("________________________________", centro),
             p("Firma del responsable de caja", centro)]
    url = recibo.get("verificacion_url")
    filas_administrativas = [[pago, firma]]
    anchos_administrativos = [.58, .42]
    if url:
        lado = 66 if compacto else 76
        codigo = Drawing(lado, lado)
        codigo.hAlign = "CENTER"
        codigo.add(QrCodeWidget(url, barWidth=lado, barHeight=lado, barBorder=4, barLevel="M"))
        filas_administrativas = [[pago, [codigo, p("Escanea para verificar", centro), p("en SIGA UTECAN", centro)], firma]]
        anchos_administrativos = [.38, .24, .38]
    administracion = tabla(
        filas_administrativas, anchos_administrativos,
        [("LINEABOVE", (0, 0), (-1, -1), .6, BORDE), ("ALIGN", (1, 0), (1, 0), "CENTER")],
    )

    def decorar(canvas, documento):
        if hoja_a4:
            canvas.beginForm(f"recibo-{documento.page}", 0, 0, *documento.pagesize)
        ancho_pagina, alto_pagina = documento.pagesize
        canvas.setFillColor(VERDE)
        margen = documento.leftMargin + 6
        canvas.rect(margen, alto_pagina - (14 if compacto else 22), ancho, 4, fill=1, stroke=0)
        canvas.setFillColor(CLARO)
        canvas.rect(margen, 8 if compacto else 18, ancho, 17 if compacto else 23, fill=1, stroke=0)
        canvas.setFont("Helvetica", 7 if compacto else 9)
        canvas.setFillColor(SECUNDARIO)
        pie_y = 13 if compacto else 26
        leyenda = "Comprobante interno de pago"
        if recibo.get("estado") == "CANCELADO":
            canvas.setFillColor(colors.HexColor("#A32A2A"))
            leyenda = "CANCELADO · SIN VALIDEZ COMO COMPROBANTE VIGENTE"
        elif recibo.get("reimpresion"):
            leyenda += " · REIMPRESIÓN"
        canvas.drawString(margen + 6, pie_y, leyenda)
        canvas.drawRightString(ancho_pagina - margen - 6, pie_y, f"SIGA UTECAN | {recibo['folio']} | Página {documento.page}")

    espacio = 4 if compacto else 8
    opciones_canvas = {"canvasmaker": lambda *args, **kwargs: _HojaA4(*args, formato=formato, **kwargs)} if hoja_a4 else {}
    doc.build([
        encabezado, Spacer(1, espacio), identificacion, Spacer(1, espacio), estudiante, Spacer(1, espacio),
        conceptos, Spacer(1, espacio), KeepTogether([resumen, Spacer(1, espacio), administracion]),
    ], onFirstPage=decorar, onLaterPages=decorar, **opciones_canvas)
    return buffer.getvalue()
