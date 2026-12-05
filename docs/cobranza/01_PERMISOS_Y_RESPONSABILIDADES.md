# Etapa 1 · Permisos y responsabilidades de Cobranza

Publicada en Railway el 5 de diciembre de 2026 como parte de la Publicación 01. La concurrencia en PostgreSQL 18 fue aprobada. Las secciones de validación local conservan sus resultados históricos. [Resultado en producción](CONTROL_PUBLICACION_01.md#resultado-en-producción--5-de-diciembre-de-2026)

**4 de diciembre de 2026 · Preparada localmente para revisión**

## Diagnóstico y línea base

Antes del cambio, la responsabilidad de Finanzas concedía Cobranza automáticamente en la sesión, la API y la matriz departamental. La responsable podía operar aunque careciera de una asignación explícita. Se revisaron el estado de Git, Continuidad y el changelog. El árbol ya tenía cambios de Cobranza y otros módulos, que se conservaron.

Pytest recogía los casos y quedaba detenido al entrar al TestClient. Un ensayo con faulthandler mostró AnyIO y asyncio detenidos en el accept del socket interno de Windows, antes de ejecutar el endpoint. Se revisaron los requisitos de prueba y los fixtures: conftest establece SQLite temporal antes de importar la aplicación, la aplicación de prueba carece de lifespan de producción y las tablas se crean en el motor de pruebas. Con el mismo intérprete y la misma suite fuera del sandbox de sockets, pasaron los cinco casos originales de Cobranza. Comando de referencia desde la raíz con el intérprete del entorno local: `python -B -m pytest backend/tests/test_cobranza.py -o faulthandler_timeout=20`. [Fixtures](../../backend/tests/conftest.py#L18) · [Dependencias de pruebas](../../backend/requirements-dev.txt)

## Matriz de acceso

| Facultad | Antes | Después |
|---|---|---|
| Acceder a Cobranza | Operación, consulta departamental o autorización; la responsable entraba por operación automática | Se reconocen esas facultades y la supervisión derivada de ser responsable de Finanzas |
| Registrar pago y abrir caja | Responsable de Finanzas, permiso explícito de operación o Super Admin | Permiso explícito de operación en Finanzas o Super Admin |
| Realizar corte | Titular de un turno con acceso operativo | Titular de un turno con permiso operativo. La supervisión permite consulta |
| Consultar caja, movimientos y cortes | Operadores con alcance propio y gestores con alcance del departamento | Alcance propio para operadores; alcance departamental para responsable, Super Admin y consulta departamental |
| Consultar historial y reimprimir | Alcance propio o permiso de consulta departamental | Se conserva el permiso de consulta y la responsable tiene alcance por supervisión |
| Aplicar becas o descuentos | Operación y permiso específico | Operación explícita y permiso específico. Se conservan vigencias y restricciones |
| Administrar conceptos, tarifas y beneficios | Responsable o Super Admin | Responsable o Super Admin, aun cuando la responsable carezca de operación |
| Solicitar, autorizar y ejecutar devoluciones | Facultades específicas; autorización por segunda persona | Se conservan las facultades, la segunda persona y el PIN presencial. La devolución en efectivo mantiene turno propio y saldo suficiente |
| Reportes consolidados | Pendientes | Pendientes |

El perfil objetivo de caja combina operación, becas y descuentos, historial departamental, solicitud y ejecución de devoluciones. El perfil de supervisión combina la responsabilidad del departamento y la facultad de autorización. La aprobación de la matriz institucional de cada cuenta queda para la transición. Las facultades de Super Admin existentes incluyen operar y gestionar en Finanzas y consultar el alcance departamental. La regla de titularidad del corte y las validaciones de separación de solicitante y autorizador también se aplican a Super Admin.

## Cambios y protección de una caja abierta

- `opera_cobranza_en` es la comprobación de operación de sesión, API y matriz. La sesión expone `cobranza:supervisar` como capacidad derivada, sin una nueva asignación gestionable. [Permisos efectivos](../../backend/services/user_permissions.py#L46)
- `_acceso` separa operación, administración y consulta. `_bloquear_caja` relee y bloquea la cuenta al operar y comprueba que su función de sesión siga habilitada. PIN y administración de beneficios conservan sus verificaciones de autorización. [Router](../../backend/routers/cobranza.py#L37) · [Bloqueo](../../backend/routers/cobranza.py#L975)
- `actualizar_permiso_departamental` admite configurar Cobranza para la responsable y devuelve 409 si se intenta revocar a la titular con un turno abierto. La revocación y la apertura comparten el bloqueo de departamento en PostgreSQL. `editar_usuario` y `eliminar_usuario` bloquean la fila de usuario, compartida con la apertura, y protegen el turno ante inactivación, cambio de departamento o pérdida de función operativa. La edición, desactivación e importación de departamentos protegen los ciclos abiertos si el área dejaría de admitir Cobranza. El corte sigue en manos de la titular. Una suplente autorizada puede abrir después de concluir ese ciclo. [Departamentos](../../backend/routers/departamentos.py#L392) · [Usuarios](../../backend/routers/usuarios.py#L262)
- La matriz React deja editar la casilla de Cobranza y la navegación usa las capacidades efectivas. Una supervisora puede entrar por enlace directo a Caja o Tabulador. Control de caja sigue condicionado a la configuración existente. [Matriz](../../frontend/src/pages/admin/Departamentos.jsx#L422) · [Navegación](../../frontend/src/pages/admin/Cobranza.jsx#L1595) · [Panel de caja](../../frontend/src/pages/admin/ControlCaja.jsx#L188) · [Inicio](../../frontend/src/pages/DashboardAdministrativo.jsx#L37)

## Compatibilidad y reversión

La transición propuesta utiliza el permiso existente y su administración auditada. Antes de publicar, inventariar las cuentas que operan por la antigua asignación automática, comprobar si son elegibles para la asignación departamental y revisar turnos abiertos. Con autorización institucional, dar de alta explícitamente a quienes deben conservar acceso mediante el endpoint existente antes del cambio de versión; verificar cada titular de caja y las facultades de suplencia. Una cuenta cuya relación con Finanzas impida la asignación debe resolverse con Finanzas antes de publicar. Después de comprobar la continuidad, aplicar la matriz acordada de supervisión y operación. Esta etapa carece de cambios de esquema o backfill y la transición queda pendiente de autorización operativa.

Para revertir una publicación futura, volver a la versión anterior de frontend y backend. Esa versión reintroduce el acceso operativo automático de la responsable, por lo que debe comprobarse ese efecto antes de reabrir la operación. Revisar los permisos explícitos registrados durante la transición y revertir solo los cambios autorizados mediante la matriz, verificando turnos abiertos antes de retirar facultades. Para revertir la preparación local, retirar únicamente los cambios de esta etapa, conservando el trabajo previo. No hay esquema ni datos que restaurar por esta preparación.

## Validación y evidencia

Pasaron las 261 pruebas de frontend y los 22 casos locales de Cobranza y Departamentos. Una ronda adicional que incluyó Cobranza, Usuarios, Inventario, Comunicados y RBAC terminó con 64 casos aprobados y un fallo. El caso de categoría personalizada de Inventario esperaba 201 y recibió 409 porque el elemento ya existía en el catálogo base. Una copia limpia de Git HEAD reprodujo la misma respuesta, por lo que el fallo es previo a esta intervención. [Caso de Inventario](../../backend/tests/test_inventario.py#L131)

La evidencia de interfaz es una prueba DOM de Cobranza con una sesión supervisora simulada y una operación pendiente en almacenamiento de pestaña. Comprueba que un enlace directo abre la caja departamental y muestra su folio, movimientos y cortes. En esa sesión, Registrar pago, Abrir caja y Realizar corte están ausentes y el Tabulador conserva Nuevo concepto y Becas y descuentos. Las pruebas originales cubren operación de Caja, transferencia, recibos y recuperación. [Prueba de supervisión](../../frontend/src/pages/admin/Cobranza.test.jsx#L487)

Las comprobaciones de API cubren la separación, permisos efectivos, PDF departamental, bloqueo de revocación y de inactivación con turno abierto, y apertura de suplencia tras el corte. Las pruebas de cancelación existentes cubren autorización por otra persona, PIN, devoluciones y reaplicaciones. [Pruebas](../../backend/tests/test_cobranza.py#L251)

**Pendientes.** La semántica concurrente de bloqueo debe comprobarse con PostgreSQL local y conexiones independientes. No se encontró una instancia local disponible y el motor Docker local no estaba iniciado. SQLite prueba las decisiones y el índice de turno abierto, pero no valida el bloqueo de filas de PostgreSQL. Quedan también la comprobación con sesión institucional, la transición de permisos y la aceptación de la matriz. Se usó evidencia DOM automatizada y no capturas de una sesión real.

## Etapa 2

Tras revisar esta etapa, reproducir el efectivo esperado con ingreso rectificado y los agregados de ingresos con reaplicación. Preservar las cifras cerradas y separar los importes documentales de las entradas y salidas ejecutadas. La Etapa 2 permanece pendiente.

**Actualización de la candidata.** La comprobación concurrente posterior en PostgreSQL 18.7 está documentada en [Candidata de publicación 01](CANDIDATA_PUBLICACION_01.md). Las condiciones institucionales se mantienen pendientes.
