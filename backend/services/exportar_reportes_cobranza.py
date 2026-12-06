from datetime import datetime
from io import BytesIO
from xml.sax.saxutils import escape

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from reportlab.lib.pagesizes import LETTER, landscape
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import LongTable, Paragraph, SimpleDocTemplate, Spacer, TableStyle

from services.recibo_cobranza import BORDE, CLARO, SECUNDARIO, TEXTO, VERDE


DESGLOSE = {"bruto_centavos": "Recibido", "devuelto_centavos": "Devuelto", "neto_centavos": "Neto"}


def _valor_exportado(clave, fila):
    valor = fila.get(clave)
    if valor and clave in ("fecha", "apertura", "cierre"):
        formato = "%d/%m/%Y %H:%M" if "T" in valor else "%d/%m/%Y"
        return datetime.fromisoformat(valor).strftime(formato)
    return valor


def _secciones(reporte):
    if reporte["indicadores"]:
        yield "Indicadores", ["Indicador", "Valor"], [
            (i["etiqueta"], i["valor"] / 100 if i["moneda"] else i["valor"])
            for i in reporte["indicadores"]
        ], None
    for clave, titulo, dimension, etiqueta in (
        ("medios", "Distribución por medio", "medio", "Medio"),
        ("serie", "Flujo por fecha", "fecha", "Fecha"),
        ("filas", "Detalle del reporte", None, None),
    ):
        if clave not in reporte or not reporte[clave]:
            continue
        columnas = {dimension: etiqueta} | DESGLOSE if dimension else reporte["columnas"]
        claves = tuple(columnas)
        valores = [tuple(_valor_exportado(k, f) for k in claves) for f in reporte[clave]]
        yield titulo, list(columnas.values()), valores, [k.endswith("_centavos") for k in claves]


def _metadatos(reporte):
    return [
        ("Finanzas", reporte["departamento"]), ("Alcance", reporte["alcance"]),
        ("Generado", reporte["generado"]), ("Usuario generador", reporte["generador"]),
        *reporte["filtros"].items(),
    ]


def reporte_excel(reporte):
    libro = Workbook()
    portada = libro.active
    portada.title = "Consulta"
    for fila in [("Universidad Tecnológica de Cancún · SIGA", reporte["titulo"]), *_metadatos(reporte),
                 *((n, "") for n in reporte["notas"])]:
        portada.append(fila)
    portada.column_dimensions["A"].width = 70
    portada.column_dimensions["B"].width = 45
    for titulo, encabezados, filas, moneda in _secciones(reporte):
        hoja = libro.create_sheet(titulo)
        hoja.append(encabezados)
        hoja.freeze_panes = "A2"
        hoja.auto_filter.ref = f"A1:{get_column_letter(len(encabezados))}{len(filas) + 1}"
        for columna, encabezado in enumerate(encabezados, 1):
            hoja.column_dimensions[get_column_letter(columna)].width = max(19, min(38, len(encabezado) + 4))
        for celda in hoja[1]:
            celda.fill = PatternFill("solid", fgColor="075B47")
            celda.font = Font(color="FFFFFF", bold=True)
            celda.alignment = Alignment(wrap_text=True)
        for i, fila in enumerate(filas):
            hoja.append([v / 100 if moneda and moneda[j] and v is not None else v for j, v in enumerate(fila)])
            for j, celda in enumerate(hoja[hoja.max_row]):
                if (moneda and moneda[j]) or (moneda is None and j == 1 and reporte["indicadores"][i]["moneda"]):
                    celda.number_format = '"$"#,##0.00;-"$"#,##0.00'
    for hoja in libro:
        for fila in hoja.iter_rows():
            for celda in fila:
                if isinstance(celda.value, str):
                    celda.data_type = "s"
    salida = BytesIO()
    libro.save(salida)
    return salida.getvalue()


def reporte_pdf(reporte):
    salida = BytesIO()
    pagina = landscape(LETTER)
    doc = SimpleDocTemplate(salida, pagesize=pagina, leftMargin=30, rightMargin=30, topMargin=28, bottomMargin=37)
    texto = ParagraphStyle("Celda", fontName="Helvetica", fontSize=8, leading=10, textColor=TEXTO, splitLongWords=1)
    titulo = ParagraphStyle("Título", parent=texto, fontName="Helvetica-Bold", fontSize=17, leading=21, textColor=VERDE)
    subtitulo = ParagraphStyle("Subtítulo", parent=texto, fontName="Helvetica-Bold", fontSize=10, leading=14, textColor=VERDE)
    encabezado = ParagraphStyle("Encabezado", parent=texto, fontName="Helvetica-Bold", textColor=VERDE)

    def p(valor, estilo=texto):
        return Paragraph(escape(str(valor) if valor is not None else "—"), estilo)

    def peso(valor):
        return "—" if valor is None else f"{'-' if valor < 0 else ''}${abs(valor):,.2f}"

    historia = [p("Universidad Tecnológica de Cancún · SIGA UTECAN", subtitulo),
                p(reporte["titulo"], titulo), Spacer(1, 6)]
    historia.extend(p(f"{k}: {v}") for k, v in _metadatos(reporte))
    historia.extend(p(nota) for nota in reporte["notas"])
    if not reporte["filas"]:
        historia.extend([Spacer(1, 8), p("Sin operaciones para los filtros aplicados.", subtitulo)])
    for nombre, cabeceras, filas, moneda in _secciones(reporte):
        historia.extend([Spacer(1, 8), p(nombre, subtitulo)])
        celdas = [[p(c, encabezado) for c in cabeceras]]
        for i, fila in enumerate(filas):
            celdas.append([p(peso(v / 100 if v is not None else None) if moneda and moneda[j]
                             else peso(v) if moneda is None and j == 1 and reporte["indicadores"][i]["moneda"]
                             else v) for j, v in enumerate(fila)])
        tabla = LongTable(celdas, colWidths=[doc.width / len(cabeceras)] * len(cabeceras), repeatRows=1)
        tabla.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, 0), CLARO),
                                   ("LINEBELOW", (0, 0), (-1, -1), .3, BORDE),
                                   ("VALIGN", (0, 0), (-1, -1), "TOP")]))
        historia.append(tabla)

    def pie(canvas, documento):
        canvas.setFillColor(SECUNDARIO)
        canvas.setFont("Helvetica", 8)
        canvas.drawString(30, 21, "SIGA UTECAN · Dirección de Administración y Finanzas")
        canvas.drawRightString(pagina[0] - 30, 21, f"Página {documento.page}")

    doc.build(historia, onFirstPage=pie, onLaterPages=pie)
    return salida.getvalue()
