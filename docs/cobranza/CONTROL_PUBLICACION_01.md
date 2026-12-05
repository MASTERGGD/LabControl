# Control de publicación 01 · Cobranza de SIGA UTECAN

**4 de diciembre de 2026, hora de Ciudad de México. Estado: detener la promoción a producción y preparar una candidata aislada cuando se autorice.**

Las etapas 1 y 2 pueden publicarse como un incremento de Cobranza independiente. La integración requiere partir del código desplegado y trasladar solo los cambios funcionales y de pruebas de esas etapas. La rama de trabajo está 29 commits detrás de producción y su árbol local incluye otros desarrollos. Copiar archivos completos o publicar la rama actual podría retirar mejoras que SIGA ya tiene en producción. La revisión fue de solo lectura hasta la elaboración de este documento y la actualización del plan maestro.

## Resultado en producción · 5 de diciembre de 2026

Se promovió `f493a805d2f1d76ab4cd2ace2d913862bd6da9dc` por avance rápido de `codex/demo-railway`. Railway confirmó ambos despliegues en estado SUCCESS: LabControl `f7e6678a-5758-4013-a830-2d07bedafd3e` y dazzling-trust `e2545493-ac69-4f4e-bf92-7f991cd30583`. No fue necesario revertir.

Antes de promover se verificó que los dos servicios partían de `d6a139f`, que el indicador `COBRANZA_REQUIERE_TURNO` estaba ausente y que las huellas de los dos archivos cifrados coincidían con las del respaldo ya restaurado. La consulta institucional confirmó una sola cuenta afectada, la supervisora de Finanzas, cero turnos abiertos, PostgreSQL 18.6 y Alembic `e3f07cb39a61`. No se editaron permisos, tabulador ni datos institucionales.

En producción respondieron con HTTP 200 la portada, `/health` y `/health/db`. La sesión supervisora mostró Historial y Tabulador sin Registrar pago. La sesión de operación volvió a la pantalla de acceso al recargar. Quedan pendientes su validación con sesión nueva, el contenido del Tabulador y sus beneficios, la reimpresión y QR de un recibo existente y la consulta autenticada de los módulos académicos.

Las secciones siguientes conservan las evidencias y decisiones de preparación en su contexto histórico.

## Git y diferencia con producción

| Verificación | Resultado |
|---|---|
| Rama de desarrollo | `codex/beneficios-reinscripcion` |
| Último commit local | `79cd49bb5104281bc286755dd66ab7898fc64639` |
| Rama de producción | `codex/demo-railway`, fuente tanto de frontend como de backend en Railway |
| SHA de producción y remoto | `d6a139fa6c8aa7e1bd86415f9ab0bda8a6e8c4ac`, coincide en el último despliegue exitoso de ambos servicios, GitHub consultado con `git ls-remote` y la referencia local `origin/codex/demo-railway` |
| Relación entre puntas | Cero commits exclusivos del HEAD local y 29 exclusivos de la rama desplegada. Las etapas 1 y 2 están en el árbol sin confirmar. |
| Área de preparación | Vacía al comenzar la auditoría |
| Árbol de trabajo | 39 archivos rastreados modificados y 38 entradas sin rastrear en la salida normal de Git, incluidas carpetas agrupadas. Estas cifras son previas a este documento. |
| Dependencias e infraestructura | Sin diferencias detectadas en requisitos Python, manifiestos y lockfile npm, Dockerfiles, arranque del backend o Railway TOML entre el árbol evaluado y el SHA desplegado. `frontend/nginx.conf` sí difiere frente a producción, por el cambio de CSP ya desplegado que no está en la rama local. |
| Migraciones | Las etapas 1 y 2 carecen de cambios de esquema. El archivo local sin rastrear `e3f07cb39a61_observacion_recibo_cobranza.py` tiene el mismo blob Git que la versión de producción y ya figura en `d84d2cf`. El changelog registra su aplicación anterior y los logs del despliegue actual muestran Alembic con PostgreSQL y finalización de migraciones. La revisión activa exacta de la base no se consultó. |
| Variables | El incremento no requiere cambios de variables. La variable de caja se trata en la sección de Railway. |

Desde el HEAD local, los 29 commits de producción incorporan recibos triples, papel e impresión PDF, observaciones y cancelación visible, además de mejoras de historial docente, asistencia, expediente, tutorías y calendario. La última publicación registrada en la copia local del changelog es `1e92236`, que ya está incluida en producción. Los siete commits publicados después son `2196ef8`, `4e889c5`, `eab9689`, `9c3015d`, `67f45cc` (tutoría y reportes), y `e2f3e12`, `d6a139f` (calendario). El SHA desplegado coincide con la rama remota, por lo que no se observó una cola de commits de esa rama por publicar en el momento de la consulta. [Cambios locales documentados](../../CHANGELOG.md) · [Continuidad](../CONTINUIDAD_SIGA.md)

## Inventario y alcance de la candidata

| Grupo | Cambios encontrados y tratamiento propuesto |
|---|---|
| **Cobranza Etapa 1** | Incluir los hunks del permiso explícito y supervisión en `backend/services/user_permissions.py`, `backend/routers/cobranza.py`, `departamentos.py` y `usuarios.py`. En frontend, solo los hunks correspondientes de `App.jsx`, `AdminLayout.jsx`, `DashboardAdministrativo.jsx`, `Cobranza.jsx`, `ControlCaja.jsx` y `Departamentos.jsx`. Incluir las aserciones de permisos de `test_cobranza.py` y los casos de interfaz pertinentes. |
| **Cobranza Etapa 2** | Incluir el cálculo de ingresos, caja y rectificaciones de `backend/routers/cobranza.py` y los hunks de presentación en `Cobranza.jsx`, `ControlCaja.jsx` y `DashboardAdministrativo.jsx`. Incluir `test_integridad_cobranza.py` y los casos monetarios de los tests compartidos del backend y frontend. |
| **Otros cambios de Cobranza** | El modelo local de Cobranza ya coincide con producción y el archivo de migración de observaciones es idéntico. `recibo_cobranza.py` y partes de `cobranza.py`, `Cobranza.jsx` y sus pruebas difieren en impresión y recibos. Conservar el comportamiento publicado del recibo triple, visor, descarga, marca de cancelación, QR y CSP. Excluir los hunks del recibo ajenos al incremento. |
| **Laboratorios y asistencia** | Cambios locales en `AgendaPracticasDocente.jsx`, `SesionClase.jsx`, `ClaseAsistencia.jsx`, `docencia.py`, `test_flujo_clase_laboratorio.py` y `test_cierre_academico.py`. También hay una herramienta local de reinicio de operaciones de práctica. Excluir los hunks y la herramienta. |
| **Tutorías y expediente** | Cambios en `MisTutorados.jsx`, `test_reportes_tutor.py`, `ReportesRecibidos.jsx` y su prueba sin rastrear. Algunos archivos existen también en la rama desplegada. Conservar esas versiones desplegadas y evitar incorporar copias locales por su nombre. |
| **Calendario e historial académico** | Cambios en `horarios.py`, `test_siga_horarios.py`, `MiHorarioDocente.jsx`, `HistorialClasesDocente.jsx`, `PendientesCierre.jsx` y pruebas asociadas, más `historial_clases.py`, `test_historial_clases.py` y `bloquesReservaDocente.js` sin rastrear. El calendario publicado se conserva en la base. |
| **Inventario** | No se observó cambio dedicado en su router o pruebas. Comparte la matriz de Departamentos y la navegación. Mantener sus hunks ajenos a Cobranza fuera y probar su comportamiento. El fallo de categoría personalizada ya se reprodujo en la base de la Etapa 1 y requiere comparar nuevamente con `d6a139f` si aparece en la candidata. |
| **Otros módulos** | Comunicados y sus pruebas, Inicio docente, cambio obligatorio de contraseña, navegación docente, documentación y manuales. Excluirlos. `Departamentos.jsx` contiene hunks ajenos a la matriz de Cobranza. |
| **Configuración e infraestructura** | No incorporar el retroceso de `nginx.conf` frente a producción ni artefactos de infraestructura, automatizaciones de otros proyectos, carpetas temporales, salidas, cachés, registros, respaldos o configuración local sin rastrear. |

**Conjunto candidato propuesto:** base exacta `d6a139fa6c8aa7e1bd86415f9ab0bda8a6e8c4ac` más los hunks de las dos filas de Cobranza y sus pruebas. Una futura rama candidata debe derivar del SHA efectivamente desplegado y volver a comprobarse si producción avanza. Revisar especialmente los confines de los hunks de `Cobranza.jsx` y `Departamentos.jsx`. Las capacidades de la API, navegación y sesión de la Etapa 1 deben viajar juntas. La UI monetaria de la Etapa 2 depende del nuevo contrato `ingresos` del backend. Los campos documentales legados se conservan. Todavía no existe un commit candidato. [Etapa 1](01_PERMISOS_Y_RESPONSABILIDADES.md) · [Etapa 2](02_INTEGRIDAD_MONETARIA.md)

## Railway · estado consultado

Se consultaron metadatos de despliegue, fuentes, nombres de variables, volúmenes y registros de arranque. La CLI verificó el inventario de ambientes mediante el ID explícito de proyecto, sin vincular la carpeta local.

| Servicio | Último despliegue exitoso y estado |
|---|---|
| LabControl, API | `d6a139f`, 4 de diciembre de 2026 a las 14:16, `SUCCESS`. Fuente GitHub `codex/demo-railway`, raíz `/backend`. Volumen `siga-persistent-files` en `/siga-persistent`. |
| dazzling-trust, frontend | `d6a139f`, 4 de diciembre de 2026 a las 14:16, `SUCCESS`. Misma fuente y rama, raíz `frontend`. |
| Postgres | PostgreSQL 18, imagen `postgres-ssl:18`, despliegue `SUCCESS` del 22 de agosto de 2026 a las 05:55. Volumen `postgres-volume`, red privada y cero proxies TCP públicos configurados. |

- **Ambientes.** Solo se encontró `production` en el inventario visible de SIGA UTECAN. No se observó trabajo de despliegue en curso ni configuración staged en el estado consultado.
- **Despliegue automático.** Ambas fuentes GitHub están conectadas a la rama de producción y exponen `checkSuites=false`. El historial reciente muestra nuevos SHA sucesivos en esa misma rama. Esto es consistente con autodespliegues. La interfaz de lectura no expone el selector explícito de activación. Tratar cualquier push a esa rama como un posible despliegue inmediato y verificar el selector en Railway antes de planear la promoción. [Autodespliegue de GitHub en Railway](https://docs.railway.com/deployments/github-autodeploys)
- **Control de caja.** `COBRANZA_REQUIERE_TURNO` no figura entre los nombres ni entre las variables selladas del backend en producción. El Dockerfile y arranque revisados carecen de una asignación alternativa y el código usa el valor desactivado por defecto cuando está ausente. Con esa configuración, Control de caja sigue oculto en la navegación y efectivo nuevo no exige turno propio por esa variable. La Etapa 1 sí modifica quién puede registrar pagos incluso con Control de caja desactivado. [Evaluación de la variable](../../backend/routers/cobranza.py#L1022)
- **Recuperación.** Railway reportó cero respaldos y cero programaciones para los volúmenes de PostgreSQL y del backend. Los despliegues de aplicación anteriores consultados aparecen como aptos para rollback a la fecha de la lectura. Un respaldo externo previo está documentado para la publicación de observaciones, pero su disponibilidad y restaurabilidad actuales no se verificaron. La capacidad y elegibilidad de nuevos snapshots se deben confirmar para el plan y ocupación actuales. Railway documenta que la restauración de un backup de volumen opera dentro de su mismo proyecto y ambiente. [Backups de volúmenes](https://docs.railway.com/volumes/backups)

## Transición de permisos

Después del cambio, la responsabilidad de Finanzas otorga supervisión y gestión. Operar exige `cobranza:operar` explícito en el departamento. El código conserva la excepción existente de Super Admin. Una cuenta que actualmente opere por asignación automática y carezca de una fila activa de operación perdería esa acción al publicar. Una operadora con permiso explícito activo conserva el registro de pagos. La supervisora conserva tabulador y consulta, con facultades específicas para cancelaciones y devoluciones.

El alcance permitido de esta consulta fue configuración y despliegue. No se consultó la matriz vigente de las cuentas institucionales ni turnos en la base de producción. Las capturas previas son ilustrativas y no acreditan las asignaciones actuales. Por ello sigue pendiente demostrar que la publicación no cause una pérdida inesperada de acceso.

**Condición previa de promoción:** Finanzas debe revisar las cuentas operadoras y cualquier suplencia y un administrador autorizado debe contrastar permisos explícitos, departamento, rol, actividad y titularidad de turnos. Antes del cambio de versión, utilizar la administración existente para registrar y auditar, con autorización separada, el permiso explícito de quien necesite conservar operación. La API actual admite un alta explícita aun si la matriz anterior muestra una casilla automática deshabilitada. Si hay un turno abierto, comprobar que su titular conserve capacidad efectiva de cierre durante la transición. Reservar el retiro de privilegios por la matriz objetivo para después de comprobar continuidad y realizar el corte que corresponda. Probar un nuevo inicio de sesión y la navegación con ambos perfiles. [Transición de la Etapa 1](01_PERMISOS_Y_RESPONSABILIDADES.md) · [Permisos en API](../../backend/routers/departamentos.py#L393)

## Validación PostgreSQL y estrategia

| Alternativa | Evaluación |
|---|---|
| PostgreSQL local con Docker | Primera opción si el motor local puede iniciarse. Usar PostgreSQL 18, base desechable, cuentas y datos sintéticos, conexiones independientes y sin puertos expuestos fuera del equipo si se necesita publicar un puerto. El ejecutable Docker existe, pero su motor local no estaba accesible durante la auditoría. |
| PostgreSQL local independiente | Alternativa si Docker sigue indisponible. Usar una instalación local aislada de PostgreSQL 18, base dedicada y datos sintéticos. Requiere más preparación del equipo y evita consumo adicional en Railway. No se encontró `postgres` o `psql` en el PATH durante la auditoría. |
| Staging en Railway con base independiente | Útil para ensayar conexión, arranque, health checks y transición de UI si la ejecución local no basta. Debe usar su propia base, volumen, variables y datos de prueba. Requiere autorización y genera consumo de recursos. [Ambientes Railway](https://docs.railway.com/environments) · [Uso del proyecto](https://docs.railway.com/projects/project-usage) |

**Estrategia recomendada: C, seguida de A si pasa los controles.** Preparar una candidata enfocada desde el SHA desplegado, comprobarla en PostgreSQL 18 local y autorizar una promoción coordinada de backend y frontend. La opción B queda como respaldo si falta un entorno local aislado o se necesita ensayar la topología de Railway. La opción D requiere una autorización separada y evidencia propia de que cada desarrollo está terminado. El incremento de Cobranza puede atenderse sin ese alcance adicional.

## Plan de publicación propuesto

1. **Congelar la base y revisar el diff.** Confirmar de nuevo SHA GitHub/Railway, automatismos y la versión por servicio. Preparar la rama aislada solo con autorización. Verificar que el diff conserva recibos publicados, calendario, tutorías, CSP, dependencias y grafo Alembic. Registrar el SHA de la candidata y el par de despliegues anterior.
2. **Validar la candidata exacta.** Repetir las suites de Cobranza, caja, departamentos, usuarios, permisos, comunicados e inventario, y ejecutar frontend y compilación. Las 25 pruebas de backend en SQLite y 261 de frontend documentadas son evidencia sobre la implementación local previa. Sobre PostgreSQL 18 aislado se deben probar apertura simultánea, revocación e inactivación frente a apertura, titularidad, cobro/devolución concurrentes, reintentos y conservación de cortes. Comparar regresiones con la misma base `d6a139f`. Verificar además transferencia duplicada, QR, PDF triple, cancelaciones, reaplicación y dinero no recibido.
3. **Respaldar y comprobar restauración.** Respaldo lógico completo autorizado y cifrado fuera del repo, hash y restauración ensayada en una base aislada con la misma revisión. Verificar tablas y conteos de conceptos, tarifas y su historial, beneficios y vigencias, usuarios, estudiantes, departamentos, periodos, pagos, eventos y cortes, además de áreas académicas e inventario. Si se autoriza un snapshot de Railway, tratarlo como complemento. Proteger también el volumen de archivos y verificar su recuperación. Registrar responsable y tiempo de recuperación. Evitar exponer temporalmente la base o reutilizar producción para pruebas concurrentes.
4. **Confirmar permisos y compatibilidad.** Completar el inventario y la transición autorizada descritos antes. Verificar revisión real de Alembic y el grafo de la candidata. El arranque ejecuta `alembic upgrade head` automáticamente y aborta si falla. Una candidata de estas dos etapas no debe introducir revisiones nuevas. Si existe una discrepancia de esquema, detener la promoción hasta explicarla. Mantener variables, dominios, raíces, volúmenes, configuración de red y `COBRANZA_REQUIERE_TURNO` tal como están. [Arranque del backend](../../backend/start.sh#L40)
5. **Promover en ventana coordinada.** Solicitar autorización del SHA exacto. Si la rama activa despliega ambos servicios tras un único push, asumir que Railway inicia los dos en paralelo. Usar una ventana sin captura para la transición y aceptar tráfico operativo solo cuando ambos estén en la candidata. Si el mecanismo autorizado permite ordenar, primero API compatible, verificar salud y arranque, y luego frontend. Si alguno falla, detener la reapertura del módulo.
6. **Aceptar el incremento.** Comprobar el SHA y estado de ambos servicios, `/health` y carga del frontend, acceso institucional autorizado con ambos perfiles, consulta de tabulador, totales y descarga de recibos existentes. La validación monetaria con escrituras se realiza en la base aislada. Verificar continuidad de Inventario, Comunicados y la navegación académica. Confirmar la disponibilidad de reversión y comunicar la reapertura de Cobranza.

**Detener si** falta autorización, se desplaza la base, hay cambios de alcance, falla cualquier escenario nuevo, PostgreSQL concurrente sigue pendiente, falta respaldo comprobado, hay un titular sin capacidad de cierre, aparecen revisiones de esquema no contempladas, o frontend y backend quedan en versiones incompatibles. Detener también ante discrepancias de importes, PDF o acceso institucional durante la comprobación posterior.

## Reversión

1. Suspender temporalmente escrituras de Cobranza, registrar SHA y momento del incidente y verificar si hubo operaciones desde la promoción.
2. Reponer los dos despliegues exitosos anteriores confirmados en la ventana. Si la base sigue en `d6a139f`, ese es el par de referencia. Usar los mecanismos autorizados del entorno y comprobar salud, frontend y permisos efectivos antes de reabrir.
3. Revisar las asignaciones explícitas hechas durante la transición. Volver al código anterior reintroduce la operación automática de la responsable y no deshace asignaciones ni operaciones registradas. Revertir solo cambios de permiso autorizados, después de revisar los turnos abiertos. Preservar folios, movimientos y cortes registrados durante la ventana.
4. Para estas etapas, la reversión prevista es de código. No aplicar downgrade ni restaurar producción como parte rutinaria del rollback. Si hubiera pérdida o corrupción de datos, detener escrituras y activar un procedimiento aparte con respaldo de la actividad reciente, restauración ensayada, conciliación de registros y autorización expresa.

**Decisión actual:** detener la publicación. El incremento es separable por hunks y queda propuesto para revisión. La creación de la candidata, la transición de permisos, la validación concurrente, el respaldo y la promoción siguen pendientes de autorización o comprobación. Producción permanece en su versión verificada. No se inició la Etapa 3.

**Actualización de la candidata.** La comprobación concurrente posterior en PostgreSQL 18.7 está documentada en [Candidata de publicación 01](CANDIDATA_PUBLICACION_01.md). Las condiciones institucionales se mantienen pendientes.
