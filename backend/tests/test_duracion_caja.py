
from datetime import datetime, timedelta
from io import BytesIO
from unittest import TestCase
from unittest.mock import MagicMock

from openpyxl import load_workbook

from services.corte_cobranza import generar_corte_pdf
from services.duracion_caja import formato_duracion_turno, minutos_turno
from services.exportar_consultas_cobranza import cortes_operativos
from services.exportar_reportes_cobranza import reporte_excel
from services.reportes_cobranza import reporte_cortes


class DuracionCajaTest(TestCase):
    def test_formatos_y_dias_transcurridos(self):
        inicio = datetime.fromisoformat("2026-12-07T23:55:00-06:00")
        for segundos, esperado in (
            (59, "Menos de 1 min"), (900, "15 min"), (3600, "1 h"), (5580, "1 h 33 min"),
            (73080, "20 h 18 min"), (86400, "1 día"), (87300, "1 día, 15 min"),
            (130500, "1 día, 12 h 15 min"), (172800, "2 días"), (259200, "3 días"),
            (297300, "3 días, 10 h 35 min"),
        ):
            with self.subTest(segundos=segundos):
                cierre = inicio + timedelta(seconds=segundos)
                self.assertEqual(formato_duracion_turno(minutos_turno(inicio, cierre)), esperado)
        self.assertEqual(minutos_turno("2022-04-02T12:00:00-06:00", "2022-04-03T12:00:00-05:00"), 1380)
        self.assertIsNone(minutos_turno(inicio, None))
        self.assertIsNone(minutos_turno(inicio, inicio - timedelta(seconds=1)))

    def test_excel_conserva_duracion_visible_y_minutos_numericos(self):
        corte = {
            "folio": "TC-000003", "cajero": "Operación de prueba", "esperado_centavos": 0,
            "contado_centavos": 0, "diferencia_centavos": 0, "transferencias_centavos": 0,
            "abierto_en": "2026-12-04T12:00:00Z", "cerrado_en": "2026-12-07T22:35:00Z",
        }
        documento = cortes_operativos([corte], {})
        self.assertEqual(documento["filas"][0]["duracion"], "3 días, 10 h 35 min")
        self.assertNotIn("duracion_minutos", documento["columnas"])
        documento.update(departamento="Finanzas", alcance="Individual", generado="Prueba", generador="Prueba")
        hoja = load_workbook(BytesIO(reporte_excel(documento)))["Detalle del reporte"]
        columnas = {celda.value: celda.column for celda in hoja[1]}
        self.assertEqual(hoja.cell(2, columnas["Duración"]).value, "3 días, 10 h 35 min")
        minutos = hoja.cell(2, columnas["Duración (minutos)"])
        self.assertEqual(minutos.value, 4955)
        self.assertEqual(minutos.data_type, "n")
        self.assertEqual(hoja.cell(2, columnas["Apertura"]).data_type, "d")

    def test_reporte_de_cortes_y_pdf_utilizan_la_duracion_historica(self):
        inicio = datetime.fromisoformat("2026-12-07T08:00:00-06:00")
        cierre = inicio + timedelta(days=1, hours=12, minutes=15)
        consulta = MagicMock()
        consulta.filter.return_value = consulta
        turno = consulta.order_by.return_value[0]
        turno.id = 3
        turno.cajero = "Operación de prueba"
        turno.abierto_en = inicio
        turno.cerrado_en = cierre
        turno.corte_snapshot = {}
        turno.contado_centavos = 0
        consulta.order_by.return_value.__iter__.return_value = iter([turno])
        documento = reporte_cortes(consulta, inicio, cierre + timedelta(days=1), None, None)
        self.assertEqual(documento["filas"][0]["duracion"], "1 día, 12 h 15 min")
        self.assertEqual(documento["filas"][0]["duracion_minutos"], 2175)
        pdf = generar_corte_pdf({"folio": "TC-000003", "abierto_en": inicio, "cerrado_en": cierre,
                                 "cajero": turno.cajero, "recibos": 0, "cantidad_movimientos": 0})
        self.assertTrue(pdf.startswith(b"%PDF"))
