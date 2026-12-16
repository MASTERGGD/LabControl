# Serie de folios de Cobranza

## Estado

Preparado en entorno aislado. Configuración candidata autorizada por Finanzas; no se ha activado ni se ha modificado producción.

## Comportamiento vigente

Los recibos se presentan como `CJ-########`, derivando el número del identificador interno de `cobranza_pagos`. Los folios históricos deben conservarse aunque se active una nueva serie.

## Configuración candidata autorizada

- Prefijo: `UTECAN-`
- Consecutivo inicial: `12990`
- Primer folio esperado: `UTECAN-12990`
- Fecha efectiva propuesta: `2026-12-16` (pendiente de confirmación operativa)

El primer cobro formal debe reservar exactamente `UTECAN-12990`. El consecutivo es independiente del identificador interno, no se reinicia con aperturas o cierres, no se libera al cancelar y solo una operación corregida obtiene un folio nuevo relacionado con el original. La reimpresión conserva el folio almacenado.

La candidata agrega `cobranza_series_folio` y `cobranza_pagos.folio`. La migración deja la serie inactiva; al activarse, la reserva usa bloqueo de fila PostgreSQL dentro de la transacción del pago y la restricción única del folio. Los pagos históricos con `folio` nulo continúan presentándose como `CJ-########`.

## Mecanismo preparado

La activación debe incorporar una configuración de serie con estos datos:

- prefijo autorizado por Finanzas;
- consecutivo inicial autorizado;
- fecha y hora efectiva;
- usuario responsable;
- estado activo;
- fecha de registro de la activación.

Cada pago nuevo debe reservar el siguiente consecutivo dentro de la misma transacción que crea el pago, con bloqueo de la fila de configuración. El folio completo debe guardarse en el pago y tener una restricción única. Las reaplicaciones y correcciones deben conservar sus relaciones históricas.

Antes de activar se deben comprobar, en una transacción de lectura:

- cero turnos de caja abiertos;
- cero pagos en proceso o con operación pendiente de confirmación;
- ausencia de una activación previa que se cruce con la fecha efectiva;
- que el primer folio calculado no exista;
- que el consecutivo no retroceda ni se reutilice.

La operación se registra con el prefijo, el consecutivo inicial, la fecha y hora efectiva y el usuario responsable. La fecha efectiva debe ser el siguiente día hábil o la fecha operativa confirmada por Finanzas.

## Pendiente de activación

Finanzas comunicó el prefijo y el consecutivo inicial. Falta confirmar la fecha efectiva y completar la verificación de turnos abiertos, pagos en proceso, colisiones y ausencia de operaciones pendientes antes de activar. No se debe ejecutar la activación hasta contar con esa confirmación.

## Reversión

La reversión de código conserva la configuración y los folios ya emitidos. No se debe restaurar la base de datos ni renumerar recibos. Si se detecta una colisión, se pausa la cobranza y se concilian las operaciones antes de continuar.
