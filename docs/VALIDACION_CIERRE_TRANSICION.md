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

## Atención de hallazgos del padrón · 8 de diciembre de 2026

El ajuste mantiene el padrón activo y añade una sección para División con las operaciones abiertas o en corrección de cargas inactivas de tipo clase del mismo periodo. Se agrupan por docente y muestran carga original y sucesora activa del mismo linaje cuando existe. El mismo diálogo administrativo registra únicamente las operaciones existentes, mediante vista previa, motivo y confirmación. La carga sigue inactiva y se excluye de los totales de cargas. El cierre definitivo comprueba las operaciones académicas del periodo aun cuando pertenezcan a una carga inactiva. Laboratorio y promociones conservan sus controles.

En el modelo, el indicador activo determina si la carga permanece en el catálogo operativo y el estado determina si fue activada para impartición. El alta y la edición sin historial dejan BORRADOR, la activación cambia a ACTIVO y un cambio de horario con historial retira la versión anterior y crea un borrador con el mismo linaje. Mi horario muestra borradores y permite activarlos. La agenda operativa y la lista de captura extemporánea filtran por ACTIVO. Mis pendientes también se alimenta del tablero de cierre, que filtra por indicador activo y puede incorporar borradores. Si las discrepancias resultan ser BORRADOR, esa combinación es válida en el modelo y la inclusión en el cierre es la diferencia que requiere conciliación. Un RETIRADO con indicador activo sería contrario a la ruta ordinaria de versionado.

Para decidir el tratamiento de cada estado se preparó una consulta agregada adicional de solo lectura. Devuelve distribución, sucesoras y actividad por estado. También busca versiones sucesoras históricas y reservas canceladas en las retiradas sin sucesora activa. Una reserva cancelada indica una cancelación de reserva; por sí sola no acredita una baja ni su causa. Cuando no exista evidencia que documente la razón, debe quedar como no acreditada. El resultado institucional de esta segunda consulta queda pendiente de acceso SSH por el operador. No se cambió el criterio de las 11 discrepancias.

Pruebas del ajuste: 25 casos de cierre y promoción aprobados en la ejecución SQLite. La prueba de concurrencia omitida en esa ejecución se aprobó al ejecutar los cinco casos de transición con PostgreSQL 18.7 disponible. Quince pruebas de frontend y compilación Vite aprobadas. La prueba histórica cubre cargas con y sin sucesora, estados ABIERTA y CORRECCION, conservación de una asistencia y de bitácoras, conteos sin duplicación y bloqueo independiente de laboratorio.

### Resultado de la consulta complementaria

Las 11 cargas discrepantes son BORRADOR con indicador activo. Tienen cero clases, cero operaciones activas y cero sucesoras. La combinación es válida en Docencia, pero el filtro actual del cierre incluye las 11 en su padrón y exige resolverlas. Al carecer de clases no pueden confirmarse por la vía docente. Exigir una resolución administrativa para estos borradores puede atribuir obligaciones de cierre a cargas que nunca se activaron para impartición. Se detiene la publicación condicionada. Se requiere aprobar el tratamiento del padrón antes de modificar la candidata.

Las tres cargas retiradas sin sucesora activa conservan cinco clases en total, con cero operaciones activas, cero sucesoras históricas y cero reservas canceladas asociadas según la consulta. La causa del retiro no quedó acreditada. Estas tres cargas no aportan bloqueos de operaciones activas.

### Ajuste autorizado del padrón

Se excluyen borradores sin clases del padrón compartido. Mi horario conserva su catálogo operativo y sus secciones de cierre y Mis pendientes consumen el padrón filtrado. Las cargas habilitadas sin evidencia y borradores con clases se conservan. A partir de los conteos institucionales de solo lectura recibidos, el nuevo criterio arroja 280 cargas (291 menos 11), 56 operaciones en el padrón y cinco históricas fuera. Son cifras de la captura conciliada, pendientes de recotejo al publicar. Se conservan las cinco clases históricas de las tres cargas retiradas sin sucesora activa.

El acta previa fue validada el 8 de diciembre a las 09:38, hora local. Las huellas de PostgreSQL, volumen y manifiesto coinciden. El último cotejo compartido detectó diferencias en auth_sessions y no acredita revalidación estricta vigente de Nivel 3. Usar una ventana coordinada y el procedimiento existente para acreditar un respaldo vigente antes de promover.

Validación del ajuste final: 34 pruebas de cierre, calendario, promociones y concurrencia aprobadas, con PostgreSQL 18.7 sintético para la concurrencia. Quince pruebas de frontend y compilación Vite aprobadas.

## Publicación del cierre académico de transición · 8 de diciembre de 2026

GitHub y ambos servicios Railway ejecutan el SHA autorizado ccc62623c5a45c6891fe47b9bdd4d46cf379d02d. La base de reversión es 2e12b9573aa67ffc63bbabb3b51df47f6bad7e98. Ambos despliegues finalizaron en SUCCESS. La portada y Calendario oficial devolvieron 200 y el JavaScript servido contiene la revisión histórica. La API protegió la consulta de cierre sin sesión con 401. Las rutas /health y /health/db devolvieron 200 y healthy. Queda pendiente la verificación autenticada de División y el recotejo del padrón en línea. La referencia conciliada es 280 cargas, 56 operaciones activas dentro del padrón y cinco históricas fuera.

El respaldo de Nivel 3 del 8 de diciembre a las 20:52:55 quedó restaurado de forma aislada y fue revalidado antes de publicar. Se comprobaron las huellas de PostgreSQL, volumen y manifiesto. La base y la candidata coinciden en Alembic 9ef1bfa65210. No se ejecutaron cierres de prueba en producción. La reversión después de registrar lotes exige preservar las resoluciones JSON y aplicar las condiciones de compatibilidad descritas en este informe.

## Seguimiento operativo posterior al despliegue

Se confirmó nuevamente el SHA ccc62623c5a45c6891fe47b9bdd4d46cf379d02d en estado SUCCESS para LabControl y dazzling-trust. Los GET a /health, /health/db y Calendario oficial respondieron HTTP 200. Desarrollo, pruebas, respaldo y publicación concluidos según aceptación institucional. El recotejo operativo de solo lectura se completó con la salida agregada del operador. La verificación institucional posterior confirmó el acceso autenticado de División. El detalle y las comprobaciones pendientes se registran al final. La referencia anterior es de 280 cargas sujetas a cierre, 11 borradores excluidos, 56 operaciones activas en el padrón, cinco en cargas retiradas y cero bloqueos de laboratorio. La consulta posterior distingue operaciones persistidas en estado abierto o en corrección de las pendientes efectivas tras una resolución administrativa. No hay evidencia suficiente para confirmar si se aplicó la pausa de escrituras ni, de haberse aplicado, cuándo se restableció la operación.

Se conservan el acta de respaldo Nivel 3 del 8 de diciembre a las 20:52:55, hora local, y la base de reversión 2e12b9573aa67ffc63bbabb3b51df47f6bad7e98. Antes de una reversión con lotes reales, preservar los JSON y pausar los flujos afectados hasta recuperar su interpretación.

### Resultado del recotejo posterior

La consulta devolvió un único periodo SEP–DIC 2026. Se confirmaron 280 cargas sujetas a cierre y 11 borradores excluidos. Permanecen 56 operaciones académicas activas dentro del padrón y cinco fuera, todas en cargas retiradas. La consulta identificó cero excepciones administrativas aplicadas a esas clases y cero sesiones o prácticas de laboratorio bloqueantes. Las cifras coinciden con la referencia conciliada bajo la regla publicada. El paso de 291 a 280 obedece a la exclusión prevista de los 11 borradores vacíos. No se detectaron variaciones en los indicadores comparados.

### Cierre de la validación técnica

- **Comprobado por la institución.** Acceso visual al tablero con una cuenta de División de Carrera, presentación de operaciones en cargas retiradas y visualización de 61 operaciones académicas activas. Este total es coherente con el recotejo de 56 dentro del padrón y cinco en cargas retiradas.
- **Pendiente de validación operativa.** Selección de cargas y vista previa de resoluciones administrativas con una cuenta de División cuando se habilite oficialmente el cierre académico. No se adelantaron fechas del calendario ni se ejecutaron resoluciones institucionales.
- **Pendiente de confirmación operativa.** Si se aplicó una pausa de escrituras y si se restableció la operación en ese caso. El acta y la revalidación satisfactoria acreditan concordancia del respaldo en las comprobaciones registradas. La respuesta de los endpoints de salud acredita disponibilidad técnica.
- **Conclusión.** Desarrollo concluido para SEP–DIC 2026. SHA estable: ccc62623c5a45c6891fe47b9bdd4d46cf379d02d. Se conserva la referencia de respaldo Nivel 3 y las condiciones de reversión de este informe. Las mejoras futuras se definirán con la experiencia de División en el uso institucional.
