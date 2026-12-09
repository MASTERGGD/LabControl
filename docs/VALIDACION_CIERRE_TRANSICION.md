# Validación previa a publicación del cierre académico de transición

Base de producción consultada en Railway: `2e12b9573aa67ffc63bbabb3b51df47f6bad7e98`, con ambos servicios en SUCCESS. La candidata amplía el cierre individual de cargas con vista previa y resolución múltiple, conserva evidencia en los JSON existentes y aplica las excepciones en las vistas operativas. Los cambios de revisión ajustan el diálogo, separan los faltantes documentados de las acciones docentes y protegen los registros históricos frente a la sincronización de prácticas y la justificación por cargas equivalentes. No hay cambios de esquema, permisos, política de publicaciones ni promociones.

## Conciliación

Consulta PostgreSQL en REPEATABLE READ y READ ONLY ejecutada por el operador el 8 de diciembre de 2026. Se recibió únicamente la salida agregada para un periodo coincidente, SEP–DIC 2026.

| Indicador | Total |
| --- | ---: |
| Cargas activas de tipo clase sujetas al cierre | 291 |
| Cargas activas de docentes inactivos | 0 |
| Cargas activas con estado distinto de ACTIVO | 11 |
| Cargas retiradas | 41 |
| Retiradas con sucesora activa por linaje | 38 |
| Otras cargas inactivas | 19 |
| Clases históricas en cargas retiradas | 71 |
| Clases abiertas o en corrección en el padrón | 56 |
| Clases abiertas o en corrección fuera del padrón, todas en cargas retiradas | 5 |
| Sesiones de laboratorio bloqueantes | 0 |
| Prácticas de laboratorio bloqueantes | 0 |

Las 11 cargas con discrepancia entre indicador y estado están incluidas en las 291. División debe confirmar que corresponda incluirlas. Las 56 son operaciones detectadas dentro del padrón en la captura y requieren resolución explícita si siguen activas al cierre. Las cinco de cargas retiradas quedan fuera de ese control académico. Requieren revisión histórica separada, sin cambiar su titularidad ni reconstruir obligaciones automáticamente. Para tres cargas retiradas no se identificó sucesora activa por el criterio de linaje de la consulta. El conteo de laboratorio representa el momento de la consulta.

## Respaldo antes de una publicación autorizada

Aplicar Nivel 3 por las escrituras de resoluciones. Coordinar la pausa operativa, capturar PostgreSQL y archivos persistentes con el procedimiento institucional vigente, verificar cifrado y SHA-256, restaurar de forma aislada y acreditar la revalidación conforme a ese procedimiento. Registrar el SHA activo compatible y el punto de corte del respaldo. Antes de reanudar el uso, verificar la salud de ambos servicios y la disponibilidad de las pantallas. Mantener la publicación pendiente del tratamiento de las discrepancias, el respaldo de Nivel 3 y la autorización correspondiente.

## Reversión de aplicación y recuperación de datos

- Antes de registrar lotes, se puede volver al SHA base siguiendo la reversión de aplicación habitual.
- Si ya existen resoluciones nuevas, preservar sus JSON y documentar su alcance agregado. El SHA base reconoce los cierres de cargas administrativas, pero no interpreta las excepciones de clase ni las presenta correctamente en las rutas operativas. Pausar las resoluciones y el cierre definitivo durante la evaluación. La opción preferente es una corrección compatible que conserve el reconocimiento de las excepciones.
- Volver al SHA base con resoluciones ya registradas requiere un plan explícito para mantener suspendidos los flujos afectados hasta recuperar la compatibilidad. No borrar o reescribir resoluciones para facilitar un rollback.
- Una restauración institucional requiere autorización específica, conciliación de operaciones posteriores al respaldo y restauración aislada previa. La reversión de código no implica restaurar PostgreSQL.

## Evidencia

Las capturas se generan con una API sintética interceptada en el navegador. La consulta HTTP de la resolución desde una solicitud posterior y la conservación de datos se prueban independientemente contra bases de prueba persistentes. La prueba de División usa una cuenta administrativa responsable de su departamento, con la validación de permisos existente. PostgreSQL 18.7 aislado comprueba reintentos simultáneos del mismo lote.

Resultados de la revisión final: 83 pruebas de backend aprobadas, incluidas 40 de laboratorio y prácticas y la concurrencia en PostgreSQL 18.7 aislado. 15 pruebas de frontend aprobadas y compilación Vite satisfactoria. Capturas de escritorio oscuro y móvil claro, tablero recargado, historial, horario, pendientes y respuesta de bloqueo de laboratorio con datos ficticios.
