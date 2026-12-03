from datetime import date
from io import BytesIO
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfgen.canvas import Canvas
from reportlab.platypus import Image, KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from services.timezone import now_mx


LOGO = Path(__file__).resolve().parents[1] / "assets" / "tutoria" / "utecan_logo.jpg"
VERDE = colors.HexColor("#075B47")
TINTA = colors.HexColor("#172B27")
SECUNDARIO = colors.HexColor("#435A53")
LINEA = colors.HexColor("#CCDAD4")
FONDO = colors.HexColor("#F3F7F5")
ROJO = colors.HexColor("#952323")
AMBAR = colors.HexColor("#80520E")
AZUL = colors.HexColor("#245778")
MARGEN = 29

ETIQUETAS_REPOSICION = {
    "NO_REQUERIDA": "Sin reposición", "PENDIENTE": "Pendiente", "PROGRAMADA": "Programada",
    "EN_CURSO": "En curso", "CANCELADA": "Cancelada",
}


class _PaginasRegistro(Canvas):
    def __init__(self, *args, generado, sesion_id, **kwargs):
        super().__init__(*args, **kwargs)
        self.generado = generado
        self.sesion_id = sesion_id
        self.paginas = []

    def showPage(self):
        self.paginas.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        total = len(self.paginas)
        for pagina in self.paginas:
            self.__dict__.update(pagina)
            ancho, _ = self._pagesize
            self.setStrokeColor(LINEA)
            self.line(MARGEN + 6, 35, ancho - MARGEN - 6, 35)
            self.setFillColor(SECUNDARIO)
            self.setFont("Helvetica", 8)
            self.drawString(MARGEN + 6, 23, "Documento generado por SIGA UTECAN")
            referencia = f" · Sesión {self.sesion_id}" if self.sesion_id is not None else ""
            self.drawString(MARGEN + 6, 13, f"Generación: {self.generado}{referencia}")
            self.drawRightString(ancho - MARGEN - 6, 23, f"Página {self.getPageNumber()} de {total}")
            super().showPage()
        super().save()


def generar_registro_asistencia(sesion, docente, *, papel=letter, firma_individual=True, generado=None):
    """Renderiza el registro serializado por Docencia, sin consultar ni modificar datos."""
    buffer = BytesIO()
    documento = SimpleDocTemplate(
        buffer, pagesize=papel, leftMargin=MARGEN, rightMargin=MARGEN, topMargin=23,
        bottomMargin=42, title="Registro de asistencia", author="Universidad Tecnológica de Candelaria",
    )
    ancho = documento.width - 12
    normal = ParagraphStyle("Registro", fontSize=9, leading=12, textColor=TINTA)
    negrita = ParagraphStyle("RegistroNegrita", parent=normal, fontName="Helvetica-Bold")
    etiqueta = ParagraphStyle("RegistroEtiqueta", parent=normal, fontSize=8, leading=10, textColor=SECUNDARIO)
    encabezado = ParagraphStyle("RegistroTabla", parent=negrita, fontSize=8, leading=10, textColor=colors.white)
    titulo = ParagraphStyle("RegistroTitulo", parent=negrita, fontSize=19, leading=21, textColor=VERDE)
    universidad = ParagraphStyle("RegistroUniversidad", parent=negrita, fontSize=12, leading=14)
    asignatura = ParagraphStyle("RegistroAsignatura", parent=negrita, fontSize=13, leading=16)
    centro = ParagraphStyle("RegistroCentro", parent=normal, alignment=TA_CENTER)

    def p(valor, estilo=normal):
        return Paragraph(escape(str(valor if valor is not None and valor != "" else "—")).replace("\n", "<br/>"), estilo)

    def campo(nombre, valor, estilo=normal):
        return [p(nombre, etiqueta), p(valor, estilo)]

    def fecha(iso):
        return date.fromisoformat(iso).strftime("%d/%m/%Y") if iso else None

    logo = Image(str(LOGO), width=94, height=35, kind="proportional")
    cabecera = Table([[logo, [p("Universidad Tecnológica de Candelaria", universidad),
                              p("REGISTRO DE ASISTENCIA", titulo)]]], colWidths=[110, ancho - 110], hAlign="LEFT")
    cabecera.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("LEFTPADDING", (0, 0), (0, 0), 0),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5), ("LINEBELOW", (0, 0), (-1, -1), 1.3, VERDE),
    ]))
    carga = sesion.get("carga", {})
    horas = (sesion.get("hora_inicio_reposicion") or carga.get("hora_inicio"),
             sesion.get("hora_fin_reposicion") or carga.get("hora_fin"))
    ficha = Table([
        [campo("Asignatura", carga.get("actividad_nombre"), asignatura), "", ""],
        [campo("Docente", docente), campo("Grupo", carga.get("grupo")), campo("Periodo escolar", carga.get("periodo"))],
        [campo("Espacio", carga.get("espacio_nombre")), campo("Fecha de sesión", fecha(sesion.get("fecha"))),
         campo("Horario", "–".join(str(hora) for hora in horas if hora))],
    ], colWidths=[ancho * .52, ancho * .21, ancho * .27], hAlign="LEFT")
    ficha.setStyle(TableStyle([
        ("SPAN", (0, 0), (-1, 0)), ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 2), ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
    ]))
    contenido = [cabecera, Spacer(1, 3), ficha]
    if carga.get("carrera"):
        contenido.append(p(f"Programa educativo · {carga['carrera']}", etiqueta))

    resumen = sesion["resumen"]
    total = resumen["total"]
    presente, falta, retardo, justificada = (resumen.get(k, 0) for k in ("presente", "falta", "retardo", "justificada"))
    # Equivalente a Math.round del Historial, a partir del mismo resumen serializado.
    asistieron = presente + retardo + justificada
    porcentaje = None
    if total:
        valor_asistencia = (asistieron / total) * 100
        entero = int(valor_asistencia)
        porcentaje = entero + (valor_asistencia - entero >= .5)
    metricas = [
        ("Estudiantes", total, TINTA), ("Presentes", presente, VERDE), ("Faltas", falta, ROJO),
        ("Retardos", retardo, AMBAR), ("Justificadas", justificada, AZUL),
        ("Asistencia", f"{porcentaje}%" if porcentaje is not None else "—",
         (AMBAR if porcentaje < 80 else VERDE) if porcentaje else SECUNDARIO),
    ]
    franja = Table([[campo(nombre, valor, ParagraphStyle(
        "RegistroIndicador", parent=negrita, fontSize=12, leading=15, textColor=tono if valor else SECUNDARIO,
    )) for nombre, valor, tono in metricas]], colWidths=[ancho / 6] * 6, hAlign="LEFT")
    franja.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), FONDO), ("LINEABOVE", (0, 0), (-1, 0), .4, LINEA),
        ("LINEBELOW", (0, -1), (-1, -1), .4, LINEA), ("INNERGRID", (0, 0), (-1, -1), .35, LINEA),
        ("TOPPADDING", (0, 0), (-1, 0), 5), ("BOTTOMPADDING", (0, 0), (-1, 0), 5),
    ]))
    contenido.extend([Spacer(1, 5), franja, Spacer(1, 7)])

    columnas = ["N.º", "Matrícula", "Estudiante", "Estado", "Observaciones"]
    if firma_individual:
        columnas.append("Firma")
    medidas = [26, 70, ancho * .36, 66, ancho * .24, 0] if firma_individual else [26, 70, ancho * .45, 66, 0]
    medidas[-1] = ancho - sum(medidas[:-1])
    filas = [[p(nombre, encabezado) for nombre in columnas]]
    observaciones_amplias = []
    for numero, alumno in enumerate(sesion.get("alumnos", ()), 1):
        observacion = alumno.get("observacion")
        nota = p(observacion) if observacion else ""
        if nota and nota.wrap(medidas[4] - 12, documento.height)[1] > documento.height - 100:
            observaciones_amplias.append((numero, observacion))
            nota = p(f"Ver observación de la fila {numero} al final.")
        estado = alumno.get("estado")
        fila = [p(numero, centro), p(alumno.get("matricula")), p(alumno.get("nombre")),
                p(estado.capitalize() if estado else None, negrita), nota]
        filas.append(fila + ([""] if firma_individual else []))
    if len(filas) == 1:
        filas.append([p("La sesión no tiene registros individuales.", etiqueta)] + [""] * (len(columnas) - 1))
    espacio_fila = 2.5
    reglas = [
        ("BACKGROUND", (0, 0), (-1, 0), VERDE), ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, FONDO]),
        ("TOPPADDING", (0, 1), (-1, -1), espacio_fila), ("BOTTOMPADDING", (0, 1), (-1, -1), espacio_fila),
    ]
    reglas.extend(("LINEBELOW", (0, i), (-1, i), .25, LINEA) for i in range(1, len(filas)))
    if firma_individual:
        reglas.append(("LINEBEFORE", (-1, 1), (-1, -1), .35, LINEA))
    if len(sesion.get("alumnos", ())) == 0:
        reglas.append(("SPAN", (0, 1), (-1, 1)))
    bitacora = sesion.get("bitacora") or {}
    informacion = [("Tema desarrollado", bitacora.get("tema_impartido"))]
    avance = bitacora.get("avance_planeacion")
    if avance is not None:
        informacion.append(("Cumplimiento de lo planeado", f"{avance}%"))
    if sesion.get("es_extemporanea"):
        informacion.append(("Captura extemporánea", sesion.get("motivo_extemporaneo")))
    informacion.extend([
        ("Actividades realizadas", bitacora.get("actividades_realizadas")),
        ("Trabajo asignado", bitacora.get("tarea_asignada")),
        ("Tema para retomar", bitacora.get("tema_pendiente")),
        ("Observaciones de la sesión", sesion.get("observacion_general")),
    ])
    if sesion.get("motivo_no_impartida"):
        informacion.append(("Motivo de la sesión no impartida", sesion["motivo_no_impartida"]))
    if sesion.get("es_reposicion") or sesion.get("estado_reposicion"):
        estado = sesion.get("estado_reposicion")
        informacion.append(("Reposición", ETIQUETAS_REPOSICION.get(estado, estado) or "Sesión de reposición"))
        informacion.append(("Fecha original", fecha(sesion.get("fecha_original"))))
        informacion.append(("Motivo de reposición", sesion.get("motivo_reposicion")))
    correcciones = len(sesion.get("correcciones_asistencia") or ())
    if correcciones:
        informacion.append(("Correcciones registradas", correcciones))
    informacion = [(nombre, valor) for nombre, valor in informacion
                   if (valor is not None and str(valor).strip()) or nombre == "Captura extemporánea"]
    firma = Table([[p(docente, centro)], [p("Firma del docente", centro)]],
                  colWidths=[min(240, ancho)], hAlign="CENTER")
    firma.setStyle(TableStyle([
        ("LINEABOVE", (0, 0), (0, 0), .55, SECUNDARIO),
        ("TOPPADDING", (0, 0), (-1, -1), 2), ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
    ]))
    cierre = [Spacer(1, 17), firma]
    tiene_detalles = bool(informacion or observaciones_amplias)
    if not tiene_detalles:
        # Una última fila indivisible de firma viaja con el último registro.
        filas.append([cierre] + [""] * (len(columnas) - 1))
        reglas.extend([
            ("SPAN", (0, -1), (-1, -1)), ("NOSPLIT", (0, -2), (-1, -1)),
            ("BACKGROUND", (0, -1), (-1, -1), colors.white), ("ALIGN", (0, -1), (-1, -1), "CENTER"),
        ])
    tabla = Table(filas, colWidths=medidas, repeatRows=1, splitByRow=1, hAlign="LEFT")
    tabla.setStyle(TableStyle(reglas))
    contenido.append(tabla)

    seccion = ParagraphStyle("RegistroSeccion", parent=negrita, keepWithNext=True, textColor=VERDE)
    detalle = ParagraphStyle("RegistroDetalle", parent=normal, leading=11)
    if informacion:
        contenido.extend([Spacer(1, 8), p("Información de la sesión", seccion)])
        for nombre, valor in informacion:
            if valor is None or not str(valor).strip():
                contenido.append(p(nombre, negrita))
            else:
                texto = escape(str(valor)).replace("\n", "<br/>")
                contenido.append(Paragraph(f"<b>{nombre}:</b> {texto}", detalle))
    for numero, observacion in observaciones_amplias:
        contenido.extend([Spacer(1, 8), Paragraph(f"Observación de la fila {numero}", seccion), p(observacion)])
    if tiene_detalles:
        contenido.append(KeepTogether([contenido.pop(), *cierre]))
    generado = (generado or now_mx()).strftime("%d/%m/%Y %H:%M h")
    documento.build(contenido, canvasmaker=lambda *args, **kwargs: _PaginasRegistro(
        *args, generado=generado, sesion_id=sesion.get("id"), **kwargs,
    ))
    buffer.seek(0)
    return buffer
