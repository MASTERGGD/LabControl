# SIGA UTECAN · Plan maestro de Cobranza

**Etapa 0 · Diagnóstico para revisión · 4 de diciembre de 2026**

SIGA ya cubre la captura de pagos, la emisión de recibos y el ciclo básico de una caja. El trabajo prioritario es separar la supervisión de la operación, corregir el efectivo esperado cuando el dinero nunca se recibió y evitar que los recibos reaplicados cuenten como entradas nuevas. Después se puede simplificar la apertura, completar el corte y publicar reportes departamentales coherentes.

El plan toma como procedimiento objetivo una sola caja física, una operadora habitual, una supervisora, alrededor de diez operaciones diarias, apertura en $0 y corte manual cuando Finanzas lo decida. El ciclo puede durar varios días o repetirse el mismo día.

## Estado vigente · 8 de diciembre de 2026

La homologación de indicadores está publicada en GitHub y en ambos servicios de Railway en `aadb7612e6ddefd461d3c00eafd7fe8847fad569`. La consulta histórica y las descargas PDF y Excel se comprobaron en producción. [Diccionario de indicadores](docs/cobranza/DICCIONARIO_INDICADORES_COBRANZA.md)

El siguiente incremento aclara en pantalla los importes de transferencia pendientes, inválidos, insuficientes, excedentes y exactos. Conserva la coincidencia exacta exigida por la API y queda sujeto a revisión y autorización independientes.

## Estado anterior · 5 de diciembre de 2026

Las etapas 1 a 4 están publicadas en Railway. La versión estable `22f93ca` incluye el corte versionado, su comprobante y el historial. El [control de publicación 01](docs/cobranza/CONTROL_PUBLICACION_01.md#resultado-en-producción--5-de-diciembre-de-2026) conserva el resultado de las primeras dos etapas. El diagnóstico original se conserva como referencia histórica.

El control de caja está activo. La revisión operativa de cortes y PDF precede al inicio de la siguiente etapa.

### Publicación y activación de la Etapa 3

El 5 de diciembre de 2026 se promovió `7fc02cab5078c4fd6bea104f0dab3fa154cc42c8` desde `f493a80` por la rama `codex/demo-railway`. El respaldo previo de PostgreSQL y del volumen pasó las huellas, el cifrado autenticado y una restauración aislada con Alembic `e3f07cb39a61`, conteos conformes y cero turnos abiertos.

Después de confirmar la salud de ambos servicios se activó `COBRANZA_REQUIERE_TURNO=1` en LabControl. Railway confirmó LabControl `6609a8c2-4c27-4a6a-9489-2dad4fadab01` y dazzling-trust `5db000b5-b422-4860-8ce2-144c5a9985bf` sanos en el mismo SHA. La portada, `/health` y `/health/db` respondieron HTTP 200. Se conservaron permisos, tabulador y registros.

La apertura fija $0 y el turno se recupera entre sesiones y jornadas. El indicador muestra la vista de caja a los perfiles elegibles y exige turno propio para cobros nuevos en efectivo. Transferencias y exenciones pueden registrarse fuera de turno y no aumentan el efectivo físico. El ciclo completo se verificó en aislamiento. Queda pendiente que Finanzas recorra la interfaz en línea con sus dos perfiles, sin generar pagos de prueba.

Si requiere revertirse la activación, desactivar el indicador en LabControl y verificar el nuevo arranque. Para una reversión de aplicación, recuperar el par `f493a80`. Ambos procedimientos preservan la base y el volumen.

### Ajuste de supervisión publicado

La corrección de frontend se publicó el 5 de diciembre de 2026 en `ff8fd21`, desde `7fc02ca`. LabControl y dazzling-trust quedaron operativos en el mismo SHA con `COBRANZA_REQUIERE_TURNO=1`. Se comprobó la salud y la entrega del paquete nuevo. El alcance prescindió de un nuevo ensayo de respaldo de PostgreSQL.

Tras la promoción autorizada, comprobar salud y SHA de ambos servicios. Con las sesiones de supervisión y operación, verificar la consulta del estado, cortes y movimientos, la ausencia del aviso de permisos conocido y que las acciones de apertura y cierre sigan restringidas. Usar el estado real de producción sin generar operaciones de prueba. Si se requiere revertir, recuperar los despliegues de `7fc02ca` con el indicador activo.

### Refinamiento de Control de caja publicado

El cambio de interfaz parte de `ff8fd21`. La hora de actualización se registra al recibir una respuesta válida, con presentación en horario de Ciudad de México. El efectivo esperado y los demás importes provienen de la API. La actualización de información, la lectura del turno y la consulta de movimientos y cortes siguen siendo de solo lectura.

Se publicó `0af9868` el 5 de diciembre de 2026. Se verificaron los dos servicios operativos en el mismo SHA, el indicador de caja presente, las rutas públicas de salud y la entrega del paquete con los textos del refinamiento. Queda pendiente revisar las vistas autenticadas con el estado real, sin generar pagos de prueba. El alcance de frontend no requirió repetir el respaldo de PostgreSQL. Si hay que revertir, recuperar `ff8fd21` con el indicador activo.

### Etapa 4 publicada

Se publicó `22f93ca` con preparación versionada, persistencia del resumen confirmado, comprobante en PDF e historial de solo consulta. Las reglas de efectivo y la separación de facultades de las etapas 1 a 3 siguen vigentes. [Implementación, validación y publicación de la Etapa 4](docs/cobranza/04_CORTES_DE_CAJA.md).

## 1. Base del diagnóstico y alcance de la evidencia

Se revisó el árbol local de la rama `codex/beneficios-reinscripcion`, en `79cd49b`, con cambios previos sin confirmar en Cobranza y otros módulos. Las líneas citadas corresponden al árbol revisado. El [historial de cambios](CHANGELOG.md#changelog--labcontrol-utecan) y la [continuidad de SIGA](docs/CONTINUIDAD_SIGA.md#cómo-retomar-siga) sirven de referencia para publicaciones anteriores. La versión activa en Railway, su variable de caja, el esquema desplegado y los permisos efectivos de las cuentas institucionales quedan por comprobar. Las capturas compartidas anteriormente ilustran la matriz visible en ese momento.

**Implementado** significa que existe flujo en el código local. **Parcial** indica un flujo existente con una limitación frente al procedimiento objetivo. **Condicionado** indica que depende de configuración; el valor ausente deja Control de caja oculto en la interfaz. **Pendiente** indica que falta la capacidad descrita. Las propuestas y los resultados de pruebas aparecen en sus propias secciones.

## 2. Inventario funcional

| Función | Estado local y evidencia |
|---|---|
| Búsqueda de estudiantes | Implementada. Búsqueda por nombre o matrícula y selección de la ficha. [API](backend/routers/cobranza.py#L198) |
| Servicios, claves, categorías y áreas | Implementados. El concepto pertenece a Finanzas y admite categoría de texto y departamento de origen, usado como área del servicio. [Modelo](backend/models/cobranza.py#L6) · [Edición](backend/routers/cobranza.py#L263) |
| Tarifas vigentes e historial | Implementados. Tarifas por concepto con inicio y fin. El cobro resuelve la tarifa vigente y valida el importe en servidor. [Modelo](backend/models/cobranza.py#L23) · [Vigencia](backend/routers/cobranza.py#L96) |
| Becas y descuentos | Implementados. Administración separada en el Tabulador, aplicación durante el pago y consulta en recibos e historial. La beca fija toma el porcentaje configurado. El descuento variable pide porcentaje y autoridad. [Pantalla](frontend/src/pages/admin/BeneficiosCobranza.jsx#L16) · [Aplicación](backend/routers/cobranza.py#L1235) |
| Efectivo | Implementado. Guarda importe del servicio y efectivo entregado; el cambio es la diferencia. La obligación de turno depende de configuración. [Cobro](backend/routers/cobranza.py#L1289) |
| Transferencia y validación de referencia | Implementadas. El operador confirma la verificación, el importe debe ser exacto y la referencia se normaliza y controla por unicidad. Puede registrarse sin turno. [Referencia y cobro](backend/routers/cobranza.py#L1261) |
| Comprobante de $0 | Implementado. Corresponde a cobertura del 100 %, se registra como EXENTO y puede emitirse sin turno ni captura de dinero. [Cobro](backend/routers/cobranza.py#L1289) |
| Folios, PDF, formato triple, QR y observaciones | Implementados. El folio del pago deriva de su ID. Hay PDF triple A4/Carta, descarga y reimpresión, consulta pública por código y persistencia de la observación del recibo en el árbol local. [Serialización](backend/routers/cobranza.py#L61) · [PDF y QR](backend/routers/cobranza.py#L902) · [Generador PDF](backend/services/recibo_cobranza.py) |
| Historial de pagos | Implementado. Incluye filtros, agregados y detalle con alcance por usuario o departamento. Los agregados monetarios requieren ajustes para reaplicaciones y rectificaciones. [Historial](backend/routers/cobranza.py#L758) |
| Solicitud y autorización de cancelación | Implementadas. Motivo, justificación, bandeja, segunda persona y opción presencial por PIN para el responsable habilitado. [Bandeja](backend/routers/cobranza.py#L540) · [PIN y eventos](backend/routers/cobranza.py#L607) |
| Devolución y reaplicación | Implementadas con límites. Se registran salidas ejecutadas y se vincula el recibo corregido. La devolución parcial admite una ejecución por folio y medio. La proyección monetaria para reportes es parcial. [Saldo y resolución](backend/routers/cobranza.py#L368) · [Ejecución](backend/routers/cobranza.py#L666) |
| Apertura, movimientos y corte | Implementados en API y pantalla, condicionados en la interfaz. La apertura admite fondo capturado. El corte manual admite total contado y denominaciones. Falta PDF de corte. [API](backend/routers/cobranza.py#L1017) · [Pantalla](frontend/src/pages/admin/ControlCaja.jsx#L41) |
| Permisos departamentales | Implementados. La operación automática de la responsable impide aplicar la separación objetivo con la matriz actual. [Permisos](backend/services/user_permissions.py#L46) · [Matriz](frontend/src/pages/admin/Departamentos.jsx#L422) |
| Reportes consolidados de Cobranza | Pendientes. Historial, resumen administrativo, cancelaciones y cortes son fuentes reutilizables. [Resumen actual](frontend/src/pages/DashboardAdministrativo.jsx#L37) |

## 3. Arquitectura, datos e interfaces

FastAPI monta el router de Cobranza. SQLAlchemy guarda pagos, eventos y turnos. React consume los permisos efectivos y los datos de cada área. El QR usa una pantalla pública independiente. La sesión de autenticación y el turno usan mecanismos de persistencia distintos. [Montaje](backend/main.py#L224) · [Rutas de aplicación](frontend/src/App.jsx#L199) · [QR](frontend/src/pages/VerificarRecibo.jsx#L13)

| Entidad | Relaciones y datos |
|---|---|
| ConceptoCobro | Pertenece al departamento que cobra y puede referir al departamento de origen. Conserva clave, categoría, nombre, descripción, precio base y estado. [Modelo](backend/models/cobranza.py#L6) |
| TarifaCobro | Varias tarifas por concepto. Importe y rango de fechas, con inicio único por concepto. [Modelo](backend/models/cobranza.py#L23) |
| BeneficioCobro | Pertenece a un concepto. Clave, nombre, porcentaje fijo en puntos base o variable, área responsable, requisitos, vigencias y estado. [Modelo](backend/models/cobranza.py#L64) |
| TurnoCaja | Pertenece a Finanzas y a una cuenta operadora. Índice que permite un solo turno abierto por departamento, apertura idempotente y campos del corte en la misma fila. [Modelo](backend/models/cobranza.py#L39) |
| PagoServicio | Relaciona departamento, estudiante, concepto, cajero, turno y beneficio cuando corresponden. Puede reemplazar una operación anterior mediante vínculo único. [Modelo](backend/models/cobranza.py#L80) |
| EventoCobranza | Pertenece a un pago. Guarda tipo, motivo, nota, autor, fecha, importe y referencia bancaria cuando corresponden. La devolución en efectivo referencia el turno de ejecución. [Modelo](backend/models/cobranza.py#L121) |

**Histórico del pago.** La fila guarda matrícula, nombre, periodo, nombre del concepto y del área de origen, nombre del cajero, importe, recibido, medio, fecha, referencias y observaciones. El beneficio aplicado guarda una copia de nombre y clave, tarifa original, porcentaje, descuento, autoridad y datos de solicitud. El pago conserva estado, vínculos de corrección y código de verificación. La clave y la categoría del concepto no tienen copia propia en el pago. Los reportes históricos por estas dimensiones requieren una regla explícita para datos anteriores y una copia al registrar nuevos pagos si se necesita preservar su clasificación original. [Modelo de pago](backend/models/cobranza.py#L80) · [Copia del beneficio](backend/routers/cobranza.py#L1235)

| Rutas bajo /cobranza | Frontend y reutilización |
|---|---|
| GET raíz, GET /{dep_id}/alumnos | Selector de área y búsqueda en [Cobranza.jsx](frontend/src/pages/admin/Cobranza.jsx#L1575). [API](backend/routers/cobranza.py#L168) |
| GET/POST conceptos, PUT concepto, POST tarifas; GET/POST beneficios, PUT beneficio, GET modelos | Tabulador interno y [BeneficiosCobranza.jsx](frontend/src/pages/admin/BeneficiosCobranza.jsx#L16). [Conceptos y tarifas](backend/routers/cobranza.py#L238) · [Beneficios](backend/routers/cobranza.py#L1147) |
| GET/POST pagos, GET detalle, POST consultar referencia, GET operaciones/{operacion} | Formulario, confirmación y recuperación e historial paginado en [Cobranza.jsx](frontend/src/pages/admin/Cobranza.jsx#L413). [Historial](backend/routers/cobranza.py#L758) · [Alta](backend/routers/cobranza.py#L1288) |
| GET recibo.pdf y GET verificar/{codigo} | Descarga autenticada y consulta en [VerificarRecibo.jsx](frontend/src/pages/VerificarRecibo.jsx#L13). [API](backend/routers/cobranza.py#L902) |
| GET cancelaciones, POST eventos/{accion}, POST resolucion-financiera/{etapa}, PUT pin-cancelaciones, POST autorizar-en-caja | Bandeja y detalle lateral de [Cobranza.jsx](frontend/src/pages/admin/Cobranza.jsx#L1373). [API](backend/routers/cobranza.py#L482) |
| GET caja, GET caja/cortes, POST caja/abrir, GET caja/{turno_id}/movimientos, POST caja/{turno_id}/cerrar | [ControlCaja.jsx](frontend/src/pages/admin/ControlCaja.jsx#L103) y accesos de [Inicio administrativo](frontend/src/pages/DashboardAdministrativo.jsx#L137). [API](backend/routers/cobranza.py#L1017) |

## 4. Matriz de permisos y separación propuesta

| Capacidad | Regla actual | Configuración habitual objetivo |
|---|---|---|
| Entrar al módulo | Super Admin o permiso de operación, consulta departamental o autorización. El API lista las áreas accesibles y devuelve capacidades. | La operadora de caja entra para operar. La responsable de Finanzas entra para supervisar y administrar. |
| Abrir y registrar pagos | Responsable administrativa de Finanzas o administrativo de su departamento con `cobranza:operar`. Super Admin tiene acceso de backend. | La operadora de caja habilitada. La responsable de Finanzas con operación deshabilitada como estado habitual. |
| Aplicar beneficios | Permiso de operación y `cobranza:aplicar_beca` o `cobranza:aplicar_especial`. El backend evalúa el tipo. | La operadora de caja aplica; cualquier suplencia con beneficios debe recibir sus facultades correspondientes. |
| Configurar conceptos, tarifas y beneficios | Gestión reservada a la responsable de Finanzas y Super Admin. | La responsable de Finanzas conserva gestión aunque no opere y la operadora de caja consulta lo necesario para cobrar. |
| Historial y recibos | Operador con alcance propio; `cobranza:consultar_departamento` amplía la consulta. El PDF aplica visibilidad del pago. | Ambas con alcance departamental. |
| Cancelaciones y resoluciones | Facultades de solicitud y autorización explícitas, con separación entre solicitante y autorizador. El PIN presencial exige una responsable habilitada distinta. | La operadora de caja solicita. La responsable de Finanzas autoriza. Definir suplencia de autorización mediante las facultades existentes. |
| Ejecutar devolución | `cobranza:registrar_devolucion`, acceso al folio y validaciones de la resolución. En efectivo, turno propio con saldo suficiente. | La operadora de caja ejecuta devoluciones ya autorizadas. |
| Caja y cortes | Titular opera y cierra; la responsable y Super Admin pueden consultar la caja y cortes departamentales. La supervisión por sí sola no permite cerrar un turno ajeno. | La operadora de caja abre y cierra. La responsable de Finanzas consulta movimientos y cortes del departamento. |
| Reportes consolidados | Capacidad pendiente. | La responsable de Finanzas genera reportes departamentales y la operadora de caja consulta o exporta según el alcance acordado. |

El permiso automático de Cobranza se aplica en cuatro puntos: `puede_operar_cobranza` y los permisos efectivos de sesión, `_acceso` y `areas` en la API, la serialización y revocación departamental, y la casilla deshabilitada en React. Cambiar únicamente la casilla dejaría permisos efectivos inconsistentes. Un responsable de otro departamento no recibe Cobranza por esa función: la regla evalúa un departamento activo reconocido como Finanzas. Super Admin conserva el acceso transversal actual como compatibilidad inicial; confirmar su papel operativo y el procedimiento de contingencia, manteniendo la prohibición de autoautorización. [Permisos efectivos](backend/services/user_permissions.py#L39) · [Acceso y áreas](backend/routers/cobranza.py#L36) · [Serialización](backend/routers/departamentos.py#L224) · [Revocación](backend/routers/departamentos.py#L389) · [Matriz](frontend/src/pages/admin/Departamentos.jsx#L422)

**Propuesta.** Reutilizar el permiso departamental `cobranza:operar` y separar en servidor las capacidades de operación, supervisión, gestión y autorización. Al migrar a asignación explícita, preservar el acceso efectivo inicial y efectuar el cambio de cuentas autorizado después de verificar turnos abiertos. Validar revocación y reasignación bajo el bloqueo de la caja. Para ausencias, si el turno está cerrado se puede habilitar temporalmente a una suplente. Si sigue abierto, la habilitación por sí sola no permite ocuparlo ni cerrarlo. Definir con Finanzas quién resuelve esa contingencia; contemplar cierre por el titular antes del cambio o un cierre excepcional, explícito y auditado si se aprueba. Mantener intactas las reglas de Inventario y Comunicados.

## 5. Ciclo de caja y estado de los importes

La apertura captura fondo y nota opcional y registra hora, titular y folio. El turno abierto se identifica por `cerrado_en` vacío, independientemente de la fecha y de la sesión. Inactividad, salida, cierre del navegador y apagado dejan persistidos el turno y los pagos confirmados. El mismo usuario recupera el turno al volver a entrar; un reinicio de servidor conserva el ciclo si usa la misma base persistente. Los cobros en tránsito requieren comprobar el folio antes de repetir, especialmente si se perdió el almacenamiento de la pestaña. [Caja](backend/routers/cobranza.py#L968) · [Autenticación](backend/routers/auth.py#L337) · [Operaciones pendientes](frontend/src/pages/admin/Cobranza.jsx#L658)

`COBRANZA_REQUIERE_TURNO` reconoce `1` y `true`; ausente queda desactivada. `areas` usa la misma variable para mostrar Control de caja. Con la variable activa, el API exige turno propio para efectivo nuevo; una caja ocupada por otra cuenta también bloquea efectivo con la variable desactivada. Transferencias y exenciones admiten operar sin turno y se vinculan si existe turno propio. Las devoluciones en efectivo requieren turno propio y suficiente saldo esperado. Las pruebas alternan la configuración dentro de un entorno local; no se leyó el valor efectivo de cada entorno desplegado. [Configuración](backend/routers/cobranza.py#L968) · [Formulario](frontend/src/pages/admin/Cobranza.jsx#L976) · [Cobro](backend/routers/cobranza.py#L1288)

| Operación | Resultado actual |
|---|---|
| Efectivo | Suma el importe del servicio. Lo entregado por el estudiante y el cambio quedan fuera del total de ingresos. |
| Transferencia | Tiene total separado cuando está vinculada. No altera el efectivo esperado. |
| Exento | Aumenta el conteo de recibos y exenciones sin movimiento de dinero. |
| Cancelación con dinero recibido | Cambia el estado del recibo. El efectivo permanece hasta ejecutar una devolución. |
| Dinero no recibido o rectificado | El detalle reconoce la incidencia. El efectivo esperado todavía incluye el cobro original. |
| Devolución total o parcial | La salida en efectivo se imputa al turno que la ejecuta, incluso si es posterior. La salida bancaria queda en el evento y no reduce efectivo de caja. |
| Reaplicación | El recibo corregido queda vinculado al original y sin turno. El historial suma documentos originales y corregidos en agregados brutos, aunque exista una sola recepción de dinero. |
| Reimpresión | Regenera el documento del mismo folio y refleja su estado, sin generar pago ni movimiento. |

El corte calcula fondo más cobros en efectivo menos devoluciones del turno. La operadora captura efectivo contado o denominaciones; si existe diferencia, se solicita observación. Se guardan fecha de cierre, efectivo cobrado, cantidad de recibos, contado, nota y denominaciones. Otros datos se consultan a partir de los registros vinculados. El cierre y las escrituras relevantes comparten un bloqueo de departamento en PostgreSQL. La confirmación valida el esperado mostrado; una transferencia, una exención o variaciones compensadas pueden cambiar la composición del corte sin cambiar ese valor. [Cálculo y cierre](backend/routers/cobranza.py#L986) · [Movimientos financieros](backend/routers/cobranza.py#L666)

## 6. Hallazgos comprobados y riesgos pendientes de reproducción

| Hallazgo | Evidencia y tratamiento |
|---|---|
| Operación automática de la responsable | Confirmada por backend, interfaz y captura de la matriz. Resolver en Etapa 1. |
| La rectificación por dinero no recibido no corrige el esperado | Confirmada por lectura de `_saldo_financiero` y `_serializar_turno`. La suite existente incluye un corte que espera un importe del recibo sin efectivo recibido y registra la diferencia con nota. Añadir una prueba de regresión que espere cero por ese cobro. [Prueba existente](backend/tests/test_cobranza.py#L638) |
| Doble conteo documental en agregados brutos | Confirmado por lectura de `historial`: suma importes sin excluir `reaplicado`. El recibo corregido no duplica efectivo del turno. Añadir caso de rango que incluya ambos folios y otro que incluya solo el corregido. [Agregados](backend/routers/cobranza.py#L825) |
| Revocación con turno abierto | Riesgo inferido al combinar titularidad de cierre y comprobación de acceso. Probar revocación, cambio de departamento, inactivación y suplencia antes de habilitar la nueva matriz. |
| Resumen concurrente del corte | Riesgo identificado por lectura: el esperado es el único valor del resumen que compara el servidor. Reproducir con conexiones concurrentes de PostgreSQL y un movimiento que deje el esperado igual. |
| Clasificación histórica | Limitación del modelo confirmada por lectura. Usar el área de origen ya guardada cuando exista y una política explícita para clave y categoría históricas desconocidas. |
| Devolución posterior con caja en cero | La validación actual impide la salida si el efectivo esperado es insuficiente. Probar la operación con fondos efectivamente recaudados en el nuevo turno y verificar con Finanzas la alternativa operacional cuando aún no los hay. |

**Resultados ejecutados en esta Etapa 0.** Pasaron 19 pruebas en cuatro suites Jest: Cobranza, ControlCaja, VerificarRecibo e Inicio administrativo. Reproducen comportamientos existentes, como transferencia sin turno, recuperación tras recarga, bloqueo por caja ocupada y requisito de nota cuando hay un faltante. No se confirmó mediante una prueba nueva ninguno de los defectos de backend descritos arriba. Pytest inició y recogió cinco casos. La corrida completa y un segundo intento con cuatro casos se interrumpieron después de quedar sin avance visible y sin emitir el resultado de un caso. Por ello la validación de backend queda pendiente. Los fixtures usan SQLite temporal y carecen de cobertura del bloqueo concurrente de PostgreSQL. [Pruebas de API](backend/tests/test_cobranza.py#L248) · [Entorno aislado de pruebas](backend/tests/conftest.py#L1) · [Pruebas de caja en interfaz](frontend/src/pages/admin/ControlCaja.test.jsx#L8)

## 7. Protección de datos y diseño objetivo

**Datos institucionales protegidos.** Preservar las filas y relaciones de conceptos, claves, categorías, descripciones, departamentos de origen, estados, tarifas y sus vigencias históricas, beneficios y requisitos. Mantener usuarios, departamentos, estudiantes, periodos y configuraciones ajenas. Los pagos identificados por Finanzas como ficticios sirven para desarrollo. La limpieza pertenece a otra etapa y requiere identificación positiva de cada operación de prueba y sus dependencias. La condición de prueba de esos registros es información aportada por Finanzas, pendiente de conciliación con el inventario operativo antes de borrar.

**Efectivo esperado.** Derivarlo de cobros realmente recibidos y devoluciones ejecutadas, con rectificaciones autorizadas y trazables. Usar los pagos y eventos existentes. Una rectificación de un turno cerrado se refleja en la consulta financiera correspondiente y conserva las cifras de cierre originales. Las reaplicaciones cambian el destino documental de un saldo ya recibido. No generan entradas nuevas ni permiten crear fondos o saldos negativos.

**Apertura y corte.** Fijar $0 en servidor para ciclos nuevos, con confirmación breve y lectura compatible de fondos históricos. Mostrar folio, titular, apertura, conteos, cobros, devoluciones, ajustes autorizados y esperado. El corte captura importe contado, calcula faltante o sobrante y exige justificación si difieren. Guardar la versión del resumen que se confirmó, el conjunto de operaciones asociado y los totales necesarios para reimprimir un PDF estable. Usar una versión calculada de las operaciones y eventos relevantes, validada dentro del bloqueo; evitar depender solo del total de efectivo. Preservar la lectura de cortes anteriores y sus denominaciones.

**Interfaz.** Reutilizar formulario de pago, paneles, tablas y estilos de SIGA. Integrar Control de caja, Registrar pago, Historial, Cancelaciones, Reportes y Tabulador según capacidades efectivas. Una tarjeta compacta de estado y enlaces a movimientos y corte cubre la operación cotidiana.

## 8. Reportes

La Etapa 5 se publicó en `2f1dcbf` desde `2f1032d`. Las definiciones monetarias, límites históricos, exportaciones y comprobaciones de producción están en [Reportes financieros de Cobranza](docs/cobranza/05_REPORTES_FINANCIEROS.md).

Actualmente hay historial con filtros por fecha de emisión, concepto, método, usuario, estado, turno y beneficio, más un resumen en Inicio administrativo, una bandeja de cancelación y el historial de cortes. Falta un reporte consolidado departamental por rango de fechas de operación o evento, con exportación. El rango debe funcionar con caja abierta o cerrada y usar límites de día en horario de México. [Historial](backend/routers/cobranza.py#L758) · [Inicio](frontend/src/pages/DashboardAdministrativo.jsx#L37) · [Cortes](backend/routers/cobranza.py#L1035)

| Reporte | Contenido y regla |
|---|---|
| Ingresos generales | Operaciones recibidas, efectivo, transferencias, devoluciones y neto por medio. Contar la entrada original una vez. Registrar las devoluciones por fecha de ejecución y distinguirlas del estado documental. |
| Ingresos por concepto | Clave, concepto, cantidad, cobrado y desglose por medio. Mostrar por separado aplicaciones de saldo. |
| Categorías y áreas | Cantidad e importe por categoría y área de origen. Usar la clasificación histórica disponible y señalar el criterio adoptado para registros antiguos. |
| Cortes | Folio, titular, apertura, cierre, esperado, contado, diferencia y nota; filtrar por cierre. |
| Cancelaciones y devoluciones | Folio, concepto, motivo, solicitante, autorizador, importe cancelado y devuelto y estado de la resolución. Consultar por fechas de los eventos. Identificar vínculo de reaplicación. |
| Becas y descuentos | Complementario. Tipo de beneficio, estudiantes beneficiados según el alcance autorizado, tarifa original, descuento, neto y comprobantes de $0. |

Las proyecciones deben usar importes registrados en el pago y sus eventos, con el mismo criterio en pantalla y exportaciones. ReportLab sirve para el PDF del corte y reportes resumidos; openpyxl para Excel detallado. Aplicar permisos departamentales también en descarga. [Dependencias disponibles](backend/requirements.txt#L17)

### Criterios obligatorios de la Etapa 5

1. Los reportes generales obtienen sus cifras de los pagos y eventos monetarios de Cobranza. El turno es un vínculo opcional para consulta. Una transferencia con turno y una sin turno se incluyen por igual si cumplen los filtros. El reporte de cortes usa la fecha local de cierre y el resumen confirmado. El reporte de ingresos usa la fecha local de registro del cobro y la fecha de ejecución de las devoluciones.
2. Cada entrada original se cuenta una vez, según las reglas vigentes de rectificaciones y reaplicaciones. Abrir, cerrar o descargar un corte no genera ingresos. Las exenciones cuentan como operaciones por $0. La presentación debe identificar entradas brutas, devoluciones ejecutadas y neto por medio.
3. Cada turno nuevo inicia en $0.00. Las transferencias vinculadas se muestran como información complementaria en el corte y su PDF. El efectivo esperado considera el fondo, los cobros físicos y sus movimientos monetarios aplicables. El efectivo contado proviene del arqueo físico. La diferencia es contado menos esperado. Las transferencias y sus devoluciones bancarias no intervienen en esas tres cifras. Las cifras oficiales de un corte cerrado se conservan.
4. Identificar las transferencias como «Ingresos por transferencias registradas» o «Transferencias vinculadas al turno», según el alcance. El importe describe ingresos registrados en SIGA. No acredita saldo bancario disponible, saldo inicial bancario ni conciliación con un estado de cuenta.
5. Caso mínimo de aceptación. Si un turno registra diez cobros por $1,000 en efectivo y una transferencia por $500, el reporte de ingresos muestra $1,500 por ambos medios. El corte presenta $1,000 de efectivo esperado y $500 de transferencias vinculadas. Contar $1,000 arroja diferencia de $0. El turno siguiente muestra fondo y efectivo esperado de $0. Si en ese segundo día se registra una transferencia adicional sin turno, solo ella es ingreso nuevo para ese día y sigue apareciendo en una búsqueda general aunque no tenga corte asociado.

## 9. Etapas, dependencias y criterios de aceptación

| Etapa | Alcance y dependencia | Criterio de aceptación |
|---|---|---|
| 0. Diagnóstico y plan | Este documento. | Alcance, evidencia, pruebas y decisiones identificados para revisión. |
| 1. Permisos | Depende del acuerdo sobre la continuidad del titular. Revisar `user_permissions.py`, `departamentos.py`, `cobranza.py`, rutas y navegación React. | Perfil de supervisión consulta y administra sin operar, incluso ante llamada directa a API. La operadora cobra y aplica beneficios, sin editar el tabulador. Super Admin y otros módulos conservan la conducta aprobada. Probar autoautorización, suplencia y revocación con caja abierta. |
| 2. Integridad monetaria | Puede diseñarse en paralelo con 1. Debe completarse antes de fijar cifras del corte y los reportes. | Cuadrar efectivo normal y cambio, transferencia, exención, cancelación, rectificación, devolución total y parcial, devolución posterior, reaplicación y reimpresión. Validar reintentos y cifras cerradas. |
| 3. Apertura y control de caja | Usa los permisos de 1 y los importes de 2 para la consulta. | Abrir con $0 y recuperar el ciclo tras logout, inactividad, cambio de día, navegador y reinicio. Una sola caja abierta, cobro físico con turno y transferencia/exento fuera de turno. Probar dos ciclos consecutivos el mismo día. |
| 4. Corte, PDF e historial | Depende de 2 y 3. Revisar modelo de turno y agregar persistencia de forma aditiva solo si el diseño del corte lo requiere. | Confirmación con total contado y justificación si difiere. Pruebas concurrentes en PostgreSQL con pagos, devoluciones y cambios de igual esperado. Reintento seguro y documento histórico estable. |
| 5. Reportes | Depende de 2 y del contrato de corte de 4. | Totales del departamento conciliados entre pantalla y archivo; filtros por rango, límites horarios y caja abierta o cerrada; una entrada por dinero recibido. Probar aislamiento por permiso y clasificación histórica. |
| 5.1. Exportaciones operativas | Reutiliza los formatos y validaciones de la Etapa 5. | Descargar PDF y Excel completos desde las seis consultas, con sus filtros y permisos, aviso de cambios, fechas tipadas, y separación de efectivo, transferencias e importes documentales. |
| 5.2. Calidad e identidad de documentos | Reutiliza los generadores de las etapas 5 y 5.1. | Validar nombre y logotipo de Candelaria, legibilidad y paginación de PDF, estructura y tipos de Excel, e identidad en recibos y cortes con su diseño aprobado. |
| 6. Refinamiento UX/UI | Después de validar comportamiento y contratos. | Navegación por facultades, registro actual reutilizado y acciones de caja visibles según estado. Probar escritorio, móvil y teclado. |
| 6.1. Reportes de Cobranza | Refinamiento del centro de Reportes publicado. | Filtros compactos coherentes con exportaciones, indicadores por vista, gráficas accesibles y consulta responsiva. [Etapa 6.1](docs/cobranza/06_1_UX_UI_REPORTES.md) |
| 6.1.1. Refinamiento visual | Parte de la Etapa 6.1 publicada. | Contraste por tema, resumen compacto, barras diarias y escalas con cero explícito. Comparar indicadores y validar tamaños de pantalla. |
| 6.2.0. Confirmación explícita de pagos | Corrección funcional previa al refinamiento de Registro de pagos. | La revisión y el envío implícito no registran. Confirmación explícita, exención por $0.00, protección ante reintento y consistencia de caja e historial. [Evidencia](docs/cobranza/06_2_EVALUACION_REGISTRO_PAGOS.md#etapa-620--confirmación-explícita-de-pagos) |
| 7. Aceptación con Finanzas | Requiere 1–6 en entorno aislado. | La operadora de caja valida cobro, beneficios, turnos, corte y recuperación. La responsable de Finanzas valida supervisión, autorización, tabulador y reportes. Contrastar cifras con escenarios pactados. |
| 8. Preparación y limpieza autorizada | Después de aceptación y aprobación específica. | Verificar versión, configuración y respaldo recuperable. Inventariar folios de prueba con pagos, eventos y turnos dependientes; ensayar el alcance en copia aislada, comparar entidades institucionales antes y después y dejar constancia del resultado. La operación de limpieza queda sujeta a autorización expresa. |

## 10. Decisiones para Finanzas

1. Ratificar turno obligatorio para efectivo y flujo independiente para transferencias y comprobantes de $0. Acordar si los totales del ciclo deben mostrar esas dos operaciones cuando están vinculadas a un turno propio.
2. Confirmar el alcance de consulta y descarga de la operadora de caja y la responsable de Finanzas, y quién puede habilitar o retirar una suplencia. Definir si Super Admin debe conservar la operación de contingencia.
3. Resolver quién puede cerrar un turno si su titular no puede acceder y qué evidencia se necesita. Acordar el tratamiento de efectivo para devoluciones posteriores cuando la caja disponible sigue en $0 y si hacen falta varias devoluciones parciales.
4. Definir cómo mostrar las rectificaciones de turnos cerrados en reportes sin alterar el corte registrado y si se requiere conservar históricamente clave y categoría ante cambios del tabulador.
5. Acordar el formato, campos y firmas del PDF de corte, las exportaciones prioritarias y el criterio para admitir el reporte complementario de beneficios.
6. Antes de limpiar, aprobar la lista inequívoca de operaciones ficticias, las comprobaciones sobre datos institucionales y el momento de intervención.

La Etapa 0 fue aprobada. La Etapa 1 está preparada localmente y se documenta en [Permisos y responsabilidades](docs/cobranza/01_PERMISOS_Y_RESPONSABILIDADES.md). La comprobación concurrente se completó en la candidata. Quedan pendientes la revisión y la transición institucional. La Etapa 2 está preparada localmente. [Integridad monetaria](docs/cobranza/02_INTEGRIDAD_MONETARIA.md) registra la reproducción de los defectos, el cálculo corregido y la validación. Siguen pendientes la transición y aceptación institucional de permisos de la Etapa 1 y la publicación. La Etapa 3 queda pendiente.

## 11. Publicaciones incrementales

El cierre visual de beneficios múltiples confirmó el tema institucional y noche en sesiones completas de frontend con API sintética. El aviso de caja distingue transferencias, exenciones y la disponibilidad de efectivo. La publicación de este incremento permanece pendiente del ensayo institucional y la autorización independiente.

La [compatibilidad múltiple de beneficios institucionales](docs/cobranza/COMPATIBILIDAD_BENEFICIOS.md) se prepara como incremento funcional independiente del refinamiento visual de Registro de pagos. El refinamiento aprobado como alcance presenta vínculos resumidos en escritorio y móvil, edición en panel lateral y consulta clara de requisitos e importes en captura. La revisión 9ef1bfa65210 se conserva. El ensayo del respaldo sintético terminó y quedan el respaldo institucional actualizado, su restauración con ensayo y la autorización expresa.

La Etapa 6.2.0 se publicó el 6 de diciembre de 2026 en 0f444c3. LabControl y dazzling-trust están operativos. Pendiente revisar Tabulador con una sesión supervisora. El refinamiento visual se mantiene pendiente de autorización. el 6 de diciembre de 2026 en `1019c9c`. LabControl y dazzling-trust quedaron operativos. Queda la comprobación autenticada de Reportes con Finanzas.

Se aceptó visualmente la Etapa 6.1.1, incluidos los archivos PDF y Excel revisados. El cierre incremental se publicó en 97e3c9b. Identifica al autor de los eventos y conserva separados los datos del emisor. [Validaciones y pendientes](docs/cobranza/06_1_UX_UI_REPORTES.md#cierre-de-revisión).

La Etapa 6.1 se publicó el 6 de diciembre de 2026. Railway confirmó LabControl y dazzling-trust en `9db00e8`. Queda la comprobación autenticada de consultas y exportaciones con Finanzas.

La Etapa 5.2 se publicó el 6 de diciembre de 2026 tras revisar muestras sintéticas de las seis vistas de Reportes y las seis consultas operativas. Railway confirmó LabControl y dazzling-trust en `e7ced6b`. Queda pendiente revisar una descarga autenticada por perfil con registros existentes.

La Etapa 5.1 se publicó el 6 de diciembre de 2026. Railway confirmó LabControl y dazzling-trust en `b4ea58f`; queda pendiente la comprobación autenticada con ambos perfiles. Antes de este cambio, Reportes ya exportaba consultas completas a PDF y Excel. Los recibos y los cortes ya tenían comprobantes PDF individuales. Se conservan esas acciones y se agregan descargas de la consulta desde Historial de pagos, Movimientos, Historial de cortes, Cancelaciones y devoluciones, Servicios y tarifas, y Becas y descuentos. Los movimientos de la caja activa se identifican como consulta fechada. El tabulador aplica área, estado y concepto con la fecha de referencia de las tarifas. Para verificar la promoción, confirmar el mismo SHA en ambos servicios, comprobar salud y descargar una consulta con cada alcance usando registros existentes.

Las etapas aceptadas localmente pueden promoverse por incrementos funcionales después de probar la candidata exacta. Cada incremento parte del SHA activo en Railway, acota los hunks autorizados, conserva el trabajo de otras ramas y registra pruebas, transición de usuarios, respaldo, criterios de detención y reversión. Se requiere autorización expresa antes de promover a la rama que despliega producción.

El primer incremento propuesto reúne las etapas 1 y 2 y deja pendiente la Etapa 3. Al 4 de diciembre de 2026, GitHub y Railway coinciden en la base de producción `d6a139f`. La candidata se preparó en un worktree aislado y superó la comprobación concurrente en PostgreSQL. Su promoción queda detenida hasta completar la validación de permisos y turnos institucionales y el respaldo restaurable. [Control de publicación 01](docs/cobranza/CONTROL_PUBLICACION_01.md)

El primer incremento ya tiene candidata local, rama `codex/cobranza-release-01`, con código `9bfea1b42600c05bf08939266c51255b3b8a6e8e` sobre `d6a139fa6c8aa7e1bd86415f9ab0bda8a6e8c4ac`. La comprobación concurrente se ejecutó en PostgreSQL 18.7 aislado. Quedan la transición institucional, el respaldo restaurable y la autorización de promoción. [Candidata de publicación 01](docs/cobranza/CANDIDATA_PUBLICACION_01.md)

La metodología incremental se aplica a todo SIGA. Cada funcionalidad parte de una base estable recién verificada, se aísla en una rama o worktree y se integra con un commit identificable solo después de probar la candidata exacta. Al autorizar una promoción se registran las versiones reales de los dos servicios y su reversión. El siguiente trabajo parte de la nueva base estable, con puntos de integración antes de acumular etapas. [Continuidad de SIGA](docs/CONTINUIDAD_SIGA.md)

## Homologación financiera y documental · 8 de diciembre de 2026

La candidata independiente parte de `b37de6a` y conserva la confirmación posterior al cierre. Efectivo y bruto recibido permanecen al frente de la caja. El desglose separa folios, rectificaciones, devoluciones, reaplicaciones y descuentos por estado. Las cifras acreditadas de cortes históricos se conservan y se distingue la ausencia de evidencia.

Se contrastaron los contratos de caja, Historial, Reportes, movimientos, PDF y Excel. Pasaron 279 pruebas de frontend, 39 de backend y la validación sintética en Chrome. Queda la autorización para promover, la revalidación de la base y el respaldo y la verificación institucional no destructiva tras la publicación. [Diccionario y validación](docs/cobranza/DICCIONARIO_INDICADORES_COBRANZA.md)
