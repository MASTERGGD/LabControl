from io import BytesIO
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import Image, KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from services.timezone import as_mx

LOGO = Path(__file__).resolve().parents[1] / "assets" / "tutoria" / "utecan_logo.jpg"
VERDE = colors.HexColor("#075B47")
TEXTO = colors.HexColor("#172B27")
SECUNDARIO = colors.HexColor("#435A53")
BORDE = colors.HexColor("#CCDAD4")
CLARO = colors.HexColor("#EDF6F1")
MEDIOS = {"EFECTIVO": "Efectivo", "TRANSFERENCIA": "Transferencia", "TARJETA": "Tarjeta"}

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


def _importe_con_letra(centavos):
    enteros, fraccion = divmod(centavos, 100)
    moneda = "peso" if enteros == 1 else "pesos"
    if enteros >= 1_000_000 and enteros % 1_000_000 == 0:
        moneda = "de pesos"
    return f"{_numero_con_letra(enteros)} {moneda} {fraccion:02d}/100 M.N.".upper()


def _pesos(centavos):
    enteros, fraccion = divmod(centavos, 100)
    return f"${enteros:,}.{fraccion:02d}"


def generar_recibo_pdf(recibo):
    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer, pagesize=landscape(A4), leftMargin=22, rightMargin=22,
        topMargin=27, bottomMargin=52, title=f"Recibo de pago {recibo['folio']}",
        author="Universidad Tecnológica de Candelaria",
    )
    normal = ParagraphStyle("Recibo", fontName="Helvetica", fontSize=12, leading=16, textColor=TEXTO)
    etiqueta = ParagraphStyle("Etiqueta", parent=normal, fontSize=10, leading=13, textColor=SECUNDARIO)
    negrita = ParagraphStyle("Valor", parent=normal, fontName="Helvetica-Bold")
    universidad = ParagraphStyle("Universidad", parent=negrita, fontSize=17, leading=22)
    titulo = ParagraphStyle("Título", parent=negrita, fontSize=22, leading=28, textColor=VERDE)
    total = ParagraphStyle("Total", parent=titulo, fontSize=26, leading=32, alignment=2)
    centro = ParagraphStyle("Centro", parent=etiqueta, alignment=1)
    folio = ParagraphStyle("Folio", parent=negrita, fontSize=17, leading=22, alignment=1, textColor=VERDE)
    estado = ParagraphStyle("Estado", parent=folio, fontSize=12, leading=16)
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
            ("TOPPADDING", (0, 0), (-1, -1), 8),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
            *reglas,
        ]))
        return resultado

    logo = Image(str(LOGO), width=155, height=49, kind="proportional") if LOGO.is_file() else p("UTECAN", universidad)
    encabezado = tabla(
        [[logo, [p("Universidad Tecnológica de Candelaria", universidad),
                 p(recibo.get("departamento") or "Dirección de Administración y Finanzas", etiqueta)],
          [p("FOLIO DE RECIBO", centro), p(recibo["folio"], folio)]]],
        [.23, .55, .22],
        [("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("BACKGROUND", (2, 0), (2, 0), CLARO),
         ("BOX", (2, 0), (2, 0), .6, VERDE), ("LINEBELOW", (0, 0), (1, 0), .7, VERDE)],
    )
    fecha = as_mx(recibo["fecha"]).strftime("%d/%m/%Y · %H:%M h")
    identificacion = tabla(
        [[[p("RECIBO INTERNO DE PAGO", titulo), p(f"Fecha del pago: {fecha}", etiqueta)],
          p("PAGO REGISTRADO", estado)]],
        [.78, .22],
        [("BACKGROUND", (1, 0), (1, 0), CLARO), ("VALIGN", (1, 0), (1, 0), "MIDDLE")],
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
    conceptos = tabla(
        [[p("CONCEPTO", cabecera), p("CANT.", cabecera_derecha),
          p("PRECIO UNIT.", cabecera_derecha), p("IMPORTE", cabecera_derecha)],
         [p(recibo["concepto"]), p("1", derecha), p(pagado, derecha), p(pagado, derecha)]],
        [.55, .10, .17, .18],
        [("BACKGROUND", (0, 0), (-1, 0), VERDE), ("BACKGROUND", (0, 1), (-1, 1), CLARO)],
    )
    resumen = tabla(
        [[[p("IMPORTE CON LETRA", etiqueta), p(_importe_con_letra(recibo["importe_centavos"]), negrita)],
          p("TOTAL PAGADO", negrita), p(pagado, total)]],
        [.61, .15, .24],
        [("BACKGROUND", (1, 0), (2, 0), CLARO), ("VALIGN", (1, 0), (2, 0), "MIDDLE")],
    )
    pago = [p(f"Forma de pago: {MEDIOS.get(recibo['medio'], recibo['medio'])}")]
    if recibo["referencia"]:
        pago.append(p(f"Referencia: {recibo['referencia']}"))
    if recibo["medio"] == "EFECTIVO":
        pago.extend([
            p(f"Efectivo recibido: {_pesos(recibo['recibido_centavos'])}"),
            p(f"Cambio entregado: {_pesos(recibo['cambio_centavos'])}"),
        ])
    firma = [p("Registró", etiqueta), p(recibo["cajero"], negrita),
             Spacer(1, 26), p("________________________________", centro),
             p("Firma del responsable de caja", centro)]
    url = recibo.get("verificacion_url")
    filas_administrativas = [[pago, firma]]
    anchos_administrativos = [.58, .42]
    if url:
        codigo = Drawing(76, 76)
        codigo.hAlign = "CENTER"
        codigo.add(QrCodeWidget(url, barWidth=76, barHeight=76, barBorder=4, barLevel="M"))
        filas_administrativas = [[pago, [codigo, p("Escanea para verificar en SIGA", centro)], firma]]
        anchos_administrativos = [.40, .18, .42]
    administracion = tabla(
        filas_administrativas, anchos_administrativos,
        [("LINEABOVE", (0, 0), (-1, -1), .6, BORDE)],
    )

    def decorar(canvas, documento):
        ancho_pagina, alto_pagina = documento.pagesize
        canvas.setFillColor(VERDE)
        margen = documento.leftMargin + 6
        canvas.rect(margen, alto_pagina - 22, ancho, 5, fill=1, stroke=0)
        canvas.setFillColor(CLARO)
        canvas.rect(margen, 18, ancho, 23, fill=1, stroke=0)
        canvas.setFont("Helvetica", 9)
        canvas.setFillColor(SECUNDARIO)
        canvas.drawString(margen + 6, 26, "Comprobante interno de pago")
        canvas.drawRightString(ancho_pagina - margen - 6, 26, f"SIGA UTECAN | {recibo['folio']} | Página {documento.page}")

    doc.build([
        encabezado, Spacer(1, 10), identificacion, Spacer(1, 10), estudiante, Spacer(1, 13),
        conceptos, Spacer(1, 10), KeepTogether([resumen, Spacer(1, 13), administracion]),
    ], onFirstPage=decorar, onLaterPages=decorar)
    return buffer.getvalue()
