from datetime import datetime, timezone
from io import BytesIO
from xml.sax.saxutils import escape

from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.utils import ImageReader
from reportlab.platypus import Image, KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from services.identidad_institucional import FINANZAS, LOGO, SISTEMA, UNIVERSIDAD
from services.recibo_cobranza import BORDE, CLARO, SECUNDARIO, TEXTO, VERDE
from services.timezone import as_mx


def _fecha(valor):
    if isinstance(valor, str):
        valor = datetime.fromisoformat(valor)
    return as_mx(valor).strftime("%d/%m/%Y %H:%M h") if valor else "No registrado"


def _importe(centavos):
    if centavos is None:
        return "No registrado"
    pesos, decimal = divmod(abs(centavos), 100)
    return f"{'-' if centavos < 0 else ''}${pesos:,}.{decimal:02d}"


def generar_corte_pdf(corte):
    salida = BytesIO()
    folio = corte["folio"]
    doc = SimpleDocTemplate(salida, pagesize=LETTER, leftMargin=42, rightMargin=42,
                            topMargin=37, bottomMargin=45, title=f"Corte de caja {folio}", author=UNIVERSIDAD)
    normal = ParagraphStyle("Normal", fontName="Helvetica", fontSize=9, leading=13, textColor=TEXTO)
    titulo = ParagraphStyle("Título", parent=normal, fontName="Helvetica-Bold", fontSize=22, leading=27, textColor=VERDE)
    seccion = ParagraphStyle("Sección", parent=normal, fontName="Helvetica-Bold", fontSize=11, leading=15, textColor=VERDE)
    historico = corte.get("historico_incompleto")
    diferencia = None if historico else corte.get("diferencia_centavos")
    resultado = "No registrado" if diferencia is None else (
        "Caja cuadrada" if diferencia == 0 else "Faltante de efectivo" if diferencia < 0 else "Sobrante de efectivo"
    )

    def parrafo(valor, estilo=normal):
        return Paragraph(escape(str(valor)).replace("\n", "<br/>"), estilo)

    def tabla(filas, resaltar_desde=None):
        t = Table([[parrafo(k, seccion if resaltar_desde is not None and i >= resaltar_desde else normal),
                    parrafo(v, seccion if resaltar_desde is not None and i >= resaltar_desde else normal)]
                   for i, (k, v) in enumerate(filas)], colWidths=[205, doc.width - 205])
        t.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"),
                               ("ROWBACKGROUNDS", (0, 0), (-1, -1), [CLARO, "#FFFFFF"]),
                               ("LINEBELOW", (0, 0), (-1, -1), .3, BORDE),
                               ("LEFTPADDING", (0, 0), (-1, -1), 9)]))
        return t

    encabezado = [parrafo(UNIVERSIDAD, seccion), parrafo(f"{SISTEMA} · {FINANZAS}")]
    membrete = KeepTogether(encabezado)
    if LOGO.is_file():
        ancho, alto = ImageReader(str(LOGO)).getSize()
        escala = min(52 / ancho, 42 / alto)
        membrete = Table([[Image(str(LOGO), width=ancho * escala, height=alto * escala), encabezado]],
                         colWidths=[63, doc.width - 63])
    historia = [membrete, Spacer(1, 10),
                parrafo(f"Corte de caja {folio}", titulo), Spacer(1, 8),
                tabla([("Folio de caja e identificador del corte", folio), ("Titular", corte["cajero"]),
                       ("Departamento", corte.get("departamento") or "No registrado en el corte"),
                       ("Apertura", _fecha(corte["abierto_en"])), ("Cierre", _fecha(corte["cerrado_en"])),
                       ("Periodo escolar", corte.get("periodo") or "Sin periodo único registrado")])]
    if historico:
        historia += [Spacer(1, 8), parrafo("Corte histórico sin resumen congelado. El comprobante incluye los "
                                          "importes guardados al cerrar. Los demás campos se indican como no registrados.")]
    historia += [Spacer(1, 10), parrafo("Efectivo físico", seccion), tabla([
        ("Fondo inicial", _importe(corte["fondo_centavos"])),
        ("Cobros en efectivo", _importe(corte["cobros_centavos"])),
        ("Devoluciones en efectivo", _importe(None if historico else corte.get("devoluciones_centavos"))),
        ("Rectificaciones de recepción · informativo", _importe(corte.get("rectificaciones_efectivo_centavos"))),
        ("Efectivo esperado", _importe(None if historico else corte["esperado_centavos"])),
        ("Efectivo contado", _importe(corte["contado_centavos"])),
        ("Diferencia", _importe(diferencia)), ("Resultado", resultado),
    ], resaltar_desde=4), Spacer(1, 10), parrafo("Operaciones complementarias", seccion), tabla([
        ("Transferencias vinculadas", _importe(None if historico else corte.get("transferencias_centavos"))),
        ("Recibos exentos", "No registrado" if historico else corte.get("exenciones", "No registrado")),
        ("Recibos vinculados", corte["recibos"]),
        ("Recibos y movimientos asociados", corte.get("cantidad_movimientos", "No registrado")),
    ])]
    observaciones = [(etiqueta, corte[clave]) for etiqueta, clave in
                     (("Apertura", "nota_apertura"), ("Cierre", "nota_corte")) if corte.get(clave)]
    historia += [Spacer(1, 10), KeepTogether([parrafo("Observaciones y justificación", seccion),
                 *(parrafo(f"{etiqueta}: {nota}") for etiqueta, nota in observaciones),
                 *([] if observaciones else [parrafo("Sin observaciones registradas.")]),
                 Spacer(1, 15), tabla([("__________________________", "__________________________"),
                                       ("Entrega · espacio para firma", "Revisión o recepción · espacio para firma")])])]
    generado = _fecha(datetime.now(timezone.utc))

    def pie(canvas, documento):
        canvas.setStrokeColor(BORDE)
        canvas.line(42, 34, LETTER[0] - 42, 34)
        canvas.setFont("Helvetica", 8)
        canvas.setFillColor(SECUNDARIO)
        canvas.drawString(42, 22, f"{folio}  |  Generado {generado} (Ciudad de México)")
        canvas.drawRightString(LETTER[0] - 42, 22, f"Página {documento.page}")

    doc.build(historia, onFirstPage=pie, onLaterPages=pie)
    return salida.getvalue()
