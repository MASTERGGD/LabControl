# Diccionario de indicadores de Cobranza

Candidata del 8 de diciembre de 2026, con base de producción `b37de6aa0eec237f0af31732f725bd7bdfa3fcf9`. Los importes se expresan en centavos en la API y se presentan en pesos mexicanos. La fecha se interpreta en Ciudad de México.

## Referencias temporales

| Consulta | Referencia y alcance |
|---|---|
| Caja abierta | Turno activo. Recepciones de recibos vinculados y devoluciones físicas ejecutadas con cargo a ese turno. Su saldo es operativo. |
| Corte, detalle, PDF individual y reporte de cortes | Fecha de cierre y composición congelada. Los eventos posteriores se consultan en el historial. Una cifra sin evidencia se presenta como «No registrado al cierre» o como celda vacía con nota en exportación. |
| Historial de pagos y sus exportaciones | Los filtros de fecha seleccionan folios por emisión. La vigencia es la disponible al consultar y las devoluciones ejecutadas corresponden a esos folios, aunque tengan otra fecha o turno. |
| Reportes de ingresos, beneficios y cancelaciones | Emisión o recepción para la entrada original. Fecha de ejecución para devolución y fecha del evento para rectificación, cancelación y reaplicación. En beneficios, el universo se limita a los folios emitidos con beneficio y excluye copias por reaplicación. |

## Indicadores financieros

| Nombre visible | Criterio, fuente y exclusiones | Pantallas y documentos |
|---|---|---|
| Fondo inicial | Importe guardado al abrir en `TurnoCaja`. | Control de caja, detalle, movimientos y PDF de corte. |
| Cobros en efectivo | Suma de importes de recepciones en efectivo vinculadas, tras el cambio. `_importe_recibido` excluye reaplicados y recepciones rectificadas. Una cancelación con devolución conserva la recepción original. | Control de caja, detalle, movimientos y PDF. Historial y reportes muestran «Efectivo recibido» bajo sus propios filtros. |
| Devoluciones en efectivo | Suma de eventos `DEVOLUCION` imputados al turno. Excluye solicitudes, rectificaciones y devoluciones bancarias. | Caja, detalle, movimientos y PDF. |
| Transferencias vinculadas | Suma de importes recibidos por transferencia en el turno. Excluye reaplicaciones y recepciones rectificadas. | Caja, detalle, historial de cortes, reporte de cortes y PDF. |
| Efectivo esperado | Fondo inicial + cobros en efectivo − devoluciones físicas del turno. | Caja, arqueo, historial de cortes, exportaciones de cortes y PDF. |
| Efectivo contado, diferencia y resultado | Conteo físico declarado. Diferencia = contado − esperado. El signo distingue sobrante, faltante y caja cuadrada. El contado es una declaración y queda fuera de ingresos. | Arqueo, confirmación, detalle, historial y PDF de corte. |
| Ingresos brutos recibidos | Suma de recepciones válidas por medio mediante la lógica existente. La caja muestra efectivo y transferencias vinculadas. Historial y Reportes incluyen tarjeta cuando existe. Una rectificación elimina una recepción indebida. Una reaplicación aporta cero al bruto. | Caja, Historial y Reportes de ingresos con sus exportaciones. |
| Ingresos netos | Bruto menos devoluciones ejecutadas conforme al alcance de cada consulta. La caja muestra bruto y devolución física separada porque su universo difiere de los reportes de Cobranza. | Historial y Reportes de ingresos, PDF y Excel de esas consultas. |

## Indicadores documentales y complementarios

| Nombre visible | Criterio y fuente | Pantallas y documentos |
|---|---|---|
| Recibos emitidos | Número de IDs de `PagoServicio` en la consulta de emisión o el conjunto vinculado al cierre. Incluye vigentes, cancelados, exentos y folios reaplicados. | Historial, Reportes de ingresos, detalle y PDF del corte, Excel y PDF de las consultas pertinentes. |
| Recibos vigentes | Folios cuyo estado difiere de `CANCELADO`. Incluye los pendientes de cancelación hasta que se autoricen. Vigentes más cancelados reconcilian con emitidos. | Historial, Reportes de ingresos, detalle y PDF del corte, exportaciones. |
| Recibos cancelados | Folios con estado `CANCELADO` en el universo y momento consultados. El estado documental es independiente del movimiento de dinero. | Historial, Reportes de ingresos y detalle de corte con sus documentos. |
| Vigentes con cancelación pendiente | Subconjunto de vigentes con estado `CANCELACION_PENDIENTE`. Queda dentro de emitidos y vigentes. | Historial, Reportes de ingresos y composición del corte con sus documentos. |
| Recibos exentos | Folios con medio `EXENTO`; cuenta comprobantes de cobertura total. Mantiene alcance documental, incluso si un folio exento se cancela. | Historial, Reportes y detalle de corte con sus documentos. |
| Descuentos en recibos vigentes y en recibos cancelados | Suma de `beneficio.descuento_centavos` histórico por estado. Cuenta el descuento original una vez y excluye la copia del folio reaplicado. Un folio cancelado conserva su importe en la categoría documental de cancelados. La tarifa histórica se conserva. | Historial y sus exportaciones, Reporte de beneficios por estado y sus exportaciones, detalle y PDF de corte cuando está registrado. |
| Recibos por reaplicación | Folios de reemplazo con `reaplicado` verdadero. Se cuentan como emisión y no se vuelven a sumar sus ingresos ni su descuento copiado. | Historial, detalle de corte y Reportes de ingresos, con sus exportaciones. |
| Rectificaciones de recepción | Historial cuenta folios con recepción rectificada, mediante el evento explícito o la evidencia histórica de autorización y falta de recepción. En movimientos y corte se cuentan los eventos mostrados. El importe físico informativo se presenta aparte. | Detalle y movimientos del corte, Historial, Reportes de ingresos y cancelaciones, exportaciones. |
| Devoluciones ejecutadas | Cuenta eventos de devolución física o bancaria en Historial y reportes. En corte solo los eventos físicos del turno. El importe ejecutado se muestra por separado. | Detalle de corte, movimientos, Historial, reportes, Excel y PDF de consultas. |
| Recibos y eventos asociados | Suma de las listas congeladas de recibos, rectificaciones y devoluciones físicas. Un mismo folio puede aparecer en el recibo y en un evento. | Detalle y PDF del corte. El exportable de movimientos separa sus filas por tipo. |

[Agregados del servidor](../../backend/services/indicadores_cobranza.py) · [Consultas de Cobranza](../../backend/routers/cobranza.py) · [Reportes](../../backend/services/reportes_cobranza.py) · [Exportaciones](../../backend/services/exportar_consultas_cobranza.py)

## Comparativo antes y después

| Antes | Candidata |
|---|---|
| «Descuentos otorgados» en Caja podía incluir recibos cancelados y copias reaplicadas. | Caja abierta prioriza importes financieros. El detalle distingue descuentos por estado en datos nuevos congelados. |
| Historial y exportación mostraban agregados de descuentos con alcances distintos. | Ambos reciben la misma agregación de descuentos de recibos filtrados, con montos por vigencia y cancelación. |
| «Operaciones registradas» podía confundirse con movimientos físicos. | «Recibos emitidos» cuenta folios únicos. El detalle separa recepciones rectificadas, devoluciones ejecutadas y registros asociados. |
| Algunos cortes antiguos se filtraban por un resultado reconstruido con eventos disponibles hoy. | Los filtros de resultado usan la diferencia congelada. Los cortes sin diferencia acreditada siguen visibles en la consulta general. Se conserva su fondo, conteo, cobros y recibos guardados. |
| El corte anterior congelaba un descuento global. | Los cortes nuevos congelan el desglose en el JSON existente. Para cierres previos, los estados se leen de la composición original cuando está completa. Sus importes por estado y las reaplicaciones faltantes se muestran como no registrados. No se requiere migración ni actualización retrospectiva. |

En la reproducción de TC-000002, un folio cancelado con descuento documental de $300 y una rectificación de $300 produjo un recibo emitido, una recepción rectificada y $0 de ingresos. El descuento cancelado permaneció separado. El folio institucional quedó intacto.
