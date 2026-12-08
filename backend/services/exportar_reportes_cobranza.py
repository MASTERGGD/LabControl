from datetime import date, datetime
from hashlib import sha256
from io import BytesIO
import json
import re
from textwrap import wrap
from typing import Literal
from xml.sax.saxutils import escape

from fastapi import HTTPException, Query
from fastapi.encoders import jsonable_encoder
from fastapi.responses import Response
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from reportlab.lib.pagesizes import LETTER, landscape
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.platypus import Image, LongTable, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from services.identidad_institucional import FINANZAS, LOGO, SISTEMA, UNIVERSIDAD
from services.recibo_cobranza import BORDE, CLARO, SECUNDARIO, TEXTO, VERDE


DESGLOSE = {"bruto_centavos": "Recibido", "devuelto_centavos": "Devuelto", "neto_centavos": "Neto"}
FORMATO_MXN = '"$"#,##0.00;[Red]-"$"#,##0.00;"$"0.00'


def _valor_exportado(clave, fila, excel):
    valor = fila.get(clave)
    if valor and (clave in ("fecha", "apertura", "cierre") or clave.startswith("fecha_")):
        local = datetime.fromisoformat(valor).replace(tzinfo=None) if "T" in valor else date.fromisoformat(valor)
        if excel:
            return local
        return local.strftime("%d/%m/%Y %H:%M" if isinstance(local, datetime) else "%d/%m/%Y")
    return valor


def _secciones(reporte, excel=False):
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
        if clave not in reporte or (not reporte[clave] and clave != "filas"):
            continue
        columnas = {dimension: etiqueta} | DESGLOSE if dimension else reporte["columnas"]
        if excel and "duracion" in columnas:
            columnas = {**columnas, "duracion_minutos": "Duración (minutos)"}
        claves = tuple(columnas)
        valores = [tuple(_valor_exportado(k, f, excel) for k in claves) for f in reporte[clave]]
        yield titulo, list(columnas.values()), valores, [k.endswith("_centavos") for k in claves]


def _metadatos(reporte):
    return [
        ("Finanzas", reporte["departamento"]), ("Alcance", reporte["alcance"]),
        ("Generado", reporte["generado"]), ("Usuario generador", reporte["generador"]),
        *((clave, _fecha_filtro(valor) if clave in {"Fechas", "Desde", "Hasta", "Cierre desde",
                                                   "Cierre hasta", "Fecha de referencia"} else valor)
          for clave, valor in reporte["filtros"].items()),
    ]


def _fecha_filtro(valor):
    if isinstance(valor, date):
        return valor.strftime("%d/%m/%Y")
    if isinstance(valor, str):
        return re.sub(r"(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)", r"\3/\2/\1", valor)
    return valor


def _configurar_impresion(hoja, *, apaisada=True):
    hoja.sheet_view.showGridLines = False
    hoja.sheet_properties.pageSetUpPr.fitToPage = True
    hoja.page_setup.orientation = "landscape" if apaisada else "portrait"
    hoja.page_setup.paperSize = hoja.PAPERSIZE_LETTER
    hoja.page_setup.fitToWidth = 1
    hoja.page_setup.fitToHeight = 0
    hoja.oddFooter.left.text = SISTEMA
    hoja.oddFooter.right.text = "Página &P de &N"


def reporte_excel(reporte):
    libro = Workbook()
    libro.properties.creator = UNIVERSIDAD
    libro.properties.title = reporte["titulo"]
    portada = libro.active
    portada.title = "Consulta"
    _configurar_impresion(portada, apaisada=False)
    portada.column_dimensions["A"].width = 24
    portada.column_dimensions["B"].width = 68
    for i, texto in enumerate((UNIVERSIDAD, f"{FINANZAS} · {SISTEMA}", reporte["titulo"]), 1):
        portada.merge_cells(start_row=i, start_column=1, end_row=i, end_column=2)
        portada.cell(i, 1, texto).font = Font(bold=True, size=16 if i != 2 else 11, color="075B47")
        portada.row_dimensions[i].height = 23
    portada.append(("Datos de la consulta", ""))
    for etiqueta, valor in _metadatos(reporte):
        portada.append((etiqueta, valor))
        portada.cell(portada.max_row, 1).font = Font(bold=True, color="075B47")
        portada.cell(portada.max_row, 2).alignment = Alignment(wrap_text=True, vertical="top")
        portada.row_dimensions[portada.max_row].height = 16 * len(wrap(str(valor), 60) or [""])
    for nota in reporte["notas"]:
        fila = portada.max_row + 1
        portada.merge_cells(start_row=fila, start_column=1, end_row=fila, end_column=2)
        portada.cell(fila, 1, nota).alignment = Alignment(wrap_text=True, vertical="center")
        portada.row_dimensions[fila].height = 16 * len(wrap(nota, 82))
    for titulo, encabezados, filas, moneda in _secciones(reporte, excel=True):
        hoja = libro.create_sheet(titulo)
        _configurar_impresion(hoja, apaisada=len(encabezados) > 4)
        hoja.append(encabezados)
        hoja.freeze_panes = "A2"
        hoja.auto_filter.ref = f"A1:{get_column_letter(len(encabezados))}{len(filas) + 1}"
        hoja.print_title_rows = "1:1"
        hoja.row_dimensions[1].height = 31
        anchos = []
        for columna, encabezado in enumerate(encabezados, 1):
            muestra = filas[:100]
            ancho = max(17, min(48, max([len(encabezado), *(len(str(f[columna - 1] or "")) for f in muestra)]) + 3))
            anchos.append(ancho)
            hoja.column_dimensions[get_column_letter(columna)].width = ancho
        for celda in hoja[1]:
            celda.fill = PatternFill("solid", fgColor="075B47")
            celda.font = Font(color="FFFFFF", bold=True)
            celda.alignment = Alignment(wrap_text=True)
        for i, fila in enumerate(filas):
            hoja.append([v / 100 if moneda and moneda[j] and v is not None else v for j, v in enumerate(fila)])
            lineas = 1
            for j, celda in enumerate(hoja[hoja.max_row]):
                if i % 2 == 0:
                    celda.fill = PatternFill("solid", fgColor="EDF6F1")
                if (moneda and moneda[j]) or (moneda is None and j == 1 and reporte["indicadores"][i]["moneda"]):
                    celda.number_format = FORMATO_MXN
                    celda.alignment = Alignment(horizontal="right", vertical="top")
                elif isinstance(celda.value, datetime):
                    celda.number_format = "dd/mm/yyyy hh:mm"
                elif isinstance(celda.value, date):
                    celda.number_format = "dd/mm/yyyy"
                elif isinstance(celda.value, str):
                    celda.alignment = Alignment(wrap_text=True, vertical="top")
                    lineas = max(lineas, len(wrap(celda.value, anchos[j] - 3)))
            hoja.row_dimensions[hoja.max_row].height = min(409, 15 * lineas)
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
    doc = SimpleDocTemplate(salida, pagesize=pagina, leftMargin=28, rightMargin=28, topMargin=22, bottomMargin=32,
                            title=reporte["titulo"], author=UNIVERSIDAD)
    ancho = doc.width - 12
    texto = ParagraphStyle("Celda", fontName="Helvetica", fontSize=8, leading=9, textColor=TEXTO, splitLongWords=1)
    titulo = ParagraphStyle("Título", parent=texto, fontName="Helvetica-Bold", fontSize=19, leading=23, textColor=VERDE)
    subtitulo = ParagraphStyle("Subtítulo", parent=texto, fontName="Helvetica-Bold", fontSize=10, leading=13,
                               textColor=VERDE, keepWithNext=True)
    encabezado = ParagraphStyle("Encabezado", parent=texto, fontName="Helvetica-Bold", textColor=VERDE)
    monto = ParagraphStyle("Monto", parent=texto, alignment=TA_RIGHT)
    valor_indicador = ParagraphStyle("Indicador", parent=encabezado, fontSize=12, leading=15)

    def p(valor, estilo=texto):
        return Paragraph(escape(str(valor) if valor is not None else "—"), estilo)

    def peso(valor):
        return "—" if valor is None else f"{'-' if valor < 0 else ''}${abs(valor):,.2f}"

    identidad = [p(UNIVERSIDAD, encabezado), p(f"{FINANZAS} · {SISTEMA}"), p(reporte["titulo"], titulo)]
    if LOGO.is_file():
        w, h = ImageReader(str(LOGO)).getSize()
        escala = min(114 / w, 42 / h)
        membrete = Table([[Image(str(LOGO), width=w * escala, height=h * escala), identidad]],
                         colWidths=[127, ancho - 127], style=[("VALIGN", (0, 0), (-1, -1), "MIDDLE")])
        historia = [membrete]
    else:
        historia = identidad
    metadatos = [Paragraph(f"<b>{escape(k)}</b>  {escape(str(v))}", texto) for k, v in _metadatos(reporte)]
    pares = [metadatos[i:i + 2] + ([p("")] if i + 1 == len(metadatos) else [])
             for i in range(0, len(metadatos), 2)]
    historia += [Table(pares, colWidths=[ancho / 2] * 2, style=[
        ("VALIGN", (0, 0), (-1, -1), "TOP"), ("TOPPADDING", (0, 0), (-1, -1), 2),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 2), ("LINEABOVE", (0, 0), (-1, 0), .5, BORDE),
    ])]

    if reporte["indicadores"]:
        tarjetas = [[p(i["etiqueta"], encabezado),
                     p(peso(i["valor"] / 100) if i["moneda"] else i["valor"], valor_indicador)]
                    for i in reporte["indicadores"]]
        rejilla = [(tarjetas[i:i + 3] + [""] * 3)[:3] for i in range(0, len(tarjetas), 3)]
        historia += [Spacer(1, 6), p("Indicadores", subtitulo),
                     Table(rejilla, colWidths=[ancho / 3] * 3, style=[
                         ("BACKGROUND", (0, 0), (-1, -1), CLARO), ("VALIGN", (0, 0), (-1, -1), "TOP"),
                         ("INNERGRID", (0, 0), (-1, -1), 2, "white"),
                         ("TOPPADDING", (0, 0), (-1, -1), 2), ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
                     ])]

    def tabla(cabeceras, filas, moneda, espacio, nombre=None):
        celdas = [[p(c, encabezado) for c in cabeceras]]
        minimos = []
        pesos = []
        for j, cabecera in enumerate(cabeceras):
            valores = [str(f[j]) for f in filas[:100] if f[j] is not None]
            muestra = max(map(len, valores), default=0)
            if moneda[j]:
                valores = [peso(f[j] / 100) for f in filas if f[j] is not None]
            palabras = [v for v in valores[:100] if v.startswith(("CJ-", "TC-"))]
            if moneda[j]:
                palabras = valores
            palabras += cabecera.split()
            minimo = max((stringWidth(v, "Helvetica", 8) for v in palabras), default=0) + 9
            minimos.append(max(34, minimo))
            limite = 75 if cabecera.startswith(("Concepto", "Beneficio")) else 25
            pesos.append(max(4, min(6 if moneda[j] else limite, max(len(cabecera), muestra))))
        disponible = max(0, espacio - sum(minimos))
        anchos = [minimo + disponible * peso_col / sum(pesos) for minimo, peso_col in zip(minimos, pesos)]
        for fila in filas:
            celdas.append([p(peso(v / 100) if v is not None and moneda[j] else v,
                             monto if moneda[j] else texto) for j, v in enumerate(fila)])
        cabecera = 1 if nombre else 0
        estilo_titulo = []
        if nombre:
            celdas.insert(0, [p(nombre, subtitulo)] + [""] * (len(cabeceras) - 1))
            estilo_titulo = [("SPAN", (0, 0), (-1, 0))]
        return LongTable(celdas, colWidths=anchos, repeatRows=(cabecera,),
                         splitByRow=1, splitInRow=0, style=TableStyle(estilo_titulo + [
                             ("BACKGROUND", (0, cabecera), (-1, cabecera), CLARO),
                             ("ROWBACKGROUNDS", (0, cabecera + 1), (-1, -1), ["white", "#F7FAF8"]),
                             ("LINEBELOW", (0, cabecera), (-1, -1), .3, BORDE),
                             ("VALIGN", (0, 0), (-1, -1), "TOP"),
                             ("LEFTPADDING", (0, 0), (-1, -1), 4), ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                             ("TOPPADDING", (0, 0), (-1, -1), 2), ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
                         ]))

    secciones = [s for s in _secciones(reporte) if s[3] is not None and s[2]]
    comparativos = secciones[:2]
    if [s[0] for s in comparativos] == ["Distribución por medio", "Flujo por fecha"] and len(comparativos[1][2]) <= 5:
        historia += [Spacer(1, 7), Table([[[p(nombre, subtitulo), tabla(cab, filas, moneda, ancho / 2 - 12)]
                                           for nombre, cab, filas, moneda in comparativos]],
                                         colWidths=[ancho / 2] * 2, style=[("VALIGN", (0, 0), (-1, -1), "TOP")])]
        secciones = secciones[2:]
    for nombre, cabeceras, filas, moneda in secciones:
        historia.extend([Spacer(1, 6), tabla(cabeceras, filas, moneda, ancho, nombre)])
    if not reporte["filas"]:
        historia.extend([Spacer(1, 8), p("Sin resultados para los filtros aplicados.", encabezado)])
    if reporte["notas"]:
        historia.extend([Spacer(1, 6), p("Notas de lectura", subtitulo), *(p(nota) for nota in reporte["notas"])])

    def pie(canvas, documento):
        canvas.setFillColor(SECUNDARIO)
        canvas.setFont("Helvetica", 8)
        canvas.setStrokeColor(BORDE)
        canvas.line(28, 28, pagina[0] - 28, 28)
        canvas.drawString(28, 16, f"{SISTEMA} · {FINANZAS}")
        canvas.drawRightString(pagina[0] - 28, 16, f"Página {documento.page}")

    doc.build(historia, onFirstPage=pie, onLaterPages=pie)
    return salida.getvalue()


def version_consulta(datos):
    return sha256(json.dumps(jsonable_encoder(datos), sort_keys=True, separators=(",", ":")).encode()).hexdigest()


class ConsultaExportable:
    def __init__(self, exportable: bool = False, formato: Literal["excel", "pdf"] | None = None,
                 version: str | None = Query(None, pattern=r"^[0-9a-f]{64}$")):
        self.formato = formato
        self.version = version
        self.solicitada = exportable or formato is not None

    def responder(self, nombre, documento, *, generador, generado, huella=None):
        huella = huella or version_consulta(documento)
        if self.formato is None:
            return huella
        if huella != self.version:
            raise HTTPException(409, "Los resultados cambiaron. Actualiza la consulta antes de descargar.")
        return descargar_reporte(nombre, {**documento, "generador": generador, "generado": generado}, self.formato)


def descargar_reporte(nombre, documento, formato):
    contenido, tipo, extension = (
        (reporte_excel(documento), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "xlsx")
        if formato == "excel" else (reporte_pdf(documento), "application/pdf", "pdf")
    )
    return Response(contenido, media_type=tipo, headers={
        "Content-Disposition": f'attachment; filename="{nombre}.{extension}"',
        "Cache-Control": "private, no-store",
    })
