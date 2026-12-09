# Cómo retomar SIGA

Este archivo y `CHANGELOG.md` conservan el contexto del proyecto junto al código. No dependen del historial de un chat ni de un equipo concreto. Solo quedan protegidos frente a la pérdida del equipo cuando sus commits se suben al repositorio remoto.

## Clases pendientes de asignaciones anteriores · Candidata local

La rama codex/clases-asignaciones-anteriores parte de 750ce5e208eaaac940e68b157cfd4194c487f0d3, SHA estable comprobado en GitHub y ambos servicios de Railway. El tablero de División utiliza el lenguaje aprobado y conserva la trazabilidad de la asignación anterior. La fecha informativa se deriva de la ventana configurada. La disponibilidad efectiva se rige por la respuesta del servidor.

Se verificaron los estados de disponibilidad, los temas claro y oscuro, la vista móvil y el flujo de vista previa y confirmación individual y por lote. Incremento de Nivel 1 pendiente de revisión de capturas y autorización. La reversión de código al SHA base usa el mismo esquema.

## Antecedente · Publicación de Próxima clase lectiva

- GitHub codex/demo-railway y ambos servicios en Railway: eddfad31fdef731dd163f5930178bd0d2c155775. Candidata de Inicio docente publicada. Portada, salud y base de datos respondieron HTTP 200.
- Respaldo Nivel 2 reutilizado: CierreAcademico-20261208-205043, con antigüedad de 10,14 horas antes de publicar, huellas verificadas y restauración aislada acreditada. Reversión de código a 516b552030accb007530f6bb6a64e50f660f5440.
- Se verificó el paquete público. La comprobación de Inicio docente con una cuenta institucional queda pendiente. [Informe](VALIDACION_PROXIMA_CLASE_LECTIVA.md#publicación-en-railway)

## Integridad lectiva · Candidata local

- Rama codex/integridad-lectiva, basada en el SHA desplegado. El servidor valida el límite oficial de la fecha académica en las nuevas capturas ordinarias. Las clases existentes, la regularización autorizada de fechas lectivas y las reposiciones conservan sus vías.
- Pendiente de autorización expresa y del control completo Nivel 3 antes de cualquier publicación. [Validación preventiva](VALIDACION_INTEGRIDAD_LECTIVA.md)

## Antecedentes de incrementos anteriores

## Seguimiento operativo por docente · Candidata local

- Base activa verificada en GitHub y ambos servicios Railway: `9dc10921aebdea27e32794df6d1d267d7d8852ce`. Rama `codex/seguimiento-docente-cierre`. Pendiente de autorización de publicación.
- Los indicadores de docentes se derivan del contrato existente sobre el padrón completo y las excepciones históricas. Los historiales de docentes fuera del padrón siguen disponibles en Excepciones históricas. La cobertura indeterminada sin faltantes constatados figura en Todos y se indica por separado.
- Referencia institucional del 8 de diciembre: 24 docentes, 14 con operaciones activas, ocho con faltantes sin operaciones y dos sin ambas situaciones. El recotejo en línea requiere acceso SSH de solo lectura del operador.
- Nivel 2 propuesto por los indicadores y filtros de lectura; respaldo reutilizable de hasta 24 horas conforme al procedimiento vigente. Reversión de aplicación al SHA base, compatible con el mismo backend, contrato y esquema.

## Refinamiento UX del cierre académico · Candidata local

- Base estable verificada en GitHub, LabControl y dazzling-trust: `ccc62623c5a45c6891fe47b9bdd4d46cf379d02d`. Rama de trabajo `codex/ux-cierre-academico`, pendiente de aprobación visual y publicación.
- Ajuste exclusivo del tablero y los estados de consulta. Conserva reglas, permisos, contratos, filtros, orden, acciones, diálogo administrativo y datos. Las referencias históricas de esta continuidad corresponden a sus respectivas etapas.
- Ajuste final de presentación clasificado como Nivel 1. Para la futura publicación, aplicar el límite de 72 horas para respaldo reutilizable, con integridad, cifrado, restauración acreditada y reversión de aplicación compatible, conforme al procedimiento vigente. Sigue pendiente la autorización final.
- El contrato no devuelve el responsable del cierre definitivo ni el número de borradores excluidos. El tablero conserva la fecha de cierre, el reporte JSON y los indicadores disponibles.

## Cierre académico de transición · 8 de diciembre de 2026

- Candidata local en la rama `codex/cierre-transicion`. Base verificada en Railway para LabControl y dazzling-trust y referencia local de GitHub `2e12b9573aa67ffc63bbabb3b51df47f6bad7e98`. Ambas instancias consultadas figuraban SUCCESS. Candidata pendiente de publicación.
- El tablero de División permite seleccionar cargas de un mismo docente, revisar faltantes y sesiones activas y confirmar con un motivo común. El historial mantiene un lote y decisiones por carga. Las excepciones se leen desde los JSON existentes, sin cambiar el estado persistido de la clase.
- El cierre definitivo evalúa las cargas activas de tipo clase y sus operaciones académicas, incluidas las abiertas o en corrección en cargas históricas inactivas. Los faltantes históricos siguen visibles. Las sesiones de laboratorio conservan sus validaciones y Servicios Escolares su proceso de promociones.
- La revisión final y el procedimiento de reversión se documentan en [Validación de cierre de transición](VALIDACION_CIERRE_TRANSICION.md). La conciliación de solo lectura acreditó 291 cargas activas, 11 con estado distinto de ACTIVO, 56 operaciones académicas activas dentro del padrón y cinco fuera, sin bloqueos de laboratorio al momento de la consulta. La consulta complementaria acreditó 11 borradores sin clases. La candidata los excluye del padrón de cierre sin cambiar su estado. El padrón resultante para esa captura es de 280 cargas. Queda pendiente acreditar un respaldo de Nivel 3 vigente antes de publicar. Las cargas retiradas continúan fuera del padrón operativo actual. Los cierres administrativos históricos sin excepción explícita conservan su evidencia anterior.

## Versión estable verificada · 8 de diciembre de 2026

- GitHub en `codex/demo-railway` y LabControl y dazzling-trust en `5ba210b333df0e05d222f536fab742c7c691a3a9`. Transferencias distingue pendiente, inválido, insuficiente, excedente y exacto. La homologación de indicadores sigue publicada.
- La portada, /health y /health/db respondieron HTTP 200. El paquete publicado se probó con API sintética. El registro de la excepción de respaldo y la política formalizada se conservan en los commits documentales locales 83896a7 y a9716d3.

## Candidata del formato de duración · 8 de diciembre de 2026

- Rama `codex/duracion-caja` desde el SHA estable. El formato comparte criterios entre frontend, PDF y Excel. Excel incluye una columna numérica de minutos y conserva las fechas.
- TC-000003 se reportó sin operaciones. El modelo de turno no tiene un vínculo propio con el periodo. El PDF usa el periodo histórico de los recibos asociado al corte cuando hay uno único y conserva la leyenda de ausencia cuando corresponde.
- Pasaron 291 pruebas Jest, compilación Vite y las comprobaciones dirigidas de backend y documentos sintéticos. Nivel 2 debido al alcance de lectura de reportes y archivos. No hay migraciones, cambios de permisos, lógica monetaria ni persistencia. Publicación pendiente de autorización.

## Verificación anterior · 7 de diciembre de 2026

- GitHub en `codex/demo-railway` y Railway producción en `94a324636360e4c7440ae54f3074e5d26cd1c758`. LabControl y dazzling-trust en línea con una réplica activa cada uno. [LabControl](https://railway.com/project/e77b354d-48ca-4f3c-92fb-b6e07b3b90cf/service/a4d63e50-ade1-469e-8f0a-d9734cdd1a47?id=63013995-01ae-4464-96d5-da802441cb4c) · [dazzling-trust](https://railway.com/project/e77b354d-48ca-4f3c-92fb-b6e07b3b90cf/service/74842978-91ab-4556-947f-ace14beb53e7?id=1bb705ab-f461-4300-8c07-3e53985dcb16)
- PDF individual e historial de cortes publicados. El comprobante usa importes históricos, duración, firmas sin asignar y un aviso informativo de efectivo sin respaldo cuando la evidencia lo permite. Historial y detalle usan los estados del diálogo sin cambiar filtros, permisos ni exportaciones. El criterio informativo se comparte a través de la preparación del corte y no forma parte del resumen congelado ni de la huella del cierre.
- Las dos huellas SHA-256 del respaldo institucional disponible del 6 de diciembre coincidieron. El ensayo aislado está registrado en la publicación previa. La reversión de aplicación recupera ambos servicios en `d23881a4ec823249ae0c555db4ac031f4d623027`. Se conserva la evidencia del incremento de diálogo en el changelog.
- Pasaron 278 pruebas de frontend, compilación y 38 pruebas de Cobranza y Departamentos con SQLite y PostgreSQL 18.7 aislados. Se revisaron nueve PDF Carta y su legibilidad monocromática. La portada, `/health` y `/health/db` devolvieron HTTP 200. Historial, PDF y preparación devolvieron HTTP 401 sin sesión. Chrome verificó lista, filtro, detalle y descarga con el paquete activo `index-DptsSdGz.js` y respuestas sintéticas interceptadas.
- Queda la comprobación autenticada con Finanzas sobre un corte existente. La verificación en línea se realizó sin operaciones financieras. El código de la rama temporal se integró mediante avance directo. El registro posterior de publicación queda en la rama documental local, junto al trabajo previo preservado en sus ramas originales.

## Verificación anterior · 6 de diciembre de 2026

- Railway producción y rama `codex/demo-railway` en `0f444c37c76ea00423aa72ca59d42f96b6d0f5ea`. LabControl y dazzling-trust operativos. La Etapa 6.2.0 corrige la confirmación de Registro de pagos.
- Etapas 1 a 5.2, 6.1, 6.1.1 y 6.2.0 publicadas. Control de caja activo en LabControl según la configuración previa. La portada, `/health` y `/health/db` respondieron HTTP 200. El refinamiento prescinde de migraciones.
- Evidencias y comprobaciones pendientes en [Control de publicación 01](cobranza/CONTROL_PUBLICACION_01.md#resultado-en-producción--5-de-diciembre-de-2026).
- Siguiente actividad: completar la revisión de Tabulador con una sesión supervisora. La [confirmación explícita de pagos](cobranza/06_2_EVALUACION_REGISTRO_PAGOS.md#etapa-620--confirmación-explícita-de-pagos) ya está publicada. El refinamiento visual 6.2 continúa pendiente. Reportes 6.1.1 queda aceptada, con una revisión visual pendiente en una sesión de Finanzas.

### Inventario breve de trabajos locales

- La revisión final del tema se hizo con el layout y la autenticación de SIGA frente a una API sintética. El fondo mixto provenía del arnés de capturas anterior. Los avisos de exención y transferencia quedaron ajustados. Railway fue comprobado de nuevo en `0f444c3`.
- La rama `codex/cobranza-beneficios-multiples` prepara la [compatibilidad múltiple](cobranza/COMPATIBILIDAD_BENEFICIOS.md) sobre `0f444c3`. Incluye el refinamiento de catálogo, paneles laterales y captura. Se verificó el respaldo sintético cifrado y la migración aislada. Pendientes el respaldo institucional actualizado, su ensayo y la autorización de publicación.
- La presentación de Reportes 6.1.1 fue aceptada. Se publicó el cierre de trazabilidad en 97e3c9b. Queda la comprobación autenticada. [Cierre de revisión](cobranza/06_1_UX_UI_REPORTES.md#cierre-de-revisión).
- La rama `codex/cobranza-refinar-reportes` preparó la Etapa 6.1.1 sobre `9db00e8` e incorporó `06f9964`. Se promovió `1019c9c` a producción. Queda la comprobación autenticada. [Validación del refinamiento](cobranza/06_1_UX_UI_REPORTES.md#refinamiento-611).
- La rama `codex/cobranza-ux-reportes` preparó la Etapa 6.1 sobre `e7ced6b` e integró el registro de publicación `320a639`. Se promovió `9db00e8` a `codex/demo-railway`. Queda la validación autenticada con Finanzas. [Diseño, pruebas y reversión](cobranza/06_1_UX_UI_REPORTES.md).
- La rama `codex/cobranza-identidad-documentos` preparó la Etapa 5.2 desde `b4ea58f` e integró el registro de publicación `d040204`. Se promovió `e7ced6b` a `codex/demo-railway` tras la revisión sintética. Queda la comprobación autenticada en Railway.
- La rama `codex/cobranza-exportaciones-operativas` preparó la Etapa 5.1 sobre `2f1dcbf` y su documentación `19922db`. Se promovió `b4ea58f` a `codex/demo-railway` después de aprobar las pruebas dirigidas y la compilación.
- Integrados por ascendencia: `codex/cobranza-release-01`, `codex/expediente-tutorado`, `codex/publicar-reportes-recibidos` y el commit del worktree de observaciones de recibo. La referencia local antigua de `codex/demo-railway` queda sustituida como base de trabajo por la versión remota verificada.
- Pendientes de selección: las ramas de clase actual, historial de clases, Mis pendientes y reservaciones contienen parches que Git no reconoce como equivalentes a la base estable. Verificar cada funcionalidad por separado antes de incorporarla. El árbol principal también contiene cambios locales de distintos módulos.
- Los archivos de trabajo, pruebas auxiliares y salidas locales se conservan aparte. No se confirmó ningún cambio adicional como duplicado u obsoleto con evidencia suficiente para retirarlo.

## Estado de referencia: 5 de noviembre de 2026

SIGA tiene un backend FastAPI/SQLAlchemy/Alembic y un frontend React con Vite. Las pruebas del frontend usan Jest. En Railway, ambos servicios se construyen desde la rama `codex/demo-railway`, con raíces `backend` y `frontend` del repositorio `MASTERGGD/LabControl`.

La clase académica (`ClaseDocente`) conserva asistencia, tema y bitácora. La sesión de laboratorio (`SesionClase`) conserva recepción, equipos e incidencias. Una sesión asociada a una reservación de una carga académica debe vincularse con la clase correspondiente del día. El cierre docente académico libera también el laboratorio vinculado. `SOLO_AULA` es la modalidad explícita que permite asistencia sin operación de equipos; no cambiarla automáticamente para eludir una reservación faltante.

El backend tiene almacenamiento persistente en `/siga-persistent`; los directorios de datos, respaldos, registros y adjuntos se configuran mediante variables de entorno. La base PostgreSQL tiene su propio volumen. No redesplegar una instalación con archivos únicamente efímeros antes de preservarlos y verificar sus hashes. No restaurar la base de datos como parte rutinaria de una publicación.

Las sesiones de autenticación persistentes se introdujeron con la migración `c4d5e6f7a8b9`. Los datos offline se cifran y su clave se desbloquea en memoria mediante el PIN. Una copia offline opcional bloqueada no debe convertir un éxito del servidor en un error de red ni duplicar operaciones confirmadas.

## Al volver desde otro equipo

1. Clonar el repositorio y revisar la rama y el último commit remoto. Leer este documento y el changelog antes de cambiar código.
2. Consultar `git status` y separar cambios existentes de la tarea actual. Obtener credenciales desde los servicios correspondientes; nunca desde archivos de este historial.
3. Verificar la configuración y los despliegues reales de Railway: un commit en GitHub no demuestra por sí solo qué versión está activa.
4. Instalar las dependencias del backend desde `backend/requirements.txt` y las del frontend con su lockfile. Ejecutar pruebas dirigidas al cambio y la compilación del frontend.
5. Revisar migraciones, persistencia y respaldo antes de publicar. Registrar el resultado real y los pendientes.

## Publicaciones incrementales de SIGA

1. Iniciar cada desarrollo desde una base estable actualizada. Comparar la rama de trabajo con el SHA corroborado de GitHub y de los servicios activos en Railway.
2. Usar una rama o worktree por funcionalidad. Inventariar y respaldar el trabajo local previo si existen cambios pendientes. Conservar el alcance del incremento sin mezclar desarrollos de otros módulos.
3. Registrar commits identificables y pequeños por incremento funcional. Revisar el diff con producción, incluyendo interfaces compartidas, permisos, cambios de esquema y configuración.
4. Ejecutar las pruebas y compilaciones sobre el SHA candidato exacto en entornos aislados. Validar impactos, recuperación y compatibilidad con datos existentes antes de integrar.
5. Programar puntos de integración al terminar cada incremento. Solicitar autorización expresa del SHA antes de promoverlo a producción o a una rama con autodespliegue.
6. Confirmar SHA y estado de frontend y backend, validar el comportamiento publicado y registrar el resultado y el procedimiento de reversión. Iniciar el siguiente desarrollo desde la base estable actualizada.

El [primer incremento de Cobranza](cobranza/CANDIDATA_PUBLICACION_01.md) documenta este flujo, la transición de cuentas y las comprobaciones de datos previas a promoción.
## Qué registrar por mejora

Fecha y módulo; problema observado; decisión y motivo; comportamiento nuevo; pruebas y sus resultados; estado de publicación y limitaciones. El código y sus diferencias quedan en Git; aquí se conserva la explicación. No reconstruir fechas o resultados que no estén documentados: marcar cualquier reconstrucción como tal.

## Expediente desde Mi grupo (4 de diciembre de 2026)

El enlace de Mi grupo agrega `origen=tutoria` al expediente y conserva `consultaTutorados` en el estado de navegación. En modo docente, este origen habilita el encabezado y Resumen de tutoría. Volver restaura grupo, búsqueda, filtro y orden, y Mi grupo enfoca el acceso original cuando sigue visible. El parámetro es de presentación. La búsqueda, el detalle, el historial y el PDF mantienen la autorización del servidor basada en el alcance institucional o en una asignación tutorial activa. Seguimiento por asignatura y Dirección de División conservan sus vistas.

El componente `ResumenExpedienteTutor` usa el payload de `GET /expediente-academico/alumnos/{id}` y reutiliza el detalle existente de fechas de falta. La asistencia global y el estado de materia proceden del servidor. La global cuenta presente, retardo y justificada sobre registros válidos en listas cerradas. Para cobertura se usan por separado materias con registros y asistencias registradas frente a clases cerradas por materia. Las listas abiertas se informan aparte. Una materia sin registros muestra guiones en asistencia, faltas y consecutivas. El cero se conserva con registros válidos. La cobertura esperada según horario y calendario existe en el panorama grupal y queda fuera del resumen individual, cuyo contrato carece de ese denominador.

Las ventanas de siete y treinta días conservan el corte y las diferencias en puntos porcentuales de la API. Su fuente y la alerta inmediata pueden incluir registros de listas abiertas. El campo `clases_con_asistencia` y la base de presentación del resumen usan registros del patrón, mientras que el semáforo global evalúa su propia base de listas cerradas. Por ello se muestra el volumen de listas cerradas con registro por separado del mínimo del semáforo. El comparativo de ventanas expresa diferencias de alcance y tiempo.

Mi grupo y Expediente comparten el cálculo de asistencia global y la agrupación de materias al consultar las mismas cargas. El panorama de División y Mi grupo aplican una clasificación preventiva que también considera cobertura o rachas. El semáforo del expediente usa sus motivos propios. Sus contadores tampoco son intercambiables. Expediente acota acuerdos y reportes a las cargas consultadas y cuenta canalizaciones activas del grupo tutorial resuelto. Mi grupo y Reportes recibidos incluyen Reunión solicitada en su regla de atención, mientras que el conjunto `ESTADOS_ABIERTOS` de Expediente admite PENDIENTE y SIN_TUTOR y excluye Reunión solicitada. Unificar clasificaciones, alcances o estados abiertos requeriría acordar primero la definición institucional y probar las vistas afectadas.

Seguimiento reciente muestra fecha, tipo y estado del último registro disponible por tipo. La API de acuerdos expone fecha de revisión, por lo que el resumen enlaza a la pestaña sin usar esa fecha como fecha de alta. Un cambio de alumno o periodo invalida la respuesta en pantalla y cancela la solicitud anterior.

### Refinamiento del Resumen de tutoría (4 de diciembre de 2026)

El Resumen de tutoría mantiene el contrato y la navegación descritos arriba. Sigue usando `GET /expediente-academico/alumnos/{id}` y el buscador existente. Reutiliza `IconoSiga`, el detalle de faltas, las pestañas, los colores institucionales y el diálogo de exportación. «Preparar PDF» abre la configuración previa. Los accesos de seguimiento enfocan la sección correspondiente de Tutoría con los datos ya consultados. La vista no depende de rutas por registro.

Los colores de la asistencia global se aplican únicamente cuando los motivos existentes distinguen asistencia crítica o preventiva. Una clasificación general por otros motivos no se transfiere a la barra global. Las ventanas recientes usan un tono neutral, con acento ámbar para una diferencia negativa. La cobertura toma como denominador las clases cerradas registradas. El seguimiento conserva el último movimiento por tipo y los metadatos que ya devuelve el expediente.

### Propuesta futura sobre deterioro reciente sin atención registrada

Definir primero qué significa «deterioro» para Tutoría. Acordar una base mínima, el intervalo y la magnitud de cambio relevantes, la fecha de corte, el tratamiento de listas abiertas o corregidas, los periodos sin registro y las comparaciones con ventanas superpuestas. La señal requeriría evidencia de asistencia comparable por estudiante, materia y periodo, con identificación de los registros y su vigencia.

Definir con el Responsable de Tutoría qué actuaciones cuentan como intervención posterior. Habría que distinguir creación, recepción, canalización, respuesta y cierre, vincular la actuación al estudiante y a la señal, y conservar fecha, responsable y estado. Una canalización activa puede representar una actuación ya iniciada. El tutor revisaría los casos de sus asignaciones vigentes y el Responsable de Tutoría resolvería ambigüedades de alcance y reasignación. Los expedientes con fechas incompletas o sin vínculo suficiente se presentarían para revisión, sin asumir ausencia de intervención.

Antes de implementar, acordar cómo auditar, repetir, corregir y cerrar señales. Probar cobertura parcial, cambios de tutor, correcciones tardías y duplicados con datos ficticios o autorizados. La propuesta queda pendiente de autorización institucional.

### Reporte académico individual en PDF (4 de diciembre de 2026)

La exportación construye el reporte con el mismo resultado de `expediente_alumno`. En la presentación anterior, «Asistencias registradas» mostraba la longitud de `asistencias_patron`, que incluye registros de clases independientemente de su estado. El panorama usa las clases cerradas seleccionadas por la agrupación por materia y la global usa sus registros. En la captura, 61 asistencias de 86 registros representan 70.9%. El código explica que un recuento de patrones pueda ser 89, pero la identidad de los tres registros adicionales requiere consultar el caso original. El reporte presenta ahora los denominadores propios de cada indicador y conserva las ventanas y diferencias de la API.

La cobertura distingue materias con registros, clases cerradas, registros del alumno y listas abiertas o en corrección. Los totales de detalle se agregan sobre las materias y reutilizan el porcentaje global de la API, que incluye presentes, retardos y justificadas. Estados por materia, orden y ausencia de datos siguen la presentación del expediente digital. La fecha de actualización con zona se convierte a la hora de México. El folio, la bitácora, las secciones opcionales y la autorización siguen en la exportación existente.

El patrón de ReportLab reutilizable incluye el encabezado, la cuadrícula de indicadores, el estilo de tablas con cabecera repetida y la identificación del documento en todas las páginas. Cualquier adopción por otro módulo debe conservar su propia leyenda, autorización y trazabilidad.

## Refinamiento de Reportes recibidos (4 de diciembre de 2026)

La bandeja conserva las consultas y mutaciones existentes. El backend asigna el destinatario al generar o reasignar el reporte. Confirmar recepción, iniciar seguimiento, cerrar con resultado y crear la canalización F-DC-08 usan operaciones distintas. La creación de F-DC-08 requiere alumno y grupo tutorado, rechaza duplicados y guarda el identificador de canalización en el reporte. El cierre ordinario rechaza acciones docentes pendientes. El endpoint de estado comprueba actor, destino y requisitos, y todavía carece de una matriz exhaustiva de transiciones de origen.

El enlace a F-DC-08 cruza el identificador persistente con la lista autorizada ya cargada del tutor. La ficha enfocada muestra su estado en Canalizaciones y permite regresar con los filtros intactos. El acceso al expediente se ofrece para alumnos presentes en la lista autorizada del grupo seleccionado. Las incidencias grupales enlazan a Mi grupo cuando el identificador coincide con un grupo tutorado disponible. Los servidores conservan sus comprobaciones de alcance.

La línea de tiempo usa las fechas de registro, recepción, cierre, acciones docentes y canalización cuando están disponibles. Una relación sin fecha comprobable se muestra al final sin asignarle una fecha. Se conserva el criterio de atención que incluye seguimiento y mantiene los canalizados como una categoría independiente.

### Patrones reutilizables de la bandeja

La franja de indicadores y los filtros rápidos de Reportes recibidos usan la misma función de pertenencia. Los indicadores conservan como base todos los reportes del periodo, con el subconjunto En seguimiento dentro de Requieren atención. Los valores en cero se muestran neutros. El grupo de filtros combina controles compactos, un recuento de filtros adicionales activos, un contador de resultados y controles de expansión acotados a la página.

Las tarjetas conservan la descripción original. Los accesos contextuales distinguen una operación existente, como confirmar recepción, de una consulta de detalle, como continuar seguimiento o consultar resolución. Las actuaciones usan iconos de SIGA y metadatos reales. El vínculo a F-DC-08 depende del identificador exacto en la lista autorizada. Si el destino no está disponible, se indica la limitación sin revelar el motivo. Las denegaciones y los errores de acciones se muestran por separado del estado de consulta.

El regreso desde expediente o canalización usa estado de navegación con periodo, búsqueda, filtros, orden, página, expansión, desplazamiento y referencia de foco. La bandeja aplaza el aviso flotante de instalación mientras está activa o se consulta la canalización vinculada. Los patrones de indicadores, filtros, tarjetas, cronología y estados de consulta pueden reutilizarse en otras bandejas con sus criterios y permisos propios.

## Consulta docente del calendario académico (4 de diciembre de 2026)

El calendario oficial usa una cuadrícula React propia. Cada evento activo se recibe con identificador, categoría y fechas de inicio y fin inclusivas. La cuadrícula docente recorta cada intervalo a los límites de la semana y del mes, asigna filas para evitar solapamientos y conserva los registros independientes aunque sus nombres coincidan. Los días con más actividades ofrecen una lista completa. Agenda usa la misma consulta y filtros, con una fila por evento del mes. Próximas actividades muestra primero las que están en curso. Hoy y la situación temporal usan la fecha de México. El desplazamiento horizontal de la vista Mes se limita a su cuadrícula y Agenda es la vista inicial en móvil.

`CalendarioConsulta` usa la consulta existente `GET /calendario-academico`. Para explicar reglas llama al endpoint existente `GET /calendario-academico/fecha/{fecha}` con el periodo y la fecha elegidos. Presenta por separado permiso de inicio, obligación de asistencia y alertas. La precedencia de actividades superpuestas sigue a cargo de `estado_fecha_academica`, que también alimenta la operación de horarios, asistencia, sesiones y laboratorios. La API carece de un alcance individual del evento y de una regla propia de cierre de sesiones, así que la interfaz no infiere esos datos. Un resultado nulo para un docente no distingue calendario inexistente de borrador fuera de su alcance.

Consulta y administración comparten las categorías e iconos mediante `calendarioTipos.js`. Se conservan el flujo administrativo, el historial, la publicación y el cierre. El patrón de encabezado, filtros, cuadrícula por intervalos y diálogo accesible puede reutilizarse en otros calendarios con su propio contrato.

### Refinamiento de navegación y consulta del calendario

El título del mes abre un selector con controles nativos de mes y año. El panel lateral toma las actividades desde hoy en todo el periodo seleccionado, con hasta tres vigentes y tres futuras. Cambiar el mes mueve la cuadrícula y la Agenda, y conserva el horizonte lateral. Los filtros se aplican a las tres vistas y la leyenda se deriva de las categorías visibles en el mes. La presentación docente usa como referencia el color de categoría y los iconos de `IconoSiga`.

El diálogo separa las propiedades registradas en cada actividad de la regla oficial efectiva para la fecha consultada. La primera proviene del evento y la segunda del endpoint existente de fecha. Los campos visibles mantienen la distinción entre permiso de inicio, obligación de asistencia y alertas. El contrato sigue sin aportar destinatarios específicos ni una regla de cierre de sesiones por actividad. Una categoría oculta sigue participando en la resolución del servidor.

## Expediente académico en modo Docente (3 de diciembre de 2026)

El expediente separa la consulta histórica de los acuerdos y reportes abiertos. El rango personalizado reutiliza las fechas del contrato de exportación vigente y el selector ofrece Todo el periodo y Últimos 30 días. Los contadores muestran el total de su sección. El promedio usa las calificaciones registradas para la asignatura y se explica su ausencia cuando la lista está vacía. La API del expediente no entrega un nombre de autor por registro. La interfaz conserva la visibilidad de notas y reportes que ya aplica Docencia.

El regreso a Seguimiento de grupos recupera búsqueda, filtro y orden mediante el estado de navegación y devuelve el foco al acceso del estudiante si sigue visible. La mejora es frontend y está preparada localmente para revisión.

## Mi grupo en Mis tutorados (3 de diciembre de 2026)

Mi grupo consulta la lista completa autorizada de `/tutoria/grupos/{id}/alumnos`. El orden predeterminado mantiene primero a quienes requieren atención y luego ordena por materias en riesgo y nombre. Alertas abiertas conserva la suma de canalizaciones y reportes abiertos. La cobertura común solo se muestra como tal si coinciden los datos de todos los estudiantes. El detalle de materias usa la respuesta ya cargada, que no trae cobertura por asignatura.

La consulta se recupera al regresar desde Expediente mediante el estado de navegación. El cambio es de frontend y está listo para revisión local. Si se publica, preparar un commit exclusivo y revertir ese commit si fuera necesario. La reversión no requiere migraciones ni restaurar datos.

## Límites conocidos

Durante la remediación de seguridad se encontraron 12 fallos en la suite general del backend que también se reprodujeron sobre la versión original aislada; no presentarlos como corregidos. La auditoría npm de ese momento dejó cinco avisos bajos en herramientas Jest/deepmerge. Estos resultados son históricos y deben verificarse de nuevo cuando se cambien esas áreas.

Una copia local de respaldo no sustituye un programa automático de respaldos externos. Los datos de producción y las copias de seguridad no están incluidos en el repositorio. No se ha realizado una prueba de penetración exhaustiva.


## Prácticas con varias sesiones (7 de noviembre de 2026)

La programación de prácticas se implementa en `services/programacion_practicas.py` y se expone bajo `/practicas-laboratorio/programacion`. Cada sesión conserva el registro `PracticaLaboratorio` existente; `practica_origen_id` relaciona las continuaciones con la primera sesión y `plan_estado` de esa raíz distingue planificación, pendiente de continuación y finalizada. No agrupar automáticamente las prácticas históricas. La migración aditiva es `e6f7a8b9c0d1`.

La confirmación valida todas las fechas y guarda en una transacción; los conflictos no deben dejar reservaciones parciales. Los bloqueos se toman en orden laboratorio, docente y grupo para programación; las transiciones de prácticas bloquean laboratorio, raíz y sesión. Las reservaciones puntuales nuevas se liberan al cerrar/cancelar; las recurrentes reutilizadas siguen perteneciendo al horario oficial de la materia. No liberar una reserva recurrente al finalizar una práctica.

Cada fecha requiere su preparación y mantiene materiales, incidentes y asistencia propios. Una sesión dentro del horario vincula su asistencia con `ClaseDocente`; las extraordinarias conservan su asistencia en la práctica y se consultan desde la agenda y el historial sin alterar el horario semanal. La clase vinculada se cierra desde la práctica para registrar materiales y avance. La última sesión cerrada no implica finalizar el conjunto: el docente decide continuar o finalizar. No cancelar automáticamente una sesión preparada con materiales entregados.

Los avisos de próximas prácticas se generan al verificar notificaciones mientras la aplicación está abierta; no son un envío externo garantizado con SIGA cerrado. Revisar `CHANGELOG.md` para el estado real de publicación y las comprobaciones realizadas.


## Propósito de las solicitudes en Química y Agroindustria (7 de noviembre de 2026)

Los accesos docentes del panel y la cuadrícula comparten `ProgramarPractica`. Primero se elige uso académico o individual. El académico exige carga propia activa con grupo; el individual exige objetivo y no se vincula a una carga ni genera asistencia académica. `incluye_practica` distingue una solicitud de espacio de una práctica que requiere preparación de materiales. Las sesiones sin materiales quedan listas para su ventana de inicio; las demás requieren preparación por el responsable. Se conserva el flujo técnico de otros laboratorios.

La migración aditiva `f7a8b9c0d1e2` agrega propósito, indicador de práctica y participantes a cada sesión. El propósito nulo de una sesión anterior sin carga significa SIN_VINCULACION; nunca inferir investigación a partir de la ausencia de carga. Su vinculación es explícita, conserva los datos anteriores y valida correspondencia y conflictos. No reclasificar ni cancelar reservaciones reales para verificar la publicación.

El modo Docente no hereda privilegios del rol adicional de responsable para evitar requisitos académicos. El inicio mediante la reservación reconoce su seguimiento propio y no debe permitir abrir una segunda sesión que omita la preparación o bitácora. Las fallas al consultar carga deben distinguirse de una respuesta vacía confirmada. Los avisos continúan dependiendo de que SIGA esté abierto; la revisión CORS no garantiza disponibilidad durante una interrupción del servicio.


## Resumen de agenda docente (7 de noviembre de 2026)

La agenda operativa excluye canceladas y cerradas, salvo la raíz cerrada con decisión explícita pendiente de continuación. Las sesiones en curso no se ocultan por tener fecha anterior. El resumen muestra como máximo tres actividades ordenadas por prioridad; las decisiones se agrupan por práctica en un desplegable. El historial conserva los registros terminales y se consulta mediante la vista HISTORIAL de la pantalla paginada de sesiones y prácticas. No volver a colocar un listado histórico completo encima del horario docente ni usar la existencia de una cancelación como alerta permanente.


## Reportes de Química y Agroindustria (7 de noviembre de 2026)

El reporte mensual y comparativo de estas categorías utiliza services/reporte_quimica.py mediante /reportes/quimica/mensual y /reportes/quimica/comparativo. Los demás laboratorios conservan el reporte anterior. Consultar docs/REPORTES_QUIMICA.md para fuentes, límites y aceptación. Se cuentan sesiones iniciadas y cierres reales por separado; las horas reales se recortan al periodo local, nunca se completa un cierre con fin_estimado. La agrupación de prácticas por raíz no sustituye los estados de plan existentes.

La exportación POST /reportes/quimica/excel recibe el mismo corte firmado que muestra la pantalla, revalida usuario y permisos vigentes y no consulta otra vez las cifras. La firma normaliza números enteros representados como float para tolerar el recorrido JSON por JavaScript. El corte expira en 24 horas, queda en memoria de la página y no se archiva permanentemente en el servidor. Actualizar genera otra consulta. No confundir este mecanismo con un archivo institucional histórico de reportes.

Los movimientos se agrupan por insumo/lote/unidad/tipo y su fecha; los materiales sin vínculo o fecha verificable se señalan como incompletos. Inventario, préstamos vencidos y alertas son situación actual de cualquier mes, separados de la actividad histórica. No se infiere asistencia desde PCs ni se equipara una declaración de participantes con personas únicas. La capacidad mantiene su número sin inventar su unidad. No se agregaron migraciones ni se modifican registros operativos al consultar.


## Gestión de disponibilidad y cancelaciones (8 de noviembre de 2026)

Química y Agroindustria tienen Administrar disponibilidad y reservaciones en Horarios y Reservaciones. Los bloqueos nuevos se guardan en BloqueoLaboratorio por rango de fechas inclusive y horas diarias con fin exclusivo; no modifican el horario semanal. Migración aditiva 91b8ac4e72f0, posterior a f7a8b9c0d1e2. Se validan rol efectivo y laboratorio asignado; el modo docente no hereda administración. El bloqueo rechaza conflictos sin cancelaciones automáticas, y conserva quién/motivo/fechas y desactivación.

Las cancelaciones de seguimiento permiten una sesión o esta y las siguientes de la misma práctica. Se validan todas antes de modificar: no cancelar iniciadas, cerradas ni con materiales entregados. Las reservas puntuales se liberan; las semanales se conservan para otras fechas. El docente recibe notificación interna y las acciones quedan en auditoría. Los bloqueos se comprueban al programar, reservar e iniciar; las reservas semanales nuevas que coinciden con bloqueos por fecha requieren optar por sesiones puntuales. El endpoint de bloqueo semanal antiguo rechaza Química y Agroindustria para impedir que omita esta revisión. Habilitar disponibilidad no restaura cancelaciones anteriores.


## Acceso unificado al bloqueo desde la cuadrícula (8 de noviembre de 2026)

En Química y Agroindustria, superadministrador y personal del laboratorio asignado comparten Administrar turno desde una celda libre: Editar horario semanal o Bloquear disponibilidad. El acceso directo Bloquear y el botón del detalle reservado abren el formulario por fechas existente, con horas precargadas y la próxima fecha del día seleccionado. El usuario confirma o cambia las fechas antes de guardar; abrir el formulario no envía una mutación. Se conserva la revisión de conflictos, materiales y sesiones en el backend. El modo docente y responsables de otro laboratorio no reciben estos accesos. El modal semanal antiguo queda fuera de este flujo químico. Cambiar de laboratorio limpia las selecciones abiertas.
