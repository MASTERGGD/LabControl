# Serie de folios de Cobranza

## Estado

Preparado en entorno aislado. No existe un prefijo ni un consecutivo inicial autorizado y no se ha modificado producción.

## Comportamiento vigente

Los recibos se presentan como `CJ-########`, derivando el número del identificador interno de `cobranza_pagos`. Los folios históricos deben conservarse aunque se active una nueva serie.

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

## Pendiente de Finanzas

Faltan el prefijo y el número exacto del primer folio. No se debe ejecutar la activación hasta recibir ambos valores y la fecha operativa.

## Reversión

La reversión de código conserva la configuración y los folios ya emitidos. No se debe restaurar la base de datos ni renumerar recibos. Si se detecta una colisión, se pausa la cobranza y se concilian las operaciones antes de continuar.
