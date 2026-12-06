# Etapa 5 · Reportes financieros de Cobranza

**Estado:** publicada en Railway el 5 de diciembre de 2026, desde `2f1032d` hasta `2f1dcbf`.

LabControl `d33b4065-0705-400e-ad8e-c92eb5f84fa6` y dazzling-trust `4adda084-34d5-4e84-9029-c4acb89a38fb` quedaron operativos en el mismo SHA. La portada, `/health` y `/health/db` respondieron HTTP 200. Se verificó el centro de reportes en el paquete público. Las rutas de consulta y exportación respondieron HTTP 401 sin sesión. Control de caja continúa activo. Queda pendiente la comprobación con perfiles autenticados y registros existentes.

## Consulta y alcance

La pestaña **Reportes** aparece dentro de Cobranza para las cuentas con acceso de consulta. Ofrece Resumen, Conceptos, Áreas, Cortes de caja, Cancelaciones y devoluciones, y Becas y descuentos. El API usa el mismo departamento y alcance individual o departamental del historial y los cortes. La exportación vuelve a comprobar esos permisos. No hay cambios de asignaciones, datos o esquema.

Hoy, semana y mes se calculan en Ciudad de México. La semana empieza en lunes. Un intervalo personalizado incluye ambos días. «Cuatrimestre seleccionado» filtra el periodo escolar guardado en el recibo. El mismo criterio puede combinarse con un intervalo de fechas cuando se requiere distinguir el periodo académico de la fecha de operación. Los cortes usan la fecha de cierre y titular, con el alcance del módulo, porque pueden abarcar recibos de varios periodos y medios.

## Indicadores y atribución

| Indicador | Fuente y criterio |
|---|---|
| Ingreso bruto recibido | Importe de los pagos originales que representa dinero recibido, según las funciones monetarias vigentes. Se atribuye a la fecha de registro del recibo original. |
| Devolución ejecutada | Evento de salida en efectivo o bancaria, por fecha de ejecución. Una solicitud o cancelación por sí sola no representa salida. |
| Neto | Ingreso bruto menos devoluciones ejecutadas dentro del intervalo. Un día con solo devoluciones puede mostrar un neto negativo. |
| Rectificación de recepción | El ingreso se corrige en la fecha original, conforme a la detección existente de no recepción. La rectificación también aparece por fecha de evento en Cancelaciones. Ese evento no vuelve a descontarse del neto. |
| Reaplicación | Se identifica el recibo corregido como un documento. La entrada monetaria permanece atribuida al recibo original y su concepto. El documento corregido no añade ingreso ni vuelve a contar el beneficio. |
| Recibos y exenciones | Recibos por fecha de emisión, con su estado documental al consultar. Los servicios cubiertos al 100 % cuentan como operaciones por $0. |
| Conceptos y áreas | Nombre y área guardados en el recibo. Los conceptos inactivos aparecen si tienen operaciones. Cuando existe beneficio se usa su tarifa histórica. Para un recibo sin beneficio se usa el valor registrado del servicio. |
| Becas y descuentos | Beneficio, tarifa y descuento guardados en cada recibo. Se distinguen aplicaciones, estudiantes por matrícula histórica, estado del recibo, importe cobrado y servicios cubiertos. |
| Cortes | Fecha de cierre y resumen confirmado. Se suman faltantes y sobrantes por separado. Las transferencias vinculadas son complementarias. Un cierre o una apertura de turno no registra ingreso. |

El catálogo actual solo sirve de **referencia explícita** para la categoría y su filtro. Los pagos anteriores no almacenan clave ni categoría históricas. Si falta un área en el recibo, se identifica como «Sin área histórica». La consulta de cortes anteriores sin resumen congelado identifica esa limitación y omite las cifras no conservadas. Los ingresos por transferencias representan operaciones registradas, con o sin turno, y no informan saldos bancarios.

## Exportación

Pantalla, Excel y PDF consumen la misma proyección del API. La pantalla envía al exportar la huella de la consulta aplicada. Si cambian los resultados antes de la descarga, se requiere consultar nuevamente. Las exportaciones incluyen filtros, alcance, generación, indicadores y detalle. Los reportes no exponen nombres ni matrículas de estudiantes. Las matrículas se usan internamente para contar beneficiarios distintos. La hoja entrega cifras numéricas en pesos y trata el texto de origen como texto.

## Validación y publicación

Se reutilizaron las pruebas y los criterios de `e323019`. En entorno aislado se verificaron el escenario de diez cobros, $1,000 de efectivo, $500 de transferencia vinculada, corte cuadrado, nueva apertura en cero, transferencias sin turno y devoluciones en otro día. La validación cubrió también rectificaciones, reaplicaciones, beneficios, conceptos inactivos, límites de día, consulta individual y departamental, filtros, períodos vacíos, errores y exportaciones. No se realizaron operaciones en producción.

Para publicar, confirmar ambos servicios en la base estable y promover la candidata exacta solo con autorización. Verificar ambos servicios en el mismo SHA, sus rutas de salud, el paquete de frontend y la consulta y descarga autenticadas, sin registrar pagos. El alcance de lectura no requiere migración ni repetir la restauración institucional. Si se requiere revertir, volver al par `2f1032d` con Control de caja activo.
