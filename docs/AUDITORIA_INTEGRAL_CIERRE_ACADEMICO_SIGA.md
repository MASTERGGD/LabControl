# Auditoría integral del cierre académico de SIGA UTECAN

Fecha de revisión: 8 de diciembre de 2026. Rama local `codex/beneficios-reinscripcion`, HEAD `79cd49bb5104281bc286755dd66ab7898fc64639`. El árbol ya tenía cambios locales en Docencia, permisos, sesiones y pruebas, entre otros. La revisión describe ese árbol, con referencias a sus líneas locales. La equivalencia con Railway queda sin acreditar. La auditoría se limita a documentación y pruebas sintéticas aisladas.

## 1. Resumen ejecutivo

SIGA registra por separado la confirmación docente y el cierre administrativo. El cierre definitivo exige resolver todas las cargas que selecciona el tablero y atender sesiones y prácticas de laboratorio detectadas. El estado de cierre habilita la aplicación posterior de promociones. **Confirmar una carga acredita una acción del docente bajo las validaciones actuales. El cumplimiento de todas las sesiones programadas requiere evidencia adicional.**

Los riesgos principales son la evidencia incompleta de la confirmación, la cobertura de cargas históricas, la posibilidad de dar por resuelta administrativamente una carga con clases académicas abiertas y la coordinación parcial de escrituras concurrentes. La prioridad propuesta es acreditar la integridad del expediente de cierre antes de agregar exportaciones o adoptar nuevos requisitos académicos.

## 2. Arquitectura y permisos

| Pieza | Implementación y responsabilidad |
| --- | --- |
| Periodo, confirmación y revisión | [modelos de cierre](../backend/models/cierre_academico.py#L13). Un cierre por periodo, una confirmación por cierre y carga, una revisión por carga y fecha. JSON para resumen, historial de revisión y reporte final. |
| API de cierre | [router](../backend/routers/cierre_academico.py#L336). GET y PUT de periodo, POST por carga para confirmar, cierre administrativo, reapertura, solicitud y decisión de revisión. POST de ventanas extraordinarias. |
| Calendario | [router](../backend/routers/calendario_academico.py#L79) y [servicio](../backend/services/calendario_academico.py#L11). Eventos, publicación, historial y reglas de fecha. |
| Docencia | [validadores de periodo y carga](../backend/routers/docencia.py#L385) y [edición versionada](../backend/routers/docencia.py#L1140). Registro de clase, captura extemporánea, asistencia, bitácora, reposición y sincronización. |
| División | [Calendario oficial](../frontend/src/pages/academico/CalendarioAcademico.jsx#L540), pestañas Fechas, Cierre y Regularización. |
| Docente | [Mi horario docente](../frontend/src/pages/docente/MiHorarioDocente.jsx#L719), Mis pendientes, Historial de clases y captura de asistencia. |
| Laboratorio y promoción | [selección de bloqueos](../backend/routers/cierre_academico.py#L227), [prácticas](../backend/routers/practicas_laboratorio.py#L677), [aplicación de promociones](../backend/routers/servicios_escolares.py#L1719). |

| Actor | Lectura y acciones respaldadas por el código |
| --- | --- |
| División autorizada y Super Admin | Consulta general, transiciones, decisión de revisiones, ventanas extraordinarias, cierre administrativo, reapertura y descarga del reporte final. El permiso efectivo incluye responsable de División o permisos departamentales de materias o División. |
| Docente | Consulta de sus cargas, confirmación de carga propia y solicitud para sesión vencida elegible. La decisión de regularización rechaza a un docente decidiendo su propia solicitud aun si tiene el permiso administrativo. |
| Laboratorio | Atiende sesiones, prácticas y recursos mediante sus rutas y permisos; el cierre académico consulta su estado. |
| Servicios Escolares | Resuelve y aplica promociones por su módulo y permisos. Aplicar requiere origen cerrado. |
| Tutoría | Atiende reportes, canalizaciones e informes mediante su flujo. El cierre cuenta reportes de tutoría vinculados, como señal de seguimiento. |

El [permiso efectivo](../backend/services/user_permissions.py#L205) acredita pertenencia y atribución departamental. Los selectores generales del cierre filtran por periodo y, en vista docente, por propietario. No se observa restricción por programa dentro de esos selectores administrativos. El alcance institucional esperado requiere ratificación. El GET de un cierre existente devuelve un resumen reducido a usuarios autenticados ajenos a la administración, con sus propias cargas si las tienen y metadatos generales del periodo. Conviene decidir si dicho acceso es intencional.

## 3. Flujo y operaciones

```mermaid
flowchart LR
    A[Periodo en curso] -->|Fecha de fin superada| B[Pre-cierre]
    B -->|División fija ventana| C[Confirmación docente]
    C -->|Docente confirma su carga| C
    C -->|Plazo vencido: resolución administrativa| C
    C -->|Cargas resueltas y laboratorio sin bloqueos| D[Cierre definitivo]
    D --> E[Servicios Escolares aplica promociones]
    D -->|Motivo y plazo por carga| F[Reapertura individual]
    F -->|Corrección y reconfirmación| D
```

| Etapa | Interfaz y validación de servidor |
| --- | --- |
| En curso | La vista abre en Fechas. Se puede consultar el resumen por GET y la regularización elegible para el periodo vigente. El tablero de Cierre muestra la fecha habilitante y el CTA cuando se supera. El filtro detallado se alimenta incluso antes de confirmar, si existen cargas. |
| Pre-cierre | La API únicamente permite avanzar desde En curso, después de la fecha habilitante. El botón siguiente configura la ventana. No se encontró un bloqueo general de capturas, edición de cargas o altas por el solo estado Pre-cierre; las rutas de Docencia aplican sus propias condiciones. |
| Confirmación | Fecha inicial y final inclusivas para confirmar. Puede ampliarse solo el final y queda historial. Una carga resuelta bloquea operaciones que pasan por el validador de carga. El cierre definitivo puede hacerse durante la ventana si todo está resuelto. |
| Resolución administrativa | Permiso de División, carga activa de clase y día posterior al fin de la ventana. Motivo obligatorio, folio opcional. La API rechaza volver a resolver una carga ya resuelta. |
| Definitivo | El botón y el servidor comprueban cargas pendientes y laboratorio. Se archivan reservas programadas del periodo y se cierra el calendario. El servidor vuelve a entregar el cierre existente ante una repetición, sin regenerar el reporte. |
| Reapertura | Se cambia una confirmación individual a REABIERTA por motivo y plazo. El periodo sigue CERRADO. El servidor rechaza una carga administrativa. La reconfirmación requiere vigencia y los mismos mínimos ordinarios. |
| Promociones | La API exige origen CERRADO para aplicar. Según el resultado crea o reactiva inscripción de destino, concluye inscripción de origen o procesa egreso/baja. Es una operación independiente. |

Fuente: [transiciones y escrituras](../backend/routers/cierre_academico.py#L574), [validador Docencia](../backend/routers/docencia.py#L385) y [promociones](../backend/routers/servicios_escolares.py#L1719).

## 4. Calendario y regularización

- **Inicio del cierre.** Toma el último fin activo de actividades académicas y, si falta, el último fin de cuatrimestre. Se compara por fecha local de Ciudad de México y exige el día posterior. El selector del servidor carece de filtro por calendario publicado y la transición carece de comprobación de periodo vigente. Por tanto, un periodo anterior con fecha vencida puede calificar. Uno futuro con fechas coherentes queda bloqueado por fecha; la regla no comprueba independientemente su condición de futuro. [Código](../backend/routers/cierre_academico.py#L84)
- **Fechas esperadas.** Requieren inicio y fin, y calendario publicado o cerrado que haya sido publicado. Usan los días con asistencia requerida entre el inicio y el fin de actividades, con tope en hoy. Remediales, extraordinarios y reposiciones dependen de la configuración efectiva de eventos y de sus flujos de clase. Una actividad posterior al fin ordinario queda fuera de ese denominador aunque exista en calendario. [Cálculo](../backend/routers/cierre_academico.py#L106)
- **Eventos.** En calendario aplicable, antes del inicio no procede asistencia, inicio ni alertas. En un día con eventos prevalece el más reciente entre los restrictivos de asistencia o inicio, o el más reciente general si no hay restrictivos. Los tres indicadores se toman de ese evento. Sin calendario publicado se conservan valores históricos permisivos para el servicio de fecha, mientras el cierre devuelve expectativas desconocidas. [Servicio](../backend/services/calendario_academico.py#L11)
- **Cambios durante el cierre.** El calendario sigue modificable según sus reglas hasta CERRADO; el tablero vuelve a calcular con los datos actuales. La evidencia ya guardada de la carga no se ajusta automáticamente. El pre-cierre carece de transición de regreso a ACTIVO. Antes de iniciarlo conviene identificar por escrito quién resuelve un error de selección. [Guardas de calendario](../backend/routers/calendario_academico.py#L88) · [transiciones](../backend/routers/cierre_academico.py#L575)
- **Regularización.** Una fecha sin clase vence tras siete días desde la hora final. El docente solicita revisión; División puede requerir información, autorizar, marcar que no correspondía o resolver por falta de evidencia. La autorización muestra estado programado o vencido calculado; una captura iniciada puede mostrarse regularizada al cerrar la clase. La ventana masiva usa vista previa con huella, alcance por docente, grupo, programa o todos, exclusión de resueltas e inactivos y deduplicación por linaje/fecha. [Revisión y ventanas](../backend/routers/cierre_academico.py#L260)
- **Diferencia de indicadores.** El tablero descuenta NO_CORRESPONDIA de faltantes y esperadas, pero conserva esa fecha en la lista de captura vencida calculada antes del ajuste. Una revisión pendiente o autorización vigente no bloquea la confirmación; una vez resuelta la carga, el validador general puede impedir su captura. Tras cerrar el periodo, solicitud y decisión ordinarias quedan bloqueadas. [Serialización](../backend/routers/cierre_academico.py#L279) · [validación de carga](../backend/routers/docencia.py#L403)

## 5. Confirmación, cumplimiento e integridad histórica

### Matriz de confirmación docente

Los resultados suponen propietario correcto, etapa y plazo vigentes. El mínimo es una clase registrada y cero ABIERTA/CORRECCION. La cuenta de clases se toma por ID de carga.

| Situación | Resultado por lectura del servidor |
| --- | --- |
| Una clase registrada y ninguna abierta, aun con más sesiones programadas | Permite confirmar. |
| Sin clases registradas | Bloquea. |
| Sin registro, captura vencida, reposición pendiente | La condición por sí sola permite confirmar si se cumple el mínimo. |
| Revisión pendiente o autorización extraordinaria vigente | La condición por sí sola permite confirmar. |
| Reportes de tutoría o incidencias pendientes | Aviso visual; la condición por sí sola permite confirmar. |
| Clase abierta o en corrección | Bloquea. |
| Operaciones en cola offline de otro dispositivo o del mismo dispositivo | La confirmación no consulta esa cola. Al llegar al servidor, la sincronización pasa por las validaciones vigentes, incluida la carga resuelta. |

**Alta — evidencia incompleta y sobrescribible.** `confirmar` llama `_resumen_carga(db, carga)` sin fechas lectivas. Se persiste `clases_esperadas: null`, listas vacías de faltantes/vencidas y `asistencias_registradas: 0` como indicador de fechas esperadas cubiertas, incluso si la clase sí tiene asistencias. Sí quedan clases reales, estados y algunos avisos. Una segunda confirmación dentro de la ventana reutiliza la misma fila y actualiza fecha, observaciones y resumen. La unicidad evita duplicar filas. La prueba de duplicados debe leerse junto con este efecto. [Resumen](../backend/routers/cierre_academico.py#L128) · [confirmación](../backend/routers/cierre_academico.py#L650)

**Alta — determinación de obligaciones históricas.** `_cargas_periodo` usa periodo, activa y tipo CLASE. `_resumen_carga` busca clases por ID y proyecta el horario por día de semana sobre todo el tramo lectivo. No aplica fecha efectiva de asignación, inicio de versión, sustitución o baja. Un cambio con historial retira la versión anterior y crea otra conservando linaje y clases originales. El tablero del cierre puede omitir la parte retirada y asignar a la versión nueva fechas previas a su responsabilidad. Una carga creada tarde o sustitución merece prueba histórica; la inactividad de la cuenta docente por sí misma no depura el padrón de cierre, aunque la ventana extraordinaria sí la considera. [Universo](../backend/routers/cierre_academico.py#L221) · [versionado](../backend/routers/docencia.py#L1140)

Mi horario y Mis pendientes ayudan a ubicar acciones actuales; Historial de clases y Expediente consultan hechos registrados. El cierre mezcla un padrón de cargas activas con expectativas derivadas del calendario. Para homologar Expediente y Reportes académicos hay que cotejar por periodo, materia, grupo, versión, responsable y fecha, manteniendo intactas las clases y asistencias originales. La revisión no acredita equivalencia de totales históricos en las cinco vistas.

## 6. Cierre administrativo, laboratorio e integración

- **Alta — clase académica abierta tras cierre.** El cierre administrativo marca la resolución y guarda un resumen con calendario, motivo, responsable, fecha y folio. No registra clases ni asistencias y conserva pendientes. Puede resolver una carga con clases académicas abiertas. El cierre definitivo comprueba la resolución y los bloqueos de laboratorio; carece de una comprobación global separada de clases académicas abiertas. Por lógica, una clase abierta sin bloqueo de laboratorio puede subsistir. La reapertura ordinaria rechaza el administrativo y no se identificó una anulación específica de esta resolución. [Cierre administrativo](../backend/routers/cierre_academico.py#L685) · [cierre definitivo](../backend/routers/cierre_academico.py#L608)
- **Laboratorio.** Se cotejan reservas por clave textual normalizada del cuatrimestre. Las sesiones se vinculan por reserva o por ClaseDocente del periodo; una sesión sin reserva sí cuenta si tiene clase vinculada y queda fuera si carece de ambos vínculos. Las prácticas PREPARADA/EN_CURSO cuentan por reserva. La búsqueda de bloqueos no excluye por estado de reserva. Una reserva cancelada o archivada puede aparecer si la actividad vinculada sigue abierta. Solo PROGRAMADA se cambia a ARCHIVADA. Con claves bien asociadas, el alcance queda en el periodo seleccionado; registros ambiguos o sin relación merecen conciliación aislada. [Selección](../backend/routers/cierre_academico.py#L75) · [sesiones](../backend/routers/cierre_academico.py#L227)
- **Recursos y tablero.** Inventario, PCs asignadas, materiales y requerimientos pertenecen a los flujos de sesión/práctica. El cierre definitivo no inventaría materiales ni liquida pendientes. El despacho de prácticas tiene ajustes de stock propios. El tablero da tipo, ID, laboratorio, estado y reserva, pero carece de enlace directo, contexto del responsable y estado de materiales. [Prácticas](../backend/routers/practicas_laboratorio.py#L677) · [bloqueos en UI](../frontend/src/pages/academico/CalendarioAcademico.jsx#L579)
- **Tutoría y Servicios Escolares.** La selección de cierre incluye CLASE y deja fuera cargas de tutoría grupal. El cierre no liquida informes, canalizaciones ni reportes. El impacto sobre capturas posteriores depende de si su ruta pasa por el validador general del periodo/carga. El expediente conserva hechos históricos. Las promociones tienen su propia auditoría; reabrir una carga después de aplicarlas conserva el estado CERRADO y no revierte inscripciones ni dispara una reconciliación automática. Conviene probar continuidad legítima de seguimientos y acordar escalamiento cuando una corrección afecte decisiones académicas ya aplicadas. [Mapa funcional](MAPA_FUNCIONAL_TECNICO_SIGA.md#7-servicios-escolares-fichas-y-promoción) · [aplicación](../backend/routers/servicios_escolares.py#L1719)

## 7. Reaperturas y reporte final

División puede reabrir una confirmación existente que no sea administrativa. Se almacena el motivo, vencimiento y autorizante actuales. Una nueva reapertura reemplaza esos campos, no se identifica un historial de todas las reaperturas en el modelo. Vencido el plazo, la API bloquea correcciones y reconfirmación; la fila puede seguir como REABIERTA. Si nadie reconfirma, no hay cierre automático de la carga. [Modelo](../backend/models/cierre_academico.py#L37) · [reapertura](../backend/routers/cierre_academico.py#L715)

**Alta — diferencia entre autorizar y poder corregir un periodo histórico.** Las escrituras que usan `_validar_carga_actual` exigen periodo vigente antes de evaluar reapertura. Así, una autorización en un periodo anterior puede existir, pero esas correcciones quedan bloqueadas. La reconfirmación del router de cierre controla el plazo sin la misma comprobación de periodo actual. La reapertura tampoco impone en backend que sea posterior al cierre definitivo. [Guardas](../backend/routers/docencia.py#L385) · [confirmar y reabrir](../backend/routers/cierre_academico.py#L650)

El JSON congelado contiene periodo, etapa, fechas, observaciones, plazos, estados de cargas, sesiones y revisiones visibles, totales y laboratorio. Se guarda al cierre y no se regenera por reapertura. El tablero consulta indicadores vivos, por lo que puede divergir del JSON. El reporte se arma con resúmenes calculados para el tablero y no incorpora, como fuente diferenciada, la instantánea original de cada confirmación. Tampoco ofrece un historial de reaperturas. Se propone ofrecer el original, un anexo de cambios posteriores y, después, PDF institucional y Excel con hojas de resumen, docentes, cierres administrativos y pendientes. [Serialización](../backend/routers/cierre_academico.py#L279) · [descarga](../frontend/src/pages/academico/CalendarioAcademico.jsx#L583)

## 8. Seguridad, concurrencia y recuperación

| Prioridad | Evidencia y alcance |
| --- | --- |
| Alta | Las transiciones, confirmaciones, resoluciones y reaperturas bloquean la fila de PeriodoEscolar; varias escrituras de Docencia comparten esa guarda. El cierre usa una sola transacción de aplicación para estado, reservas, calendario e instantánea. La segunda ejecución lee CERRADO y entrega lo existente. |
| Alta, potencial | La creación de carga valida periodo sin el mismo bloqueo. La apertura de ciertas sesiones y reservas bloquea Laboratorio, y la preparación de prácticas bloquea inventario. Son mecanismos distintos al bloqueo de PeriodoEscolar. Falta verificar con PostgreSQL si una operación concurrente puede quedar fuera del padrón o del conteo justo al cerrar. [Docencia](../backend/routers/docencia.py#L1118) · [Sesiones](../backend/routers/sesiones.py#L404) · [Horarios](../backend/routers/horarios.py#L1056) |
| Alta, potencial | Reaperturas concurrentes se serializan, pero la última puede reemplazar datos de la anterior. La solicitud de revisión y las ediciones del calendario deben revisarse como escritores asociados para determinar si respetan el mismo punto de serialización. |
| Media | El servidor aplica validaciones independientes de los botones. La matriz publicada debe declarar permisos por programa si corresponde y las reglas para cambiar el periodo actual durante una reapertura. |
| Media | La cola offline está en el cliente. Es posible cerrar antes de que llegue una captura pendiente y que después se rechace por estado de la carga. El piloto debe verificar cómo queda visible el rechazo, cómo se recupera la evidencia y quién atiende el caso. [Captura offline](../frontend/src/pages/docente/ClaseAsistencia.jsx#L145) · [sincronización](../backend/routers/docencia.py#L2133) |

Ante un error de validación, la API devuelve un conflicto y el periodo debe conservar su etapa previa. Las pruebas SQLite cubren reglas y recuperación lógica. La semántica de bloqueo real y doble escritura exige una prueba separada en PostgreSQL con dos transacciones sintéticas. No se realizó un cierre en producción.

## 9. UX y accesibilidad

| Vista | Observación y propuesta |
| --- | --- |
| División | El tablero muestra avance, plazos, recuentos y filtros por docente o estado. Añadir el ámbito del periodo y vistas por programa y grupo. Mostrar avance por cargas y por materias con sus denominadores visibles. Incluir un panel temprano de pendientes en ACTIVO. |
| Docente | La confirmación muestra resumen y avisos. Mostrar en el mismo lugar qué condición bloquea, qué asuntos siguen abiertos sin bloquear y si quedan capturas locales por sincronizar. |
| Excepciones | Añadir enlaces directos a la clase, revisión, práctica o reserva; en resolución administrativa presentar el impacto, la evidencia y el procedimiento autorizado para corregir errores. |
| Cierre y consulta histórica | Confirmación final con periodo, fecha y recuentos. Distinguir instantánea original, estado vivo y reaperturas posteriores mediante títulos y fechas explícitas. |
| Móvil y accesibilidad | El código usa diseños flexibles, paneles desplegables y algunos nombres de diálogo. Queda pendiente validar a 360 px, navegación con teclado, gestión de foco, anuncios de estado y legibilidad de filtros, colores y botones. |

Boceto conceptual para División: **Periodo y etapa → Avance de cargas y materias → Bloqueos que requieren acción → Excepciones documentadas → Evidencia del cierre**. En móvil, mostrar estos bloques en columna y mantener identificables sus acciones.

## 10. Decisiones y plan por etapas

1. **Preparar el cierre de transición SEP–DIC 2026.** Conciliar el padrón, documentar cobertura parcial, atender operaciones activas con las vías existentes y validar las excepciones con División. Aplicar los criterios de la sección 12.
2. **Proteger el cierre y su historial.** Definir instantáneas de confirmación, versiones y vigencias de responsabilidades. Homologar cálculos conservando clases y asistencias originales. Validar escrituras concurrentes, cierre fallido y reaperturas de periodos anteriores en PostgreSQL aislado.
3. **Mejorar operación y regularización.** Alinear indicadores, explicar bloqueos y vencimientos, diseñar consulta por programa/grupo y documentar cambios posteriores al cierre. Validar en perfiles sintéticos y móvil.
4. **Emitir evidencia institucional.** Tras aprobar contenido, agregar PDF y Excel derivados de la instantánea, con anexo de reaperturas y reconciliación con Servicios Escolares cuando corresponda.

Cada etapa requiere revisión institucional de su alcance antes de modificar reglas académicas, permisos o políticas de cierre.

## 11. Pruebas y límites de evidencia

La salida de ejecución se registra a continuación. Los hallazgos derivados por lectura de código se mantienen diferenciados de los escenarios reproducidos. Los cruces institucionales de permisos, móvil, PostgreSQL concurrente y sincronización multiequipo requieren una fase aislada específica.

| Comprobación aislada | Resultado |
| --- | --- |
| Suites existentes de cierre, calendario y promoción | Pytest recogió 38 casos. La ejecución HTTP se interrumpió tras identificar el bloqueo en la inicialización local de AsyncIO, en `socket.accept` durante el `socketpair` de Windows usado por TestClient. No hay resultado de regresión para esos casos HTTP. |
| Prueba existente de faltantes del día | 1 aprobada en ejecución separada. Comprueba que el faltante aparece después del horario de la carga. |
| Confirmación directa del router con datos sintéticos | Reproducido. Una clase cerrada fue suficiente y la evidencia persistida quedó con expectativas desconocidas y lista de faltantes vacía. |
| Reconfirmación directa | Reproducido. La misma fila cambió la fecha y reemplazó las observaciones. |
| Cierre administrativo y definitivo con clase académica abierta sin laboratorio | Reproducido. La carga quedó resuelta y el periodo cerrado; la clase siguió ABIERTA. |
| Frontend | Inspección estática de componentes y especificación existente. Sin ejecución de Vitest ni comprobación visual, por ausencia de dependencias locales y de una sesión de aplicación aislada preparada. |
| Concurrencia real, vigencias históricas, tutoría, promociones ya aplicadas y offline multiequipo | Riesgos y escenarios documentados. Pendiente reproducción de extremo a extremo con roles y datos sintéticos. |

Las comprobaciones directas usaron la base SQLite temporal de los fixtures existentes. La auditoría no requirió cambiar código fuente, permisos, datos institucionales ni servicios.

## 12. Cierre de transición SEP–DIC 2026

### Criterio institucional

La ausencia de un registro acredita únicamente que SIGA carece de evidencia digital suficiente para esa sesión. El periodo puede concluir con faltantes históricos documentados y cargas resueltas por las vías autorizadas. La confirmación docente acredita la revisión de la carga bajo sus reglas actuales. La cobertura describe evidencia registrada y la adopción describe actividad observable en SIGA. Una acreditación de cumplimiento requiere criterios y evidencia institucional aprobados. El cierre de transición no introduce mínimos de cobertura ni obligaciones retroactivas.

### Viabilidad de los indicadores

| Indicador | Fuente y cautelas |
| --- | --- |
| Total de cargas, confirmadas, administrativas y pendientes | Disponible para el padrón operativo actual. Calcular pendientes como total menos confirmadas y administrativas. Revisar por separado las versiones retiradas, sustituciones y cambios de horario. El tablero actual no certifica el padrón histórico completo. |
| Sesiones esperadas y sin registro | Estimables con calendario publicado y horario. Publicar una cobertura solo cuando se pueda acreditar el tramo de responsabilidad. Para coberturas sin denominador confiable mostrar «No determinable». Nunca convertir un denominador desconocido en cero. |
| Sesiones con registro | Contar sesiones únicas por fecha y bloque, conservando el estado. Una sesión abierta o con bitácora incompleta tiene registro digital y debe aparecer como tal. El indicador actual de asistencias espera una asistencia en fecha programada y responde a una pregunta más estrecha. |
| No impartida y no correspondía | Mantener categorías independientes. La primera registra que la sesión no se impartió. La segunda exige una decisión válida de que esa sesión quedaba fuera de la obligación. En el análisis de cobertura se puede excluir la segunda del denominador cuando esté justificada y reflejarla por separado. La falta de uso de SIGA no justifica esa clasificación. |
| Ordinarias, extemporáneas y regularizadas | El modelo señala capturas extemporáneas y vincula revisiones a clases. Separar la dimensión temporal de la vía de regularización porque pueden coincidir. Acreditar la regularización con el vínculo, el estado final y el historial, sin atribuir un origen ordinario solo por ausencia de marca histórica. |
| Docentes con y sin actividad registrada | Viable sobre un padrón validado. Reportar presencia de registros observados en SIGA. Evitar deducir asistencia laboral o impartición de clases. |
| Cobertura por docente y evolución semanal | Cobertura condicionada al calendario y la vigencia. Agrupar por fecha de la clase para representar la semana académica. Si se quiere medir cuándo se cargó la evidencia, la fecha de inicio por sí sola no siempre acredita la fecha de captura o sincronización. |
| Docentes que dejaron de registrar | Se puede mostrar la última semana con evidencia y un intervalo posterior de actividad esperada, si la asignación continuaba. Presentarlo como señal para revisar junto con bajas, sustituciones, suspensiones y capturas pendientes de sincronización. |

Fuentes: [resumen y padrón de cierre](../backend/routers/cierre_academico.py#L128) · [modelo de clase](../backend/models/docencia.py#L61) · [revisión y vínculo](../backend/models/cierre_academico.py#L60) · [captura offline](../backend/routers/docencia.py#L2133).

### Tratamiento operativo con los mecanismos existentes

| Situación | Vía recomendada para la transición |
| --- | --- |
| Sesión sin registro con evidencia disponible | Usar captura extemporánea si está dentro del plazo. Si venció, tramitar revisión y autorización individual o usar una ventana extraordinaria cuando el caso sea elegible. Preservar quién realizó la captura, fecha, motivo y referencia a la evidencia en los campos y registros disponibles. |
| Sesión sin evidencia suficiente | Conservar el faltante y documentar el resultado de revisión si existe. El faltante por sí solo no impide concluir el cuatrimestre. El cierre administrativo de la carga registra su resolución sin alterar clases ni asistencias. |
| Clase ABIERTA o CORRECCION con docente disponible | Verificar la evidencia y resolver la clase existente antes de confirmar o cerrar administrativamente la carga. Usar el cierre ordinario o de corrección. Si se comprueba que la clase efectivamente no se impartió, usar la reclasificación motivada existente. Si corresponde una práctica en curso, seguir su flujo de cierre. |
| Clase ABIERTA o CORRECCION sin docente habilitado, sin evidencia o con carga ya cerrada administrativamente | Escalar a División antes del cierre definitivo. La revisión de una sesión vencida exige que no exista clase registrada. La vía ordinaria de corrección exige titularidad y carga habilitada. Se identificó una brecha para estos casos, sin vía general de resolución en esa regularización. Registrar la excepción y someter a decisión institucional cómo resolverla sin cambiar titularidad ni simular impartición. |
| Autorización vigente o cola offline | Revisar primero con el docente si existe evidencia pendiente de concluir o sincronizar. Confirmar una carga puede impedir una captura posterior. Distinguir una autorización sin utilizar de una clase efectivamente iniciada. |

Fuentes: [elegibilidad para revisión](../backend/routers/cierre_academico.py#L381) · [cierre de clase existente](../backend/routers/docencia.py#L1894) · [reclasificación motivada](../backend/routers/docencia.py#L2195).

### Entrega propuesta de la Etapa 1

1. Conciliar por periodo el padrón de cargas y marcar las vigencias históricas no acreditadas. Conservar clases y asistencias en su carga original.
2. Preparar tres listados separados para División. Avance de resolución de cargas, cobertura observable y operaciones activas por clase o laboratorio. Documentar faltantes, revisiones y autorizaciones sin tratarlos como asistencia.
3. Resolver con los flujos actuales los casos elegibles. Llevar a decisión de División las clases activas sin vía disponible y conservar evidencia, responsable y motivo. Hasta validar el tratamiento, usar una revisión operativa previa al cierre. Cualquier bloqueo nuevo debe aprobarse y dirigirse a operaciones activas, no a faltantes históricos.
4. Proponer una instantánea que conserve lo que vio el docente al confirmar, el alcance del calendario, la calidad del denominador y su historial de cambios. Antes de implementar, aprobar con las autoridades los criterios de acreditación, tratamiento de operaciones activas y causales de resolución administrativa.

La incorporación de este contexto es documental. Los indicadores se evaluaron por lectura de código y contrastando los hallazgos reproducidos de la sección 11. No se midió la adopción real ni se consultaron datos institucionales.

## 13. Simplificación operativa del cierre de transición

**Unidad de revisión: docente. Unidad de resolución: carga. Unidad de excepción: sesión.** División revisa un resumen por docente, incluyendo cargas confirmadas, pendientes, faltantes documentados y operaciones activas. Baja al detalle de una carga cuando necesita resolverla y al de una sesión cuando hay evidencia contradictoria, una operación activa, un registro por corregir o un caso con tratamiento particular. Los faltantes de adopción parcial pueden conservarse agregados por carga. La responsabilidad de aportar evidencia disponible permanece en el flujo docente.

### Funcionalidad disponible

- El tablero agrupa cargas por docente y materia, admite filtros de pendientes y permite copiar un resumen. El botón de cierre administrativo actúa sobre una carga y el servidor recibe un solo ID. No hay cierre administrativo múltiple en ese flujo. [Tablero](../frontend/src/pages/academico/CalendarioAcademico.jsx#L261) · [API](../backend/routers/cierre_academico.py#L684)
- Regularización ya permite decidir solicitudes por sesión y abrir una ventana extraordinaria con alcance de todos, docente, grupo o programa. La ventana genera una vista previa con huella y, al confirmar, guarda autorizaciones individuales correlacionadas mediante un identificador común. Agrupa permisos de captura sobre sesiones vencidas sin registro. No resuelve cargas ni clases académicas existentes. [Ventana extraordinaria](../backend/routers/cierre_academico.py#L494) · [Revisiones](../frontend/src/pages/academico/RevisionesSesion.jsx#L133)
- El cierre de clases abiertas o en corrección y su eventual reclasificación se realizan individualmente y exigen titularidad y carga habilitada. La preparación o cierre de una práctica maneja materiales e inventario por su propio flujo. [Cierre de clase](../backend/routers/docencia.py#L1894) · [Reclasificación](../backend/routers/docencia.py#L2195) · [Cierre de práctica](../backend/routers/practicas_laboratorio.py#L857)

### Propuesta prioritaria: resolver varias cargas de un docente

1. Agregar al bloque existente del docente en Cierre académico una selección de cargas del mismo periodo y docente. Mostrar por carga materia, grupo, horario, estado, faltantes o cobertura indeterminada, revisiones pendientes y señal de clases abiertas o en corrección. Habilitar selección únicamente para cargas elegibles.
2. Mostrar una vista previa con seleccionadas, elegibles y excepciones. Capturar motivo y justificación común, con folio opcional conforme al flujo actual. Si la situación difiere entre cargas, resolverlas en grupos separados o individualmente. Reutilizar el patrón de vista previa y revalidación de Regularización.
3. Ejecutar en servidor una sola transacción con bloqueo de periodo. Revalidar permiso, periodo, docente, vigencia de la confirmación, plazo vencido y estado de todas las cargas antes de escribir. Si cambió la selección o una carga perdió elegibilidad, devolver el detalle y requerir una nueva vista previa. Evitar resultados parciales silenciosos y duplicados ante reintentos.
4. Guardar una resolución por carga con su resumen, faltantes, responsable, fecha, motivo y justificación, y correlacionar las resoluciones con un identificador de lote. Evaluar si el JSON administrativo existente permite esa ampliación sin migración. El lote no crea clases, asistencias ni decisiones de regularización por sesión.

Mientras se aprueba esa mejora, el agrupamiento actual permite revisar primero al docente y resolver cada carga con la acción existente. No hace falta abrir cada sesión faltante para documentar la resolución de la carga.

### Clases abiertas o en corrección

**Primera medida: revisión conjunta, resolución por la vía existente.** Presentar a División una lista agrupada por docente con estados, vínculos y excepciones. Las clases con docente habilitado siguen por el flujo ordinario o de corrección. Si hay una práctica o sesión de laboratorio abierta, preparaciones, equipos asignados, materiales o requerimientos operativos pendientes, remitir al flujo correspondiente. Excluir esos casos de una eventual resolución académica agrupada.

**Operación futura, condicionada a decisión institucional.** Solo evaluar una resolución por lote si se define un resultado administrativo explícito que conserve la evidencia original y distinga la resolución de la operación activa del resultado académico de la clase. Agrupar solo casos equivalentes por docente, periodo, motivo y tratamiento. Registrar por clase estado previo, resultado, responsable, fecha y vínculo al lote. Llevar a revisión individual las discrepancias de evidencia, reposiciones en curso, recursos pendientes, registros ambiguos y casos que sí requieran corregir la asistencia. No usar CERRADA o NO_IMPARTIDA como sustituto de la decisión ni otorgar titularidad a División por conveniencia operativa.

### Decisiones por validar

- Qué motivos y evidencias permiten resolver varias cargas de un docente bajo una justificación común, y cuándo se requiere folio.
- Quién puede resolver una operación activa si el docente no está disponible, cómo se representa su resultado y cómo se corrige un error.
- Si una operación activa pendiente debe impedir el cierre definitivo o admite una excepción explícita autorizada. Los faltantes históricos permanecen documentados sin umbral mínimo.
- Si se aprueba primero el lote de cargas y se mantiene el agrupamiento de clases como apoyo de revisión hasta definir su tratamiento institucional.

Esta propuesta se basa en inspección del código y reutiliza las secciones actuales de Cierre académico y Regularización. No se ejecutaron operaciones sobre datos institucionales ni se implementaron cambios funcionales.

## 14. Propuesta mínima para la resolución administrativa de transición

Esta propuesta concreta la sección 13 para SEP–DIC 2026. Basta seleccionar las cargas de un docente, escribir un solo motivo obligatorio y confirmar la operación. El campo de folio permanece compatible en la API y en la consulta histórica. El nuevo diálogo no lo solicita. Son motivos aplicables la separación de la Universidad, el uso parcial o discontinuo de SIGA, la falta de confirmación, los registros incompletos o la imposibilidad de finalizar la operación. Se conservan los permisos, el plazo vencido de confirmación y la elegibilidad de las cargas del flujo actual. La inactividad de la cuenta docente no excluye una carga del padrón que corresponda resolver.

### Operación ordinaria y excepción académica

1. El tablero existente muestra, por carga seleccionada, sus indicadores, faltantes, clases abiertas o en corrección y bloqueos de laboratorio. La vista previa no escribe datos. Los indicadores desconocidos siguen identificados como tales.
2. El mismo diálogo identifica las clases académicas abiertas o en corrección que quedarían resueltas administrativamente y pide una confirmación explícita del alcance, incluidas las excepciones visibles. División usa esa excepción cuando el docente no puede concluir el registro. Si algún caso necesita tratamiento distinto, se retira su carga de la selección. No hace falta abrir cada sesión ni autorizarla en un segundo flujo.
3. Guardar la excepción como un resultado administrativo separado, vinculado al ID y al estado original de la clase. Conservar la fila de clase y las asistencias intactas. La interfaz y el reporte muestran «Resuelta administrativamente» y el estado original. La excepción no incrementa sesiones impartidas, asistencias ni cumplimiento acreditado.
4. El cierre definitivo comprueba que las cargas estén resueltas y que las operaciones académicas abiertas del padrón no queden sin resolución explícita. Para una clase abierta se reconoce solo una excepción que coincida con su ID, carga y estado original. Los antecedentes ya cerrados conservan sus datos. Los faltantes históricos se muestran y quedan fuera de esa comprobación. Las sesiones y prácticas de laboratorio siguen sujetas íntegramente a sus controles; una excepción académica nunca libera equipos, concilia materiales ni elimina un bloqueo de laboratorio.

### Diseño técnico

- Reutilizar el diálogo de Cierre académico y el patrón de vista previa de Regularización. Mantener el endpoint individual compatible y compartir sus reglas con el nuevo procesamiento por lote. El frontend envía la selección, el motivo, la evidencia de vista previa y la confirmación explícita. Los demás datos provienen del servidor.
- Usar los JSON existentes en la confirmación de cada carga. Guardar una instantánea con IDs y estado previo de la carga y sus sesiones afectadas, indicadores disponibles, IDs de las excepciones, docente y periodo, responsable, fecha y hora de servidor, motivo e identificador común. Exponer esa resolución e instantánea en el detalle y en el JSON final. No usar las instantáneas para recalcular asistencias o sustituir la cobertura histórica.
- Adquirir el mismo bloqueo de periodo que usa el cierre, recalcular elegibilidad e invalidar la vista previa si cambian el estado, la selección o las excepciones. Confirmar el lote completo en una transacción. Un reintento idéntico recupera la resolución ya registrada; una petición concurrente incompatible devuelve conflicto. Validar estas garantías en PostgreSQL aislado.
- La primera etapa se puede diseñar sin migración mediante los campos existentes. No incorpora oficios, adjuntos, seguimiento, notificaciones, autorizaciones adicionales ni módulos nuevos.

### Pruebas de aceptación propuestas

| Caso sintético | Resultado esperado |
| --- | --- |
| Dos cargas elegibles del mismo docente con faltantes | Resoluciones individuales, identificador común, trazabilidad automática y faltantes visibles. |
| Docente inactivo con carga elegible; folio vacío; cliente antiguo con folio | El lote procede; el folio es opcional y el valor histórico sigue legible. |
| Motivo vacío, plazo vigente, permiso insuficiente, mezcla de periodos o docentes, carga ya resuelta | Rechazo sin cambios parciales. |
| Clase abierta y clase en corrección incluidas en la vista previa | Desenlace administrativo explícito, estado histórico intacto y sin cambios en asistencias ni métricas de impartición. |
| Clase activa omitida, modificada tras la vista previa o sin excepción | Vista previa invalidada o cierre definitivo bloqueado, según el paso. |
| Sesión o práctica de laboratorio pendiente | El bloqueo de laboratorio se mantiene, aunque la carga tenga resolución administrativa. |
| Reintento, doble envío o cierre simultáneo | Una sola resolución por carga, sin escrituras parciales y con respuesta coherente al reintento. |
| Vista de División, docente y reporte final | Distinción consistente entre confirmación docente, resolución administrativa, faltantes y excepciones activas. |

Estas son pruebas de aceptación para una implementación posterior. Esta etapa es documental. La introducción de una comprobación sobre operaciones académicas activas requiere aprobar su alcance en el padrón y su aplicación al cierre de transición.
