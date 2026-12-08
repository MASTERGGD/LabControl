from datetime import datetime, timezone
from io import BytesIO
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.utils import ImageReader
from reportlab.platypus import Image, KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from services.identidad_institucional import FINANZAS, LOGO, SISTEMA, UNIVERSIDAD
from services.indicadores_cobranza import INDICADORES_DOCUMENTALES
from services.recibo_cobranza import BORDE, SECUNDARIO, TEXTO, VERDE
from services.timezone import as_mx


AMBAR = colors.HexColor("#804509")
ROJO = colors.HexColor("#962335")
NEUTRO = colors.HexColor("#F3F5F5")


def sin_respaldo_efectivo(resumen):
    """Identifica ausencia de respaldo físico en una composición conocida."""
    return not resumen.get("historico_incompleto") and all(resumen.get(campo) == 0 for campo in (
        "fondo_centavos", "cobros_centavos", "devoluciones_centavos", "esperado_centavos",
    ))


def _fecha(valor):
    if isinstance(valor, str):
        valor = datetime.fromisoformat(valor)
    return as_mx(valor)


def _formatear_fecha(valor):
    return valor.strftime("%d/%m/%Y %H:%M h") if valor else "No registrado"


def _duracion(apertura, cierre):
    if not apertura or not cierre:
        return "No registrada"
    segundos = (cierre.astimezone(timezone.utc) - apertura.astimezone(timezone.utc)).total_seconds()
    if segundos < 0:
        return "No registrada"
    minutos = int(segundos // 60)
    dias, minutos = divmod(minutos, 1440)
    horas, minutos = divmod(minutos, 60)
    return (f"{dias} d " if dias else "") + f"{horas} h {minutos:02d} min"


def _importe(centavos, *, con_signo=False):
    if centavos is None:
        return "No registrado"
    pesos, decimal = divmod(abs(centavos), 100)
    signo = "-" if centavos < 0 else "+" if con_signo and centavos > 0 else ""
    return f"{signo}${pesos:,}.{decimal:02d}"


def generar_corte_pdf(corte):
    salida = BytesIO()
    folio = corte["folio"]
    doc = SimpleDocTemplate(salida, pagesize=LETTER, leftMargin=36, rightMargin=36,
                            topMargin=32, bottomMargin=48, title=f"Corte de caja {folio}", author=UNIVERSIDAD)
    ancho = doc.width - 12  # El marco de SimpleDocTemplate reserva 6 puntos por lado.
    normal = ParagraphStyle("Normal", fontName="Helvetica", fontSize=9.5, leading=12.5, textColor=TEXTO)
    etiqueta = ParagraphStyle("Etiqueta", parent=normal, fontSize=8, leading=10, textColor=SECUNDARIO)
    titulo = ParagraphStyle("Título", parent=normal, fontName="Helvetica-Bold", fontSize=22, leading=25)
    seccion = ParagraphStyle("Sección", parent=normal, fontName="Helvetica-Bold", fontSize=10,
                             leading=13, textColor=VERDE, spaceAfter=4, keepWithNext=True)
    cifra = ParagraphStyle("Cifra", parent=titulo, fontSize=16, leading=19)
    valor = ParagraphStyle("Valor", parent=normal, alignment=2)
    nota = ParagraphStyle("Nota", parent=normal, spaceAfter=5)
    historico = corte.get("historico_incompleto")
    apertura, cierre = _fecha(corte.get("abierto_en")), _fecha(corte.get("cerrado_en"))
    esperado = None if historico else corte.get("esperado_centavos")
    contado = corte.get("contado_centavos")
    diferencia = None if historico else corte.get("diferencia_centavos")
    if diferencia is None:
        resultado, tono = "Resultado no registrado", SECUNDARIO
    elif diferencia == 0:
        resultado, tono = "Caja cuadrada", VERDE
    elif diferencia > 0:
        resultado, tono = "Sobrante de efectivo", AMBAR
    else:
        resultado, tono = "Faltante de efectivo", ROJO

    periodo = corte.get("periodo")
    if not periodo:
        sin_operaciones = not historico and corte.get("cantidad_movimientos") == 0 and corte.get("recibos") == 0
        periodo = "Sin operaciones asociadas al turno" if sin_operaciones else "Sin periodo único registrado en el corte"

    def parrafo(texto, estilo=normal):
        return Paragraph(escape(str(texto)).replace("\n", "<br/>"), estilo)

    def dato(nombre, texto, estilo=normal):
        return [parrafo(nombre, etiqueta), parrafo(texto, estilo)]

    def tabla(filas, anchos, *reglas):
        t = Table(filas, colWidths=anchos, hAlign="LEFT")
        t.setStyle(TableStyle([
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 0),
            ("RIGHTPADDING", (0, 0), (-1, -1), 0),
            ("TOPPADDING", (0, 0), (-1, -1), 0),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
            *reglas,
        ]))
        return t

    def integracion(titulo_seccion, filas, ancho_tabla):
        return [
            parrafo(titulo_seccion, seccion),
            tabla([[parrafo(k), parrafo(v, valor)] for k, v in filas],
                  [ancho_tabla * .68, ancho_tabla * .32],
                  ("TOPPADDING", (0, 0), (-1, -1), 3),
                  ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
                  ("RIGHTPADDING", (0, 0), (0, -1), 5),
                  ("LINEBELOW", (0, 0), (-1, -1), .35, BORDE)),
        ]

    membrete = [parrafo(UNIVERSIDAD, seccion), parrafo(f"{SISTEMA} | {FINANZAS}", etiqueta)]
    if LOGO.is_file():
        w, h = ImageReader(str(LOGO)).getSize()
        escala = min(43 / w, 32 / h)
        membrete = [tabla([[Image(str(LOGO), width=w * escala, height=h * escala), membrete]], [51, ancho - 51],
                          ("VALIGN", (0, 0), (-1, -1), "MIDDLE"))]

    historia = [
        *membrete, Spacer(1, 10),
        tabla([[parrafo("Corte de caja", titulo), dato("Folio de caja", folio, cifra)]],
              [ancho - 150, 150], ("VALIGN", (0, 0), (-1, -1), "BOTTOM"),
              ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
              ("LINEBELOW", (0, 0), (-1, -1), 1, VERDE)),
        Spacer(1, 8),
        tabla([
            [dato("Titular", corte.get("cajero") or "No registrado"),
             dato("Departamento", corte.get("departamento") or "No registrado en el corte"),
             dato("Periodo escolar", periodo)],
            [dato("Apertura", _formatear_fecha(apertura)), dato("Cierre", _formatear_fecha(cierre)),
             dato("Duración del turno", _duracion(apertura, cierre))],
        ], [ancho / 3] * 3, ("RIGHTPADDING", (0, 0), (1, -1), 10),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 6)),
        Spacer(1, 4),
        KeepTogether([
            tabla([[dato("Efectivo esperado", _importe(esperado), cifra),
                    dato("Efectivo contado", _importe(contado), cifra),
                    dato("Diferencia", _importe(diferencia, con_signo=True), cifra)]],
                  [ancho / 3] * 3, ("BACKGROUND", (0, 0), (-1, -1), NEUTRO),
                  ("LEFTPADDING", (0, 0), (-1, -1), 11),
                  ("TOPPADDING", (0, 0), (-1, -1), 8),
                  ("BOTTOMPADDING", (0, 0), (-1, -1), 8)),
            tabla([[parrafo(resultado, ParagraphStyle("Resultado", parent=seccion, textColor=tono,
                                                      spaceAfter=0, keepWithNext=False))]], [ancho],
                  ("LINEBEFORE", (0, 0), (0, 0), 2, tono),
                  ("LINEBELOW", (0, 0), (-1, -1), .5, BORDE),
                  ("LEFTPADDING", (0, 0), (-1, -1), 11),
                  ("TOPPADDING", (0, 0), (-1, -1), 6),
                  ("BOTTOMPADDING", (0, 0), (-1, -1), 6)),
        ]),
    ]

    if historico:
        historia += [Spacer(1, 6), parrafo("Corte histórico sin resumen congelado. Los campos no acreditados "
                                          "al cierre se indican como no registrados.", etiqueta)]
    if contado is not None and contado > 0 and sin_respaldo_efectivo(corte):
        estilo_aviso = ParagraphStyle("Aviso", parent=seccion, textColor=AMBAR, spaceAfter=2)
        historia += [Spacer(1, 7), KeepTogether([
            parrafo("Efectivo sin respaldo registrado", estilo_aviso),
            parrafo("La diferencia declarada, por sí sola, no constituye un ingreso registrado por Cobranza."),
        ])]

    documentales = corte.get("documentales", {})
    ancho_tabla = (ancho - 16) / 2
    historia += [Spacer(1, 11), tabla([
        [integracion("Integración del efectivo", [
            ("Fondo inicial", _importe(corte.get("fondo_centavos"))),
            ("Cobros en efectivo", _importe(corte.get("cobros_centavos"))),
            ("Devoluciones en efectivo", _importe(None if historico else corte.get("devoluciones_centavos"))),
            ("Importe con recepción rectificada (efectivo)", _importe(corte.get("rectificaciones_efectivo_centavos"))),
        ], ancho_tabla), "", integracion("Operaciones complementarias", [
            ("Transferencias vinculadas", _importe(None if historico else corte.get("transferencias_centavos"))),
            *([] if documentales else [
                ("Recibos exentos", "No registrado al cierre" if historico else corte.get("exenciones", "No registrado al cierre")),
                ("Recibos vinculados", corte.get("recibos", "No registrado al cierre")),
            ]),
            ("Rectificaciones de recepción", corte.get("rectificaciones", "No registrado al cierre")),
            ("Devoluciones físicas ejecutadas", corte.get("devoluciones_ejecutadas", "No registrado al cierre")),
            ("Recibos y eventos asociados", corte.get("cantidad_movimientos", "No registrado al cierre")),
        ], ancho_tabla)],
    ], [ancho_tabla, 16, ancho_tabla])]
    if documentales:
        filas_documentales = []
        for clave, nombre in INDICADORES_DOCUMENTALES.items():
            cantidad = documentales.get(clave)
            valor_documental = "No registrado al cierre" if cantidad is None else (
                _importe(cantidad) if clave.endswith("_centavos") else cantidad
            )
            filas_documentales.append((nombre, valor_documental))
        historia += [Spacer(1, 8), parrafo("Composición documental al cierre", seccion), tabla([
            [integracion("Folios", filas_documentales[:4], ancho_tabla), "",
             integracion("Exenciones, reaplicaciones y descuentos", filas_documentales[4:], ancho_tabla)],
        ], [ancho_tabla, 16, ancho_tabla])]
    else:
        historia += [Spacer(1, 7), parrafo("Desglose documental: No registrado al cierre.", etiqueta)]
    if corte.get("denominaciones") is not None:
        denominaciones = corte["denominaciones"]
        cantidades = (" | ".join(f"{cantidad} × {_importe(int(denominacion))}"
                                 for denominacion, cantidad in sorted(denominaciones.items(),
                                                                      key=lambda entrada: int(entrada[0]), reverse=True)))
        historia += [Spacer(1, 8), parrafo("Conteo por denominaciones", seccion),
                     parrafo(cantidades or "Sin billetes ni monedas registrados.")]

    historia += [Spacer(1, 8), parrafo("Observaciones y justificación", seccion)]
    observaciones = [(etiqueta_nota, corte[clave]) for etiqueta_nota, clave in
                     (("Apertura", "nota_apertura"), ("Cierre", "nota_corte")) if corte.get(clave)]
    notas = [
        Paragraph(f"<b>{etiqueta_nota}</b><br/>{escape(texto).replace(chr(10), '<br/>')}", nota)
        for etiqueta_nota, texto in observaciones
    ] or [parrafo("Sin observaciones registradas.", nota)]
    historia.extend(notas[:-1])
    historia.append(KeepTogether([
        notas[-1], Spacer(1, 22),
        tabla([[parrafo("Entrega · firma"), "", parrafo("Recepción · firma")]],
              [ancho_tabla, 16, ancho_tabla],
              ("LINEABOVE", (0, 0), (0, 0), .65, SECUNDARIO),
              ("LINEABOVE", (2, 0), (2, 0), .65, SECUNDARIO),
              ("TOPPADDING", (0, 0), (-1, -1), 6)),
    ]))
    generado = _formatear_fecha(as_mx(datetime.now(timezone.utc)))

    def pie(canvas, documento):
        canvas.setStrokeColor(BORDE)
        canvas.line(42, 34, LETTER[0] - 42, 34)
        canvas.setFont("Helvetica", 8)
        canvas.setFillColor(SECUNDARIO)
        canvas.drawString(42, 22, f"{folio}  |  Generado {generado} (Ciudad de México)")
        canvas.drawRightString(LETTER[0] - 42, 22, f"Página {documento.page}")

    def continuacion(canvas, documento):
        pie(canvas, documento)
        canvas.setFont("Helvetica", 8)
        canvas.setFillColor(SECUNDARIO)
        canvas.drawString(42, 769, "Corte de caja | Continuación")
        canvas.drawRightString(LETTER[0] - 42, 769, folio)
        canvas.line(42, 762, LETTER[0] - 42, 762)

    doc.build(historia, onFirstPage=pie, onLaterPages=continuacion)
    return salida.getvalue()
