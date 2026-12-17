# Changelog — LabControl UTECAN

Historial de desarrollo del sistema. Sigue [Keep a Changelog](https://keepachangelog.com/es/1.0.0/).

## [Preparado] — Candidata limpia de Evaluaciones sobre producción — 2026-12-17

Se creó `codex/evaluaciones-integracion-produccion` desde `0f2082925b456b0b4dfd48fa9e01d7cd807d4a39` y se aplicaron selectivamente los cambios de Evaluaciones, sin merge indiscriminado. La migración nueva quedó encadenada después del head productivo `a1b2c3d4e5f6`; Alembic tiene un único head `f1a2b3c4d5e7`. PostgreSQL 18.7 aislado aplicó todo el historial desde cero y confirmó la encuesta inicial en `BORRADOR`, con 19 preguntas, cero participaciones y cero respuestas.

El diff contra producción contiene únicamente archivos de continuidad, migraciones/modelos/rutas/seed de Evaluaciones y los puntos compartidos de navegación. No contiene eliminaciones ni cambios en Cobranza, folios, recibos, cortes, reportes financieros, permisos existentes u operaciones offline. Backend y frontend compilaron en imágenes Docker locales; el backend respondió HTTP 200 en `/health`. No se publicó ni se hizo push.

---

## [Preparado] — Pestañas visuales de permisos departamentales — 2026-12-16

Se preparó una candidata local sobre `0c096587559aa291f27f837cf773e88b0961ff0d` para organizar la ventana de permisos en General, Inventarios, Cobranza y Comunicados. Las categorías de Cobranza son únicamente visuales; se conservaron las casillas, identificadores, llamadas API y reglas existentes. La compilación Vite directa pasó; no se publicó.

## [Preparado] — Implementación candidata de serie de folios — 2026-12-15

Se preparó la migración `a1b2c3d4e5f6` con una configuración persistente inactiva (`UTECAN-`, siguiente consecutivo `12990`, fecha propuesta 2026-12-16) y el campo único `cobranza_pagos.folio`. La reserva del folio se ejecuta con bloqueo de fila dentro de la transacción de alta y mantiene el formato histórico cuando el campo es nulo. Historial, búsqueda, reportes, exportaciones y movimientos de corte leen el folio almacenado con retrocompatibilidad.

Validación disponible: prueba del script de preparación y revisión estática de unicidad, rollback transaccional y compatibilidad histórica. Con el entorno virtual existente se ejecutaron 8 pruebas SQLite dirigidas de Cobranza, todas aprobadas. Las 14 pruebas PostgreSQL se descubrieron pero quedaron omitidas porque Docker no tiene el daemon activo ni está definida `SIGA_COBRANZA_POSTGRES_TEST_URL`. No se aplicó la migración, no se activó la serie y no se publicó.


## [Preparado] — Serie formal UTECAN-12990 — 2026-12-15

Se actualizó la configuración candidata de folios de Cobranza con prefijo `UTECAN-`, consecutivo inicial `12990` y primer folio esperado `UTECAN-12990`; la fecha efectiva propuesta es el 16 de diciembre de 2026 y permanece pendiente de confirmación operativa. La numeración queda documentada como independiente del identificador interno, persistente, única, no reutilizable al cancelar y con folio nuevo relacionado para correcciones.

La validación ejecutada fue únicamente de preparación: el script genera exactamente el primer folio esperado y permanece en modo sin escritura. No se activó la serie, no se limpiaron registros y no se modificó producción.

## [Preparado] — Homologación visual de la recuperación asistida — 2026-12-14

La pantalla de recuperación adopta la composición institucional del login, con tres pasos numerados y la advertencia de seguridad. Conserva el procedimiento asistido y el enlace de regreso. Compilación y navegación probadas en escritorio y móvil, claro y oscuro. Cotejo de despliegue pendiente.

## [Preparado] — Login institucional premium — 2026-12-14

Integra la composición aprobada «Tu universidad, conectada.» sobre la versión publicada de integridad offline. Ajusta identidad, formulario, presentación de la ayuda PWA y distribución adaptable en claro y oscuro. El cambio de aplicación se limita al JSX presentacional y CSS de Login.

Compilación Vite y tres pruebas de Login aprobadas. Chrome verificó acceso y redirecciones con API sintética, errores, atributos de autocompletado y presentación adaptable. Publicación pendiente de respaldo Nivel 2 y cotejo posterior.

## [Preparado] — Coordinación de sincronización offline entre pestañas — 2026-12-11

Dos pestañas del mismo perfil podían leer la misma captura y enviarla en paralelo. La primera confirmaba el cierre y la segunda podía volver a guardar la operación como un conflicto. El cliente coordina el envío por docente y origen mediante Web Locks cuando está disponible, vuelve a leer la cola después de obtener el bloqueo y avisa a las demás pestañas al cambiar el almacenamiento. No cambia los contratos del backend, el formato cifrado ni IndexedDB.

En Chromium con PostgreSQL 18.7 QA, las dos pestañas solicitaron sincronizar una misma captura. La cola conservó su identificador mientras el envío estaba pendiente. Se verificaron un envío, un cierre y una falta. En el caso con seguimiento se comprobó también un reporte y una notificación de tutoría. Pasaron 310 pruebas de frontend y la compilación Vite. La instalación PWA independiente y los requisitos operativos Nivel 3 se registran en la evidencia de validación. Candidata local sin publicación.

Corrección de cierre: el seeder ya genera las 18 preguntas también cuando el administrador ya existía; el resultado agregado incluye promedios y denominadores por pregunta, cuenta No aplica por separado y mantiene la segmentación deshabilitada con mínimo documentado de cinco participantes. `git diff --check` pasó. No fue posible ejecutar Python ni levantar Docker en este entorno; el compose local referencia PostgreSQL 16, por lo que la prueba requerida sobre PostgreSQL 18 aislado y las capturas visuales permanecen pendientes. El candidato no está listo para publicación hasta completar esas evidencias.

---

## [Preparado] — Integridad de la preparación offline docente — 2026-12-11

El panel docente podía requerir una copia cifrada antes de configurar el primer PIN y mostrar el paquete recibido como si estuviera guardado. También podía mostrar una cola bloqueada como vacía. La candidata inicializa o recupera la clave, verifica la copia en una transacción local y confirma después el dispositivo autorizado. Conserva las clases con capturas pendientes, las operaciones y sus identificadores. Al reintentar una preparación incompleta usa el PIN vigente.

Nivel 3. Se ejecutaron las regresiones de frontend y la compilación Vite, pruebas sintéticas de almacenamiento y la preparación y reapertura offline en Chromium contra PostgreSQL aislado. Tres pruebas de docencia fallaron también en el SHA base. La conciliación extendida, la instalación PWA y las pruebas de concurrencia deben revisarse con el informe de QA antes de decidir una publicación. Sin cambios de esquema, API ni configuración productiva. Candidata local sin publicación.

Validación final de pendientes: dos envíos simultáneos independientes al mismo usuario/encuesta devolvieron HTTP 200 y HTTP 409; PostgreSQL confirmó una participación, 18 respuestas y cero huérfanas. Se corrigió el acceso discreto después de posponer y el error de `useEffect` del panel administrativo; la compilación frontend afectada volvió a pasar. Se conservaron capturas reales en la carpeta externa de evidencias. `npm audit` reportó 14 vulnerabilidades (10 moderadas, 2 altas, 2 críticas) y `npm audit --omit=dev` reportó cero; las altas/críticas corresponden a `cross-spawn`, `minimatch`, `ws` y `vite`, todas dentro de herramientas de desarrollo/compilación, sin vulnerabilidades de runtime de producción según la auditoría omit-dev. No se ejecutó `npm audit fix`.

Actualización solicitada de funciones múltiples: la encuesta se amplía a 19 preguntas, sustituyendo función principal por selección múltiple de funciones y agregando módulos utilizados; las respuestas múltiples se almacenan como filas separadas sin identidad y los porcentajes usan el total de participantes que respondieron la pregunta, con suma potencial superior a 100%. La elegibilidad combina rol, roles adicionales y responsabilidad departamental con lógica OR, mientras la restricción única por usuario/encuesta deduplica la participación. La migración `f1a2b3c4d5e7` transforma únicamente la encuesta institucional en Borrador sin participaciones; las versiones respondidas permanecen intactas. La sintaxis backend pasó dentro de la imagen QA y la compilación frontend pasó. Queda pendiente completar la exposición visual de fechas/perfiles en el panel administrativo y validar una encuesta fresca de 19 preguntas en PostgreSQL aislado.

La elegibilidad también reconoce funciones derivadas de permisos existentes (`inventario:*`, `cobranza:*`, tutoría y materias) sin cambiar esos permisos ni inferir uso efectivo del módulo; el uso continúa siendo una respuesta declarada por el usuario.

---

## [Preparado] — Clases pendientes de asignaciones anteriores — 2026-12-09

Se aclaró qué clases requieren atención y cómo se relacionan con sus asignaciones anteriores y sustitutas. Los totales por docente permanecen visibles con el detalle contraído. La interfaz explica el motivo de espera y la primera fecha posible cuando existe un plazo. La resolución y su vista previa siguen sujetas a los controles del servidor.

Pasaron 21 pruebas de frontend, cinco pruebas del cierre de transición y la compilación Vite. Nivel 1 por presentación. Candidata local pendiente de revisión y autorización de publicación.

---

## [Preparado] — Prevención de altas ordinarias fuera del tramo lectivo — 2026-12-09

Inicio ordinario, captura extemporánea, declaración ordinaria sin registro previo y alta por sincronización comparten el límite de calendario publicado. La jornada y las opciones de captura muestran únicamente acciones ordinarias compatibles. Los casos sin límites oficiales conservan las validaciones vigentes y muestran una advertencia. Se mantienen las rutas para registros existentes, reposiciones y regularización autorizada de fechas lectivas.

Nivel 3. Pruebas sintéticas de fechas y plazos, regresión del cierre y conservación de conflictos offline. Publicación pendiente de autorización y respaldo Nivel 3. [Validación preventiva](docs/VALIDACION_INTEGRIDAD_LECTIVA.md)

## [Publicado] — Límite de próxima clase lectiva en Inicio docente — 2026-12-09

GitHub, LabControl y dazzling-trust quedaron en eddfad31fdef731dd163f5930178bd0d2c155775. Portada, salud y conexión de base de datos respondieron correctamente. Se comprobó el paquete activo y se reutilizó la evidencia sintética del SHA exacto para calendario y reemplazo del paquete sin conexión. La comprobación con una cuenta institucional queda pendiente. [Verificación de publicación](docs/VALIDACION_PROXIMA_CLASE_LECTIVA.md#publicación-en-railway)

## [Preparado] — Límite de próxima clase lectiva en Inicio docente — 2026-12-09

Inicio docente acota la proyección ordinaria al calendario oficial publicado y al cuatrimestre de la carga. Cuando existen dos finales oficiales, aplica el más temprano. Distingue periodo cerrado, falta de cargas, falta de límites y fallo de consulta. La actualización del paquete sin conexión sustituye la proyección anterior.

Incremento de Nivel 2 pendiente de autorización. La prueba sintética de escritura detectó por separado que una carga vigente todavía puede iniciar clase y editar asistencia fuera del tramo lectivo. El cierre sí excluye esa fecha de sus sesiones esperadas. [Validación y reversión](docs/VALIDACION_PROXIMA_CLASE_LECTIVA.md)

---

## [Preparado] — Seguimiento operativo por docente — 2026-12-08

El tablero clasifica una sola vez a cada docente del padrón usando las operaciones activas y las fechas sin registro del resumen existente. Las operaciones históricas se incluyen para el mismo docente sin duplicarlo. Los totales permanecen estables al buscar y filtrar cargas. El orden inicial prioriza las operaciones activas y se conserva Más por revisar.

Pasaron 17 pruebas de frontend y la compilación. Clasificación de publicación propuesta: Nivel 2 por los nuevos indicadores y filtros operativos de solo lectura. Pendientes el recotejo institucional y la autorización de publicación. Sin cambios en backend, esquema, permisos ni operaciones académicas.

## [Preparado] — Refinamiento del tablero de cierre académico — 2026-12-08

División consulta el periodo, el avance administrativo, las operaciones académicas activas y los bloqueos de laboratorio en un resumen compacto. Las excepciones históricas se agrupan en una sección plegable y el seguimiento separa las cargas de las sesiones sin evidencia y de las operaciones activas. Se distinguen carga, error y ausencia de resultados. La vista previa administrativa conserva el flujo existente.

El ajuste final adapta la cuadrícula al ancho del contenedor, distribuye los indicadores del seguimiento por docente y distingue los datos congelados al cierre del seguimiento actual. La carga usa un esqueleto visual y los fallos de consulta se presentan una sola vez. Validación en el layout SIGA con datos sintéticos, regresiones de frontend y cierre y compilación. Candidata sin publicar, pendiente de revisión visual. Sin cambios en contratos, permisos ni reglas académicas.

## [Preparado] — Padrón de cierre sin borradores vacíos — 2026-12-08

El padrón de confirmación excluye los borradores sin clases registradas. Conserva borradores con evidencia y cargas habilitadas sin registros. La regla se aplica al tablero, confirmación, cierre administrativo y definitivo. La revisión independiente de clases abiertas o en corrección sigue incluyendo las cargas retiradas. Sin migraciones, permisos nuevos ni cambios institucionales. Publicación pendiente de respaldo Nivel 3 vigente.

## [Preparado] — Operaciones de cargas retiradas en el cierre académico — 2026-12-08

Las clases abiertas o en corrección de cargas inactivas se revisan por docente y se resuelven con el diálogo administrativo existente. Siguen fuera del total de cargas. El cierre definitivo detecta operaciones activas dentro y fuera del padrón. Se conserva la evidencia original y se mantienen los controles de laboratorio y promociones. Sin migraciones, nuevos permisos ni cambios de configuración.

## [Preparado] — Cierre académico de transición — 2026-12-08

División puede previsualizar y resolver varias cargas del mismo docente con un motivo y una confirmación. El lote registra una resolución por carga y conserva los faltantes. Las clases abiertas o en corrección incluidas se reconocen como excepciones administrativas sin modificar clases, asistencias, bitácoras, titularidad ni la evidencia de impartición. El cierre definitivo exige resolver las operaciones activas del padrón y mantiene los bloqueos de laboratorio.

Validación con datos sintéticos en SQLite, PostgreSQL 18.7 aislado y frontend. Se conservan los permisos, plazos, esquema y proceso de promociones. La candidata queda pendiente de revisión y autorización de publicación. La revisión final mejoró el diálogo y la clasificación de faltantes, y protegió los registros ante sincronización de prácticas y justificación por cargas equivalentes.

## [Preparado] — Duración de turnos de caja — 2026-12-08

Caja abierta, arqueo, tarjetas y detalles de cierre, historial, PDF y reportes de cortes muestran días de 24 horas efectivas, horas y minutos. El formato omite unidades en cero y distingue menos de un minuto. Excel conserva apertura y cierre como fechas y agrega minutos enteros para cálculos junto con la duración legible.

El turno no guarda un periodo escolar independiente. Se conserva el periodo histórico de los recibos cuando identifica uno único y la leyenda de ausencia de operaciones cuando corresponde, incluido el caso descrito de TC-000003. No se infiere un periodo desde la selección actual.

Pasaron 291 pruebas de frontend, compilación Vite y pruebas dirigidas en backend aislado. Se verificaron las fechas y minutos numéricos de Excel, el periodo y la duración de los PDF sintéticos y el render de corte e historial. Sin migraciones ni cambios en reglas, cálculos monetarios o persistencia. Nivel 2 por las proyecciones de solo lectura del backend. Pendiente de revisión y autorización de publicación.

---

## [Publicado] — Validación del importe de transferencias — 2026-12-08

Registro de pagos informa junto al campo si el importe está pendiente, es inválido, resulta insuficiente, tiene excedente o coincide. El resumen muestra la diferencia en centavos solo tras captar un importe válido. El excedente pide verificar la transferencia e informar a Finanzas cuando corresponda. Los importes distintos mantienen la confirmación bloqueada y el importe exacto conserva las demás validaciones.

Pasaron las 279 pruebas de frontend y la compilación Vite. Chrome aislado comprobó veinte combinaciones en escritorio y móvil, ambos temas y un cambio de beneficio. Se verificó la comparación exacta y la validación de centavos del backend existente. GitHub, LabControl y dazzling-trust quedaron en 5ba210b333df0e05d222f536fab742c7c691a3a9.

---

## [Publicado] — Homologación de indicadores de Cobranza — 2026-12-08

Control de caja prioriza efectivo, devoluciones, transferencias vinculadas e ingresos brutos. El desglose identifica folios únicos por estado, pendientes dentro de vigentes, rectificaciones, devoluciones ejecutadas y reaplicaciones. Los descuentos se presentan por estado del folio original. Historial, Reportes y sus documentos distinguen las fechas de emisión, eventos y cierre.

Los nuevos cortes congelan el desglose en la composición existente. Los históricos conservan sus cifras acreditadas y señalan la información faltante. Pasaron 279 pruebas de frontend, compilación y 39 pruebas de backend con PostgreSQL 18.7 y SQLite aislados. Se validaron la reproducción sintética de TC-000002, Excel, PDF y Chrome. Sin migraciones, cambios de permisos ni datos institucionales. GitHub, LabControl y dazzling-trust quedaron en aadb7612e6ddefd461d3c00eafd7fe8847fad569. El respaldo previo de PostgreSQL y archivos persistentes superó el cotejo SHA-256, el cifrado autenticado y la restauración aislada. Incluyó TC-000002 y las operaciones registradas al momento de la captura. La revalidación previa a la promoción confirmó que la base y el volumen aún coincidían. La portada, /health y /health/db respondieron HTTP 200. Con una sesión institucional se comprobó el acceso a Control de caja, el historial de cortes, el detalle histórico de TC-000002 y las descargas de PDF y Excel. Las comprobaciones fueron de consulta. [Diccionario y comparativo](docs/cobranza/DICCIONARIO_INDICADORES_COBRANZA.md)

---

## [Publicado] — Confirmación posterior al cierre de caja — 2026-12-08

El corte recién guardado muestra folio, titular, cierre, duración y arqueo. La descarga PDF tiene prioridad. Historial y detalle quedan disponibles a solicitud y, tras recargar, el último PDF se recupera del estado de caja devuelto por la API. La confirmación de guardado se distingue del resultado financiero y conserva el aviso informativo de efectivo sin respaldo.

Pasaron 279 pruebas de frontend y compilación Vite. Chrome con API sintética comprobó cinco casos de arqueo en escritorio y móvil, ambos temas, descarga, movimientos, recarga, apertura y supervisión. Jest comprobó error de comunicación y protección ante doble confirmación. El diagnóstico de indicadores es de solo lectura. LabControl y dazzling-trust quedaron activos en `b37de6aa0eec237f0af31732f725bd7bdfa3fcf9`. La portada, API y PostgreSQL respondieron HTTP 200. En una sesión institucional se consultó el último corte existente TC-000002 y se comprobó la descarga de su PDF, sin generar operaciones financieras. [Diagnóstico](docs/cobranza/DIAGNOSTICO_INDICADORES_CORTE.md)

---

## [Publicado] — Indicador de pago cancelado en la verificación QR — 2026-12-08

La etiqueta «Pago cancelado» usaba el mismo verde que el pago registrado. La consulta pública ahora muestra fondo rojo claro, texto rojo oscuro y un signo de atención para el pago cancelado. Pasaron 279 pruebas de frontend y la compilación Vite. Sin cambios en API, datos ni código QR. LabControl y dazzling-trust quedaron activos en `0c51422b1d598434f9a9dd5bf837d3dec021ea38`. Chrome confirmó rojo para el pago cancelado y verde para el pago registrado en el paquete publicado con respuestas sintéticas. La API y PostgreSQL respondieron HTTP 200.

---

## [Publicado] — PDF institucional e historial de cortes de caja — 2026-12-07

LabControl y dazzling-trust quedaron activos en `94a324636360e4c7440ae54f3074e5d26cd1c758`. El PDF muestra duración y resultado del arqueo con importes históricos, y el historial comparte la presentación del diálogo. El aviso de efectivo sin respaldo conserva carácter informativo.

Coincidieron las huellas SHA-256 del respaldo disponible. Portada y salud de API y PostgreSQL respondieron HTTP 200. Historial, PDF y preparación exigieron sesión. El paquete publicado pasó las comprobaciones de filtro, detalle y descarga en Chrome con una API sintética. Queda la comprobación autenticada con un corte existente. Sin migraciones ni operaciones financieras de verificación. [Continuidad](docs/CONTINUIDAD_SIGA.md#versión-estable-verificada--7-de-diciembre-de-2026)

---

## [Preparado] — PDF institucional e historial de cortes de caja — 2026-12-07

El PDF individual destaca folio, duración, esperado, contado, diferencia y resultado. Organiza integración, operaciones complementarias, denominaciones, notas y firmas. Conserva los importes del cierre y solo presenta el aviso de efectivo sin respaldo cuando existe evidencia suficiente. El historial y su detalle reutilizan colores, texto y signos del arqueo, con una descarga identificada por folio.

Pasaron 278 pruebas de frontend, compilación Vite y 38 pruebas de Cobranza y Departamentos en SQLite y PostgreSQL 18.7 aislados. Chrome verificó el historial, su filtro, detalle y descarga. Se cotejaron importes y paginación en nueve PDF sintéticos y se revisó la impresión monocromática. Sin migraciones, cambios de permisos ni alteración de cortes. Pendiente autorización para publicar y verificación autenticada con un corte existente.

---

## [Publicado] — Diálogo de arqueo y cierre de caja — 2026-12-07

LabControl y dazzling-trust quedaron activos en `d23881a4ec823249ae0c555db4ac031f4d623027`. La revisión previa confirmó el acceso a los botones en móvil y corrigió el resultado prematuro al dejar vacías las denominaciones. La caja cuadrada requiere un conteo explícito. Un sobrante o faltante usa «Confirmar cierre con diferencia». El aviso de efectivo sin respaldo sigue siendo informativo.

Pasaron 278 pruebas de frontend y la compilación. Coincidieron las dos huellas del respaldo institucional disponible, previamente ensayado en aislamiento. La portada y la salud de API y PostgreSQL respondieron HTTP 200. Cobranza y preparación del corte conservaron HTTP 401 sin sesión. Chrome verificó cuatro escenarios con el paquete servido y una API sintética. La comprobación institucional autenticada sigue pendiente. Sin migraciones, cambios de configuración ni escrituras financieras de verificación. [Continuidad](docs/CONTINUIDAD_SIGA.md#versión-estable-verificada--7-de-diciembre-de-2026)

---

## [Preparado] — Diálogo de arqueo y cierre de caja — 2026-12-07

Arqueo en un diálogo responsivo con efectivo esperado, contado, diferencia y resultado. Mantiene las denominaciones opcionales, exige justificación si existe una diferencia y separa la revisión de la confirmación. Identifica de forma informativa el efectivo sin respaldo, evita envíos simultáneos y permite actualizar un resumen obsoleto conservando el conteo. El incremento se limita a la interfaz de Control de caja y sus pruebas. Sin migraciones ni cambios en reglas monetarias, permisos o API.

Pasaron 277 pruebas de frontend, compilación Vite y 13 pruebas de Cobranza en PostgreSQL 18.7 aislado. Chrome verificó escritorio y móvil en temas institucional y noche con datos sintéticos. La candidata se preparó desde el SHA activo de Railway y queda pendiente de autorización para promoción.

---

## [Preparado] — Cierre visual de beneficios múltiples — 2026-12-06

Las capturas anteriores aplicaban la clase clara fuera del layout de SIGA. La aplicación completa conservó el contraste y la preferencia del navegador al alternar tema, recargar y volver a iniciar sesión. Registro de pagos evita repetir el porcentaje si el nombre ya lo indica y aclara cuándo una transferencia o exención puede continuar con la caja cerrada. Se conserva Abrir caja y la restricción de efectivo. Pasaron las pruebas dirigidas de frontend, la compilación y las comprobaciones de ambos perfiles con API sintética. Quedan el ensayo con respaldo institucional actualizado y la autorización independiente. [Documento técnico](docs/cobranza/COMPATIBILIDAD_BENEFICIOS.md).

---

## [Preparado] — Refinamiento de compatibilidad múltiple de beneficios — 2026-12-06

El catálogo usa tarjetas compactas en móvil y un contador desplegable de conceptos. La edición se organiza en un panel lateral con acciones visibles. Tabulador identifica altas y retiros pendientes y pide confirmación al descartar. Registro de pagos diferencia las notas, los requisitos y los importes y compacta el aviso de caja durante la captura.

Validación dirigida con Jest, PostgreSQL 18.7, compilación Vite y Chrome a 360, 390, 768, 1024 y 1440 px en ambos temas. El ensayo de respaldo cifrado se completó con datos sintéticos. Quedan el ensayo con un respaldo institucional actualizado y la autorización independiente. [Documento técnico](docs/cobranza/COMPATIBILIDAD_BENEFICIOS.md).

---

## [Preparado] — Compatibilidad múltiple de beneficios institucionales — 2026-12-06

Cada definición puede vincularse con varios conceptos desde Beneficios o Tabulador. Registro de pagos consulta los vínculos y revalida su versión antes de aplicar el beneficio. Se preservan los recibos históricos, la restricción por matrícula y periodo y los permisos actuales. Se ensayó la migración en una copia sintética restaurada en PostgreSQL 18.7, con pruebas de backend, frontend y capturas. Pendientes respaldo actualizado y autorización. [Documento técnico](docs/cobranza/COMPATIBILIDAD_BENEFICIOS.md).

---

## [Publicado] — Confirmación explícita de pagos · Etapa 6.2.0 — 2026-12-06

Chrome podía enviar el formulario cuando «Continuar con el pago» cambiaba al botón de confirmación bajo el mismo clic. Registrar pago ahora llama a la operación desde el botón de confirmación o el reintento explícito. Se conserva el mecanismo de UUID y recuperación. Pasaron 10 escenarios en Chrome, dos pruebas de exención en Edge aislado, 20 pruebas Jest, tres pruebas PostgreSQL y la compilación Vite. Railway confirmó ambos servicios en 0f444c3. La verificación en línea fue de solo lectura.

---

## [Publicado] — Cierre de trazabilidad en Reportes de Cobranza · Etapa 6.1.1 — 2026-12-06

Los reportes identifican al emisor del recibo y a la persona que registró cada evento. Resumen incorpora el autor del evento que ya devolvía la consulta. Pasaron dos pruebas dirigidas en PostgreSQL 18.7 con cuentas sintéticas, 20 pruebas Jest y la compilación Vite. Se documentó el origen de la etiqueta «Sin categoría en catálogo». Ambos servicios quedaron operativos en 97e3c9b. Portada y salud respondieron HTTP 200. Las consultas y descargas sin sesión respondieron HTTP 401. Queda la comprobación autenticada. [Cierre de revisión](docs/cobranza/06_1_UX_UI_REPORTES.md#cierre-de-revisión).

---

## [Publicado] — Refinamiento de Reportes de Cobranza · Etapa 6.1.1 — 2026-12-06

El resumen y los filtros aprovechan mejor el ancho en escritorio. El botón Consultar reporte y el indicador de neto usan el par de colores primario y de texto sobre primario de cada tema. El flujo muestra barras por fecha, deja huecos en días sin importes y representa el neto negativo bajo cero. Conceptos y áreas usan un eje de cero proporcional. Se aclararon las etiquetas de cortes y de servicios con exención del 100 %.

Pasaron 20 pruebas Jest y la compilación Vite. Coincidieron los valores de los indicadores de las seis vistas con datos sintéticos. Se verificaron contraste y ausencia de desbordamiento en cuatro anchos. Railway confirmó ambos servicios en `1019c9c`, el nuevo paquete frontend y HTTP 200 en portada y salud. Reportes y ambas exportaciones respondieron HTTP 401 sin sesión. Queda la comprobación autenticada.

---

## [Publicado] — Experiencia de consulta en Reportes de Cobranza · Etapa 6.1 — 2026-12-06

El selector de Reportes ya identifica el periodo real de la consulta. Los filtros avanzados se pueden plegar y el encabezado distingue los criterios aplicados de los cambios pendientes. Las seis vistas presentan indicadores propios, gráficas donde aportan contexto y tablas legibles en pantallas pequeñas. Se conservan la consulta y los generadores de PDF y Excel.

Comparación sintética de importes en las seis vistas, pruebas de consulta y exportación, revisión de diseño en cuatro tamaños y compilación. Railway confirmó ambos servicios en `9db00e8`. La portada, el paquete del nuevo Resumen y la salud de la API y la base de datos respondieron HTTP 200. Reportes y las exportaciones respondieron HTTP 401 sin sesión. Pendiente la comprobación autenticada con Finanzas. [Etapa 6.1](docs/cobranza/06_1_UX_UI_REPORTES.md).

---

## [Publicado] — Identidad y presentación de documentos de Cobranza · Etapa 5.2 — 2026-12-06

Los exportadores compartidos y el PDF individual de corte mostraban un nombre institucional incorrecto. Recibos, cortes y exportaciones de Cobranza usan ahora la misma referencia a la Universidad Tecnológica de Candelaria. Los PDF de consulta incorporan el logotipo, un resumen compacto, columnas proporcionales y encabezados que se repiten al paginar. Excel conserva las hojas, filtros, fechas e importes tipados y mejora la consulta y la impresión. Los comprobantes individuales conservan su diseño.

Pasaron cinco pruebas de Cobranza en PostgreSQL 18.7 y la compilación Vite. Se verificaron 16 PDF y 14 archivos Excel sintéticos, incluidas las seis vistas de Reportes y las seis consultas operativas. El resumen de cuatro registros y concepto extenso cabe en una página. Railway confirmó ambos servicios en `e7ced6b`, con HTTP 200 en portada y salud y HTTP 401 en las rutas documentales comprobadas sin sesión. Pendiente la comprobación autenticada con Finanzas. Sin migraciones, cambios de permisos ni cambios en las reglas monetarias.

---

## [Publicado] — Exportaciones operativas de Cobranza · Etapa 5.1 — 2026-12-06

Historial de pagos, movimientos de caja, historial de cortes, cancelaciones y devoluciones, servicios y tarifas, y becas y descuentos incorporan PDF y Excel en el encabezado de resultados. Cada archivo incluye todos los resultados de los filtros aplicados, alcance, hora y usuario generador. Si los resultados cambiaron, la descarga pide actualizar la consulta. Se reutilizan los formatos de Reportes y se conservan los comprobantes individuales. El catálogo indica la fecha de referencia de tarifas y los movimientos distinguen arqueo físico y transferencias.

Validación local con dos escenarios dirigidos en PostgreSQL 18.7, 17 pruebas de frontend, compilación Vite y revisión de las tres páginas de un PDF sintético. Railway confirmó LabControl y dazzling-trust en `b4ea58f`, HTTP 200 en portada, paquete frontend y salud de la API y base de datos, y HTTP 401 en las consultas de exportación comprobadas sin sesión. Pendiente la comprobación autenticada con los perfiles de Finanzas. Sin migraciones ni cambios de permisos o datos.

---

## [Publicado] — Reportes financieros de Cobranza — 2026-12-05

La pestaña Reportes incorpora resumen, conceptos, áreas, cortes, cancelaciones y devoluciones, y beneficios. Usa los pagos y eventos con su fecha correspondiente, mantiene los cortes como comprobantes de arqueo y comparte filtros y cifras entre la pantalla, Excel y PDF. Conserva los alcances de consulta existentes.

Validación dirigida en PostgreSQL 18.7, SQLite y frontend, compilación Vite y revisión del PDF sintético. Railway confirmó ambos servicios en `2f1dcbf`, HTTP 200 en portada y salud, y HTTP 401 en las consultas y exportaciones sin sesión. Pendiente validación autenticada en producción. Sin migraciones ni cambios de datos o configuración. [Etapa 5](docs/cobranza/05_REPORTES_FINANCIEROS.md).

---

## [Documentado] — Separación entre caja e ingresos de Cobranza — 2026-12-05

Los criterios de la Etapa 5 distinguen ingresos por operación, arqueo físico por turno y transferencias registradas. La prueba del ciclo compara el historial antes y después de cerrar y reabrir caja. Verifica que se conserve una transferencia sin turno y otra vinculada, que el saldo físico del nuevo turno sea cero y que los ingresos permanezcan iguales. No cambia el código de ejecución del despliegue `2f1032d`. [Criterios obligatorios](PLAN_MAESTRO_COBRANZA_SIGA.md#criterios-obligatorios-de-la-etapa-5).

Pasaron un escenario integrado en PostgreSQL 18.7 y tres pruebas del formulario, incluido el rechazo de confirmar efectivo sin caja propia. Un PDF sintético confirmó $1,000 esperados y contados, diferencia $0 y $500 de transferencias en operaciones complementarias.

---

## [Publicado] — Métodos de pago según el turno de caja — 2026-12-05

Registrar pago presenta por separado el cobro en efectivo y el registro de transferencias o servicios cubiertos cuando no hay un turno propio. El método Efectivo queda deshabilitado con una explicación. Abrir caja desde el formulario conserva el estudiante, el concepto y la captura existente. La API ya protegía los cobros y las devoluciones en efectivo por titularidad.

Pasaron 17 pruebas dirigidas de frontend, 2 escenarios de PostgreSQL 18.7, 8 casos de SQLite y la compilación Vite. Railway confirmó ambos servicios en `2f1032d`, las rutas de salud en HTTP 200 y el paquete público con los textos actualizados. Pendiente la comprobación con sesión institucional. Sin cambios de backend en ejecución, migraciones, datos ni configuración. [Cobranza](docs/cobranza/04_CORTES_DE_CAJA.md#registro-de-pagos-según-el-turno).

---

## [Publicado] — Cortes de caja, comprobante PDF e historial — 2026-12-05

El cierre prepara y confirma la composición del turno, conserva el resumen y sus movimientos en el momento de cerrar y rechaza cambios concurrentes que mantengan el mismo saldo. La titular captura efectivo contado y justifica las diferencias. El historial admite filtros, detalle y descarga institucional tamaño carta.

Pasaron 9 casos de PostgreSQL, 8 de SQLite, 17 de frontend y la compilación. Se revisaron comprobantes sintéticos de una y dos páginas. El respaldo institucional se restauró y la migración conservó los 16 conteos de control. Railway confirmó la revisión `41c4a5e8d912`, ambos servicios operativos en `22f93ca` y el nuevo paquete de frontend. Pendiente la revisión autenticada de cortes y PDF. [Etapa 4](docs/cobranza/04_CORTES_DE_CAJA.md)

---

## [Publicado] — Refinamiento de Control de caja — 2026-12-05

El botón de consulta se coloca junto al estado y se muestra la hora de la última respuesta válida. La supervisión identifica el acceso de solo lectura y la persona titular. La caja activa destaca el efectivo esperado que devuelve la API y presenta los datos de apertura, el tiempo transcurrido y los movimientos. Las transferencias se muestran por separado. Un fallo de comunicación conserva la hora de la última consulta exitosa y deja el estado sin confirmar.

Pasaron 16 pruebas dirigidas de frontend, la compilación Vite y un escenario aislado en PostgreSQL 18.7 de sesión, titularidad y acumulación de efectivo. Railway confirmó ambos servicios en `0af9868`. La portada, `/health` y `/health/db` respondieron HTTP 200 y se verificaron los textos en el paquete público. Pendiente la revisión autenticada con ambos perfiles. Sin cambios en backend, datos, esquema ni configuración.

---

## [Publicado] — Supervisión de Control de caja — 2026-12-05

El frontend reconoce las facultades de Cobranza devueltas por el servidor. La supervisión distingue caja activa, ausencia de un turno y error de consulta, y ofrece «Actualizar información» con icono. La actualización, los cortes y los movimientos se consultan por GET. Las asignaciones, la autorización del servidor y las reglas monetarias se conservan.

Pasaron 19 pruebas dirigidas de frontend y la compilación Vite. Railway confirmó ambos servicios operativos en `ff8fd21`. La portada, `/health` y `/health/db` respondieron HTTP 200 y se verificaron los textos nuevos en el paquete público. Pendiente la revisión autenticada de Finanzas en línea. Sin migraciones, cambios de datos ni de configuración.

---

## [Preparado] — Serie configurable de folios de Cobranza — 2026-12-15

Se documentó el mecanismo para activar una nueva serie con prefijo, consecutivo inicial, fecha efectiva y usuario responsable. La preparación conserva los folios históricos, exige bloqueo transaccional y validaciones previas de turnos y operaciones pendientes. No se fijó un número inicial, no se ejecutaron escrituras y no se publicó ningún cambio.

Queda pendiente recibir de Finanzas el prefijo, el folio inicial exacto y la fecha operativa. La activación requiere una migración y una validación de backend antes de cualquier publicación.

## [Preparado] — Inicio formal de Cobranza — 2026-12-15

Se separaron documentalmente las tablas operativas de prueba de los conceptos, tarifas y beneficios que deben conservarse. Se describieron dependencias, riesgos y un procedimiento de verificación y limpieza condicionado a la autorización institucional. No se consultó ni modificó producción.

## [Publicado] — Etapa 3 de Cobranza: apertura y control de caja — 2026-12-05

Los turnos nuevos abren con $0.00. El diálogo muestra el fondo fijo y permite una observación opcional. La API rechaza un fondo distinto de cero al crear un turno y conserva tanto la lectura de fondos históricos como la respuesta a un reintento válido de una apertura previa. Siguen vigentes el turno único por departamento, la titularidad y las reglas de efectivo, transferencia y exención.

Pasaron 8 pruebas de backend en SQLite, 4 de concurrencia y el escenario de ciclo completo en PostgreSQL 18.7, 14 pruebas de frontend y la compilación Vite. El 5 de diciembre se verificó el respaldo actualizado mediante SHA-256, cifrado autenticado, restauración aislada con Alembic `e3f07cb39a61` y comparación del TAR. Railway confirmó frontend y backend en `7fc02cab5078c4fd6bea104f0dab3fa154cc42c8`. Tras activar `COBRANZA_REQUIERE_TURNO=1` en LabControl, ambos servicios siguieron operativos y la portada, `/health` y `/health/db` respondieron HTTP 200. Queda pendiente la revisión operativa autenticada con los perfiles de Finanzas. [Plan maestro](PLAN_MAESTRO_COBRANZA_SIGA.md#publicación-y-activación-de-la-etapa-3)

---

## [Publicado] — Etapas 1 y 2 de Cobranza — 2026-12-05

La Publicación 01 separa la supervisión de la operación de Cobranza y corrige el efectivo esperado y los agregados ante rectificaciones y reaplicaciones. LabControl y dazzling-trust quedaron operativos en `f493a805d2f1d76ab4cd2ace2d913862bd6da9dc` desde `codex/demo-railway`.

Se aprobó la concurrencia en PostgreSQL 18. El respaldo institucional cifrado pasó la verificación SHA-256 y la restauración aislada. Después de publicar respondieron la portada, `/health` y `/health/db`. En la sesión supervisora se observó Historial y acceso al Tabulador sin Registrar pago. Quedan pendientes una sesión nueva de la operadora, la revisión del contenido del tabulador, PDF y QR de un recibo existente y los módulos académicos con sesión autenticada. [Control de publicación](docs/cobranza/CONTROL_PUBLICACION_01.md#resultado-en-producción--5-de-diciembre-de-2026)

---

## [Preparado] — Candidata incremental de Cobranza 01 — 2026-12-04

La rama de trabajo había quedado detrás de producción y combinaba desarrollos locales. Se integraron en un worktree independiente la operación y supervisión de Cobranza, las protecciones de caja abierta y el cálculo de ingresos, rectificaciones y reaplicaciones. Se conservaron los flujos publicados de recibos y el esquema existente.

Pasaron 270 pruebas de frontend, la compilación Vite y cuatro casos concurrentes en PostgreSQL 18.7 aislado. En SQLite pasaron 83 de 84 pruebas; el único fallo de Inventario se reprodujo en la base exacta de producción. Quedan pendientes la transición aprobada de permisos institucionales, el respaldo restaurable y la autorización de promoción. Sin publicación.

---

## [Preparado localmente] — Refinamiento final del calendario académico — 2026-12-04

El mes y año se muestran una sola vez y abren un selector accesible. Próximas actividades distingue vigentes y futuras de todo el periodo, con fechas compactas y avisos relativos a Hoy. Agenda agrupa por fecha y conserva cada actividad continua una sola vez. La leyenda muestra las categorías visibles y se reutilizan los iconos de SIGA. El detalle distingue las propiedades registradas de la regla efectiva por fecha.

Pasaron 269 pruebas de frontend, 52 de calendario, horarios, asistencia y cierre, la compilación Vite y ocho combinaciones visuales de Chrome. Se comprobó el cruce de diciembre a enero, el cambio de periodo, la coincidencia entre filtros y vistas, el calendario fuera del alcance publicado y las reglas superpuestas. La API conserva los límites de disponibilidad ya documentados. Punto de restauración `e2f3e12`. Sin publicación.

---

## [Publicado] — Consulta del calendario académico oficial — 2026-12-04

El calendario docente repetía los intervalos cada día, no ofrecía acceso claro a actividades simultáneas y mezclaba los indicadores de una actividad con la regla efectiva de la fecha. El encabezado compacto muestra periodo, publicación y versión. La cuadrícula dibuja barras por semana según el intervalo registrado, conserva actividades independientes y permite consultar los días con más coincidencias. La Agenda comparte filtros y muestra cada actividad una vez. El detalle consulta la regla oficial por fecha y presenta inicio, asistencia y alertas como campos independientes.

Pasaron 268 pruebas de frontend, 52 de backend de calendario, horarios, asistencia y cierre, y la compilación Vite. Chrome verificó ocho combinaciones de tamaño y tema, periodos, navegación, superposición, foco, borrador y error con datos ficticios. La API docente devuelve el mismo resultado para un calendario inexistente y un borrador fuera de alcance. Se mantienen fechas, clasificación, permisos y operación académica. Pendiente revisión con sesión institucional. Punto de restauración `67f45cc`. Railway confirmó frontend y backend en `e2f3e12`. Ambos respondieron HTTP 200 y se verificó el calendario en el paquete activo `index-B0EJG_YI.js`.

---

## [Publicado] — Acciones y continuidad en Reportes recibidos — 2026-12-04

Los indicadores abren los filtros que utilizan sus mismos criterios. La barra compacta reúne resultados, filtros adicionales activos, limpieza y expansión. Las tarjetas ofrecen recepción, consulta de seguimiento, canalización o resolución según los registros disponibles. La línea de tiempo reutiliza los iconos de SIGA y distingue una canalización vinculada fuera de la consulta.

El regreso desde expediente o F-DC-08 restaura búsqueda, filtros, orden, página, expansión, desplazamiento y foco. Un fallo de una acción se distingue de la carga de reportes y se protege contra dobles envíos mientras la operación está en curso. El aviso flotante de instalación se aplaza mientras está activa la bandeja o se consulta su canalización. Los contratos, permisos y reglas de clasificación siguen vigentes.

Pasaron 265 pruebas de frontend, la compilación Vite y ocho combinaciones visuales de Chrome con datos ficticios. Se verificaron la navegación contextual, el retorno, la resolución, el aviso de instalación y los errores de consulta y de acción. Railway confirmó ambos servicios en `67f45cc`, las sondas devolvieron HTTP 200 y el refinamiento se verificó en `index-CxyVzYEN.js`. Punto de restauración `9c3015d`. Pendiente comprobación con una sesión institucional.

---

## [Publicado] — Refinamiento de Reportes recibidos — 2026-12-04

La bandeja limita su ancho en monitores grandes y separa el nombre del estudiante de los datos académicos secundarios. El detalle muestra una línea de tiempo con actuaciones registradas. Los enlaces a expediente, grupo y canalización reutilizan los destinos existentes y se presentan cuando hay una relación confirmada en los datos autorizados. F-DC-08 abre el registro vinculado y conserva la consulta de la bandeja al regresar. Se mantienen los criterios de atención y las acciones.

Pasaron 263 pruebas de frontend y la compilación Vite. Chrome verificó ocho combinaciones de ancho y tema, expansión por teclado, filtros, orden, paginación, el enlace exacto a F-DC-08, retorno con filtros y mutaciones con datos ficticios. Railway confirmó ambos servicios en `9c3015d`, ambos respondieron HTTP 200 y se comprobó el cambio en `index-CkScPgsK.js`. Punto de restauración `eab9689`. Pendiente verificación con sesión institucional.

---

## [Publicado] — Reporte académico individual de tutoría — 2026-12-04

La exportación distingue registros de clases cerradas del alcance de las ventanas recientes. El reporte conserva el porcentaje global del expediente, añade cobertura, comparación de asistencia, motivos de atención y totales. El panorama usa las etiquetas y el orden del expediente digital. Una materia sin registro muestra guiones en asistencia y faltas. Se conservan el folio, la leyenda de uso restringido, el permiso de exportación, la bitácora y las secciones seleccionadas.

Pasaron 16 pruebas de Expediente y Tutoría y la compilación Vite. Se verificaron con documentos ficticios la aritmética, los estados, las listas abiertas, la cobertura parcial, retardos, justificadas, la paginación, las firmas y la legibilidad en color y grises. Railway confirmó ambos servicios en `eab9689`, las sondas devolvieron HTTP 200 y la exportación sin sesión respondió HTTP 401. Pendiente validar con sesión institucional y contrastar el expediente original. Punto de restauración `4e889c5`.

---

## [Publicado] — Refinamiento del Resumen de tutoría — 2026-12-04

Se refinó la franja de indicadores, se agruparon los motivos existentes de Atención prioritaria y se mejoró la lectura de asistencia, cobertura y panorama por materia. Las ventanas recientes usan barras neutras y resaltan las diferencias negativas. La asistencia global toma color según su motivo de riesgo cuando la API lo identifica. Seguimiento reciente conserva el último registro por tipo y enfoca la sección correspondiente de Tutoría. «Preparar PDF» conserva su diálogo previo.

Pasaron 262 pruebas de frontend y la compilación Vite. Chrome comprobó ocho combinaciones de tamaño y tema, igualdad de indicadores y panorama con los mismos datos, navegación, búsqueda, error y acceso denegado. Se documentó por separado la propuesta futura de deterioro reciente sin intervención. Railway confirmó frontend y backend en `4e889c5`. Ambos respondieron HTTP 200 y se verificó el refinamiento en el paquete activo `index-DFxenKzb.js`. Pendiente revisión con una sesión institucional. Punto de restauración `2196ef8`.

---

## [Publicado] — Expediente de tutoría desde Mi grupo — 2026-12-04

El resumen repetía el nombre, el estado de riesgo y las materias en atención. El acceso desde Mi grupo abre ahora un encabezado compacto, seis indicadores, atención prioritaria, barras comparables de asistencia y un panorama filtrable por materia. La cobertura distingue las listas abiertas, las clases cerradas sin captura y los registros válidos. Las materias sin registros muestran guiones en los indicadores de asistencia.

El seguimiento reciente presenta metadatos de tutoría, reportes y canalizaciones ya disponibles. El cambio de tutorado invalida la consulta anterior y un error permite reintentar. Al volver a Mi grupo se restaura la consulta y, cuando el acceso original sigue visible, su posición y foco. Se mantienen el PDF, los permisos y las reglas académicas del servidor.

Validado con la compilación Vite, 260 pruebas de frontend, 16 de backend y Chrome en escritorio, tableta y móvil con ambos temas. Los límites de cobertura y las diferencias de alcance entre vistas se documentaron en continuidad. Railway confirmó el frontend y el backend en `2196ef8`. Ambos respondieron HTTP 200 y se verificó el nuevo expediente en el paquete activo `index-DLQ_nOtZ.js`. Pendiente la revisión con una sesión institucional. Punto de restauración `1e92236`.

---

## [Preparado localmente] — Bandeja de Reportes recibidos de Mis tutorados — 2026-12-04

El listado estrecho y su control de expansión se sustituyeron por una bandeja de ancho completo con indicadores, búsqueda, filtros combinables y paginación local. Los indicadores se calculan antes de filtrar o paginar, sobre los reportes recibidos del periodo institucional seleccionado. Los registros sin periodo identificado quedan fuera del recuento y se informa su cantidad. En seguimiento forma parte de Requieren atención según el criterio vigente. Canalizados y Concluidos se muestran por separado.

Las tarjetas distinguen reportes individuales y grupales, conservan la descripción original y muestran las actuaciones que devuelve la API. Se mantienen los endpoints de recepción, seguimiento, cierre y canalización F-DC-08. Un fallo de consulta permite reintentar. Tras canalizar, la vista continúa en la bandeja con la consulta activa.

Pasaron la compilación Vite, 257 pruebas de frontend y 16 pruebas de backend de reportes y expediente, incluida la denegación al docente reportante en la bandeja recibida y en las operaciones del tutor. Chrome verificó seis combinaciones de tamaño y tema, la navegación por teclado y los formularios con datos ficticios. Pendiente comprobar con una sesión docente institucional y definir el tratamiento de los registros históricos sin periodo identificado. Candidata para publicar desde la revisión activa f4e2add.

---

## [Preparado] — Edición de tutorías F-DC-07 — 2026-12-03

La edición separa el motivo, la información general y el desarrollo. Usa una tabla con filtros para asistencia, notas y canalizaciones. Corregir participantes ahora abre un diálogo con cambios temporales; protege los registros guardados y permite ajustar las incorporaciones aún sin guardar. La barra de acciones queda fuera del área desplazable y, tras guardar, se vuelve a la ficha actualizada.

El backend rechaza retirar participantes con canalización vinculada, pero puede eliminar otros registros de asistencia o notas. El formulario protegido no permite ese retiro. Queda pendiente definir el tratamiento de bajas históricas y sus referencias antes de modificar el backend. No se cambiaron contratos, permisos ni persistencia.

Pasaron 258 pruebas de frontend, cinco pruebas de Tutoría y la compilación Vite. Chrome verificó cuatro tamaños, dos temas, edición grupal e individual, un diálogo con 42 estudiantes, manejo de errores, ausencia de guardado duplicado y acceso a la última fila. Respaldo local y punto de restauración `fe59ff0`. Pendiente de aprobación visual y publicación.

---

## [Preparado] — Ficha digital de tutoría F-DC-07 — 2026-12-03

La consulta de una tutoría registrada ahora muestra una ficha de lectura con indicadores, fechas realizada y programada, desarrollo, participantes e historial. El formulario se abre al solicitar edición y conserva las validaciones, el permiso del servidor y el control separado de corrección de participantes. Cancelar una edición vuelve a la ficha y advierte si hay cambios sin guardar.

Pasaron 258 pruebas de frontend, cinco pruebas de horario y edición de Tutoría y la compilación Vite. Chrome validó la ficha grupal e individual, la consulta de participantes, la edición permitida y bloqueada, la cancelación y el guardado en cuatro tamaños y ambos temas. Respaldo previo del componente y punto de restauración `ed115fc`. Pendiente de aprobación visual y publicación.

---

## [Preparado] — Tutorías en Mis tutorados — 2026-12-03

Las sesiones se consultaban en tarjetas extensas y las próximas programadas se contaban sin mostrarse. La pestaña ahora tiene indicadores compactos, filtros por estado, fecha y tipo, búsqueda de temas y objetivos grupales y un listado expandible. La consulta de un registro abre el formulario existente, que conserva el bloqueo de edición. Las observaciones y los temas individuales quedan fuera del listado y la búsqueda.

Validación local con 257 pruebas de frontend, 28 pruebas seleccionadas de Tutoría, compilación Vite y Chrome en cinco tamaños y ambos temas. Se verificaron expansión por teclado, estados vacíos y de error, acceso a Agenda, Mi grupo e Informe y edición permitida o bloqueada. Punto de restauración `3c8fa8c`. Pendiente de aprobación visual y publicación.

---

## [Preparado] — Mi grupo en Mis tutorados — 2026-12-03

La consulta tenía una tabla ancha, cobertura repetida y un detalle de materias que dependía del cursor. Ahora presenta el contexto y los indicadores en una franja compacta, conserva la prioridad original y permite combinar búsqueda, filtros y orden sobre el grupo completo. La cobertura común se muestra una vez y las diferencias aparecen por estudiante. El detalle usa un diálogo accesible y el regreso desde Expediente recupera la consulta y el foco.

Pasaron 254 pruebas de frontend, la compilación Vite y tres pruebas existentes del contrato de Tutoría. Chrome validó seis resoluciones en ambos temas, navegación por teclado, cierre del diálogo con Escape y clic exterior, regreso desde Expediente, acceso a las pestañas existentes y estados de carga, error y cobertura. Pendiente de aprobación visual y publicación.

---

## [Preparado] — Reporte individual de asistencia — 2026-12-03

El PDF filtrado confundía las filas incluidas con el total de sesiones. El resumen ahora abarca el periodo o rango de fechas consultado y el filtro de estado solo selecciona el detalle. El PDF utiliza el cálculo del expediente, muestra los ceros y conserva los textos académicos como fueron capturados. Mantiene el alcance autorizado del reporte para compartir con el estudiante.

Se reutilizan los márgenes, el logotipo, la paleta y la numeración del Registro de asistencia sin modificar ese documento. Una futura intervención puede extraer el encabezado y los estilos comunes a un módulo documental compartido. Pasaron la prueba de descarga autenticada y las comprobaciones locales de conteos, rangos, falta de coincidencias, nombres largos y paginación con texto extenso. Se revisaron muestras a color y en escala de grises. Pendiente de aprobación visual e impresión física.

---

## [Preparado] — Expediente académico docente — 2026-12-03

La ficha usaba todo el ancho y mostraba siempre el rango de fechas. Ahora tiene encabezado y métricas compactos, contexto institucional, pestañas accesibles y estados vacíos diferenciados. Los seguimientos abiertos permanecen visibles con filtros históricos. El regreso al grupo recupera la consulta y enfoca el acceso al estudiante. El diálogo de registro muestra los campos del tipo elegido y los errores de guardado en el formulario.

Pasaron 247 pruebas de frontend y la compilación Vite. Chrome validó las seis pestañas con datos ficticios en cinco anchos y dos temas, navegación con teclado, rango personalizado, regreso al grupo, formularios y estados de error y vacío. Se prepararon capturas comparativas. Pendiente de revisión visual y publicación.

---

## [Preparado] — Paginación del registro de asistencia — 2026-12-03

Un registro de 16 estudiantes dejaba la firma docente sola en una segunda hoja. Se compactaron los márgenes, el encabezado y las filas manteniendo los tamaños de letra. La sección de sesión omite campos opcionales vacíos y la firma acompaña el cierre del documento. El formato oficial preparado conserva la firma individual. La variante sin esa columna queda para revisión.

La descarga autenticada pasó. El caso real pasó de dos hojas a una en ambas variantes. Las muestras de 5, 20, 30 y 45 estudiantes ocuparon 1, 1, 2 y 3 páginas, respectivamente. Se revisaron encabezados, firmas, paginación y observaciones extensas. Pendiente de aprobación visual e impresión física. Cambio local sobre `d333da0`.

---

## [Preparado] — PDF de registro de asistencia — 2026-12-03

La lista exportada tenía poca jerarquía visual. El nuevo registro usa Carta vertical, encabezado institucional, resumen de asistencia, tabla con encabezados repetidos, observaciones y firmas. Conserva el origen de los datos y los permisos de la descarga de Historial de clases.

Se verificaron la descarga autenticada, siete pruebas de frontend y la compilación Vite. Se generaron muestras para 5, 16, 30 y 45 estudiantes y se revisó su legibilidad en color y escala de grises. La suite general de Docencia registró tres fallos en pruebas de horario, seguimiento y periodo escolar. Pendiente de aprobación visual y prueba de impresión física.

---

## [Preparado] — Detalle de sesión en Historial por materia y grupo — 2026-12-03

La tabla agrupada muestra Espacio en lugar de repetir materia y grupo. El detalle separa datos académicos, asistencia, condiciones históricas, correcciones y acciones. Los ceros se muestran en tono neutro. Se conserva el tema completo cuando el resumen queda recortado. Las sesiones agrupadas usan el desplazamiento de la página y la vista cronológica conserva el anterior.

Pasaron siete pruebas de frontend y la compilación Vite. Chrome comparó los conteos y porcentajes con la versión anterior y verificó expansión por teclado, posición de lectura y ausencia de desbordamiento general en cinco tamaños y dos temas con datos ficticios. Se prepararon capturas comparativas. Pendiente de revisión visual y publicación.

---

## [Preparado] — Comparación en Historial por materia y grupo — 2026-12-03

Se alinean las cifras de sesiones registradas, impartidas y asistencia. La aclaración del cálculo se muestra una vez y se oculta el periodo repetido cuando todas las agrupaciones corresponden al periodo global. Se conserva el detalle de sesiones y se distingue la falta de grupo con un aviso ámbar.

Pasaron seis pruebas de frontend y la compilación Vite. Chrome verificó ocho combinaciones de pantalla y tema, la alineación y la expansión por teclado. Cambio local sobre la versión publicada `70f38bb`, pendiente de publicación.

---

## [Preparado] — Presentación de Historial de clases — 2026-12-03

El historial docente reúne indicadores, búsqueda, filtros y paginación en una vista más compacta. Las dos vistas conservan la agrupación y los cálculos existentes. La tabla presenta fechas compactas, distingue asistencia no aplicable de 0 % y separa el estado principal de las correcciones y reposiciones. El detalle conserva la bitácora completa y sus acciones. Los errores de consulta ofrecen reintento.

Pasaron cinco pruebas de frontend y la compilación Vite. Chrome verificó 16 combinaciones con 43 sesiones ficticias, ambas vistas, búsqueda antes de paginar, filtros, expansión por teclado y recuperación de un 503. Se conserva el límite de 500 registros recientes del endpoint actual. Pendiente verificar el despliegue.

---

## [Preparado] — Consulta de alumnos en Seguimiento de grupos — 2026-12-03

Se compactaron el contexto del grupo y los cuatro indicadores. La tabla conserva sus columnas y ofrece encabezado fijo dentro de su área de desplazamiento. En móvil se conservan las tarjetas y las acciones. Búsqueda, filtros y ordenamiento usan todos los alumnos del grupo, con el orden original como punto de partida. El denominador común se muestra en la cabecera. La exportación y las acciones conservan sus rutas y condiciones.

Pasaron cinco pruebas de frontend y la compilación. Chrome verificó un grupo simulado de 41 alumnos en tres resoluciones de escritorio y en móvil, a escalas equivalentes a 100 % y 125 %, en ambos temas. Se comprobaron los flujos de justificación, expediente y exportación, las vistas vacías, el periodo cerrado y la recuperación de un 503. Pendiente confirmar el despliegue.

---

## [Preparado] — Refinamientos visuales de Mis pendientes — 2026-12-03

Se compactan los espacios de las tarjetas sin ampliar el ancho máximo. «Sin registro» recupera el ámbar, «Puedo resolver ahora» se distingue en verde y los plazos incluyen un icono. Las fechas y programas se presentan con capitalización legible y las siglas se conservan. Los cambios se limitan a la presentación.

Pasaron seis pruebas y la compilación. Chrome verificó 28 combinaciones de tamaño, tema y escala equivalente a zoom de 80 % a 150 %, sin desbordamiento horizontal y con texto blanco legible en los botones verdes. Pendiente confirmar el despliegue en Railway.

---

## [Preparado] — Mejora visual de Mis pendientes — 2026-12-03

La bandeja docente usa un encabezado con ruta, tres indicadores compactos, filtros proporcionados y tarjetas agrupadas por jornada. Los horarios se ordenan cronológicamente. Los plazos visibles se presentan a partir del vencimiento informado por la API. Un error de consulta muestra un aviso y permite reintentar.

Pasaron seis pruebas de frontend y la compilación Vite. Chrome verificó filtros, apertura del diálogo de resolución por teclado, reintento ante un 503 y ausencia de desplazamiento horizontal en cuatro tamaños y ambos temas. Se conservan los flujos académicos y sus contratos. Pendiente verificar el despliegue en Railway.

---

## [Preparado] — Impresión PDF bajo CSP y contraste del botón — 2026-12-02

La CSP de Nginx permite marcos PDF con URL blob mediante `frame-src 'self' blob:`. Las demás directivas se conservan. Imprimir mantiene la vista previa y abre el visor directamente si el marco o la llamada de impresión fallan. El botón usa el estilo institucional con texto e icono blancos en ambos temas. Descargar sigue siendo una acción independiente.

Pasaron doce pruebas de Cobranza y la compilación. Con la CSP de Nginx y recibos sintéticos, Chrome y Edge abrieron la vista previa nativa y Firefox cargó el visor PDF. Se probaron A4 vigente y Carta cancelado, la descarga y el contraste en ambos temas. Pendiente verificar la cabecera y el paquete activos en Railway.

---

## [Preparado] — Impresión, descarga y estado en Detalle del pago — 2026-12-02

Imprimir abre una vista aislada y solicita la impresión del PDF, con un enlace al visor como alternativa. Descargar guarda el archivo directamente. Ambas acciones usan el formato seleccionado y el mismo generador. Los botones se agrupan y se adaptan al ancho disponible.

El detalle usa el estado actualizado de la API. Un pago cancelado muestra el indicador rojo «Pago cancelado» y «Importe original». Pasaron doce pruebas de Cobranza y la compilación Vite. Chrome verificó la vista, la descarga Carta y los temas institucional y oscuro en escritorio y móvil con datos ficticios. Pendiente verificar el despliegue y el diálogo nativo con una impresora.

---

## [Preparado] — Marca de agua en recibos cancelados — 2026-12-02

Los PDF triples A4 y Carta de pagos cancelados muestran «CANCELADO» en diagonal al 12 % en cada ejemplar. Se conservan el QR, el indicador superior y la leyenda inferior.

Pasaron cinco pruebas de Cobranza. El mismo código devuelve «Pago registrado» antes de cancelar y «Pago cancelado» después. A 300 ppp, las muestras a color y grises conservaron tres QR legibles y sin alteraciones por hoja. La comparación de píxeles de los recibos vigentes fue idéntica. Pendiente confirmar el despliegue y la impresión física.

---

## [Preparado] — Observaciones generales en el recibo de Cobranza — 2026-12-02

El pago admite una observación opcional de hasta 500 caracteres que se imprime y se conserva al reimprimir. La nota de transferencia mantiene su propósito original. Se conserva el diseño y el selector de papel de la versión estable.

Pasaron cinco pruebas de API, once de interfaz y la compilación Vite. Las muestras A4 y Carta con 500 caracteres conservaron una hoja y tres QR legibles. Se generó un respaldo cifrado fuera del repositorio, se restauró en PostgreSQL 18 aislado y se aplicó `e3f07cb39a61` en esa copia. Se conservaron el conteo y el total de los pagos históricos, y se verificó la escritura de la observación. La llave temporal fue revocada. Pendiente confirmar los despliegues y la migración de producción.

---

## [Preparado] — Selector de papel del recibo de Cobranza — 2026-12-02

El selector «Tamaño de papel» muestra A4 y Carta e indica que ambos generan tres ejemplares por hoja. A4 sigue como opción inicial en la confirmación y el historial. La API conserva las opciones anteriores para sus consumidores. La captura de observaciones generales sigue pendiente.

Pasaron las once pruebas de Cobranza, incluidas las comprobaciones del selector después del cobro y en el detalle del historial. La compilación Vite fue correcta.

---

## [Preparado] — Diseño del recibo triple de Cobranza — 2026-12-02

El cuerpo del recibo triple dejaba espacio libre a la derecha. El nuevo diseño aprovecha el ancho, integra los rótulos de Estudiante, Caja y Archivo en el pie de cada ejemplar y mejora la distinción del estado cancelado. A4 triple es el formato predeterminado y Carta triple queda disponible. Se conservan el folio, los QR, las guías de corte y el renglón para comentarios a mano.

Pasaron cuatro pruebas de API, once de interfaz y la compilación Vite. Cuatro muestras de reimpresión A4 y Carta con textos largos, incluidas las canceladas, generaron una página por hoja y doce QR legibles a 300 ppp. Pendientes la prueba física y la captura y persistencia digital de observaciones, que requieren verificar un respaldo recuperable antes de aplicar la migración.

---

## [Preparado] — Espacio para comentarios en el recibo de Cobranza — 2026-12-02

El recibo carecía de espacio para anotaciones a mano. Todos los formatos de PDF incluyen un renglón de «Comentarios» encima del pie de cada ejemplar. El formato triple conserva los tres ejemplares en una sola hoja A4.

Pasaron las cuatro pruebas de API de Cobranza. Se comprobó el número de espacios en los cinco formatos y se revisaron visualmente los PDF triples de un pago registrado y uno cancelado. Pendientes la publicación y la prueba física en Caja.

---

## [Preparado] — Tres recibos por hoja en Cobranza — 2026-12-02

El formato vertical admitía hasta dos ejemplares por hoja y el encabezado decía «Recibo interno de pago». Cobranza abre por defecto un PDF A4 vertical con tres ejemplares del mismo folio para Estudiante, Caja y Archivo, con dos guías de corte. El título ahora dice «Recibo de pago» en todos los formatos. Los formatos anteriores siguen disponibles en el selector.

Pasaron cuatro pruebas de API, once del frontend y la compilación de Vite. Se verificó la página única y se revisaron los PDF de un pago normal y uno cancelado con datos largos. Cambio preparado localmente. Pendientes la publicación y una prueba física en la impresora de Caja.

---

## [Preparado] — Calidad de datos en Reportes de laboratorio — 2026-12-01

El reporte general mezclaba duraciones reales y estimadas y comparaba periodos parciales con periodos completos. Ahora separa horas reales, estimadas e incompletas y señala duraciones no positivas o mayores de 24 horas. Se usan cortes en hora de Ciudad de México, ventanas comparables, asistencias distintas por sesión y matrícula y alcance explícito de laboratorio. El comparativo reconoce el periodo global. El Excel de siete hojas identifica las sesiones, conserva las anomalías para revisión, documenta el corte y distingue el inventario vigente de la actividad del periodo.

Pasaron 22 pruebas de API, una de interfaz y la compilación Vite. El mensual se comprobó en Chrome con datos ficticios en ambos temas a 1366 y 390 px. Preparado para publicar, sin migración. Pendiente identificar el registro institucional de 57.4 horas y evaluar ocupación real e inventario histórico.

---

## [Preparado] — Bloques semanales y periodo global en Horarios — 2026-12-01

La cuadrícula repetía los turnos que cruzaban el inicio de un tramo de otra plantilla. Ahora cada turno ocupa un solo bloque entre sus horas reales, con recesos por día y selección individual. Los indicadores mantienen el conteo y añaden una barra de ocupación. Horarios consulta el periodo global, ofrece solo consulta para periodos históricos o cerrados y permite preparar turnos según los permisos existentes.

Pasaron 19 pruebas de interfaz, 22 de API y la compilación Vite. Chrome verificó la apertura por teclado y la cuadrícula en ambos temas a 1366 × 768, 1920 × 1080 y 390 × 844 con datos ficticios. Preparado localmente, sin migración ni despliegue. Pendiente validar con datos institucionales y confirmar agrupaciones de reservaciones cuando la consulta exponga una identidad común.

---

## [Preparado] — Horarios de laboratorio más claros — 2026-12-01

La cuadrícula no distinguía con claridad la disponibilidad y los huecos sin turno. Ahora identifica cuatro estados con texto, iconos y superficies, conserva el receso y fija los encabezados durante el desplazamiento. El resumen muestra la ocupación sobre turnos disponibles y reservados. El diálogo de edición muestra el contexto semanal y confirma antes de eliminar. La API conserva el alcance de escritura por laboratorio y bloquea cambios sobre turnos con reservaciones activas.

Pasaron 17 pruebas de interfaz, 22 de API y la compilación Vite. La cuadrícula y el diálogo se comprobaron en Chrome al 100 % en 1366 × 768, 1920 × 1080 y 390 × 844, en ambos temas. El acceso a Reservaciones conserva laboratorio y periodo. Pendiente evaluar la asignación directa a otro docente desde un turno. Preparado localmente, sin migración ni despliegue.

---

## [Preparado] — Panel del administrador de laboratorio — 2026-12-01

El panel de cómputo concentraba seis indicadores, repetía accesos y destacaba todas las reservaciones de hoy. Se organizó en cuatro indicadores, estado de sesión con métricas del día, agenda con una sola próxima reservación destacada, disponibilidad de equipos, acciones rápidas y actividad semanal compacta. Se conservan los accesos sin equivalente en el menú lateral y la actualización cada 30 segundos.

Pasaron 18 pruebas de interfaz y la compilación Vite. Se comprobó en Chrome con datos ficticios a 1366 × 768, 1920 × 1080 y 390 × 844, en ambos temas y con y sin sesión activa. El cambio no requiere migración. Preparado para publicar en Railway.

---

## [Preparado] — Cobranza sin modo piloto de caja — 2026-12-01

Con Control de caja deshabilitado, Registrar pago abre directamente el formulario y permite cobrar sin abrir turno. El aviso de modo piloto y los accesos a caja se retiran de Cobranza y del inicio administrativo. La configuración existente `COBRANZA_REQUIERE_TURNO` permite reactivar el flujo. La ejecución de devoluciones de efectivo sigue requiriendo un turno abierto.

Pasaron 16 pruebas de interfaz, 4 de API y la compilación Vite. Cambio preparado localmente, sin migración. Pendiente de publicación.

---

## [Preparado] — Refinamiento final del historial de Cobranza — 2026-12-01

El modo oscuro mostraba bordes secundarios demasiado intensos y usaba azul en la navegación activa y el contenedor del logotipo. Se suavizaron los bordes con foco visible y se aplicó el verde institucional en ambos temas. El historial presenta los métodos de pago con icono y texto, aclara el alcance de los indicadores y muestra la acción de limpieza al aplicar filtros. La tabla vuelve al inicio al cambiar de página y mantiene legibles folios e importes.

Pasaron 12 pruebas de interfaz, 4 de API y la compilación Vite. Chrome comprobó 103 recibos ficticios en 1366 × 768 y 1920 × 1080, en ambos temas y con 10, 25 y 50 recibos por página. Preparado localmente y pendiente de publicación.

---

## [Preparado] — Jerarquía visual del historial de Cobranza — 2026-12-01

Las tarjetas y los filtros desplazaban los primeros recibos. El historial agrupa las cifras en cuatro tarjetas responsivas, destaca los ingresos, amplía el buscador y mantiene fijo el encabezado dentro de la tabla desplazable. El acceso Solo cancelados usa el filtro de estado existente. El cambio se limita a la presentación.

Pasaron 12 pruebas de interfaz y la compilación Vite. Se comprobó en Chrome con recibos ficticios el diseño claro y oscuro a 390, 768, 1366 y 1920 px, el encabezado fijo y la apertura del menú en escritorio. Preparado localmente. Pendiente de publicación.

---

## [Preparado] — Historial de Cobranza compacto — 2026-11-30

El historial agrupaba todos los filtros y el selector de acciones ocupaba demasiado espacio. Ahora muestra los filtros principales, permite abrir los avanzados, cuenta las operaciones encontradas y ofrece un menú compacto por recibo. La consulta ordena por fecha descendente, pagina en bloques de 10, 25 o 50 y calcula los indicadores sobre todos los resultados del filtro. Los movimientos físicos se consultan en Control de caja.

Pasaron 4 pruebas de API, 12 de interfaz y la compilación Vite. Este cambio no requiere una migración propia. Preparado para publicar en la rama de Railway. Pendiente comprobar el despliegue y revisar el historial con cuentas autorizadas en ambos temas. Reportes queda como propuesta para aprovechar la consulta y los permisos de Finanzas, agrupando ingresos y devoluciones por sus respectivas fechas.

---

## [Preparado] — Resolución financiera de recibos cancelados — 2026-11-30

El seguimiento mostraba una devolución pendiente antes de determinar el tratamiento del dinero. El detalle ahora muestra por separado el estado del recibo, el saldo por resolver y los eventos de auditoría. Con justificación y autorización de otra persona, Finanzas puede rectificar la recepción, autorizar una devolución total o parcial o reaplicar saldo a un recibo corregido vinculado. Los movimientos se reflejan al ejecutarse y los cortes cerrados conservan sus importes.

Pasaron 4 pruebas de API, 12 de interfaz y la compilación Vite. La migración se verificó con una fila histórica en SQLite y se comprobó el SQL generado para PostgreSQL. Pendiente validar con cuentas departamentales en un entorno de prueba. Cambio preparado localmente y pendiente de publicación y migración en producción.

---

## [Preparado] — Resumen diario de Cobranza en el panel de inicio — 2026-11-30

El panel resume ingresos vigentes, operaciones e importes y conteos por método de pago, respetando el alcance real del historial. Muestra hasta tres operaciones recientes y enlaza al listado completo con el día y departamento seleccionados. Las cancelaciones pendientes resaltan únicamente cuando hay solicitudes por atender.

Pasaron 15 pruebas de interfaz, 4 de API y la compilación Vite. Sin migración. Pendiente confirmar despliegue y revisar el panel con cuentas autorizadas.

---

## [Preparado] — Mostrar y validar el PIN mientras se captura — 2026-11-30

Al configurar el PIN de cancelación, la persona responsable puede mostrar u ocultar el PIN y su confirmación. El formulario indica en tiempo real si faltan dígitos, si se excede el máximo, si hay caracteres inválidos y si los campos coinciden. La contraseña de acceso se verifica al guardar, después de validar el formato del PIN.

Pasaron 10 pruebas de interfaz de Cobranza. Sin migración. Preparado localmente, pendiente publicar.

---

## [Preparado] — Confirmación al configurar el PIN de cancelación — 2026-11-30

El formulario borraba los campos y mostraba un aviso genérico cuando faltaba un dato o los PIN no coincidían. Ahora identifica el campo que requiere atención. Si el servidor rechaza la contraseña de SIGA, el motivo aparece dentro del panel. El panel se cierra y muestra la confirmación cuando el servidor confirma el guardado.

Pasaron 10 pruebas de interfaz de Cobranza. Cambio preparado localmente, sin migración. Pendiente publicar y revisar el flujo en el navegador de caja.

---

## [Preparado] — PIN personal de cancelaciones en caja — 2026-11-30

La persona responsable de Finanzas puede configurar o cambiar, desde su sesión y con su contraseña de SIGA, un PIN personal de 8 a 16 dígitos. En caja se utiliza ese PIN para resolver la solicitud pendiente, con límite de intentos y sin pedir de nuevo correo ni justificación. Se conserva la justificación original y la bitácora distingue a quien solicitó de quien autorizó. El PIN anterior se invalida al cambiarlo o reasignar la responsabilidad. La revisión desde la bandeja y las devoluciones siguen operando por separado.

Pasaron 14 pruebas de interfaz, 4 de API y la compilación Vite. Se verificó la migración aditiva 7b642eb3d9af en SQLite y el SQL para PostgreSQL. Pendiente confirmar despliegue y configurar el PIN desde la cuenta responsable.

---

## [Preparado] — Autorización presencial de cancelaciones en caja — 2026-11-30

Una cancelación pendiente puede autorizarse en presencia de la persona responsable de Finanzas desde la pantalla de quien la solicitó. SIGA verifica la contraseña personal y el permiso vigente de la persona responsable, conserva la sesión de caja y registra al solicitante y a quien autorizó con fecha y justificación. Se aplica el límite de intentos y la contraseña se borra del formulario al enviar. La cancelación y la devolución siguen siendo operaciones separadas.

Pasaron 14 pruebas de interfaz, 4 de API y la compilación Vite. Sin migraciones. Pendiente confirmar despliegue y probar con cuentas autorizadas de caja y Finanzas.

---

## [Preparado] — Aviso de revisión de solicitudes propias — 2026-11-30

El historial ofrecía autorizar una solicitud propia aunque el servidor rechazaba esa acción. El historial abre el detalle de cancelación y el botón de autorización aparece allí cuando el servidor confirma que la persona puede resolverla. La persona solicitante ve un aviso explícito.

Pasaron 9 pruebas de interfaz y 4 de API. Preparado localmente, sin despliegue. Pendiente publicar y comprobar el aviso en producción.

---

## [Preparado] — Bandeja y revisión de cancelaciones de Cobranza — 2026-11-30

Las solicitudes muestran el estudiante, folio, concepto, importe y método. Se ampliaron los motivos y ahora se exige una respuesta explícita sobre la recepción del dinero, con advertencias según el método y la respuesta. Las exenciones quedan fuera de esa pregunta. La bandeja muestra solicitudes pendientes, autorizadas y rechazadas. El solicitante ve las suyas y las personas autorizadas pueden revisar las del departamento. El panel administrativo muestra el número pendiente a quienes pueden autorizar. La resolución exige justificación y una persona distinta de la solicitante.

La solicitud pendiente o rechazada conserva el ingreso. La autorización conserva el folio, deja el recibo marcado como cancelado y guarda el motivo, solicitante y autorizador. Finanzas puede resolver la devolución por un importe total, parcial o cero. El registro de una devolución sigue siendo independiente y auditado. La devolución en efectivo afecta solo el turno abierto que la registra y la bancaria queda fuera del arqueo. Se conserva la vinculación de un nuevo recibo corregido. El saldo retenido requiere tratamiento de Finanzas para su aplicación a otro recibo.

Pasaron 14 pruebas de interfaz, 4 de API y la compilación Vite. Se ejercitaron permisos, recepción obligatoria, rechazo, exenciones, devoluciones parciales y conservación de cortes. Sin migraciones. Preparado localmente. Pendiente revisar con cuentas autorizadas en un entorno de pruebas antes de publicar.

---

## [Preparado] — Historial por concepto y solicitud de cancelación — 2026-11-30

El historial combina el filtro de concepto con el método y los demás criterios. Incluye conceptos inactivos con recibos visibles y conserva las operaciones canceladas. Los indicadores distinguen ingresos y descuentos vigentes, cancelaciones, importe cancelado y devoluciones pendientes. El menú de cada fila ofrece una sola opción para abrir el PDF.

La solicitud muestra folio, concepto, importe, motivo y justificación. Otra persona autorizada aprueba la cancelación y cualquier devolución se registra por separado. Una declaración de efectivo no recibido queda auditada como incidencia y no genera una salida de caja. El folio original se conserva y la operación corregida sigue disponible después de autorizar.

Pasaron 10 pruebas de interfaz, 4 de API y la compilación Vite. Sin migraciones. Pendiente confirmar el despliegue y revisar el flujo con cuentas autorizadas.

---

## [Preparado] — Confirmación del cobro y siguiente pago — 2026-11-30

Después de registrar o recuperar un cobro, el recibo ocupaba una sección debajo del formulario vacío. Cobranza muestra una confirmación independiente con el folio, el importe y las opciones de imprimir, descargar el PDF, registrar otro pago e ir al historial filtrado por ese folio. El siguiente cobro comienza con el formulario limpio y el foco en la búsqueda del estudiante.

Pasaron 10 pruebas de interfaz y la compilación Vite. Sin migraciones. Pendiente confirmar despliegue y revisar con una sesión de caja autorizada.

---

## [Preparado] — Transferencias bancarias en Cobranza — 2026-11-30

Cobranza solo admitía cobros nuevos en efectivo. El paso Pago permite registrar transferencias previamente verificadas por el operador, con referencia bancaria, importe exacto después de descuentos y observaciones opcionales. La migración aditiva d461cba39f20 conserva los datos anteriores y crea un índice único para las referencias normalizadas. Los comprobantes de servicios cubiertos conservan el total de cero y no capturan un método de pago.

Control de caja separa efectivo, transferencias, descuentos, servicios cubiertos e ingresos. Una transferencia se asocia al turno propio si existe y no modifica el efectivo esperado. El historial se puede filtrar por método y presenta sus importes por separado. El recibo incluye importe y referencia de la transferencia. Las devoluciones bancarias se registran como eventos auditados después de la cancelación autorizada y quedan fuera del arqueo.

Pasaron 10 pruebas de interfaz, 4 de API y la compilación Vite. Se comprobó la concurrencia de dos registros con la misma referencia, la conservación de cortes y la migración sobre datos simulados en SQLite. Se verificó el SQL de PostgreSQL y se revisó el formulario en claro y oscuro en escritorio y móvil. Preparado localmente. Pendiente validar con Finanzas el registro sin turno y ejecutar la migración en PostgreSQL de pruebas antes de publicar.

---

## [Preparado] — Refinamiento del cobro y cancelaciones auditadas — 2026-11-30

El registro de pago compacta la ficha del estudiante y presenta las becas junto a la tarifa, con resumen fijo durante el desplazamiento en escritorio. El folio deja de ser obligatorio y se conserva en el historial cuando existe. El descuento especial exige autorización y porcentaje. Las observaciones son desplegables y los campos pendientes tienen mensajes en español.

El historial incorpora acciones por operación. Las cancelaciones requieren motivo, justificación y autorización de una segunda persona con permiso. Los datos y el folio originales se conservan. Una corrección genera un pago vinculado. Los permisos de consulta departamental, solicitud, autorización y devolución son explícitos. Una devolución real requiere el turno abierto del usuario y solo ajusta el efectivo esperado de ese turno. Si se registra en otro turno se identifica como regularización. Los cortes cerrados conservan sus cifras.

Pasaron 13 pruebas de interfaz, 4 de API y la compilación Vite. Se revisó el formulario en claro y oscuro a 1366 × 768, 1920 × 1080 y 390 × 844 con datos simulados. La migración a903df715c42 conservó un pago anterior en SQLite y se verificó el SQL de PostgreSQL. Pendiente aplicar y validar en PostgreSQL de pruebas y revisar con cuentas autorizadas. Preparado localmente.

---

## [Preparado] — Aplicación y consulta de becas en Cobranza — 2026-11-30

El selector podía quedar oculto cuando la cuenta carecía de permiso, no había beneficios vigentes o fallaba la consulta. Reinscripción muestra el estado del catálogo y permite revisar tarifa, descuento y total antes de pagar. El folio sigue siendo obligatorio y las observaciones son opcionales. Las exenciones emiten su comprobante sin captura de efectivo.

El historial muestra el beneficio, porcentaje e importe descontado por operación y los indicadores de total cobrado, descuentos, operaciones y exenciones para los filtros activos. Pasaron ocho pruebas de interfaz, tres de API y la compilación Vite. Sin migraciones. Pendiente confirmar producción y revisar con una sesión de caja autorizada.

---

## [Preparado] — Beneficios documentados de reinscripción — 2026-11-30

Cobranza permite que el cajero autorizado aplique manualmente una beca del tabulador o capture un porcentaje especial respaldado por una autorización. SIGA conserva tarifa, descuento, total y referencia y limita cada estudiante a un beneficio por cuatrimestre. Las exenciones emiten comprobante y aportan cero al efectivo. La migración ef39c7b24d10 conserva los cobros anteriores.

Validación local con pruebas de API, pruebas de interfaz, compilación Vite y migración sobre SQLite. Pendiente validar con Finanzas antes de publicar en producción y habilitar la carga de respaldos cuando proceda. La fase manual conserva el folio documental.

---

## [Preparado] — Cierre autenticado de sesiones — 2026-11-30

Al salir, la limpieza local podía quitar el token antes de que el interceptor de Axios autenticara la solicitud de cierre. El cierre ahora envía el token capturado y mantiene la petición al navegar. Las respuestas atrasadas se descartan para el contador y un 401 de un acceso anterior no borra la sesión nueva. Los textos de la barra distinguen inicios de sesión independientes.

Pasaron 11 pruebas de interfaz y la compilación Vite. Sin migraciones. Pendientes publicación y validación en una sesión real.

---

## [Preparado] — Elección explícita en el piloto de Cobranza — 2026-11-30

Registrar pago muestra primero el estado de la caja. En piloto, una caja libre permite abrir turno o elegir explícitamente Continuar sin turno antes de mostrar el formulario. Si aparece un turno, la caja se ocupa o falla la consulta, se reinicia la elección. El resumen de efectivo y el indicador de turno usan menos altura.

Pasaron 13 pruebas de interfaz, dos de API y compilación Vite. Sin migraciones. Pendientes confirmación del despliegue y validación visual con Finanzas.

---

## [Preparado] — Estados operativos y apertura de caja — 2026-11-30

Registrar pago distingue caja disponible, turno propio, caja ocupada y último turno finalizado. La apertura usa un diálogo compacto desde el registro o Control de caja. Se consulta el último corte propio y el estado se actualiza cada 15 segundos con la pestaña visible y al volver a enfocarla. El servidor bloquea cobros nuevos si otra persona ocupa la caja, también en piloto. Cuando la caja está disponible, el piloto permite cobrar sin turno hasta que Finanzas apruebe el requisito. El arqueo conserva el turno y el saldo al comenzar el conteo y pide recontar si cambian.

Pasaron 13 pruebas de interfaz, dos de API y compilación Vite. Sin migraciones. Pendientes confirmación del despliegue y jornada piloto con Finanzas.

---

## [Preparado] — Control de caja en Cobranza — 2026-11-30

Cobranza incorpora una caja principal por departamento financiero, apertura con fondo, vínculo automático del recibo al turno propio, consulta de movimientos, arqueo por importe o denominaciones y corte con observación si hay diferencia. El historial conserva recibos sin turno. Los operadores ven sus cortes y Finanzas puede consultarlos por departamento. El cierre y el cobro usan el mismo bloqueo en PostgreSQL. Mi espacio de trabajo muestra el turno propio.

Modo piloto. COBRANZA_REQUIERE_TURNO permite exigir el turno después de la prueba operativa y queda desactivado por defecto. La migración aditiva f5a142cb701e se verificó con datos simulados en SQLite y generación de SQL para PostgreSQL. La cadena completa desde cero en SQLite se detiene en una migración histórica de fichas ajena a Caja. Pasaron 12 pruebas de interfaz, dos de API y compilación Vite. Pendientes despliegue y jornada piloto con Finanzas.

---

## [Preparado] — Listado y asistente de Comunicados — 2026-11-30

El listado usa tarjetas compactas, búsqueda institucional, fechas dd/mm/aaaa y filtros de vigencia calculados antes de paginar. Ver lecturas permanece visible y las acciones secundarias y respaldos pasan a menús. El asistente conserva los cuatro pasos, vuelve explícita la selección de audiencia y corrige el conteo de docentes para Tutoría. Organiza las opciones y muestra una vista previa que comparte el estilo del contenido con la vista de lectura.

Cinco pruebas de interfaz, cuatro pruebas dirigidas de API y compilación Vite aprobadas. Sin migraciones. Pendientes confirmación del despliegue y revisión visual con una sesión real.

---

## [Preparado] — Composición de Mi espacio de trabajo — 2026-11-30

El inicio administrativo aprovecha hasta 1440 px, compacta el encabezado y presenta el resumen de Cobranza antes de las herramientas. La acción principal ocupa el ancho de la cuadrícula. Comunicación y Recursos internos usan filas con divisores y los accesos reutilizan iconos de SIGA.

Ocho pruebas de interfaz y compilación Vite aprobadas. Pendientes publicación y revisión visual responsiva.

---

## [Preparado] — Accesos de Departamentos — 2026-11-30

El menú y la ruta directa de Departamentos usan las mismas reglas. La ficha ofrece Gestionar permisos al responsable del área activa y a Super Admin. Servicios Escolares y Materias conservan sus accesos autorizados. El modal distingue un rechazo de acceso de una lista vacía. La adscripción sigue visible en el inicio administrativo.

Validación de perfiles, pruebas de interfaz y compilación Vite. Sin migraciones. Pendiente confirmar publicación y revisar con una sesión real.

---

## [Preparado] — Mi espacio de trabajo administrativo — 2026-11-30

El inicio administrativo prioriza herramientas autorizadas y comparte los accesos del menú lateral. La actividad diaria reutiliza el alcance del historial de Cobranza, individual para operadores y departamental para responsables. El panel enlaza al historial, al tabulador y a las tareas de inventario según los permisos vigentes. Comunicados y espacios conservan sus accesos propios.

La matriz explica los permisos por función, confirma la concesión de Cobranza y registra asignaciones y retiros en la bitácora. Validación dirigida de interfaz y API y compilación Vite. Sin migraciones. Pendientes verificar publicación y revisión visual con cuentas reales.

---
## [Preparado] — Presentación de datos de Cobranza — 2026-11-29

El historial mostraba nombres tal como estaban almacenados y el calendario nativo dependía del idioma del navegador. Cobranza comparte reglas de presentación para nombres, programas, importes y fechas. El historial distingue la matrícula, valida fechas dd/mm/aaaa y permite limpiar los filtros. El paso actual usa texto blanco, se compacta el resumen inicial del efectivo y MXN queda en segundo plano en el recibo.

Siete pruebas de interfaz aprobadas, compilación Vite y comprobaciones de capitalización, hora de México y año bisiesto. Sin cambios de base de datos. Pendientes publicación y revisión visual con sesión de Finanzas.

---

## [487e8dc] — Controles compartidos de Cobranza — 2026-11-29

La búsqueda muestra coincidencias priorizadas por matrícula y nombre, sin distinguir acentos. Incluye navegación con teclado y resaltado. La terminal distingue el paso actual, destaca el cambio y muestra un aviso ante efectivo atípico. El historial filtra también por periodo escolar, incluidos sus indicadores, y el detalle destaca folio, importe y estado con acceso a descarga e impresión. El tabulador reutiliza estilos de estado y ajusta los iconos.

Aprobadas las pruebas de API y de interfaz y la compilación Vite. Sin migraciones. Publicado el 29 de noviembre de 2026. Railway confirmó ambos servicios y se verificó el JavaScript público. Pendiente revisar visualmente con sesión de Finanzas.

---

## [Preparado] — Refinamiento visual de Cobranza — 2026-11-29

La terminal separa al estudiante del servicio, guía los pasos de registro y mantiene el espacio para cambio o faltante. Historial agrega filtros rápidos, indicadores del conjunto filtrado y detalle lateral. El tabulador identifica claves y áreas pendientes y muestra vigencias reales en un panel lateral.

Aprobadas las pruebas de interfaz y API y la compilación Vite. Sin migraciones. Pendiente confirmar Railway y la revisión con sesión de caja. Control de caja sigue como etapa posterior.

---

## [Preparado] — Tabulador institucional y terminal de efectivo — 2026-11-29

El tabulador incorpora búsqueda y filtros, alta de conceptos con clave única y tarifas con vigencia. Los cambios se registran como nuevas tarifas y el servidor comprueba la vigente al cobrar. Los conceptos previos conservan su tarifa inicial, sin inventar vigencias históricas. La terminal muestra datos académicos disponibles, área responsable y atajos de efectivo. El historial desplaza la vista al recibo seleccionado.

Aprobadas las pruebas de Cobranza y Verificación, compilación Vite y migración reversible ed531af69c04 en SQLite. Pendiente confirmar Railway y revisar el flujo con sesión de Finanzas. Control de caja corresponde a la siguiente etapa.

---

## [Preparado] — Cobranza en efectivo y recuperación de operaciones — 2026-11-29

La terminal separa alumno y concepto del resumen de efectivo, calcula el cambio y conserva la operación durante una recarga de la pestaña. El servidor permite recuperar el folio al cajero que lo registró y limita los cobros nuevos a efectivo. El historial filtra por folio, alumno, matrícula y fechas. El tabulador distingue el área que presta el servicio y conserva su nombre en los nuevos pagos.

Aprobadas la compilación Vite, las pruebas de interfaz y API y la migración aditiva reversible da27b38fd651 en SQLite. Pendiente verificar Railway y revisar con sesión de caja. Apertura, arqueo, corte y cancelaciones quedan para las siguientes etapas.

---

## [Preparado] — Formatos de impresión y verificación móvil — 2026-11-29

Cobranza conserva A4 horizontal y agrega media carta, A4 vertical individual y A4 vertical con original y copia. El recibo compacta el membrete y alinea los datos, QR y firma. La verificación pública conserva el código y presenta el importe, la fecha y hora de México, la forma de pago y los estados de consulta.

Aprobadas la compilación, las pruebas HTTP y de interfaz, y las revisiones de los cuatro PDF con decodificación del QR. Pendiente confirmar el despliegue, la impresión física y el escaneo de un QR previamente emitido en producción. Leyenda fiscal y cancelaciones quedan pendientes.

---

## [Preparado] — Verificación QR de recibos — 2026-11-29

El recibo usaba un nombre de departamento fijo y carecía de verificación pública. El membrete usa el departamento de la operación. Al descargar se emite un código persistente por recibo, incluidos pagos anteriores. La pantalla pública devuelve únicamente folio, fecha, concepto, total y estado.

Prueba HTTP, compilación Vite, migración reversible en SQLite y decodificación del QR rasterizado aprobadas. Pendiente verificar el despliegue y escanear un recibo con sesión de caja en producción.

---

## [Preparado] — Recibo A4 horizontal de Cobranza — 2026-11-29

El PDF de media carta quedaba reducido en papel A4. El recibo se genera directamente en A4 horizontal, con tipografía mayor y franjas dentro de los márgenes de impresión.

Se verificaron las dimensiones del PDF, la descarga autorizada y el render de un pago normal y uno con textos extensos. Pendiente confirmar el despliegue y la impresión física.

---

## [Preparado] — Recibo horizontal de Cobranza — 2026-11-29

El recibo vertical se reorganizó en media carta horizontal con la paleta y el membrete institucionales, folio visible, tabla del servicio, total numérico y en letra, datos de pago y firma. La reimpresión usa los datos almacenados.

Prueba HTTP de descarga y permisos aprobada. Se renderizaron ejemplos ficticios de efectivo, transferencia y tarjeta con importes altos y textos extensos. Pendiente verificar el despliegue y descargar con una sesión de caja. QR, descuentos, cancelaciones, varios conceptos y datos académicos históricos requieren soporte adicional.

---

## [Preparado] — Recibo institucional de Cobranza — 2026-11-27

La impresión mostraba el encabezado y la dirección del navegador. SIGA genera un PDF de media carta con membrete UTECAN y datos del pago original desde el cobro o el historial. La descarga respeta el alcance del historial y conserva el folio.

Compilación Vite, prueba HTTP de descarga y permisos y revisión visual de ejemplos en efectivo y transferencia aprobadas. Pendiente confirmar publicación y descarga con sesión de caja en producción.

---

## [Preparado] — Coincidencias inmediatas en Cobranza — 2026-11-27

La búsqueda ocultaba resultados en un desplegable después de pulsar Buscar. Caja muestra coincidencias debajo del campo tras una pausa breve, descarta respuestas atrasadas y confirma el alumno escogido antes del cobro.

Prueba de búsqueda y selección en Jest y compilación Vite aprobadas. Pendiente verificar el despliegue y la vista autenticada.

---

## [Preparado] — Búsqueda de alumnos en Cobranza — 2026-11-27

La búsqueda exigía matrícula exacta. Caja puede buscar por matrícula, nombre o apellidos, incluso con varias palabras. Los resultados muestran nombre, matrícula y periodo y requieren selección explícita al buscar por nombre.

Aprobadas la prueba HTTP de Cobranza con datos ficticios y la compilación de Vite. Pendiente confirmar despliegue y revisar con sesión de caja.

---

## [Preparado] — Cobranza interna de Finanzas — 2026-11-27

Finanzas carecía de un flujo de caja para servicios. El responsable o Super Admin puede asignar Cobranza a personal administrativo del departamento y editar el tabulador. Caja consulta por matrícula, aplica la tarifa, calcula el cambio y emite recibos internos con folio e historial. Los pagos guardan el importe y concepto del momento. La migración f19b4d820c35 crea el tabulador y los pagos.

Aprobadas 215 pruebas del frontend, compilación de Vite, prueba HTTP del flujo con datos ficticios y subida y reversión de la migración en SQLite. Pendiente la prueba visual con ambos perfiles, la publicación y las funciones posteriores de descuentos, cortes, cancelaciones e integración bancaria.

---

## [Preparado] — Contraste del botón Permisos — 2026-11-27

El texto y el icono de Permisos quedaban blancos sobre fondo claro por la regla global de botones verdes. El botón usa el acento del tema y conserva el contraste al pasar el cursor.

Compilación Vite y colores calculados en Chrome verificados en ambos temas. Pendiente confirmar el despliegue y revisar con sesión administrativa.

---

## [Preparado] — Regla de color en accesos de Departamentos — 2026-11-27

La regla global de botones verdes forzaba blanco incluso sobre fondos translúcidos y anulaba el ajuste anterior. Las tarjetas de función conservan el verde suave con un fondo que queda fuera de esa regla.

Compilación Vite y colores calculados en Chrome con el CSS compilado verificados en ambos temas. Pendiente confirmar Railway y revisar la vista con sesión administrativa.

---

## [c4aa808] — Contraste de funciones de Departamentos — 2026-11-27

En tema claro, el texto blanco de los accesos a funciones se perdía sobre el fondo verde claro. El título, la descripción y la flecha usan los colores del tema activo en todas las tarjetas.

Aprobadas 215 pruebas del frontend y compilación de Vite. Railway confirmó ambos servicios y el JavaScript público contiene la corrección. Pendiente la revisión visual con sesión administrativa.

---

## [09f6c92] — Contraste y botones de Mis pendientes — 2026-11-27

El acceso al historial tenía poco peso visual y los botones de regreso tenían menor altura. Los tres controles comparten forma de píldora, altura mínima de 44 px y foco visible. El acceso al historial usa el color principal de texto del tema y un verde más marcado al pasar el cursor.

Aprobadas las 5 pruebas de Mis pendientes y compilación de Vite. Publicado el 27 de noviembre de 2026. Railway confirmó ambos servicios y se verificaron los estilos en el JavaScript público. Pendiente la revisión visual con sesión docente.

---

## [bf2f36b] — Estado al día e historial docente — 2026-11-27

Mis pendientes repetía los contadores en cero y mostraba filtros sin sesiones activas. El estado al día muestra una superficie verde suave con un acceso al historial. Revisiones resueltas tiene título propio, búsqueda, resultados paginados y acceso al detalle de cada solicitud.

Aprobadas 215 pruebas del frontend y compilación de Vite. Publicado el 27 de noviembre de 2026. Railway confirmó ambos servicios y se verificaron los textos en el JavaScript público. Pendiente la revisión con sesión docente.

---

## [bae23be] — Confirmación y salida de revisiones resueltas — 2026-11-27

El panel de División seguía abierto tras guardar y Mis pendientes seleccionaba las revisiones resueltas al quedar en cero. Guardar cierra el panel, confirma la decisión en la bandeja y conserva los filtros. Las autorizaciones vigentes se consultan en el detalle. Mis pendientes muestra Estás al día al quedar sin sesiones y permite abrir el historial paginado de forma explícita.

Aprobadas 215 pruebas del frontend y compilación de Vite. Railway confirmó ambos servicios el 27 de noviembre de 2026 y se verificaron los textos en el JavaScript público. Pendiente la revisión autenticada.

---

## [c093b25] — Decisiones de regularización y detalle de sesión — 2026-11-27

El panel repetía el estado y exigía texto incluso para autorizar captura. El encabezado muestra el estado actual y la sesión con fecha y horario. La primera aportación conserva autor y fecha sin repetir su estado. Autorizar admite una observación opcional y registra un motivo de auditoría cuando queda vacía. Pedir información requiere una indicación. Las decisiones que concluyen el caso admiten motivos rápidos o una explicación propia.

Aprobadas 213 pruebas del frontend, 14 de cierre y compilación de Vite. Publicado el 27 de noviembre de 2026. Railway confirmó ambos servicios. Se verificó HTTP 200 para sitio y API y los controles en el JavaScript público. Pendiente la revisión con sesión de División.

---

## [ad68d3c] — Ventanas extraordinarias y faltantes después de clase — 2026-11-27

Las clases del día aparecían antes de terminar y División solo podía autorizar fechas una por una. El cálculo omite los bloques del día cuyo horario aún no termina. Regularización permite elegir fechas de clase, inicio, fin, motivo y varios docentes, grupos o programas, o todo el cuatrimestre vigente. La vista previa muestra el alcance y se vuelve a validar antes de aplicar. La migración cb83a70de15f agrega el inicio programado y conserva las autorizaciones existentes.

Aprobadas 213 pruebas del frontend, 14 de cierre, compilación de Vite y migración reversible en SQLite. Publicado el 27 de noviembre de 2026. Railway confirmó ambos servicios y la aplicación de cb83a70de15f. Se verificó HTTP 200 en sitio y API y los controles en el JavaScript público. Pendiente la revisión autenticada.

---

## [44563b3] — Bandeja de Regularización y solicitudes estructuradas — 2026-11-27

Las solicitudes compartían el espacio del cierre y los motivos llegaban como texto corrido. Regularización tiene una pestaña propia con contador, búsqueda, filtros, 12 resultados por página y un panel de detalle. Mis pendientes muestra tarjetas y referencias. Las solicitudes nuevas guardan motivo, petición y observaciones por separado en el historial existente. Las solicitudes anteriores conservan su texto.

Aprobadas 213 pruebas del frontend, 12 de cierre y compilación de Vite. Publicado el 27 de noviembre de 2026. Railway confirmó ambos servicios. Se verificó HTTP 200 para sitio y API y los nuevos campos y filtros en el JavaScript público. Pendiente revisar con cuentas de División y Docente.

---

## [e49a335] — Aviso de siete días y motivo previo en regularización — 2026-11-26

Mis pendientes explica que pasaron los siete días de captura. Si vence una autorización y el docente solicita otra para la misma sesión, SIGA muestra la explicación que ya consta en el historial y pide solo la nueva petición, con aclaración opcional. División recibe el motivo previo junto con la petición. Si pidió información, el docente responde a lo solicitado.

Aprobadas 213 pruebas del frontend, 12 de cierre y compilación de Vite. Publicado el 26 de noviembre de 2026. Railway confirmó ambos servicios y se verificó HTTP 200 para sitio y API y los textos publicados. Pendiente la revisión autenticada.

---

## [eb173c5] — Acceso compacto y solicitud guiada en Mis pendientes — 2026-11-26

El formulario de revisión vencida se abría sobre la agenda docente. Mi Horario ahora conserva el resumen y el acceso a la vista dedicada, incluso con una sola sesión. La solicitud distingue lo ocurrido de lo que se pide a División y conserva ambos textos en el historial. El docente puede consultar las respuestas desde el detalle sin desplazar la agenda.

Aprobadas 212 pruebas del frontend y compilación de Vite. Publicado el 26 de noviembre de 2026. Railway confirmó ambos servicios. La ruta respondió HTTP 200 y el JavaScript público incluye el acceso, el formulario y el historial. Pendiente revisar con sesión docente y de División.

---

## [97b7765] — Solicitud y autorización de sesiones vencidas — 2026-11-26

El docente solo podía copiar los datos de una fecha vencida. En Mis pendientes puede solicitar revisión, responder a División y abrir una captura autorizada para esa fecha. En Cierre académico, División puede pedir información, autorizar de forma temporal, resolver que una sesión no correspondía o concluir conservando el faltante. La migración b82d74fe9513 conserva las decisiones, autor, fecha y motivos. Una resolución no crea asistencia.

Aprobadas 211 pruebas del frontend, 12 de cierre, compilación de Vite y migración reversible en SQLite. Publicado el 26 de noviembre de 2026. Railway confirmó ambos servicios y la aplicación de b82d74fe9513. Se verificó HTTP 200 en sitio y API y los nuevos controles en el JavaScript público. Pendiente revisar las vistas con sesión iniciada.

---

## [946725f] — Vista de pendientes y regularización docente — 2026-11-26

Una lista extensa podía desplazar la agenda y una fecha vencida carecía de siguiente paso. Mi Horario conserva hasta tres sesiones en el resumen y ofrece una vista paginada con búsqueda y filtros. Se priorizan las capturas habilitadas que vencen antes. Los botones abren el registro correspondiente y permiten volver al listado. Las fechas vencidas explican cómo consultar a División y permiten copiar sus datos.

Aprobadas 211 pruebas del frontend y compilación de Vite. Publicado el 26 de noviembre de 2026. Railway confirmó ambos servicios y se verificó HTTP 200 para la ruta y los controles de regularización en el JavaScript público. Pendiente revisar la vista con sesión docente iniciada.

---

## [b97026a] — Fechas pendientes en Mi Horario antes del precierre — 2026-11-26

División podía ver fechas sin registro durante el periodo activo y el docente solo veía el listado de cierre después del precierre. Mi Horario muestra Mis pendientes desde el periodo vigente con las mismas fechas, materia, grupo, programa y horario. La consulta se limita a las cargas propias, y conserva el plazo de captura y las etapas de confirmación.

Aprobadas 210 pruebas del frontend, 11 de cierre académico y compilación de Vite. Publicado el 26 de noviembre de 2026. Railway confirmó ambos servicios y se verificó HTTP 200 para sitio y API. Pendiente revisar con la cuenta docente del caso reportado.

---

## [f81dac8] — Jerarquía visual y confirmación de copia en el cierre — 2026-11-26

Los títulos largos desplazaban los indicadores y el aviso de copia podía quedar fuera de la vista. Los indicadores se muestran debajo del encabezado de cada materia. El programa educativo conserva su nombre oficial con peso regular. Los botones de copia por materia y por docente muestran «✓ Copiado» durante dos segundos tras una copia exitosa.

Aprobadas 210 pruebas del frontend y compilación de Vite. La regresión verifica la confirmación por botón, su duración y la copia manual cuando el portapapeles falla. Publicado el 26 de noviembre de 2026. Railway confirmó ambos servicios y el JavaScript público incluye «✓ Copiado». Pendiente la revisión visual con una cuenta de División.

---

## [abe234e] — Identificación de grupo y detalle mensual en el cierre — 2026-11-26

Los grupos de programas distintos podían verse con el mismo rótulo y las sesiones de un mes quedaban repartidas entre secciones. El reporte y el texto copiado incluyen el programa educativo y, cuando coincide el rótulo, referencias internas para distinguir las filas. El detalle mensual reúne sesiones sin registro, abiertas, en corrección y no impartidas. División puede copiar una materia o todo el docente, y consultar la regla de conteo junto al total.

Aprobadas 210 pruebas del frontend, 11 de cierre académico y compilación de Vite. Publicado el 26 de noviembre de 2026. Railway confirmó ambos servicios. Se verificó HTTP 200 para sitio y API y los nuevos controles en el JavaScript publicado. Pendiente revisar la pantalla con una cuenta de División.

---

## [1f97d8b] — Priorización de pendientes de cierre — 2026-11-26

El reporte superponía sesiones sin asistencia con clases abiertas y dificultaba priorizar docentes. Cada horario y fecha cuenta una vez, con prioridad para clases abiertas o en corrección. La vista ordena por sesiones por atender, permite filtrar reposiciones pendientes y copiar un resumen por docente con fechas, horarios y acciones. La confirmación del cierre tiene su propio porcentaje y la ruta visible identifica Cierre académico.

Aprobadas 209 pruebas del frontend y compilación de Vite. Publicado el 26 de noviembre de 2026. Railway confirmó ambos servicios. Se verificó HTTP 200 para sitio y API y los controles publicados. Pendiente revisar la vista autenticada de División.

---

## [cc41b4a] — Pendientes docentes y reporte por materia y grupo — 2026-11-26

División veía repetida la materia por cada horario y el docente tenía que desplegar cargas para localizar fechas. En Cierre académico, División ve una entrada por materia y grupo con sus horarios, avances de confirmación y fechas sin registro agrupadas por mes. Mi Horario reúne los pendientes de cierre por fecha, abre el flujo de captura disponible o el registro de la sesión y distingue el plazo vencido. Las clases no impartidas conservan su motivo y reposición en el detalle.

Aprobadas 208 pruebas del frontend, 18 del backend de cierre y calendario, y compilación de Vite. Publicado el 26 de noviembre de 2026. Railway confirmó ambos servicios. Se verificó HTTP 200 para sitio y API y las dos vistas en el JavaScript publicado. Pendiente revisar ambas vistas con sesión iniciada.

---

## [d154f06] — Clases no impartidas en el cierre académico — 2026-11-26

El reporte de División mostraba la fecha de una clase no impartida sin explicar su motivo o reposición. El resumen distingue asistencias, clases no impartidas y fechas sin registro. Al desplegarlo se muestra el motivo y el estado de reposición, con su fecha si existe. La columna de cierre indica si se espera la ventana, falta la confirmación del docente o venció el plazo. El detalle se conserva en los nuevos reportes finales.

Compilación de Vite, 207 pruebas del frontend y 11 de cierre académico aprobadas. Publicado el 26 de noviembre de 2026. Railway confirmó ambos servicios. Se verificó HTTP 200 para sitio y API y las etiquetas en el JavaScript publicado. Pendiente revisar la interfaz de División con sesión iniciada.

---

## [13f7935] — Calendario de fechas y cierre por docente — 2026-11-26

El reporte de cierre desplazaba el calendario debajo de una lista extensa. Calendario oficial abre en Calendario de fechas. Cierre académico agrupa las cargas por docente y permite buscar por docente, materia o grupo, y filtrar por resolución, faltantes o clases abiertas. Cada carga muestra su horario para distinguir bloques de una misma materia.

Compilación de Vite, 207 pruebas de frontend incluida la regresión de navegación y filtros, y prueba dirigida de cierre del backend aprobadas. Publicado el 26 de noviembre de 2026. Railway confirmó ambos servicios y se verificó HTTP 200 para sitio y API y las nuevas vistas en el JavaScript publicado. Pendiente la revisión autenticada con División.

---

## [e0a9e42] — Cierre administrativo y transición de cuatrimestre — 2026-11-26

### Problema y comportamiento resultante
División de Carrera necesitaba concluir el periodo piloto con cargas incompletas y conservar constancia de los faltantes. El Calendario oficial muestra la cobertura de asistencia, las clases abiertas, las confirmaciones y los pendientes de laboratorio. División puede ampliar el plazo, y después del vencimiento resolver cargas por motivo, responsable, fecha y folio externo opcional. El cierre definitivo conserva un reporte descargable y exige resolver las cargas y las sesiones de laboratorio vinculadas. La creación del periodo sucesor y la promoción requieren el cierre de origen. La migración aditiva es a81c73ef9402.

### Validación y estado
Aprobadas 25 pruebas dirigidas del backend, 206 pruebas del frontend, compilación de Vite y migración reversible en SQLite. Publicado el 26 de noviembre de 2026. Railway confirmó SUCCESS para backend (f4a7ef28-d454-4496-b390-e6f33827eebb) y frontend (f6402d2c-56b6-4c43-b7ac-60f5d5255da0). Se verificó la migración aplicada, HTTP 200 para el sitio, la API y su base de datos, y HTTP 401 para el cierre sin sesión. Pendiente revisar la vista autenticada de División de Carrera.

---

## [Preparado] — Historial y tarjeta de avisos de inicio — 2026-11-24

### Problema y comportamiento resultante
Tras publicar, el aviso quedaba en el formulario y no se conservaban las versiones anteriores. La administración muestra la tarjeta del aviso activo con audiencia y vigencia, abre el formulario al editar y ofrece un historial paginado de mensajes, autores, vigencias y versiones. El historial distingue retiro, vencimiento, reemplazo y edición. Reutilizar un mensaje abre un borrador que exige nueva vigencia. La migración aditiva c91e8bd2314f conserva el aviso que exista en ese momento, con autor y fecha sin registrar cuando esos datos se desconocen.

### Validación y estado
206 pruebas del frontend, cinco pruebas dirigidas del backend y compilación Vite aprobadas. Se verificaron ediciones, retiro, vencimiento, permisos, migración y reutilización como borrador. Cambio preparado para publicación. Pendiente verificar Railway y la vista autenticada del superadministrador.

---

## [Preparado] — Clases no impartidas en el historial docente — 2026-11-24

### Problema y comportamiento resultante
El historial mostraba ausencia de tema, alumnos y avance en clases que no se impartieron, y podía repetir el motivo en una nota automática. Ahora la fila muestra el motivo y el estado de reposición, y el detalle presenta motivo, periodo y observaciones adicionales. Se conservan los datos académicos de las clases impartidas y el historial de correcciones. El filtro de clases sin tema excluye las no impartidas.

### Validación y estado
48 suites y 204 pruebas del frontend aprobadas, además de la compilación Vite. La regresión cubre notas duplicadas, reposición vinculada y las clases impartidas. Cambio preparado para publicación. Pendiente verificar Railway y la vista docente autenticada.

---

## [Preparado] — Materia y grupo en apartados de laboratorio — 2026-11-23

### Problema y comportamiento resultante
En Solicitar laboratorio, una casilla disponible para otras fechas solo indicaba la fecha apartada. El horario docente muestra la fecha más próxima, materia o actividad, grupo cuando existe y el número de apartados adicionales. La consulta de sesiones de fecha única lista todos los apartados en orden y distingue el uso individual de las reservas sin datos de materia. Disponible en escritorio y móvil.

### Validación y estado
201 pruebas del frontend y compilación Vite aprobadas. Las pruebas cubren el orden, los grupos, el uso individual y la falta de datos. Cambio preparado para publicación. Pendiente verificar Railway y la vista docente autenticada.

---

## [Preparado] — Destinatarios del aviso de inicio — 2026-11-23

### Problema y comportamiento resultante
Los recordatorios del cierre también son pertinentes para Tutoría, Laboratorios y otros perfiles. El superadministrador puede elegir Solo docentes o Todos los perfiles para el aviso flotante. SIGA lo muestra en el inicio del perfil activo. Los enlaces a pantallas docentes se muestran solo en modo Docente. La migración aditiva ab2d0f83c719 conserva los avisos anteriores como exclusivos para docentes.

### Validación y estado
199 pruebas frontend y compilación Vite aprobadas. Tres pruebas backend verifican permisos, vigencia y entrega a docentes, Tutoría, Laboratorios y Alumnos. Cambio preparado para publicación. Pendiente verificar Railway y la vista autenticada.

---

## [Preparado] — Aviso flotante en el inicio docente — 2026-11-23

### Problema y comportamiento resultante
SIGA necesitaba un recordatorio breve y temporal en el inicio docente. Desde Inicio plataforma, el superadministrador puede publicar, editar o retirar un aviso aparte de Comunicados, elegir un enlace interno y fijar el día de vencimiento en horario de Ciudad de México. El aviso aparece en la esquina inferior derecha del inicio docente. Al cerrarlo o abrir su enlace, el navegador recuerda el descarte por cuenta y versión. La migración aditiva da08d4151ba2 crea la tabla del aviso.

### Validación y estado
46 suites y 199 pruebas frontend aprobadas, además de la compilación Vite. Dos pruebas del backend verifican la migración en SQLite, los permisos, la edición, el retiro y el vencimiento. Cambio preparado para publicación. Pendiente verificar Railway y la vista autenticada.

---

## [Preparado] — Reposición de clases no impartidas — 2026-11-23

### Problema y comportamiento resultante
Registrar una clase no impartida desde la agenda podía dejarla pendiente de reposición sin una decisión explícita. La agenda y la sesión preguntan si se repondrá la clase antes de guardar el motivo. Si la respuesta es negativa, se cierra sin reposición y queda en el historial. Si es afirmativa, se conserva la opción de programarla desde la agenda. Los pendientes existentes pueden cerrarse sin reposición desde su panel.

### Validación y estado
45 suites y 197 pruebas frontend aprobadas. La regresión comprueba que la sesión exige decidir y envía ambos resultados correctamente. Compilación Vite aprobada. Cambio preparado para publicación. Pendientes la verificación del despliegue y la revisión visual autenticada.

---

## [Preparado, sin publicar] — Filtro por grupo en el Panel de Tutoría — 2026-11-13

### Problema y comportamiento resultante
La bandeja no permitía consultar los reportes de un grupo. El selector Grupo muestra los grupos con reportes del periodo seleccionado y permite combinar grupo, fecha y docente. Al elegir grupo se incluyen inicialmente todos los estados. El origen se obtiene de la carga académica vinculada o del grupo tutorado registrado si no hubo reasignación. Los reportes cuyo grupo de origen no se puede verificar siguen disponibles en Todos los grupos.

### Validación y estado
Siete pruebas frontend de Tutoría y compilación Vite aprobadas. La regresión cubre el periodo y la combinación de los tres filtros. Pendientes la publicación, las pruebas locales del backend y la revisión visual autenticada.

---

## [Preparado, sin publicar] — Distribución de filtros del Panel de Tutoría — 2026-11-13

### Problema y comportamiento resultante
Fecha, docente y orden ocupaban zonas separadas. La búsqueda general queda arriba y los tres controles se alinean en una fila en escritorio. Los botones Hoy y Quitar fecha quedan junto al calendario. En pantallas estrechas los controles se apilan. Los estados quedan debajo.

### Validación y estado
Siete pruebas de Tutoría y compilación Vite aprobadas. Pendientes la publicación y la revisión visual autenticada.

---

## [Preparado, sin publicar] — Filtro por docente en el Panel de Tutoría — 2026-11-13

### Problema y comportamiento resultante
La búsqueda general podía mostrar expedientes con reportes de varios docentes. El selector Docente que reportó permite buscar por nombre y filtrar los reportes por autor, con o sin una fecha seleccionada. Todos los docentes quita el filtro de autor.

### Validación y estado
Siete pruebas de Tutoría y compilación Vite aprobadas. La regresión cubre la búsqueda sin acentos, la selección del docente y su combinación con la fecha. Pendientes la publicación y la revisión visual autenticada.

---

## [Preparado, sin publicar] — Fecha de reporte en el Panel de Tutoría — 2026-11-13

### Problema y comportamiento resultante
El orden por prioridad dificultaba consultar qué reportaron los docentes en un día concreto. El botón Hoy y el calendario filtran los reportes por fecha de registro en Ciudad de México antes de agruparlos por expediente. Elegir una fecha muestra todos los estados inicialmente y permite refinar la consulta. El detalle muestra la fecha exacta y Quitar fecha elimina el filtro.

### Validación y estado
Siete pruebas de Tutoría y compilación Vite aprobadas. La regresión comprueba el cambio de día entre UTC y Ciudad de México y la apertura del reporte filtrado. Pendientes la publicación y la revisión visual autenticada.

---

## [Preparado, sin publicar] — Agenda de laboratorio en Mi horario docente — 2026-11-12

### Problema y comportamiento resultante
Mi horario docente duplicaba accesos para solicitar laboratorio y consultar el historial. El recuadro muestra las sesiones próximas o en curso y las decisiones de continuación. También presenta errores de consulta con reintento y el aviso temporal de cancelación. Se oculta cuando no hay contenido. El menú lateral ofrece los accesos para solicitar y consultar el historial.

### Validación y estado
45 suites y 195 pruebas frontend aprobadas. La regresión verifica que la agenda vacía se oculte y que una sesión próxima muestre su horario y abra su detalle. Compilación Vite aprobada con avisos existentes de tamaño e importación mixta de offlineStore. Pendientes la publicación y la revisión visual autenticada.

---

## [Preparado, sin publicar] — Indicador institucional en el inicio del superadmin — 2026-11-09

### Problema y comportamiento resultante
El inicio mostraba el total de PCs de Cómputo como Equipos registrados junto con alertas operativas. La tarjeta Departamentos activos usa el catálogo institucional filtrado por estado. Si el catálogo no responde correctamente, el inicio conserva los otros cuatro indicadores y el mapa rápido. El mapa muestra las PCs o los puestos de cada laboratorio según su categoría.

### Validación y estado
45 suites y 194 pruebas frontend aprobadas. Las pruebas cubren un conteo positivo, un cero confirmado, una consulta fallida y el mapa por categoría. Compilación Vite aprobada con avisos de tamaño e importación mixta de offlineStore. Pendientes la publicación y la revisión visual autenticada.

---

## [Preparado, sin publicar] — Resumen general de laboratorios por estado — 2026-11-09

### Problema y comportamiento resultante
El resumen mezclaba el total de laboratorios con el porcentaje de PCs activas de Cómputo bajo la etiqueta Disponibilidad. La vista muestra laboratorios registrados, activos e inactivos dentro del alcance de acceso del usuario. Solo activos filtra el listado sin alterar los totales. Cada tarjeta muestra el estado del laboratorio. Cómputo conserva el recuento de PCs activas sobre las registradas y las demás categorías muestran la capacidad registrada de cada laboratorio.

### Validación y estado
44 suites y 191 pruebas frontend aprobadas, incluida la separación de métricas entre Cómputo y Química y la estabilidad de los totales al filtrar. Compilación Vite aprobada con avisos de tamaño e importación mixta de offlineStore. Pendientes la publicación y la revisión visual autenticada.

---

## [Preparado, sin publicar] — Contraste del selector de modo — 2026-11-09

### Problema y comportamiento resultante
El menú de Modo podía mostrar texto claro sobre fondo blanco en el tema nocturno. El selector nativo ahora sigue el tema activo y usa los colores de fondo y texto del menú de SIGA para las opciones de Docente y de gestión del laboratorio.

### Validación y estado
Compilación Vite aprobada con avisos de tamaño e importación mixta de offlineStore. El CSS compilado incluye ambos esquemas y las paletas de las opciones ofrecen un contraste de 13.35:1 en modo nocturno y 17.74:1 en modo diurno. Jest no pudo iniciar por un error de permisos al resolver el directorio temporal. Pendientes la revisión visual autenticada y la publicación.

---

## [Preparado, sin publicar] — Formato de fechas y pie fijo en disponibilidad docente — 2026-11-08

### Problema y comportamiento resultante
Las filas de fechas ponían mayúsculas en cada palabra y el acceso a la clase semanal quedaba al final del contenido desplazable. Las filas ahora muestran el día con mayúscula inicial y el resto de la fecha en minúsculas, como Miércoles, 11 de noviembre. El enlace Configurar una clase semanal queda en un pie compacto fuera del área de desplazamiento. El encabezado con Cerrar también permanece visible y el contenido puede desplazarse sin cubrir la última fecha.

### Validación y estado
43 suites y 190 pruebas frontend aprobadas. La prueba de disponibilidad verifica la fecha en español y que el enlace quede fuera del área desplazable. Compilación Vite aprobada con avisos existentes de tamaño e importación mixta de offlineStore. Pendientes la publicación y la revisión visual autenticada.

---

## [7dba09b] — Sesión sin reservación solo en Cómputo — 2026-11-08

### Problema y comportamiento resultante
El horario docente ofrecía iniciar una sesión libre al consultar cualquier laboratorio, lo que sugería que la acción también aplicaba a Química y Agroindustria. Iniciar sesión sin reservación aparece únicamente al seleccionar un laboratorio de categoría Cómputo. El formulario muestra ese laboratorio y usa su identificador al abrir la sesión.

### Validación y estado
43 suites y 190 pruebas frontend aprobadas. La nueva prueba comprueba la visibilidad en Química, Agroindustria y Cómputo, y el envío al laboratorio de Cómputo elegido. Compilación Vite aprobada con avisos existentes de tamaño e importación mixta de offlineStore. Publicado y comprobado el 8 de noviembre de 2026, hora de Ciudad de México. GitHub recibió 7dba09b y Railway confirmó SUCCESS para frontend (a70ecb60-1db6-4c40-98a9-b8da7d53fa99) y backend (283fcedb-875e-4930-9dd3-99ca6cba590d). Web y JavaScript HTTP 200 con el texto nuevo y Ver disponibilidad. API HTTP 200 y healthy. Pendiente la revisión visual autenticada.

---

## [2a4f655] — Horas y duración claras al consultar disponibilidad — 2026-11-08

### Problema y comportamiento resultante
El selector de inicio mostraba un rango que podía confundirse con la duración total. La disponibilidad docente presenta Hora de inicio y Hora de fin juntas, con una sola hora por opción. Un resumen junto a las fechas muestra el día, el tramo completo, la duración y que se trata de una sesión. El acceso a configurar una clase semanal se traslada al pie. La consulta conserva la validación del tramo completo y la precarga de sus horas al solicitar.

### Validación y estado
43 suites y 189 pruebas frontend aprobadas. La prueba de disponibilidad verifica las horas de inicio individuales, el resumen al extender el fin y el acceso semanal en el pie. Compilación Vite aprobada con avisos existentes de tamaño e importación mixta de offlineStore. Publicado y comprobado el 8 de noviembre de 2026, hora de Ciudad de México. GitHub recibió 2a4f655 y Railway confirmó SUCCESS para frontend (58623cb4-d125-4892-9831-134642c690ba) y backend (1af85263-5c18-4dd6-b808-8cbe867f8642). Web y JavaScript HTTP 200 con los nuevos selectores y el resumen. API HTTP 200 y healthy. Pendiente la revisión visual autenticada.

---

## [fcd6343] — Tramos consecutivos y lugar de la práctica en el historial — 2026-11-08

### Problema y comportamiento resultante
El horario de Química y Agroindustria solo permitía consultar un bloque por vez. Al seleccionar el bloque de inicio, el docente puede extender la hora de fin por bloques consecutivos y solicitar todo el tramo como una sola sesión. La consulta verifica el rango completo por fecha y la confirmación conserva la validación atómica de la programación. Un receso o un hueco detiene la extensión.

Si la materia y el tramo coinciden con el horario oficial, el formulario indica que la sesión se vinculará con la clase y su asistencia. El Historial de clases muestra el laboratorio de una práctica académica vinculada que ya inició o cerró. Las clases de aula conservan su espacio habitual y las prácticas fuera de horario conservan su seguimiento independiente.

### Validación y estado
43 suites y 189 pruebas frontend aprobadas, incluida la extensión del tramo, la exclusión de un receso y la precarga completa. 31 pruebas backend de programación aprobadas, incluida la ocupación del segundo bloque, el rechazo de huecos y el laboratorio en el historial vinculado. Compilación Vite aprobada con los avisos existentes de tamaño e importación mixta de offlineStore. Publicado y comprobado el 8 de noviembre de 2026, hora de Ciudad de México. GitHub recibió fcd6343 y Railway confirmó SUCCESS para frontend (d87dcec5-f0a1-46fe-a986-8a0901101a59) y backend (bb8794c1-3ac4-4f9c-bb8e-248808657162). Web y JavaScript HTTP 200 con el selector de tramo, el aviso de asistencia y la presentación del laboratorio en el historial. API HTTP 200 y healthy. Pendiente la revisión visual autenticada.

---

## [4bb2131] — Clase semanal, clase puntual y práctica en laboratorio — 2026-11-08

### Problema y comportamiento resultante
La solicitud por fecha agrupaba clase y práctica y mostraba toda la carga docente sin distinguir el bloque elegido. El detalle de disponibilidad de Química y Agroindustria separa Solicitar para esta fecha de Configurar una clase semanal. El segundo acceso lleva a Mi horario docente, donde se configura y reserva el bloque oficial con la validación recurrente existente.

La solicitud por fecha distingue Clase puntual, Práctica con materiales e Investigación o trabajo individual. La clase puntual omite el objetivo y la captura de materiales y usa el nombre de la materia cuando no se indica tema. Para un turno seleccionado se ofrecen primero las materias que coinciden con el día y las horas completos. Las demás se habilitan mediante una acción explícita y se identifican como fuera de horario. La solicitud académica desde disponibilidad conserva la fecha y las horas elegidas. Los accesos generales mantienen la propuesta de varias fechas y la confirmación conserva la validación existente.

### Validación y estado
43 suites y 189 pruebas frontend aprobadas. Las pruebas cubren el acceso a la configuración semanal, la precarga, el filtro por turno, la elección explícita fuera de horario y las solicitudes académicas con y sin materiales. Compilación Vite aprobada con los avisos existentes de tamaño e importación mixta de offlineStore. Publicado y comprobado el 8 de noviembre de 2026, hora de Ciudad de México. GitHub recibió 4bb2131 y Railway confirmó SUCCESS para frontend (4a0346aa-0bfc-4bcd-8857-f4641d3f2af8) y backend (ffceac2a-1c05-424b-b174-5e571398bd64). Web y JavaScript HTTP 200 con las acciones y opciones nuevas. API HTTP 200 y healthy. Pendiente la revisión visual autenticada.

---

## [9895305] — Una entrada para consultar y solicitar laboratorio — 2026-11-08

### Problema y comportamiento resultante
La cuadrícula docente de Química y Agroindustria presentaba una tarjeta Disponible y un enlace Ver fechas con rutas distintas. En escritorio y móvil, el bloque completo ahora abre Ver disponibilidad. El aviso breve de escritorio destaca la próxima fecha libre o la ocupación semanal sin repetir el listado. El detalle permite elegir una fecha libre con Solicitar laboratorio y precarga el formulario. Los accesos a reservas y solicitudes existentes quedan dentro del detalle del bloque original.

### Validación y estado
43 suites y 189 pruebas frontend aprobadas, incluida la elección de una fecha libre desde la disponibilidad. Compilación Vite aprobada con los avisos existentes de tamaño e importación mixta de offlineStore. Publicado y comprobado el 8 de noviembre de 2026, hora de Ciudad de México. GitHub recibió 9895305 y Railway confirmó SUCCESS para el frontend (704095a7-2c63-4d8b-89f3-72f780c319a9) y el backend (d115c334-2d08-488b-82d0-93f099b29425). Web y JavaScript HTTP 200 con la acción unificada y la solicitud por fecha. API HTTP 200 y healthy. Pendiente la revisión visual autenticada.

---

## [eb6ee63] — Tarjetas del horario docente más compactas — 2026-11-08

### Problema y comportamiento resultante
La flecha de las tarjetas ocupadas no indicaba una acción concreta y añadía una línea en escritorio. Se retira en escritorio y móvil, se elimina el espacio de las insignias vacías y se abrevia la frecuencia a Cada día de la semana correspondiente. Se conservan el detalle al pulsar, el botón Ver fechas y los indicadores operativos. El foco de teclado se distingue con un contorno visible.

### Validación y estado
43 suites y 189 pruebas frontend aprobadas. Compilación Vite aprobada con los avisos existentes de tamaño e importación mixta de offlineStore. Publicado y comprobado el 8 de noviembre de 2026, hora de Ciudad de México. GitHub recibió eb6ee63 y Railway confirmó SUCCESS para el frontend (da55bda8-d860-4bb7-a48d-03e9f8c92372) y el backend (553fd644-b363-41c4-a2a5-fc0e4daf4b93). La web y el JavaScript públicos respondieron HTTP 200. El paquete contiene las etiquetas cortas y Ver fechas, y se comprobó la retirada de la flecha de las tarjetas. API HTTP 200 y healthy. Pendiente la revisión visual autenticada.

---

## [db92620] — Ocupación por fecha en el horario docente — 2026-11-08

### Problema y comportamiento resultante
El docente debía comprobar fechas una por una para encontrar un bloque libre. En Química y Agroindustria, la acción Ver fechas muestra el resumen al pasar el mouse o enfocar el botón en escritorio y abre el detalle al pulsarlo en escritorio o móvil. El detalle distingue reservas puntuales, reservas semanales, bloqueos y días no lectivos hasta el cierre del cuatrimestre. Destaca la primera fecha libre y permite consultar otros horarios del mismo día. La consulta de ocupación devuelve fechas y estados sin nombres, materias ni motivos de terceros.

Solicitar este horario precarga el laboratorio, la fecha y las horas para uso individual o académico. En este último se enlaza la carga elegida y se indica si el bloque queda fuera del horario habitual. Se conserva la validación de disponibilidad antes de confirmar.

### Validación y estado
43 suites y 189 pruebas frontend aprobadas, incluidas la selección de un bloque alternativo y la precarga académica e individual. 43 pruebas backend de programación y gestión aprobadas, incluida la distinción entre fechas puntuales, bloqueo, clase semanal y periodo anterior. Compilación Vite aprobada con los avisos existentes de tamaño e importación mixta de offlineStore. Publicado y comprobado el 8 de noviembre de 2026, hora de Ciudad de México. GitHub recibió db92620 y Railway confirmó SUCCESS para el frontend (dce16ebd-1a4f-4e43-a042-a6a6e97aff26) y el backend (855c26ec-bc4b-4976-81c3-490e0151282f) del mismo commit. Web y JavaScript HTTP 200 con el resumen y el aviso de clase semanal presentes. API HTTP 200 y healthy, con HTTP 401 en la ruta de ocupación sin sesión. Pendiente la revisión visual autenticada.

---

## [6509e8e] — Captura de sesiones por fecha y horario — 2026-11-08

### Problema y comportamiento resultante
El total de sesiones y el intervalo de repetición complicaban la selección de fechas concretas. Para uso individual, el docente captura fecha, hora de inicio y hora de fin de cada sesión. Cada fila nueva copia las horas de la anterior y deja la fecha por elegir. El total se calcula a partir de la lista y se pueden quitar filas. Cualquier edición descarta la verificación anterior y se requieren fechas y horas completas para verificar. Para uso académico, se conserva la propuesta a partir del horario de la materia y se descarta la propuesta anterior al cambiar sus criterios.

### Validación y estado
42 suites y 187 pruebas frontend aprobadas. La prueba del flujo individual comprueba tres fechas concretas, copia de horas, horario distinto por sesión, bloqueo de verificación con una fila incompleta y retiro de una fecha tras verificar. Compilación Vite aprobada con los avisos existentes de tamaño e importación mixta de offlineStore. Publicado y comprobado el 8 de noviembre de 2026, hora de Ciudad de México. GitHub recibió 6509e8e y Railway confirmó SUCCESS para el frontend (9cfcaa51-7b05-42e2-b98a-92b240c8095b) y el backend (c7f75f05-d296-4877-84d3-04ab266d86a8) del mismo commit. La web y el paquete JavaScript respondieron HTTP 200 con las acciones Agregar otra sesión y Quitar sesión presentes. La API respondió HTTP 200 y healthy. Pendiente la revisión visual autenticada.

---

## [Preparado, sin publicar] — Acceso unificado al bloqueo desde el turno de Química — 2026-11-08

### Problema y comportamiento resultante
El superadministrador conservaba el acceso al modal semanal antiguo de bloqueo y el responsable abría únicamente Editar horario, aunque ya existía la gestión por fechas en otro apartado. Química y Agroindustria ahora comparten un selector de acciones sobre el turno libre: Editar horario semanal o Bloquear disponibilidad, para superadministrador y personal del laboratorio asignado. Administrar y Bloquear son acciones visibles y accesibles desde botones de la celda; el detalle de una reservación también ofrece el mismo bloqueo para el responsable.

Bloquear abre y enfoca la gestión por fechas existente, precargando horas y la próxima fecha del día del turno. Permite ajustar fecha/rango y conserva el motivo al seleccionar otro turno; no realiza una mutación hasta la confirmación explícita. Los accesos químicos ya no muestran el modal semanal antiguo. El modo docente y responsables de otro laboratorio no reciben estos controles. Cambiar de laboratorio limpia modales y selecciones. Las validaciones backend, cancelaciones y conflictos existentes se mantienen.

### Validación y estado
42 suites y 187 pruebas frontend aprobadas; compilación Vite aprobada con avisos existentes de tamaño e importación mixta de offlineStore. Nuevas regresiones cubren roles SUPER_ADMIN, LAB_ADMIN y RESPONSABLE_LAB, turnos libres y reservados, carga de horas/fecha, apertura del formulario sin mutaciones, conservación del motivo y foco y aislamiento del laboratorio asignado. Sin cambios backend ni migraciones. Pendiente: publicación, comprobación pública y revisión visual autenticada. Cambios ajenos excluidos.

---

## [Preparado, sin publicar] — Conflictos de bloqueo limitados al periodo de la reserva — 2026-11-08

### Problema y comportamiento resultante
En la revisión de publicación se identificó que una reserva semanal aún activa de un cuatrimestre anterior podía aparecer como conflicto en fechas nuevas. El análisis de conflictos ahora limita las ocurrencias semanales a las fechas del periodo formal vinculado o la clave heredada reconocible ENE-ABR, MAY-AGO o SEP-DIC. Las reservas puntuales conservan su fecha explícita; claves no reconocibles se revisan conservadoramente. No se modifica ni cancela ningún registro histórico.

### Validación y estado
12 pruebas de gestión aprobadas, incluida la nueva regresión de reserva histórica; en conjunto la entrega tiene 60 pruebas backend dirigidas aprobadas y 180 pruebas frontend aprobadas. La entrega principal 5f519ae ya fue recibida por GitHub y Railway aplicó la migración 91b8ac4e72f0, confirmada en los logs del backend. Pendiente: publicar este ajuste y verificar el commit final activo y salud pública. Sin migraciones adicionales.

---

## [Preparado, sin publicar] — Bloqueos por fecha y cancelaciones del responsable de laboratorio — 2026-11-08

### Problema y comportamiento resultante
El responsable de Química no tenía acceso equivalente a una gestión por fechas y el bloqueo semanal antiguo podía cancelar una reserva sin revisar su práctica. Horarios y Reservaciones incorporan Administrar disponibilidad y reservaciones para el responsable de Química y Agroindustria, con fecha o rango (hasta 366 días), horas diarias y motivo obligatorio. La tabla nueva conserva laboratorio, autor, fecha, motivo y desactivación. Los conflictos muestran docente, actividad, fecha y reserva; no se crea un bloqueo ni se cancela automáticamente. Las reservas recurrentes sin seguimiento deben gestionarse explícitamente como reserva completa; la interfaz advierte su alcance.

Se puede cancelar una sesión o esta y las siguientes de la misma actividad, mostrando las fechas antes de confirmar y exigiendo motivo. La validación completa precede a cualquier modificación: se rechazan sesiones iniciadas, cerradas o con materiales entregados, bloques inconsistentes y sesiones de otro laboratorio. Se liberan las reservas puntuales y se mantienen las semanales para otras fechas. Notificación interna al docente, actualización de agenda/historial por estado y auditoría con motivo/actor/alcance. Habilitar un bloqueo no restaura cancelaciones.

Los permisos se basan en el rol efectivo y laboratorio asignado; el modo docente no hereda administración. Se comprueban bloqueos al programar prácticas, reservar e iniciar sesiones; la comprobación de horario docente identifica coincidencias semanales y recomienda fechas puntuales. El bloqueo semanal antiguo rechaza Química y Agroindustria y se añade verificación de laboratorio al bloqueo/desbloqueo antiguo. El drawer de Horarios ahora envía el motivo requerido por cancelación; las cancelaciones administrativas generales notifican al docente. Sin eliminación de historiales, materiales o asistencias.

### Validación y estado
42 suites y 180 pruebas frontend aprobadas; Vite aprobado con avisos existentes de tamaño e importación mixta de offlineStore. 59 pruebas backend dirigidas aprobadas entre gestión, programación, sesiones y consulta de horarios. Incluyen conflictos sin cambios parciales, permisos y modo docente, alcance de cancelaciones, materiales, notificaciones, reserva semanal preservada, coincidencia de fechas/horas y prevención de inicio. Una prueba histórica de capacitación fallaba por congelar solo el reloj de inicio; se congeló también la fecha de creación de reserva del mismo escenario y su suite de 13 casos aprobó.

Migración aditiva 91b8ac4e72f0 verificada con upgrade/downgrade en SQLite aislado, SQL PostgreSQL offline y una única cabeza Alembic. Volúmenes persistentes de backend y PostgreSQL comprobados activos. Pendiente: publicación, migración efectiva y comprobación pública; revisión visual autenticada con datos reales. No se modificaron reservaciones reales para verificar. Cambios ajenos excluidos.

---

## [Preparado, sin publicar] — Resumen operativo del laboratorio en tres tarjetas — 2026-11-07

### Problema y comportamiento resultante
El reporte seguía mostrando demasiadas métricas y secciones técnicas en cascada. La vista inicial ahora presenta Uso del laboratorio, Materiales y residuos y Pendientes por revisar. Conserva alumnos atendidos, cancelaciones explícitas, sesiones terminadas y horas confirmadas. Los consumos se presentan por material y unidad; sin movimientos o residuos se comunica ausencia de registros sin inventar cantidades. Sin inventario se indica Sin insumos registrados o Sin activos registrados.

Cada botón abre su apartado específico, sin desplegar todo el reporte. Los pendientes separan observaciones y sesiones por revisar del periodo de las alertas actuales; no se agregan en un total que duplique asuntos. Se filtran sesiones con regularización y activos/insumos que requieren atención. Seleccionado y anterior se comparan dentro de las mismas tarjetas. Las tablas y criterios técnicos quedan dentro de un único desplegable de detalle completo, cerrado inicialmente; metadatos al pie. La descarga sigue usando el mismo corte firmado y los mismos datos, sin cambios backend ni migraciones.

### Validación y estado
41 suites y 175 pruebas frontend aprobadas; compilación Vite aprobada con los avisos existentes de tamaño e importación mixta de offlineStore. Nuevas regresiones verifican tres tarjetas, cancelaciones, alumnos, separación por unidad, falta de inventario, acciones aisladas, comparativo conjunto, ausencia de registros, cierre de detalle al cambiar consulta y respaldo cerrado inicialmente. Pendiente: publicación, comprobación pública y revisión visual autenticada en escritorio/móvil. Cambios ajenos excluidos.

---

## [Preparado, sin publicar] — Cabecera operativa compacta en reportes de Química — 2026-11-07

### Problema y comportamiento resultante
La cabecera dedicaba demasiado espacio a metadatos y capacidad sin unidad confirmada. Ahora muestra laboratorio, periodo y Actualizado con hora local; las acciones se llaman Actualizar y Descargar Excel y la confirmación es Reporte actualizado. Ambos rangos comparados siguen visibles. Usuario, zona horaria e ID se trasladan al desplegable final Detalles del reporte, sin botón de copia; se aclara que el ID identifica la consulta y su Excel, no recupera reportes anteriores ni equivale a la firma. La capacidad ambigua queda fuera del resumen operativo.

El aviso ámbar se reduce a un conteo de observaciones y Revisar; la explicación queda en el detalle. La cabecera se adapta con líneas flexibles a pantallas estrechas. Los indicadores, detalles y separación por unidades se conservan. Periodo futuro y Periodo en curso: resultados parciales se calculan contra la generación y los límites del periodo; al concluir se oculta la parcialidad. El alcance del Excel comparativo aplica la misma distinción. Sin cambios en cifras, permisos, firma, datos operativos o esquema.

### Validación y estado
40 suites y 171 pruebas frontend aprobadas; Vite aprobado con los avisos existentes de tamaño e importación mixta de offlineStore. Verificación de límites de inicio/fin, metadatos fuera de la cabecera, retiro de copia y conservación de descarga del mismo corte. 20 pruebas backend del reporte aprobadas, incluyendo límites temporales, Excel del mismo corte y permisos. Pendiente: publicación, comprobación pública y revisión visual autenticada. Cambios ajenos excluidos.

---

## [Preparado, sin publicar] — Lectura y acciones del reporte de Química — 2026-11-07

### Problema y comportamiento resultante
La rejilla repetía métricas sin agrupación, ofrecía abrir detalles vacíos y dejaba las observaciones de información incompleta entre secciones sin destacar. Los indicadores se organizan ahora en Prácticas y sesiones, Tiempo y seguimiento, Personas y asistencia y Estados de sesión; los estados usan cifras más compactas. El detalle depende de la existencia de registros y no del valor numérico: cero horas con sesiones por regularizar conserva el acceso. Sin registros se muestra una tarjeta sin desplegable vacío.

Las observaciones tienen borde ámbar y un aviso junto al resumen que abre y enfoca su detalle; se explica que una sesión puede tener varias observaciones. Actualizar muestra indicador y texto de carga, bloquea acciones, anuncia un nuevo corte al finalizar y ofrece reintento si falla. Fechas de periodo y rangos comparativos con formato uniforme día/mes/año. ID completo disponible en identificación desplegable, con Copiar ID y respuesta de éxito o alternativa manual si falla. El Excel sigue usando el corte firmado original; sin cambios en cálculos, permisos, backend o datos operativos.

### Validación y estado
40 suites y 167 pruebas frontend aprobadas; compilación Vite aprobada con los avisos existentes de tamaño e importación mixta de offlineStore. Nuevas regresiones cubren grupos, cero con respaldo, tarjetas sin detalle, advertencias y acceso al detalle, fechas, carga y bloqueo de descarga, nuevo corte y copia de ID. Pendiente: publicación, comprobación pública y revisión visual autenticada. Sin migraciones. Cambios ajenos excluidos.

---

## [Preparado, sin publicar] — Reportes de Química con fuentes propias y Excel del mismo corte — 2026-11-07

### Problema y comportamiento resultante
El reporte mensual de Química se calculaba desde sesiones y asignaciones de PCs, sin integrar directamente las prácticas, su asistencia, reactivos y residuos. Química y Agroindustria ahora utilizan un servicio específico para mensual y comparativo; los demás laboratorios conservan su reporte. Se separan sesiones programadas, prácticas distintas por raíz, ejecución iniciada, cierre real, estados de sesión y estados originales del plan. Se distinguen alumnos únicos con asistencia registrada de asistencias acumuladas; PRESENTE y RETARDO cuentan, las faltas y justificaciones no. Participantes declarados permanecen informativos, sin inferir personas únicas ni investigación.

Las horas usan inicio y cierre reales, zona America/Mexico_City e intervalos con fin exclusivo; se reparten al cruzar meses y conservan tiempo real incluso en cambios históricos de horario. Sin cierre no se utiliza fin estimado. Sesiones anteriores se identifican y no duplican prácticas iniciadas con la misma reserva/fecha local. Se muestran fuentes incompletas, materiales sin vínculo y ejecución académica sin asistencia. Una cancelación no elimina movimientos o evidencia existente.

Entregas, consumos, devoluciones, mermas y ajustes se mantienen por material/lote/unidad/tipo y fecha de movimiento, separados de residuos e incidentes. Los incidentes espejo del inventario no duplican el conteo mensual. Existencias, activos, vencidos y alertas se muestran como situación actual de cualquier mes, no como reconstrucción histórica ni garantía de seguridad. La capacidad conserva su número sin asignarle una unidad no verificada. Cada indicador abre sus registros y los detalles se paginan.

La pantalla y el Excel utilizan el mismo corte con ID, filtros, usuario, fecha y firma; descargar verifica integridad, propietario y permisos vigentes, sin recalcular. Tolera la normalización numérica JSON del navegador y escribe los textos como texto, no fórmulas. El corte queda en memoria de la página y expira en 24 horas: no es archivo permanente del servidor. El comparativo utiliza el mismo cálculo por cuatrimestres calendario, deduplicando personas y prácticas en todo el intervalo y señalando periodos parciales. Fuentes, criterios, límites y aceptación en docs/REPORTES_QUIMICA.md.

### Validación y estado
40 suites y 164 pruebas frontend aprobadas; Vite aprobado con los avisos existentes de tamaño e importación mixta de offlineStore. 61 pruebas backend dirigidas aprobadas: 45 regresiones de seguimiento, programación y creación, y 16 casos del reporte (ejecutados en la validación final). Datos ficticios y base aislada. Volúmenes persistentes de backend y PostgreSQL verificados activos. Sin migraciones ni modificaciones de registros operativos reales. Pendiente: publicación, comprobación pública y revisión visual autenticada con datos reales. Confirmar unidad de capacidad y valorar archivo permanente y conciliación de correcciones académicas posteriores. Cambios ajenos excluidos.

---

## [Preparado, sin publicar] — Jerarquía visual y contexto del historial de laboratorio — 2026-11-07

### Problema y comportamiento resultante
Las canceladas tenían la misma superficie que las actividades vigentes, el periodo local iniciaba en todos los periodos y el pie no indicaba el rango de registros. Las tarjetas canceladas usan ahora una superficie gris suave adaptada al tema, conservando texto y controles sin opacidad. La consulta hereda el periodo seleccionado en la barra superior y muestra explícitamente el periodo aplicado o Consulta histórica: todos los periodos. El docente o responsable puede elegir otro periodo o todos; Limpiar restaura el periodo global. Un cambio de contexto actualiza el periodo local y reinicia la página. La consulta explícita evita que el interceptor HTTP vuelva a imponer el periodo global al elegir una consulta histórica.

El pie muestra el rango real de registros de la página completa y conserva Anterior/Siguiente cuando hay varias páginas; no confunde las tarjetas visibles en pantalla con el tamaño de página. Un detalle abierto mediante enlace no aumenta ese rango. Se mantienen los permisos y los datos históricos.

### Validación y estado
38 suites y 158 pruebas frontend aprobadas; compilación Vite aprobada con los avisos existentes de tamaño e importación mixta de offlineStore. Regresiones verifican periodo heredado, selección de todos sin contexto automático, cambio global, paginación y superficie cancelada sin opacidad. Sin cambios backend ni migraciones. Pendiente: publicación y verificación pública; revisión visual autenticada con datos reales no realizada. Cambios ajenos excluidos.

---

## [Preparado, sin publicar] — Contadores y filtros coherentes en sesiones e historial — 2026-11-07

### Problema y comportamiento resultante
Las pestañas mostraban el total de registros de la cuenta aunque los filtros produjeran cero resultados. Ahora búsqueda, periodo, fechas y estado se aplican antes de calcular ambos contadores y la lista. Cambiar de pestaña conserva los filtros aplicados sin aplicar borradores; el selector mantiene visibles todos los estados y se avisa cuando hay cambios pendientes de aplicar.

El periodo dejaba fuera formatos equivalentes al comparar el texto exactamente. La consulta reconoce claves equivalentes con espacios o guiones, agrupa sus opciones y da prioridad al periodo escolar formal cuando está vinculado. La normalización se aplica a la consulta y no reescribe los periodos guardados. Los permisos y el ámbito por docente/laboratorio se mantienen.

Con cero coincidencias se muestra 0 resultados, un mensaje específico y acceso a Limpiar filtros; se oculta la paginación vacía. Durante carga o error los contadores muestran un guion en lugar de cero confirmado. No se interpreta una búsqueda sin coincidencias como ausencia total de actividad. Aplicar/limpiar filtros cierra el detalle abierto por enlace para que no se mezcle con los resultados filtrados.

### Validación y estado
38 suites y 156 pruebas frontend aprobadas; 45 pruebas backend dirigidas aprobadas. Tres regresiones frontend verifican historial en cero, eliminación de paginación vacía, recuperación al limpiar, conservación de filtros aplicados frente a borradores y contadores no disponibles durante carga/error. Siete casos backend adicionales cubren conteos filtrados, cambio de vista, formatos equivalentes, prioridad del periodo formal y deduplicación de opciones. Compilación Vite aprobada con los avisos existentes de tamaño e importación mixta de offlineStore; un primer intento falló en Tailwind (blocklist) y el reintento sin cambios aprobó. Pruebas con datos ficticios y base aislada.

Preparado localmente; pendiente publicación, comprobación del despliegue y revisión autenticada del filtro reportado por el docente. Sin migraciones ni cambios de registros reales. Cambios ajenos conservados y excluidos.

---

## [Preparado, sin publicar] — Agenda docente compacta y cancelaciones en historial — 2026-11-07

### Problema y comportamiento resultante
La consulta de agenda incluía cancelaciones mientras su fecha siguiera siendo futura, y la interfaz mostraba todas las filas sobre el encabezado del horario. La agenda operativa ahora excluye canceladas y sesiones cerradas, conserva las sesiones en curso aunque su fecha sea anterior y muestra hasta tres actividades, priorizando en curso y hoy antes de próximas fechas. La consulta completa sigue disponible desde el enlace con contador.

Las prácticas cerradas pendientes de decidir continuación se agrupan por práctica en un bloque desplegable separado; una cancelada no reaparece por conservar un indicador de continuación. El historial conserva canceladas y cerradas sin eliminar registros. Los enlaces abren directamente Activas o Historial en la consulta paginada existente, con sus filtros y búsqueda; en el historial académico se muestra solo un acceso compacto al historial de laboratorio. El encabezado de cada pantalla precede al resumen. Sin próximas actividades se muestra una franja breve; los errores mantienen reintento y no se presentan como ausencia confirmada.

Las cancelaciones exitosas desde los dos controles de la cuadrícula actualizan la agenda y muestran durante seis segundos una confirmación de liberación. El sondeo y el enfoque de ventana actualizan los datos sin conservar respuestas tardías de otro periodo. Sin cambios de reservaciones reales, permisos, esquema ni asistencia; se modifica la consulta y presentación.

### Validación y estado
38 suites y 153 pruebas frontend aprobadas; compilación Vite aprobada con los avisos existentes de tamaño e importación mixta de offlineStore. 40 pruebas backend dirigidas aprobadas. Siete pruebas frontend nuevas cubren 30 actividades con tres filas, orden por prioridad, canceladas fuera del resumen, decisiones agrupadas, error/reintento, confirmación temporal y acceso directo al historial; tres pruebas backend nuevas verifican exclusión de terminales, conservación del historial, decisión solo para una raíz cerrada y permanencia de sesiones antiguas en curso. Pruebas con datos ficticios y base aislada.

Preparado localmente; pendiente publicación y verificación del despliegue, además de revisión visual autenticada del docente. Sin migraciones. Cambios ajenos conservados y excluidos.

---

## [Preparado, sin publicar] — Solicitud académica o individual de laboratorio — 2026-11-07

### Problema y comportamiento resultante
En Química y Agroindustria coexistían la programación vinculada a carga y un formulario anterior que permitía solicitar una práctica usando solamente el catálogo. Además, el formulario dejaba llenar datos sin materias y confundía fallos de consulta con una carga vacía. Ambos accesos docentes usan ahora una solicitud que primero exige elegir propósito: clase/práctica académica o investigación/trabajo individual. El uso académico requiere materia y grupo activos de la propia carga; sin carga confirmada solo se muestra el requisito y un acceso al horario. Un fallo de consulta muestra reintento y no afirma ausencia de materias. El rol adicional de responsable no sustituye esos requisitos en modo Docente.

El uso individual solicita título y objetivo, admite participantes opcionales y una o varias fechas editables, sin exigir carga ni crear ClaseDocente o asistencia de alumnos. En ambos usos se puede pedir solo el espacio o activar una práctica con materiales y preparación por fecha. Se conserva la comprobación atómica de laboratorio, docente, grupo cuando corresponde, bloqueos, calendario y continuidad. La agenda e historial distinguen el propósito; las sesiones individuales registran resultados y bitácora. Los accesos desde reservaciones con seguimiento dirigen a su actividad y el inicio alternativo no permite saltarse sus controles. Se preserva el flujo técnico existente de los demás laboratorios.

El servidor rechaza las solicitudes docentes académicas de estos laboratorios mediante el formulario anterior y evita cambiar su identidad mediante una edición. Los registros anteriores sin carga se conservan como sin vinculación académica; pueden vincularse explícitamente a una carga coincidente, comprobando los conflictos, o cancelarse mediante el flujo existente. No se convierten automáticamente en investigación ni se borran registros. La migración aditiva f7a8b9c0d1e2 deja propósito y participantes nulos en registros anteriores.

### Validación y estado
37 suites y 146 pruebas frontend aprobadas; compilación Vite aprobada con los avisos existentes de tamaño e importación mixta de offlineStore. 37 pruebas backend dirigidas aprobadas; se verifican uso individual sin carga/asistencia académica, solo espacio académico, objetivo obligatorio, conflictos sin guardados parciales, roles, bloqueo de la vía anterior, vinculación explícita, inicio alternativo y migración conservando datos. Comprobación ampliada previa: 52 aprobadas y un fallo de cancelación administrativa sin motivo; se reprodujo ese mismo fallo en una copia aislada de ced4736, sin esta mejora. No se presenta como corregido.

Preflight y rechazo anónimo conservan CORS en la aplicación real. No se atribuye la captura previa de Network Error a una causa nueva ni se afirma corregir toda interrupción de red; la interfaz distingue el fallo y permite reintentar. Confirmados los volúmenes persistentes de archivos y PostgreSQL y una única cabeza Alembic. Preparado localmente; pendiente publicación, verificación de migración y revisión visual autenticada. Pruebas con datos ficticios y base aislada; sin cambios a las reservaciones reales del usuario. Cambios ajenos conservados y excluidos.

---

## [7d7b6ac] — Prácticas por sesiones vinculadas a la materia — 2026-11-07

### Problema y comportamiento resultante
La práctica tenía una sola fecha y se operaba desde un módulo separado, sin continuidad entre sesiones ni acceso contextual desde la jornada docente. Se permite planificar hasta 30 fechas por operación (60 por práctica), tomando los bloques de una misma materia y grupo, todos sus días o días elegidos, y ajustar sesiones fuera del horario habitual. La revisión muestra los conflictos por fecha; la confirmación vuelve a validar laboratorio, docente, grupo, bloqueos, calendario, periodo y pertenencia, y guarda todas las sesiones en una sola transacción. Se reutilizan las reservaciones vigentes de la misma carga cuando cubren el bloque, conservando el horario recurrente.

Una práctica agrupa sus sesiones; cada fecha mantiene reservación, preparación, asistencia, avance, materiales e incidentes propios. El panel y el horario docente permiten abrir la sesión exacta, y el historial académico enlaza la práctica de su clase. Las sesiones fuera del horario se muestran también en la agenda e historial de prácticas sin alterar el horario recurrente. La asistencia vinculada se refleja en la clase académica; su cierre desde la práctica guarda el avance y libera la reserva puntual. Se evita iniciar o cerrar por el flujo académico una práctica que requiere su propio control de materiales.

El docente puede cerrar una sesión y continuar con las fechas restantes, agregar fechas validadas o finalizar la práctica. La última sesión queda pendiente de decisión si no se finaliza explícitamente. La finalización anticipada exige confirmar las sesiones que se cancelarán; no elimina registros ni cancela el horario oficial recurrente. Las sesiones con materiales ya entregados deben concluir su control antes de finalizar el conjunto. El inicio requiere preparación, fecha y ventana de 15 minutos antes a 15 minutos después del horario completo. La campana verifica avisos de prácticas próximas cada minuto mientras SIGA está abierto, dentro de los 30 minutos previos; el aviso evita duplicados y abre la sesión correspondiente, indicando si falta preparación.

### Validación y estado
36 suites y 143 pruebas frontend aprobadas; compilación Vite aprobada con los avisos existentes de tamaño de paquete e importación mixta de offlineStore. 27 pruebas backend dirigidas aprobadas, incluidas 15 nuevas de programación, conflictos sin guardados parciales, pertenencia, sesiones extraordinarias, continuidad, asistencia académica, agenda, avisos, reservas recurrentes y migración conservando registros. Comprobación ampliada inicial: 46 aprobadas y cuatro fallos; los cuatro se reprodujeron sin cambios en una copia aislada del commit ced4736 (expectativa de conteo histórico y pruebas con fechas/periodos fijos). No se presentan como corregidos.

Migración aditiva e6f7a8b9c0d1 desde d5e6f7a8b9c0; conserva prácticas existentes sin agruparlas retroactivamente. Confirmados volúmenes persistentes de archivos y PostgreSQL antes de publicar. Publicado el 7 de noviembre de 2026 y verificado a las 09:24 de Ciudad de México (15:24 UTC). GitHub recibió 7d7b6ac y Railway confirmó SUCCESS para backend (87deba67-d534-41c7-8a96-1565715bb064) y frontend (5442b047-c76b-4049-b152-e56ec400868e) de ese commit. El arranque confirmó upgrade d5e6f7a8b9c0 a e6f7a8b9c0d1 y migraciones aplicadas. Web y JavaScript HTTP 200, con programación por sesiones, continuación y revisión de disponibilidad presentes en el paquete publicado. API HTTP 200/healthy con base y almacenamiento correctos. Pendiente: revisión visual autenticada del docente con datos representativos. Pruebas con datos ficticios y base aislada; no se modificaron reservaciones reales. Cambios ajenos conservados y excluidos.

---

## [Preparado, sin publicar] — Horarios requieren laboratorio válido — 2026-11-07

### Problema y comportamiento resultante
El enlace del estado vacío abría la carga masiva sin laboratorio aunque los botones superiores estaban deshabilitados. Una respuesta 422 con objetos de validación se intentaba renderizar directamente y rompía la pantalla. Ahora solo se ofrecen horarios y formularios con un laboratorio presente en la lista disponible; sin laboratorios se explica la falta de asignación y se bloquean las acciones. Se respeta el laboratorio indicado en la URL si está disponible; si no lo está, se solicita seleccionar uno. El calendario del panel se deshabilita sin identificador de laboratorio. Los tres formularios de creación validan también antes del envío y los errores de horarios se convierten a texto con el normalizador existente.

### Validación y estado
34 suites y 136 pruebas frontend aprobadas, incluidas cuatro regresiones para ausencia de laboratorios, laboratorio de URL no disponible, error 422 sin caída de React y calendario sin asignación. Compilación Vite aprobada con avisos existentes de tamaño de paquete e importación mixta de offlineStore. Cambios preparados localmente; no publicados. Sin cambios de backend, permisos, migraciones ni datos. Cambios ajenos conservados. Pendiente: revisión autenticada en producción después de publicar.

---

## Preparado — Acciones de alertas según disponibilidad de datos — 2026-11-06

### Problema y comportamiento resultante
Los botones del bloque de alertas permanecían activos aunque sus indicadores no estuvieran disponibles. Ahora se deshabilitan durante la carga, ante un error o cuando su contador no es un número válido; recuperan su disponibilidad al recibir la respuesta correcta. Los accesos independientes de Acciones frecuentes siguen disponibles para una categoría confirmada, permitiendo continuar trabajando aunque falle el resumen.

Se mantienen los badges de próximos a vencer en ámbar y caducados en rojo exclusivamente para cantidades positivas, con etiquetas explícitas de acción; cero confirmado no genera badges. No cambia inventario, permisos ni categorías reales.

### Validación y estado
33 suites y 132 pruebas frontend aprobadas y compilación Vite aprobada con los avisos existentes de tamaño del paquete e importación mixta de offlineStore. Dos pruebas nuevas cubren bloqueo de botones de alertas, navegación independiente, recuperación al reintentar y badges solo para cantidades positivas; se actualiza la prueba de carga para distinguir navegación de acciones del resumen. Cambios ajenos preservados.

Preparado localmente; no publicado. Incluye la corrección local anterior de identificación del laboratorio. Pendiente: publicación y revisión visual autenticada con datos representativos.

---

## Preparado — Identificación del laboratorio y permanencia de alertas — 2026-11-06

### Problema y comportamiento resultante
La carga de categoría reemplazaba cualquier fallo por una cadena vacía. Eso permitía renderizar un panel sin alertas ni accesos específicos, sin indicar que falló la identificación. Se separan los estados cargando, listo y error, con reintento visible y conservación de la última categoría confirmada del mismo laboratorio. Se normalizan acentos, espacios y la variante Agroindustrial; no se cambia la categoría almacenada ni se infiere Química por el nombre.

Mientras no se identifica el laboratorio, el bloque de cuatro prioridades permanece visible con esqueletos; si falla, termina la carga y muestra indicadores no disponibles y la indicación para reintentar. Sus acciones específicas quedan deshabilitadas hasta confirmar una categoría compatible. Química y Agroindustria conservan alertas y accesos aunque falle la consulta de su resumen. Las respuestas tardías de otro laboratorio se ignoran. La agenda incorpora un contador tanto con registros como con cero confirmado, sin inventar cero ante errores. El resumen conserva tres métricas y ocupa todo el ancho con tres columnas de escritorio.

### Validación y estado
33 suites y 130 pruebas frontend aprobadas y compilación Vite aprobada con los avisos existentes de tamaño del paquete e importación mixta de offlineStore. Ocho pruebas nuevas cubren normalización, error/reintento, conservación de categoría, respuestas tardías, prioridades visibles durante identificación, fallo del resumen y contador de agenda con cero y registros. Sin cambios de backend, datos, migraciones ni permisos. Cambios ajenos conservados.

Preparado localmente; no publicado. La inspección del código confirma el defecto de estados de identificación, pero no demuestra por sí sola qué respuesta recibió la cuenta del usuario durante la incidencia. Pendiente: publicación y revisión visual autenticada con el laboratorio asignado.

---

## [3cafa1c] — Prioridad operativa y distribución del panel — 2026-11-06

### Problema y comportamiento resultante
Se repetían las próximas reservaciones en agenda y resumen, las acciones frecuentes dejaban espacio desigual y la criticidad dependía demasiado del color. Se elimina la métrica duplicada: el resumen conserva activos, préstamos e incidentes. Las alertas positivas explicitan Preparar materiales, Planificar reposición, Revisar vencimiento o Revisar antes de usar; se conserva ámbar para pendientes y rojo para caducados.

Las acciones frecuentes usan cuatro columnas en escritorio, dos en tableta y una en móvil, con botones uniformes. Se alinean títulos y contadores y se mejora contraste de No disponible. El aviso de error reduce márgenes y relleno y deja el folio como información secundaria; al reintentar se muestran esqueletos y al fallar termina la carga. Los accesos de navegación independientes continúan disponibles.

### Validación y publicación
31 suites y 122 pruebas frontend aprobadas y compilación Vite aprobada con los avisos existentes de tamaño del paquete e importación mixta de offlineStore. Dos pruebas nuevas cubren las etiquetas operativas, la ausencia de reservaciones duplicadas y la transición de reintento a carga sin bloquear navegación. Sin cambios de backend, permisos, migraciones ni datos. Cambios ajenos conservados y excluidos.

Publicado el 6 de noviembre de 2026 y verificado a las 23:14 de Ciudad de México (7 de noviembre, 05:14 UTC). Railway confirmó SUCCESS para backend (`08cdb3fe-cbc9-49a1-990d-d9718b877be7`) y frontend (`20913119-ac43-413c-a5f2-76c36abda770`) del commit `3cafa1c`. Web, JavaScript y CSS HTTP 200; etiquetas de criticidad y reposición presentes, y cuadrícula de acciones de cuatro columnas comprobada en CSS publicado. API HTTP 200/healthy. La revisión visual autenticada queda pendiente con el responsable. Esta mejora no atribuye ni corrige una causa nueva del fallo de carga de alertas.

---

## [e556745] — Jerarquía visual y estados del panel operativo — 2026-11-06

### Problema y comportamiento resultante
Las alertas y métricas repetían tarjetas con el mismo peso visual y enlaces verdes, dificultando distinguir prioridades. Por atender ahora es una franja unificada con separadores, cifras neutras cuando no hay pendientes, ámbar para atención y rojo para caducados. Los insumos afectados quedan en detalles desplegables. Se reduce el encabezado y los textos secundarios, y la agenda precede al resumen operativo compacto y a las acciones frecuentes.

Las acciones usan botones pequeños de borde fino o fondo suave; el verde sólido se reserva para revisar solicitudes cuando hay pendientes. Los estados de carga tienen esqueletos, con animación desactivada si el usuario prefiere movimiento reducido. Los errores terminan la carga con un aviso de sistema, reintento y folio si el servidor lo proporciona; los ceros reales permanecen como números. El diseño adapta separadores y columnas a tabletas y teléfonos y conserva foco visible en botones.

### Validación y publicación
31 suites y 120 pruebas frontend aprobadas y compilación Vite aprobada con los avisos existentes de tamaño del paquete e importación mixta de offlineStore. Dos pruebas nuevas verifican transición de carga a cero confirmado, error con folio sin carga indefinida y orden de secciones; se mantienen las comprobaciones de acciones y destinos. Sin cambios de backend, migraciones, permisos ni datos. Los registros disponibles no mostraron un fallo reciente de la consulta de alertas; su causa no se considera diagnosticada ni corregida con este cambio visual. Cambios ajenos conservados y excluidos.

Publicado el 6 de noviembre de 2026 y verificado a las 23:04 de Ciudad de México (7 de noviembre, 05:04 UTC). Railway confirmó SUCCESS para backend (`11eb5f28-a417-418a-baf2-b33a4c3057d9`) y frontend (`09fad198-ba43-4e0a-85d4-99c7864c3066`) del commit `e556745`. Web, JavaScript y CSS HTTP 200; estilos publicados de franja unificada, botones y esqueletos, y folio en el componente. API HTTP 200/healthy. La revisión autenticada de apariencia y una eventual repetición del error de alertas quedan pendientes con el responsable.

---

## [3b5f530] — Panel operativo de Química y Agroindustria — 2026-11-06

### Problema y comportamiento resultante
El panel mostraba ceros ambiguos, no distinguía errores de consulta y repetía enlaces generales sin priorizar preparación ni insumos. Ahora presenta prácticas pendientes de preparar, insumos en mínimo o sin existencias, reactivos por vencer de hoy a 30 días e insumos caducados, con conteos separados, muestra de hasta cinco registros afectados y enlaces a las listas filtradas del laboratorio. La caducidad usa la fecha de Ciudad de México y excluye inactivos.

Las métricas explican ausencia de registros o pendientes; las consultas fallidas muestran guiones, mensajes y reintento, sin convertirse en cero ni agenda vacía. Se controla la respuesta vigente al cambiar laboratorio. La agenda ofrece Ver calendario completo y los accesos frecuentes abren solicitudes pendientes, entradas de insumos, préstamos activos y mantenimiento. Agregar primer activo abre el formulario solo con permiso inventario:write; Registrar primer insumo abre su captura. Las rutas conservan el laboratorio seleccionado y los enlaces a insumos desplazan a la sección correspondiente después de cargarla. No se agrega creación de reservaciones desde el panel ni se amplían permisos.

### Validación y publicación
31 suites y 118 pruebas frontend aprobadas; 17 pruebas backend dirigidas aprobadas. Nuevas pruebas verifican ceros explicados, fallos/reintento, destinos con contexto, límites de caducidad hoy/30/31 días, stock mínimo, insumos inactivos y aislamiento de laboratorio. Compilación aprobada con los avisos existentes de tamaño del paquete e importación mixta de offlineStore. Sin migraciones ni modificación de inventarios reales; cambios previos de otros módulos preservados y excluidos.

Publicado el 6 de noviembre de 2026 y verificado a las 22:22 de Ciudad de México (7 de noviembre, 04:22 UTC). Railway confirmó SUCCESS para backend (`be9dfaf8-a615-453f-b928-adc04703ac71`) y frontend (`cf103622-6b30-4ae3-9f6d-a8f6846b8482`) del commit `3b5f530`. Web y paquete JavaScript HTTP 200 con pendientes de preparar, reactivos por vencer y reintento de alertas; API HTTP 200/healthy. Las pruebas funcionales usan datos ficticios en base aislada. Pendiente: revisión visual autenticada del responsable con el inventario real.

---

## [217cd4a] — Menú de prácticas según actividad del docente — 2026-11-06

### Problema y comportamiento resultante
El menú mostraba Seguimiento de prácticas a todos los docentes aunque nunca utilizaran Química o Agroindustria. Ahora se consulta únicamente si la cuenta tiene alguna práctica de esos laboratorios, incluyendo finalizadas y canceladas de cualquier periodo. La opción se oculta sin registros y aparece después de guardar la primera práctica, sin depender de carrera, departamento o periodo seleccionado.

La consulta devuelve solo un indicador de la cuenta autenticada. La navegación se actualiza al guardar prácticas, volver a enfocar la ventana y navegar. No hereda el indicador al cambiar de cuenta o función; mantiene el acceso ya confirmado ante fallos transitorios para la misma cuenta. El menú de responsables y los permisos del servidor conservan su funcionamiento. Ocultar la opción es una adaptación de navegación, no una prohibición de acceso directo.

### Validación y publicación
30 suites y 115 pruebas frontend aprobadas; cinco pruebas dirigidas del indicador aprobadas tras el ajuste final de conservación de estado. Ocho pruebas backend de seguimiento aprobadas, incluidas cuatro nuevas de visibilidad sin práctica propia, historial cancelado de ambas categorías sin filtro de periodo y rol responsable. Compilación frontend aprobada con avisos existentes de tamaño del paquete e importación mixta de offlineStore. Sin migraciones ni cambios de datos; cambios ajenos conservados y excluidos.

Publicado el 6 de noviembre de 2026 y verificado a las 21:17 de Ciudad de México (7 de noviembre, 03:17 UTC). Railway confirmó SUCCESS para backend (`f370665d-11b4-4ee3-af47-bb2157e7fe5a`) y frontend (`28d8d3aa-543c-422a-94c4-4399da0cbbc0`) del commit `217cd4a`. Web y paquete JavaScript HTTP 200 con consulta de visibilidad y actualización al guardar; API HTTP 200/healthy y acceso anónimo rechazado con HTTP 401. Validación funcional con datos ficticios en base aislada. Pendiente: revisión visual autenticada con las cuentas docentes reales.

---

## [9a359a4] — Seguimiento de prácticas con historial y paginación — 2026-11-06

### Problema y comportamiento resultante
El seguimiento mezclaba solicitadas y canceladas en tarjetas extensas; el listado anterior se limitaba a las últimas 200 prácticas. Se incorpora una consulta paginada en servidor y una vista inicial Activas (solicitadas, preparadas, en curso), separada de Historial (finalizadas y canceladas). No se eliminan ni reclasifican registros anteriores.

Cada fila muestra título, materia, grupo, fecha y estado con color diferenciado; Ver detalle despliega objetivos, materiales y las acciones existentes de preparación, asistencia, incidentes y reporte. Se agregan búsqueda por práctica/materia/grupo, filtros de periodo, estado y rango de fechas, limpieza de filtros, contadores y páginas de diez prácticas. Los filtros se aplican explícitamente para evitar consultas por cada tecla. El aviso de próxima práctica y las reservaciones que ya tienen seguimiento se calculan independientemente de la página seleccionada. Se conserva la consulta anterior por compatibilidad y se mantienen los permisos por docente/laboratorio.

### Validación y publicación
29 suites y 110 pruebas frontend aprobadas; 13 pruebas backend dirigidas aprobadas. Cuatro pruebas nuevas backend cubren paginación, historial de 205 registros, filtros y aislamiento de usuarios/laboratorios. Tres pruebas nuevas frontend cubren filas compactas, detalle, historial, filtros, páginas y preparación de materiales por el responsable. Compilación aprobada con los avisos existentes de tamaño del paquete e importación mixta de offlineStore. Sin migraciones ni modificación de datos históricos; cambios ajenos conservados y excluidos.

Publicado el 6 de noviembre de 2026 y verificado a las 20:57 de Ciudad de México (7 de noviembre, 02:57 UTC). Railway confirmó SUCCESS para frontend (`2ca8de0d-a5c8-4e62-af32-188c15fabb6b`) y backend (`e5202c36-518d-4299-8a3b-12237ae7847c`) del commit `9a359a4`. Web y paquete JavaScript HTTP 200 con historial, paginación y nueva consulta; API HTTP 200/healthy y seguimiento protegido con HTTP 401 para acceso anónimo. Las comprobaciones funcionales utilizan datos ficticios en base aislada. Pendiente: revisión visual autenticada del docente; no se modifican sus prácticas para probar.

---

## [419eedd] — Error al guardar prácticas y CORS — 2026-11-06

### Problema y causa verificada
Al reservar con práctica, la reserva se creaba pero el POST de práctica respondía HTTP 500; el cliente cancelaba la reserva y mostraba Network Error. El registro persistente del servidor confirmó UndefinedColumn en incidentes_practica.activo_id durante la serialización de la respuesta. El modelo incluía esa referencia al equipo, pero las migraciones publicadas no creaban la columna. Las pruebas basadas en create_all de los modelos no reproducían esa diferencia.

### Corrección
Nueva migración d5e6f7a8b9c0 desde c4d5e6f7a8b9: agrega activo_id nullable y su clave foránea a activos conservando los incidentes previos. No cambia registros históricos ni restaura la base. La creación de práctica prepara su respuesta antes del commit para evitar confirmar una operación cuya respuesta falla. CORS ahora envuelve los demás middleware, manteniendo orígenes y permisos existentes, de modo que los errores puedan llegar al navegador con mensaje y folio.

### Validación y publicación
24 pruebas backend aprobadas: creación real con materiales y notificación, fallo de respuesta sin commit, migración de tabla antigua conservando registros, CORS de error interno en la aplicación real, catálogo de materiales y controles de seguridad existentes. Validación con datos ficticios y base aislada; no se crean ni cancelan reservaciones reales para probar. Cambios previos de otros módulos conservados y excluidos de esta entrega.

Publicado el 6 de noviembre de 2026 y verificado a las 20:35 de Ciudad de México (7 de noviembre, 02:35 UTC). Railway confirmó SUCCESS para backend (`f3ce4984-08ad-4c47-b689-5c9274f019ae`) y frontend (`a907afa0-74b9-4806-a8f0-1538111684e3`) del commit `419eedd`. El arranque del backend confirmó upgrade c4d5e6f7a8b9 a d5e6f7a8b9c0 y migraciones aplicadas. Web y salud de API HTTP 200/healthy; preflight POST HTTP 200 con el origen autorizado, y rechazo anónimo HTTP 401 también con CORS. No se eliminan automáticamente los registros del intento fallido del usuario. La confirmación funcional autenticada en producción queda pendiente del reintento del docente.

---

## [3eac2a6] — Validación inmediata de fecha del horario — 2026-11-06

### Problema y comportamiento resultante
Era posible elegir una fecha de otro día de la semana y llenar la reservación y la práctica antes de conocer el error. Se comparte un campo de fecha entre la reservación docente, actividades institucionales, fecha de práctica y reservación administrativa. El calendario nativo utiliza un mínimo correspondiente a la próxima fecha del horario y pasos de siete días; la escritura manual se valida de inmediato con un aviso junto al campo. Se muestra además la fecha completa con día y mes.

Una fecha incorrecta bloquea Reservar y abrir/editar la práctica; una fecha de práctica incorrecta bloquea su continuación. Corregirla conserva los datos capturados. Se valida de nuevo al enviar y se conserva la validación del backend. Los cálculos de fecha evitan desplazamientos de día por zona horaria y usan el día actual de Ciudad de México. La validación de días lectivos y autorizaciones institucionales sigue en el servidor; esta mejora restringe el día del horario y fechas pasadas.

### Validación y publicación
28 suites y 107 pruebas frontend aprobadas. Cinco pruebas nuevas verifican miércoles frente a sábado, bloqueo inmediato, conservación de materia/grupo/práctica, cómputo y actividad institucional, mínimos semanales y cambios de mes/año. Compilación aprobada con los avisos existentes de tamaño de paquete e importación mixta de offlineStore. Sin cambios de backend, esquema ni datos; cambios ajenos del árbol conservados y excluidos.

Publicado el 6 de noviembre de 2026 y verificado a las 20:19 de Ciudad de México (7 de noviembre, 02:19 UTC). GitHub recibió `3eac2a6`; Railway confirmó SUCCESS para frontend (`cffba1ed-631f-45ae-aa0b-13a688e67d46`) y backend (`2c71b52c-10b9-42b0-b841-6b66c81058b3`) con ese commit. Web y paquete JavaScript HTTP 200, con aviso de día incorrecto y bloqueo de fecha incluidos; API HTTP 200 y healthy. Pruebas con datos ficticios, sin reservaciones reales. La presentación del calendario nativo depende del navegador; min/step y la validación inmediata del campo se complementan. Pendiente: revisión visual autenticada en el navegador del docente.

---

## [6d054fc] — Materiales de práctica desde existencias — 2026-11-06

### Problema y comportamiento resultante
La captura de materiales no permitía buscar ni distinguir un catálogo vacío de una consulta fallida; tampoco ofrecía los equipos del inventario patrimonial. Se agrega un catálogo docente del laboratorio seleccionado con insumos activos y bienes activos validados, sin datos privados patrimoniales.

El selector compartido de reservaciones y captura de prácticas permite buscar por nombre, código de inventario o CAS, filtrar materiales/reactivos/equipos, mostrar solo disponibles y actualizar existencias. Los insumos caducados, agotados, equipos no operativos o prestados se muestran sin disponibilidad al ampliar el filtro. Mantiene las selecciones al filtrar y advierte faltantes sumando renglones del mismo material. Distingue errores, carga, ausencia de registros y ausencia de coincidencias, con reintento.

La captura libre permanece como pendiente de confirmación. Los equipos se identifican por código en descripción y nota de la solicitud; se conserva el flujo de confirmación por el responsable y se muestran sus notas en el seguimiento. Consultar y solicitar no descuenta ni aparta stock. La disponibilidad es orientativa al momento de consulta, no una garantía para la fecha futura. No se agregan préstamos automáticos ni un vínculo patrimonial nuevo en la base. Al reutilizar el selector en la captura de seguimiento se corrige también el envío de su lista de materiales, que utilizaba un nombre de variable incorrecto.

### Validación y publicación
27 suites y 102 pruebas frontend aprobadas, incluidas búsquedas, filtros, faltantes acumulados, recuperación de errores y envío de referencia del equipo. Siete pruebas nuevas backend aprobadas: aislamiento por laboratorio, permisos/autenticación, exclusión de datos privados, caducidad, mantenimiento, préstamos y consulta sin descuentos. Compilación frontend aprobada con los avisos existentes de tamaño de paquete e importación mixta de offlineStore. Sin migraciones ni modificación de datos reales. Cambios previos de otros módulos conservados y excluidos de esta entrega.

Publicado el 6 de noviembre de 2026, verificado a las 20:03 de Ciudad de México (7 de noviembre, 02:03 UTC). GitHub recibió `6d054fc`; Railway confirmó SUCCESS para frontend (`077b5d27-090b-483f-89ae-82cbc9f77e71`) y backend (`5efc0034-69fb-46b6-abf9-e742d0dd7e0d`) con ese commit. Web y paquete JavaScript HTTP 200; paquete con búsqueda, filtro y actualización de existencias. API HTTP 200 y healthy; el nuevo catálogo rechaza acceso anónimo con HTTP 401. La validación funcional utiliza datos ficticios en base aislada; no se crean solicitudes reales. Pendiente: revisión visual autenticada con el inventario real del laboratorio.

---

## [30044d1] — Captura de prácticas al reservar — 2026-11-06

### Problema y comportamiento resultante
El formulario completo de práctica saturaba la reservación del docente en Química y Agroindustria. Marcar la opción ahora abre un paso dedicado dentro de la misma ventana, con nombre, fecha, objetivo, procedimiento, materiales del catálogo o libres, cantidades, unidades y seguridad. Los materiales disponen de más espacio y la ventana ajusta su altura al dispositivo.

Guardar práctica y continuar regresa al horario con un resumen y la opción Editar práctica. Conserva materia, grupo, duración y fecha de la reservación; todavía no envía solicitudes ni aparta el horario. Cancelar la captura inicial regresa sin activar la práctica; cancelar una edición recupera los datos aceptados previamente. Reservar confirma la reserva y su práctica mediante el flujo existente. Se valida nombre, fecha compatible y cantidades antes de continuar y nuevamente al reservar. Cómputo conserva sus requerimientos actuales.

### Validación y publicación
26 suites y 98 pruebas frontend aprobadas, incluidas cinco pruebas nuevas del flujo; compilación Vite aprobada con avisos de tamaño del paquete e importación mixta de offlineStore. Sin cambios de backend, esquema ni datos. Se preservaron los cambios previos de otros módulos y archivos locales, excluidos de esta entrega.

Publicado el 6 de noviembre de 2026 y verificado a las 19:38 de Ciudad de México (7 de noviembre, 01:38 UTC). GitHub recibió el commit `30044d1`; Railway confirmó SUCCESS en frontend (`5cf19527-8de2-4d1d-9dff-ff435a26bdb0`) y backend (`67faab4f-6fca-42c9-b381-53b1b5822f45`), ambos del mismo commit. Web, paquete JavaScript publicado y salud de API responden HTTP 200; el paquete contiene el nuevo paso y su botón de continuación. API healthy con base de datos y almacenamiento correctos. La prueba funcional utiliza datos simulados y no crea reservaciones reales. Pendiente: revisión visual del docente con su cuenta y sus datos.

---

## [0c3ff7c] — Flujo de clase y laboratorio — 2026-11-05

### Problema y decisión
Desde el horario se podía cerrar la asistencia y después iniciar el laboratorio desde Reservaciones. Se coordinan ambos registros conservando sus responsabilidades y la asistencia existente.

### Cambios
- Reservaciones crea o reutiliza la clase académica del día y la vincula explícitamente a la sesión de laboratorio. Bloquea iniciar otra sesión si la clase está cerrada, no impartida o en corrección, incluso si el cliente omite el identificador académico o solicita uso libre.
- El horario consulta el estado actual de una clase existente. Para uso de equipos, una reservación faltante produce un aviso en lugar de omitir silenciosamente el laboratorio. La modalidad explícita `SOLO_AULA` mantiene su recorrido académico.
- El cierre docente desde el laboratorio permite revisar equipos y registrar observaciones, y continúa a asistencia y tema. La confirmación académica cierra ambos registros. El cierre directo del laboratorio vinculado se bloquea mientras la asistencia siga abierta.
- Si la clase ya estaba finalizada, Reservaciones dirige a su registro con una explicación, sin iniciar equipos ni modificar asistencias anteriores.
- Se incorporan esta bitácora, una guía de continuidad y una instrucción de lectura para futuras sesiones de trabajo.

### Validación y publicación
Validación final: 7 pruebas nuevas de integración backend aprobadas, 25 suites y 93 pruebas frontend aprobadas, compilación frontend aprobada. La comprobación ampliada de sesiones y docencia tuvo 29 aprobadas y cuatro fallos ya presentes en los registros de la versión original (periodos, historial y fecha de una capacitación); no se presentan como corregidos. No requiere migración de esquema ni modificación de registros históricos.

Publicado el 5 de noviembre de 2026 y verificado a las 20:17 UTC. Railway confirmó SUCCESS para backend (`977ee23e-9ba9-4a71-a52e-f2ed5a0a3293`) y frontend (`05f4dc8b-9547-4a7e-aa4c-59a008301d13`), ambos del commit `0c3ff7c`. Acceso web y API con HTTP 200, salud healthy y seis archivos preservados con SHA-256 coincidente. No se alteraron asistencias reales para comprobar producción: el flujo funcional se validó con datos de prueba aislados.

Alcance: el recorrido integrado de una reservación académica pertenece al docente titular de la carga; no se añadió delegación de captura de asistencia a suplentes. Las sesiones independientes conservan su cierre de laboratorio. La inspección de equipos y las observaciones de entrega se mantienen; la operación institucional de registro sin equipos utiliza la modalidad `SOLO_AULA` configurada en el horario.

## [554e994] — Asistencia online y copia offline — 2026-11-05

Se corrigió un aviso falso de falta de conexión cuando la lista llegaba del servidor pero fallaba su copia cifrada por estar bloqueada. Un fallo opcional de caché ya no duplica cambios de asistencia confirmados. Validación: 11 pruebas dirigidas y compilación aprobadas; despliegues frontend y backend verificados, API saludable y seis archivos preservados comprobados por SHA-256. Publicado.

## [25cff5a] — Remediación de seguridad y persistencia — 2026-11-05

Sesiones persistentes y revocables, controles de acceso a laboratorios y WebSocket, límites de cargas e importaciones, cifrado offline, QR local, cabeceras CSP/HSTS y actualización de dependencias. Frontend migrado a Vite. Archivos preservados antes de configurar el volumen persistente y verificados después del despliegue.

Validación registrada: 48 pruebas finales de seguridad/autenticación aprobadas y 85 pruebas del frontend aprobadas durante la remediación; 12 fallos generales del backend confirmados también en la versión original. Auditoría npm: cero avisos críticos, altos o moderados y cinco bajos de herramientas de pruebas. Publicado y verificado; las sesiones antiguas requirieron nuevo acceso. Esta entrada resume trabajo ya realizado y no constituye una auditoría exhaustiva.

## [1.0.0] — Mayo 2026

Primera versión completa del sistema. Todos los módulos core implementados.

### Módulo 1 — Autenticación y Roles
- `POST /auth/login` — devuelve JWT (8h de expiración)
- `GET /auth/me` — perfil del usuario autenticado
- Middleware `require_roles()` para protección de endpoints
- `AuthContext.jsx` — estado global de sesión con `useAuth()` hook
- `useApi.js` — Axios con interceptor JWT automático y redirect en 401
- Seed automático del primer `SUPER_ADMIN` al iniciar la app
- Página `Login.jsx` con redirección por rol

### Módulo 2 — Gestión de Laboratorios
- CRUD completo: laboratorios + PCs individuales
- Estados de PC: `OPERATIVO / MANTENIMIENTO / DAÑADO / BAJA`
- `LaboratorioDetalle.jsx` — grid visual de asientos por laboratorio
- `AdminLayout.jsx` — sidebar con navegación lateral por módulo

### Módulo 3 — Gestión de Usuarios
- CRUD usuarios con roles (`SUPER_ADMIN / LAB_ADMIN / DOCENTE`)
- Asignación de laboratorio al LAB_ADMIN
- Importación masiva desde Excel (plantilla oficial UTECAN)
- Importación de docentes desde plantilla institucional
- Búsqueda con `AutocompleteInput` + filtros por rol y estado
- Selección múltiple + desactivación masiva con confirmación
- Reset de contraseña con generación automática

### Módulo 4 — Horarios y Reservaciones
- Slots de horario por laboratorio + cuatrimestre académico
- Grid semanal con **drag-select** de múltiples celdas
- Estados: `LIBRE / RESERVADO / BLOQUEADO / EN_DISPUTA`
- Resolución de conflictos entre docentes
- Períodos académicos: ENE-ABR / MAY-AGO / SEP-DIC
- `TimeGrid.jsx` — componente grid reutilizable (Horarios + Reservaciones)
- Celdas EN_DISPUTA: `animate-pulse` + rayas diagonales para accesibilidad daltónica

### Módulo 5 — Sesiones de Clase
- Inicio de sesión desde reservación confirmada
- Asignación de alumnos a PCs por matrícula o nombre (búsqueda en tiempo real)
- Reporte de incidencias por PC durante la sesión activa
- Mapa de PCs en tiempo real con **WebSocket** (`/ws/mapa/{sesion_id}`)
- `ConnectionManager` en `ws/mapa.py` — broadcast a todos los clientes de la sesión
- Finalización de sesión con observaciones y cierre de asignaciones

### Módulo 6 — Inventario de Activos
- Activos tecnológicos con código auto-generado (`INV-YYYY-NNNN`)
- 8 categorías: COMPUTADORA / IMPRESORA_3D / BRAZO_ROBOTICO / SCANNER / IOT / HERRAMIENTA / MOBILIARIO / OTRO
- Importación masiva Excel con validaciones de formato
- Vista grid y tabla intercambiable
- Filtros: laboratorio, categoría, estado

### Módulo 7 — Préstamos de Equipos
- Registro con tipo receptor: alumno / docente / personal / externo
- Búsqueda de activos con autocompletado por nombre y código
- Devoluciones con fecha límite y alertas de vencimiento
- Estados: `ACTIVO / VENCIDO / DEVUELTO`

### Módulo 8 — Mantenimiento
- **Tab Kanban**: tarjetas de incidentes en 3 columnas (Reportados → En Revisión → Reparados)
- **Tab Preventivo**: programación con periodicidad Semanal / Mensual / Trimestral / Semestral / Anual
- **Tab Historial**: timeline de intervenciones por equipo
- Auto-detección de laboratorio para LAB_ADMIN
- Modelos nuevos: `MantenimientoPreventivo`, `HistorialMantenimiento`

### Módulo 9 — Catálogo Académico
- `CatalogoAlumno`: matrícula, carrera, cuatrimestre, grupo, periodo
- `CatalogoMateria`: código, nombre, carrera, cuatrimestre oficial
- Importación masiva Excel para ambas entidades
- Base de datos de alumnos para búsqueda en sesiones de clase

### Módulo 10 — Reportes Mensuales
- Resumen ejecutivo por laboratorio + mes + año
- KPIs: sesiones totales, horas de uso, reservaciones, incidencias, alumnos atendidos
- Top 5 docentes por horas de uso
- Top 5 PCs con más incidencias reportadas

### Módulo 11 — Notificaciones
- Modelo `Notificacion` con campos: titulo, mensaje, tipo, leida, fecha
- `NotificacionesBell.jsx` — campana en navbar con badge contador (polling 30s)
- Integración automática en: creación de reservaciones, préstamos vencidos, mantenimiento
- Servicio SMTP opcional (`services/email.py`) configurable vía `.env`

### UI — Dark Glassmorphism Theme (refactor completo)
- CSS variables globales definidas en `frontend/public/index.html`:
  `--bg`, `--surface`, `--surface-2`, `--border`, `--blue`, `--emerald`, `--glass-bg`
- Clases utilitarias globales: `.glass`, `.glass-sm`, `.glass-dark`, `.input-dark`,
  `.btn-blue`, `.btn-emerald`, `.btn-ghost`, `.nav-active`, `.nav-item`
- **`SelectDark.jsx`** — dropdown 100% custom en React:
  - Fondo: `rgba(15,23,42,0.97)` + `backdrop-filter: blur(12px)`
  - Sin borde negro del OS — usa `rgba(255,255,255,0.10)`
  - Hover: `rgba(59,130,246,0.18)` + borde izquierdo 2px `#3b82f6`
  - Texto: `text-slate-300` → `text-white` en hover
  - Navegación por teclado: ArrowUp/Down/Enter/Escape
  - Checkmark SVG en opción seleccionada activa
  - Click-outside detectado con `useRef` + `mousedown` listener
  - Reemplaza **todos** los `<select>` nativos en la aplicación
- **`ModalConfirmar`** — componente de confirmación dark (elimina `window.confirm()`):
  - `fixed inset-0 bg-black/70 backdrop-blur-sm` + `.glass rounded-2xl`
  - Botón Aceptar con degradado rojo: `linear-gradient(135deg,#ef4444,#dc2626)`
- `ToastContext.jsx` — sistema de toasts global (éxito / error / info)
- Animaciones: `fadeUp`, `slideInRight`, `slideInUp`, `spin`, `pulse`, `disputaPulse`
- Scrollbar personalizada (5px, `#334155`)
- Safe-area insets para móvil con notch

### PWA
- `manifest.json` — nombre, íconos, colores
- `sw.js` — Service Worker cache-first
- Íconos: 16, 32, 192, 512px + apple-touch-icon 180px
- Safe-area insets: `env(safe-area-inset-bottom/left/right)`

### Scripts de Windows
- `INICIAR_LABCONTROL.bat` — levanta backend + frontend en terminales separadas
- `DETENER_LABCONTROL.bat` — mata los procesos
- `AGREGAR_AL_INICIO_WINDOWS.bat` / `QUITAR_DEL_INICIO_WINDOWS.bat` — autostart

### Infraestructura
- `docker-compose.yml` — backend `:8000` + frontend `:3000`
- `.env.example` — plantilla completa de configuración
- `.gitignore` — Python, venv, .env, *.db, node_modules, build, logs, IDE, OS

---

## Próximas versiones (backlog)

### [1.1.0] — Pendiente
- [ ] Portal del Alumno (ver asignación de PC activa)
- [ ] Notificaciones push via n8n + Telegram Bot
- [ ] Exportar reportes a PDF

### [1.2.0] — Pendiente
- [ ] Solicitud de laboratorio alternativo (inter-laboratorio)
- [ ] Dashboard docente con historial personal
- [ ] Calendario global de todos los labs

### [2.0.0] — Futuro
- [ ] PostgreSQL en producción
- [ ] CI/CD con GitHub Actions
- [ ] Login de alumnos para ver asignación activa
- [ ] Modo oscuro/claro toggle
# 2026-12-17 — Evaluaciones y encuestas: cierre QA de candidata

- Problema: faltaba cerrar la validación limpia y mostrar en administración las responsabilidades institucionales acumulables.
- Resultado: el selector admite perfiles técnicos y responsabilidades adicionales; la elegibilidad conserva coincidencia OR y deduplicación por usuario.
- Validación: PostgreSQL `18.7` aislado desde cero, migración `f1a2b3c4d5e7`, encuesta inicial `BORRADOR` con exactamente 19 preguntas, cero participaciones/respuestas; recorrido sintético con selección múltiple, duplicado `409`, resultados, Excel `200` y cierre; concurrencia independiente `200/409`, una participación, 21 respuestas y cero huérfanas.
- Publicación: no publicada ni enviada a remoto. La encuesta institucional permanece en `BORRADOR`.
- Pendientes: confirmar mediante consultas de solo lectura el SHA y la salud de LabControl/dazzling-trust; ejecutar el respaldo Nivel 3 únicamente dentro de la ventana autorizada.
