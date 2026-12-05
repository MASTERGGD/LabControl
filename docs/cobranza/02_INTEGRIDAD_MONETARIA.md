# Etapa 2 · Integridad monetaria de Cobranza

Publicada en Railway el 5 de diciembre de 2026 como parte de la Publicación 01. La concurrencia en PostgreSQL 18 fue aprobada. Las secciones de validación local conservan sus resultados históricos. [Resultado en producción](CONTROL_PUBLICACION_01.md#resultado-en-producción--5-de-diciembre-de-2026)

**4 de diciembre de 2026 · Preparación local**

## Diagnóstico y reproducción

Se revisaron el estado de Git, Continuidad y el changelog antes de intervenir. Se conservaron los cambios de permisos de la Etapa 1 y el trabajo previo de otros módulos. La línea base fue de 22 pruebas aprobadas en Cobranza y Departamentos, con SQLite temporal. Pytest utilizó el entorno de pruebas local fuera del sandbox de sockets de Windows, conforme al diagnóstico de la etapa anterior.

| Escenario reproducido antes del cambio | Causa | Antes | Después |
|---|---|---:|---:|
| Recibo de $275 cuyo cobro se declaró no recibido y cuya cancelación se autorizó con el turno abierto | El esperado sumaba el importe de todos los recibos en efectivo vinculados al turno | $275 esperados | $0 esperados, sin devolución ficticia |
| Recibo original de $275 y recibo corregido por reaplicación de los mismos $275 | El agregado de entradas sumaba los importes de ambos documentos | $550 en transferencias | $275 recibidos, con $550 de importe documental bruto |

Las dos regresiones se ejecutaron antes de cambiar los cálculos y fallaron por esas diferencias. Después del cambio pasan y comprueban también el estado pendiente, los folios conservados y el límite local de fecha. [Pruebas](../../backend/tests/test_integridad_cobranza.py#L48)

## Reglas y contrato de cálculo

Los cálculos conservan centavos enteros. Los pagos y eventos existentes aportan sus importes históricos. El tabulador actual sigue determinando la tarifa para **nuevos** cobros.

| Indicador | Definición y origen |
|---|---|
| Importe documental | Importe de cada recibo emitido. Cancelaciones, correcciones y comprobantes de $0 conservan su identificación y estado. `resumen.importe_centavos` suma documentos filtrados. Los importes de `vigencia` siguen siendo documentales por compatibilidad. |
| Efectivo y transferencias recibidos | Suma del importe pagado de cada entrada original por medio. Excluye recibos reaplicados y recepciones rectificadas. La entrega antes del cambio no incrementa el importe. El medio histórico TARJETA puede aparecer en el bruto; sigue deshabilitado para nuevas altas. |
| Rectificación de recepción | Se reconoce el evento de resolución `RECTIFICACION`, o la declaración de no recibido por medio junto con la cancelación y su evento `AUTORIZACION`. Una declaración pendiente o rechazada no resta dinero. La cancelación con dinero recibido conserva la entrada. |
| Devoluciones ejecutadas | Suma de `DEVOLUCION` y `DEVOLUCION_BANCARIA` ya registradas. Una solicitud o un importe autorizado todavía pendiente carece de efecto monetario. Caja deduce solo las devoluciones en efectivo vinculadas al turno ejecutor. |
| Saldo reaplicado | `ingresos.reaplicados_centavos` suma los importes documentales de los recibos reaplicados visibles. El detalle conserva el evento de aplicación en el original. La nueva emisión aporta $0 a las entradas incluso si se emitió en otro día o tiene otro concepto. |
| Bruto y neto del Historial | `ingresos.bruto_centavos` suma medios. `devuelto_centavos` suma las devoluciones ejecutadas asociadas a los folios filtrados; `neto_centavos = bruto_centavos − devuelto_centavos`. Incluye el desglose `devuelto_efectivo_centavos` y `devuelto_transferencias_centavos`. |
| Efectivo esperado en caja | Fondo histórico más efectivo efectivamente recibido en ese turno menos devoluciones en efectivo ejecutadas en ese turno. Las transferencias y los comprobantes de $0 no modifican el saldo físico. |
| Exenciones y descuentos | El comprobante cubierto al 100 % cuenta como documento y aporta $0. La beca parcial aporta lo efectivamente cobrado. La copia del beneficio aplicado conserva la tarifa, el descuento y la autoridad originales. |

### Filtros y futuros reportes

Historial aplica los filtros de departamento, usuario, fecha, concepto, medio, estado, beneficio y turno al conjunto de **folios** autorizados antes de paginar. Los rangos son días de México aplicados a la fecha de emisión, con límite superior exclusivo al inicio del día siguiente. Para un cobro original, la emisión registrada es la aproximación disponible a la fecha de recepción. Un corregido reaplicado tiene su propia fecha de emisión y carece de entrada nueva. Un filtro por cancelados puede incluir dinero recibido, y un filtro por concepto o turno corregido puede excluir la entrada original porque pertenece a otro folio. Las devoluciones de los folios seleccionados pueden haberse ejecutado fuera del rango. Un neto negativo bajo un filtro es posible cuando ese conjunto contiene una salida real y omite su entrada original.

Para reportes futuros, reutilizar la regla de recepción del backend. Atribuir el ingreso al original con su fecha de alta, las devoluciones y rectificaciones a sus respectivos eventos cuando se requiera un informe por fecha de ejecución, y la reaplicación a su vínculo y evento sin registrarla como entrada. Debe definirse cómo presentar las rectificaciones fuera de periodo sin duplicar su efecto con la exclusión del ingreso original. El neto de Historial es un total de los folios seleccionados; un reporte de flujos por fecha requiere filtros por evento. [Agregado monetario](../../backend/routers/cobranza.py#L395) · [Filtros](../../backend/routers/cobranza.py#L813)

## Cortes y trazabilidad

Los turnos abiertos aplican la regla monetaria al esperado y a la validación del cierre. Una rectificación posterior conserva el efectivo cobrado y el conteo oficial guardados en el corte cerrado, así como el contado, diferencia, fechas y observaciones. El esperado oficial de un corte cerrado sigue derivándose del efectivo congelado y las devoluciones de ese turno. Una devolución posterior se vincula a la caja que la ejecuta. La vista de movimientos muestra las rectificaciones con folio, importe, autor y fecha separados de las devoluciones.

Transferencias, descuentos, exenciones y devoluciones del turno se derivan de datos vinculados y carecen de una copia completa persistida del resumen de corte. Las transferencias de un corte cerrado se proyectan con los eventos de rectificación hasta la hora del cierre. Esta consulta puede corregir un complemento dinámico de un corte anterior si antes del cierre ya se había autorizado una rectificación bancaria. Las cifras oficiales de efectivo permanecen congeladas. La persistencia integral y el PDF de corte corresponden a la Etapa 4. [Corte y métricas](../../backend/routers/cobranza.py#L1050) · [Trazabilidad de movimientos](../../backend/routers/cobranza.py#L1141)

## Archivos y superficies

- [Router de Cobranza](../../backend/routers/cobranza.py#L366). `_recepcion_rectificada`, `_importe_recibido` y `_ingresos_historial` centralizan criterios con pagos y eventos existentes. `historial`, `_serializar_turno` y `movimientos_turno` consumen esos criterios.
- [Historial](../../frontend/src/pages/admin/Cobranza.jsx#L1211) muestra ingresos recibidos y recibos vigentes por separado, con devoluciones ejecutadas y neto cuando corresponde. [Inicio administrativo](../../frontend/src/pages/DashboardAdministrativo.jsx#L91) muestra entradas del día desde el mismo campo de la API.
- [Control de caja](../../frontend/src/pages/admin/ControlCaja.jsx#L281) muestra la recepción rectificada por separado. Detalle, Cancelaciones y PDF siguen mostrando el importe del folio y los eventos financieros del pago. Los recibos, el QR y el generador PDF conservan su contrato.
- [Pruebas operativas](../../backend/tests/test_cobranza.py#L24), [regresiones monetarias](../../backend/tests/test_integridad_cobranza.py#L48) y [prueba de Historial](../../frontend/src/pages/admin/Cobranza.test.jsx#L345).

## Matriz de aceptación local

Pasaron 25 casos de backend entre Integridad de Cobranza, Cobranza y Departamentos, y 261 pruebas de frontend. Se reprodujeron los dos defectos con la línea base antes de modificar el cálculo. Las pruebas de interfaz comprobaron que Historial e Inicio usan el importe monetario incluso cuando el importe documental es mayor.

Los importes de esta tabla están en MXN. Los casos corresponden a datos sintéticos y a las aserciones de las suites citadas.

| Escenario | Esperado y observado en las pruebas locales |
|---|---|
| Efectivo exacto | Pago de $1,500: entrada de $1,500. |
| Efectivo con cambio | Pago de $150 con $200: cambio $50 y esperado $650 con fondo de $500. |
| Transferencia | $350 registrados conserva referencia y no mueve el esperado de $255. La referencia duplicada devuelve 409. |
| Beca parcial y cambio de tarifa | Tarifa $1,500, descuento $450, cobrado $1,050. Se conserva esa información tras registrar una nueva tarifa de $1,700. |
| Beca del 100 % | EXENTO, $0 recibidos y una exención. |
| Cancelación sin devolución | Esperado de $1,245 permanece después de autorizar la cancelación, antes de la salida real. |
| Devolución total en el mismo turno | Sale $245 y esperado pasa de $1,245 a $1,000. |
| Devolución parcial | Sale $175 de $350 en la prueba bancaria y queda neto de $175 en la reaplicación parcial probada. |
| Devolución en turno posterior | Una caja sin efectivo devuelve 409. En otra caja con $500, una salida autorizada de $245 deja $255 y conserva el corte anterior en $1,245. |
| Devolución bancaria | Se registra la salida de $175 por evento y el esperado físico sigue en $255. |
| Declaración pendiente y rectificación autorizada | La declaración pendiente mantiene $275. La autorización baja a $0 y aparecen cero devoluciones. |
| Rectificación de turno abierto y cierre | El corte de la incidencia en el flujo de API cierra con esperado y contado de $0, diferencia $0. |
| Rectificación posterior | Corte original esperado y contado de $275 permanece igual. Su transferencia de $275 también se conserva a fecha del corte. Historial corrige ambas entradas y movimientos presenta los dos eventos. |
| Reaplicación y rangos | Ambos folios: documental $550, recibido $275. Original solo: $275 recibidos. Corregido solo: $0 recibidos y $275 documentales. Se verificó la medianoche local entre 05:59 y 06:00 UTC y que la reaplicación no altera el corte del original. |
| Reintentos y reimpresión | El reintento de alta devuelve el mismo folio, el reintento de devolución devuelve 409 y el PDF mantiene el folio y el importe. |
| Consistencia y cortes | Los mismos $275 descartados en caja abierta se excluyen del historial. El corte ya cerrado conserva sus cifras. |
| Permisos y aislamiento | Se conserva la separación entre supervisión y operación. Un segundo departamento y su devolución de $275 quedan fuera del historial de la cuenta, y el acceso directo devuelve 403. |

## Límites, reversión y continuidad

El flujo admite un recibo corregido por original. La reaplicación utiliza el saldo autorizado y carece de modalidad mixta para cobrar un complemento en ese mismo recibo. Un reemplazo con cobro nuevo, cuando las reglas actuales lo admiten, se reconoce como una entrada independiente. Se mantiene una ejecución de devolución por folio y medio en el flujo actual. Si una rectificación revela que se efectuaron salidas sobre un saldo incorrecto, las cuentas reflejan el déficit observado sin generar fondos ficticios. Finanzas conserva la justificación del ajuste y del conteo.

La concurrencia en PostgreSQL permanece pendiente. El motor Docker local no estaba iniciado y no se encontró un servidor PostgreSQL local disponible. SQLite no acredita bloqueos de filas. Antes de habilitar producción deben verificarse apertura simultánea, revocación o inactivación frente a apertura, titularidad, cobros y devoluciones concurrentes y reintentos. El cierre valida el esperado, y un cambio que lo deje igual puede alterar el conjunto de operaciones mostrado. La versión integral del resumen corresponde a la Etapa 4.

Para revertir, restaurar únicamente el cálculo y la presentación de esta etapa, preservando el trabajo de permisos y demás cambios del árbol. Una versión anterior volvería a mostrar los dos defectos documentados. Revisar cualquier corte generado durante una publicación futura antes de reabrir operación con la versión anterior. Esta preparación no requiere migración ni restauración de datos.

Para la Etapa 3, reutilizar el esperado corregido y las protecciones de titularidad al simplificar la apertura. Conservar los fondos históricos hasta que se autorice el cambio de procedimiento. La Etapa 3 queda pendiente de revisión.

**Actualización de la candidata.** La comprobación concurrente posterior en PostgreSQL 18.7 está documentada en [Candidata de publicación 01](CANDIDATA_PUBLICACION_01.md). Las condiciones institucionales se mantienen pendientes.
