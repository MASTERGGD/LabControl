# Validación de Próxima clase lectiva

## Alcance

El cálculo anterior recorría el horario recurrente durante 183 días y trataba las fechas sin eventos aplicables como lectivas. En un calendario cuyo periodo terminaba el 18 de diciembre, podía anunciar una clase el lunes 21.

La proyección de Inicio docente utiliza las cargas vigentes del periodo, el calendario oficial publicado, la hora institucional y las restricciones diarias. Acota la búsqueda al más temprano de los dos finales oficiales disponibles y al bloque de la clave escolar cuando la clave identifica uno de los cuatrimestres reconocidos por SIGA. Cuando existe un inicio oficial, tampoco considera fechas anteriores. Un calendario sin límite de fin, un periodo cerrado y una consulta fallida tienen mensajes diferenciados. Se conserva la actividad de calendario vigente y su enlace. El campo de estado es aditivo y el paquete sin conexión sustituye el anterior durante su actualización.

El cálculo de indicadores de Cierre académico conserva la prioridad original de fin de actividades sobre fin del cuatrimestre. La consulta del último evento de cada tipo se comparte sin alterar el selector de calendarios del cierre. Esta entrega se limita a la lectura y presentación de Inicio docente.

## Pruebas

- Calendarios publicados y en borrador, último día y hora de inicio en Ciudad de México, extraordinarios, ambos órdenes de las fechas finales, límite ausente, cambio de periodo, borradores y cargas retiradas.
- Estados de precierre, confirmación y cerrado. Una reposición fuera del tramo queda fuera de la proyección ordinaria y conserva su flujo existente.
- Respuesta de error diferenciada y sustitución de la proyección al guardar un paquete nuevo. La cola de sincronización usa su almacenamiento y validaciones existentes. Los datos ya descargados por un cliente permanecen locales hasta su siguiente actualización.
- Evidencias sintéticas en claro y oscuro, escritorio y móvil. El panel se renderizó con los datos de prueba y la hoja de estilos compilada. Se omitieron el menú lateral y servicios externos en estas capturas.

El frontend aprobó 16 pruebas dirigidas y compiló con Vite. El backend obtuvo 45 pruebas aprobadas de 48 y aprobó las 14 variantes específicas de proyección. La regresión de Docencia reprodujo en la base y la candidata tres fallos ajenos al incremento, en el seguimiento de una carga versionada, la separación de horarios por periodo y la selección del periodo vigente.

## Hallazgo independiente

En SQLite aislado, con una carga de aula vigente los lunes de 08:00 a 09:00, calendario oficial con fin el 18 de diciembre y periodo todavía activo, se simuló el lunes 21 de diciembre de 2026.

1. Mi horario conservó el bloque semanal como referencia. La consulta de jornada devolvió `permite_iniciar_clase=true`.
2. A las 08:00, el endpoint de inicio devolvió HTTP 200 y creó una clase abierta en la base sintética. El endpoint de asistencia aceptó cambiar el estado de un alumno ficticio con HTTP 200.
3. En la variante sin clase creada, a las 10:00, la consulta de opciones extemporáneas incluyó el 21. El conjunto de fechas esperado por Cierre académico excluyó ese día.

La regla diaria da permisos por defecto cuando la fecha queda fuera de los eventos aplicables. El flujo ordinario de inicio verifica periodo vigente, día, horario y regla diaria, pero carece de un tope lectivo. Se recomienda evaluar una corrección de Nivel 3 que distinga captura ordinaria de regularización y reposiciones autorizadas. La prueba no acredita registros institucionales fuera de plazo.

## Publicación y reversión

Base verificada `516b552030accb007530f6bb6a64e50f660f5440`. Candidata local de Nivel 2. Antes de publicar corresponde revalidar los SHA activos, la vigencia del respaldo de hasta 24 horas y su evidencia de cifrado, integridad y restauración. La autorización de publicación queda pendiente.

La reversión consiste en volver ambos servicios al código base y comprobar portada, salud, base de datos e Inicio docente. No se necesita restaurar datos. La reversión recuperaría la proyección anterior hasta reaplicar la corrección. No hubo despliegue ni escritura en producción durante esta actividad.

## Publicación en Railway

El 9 de diciembre se verificó la publicación de eddfad31fdef731dd163f5930178bd0d2c155775 en GitHub, LabControl y dazzling-trust. La portada, la ruta de salud y la conexión con PostgreSQL respondieron HTTP 200. El paquete activo index-BJV59pKt.js contenía el nuevo estado de proyección y su mensaje. Las pruebas sintéticas de este mismo SHA acreditan el límite y la sustitución del paquete sin conexión. La validación con una sesión docente institucional queda pendiente.

El respaldo CierreAcademico-20261208-205043 tenía 10,14 horas antes de promover. Coincidieron las huellas del manifiesto y de ambos archivos cifrados. La restauración aislada ya estaba acreditada. La reversión de código sigue disponible al SHA base. Las verificaciones se limitaron a consultas.
