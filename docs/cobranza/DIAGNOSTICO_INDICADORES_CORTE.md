# Diagnóstico de indicadores del corte TC-000002

Revisión de solo lectura del código publicado en `0c51422b1d598434f9a9dd5bf837d3dec021ea38` y de los importes observados en la captura. La interpretación de este folio se basa en esos datos visibles. El vínculo concreto entre el recibo y la rectificación se puede comprobar en su composición al cierre.

| Indicador | Fuente y alcance |
|---|---|
| Descuentos otorgados | El resumen suma `beneficio.descuento_centavos` de todos los recibos vinculados al turno. La consulta carece de filtro por estado, rectificación o reaplicación. El importe es el beneficio documentado en el recibo y no acredita que se haya recibido dinero ni que el servicio siga vigente. |
| Servicios cubiertos | Cuenta recibos del turno con medio `EXENTO`, también sin filtro de cancelación. Un descuento parcial puede producir un recibo monetario con medio Efectivo y dejar esta cuenta en cero. |
| Recibos emitidos | Cuenta todas las filas de pago vinculadas al turno, incluso canceladas, rectificadas o reaplicadas. En el corte se conserva el conteo documentado al cierre. |
| Recibos y movimientos asociados | Suma tres listas congeladas: recibos, devoluciones físicas atribuidas al turno y rectificaciones de recepciones de recibos vinculados. Una rectificación asociada a un recibo puede llevar la cuenta a dos con un solo folio. Las referencias a otros eventos guardadas para validar la composición no se suman por separado. |
| Cobros e ingresos | Los cobros excluyen la recepción rectificada y la reaplicación de dinero previo. El indicador de ingresos del turno suma efectivo y transferencias recibidos. La devolución física se expone por separado y se descuenta para calcular el esperado. |

Los $300 de descuento y los $300 de rectificación representan conceptos distintos. La rectificación muestra el importe original cuya recepción se corrigió. Su coexistencia con un recibo, cero servicios exentos y cero ingresos es compatible con el contrato. Los dos importes de $300 no deben sumarse ni compensarse. [Serialización del turno](../../backend/routers/cobranza.py#L1186) · [Composición](../../backend/routers/cobranza.py#L1343)

## Comparación entre vistas

- **Control de caja e historial de cortes.** Para cortes con resumen congelado ambas vistas usan la misma composición. El detalle muestra el descuento documental, los recibos, las exenciones y la rectificación.
- **Historial de pagos.** Distingue el resumen documental, la vigencia según el estado del recibo y los ingresos efectivos. Sus filtros pueden seleccionar otro conjunto de pagos. La sección de vigencia excluye los cancelados y los ingresos excluyen el dinero cuya recepción se rectificó. [Agregados del historial](../../backend/routers/cobranza.py#L992)
- **Reportes.** La vista Cortes usa el resumen congelado para esperado, contado, diferencia y transferencias. Los reportes de operación usan sus filtros de periodo y alcance. En Beneficios, el descuento documental excluye reaplicaciones y se presenta por estado, con un criterio distinto al agregado del turno. [Reportes de Cobranza](../../backend/services/reportes_cobranza.py#L139)
- **PDF individual.** Usa los mismos importes y recuentos de cierre cuando la composición está disponible. Presenta efectivo, transferencias, rectificaciones, recibos, exenciones y movimientos asociados. El descuento agregado de Control de caja no figura como campo en el comprobante individual. [Generador PDF](../../backend/services/corte_cobranza.py)

La combinación observada se explica por la separación entre cifras documentales y dinero recibido. La etiqueta «Descuentos otorgados» puede interpretarse como beneficio vigente. Cualquier cambio de criterio o rotulado de esos indicadores queda fuera de la mejora visual posterior al cierre.
