from io import BytesIO
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, LETTER, landscape
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfgen.canvas import Canvas
from reportlab.platypus import Image, KeepInFrame, KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from services.timezone import as_mx

LOGO = Path(__file__).resolve().parents[1] / "assets" / "tutoria" / "utecan_logo.jpg"
MARGEN_CORTE = 12
PAPELES_TRIPLES = {"a4-triple": A4, "carta-triple": LETTER}
ALTO_COMENTARIOS = 16
VERDE = colors.HexColor("#075B47")
TEXTO = colors.HexColor("#172B27")
SECUNDARIO = colors.HexColor("#435A53")
BORDE = colors.HexColor("#CCDAD4")
CLARO = colors.HexColor("#EDF6F1")
ROJO = colors.HexColor("#952323")
ROJO_CLARO = colors.HexColor("#F8E8E8")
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


class _HojaRecibos(Canvas):
    def __init__(self, *args, formato, cancelado, **kwargs):
        super().__init__(*args, **kwargs)
        self.formato = formato
        self.cancelado = cancelado

    def showPage(self):
        ancho, alto = A4
        if papel := PAPELES_TRIPLES.get(self.formato):
            ancho, alto = papel
            tercio = alto / 3
            self.endForm()
            self.setPageSize(papel)
            self.setStrokeColor(SECUNDARIO)
            self.setLineWidth(.45)
            self.setDash(4, 3)
            for corte in (tercio, 2 * tercio):
                self.line(18, corte, ancho - 18, corte)
            self.setDash()
            leyendas = ("ORIGINAL · ESTUDIANTE", "COPIA · CAJA", "COPIA · ARCHIVO")
            for indice, leyenda in enumerate(leyendas):
                y = (2 - indice) * tercio + MARGEN_CORTE
                self._dibujar_recibo(0, y, 1, leyenda)
                if self.cancelado:
                    self.saveState()
                    # La última columna contiene el QR y queda fuera de la marca.
                    self.translate(ancho * .43, y + tercio * .46)
                    self.rotate(20)
                    self.setFillColor(ROJO)
                    self.setFillAlpha(.12)
                    self.setFont("Helvetica-Bold", 48)
                    self.drawCentredString(0, 0, "CANCELADO")
                    self.restoreState()
            super().showPage()
            return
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
            self._dibujar_recibo(x, y, escala, leyenda)
        super().showPage()

    def _dibujar_recibo(self, x, y, escala, leyenda):
        self.saveState()
        self.translate(x, y)
        self.scale(escala, escala)
        self.doForm(f"recibo-{self.getPageNumber()}")
        self.restoreState()
        self.setFont("Helvetica-Bold", 8)
        self.setFillColor(VERDE)
        if self.formato in PAPELES_TRIPLES:
            self.drawString(x + 24, y + 10, leyenda)
        else:
            self.drawString(x + 18 * escala, y + 2, leyenda)


def generar_recibo_pdf(recibo, formato="a4-horizontal"):
    return _generar_recibo_pdf(recibo, formato, 1)


def _generar_recibo_pdf(recibo, formato, factor_texto):
    buffer = BytesIO()
    compacto = formato != "a4-horizontal"
    papel_triple = PAPELES_TRIPLES.get(formato)
    triple = papel_triple is not None
    cancelado = recibo.get("estado") == "CANCELADO"
    reimpresion = recibo.get("reimpresion")
    observacion = recibo.get("observacion_recibo") or ""
    hoja_a4 = triple or formato in {"a4-individual", "a4-doble"}
    pagina = (612, 396) if compacto else landscape(A4)
    if triple:
        pagina = (papel_triple[0], papel_triple[1] / 3 - 2 * MARGEN_CORTE)
    doc = SimpleDocTemplate(
        buffer, pagesize=pagina,
        leftMargin=12 if compacto else 22, rightMargin=12 if compacto else 22,
        topMargin=10 if triple else (18 if compacto else 27),
        bottomMargin=(29 if cancelado or reimpresion else 19) if triple
        else (29 if compacto else 52) + (0 if observacion else ALTO_COMENTARIOS),
        title=f"Recibo de pago {recibo['folio']}",
        author="Universidad Tecnológica de Candelaria",
    )
    normal = ParagraphStyle("Recibo", fontName="Helvetica", fontSize=9.5 if triple else (9 if compacto else 11),
                            leading=11 if compacto else 14, textColor=TEXTO)
    etiqueta = ParagraphStyle("Etiqueta", parent=normal, fontSize=8.5 if triple else (8 if compacto else 9),
                              leading=9 if triple else (10 if compacto else 12), textColor=SECUNDARIO)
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
    if cancelado:
        estado.textColor = ROJO
    derecha = ParagraphStyle("Derecha", parent=normal, alignment=2)
    cabecera = ParagraphStyle("Cabecera", parent=negrita, textColor=VERDE if triple else colors.white)
    cabecera_derecha = ParagraphStyle("Cabecera derecha", parent=cabecera, alignment=2)

    if factor_texto < 1:
        for estilo in (normal, etiqueta, negrita, universidad, titulo, total, centro,
                       firma_nombre, folio, estado, derecha, cabecera, cabecera_derecha):
            estilo.fontSize *= factor_texto
            estilo.leading *= factor_texto

    def p(valor, estilo=normal):
        return Paragraph(escape(str(valor)), estilo)

    ancho = doc.width - 12
    relleno = 1.5 if triple else (4 if compacto else 6)

    def tabla(filas, proporciones, reglas=()):
        resultado = Table(filas, colWidths=[ancho * parte for parte in proporciones], hAlign="LEFT")
        resultado.setStyle(TableStyle([
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("TOPPADDING", (0, 0), (-1, -1), relleno),
            ("BOTTOMPADDING", (0, 0), (-1, -1), relleno),
            *reglas,
        ]))
        return resultado

    def recuadro(contenido, ancho_celda, marco=False, fondo=CLARO):
        caja = Table([[contenido]], colWidths=[ancho_celda], cornerRadii=[4] * 4)
        reglas = [("BACKGROUND", (0, 0), (-1, -1), fondo)]
        if marco:
            reglas.append(("BOX", (0, 0), (-1, -1), .6, VERDE))
        caja.setStyle(TableStyle(reglas))
        return caja

    logo = Image(str(LOGO), width=113 if compacto else 142, height=30 if triple else (36 if compacto else 44),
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
    estado_visual = p(estado_pago, estado)
    if cancelado:
        ancho_estado = ancho * (.26 if triple else .22) - 12
        estado_visual = recuadro(estado_visual, ancho_estado, fondo=ROJO_CLARO)
        estado_visual.setStyle(TableStyle([
            ("TOPPADDING", (0, 0), (-1, -1), 1), ("BOTTOMPADDING", (0, 0), (-1, -1), 1),
            ("BOX", (0, 0), (-1, -1), .5, ROJO),
        ]))
    identificacion = tabla(
        [[[p("RECIBO DE PAGO", titulo), p(f"Fecha del pago: {fecha}", etiqueta)],
          estado_visual if cancelado else recuadro(estado_visual, ancho * .22 - 12)]],
        [.78, .22],
        [("VALIGN", (1, 0), (1, 0), "MIDDLE")],
    )
    if triple:
        encabezado = tabla(
            [[logo,
              [p("RECIBO DE PAGO", titulo), p("Universidad Tecnológica de Candelaria", universidad),
               p(departamento, etiqueta)],
              [p(recibo["folio"], folio), estado_visual, p(fecha, centro)]]],
            [.19, .55, .26],
            [("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("LINEBELOW", (0, 0), (-1, 0), .65, VERDE)],
        )
    datos_estudiante = [[p("Nombre del estudiante", etiqueta), p(recibo["alumno"], negrita)],
                        [p("Matrícula", etiqueta), p(recibo["matricula"], negrita)],
                        [p("Periodo escolar", etiqueta), p(recibo["periodo"], negrita)]]
    estudiante = tabla([datos_estudiante], [.70, .16, .14]) if triple else tabla(
        [[p("DATOS DEL ESTUDIANTE", negrita), "", ""], datos_estudiante], [.50, .27, .23],
        [("SPAN", (0, 0), (2, 0)), ("BACKGROUND", (0, 0), (-1, 0), CLARO)],
    )
    pagado = _pesos(recibo["importe_centavos"])
    beneficio = recibo.get("beneficio")
    tarifa = _pesos(beneficio["tarifa_centavos"]) if beneficio else pagado
    conceptos = tabla(
        [[p("CONCEPTO", cabecera), p("CANT.", cabecera_derecha),
          p("PRECIO UNIT.", cabecera_derecha), p("IMPORTE", cabecera_derecha)],
         [p(recibo["concepto"]), p("1", derecha), p(tarifa, derecha), p(tarifa, derecha)]],
        [.64, .08, .14, .14] if triple else [.55, .10, .17, .18],
        [("BACKGROUND", (0, 0), (-1, 0), CLARO), ("LINEBELOW", (0, 1), (-1, 1), .4, BORDE)] if triple
        else [("BACKGROUND", (0, 0), (-1, 0), VERDE), ("BACKGROUND", (0, 1), (-1, 1), CLARO)],
    )
    importe_letra = [p("IMPORTE CON LETRA", etiqueta), p(importe_con_letra(recibo["importe_centavos"]), negrita)]
    etiqueta_total = "IMPORTE ORIGINAL" if cancelado else "TOTAL PAGADO"
    resumen = tabla(
        [[importe_letra, p(etiqueta_total, negrita), p(pagado, total)]],
        [.61, .15, .24],
        [("BACKGROUND", (1, 0), (2, 0), CLARO), ("VALIGN", (1, 0), (2, 0), "MIDDLE")],
    )
    if triple and beneficio:
        resumen = tabla(
            [[importe_letra,
              [p("Subtotal", etiqueta), p(tarifa, negrita)],
              [p("Descuento", etiqueta), p("−" + _pesos(beneficio["descuento_centavos"]), negrita)],
              p(etiqueta_total, negrita), p(pagado, total)]],
            [.38, .12, .13, .17, .20],
            [("BACKGROUND", (1, 0), (2, 0), CLARO), ("BACKGROUND", (3, 0), (4, 0), CLARO),
             ("VALIGN", (0, 0), (-1, 0), "MIDDLE")],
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
        if not triple:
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
    def tabla_pago(campos, proporcion):
        ancho_pago = ancho * proporcion - 12
        proporcion_etiqueta = .40 if triple else .48
        pago = Table([[p(campo, etiqueta), p(valor, negrita)] for campo, valor in campos],
                     colWidths=[ancho_pago * proporcion_etiqueta, ancho_pago * (1 - proporcion_etiqueta)],
                     hAlign="LEFT")
        pago.setStyle(TableStyle([
            ("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0),
            ("TOPPADDING", (0, 0), (-1, -1), 0), ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
        ]))
        return pago

    pago = tabla_pago(campos_pago, .38)
    firma = [p("Registró", centro), p(recibo["cajero"], firma_nombre),
             Spacer(1, 7 if triple else (9 if compacto else 15)),
             p("____________________" if triple else "________________________________", centro),
             p("Firma del responsable de caja", centro)]
    url = recibo.get("verificacion_url")
    filas_administrativas = [[pago, firma]]
    anchos_administrativos = [.58, .42]
    if url:
        lado = 58 if triple else (66 if compacto else 76)
        codigo = Drawing(lado, lado)
        codigo.hAlign = "CENTER"
        codigo.add(QrCodeWidget(url, barWidth=lado, barHeight=lado, barBorder=4, barLevel="M"))
        filas_administrativas = [[pago, [codigo, p("Escanea para verificar", centro), p("en SIGA UTECAN", centro)], firma]]
        anchos_administrativos = [.38, .24, .38]
    reglas_administracion = [
        ("LINEABOVE", (0, 0), (-1, 0), .6, BORDE), ("ALIGN", (1, 0), (1, 0), "CENTER"),
    ]
    def parrafo_observacion():
        lineas = observacion.split("\n", 3)
        lineas[-1] = lineas[-1].replace("\n", " / ")
        texto = "<br/>".join(escape(linea) for linea in lineas)
        return Paragraph(f"<b>Observaciones</b> · {texto}", etiqueta)

    if triple:
        def dato_pago(campo, valor):
            return Paragraph(f'{escape(campo)} · <b>{escape(str(valor))}</b>', etiqueta)

        datos = [dato_pago(*campo) for campo in campos_pago]
        mitad = (len(datos) + 1) // 2
        filas_administrativas = [[datos[:mitad], datos[mitad:], firma]]
        anchos_administrativos = [.37, .37, .26]
        nota = parrafo_observacion() if observacion else p("Observaciones", negrita)
        filas_observacion = [nota, "", ""]
        reglas_administracion.extend([
            ("SPAN", (0, 1), (2, 1)),
            ("LINEABOVE", (0, 1), (2, 1), .4, BORDE),
        ])
        if not observacion:
            reglas_administracion.append(("LINEBELOW", (0, 1), (2, 1), .4, BORDE))
        if url:
            filas_administrativas[0].append([codigo, p("Verifica en SIGA", centro)])
            filas_observacion.append("")
            anchos_administrativos = [.33, .31, .23, .13]
            reglas_administracion.append(("SPAN", (3, 0), (3, 1)))
        filas_administrativas.append(filas_observacion)
    administracion = tabla(
        filas_administrativas, anchos_administrativos,
        reglas_administracion,
    )

    def decorar(canvas, documento):
        if hoja_a4:
            canvas.beginForm(f"recibo-{documento.page}", 0, 0, *documento.pagesize)
        ancho_pagina, alto_pagina = documento.pagesize
        canvas.setFillColor(VERDE)
        margen = documento.leftMargin + 6
        canvas.rect(margen, alto_pagina - (5 if triple else (14 if compacto else 22)), ancho,
                    1.5 if triple else 4, fill=1, stroke=0)
        fondo_pie = 8 if compacto else 18
        alto_pie = 10 if triple else (17 if compacto else 23)
        if not triple and not observacion:
            y_comentarios = fondo_pie + alto_pie + 5
            canvas.setFont("Helvetica-Bold", 8 if compacto else 9)
            canvas.setFillColor(TEXTO)
            canvas.drawString(margen + 6, y_comentarios + 2, "Comentarios")
            canvas.setStrokeColor(SECUNDARIO)
            canvas.setLineWidth(.5)
            inicio_linea = margen + canvas.stringWidth("Comentarios") + 14
            canvas.line(inicio_linea, y_comentarios, margen + ancho - 6, y_comentarios)
        canvas.setFillColor(CLARO)
        canvas.rect(margen, fondo_pie, ancho, alto_pie, fill=1, stroke=0)
        canvas.setFont("Helvetica", 7 if compacto else 9)
        canvas.setFillColor(SECUNDARIO)
        pie_y = 10 if triple else (13 if compacto else 26)
        leyenda = "CANCELADO · SIN VALIDEZ COMO COMPROBANTE VIGENTE" if cancelado else ""
        if reimpresion:
            leyenda = f"{leyenda} · REIMPRESIÓN" if leyenda else "REIMPRESIÓN"
        if leyenda or not triple:
            canvas.setFillColor(ROJO if cancelado else SECUNDARIO)
            canvas.drawString(margen + 6, 21 if triple else pie_y, leyenda or "Recibo de pago")
        canvas.setFillColor(SECUNDARIO)
        canvas.drawRightString(ancho_pagina - margen - 6, pie_y, f"SIGA UTECAN | {recibo['folio']} | Página {documento.page}")

    espacio = relleno
    opciones_canvas = {"canvasmaker": lambda *args, **kwargs: _HojaRecibos(*args, formato=formato, cancelado=cancelado, **kwargs)} if hoja_a4 else {}
    contenido = [
        encabezado, Spacer(1, espacio), identificacion, Spacer(1, espacio), estudiante, Spacer(1, espacio),
        conceptos, Spacer(1, espacio),
    ]
    detalle = [resumen, Spacer(1, espacio), administracion]
    if triple:
        bloques = [encabezado, estudiante, conceptos, resumen, administracion]
        alto_disponible = doc.height - 12
        alto_contenido = sum(bloque.wrap(ancho, alto_disponible)[1] for bloque in bloques)
        if alto_contenido > alto_disponible and factor_texto > .71:
            return _generar_recibo_pdf(recibo, formato, factor_texto - .05)
        contenido = [KeepInFrame(ancho, alto_disponible, bloques)]
    elif observacion:
        contenido = [KeepInFrame(
            ancho, doc.height - 12, contenido + detalle + [Spacer(1, espacio), parrafo_observacion()],
        )]
    else:
        contenido.append(KeepTogether(detalle))
    doc.build(contenido, onFirstPage=decorar, onLaterPages=decorar, **opciones_canvas)
    return buffer.getvalue()
