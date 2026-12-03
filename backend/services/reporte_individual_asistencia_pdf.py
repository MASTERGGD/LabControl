from io import BytesIO
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import Image, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from services.registro_asistencia_pdf import (
    AMBAR, AZUL, FONDO, LINEA, LOGO, MARGEN, ROJO, SECUNDARIO, TINTA, VERDE, _PaginasRegistro,
)


ESTADOS = {
    "PRESENTE": ("Presente", VERDE, "Únicamente presentes", "Detalle de asistencias"),
    "FALTA": ("Falta", ROJO, "Únicamente faltas", "Detalle de faltas"),
    "RETARDO": ("Retardo", AMBAR, "Únicamente retardos", "Detalle de retardos"),
    "JUSTIFICADA": ("Justificada", AZUL, "Únicamente faltas justificadas", "Detalle de faltas justificadas"),
}


def generar_reporte_individual_asistencia(ficha, conteos, porcentaje, sesiones, rango, estado, generado):
    """Renderiza el resumen del rango y el detalle seleccionado para compartir con el estudiante."""
    salida = BytesIO()
    ancho = letter[0] - 2 * (MARGEN + 6)
    texto = ParagraphStyle("IndividualTexto", fontName="Helvetica", fontSize=9, leading=12, textColor=TINTA)
    destacado = ParagraphStyle("IndividualDestacado", parent=texto, fontName="Helvetica-Bold")
    etiqueta = ParagraphStyle("IndividualEtiqueta", parent=texto, fontSize=8, leading=10, textColor=SECUNDARIO)
    encabezado_tabla = ParagraphStyle("IndividualTabla", parent=destacado, fontSize=8, leading=10, textColor=colors.white)
    titulo = ParagraphStyle("IndividualTitulo", parent=destacado, fontSize=17, leading=20, textColor=VERDE)
    universidad = ParagraphStyle("IndividualUniversidad", parent=destacado, fontSize=12, leading=14)
    nombre = ParagraphStyle("IndividualNombre", parent=destacado, fontSize=13, leading=16)
    subtitulo = ParagraphStyle("IndividualSeccion", parent=destacado, textColor=VERDE, keepWithNext=True, spaceAfter=4)
    estilos_estado = {
        clave: ParagraphStyle(f"Individual{clave}", parent=destacado, textColor=tono)
        for clave, (_, tono, _, _) in ESTADOS.items()
    }

    def literal(valor):
        return escape(str(valor)).replace("\n", "<br/>")

    def p(valor, estilo=texto):
        return Paragraph(literal(valor if valor is not None and valor != "" else "—"), estilo)

    def campo(rotulo, valor, estilo=texto):
        return [p(rotulo, etiqueta), p(valor, estilo)]

    def linea(rotulo, valor):
        return Paragraph(f"<b>{rotulo}:</b> {literal(valor)}", texto)

    logo = Image(str(LOGO), width=94, height=35, kind="proportional") if LOGO.is_file() else ""
    cabecera = Table([[logo, [
        p("Universidad Tecnológica de Candelaria", universidad),
        p("REPORTE INDIVIDUAL DE ASISTENCIA", titulo),
        p("Seguimiento académico", etiqueta),
    ]]], colWidths=[108, ancho - 108], hAlign="LEFT")
    cabecera.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (0, 0), 0),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ("LINEBELOW", (0, 0), (-1, -1), 1.3, VERDE),
    ]))

    filas_ficha = [
        [campo("Estudiante", ficha["estudiante"], nombre), campo("Matrícula", ficha["matricula"]), ""],
        [campo("Asignatura", ficha["asignatura"], destacado), campo("Grupo", ficha["grupo"]), campo("Periodo escolar", ficha["periodo"])],
        [campo("Docente", ficha["docente"]), campo("Fecha de emisión", generado.strftime("%d/%m/%Y")), ""],
    ]
    reglas_ficha = [
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 2), ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
        ("SPAN", (1, 0), (2, 0)), ("SPAN", (1, 2), (2, 2)),
    ]
    if ficha.get("programa"):
        filas_ficha.append([campo("Programa educativo", ficha["programa"]), "", ""])
        reglas_ficha.append(("SPAN", (0, -1), (-1, -1)))
    identificacion = Table(filas_ficha, colWidths=[ancho * .59, ancho * .15, ancho * .26], hAlign="LEFT")
    identificacion.setStyle(TableStyle(reglas_ficha))

    total = sum(conteos.values())
    indicadores = [
        ("Sesiones", total, TINTA), ("Presentes", conteos["PRESENTE"], VERDE),
        ("Faltas", conteos["FALTA"], ROJO), ("Retardos", conteos["RETARDO"], AMBAR),
        ("Justificadas", conteos["JUSTIFICADA"], AZUL),
        ("Asistencia", f"{porcentaje:g} %", (AMBAR if porcentaje < 80 else VERDE) if porcentaje else TINTA),
    ]
    franja = Table([[campo(rotulo, valor, ParagraphStyle(
        f"Individual{rotulo}", parent=destacado, fontSize=12, leading=15, textColor=tono if valor else TINTA,
    )) for rotulo, valor, tono in indicadores]], colWidths=[ancho / 6] * 6, hAlign="LEFT")
    franja.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), FONDO), ("LINEABOVE", (0, 0), (-1, 0), .4, LINEA),
        ("LINEBELOW", (0, -1), (-1, -1), .4, LINEA), ("INNERGRID", (0, 0), (-1, -1), .35, LINEA),
        ("TOPPADDING", (0, 0), (-1, -1), 4), ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))

    filtro, detalle = ESTADOS[estado][2:] if estado in ESTADOS else ("Todos los estados", "Detalle de asistencia")
    horarios = {(clase.carga.hora_inicio, clase.carga.hora_fin) for clase, _ in sesiones}
    horario_comun = len(horarios) == 1 and all(next(iter(horarios)))
    filas = [
        [p(detalle, subtitulo), "", ""],
        [p(rotulo, encabezado_tabla) for rotulo in ("Fecha", "Estado", "Tema y actividad")],
    ]
    for clase, asistencia in sesiones:
        hora_inicio, hora_fin = clase.carga.hora_inicio, clase.carga.hora_fin
        fecha = p(clase.fecha.strftime("%d/%m/%Y"), destacado)
        fecha_hora = [fecha, p(f"{hora_inicio}–{hora_fin}", etiqueta)] if not horario_comun and hora_inicio and hora_fin else fecha
        campos = [
            ("Tema", clase.tema_impartido), ("Actividad", clase.actividades_realizadas),
            ("Trabajo asignado", clase.tarea_asignada), ("Para retomar", clase.tema_pendiente),
        ]
        contenido = [f"<b>{rotulo}:</b> {literal(valor)}" for rotulo, valor in campos if valor and valor.strip()]
        filas.append([
            fecha_hora, p(ESTADOS[asistencia.estado][0], estilos_estado[asistencia.estado]),
            Paragraph("<br/>".join(contenido) or "Sin tema ni actividad registrados", texto),
        ])
    # Intenta saltar por filas antes de dividir una fila que no cabe en una hoja.
    tabla = Table(filas, colWidths=[85, 84, ancho - 169], repeatRows=2, splitByRow=1, splitInRow=1, hAlign="LEFT")
    tabla.setStyle(TableStyle([
        ("SPAN", (0, 0), (-1, 0)), ("LEFTPADDING", (0, 0), (0, 0), 0),
        ("BACKGROUND", (0, 1), (-1, 1), VERDE),
        ("ROWBACKGROUNDS", (0, 2), (-1, -1), [colors.white, FONDO]),
        ("LINEBELOW", (0, 2), (-1, -1), .25, LINEA),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 3), ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
    ]))

    seguimiento = Paragraph(
        f"<b>{literal(ficha['estudiante'])}</b> · {literal(ficha['asignatura'])}", etiqueta,
    )
    _, alto_seguimiento = seguimiento.wrap(ancho, letter[1])
    documento = SimpleDocTemplate(
        salida, pagesize=letter, leftMargin=MARGEN, rightMargin=MARGEN,
        topMargin=max(23, alto_seguimiento + 16), bottomMargin=55,
        title="Reporte individual de asistencia", author="Universidad Tecnológica de Candelaria",
    )

    def marcas_pagina(canvas, doc):
        canvas.setFillColor(SECUNDARIO)
        canvas.setFont("Helvetica", 8)
        canvas.drawString(MARGEN + 6, 41, "Documento informativo para el acompañamiento académico del estudiante.")
        if doc.page > 1:
            seguimiento.drawOn(canvas, MARGEN + 6, letter[1] - alto_seguimiento - 14)

    alcance = [
        linea("Periodo consultado", rango), linea("Filtro aplicado", filtro),
        linea("Registros incluidos", f"{len(sesiones)} de {total} sesiones"),
    ]
    if horario_comun:
        inicio, fin = next(iter(horarios))
        alcance.append(linea("Horario de los registros incluidos", f"{inicio}–{fin}"))
    documento.build([
        cabecera, Spacer(1, 3), identificacion, Spacer(1, 7),
        p("Resumen general del periodo consultado", subtitulo), franja, Spacer(1, 8),
        *alcance, Spacer(1, 8),
        tabla,
    ], onFirstPage=marcas_pagina, onLaterPages=marcas_pagina, canvasmaker=lambda *args, **kwargs: _PaginasRegistro(
        *args, generado=generado.strftime("%d/%m/%Y · %H:%M h"), sesion_id=None, **kwargs,
    ))
    salida.seek(0)
    return salida
