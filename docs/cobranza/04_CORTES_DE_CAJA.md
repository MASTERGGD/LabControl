# Etapa 4 · Cortes de caja

**Estado:** candidata local basada en `0af9868`. Pendientes el respaldo actualizado y restaurado y la autorización para promover.

## Operación

Desde **Control de caja → Realizar corte**, la persona titular prepara el resumen, cuenta el efectivo y confirma el cierre. El total contado es la opción inicial. Las denominaciones siguen disponibles como apoyo y se conservan en cortes que las registran. Una diferencia requiere una justificación. El turno puede durar varias jornadas y solo se cierra manualmente. El siguiente cobro nuevo en efectivo requiere un turno propio nuevo con fondo cero. Transferencias y exenciones mantienen sus reglas vigentes.

En **Consultar cortes** se filtra por fecha de cierre en horario de Ciudad de México, titular y resultado. La consulta departamental y la descarga respetan los permisos vigentes. La supervisión puede consultar el turno, cortes y movimientos, y no puede cerrar turnos ajenos. El folio de caja identifica también el corte y su PDF. Las firmas impresas son espacios en blanco para uso posterior.

## Preparación, confirmación y persistencia

- `GET /cobranza/{dep_id}/caja/{turno_id}/preparar-corte` obtiene el resumen vigente bajo el bloqueo del departamento y devuelve una versión de la composición. No guarda el corte.
- `POST /cobranza/{dep_id}/caja/{turno_id}/cerrar` vuelve a calcular la composición bajo el mismo bloqueo, comprueba versión y efectivo esperado y persiste el cierre en la misma transacción. Los cobros y eventos que cambian las cifras usan el bloqueo existente. Un cambio de composición provoca HTTP 409 incluso si el efectivo esperado coincide. Un reintento con la misma versión, efectivo, conteo, denominaciones y justificación devuelve el corte existente.
- La revisión Alembic `41c4a5e8d912`, hija de `e3f07cb39a61`, añade `cobranza_turnos.corte_snapshot` nullable. Guarda el resumen confirmado, las referencias a eventos y la vista mínima de recibos, devoluciones y rectificaciones vinculados. El recuento de movimientos del comprobante incluye los recibos y los eventos monetarios visibles de esos dos tipos. El periodo se muestra cuando todos los recibos vinculados identifican el mismo periodo. Los campos previos de cierre siguen guardándose.
- Los cortes anteriores conservan su columna nula. La consulta los identifica como históricos sin resumen congelado y mantiene su lectura a partir de los datos disponibles. Su PDF identifica los importes de cierre que no constan como «No registrado». La migración no rellena ni altera cortes anteriores.
- `GET /cobranza/{dep_id}/caja/{turno_id}/movimientos?al_cierre=true` consulta la composición confirmada cuando existe. Los movimientos ordinarios y el historial de pagos conservan la trazabilidad de hechos posteriores. Esos hechos no se incorporan al PDF ni al resumen oficial del corte ya confirmado. Regenerar el PDF puede cambiar la fecha de generación, con las mismas cifras oficiales.

## Validación aislada

La regresión previa de Etapa 3 cubrió apertura, persistencia entre sesiones, supervisión y RBAC. La Etapa 4 se probó con datos sintéticos, incluidas diferencias con justificación, conteo negativo, cierre sin movimientos, varias jornadas, exenciones, transferencias, devoluciones, rectificaciones, duplicados y cambios concurrentes con o sin variación del efectivo esperado.

Se verificó la migración en PostgreSQL 18.7 desde `e3f07cb39a61`. La revisión visual del PDF tamaño carta usa comprobantes sintéticos de una y dos páginas. El comprobante reutiliza el logotipo y colores institucionales. Los recibos individuales conservan su propio generador.

## Publicación y reversión

1. Comprobar en Railway el SHA activo de backend y frontend, la revisión Alembic y el estado de Control de caja. Coordinar una pausa de operaciones de Cobranza, en especial cierres, mientras coexistan paquetes de distintas versiones.
2. Generar un respaldo nuevo de PostgreSQL y del volumen mediante el procedimiento institucional de la Publicación 01 y su herramienta local `tools/cobranza/publicacion_01.py`. Verificar SHA-256 y cifrado, restaurar en aislamiento, comparar inventario y conteos y aplicar la nueva migración a la copia restaurada antes de promover. La validación sintética de migración ya pasó.
3. Con autorización, promover el SHA exacto a `codex/demo-railway`. Verificar ambos servicios en el mismo SHA, salud, revisión `41c4a5e8d912` y continuidad de configuración. Pedir recarga del frontend antes de retomar cortes. Revisar en producción con los perfiles autorizados y los cortes existentes si los hay.
4. Ante un fallo crítico, mantener la pausa y recuperar el par `0af9868`. Conservar la columna aditiva y cualquier corte confirmado. La versión anterior no interpreta el resumen congelado, por lo que una reversión requiere conservar la pausa de nuevos cortes hasta revisar la continuidad operativa. No ejecutar downgrade ni restaurar base o volumen en una reversión rutinaria.
