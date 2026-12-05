# Candidata de publicación 01 · Cobranza SIGA UTECAN

**4 de diciembre de 2026 · Candidata integrada localmente · Promoción detenida**

| Referencia | Valor |
|---|---|
| Rama candidata | `codex/cobranza-release-01` |
| SHA de origen del trabajo local | `79cd49bb5104281bc286755dd66ab7898fc64639`, rama `codex/beneficios-reinscripcion` |
| SHA base de producción | `d6a139fa6c8aa7e1bd86415f9ab0bda8a6e8c4ac`, confirmado en GitHub, frontend y backend activos en Railway |
| SHA candidato validado | `9bfea1b42600c05bf08939266c51255b3b8a6e8e`. El commit posterior de documentación describe este incremento y carece de cambios de ejecución. |
| Worktree | `tmp/cobranza-release-01`, separado del árbol de origen |
| Instalación administrativa | Ningún cambio publicado. Siguen pendientes la transición de cuentas, el respaldo institucional y la autorización de promoción. |

## Protección del trabajo local

Antes de abrir el worktree se registraron rama, HEAD, diferencias rastreadas, área de preparación e inventario de archivos sin rastrear. Se creó un respaldo temporal verificado y, con el árbol de origen preservado, una copia duradera en `%LOCALAPPDATA%/SIGA/Respaldos-locales/trabajo-20261204-230206/trabajo-local.zip`.

- **SHA-256** `6e10847d1db3f3bf49decbe1e2c3812bda77ef90db8d27329c61f3cc9bb42e40`.
- **Cobertura.** 39 archivos rastreados con cambios y 84 archivos respaldados en total, además de dos parches Git y un manifiesto. Se comprobó el CRC del ZIP y la huella individual de sus entradas. El manifiesto identifica 19 grupos auxiliares excluidos, entre ellos worktrees previos, salidas y cachés. Esos grupos quedaron en su ubicación y sin intervención.
- El ZIP y las huellas se guardaron fuera del repositorio. La rama, el índice y los archivos del árbol original se preservaron.

## Diferencia integrada frente a d6a139f

El commit de código modifica 15 archivos, incluidos dos archivos nuevos de pruebas. Los cambios se integraron por fragmentos sobre la versión desplegada.

| Archivos | Funciones, contratos o comportamiento |
|---|---|
| `backend/services/user_permissions.py`, `backend/routers/departamentos.py`, `backend/routers/usuarios.py` | `opera_cobranza_en` identifica la operación explícita y la sesión expone la supervisión derivada. Se permite editar el permiso de operación de la responsable y se rechaza con 409 la revocación o el cambio que deje un turno abierto sin su titular. |
| `backend/routers/cobranza.py` | `_acceso` y `_bloquear_caja` separan alcance y operación y usan el bloqueo de departamento y cuenta. `_recepcion_rectificada`, `_importe_recibido` y `_ingresos_historial` calculan entradas efectivas. El historial amplía `ingresos` con bruto, devuelto, neto y reaplicado. `vigencia` conserva sus valores documentales. Movimientos agrega rectificaciones y caja actual conserva el efectivo oficial de cortes cerrados. |
| `App.jsx`, `AdminLayout.jsx`, `Departamentos.jsx`, `Cobranza.jsx`, `ControlCaja.jsx`, `DashboardAdministrativo.jsx` | Navegación por facultad. La responsable puede supervisar y administrar sin operar. Los paneles muestran ingresos recibidos y rectificaciones sin confundirlos con el importe documental ni con devoluciones ejecutadas. |
| `test_cobranza.py`, `test_integridad_cobranza.py`, `test_cobranza_postgresql.py`, `Cobranza.test.jsx`, `DashboardAdministrativo.test.jsx` | Casos operativos, integridad, concurrencia en PostgreSQL 18 y regresiones de interfaz. |

Se resolvieron solapamientos en el router y pantalla de Cobranza, en pruebas compartidas y en Departamentos. Se conservó `a4-triple` como formato predeterminado en la API, el visor, las acciones de impresión y descarga, y sus pruebas. En la primera aplicación selectiva, algunas inserciones quedaron desplazadas por los fragmentos de PDF omitidos. Las pruebas detectaron el desplazamiento. Se reconstruyeron los fragmentos usando las posiciones originales de `d6a139f` y verificando las líneas que reemplaza cada fragmento antes de generar el commit.

El generador de recibos, las migraciones, el modelo de Cobranza, las dependencias y `frontend/nginx.conf` conservan sus blobs de producción. El diff no contiene cambios de código de tutorías, calendario, expediente, laboratorios, asistencia, inventario ni comunicados. Se conservan recibos triples A4/Carta, observaciones, QR, marca de cancelación, visor y descarga PDF. Se mantuvieron las pruebas publicadas de los formatos y rutas de impresión. [Alcance inicial](CONTROL_PUBLICACION_01.md) · [Permisos](01_PERMISOS_Y_RESPONSABILIDADES.md) · [Contrato monetario](02_INTEGRIDAD_MONETARIA.md)

## Pruebas del candidato

- **Backend con SQLite temporal.** 83 de 84 pruebas aprobadas en Cobranza, integridad, Departamentos, Usuarios, RBAC, Inventario y Comunicados. El único fallo es `test_catalogo_inventario_permite_categoria_personalizada`, con HTTP 409 donde se esperaba 201. Se reprodujo con la misma respuesta en una copia limpia de `d6a139f`. No se ajustó Inventario.
- **PostgreSQL 18.7.** Cuatro pruebas concurrentes aprobadas, con sesiones independientes y datos sintéticos.
- **Frontend.** 270 pruebas aprobadas en 65 suites, incluidas las de Cobranza, Control de caja, Inicio administrativo y verificación QR. Vite compiló con advertencias sobre tamaño de fragmento e importación dinámica. Las dependencias locales se reutilizaron después de comprobar que los manifiestos y el contenido normalizado del lockfile coinciden con producción.
- **Compatibilidad.** Los tests publicados de PDF y QR, incluida la consulta del mismo QR tras cancelar, pasaron en la candidata. Falta la comprobación institucional y la impresión física queda fuera de esta corrida.

### PostgreSQL 18.7 aislado

El binario de Docker estaba presente, pero Docker Desktop carecía del ejecutable en las ubicaciones verificadas y el motor no respondía por la tubería de Windows. WSL denegó acceso desde el entorno de ejecución. Se utilizó la alternativa local portátil. El archivo de EDB para Windows se verificó contra la huella oficial y se extrajeron binarios, bibliotecas y recursos en una carpeta de trabajo. Se inició un clúster nuevo en `127.0.0.1` con puerto local, SCRAM y credenciales temporales. Los cuatro casos pasaron sobre el SHA de código y el servidor se detuvo al finalizar. No se conectó a Railway para probar concurrencia. [Binarios oficiales](https://www.enterprisedb.com/download-postgresql-binaries) · [Huella de EDB](https://get.enterprisedb.com/postgresql/postgresql-18.7-3-windows-x64-binaries.zip.sha256)

| Prueba | Comprobación |
|---|---|
| Aperturas simultáneas y titularidad | Un alta 200 y una 409. Cierre de la caja ajena 404. Cierre del titular 200. |
| Revocación frente a apertura | Se acepta solo uno de los cambios. Si el turno ya abrió, la revocación devuelve 409 y el titular puede cerrarlo. Si gana la revocación, la apertura se rechaza. |
| Inactivación frente a apertura | Se acepta solo uno de los cambios. El sistema mantiene la capacidad de cierre del titular o bloquea la apertura de la cuenta inactiva. |
| Cobros, devoluciones y cortes | Dos altas simultáneas con la misma operación devuelven el mismo folio. Un nuevo cobro y una devolución concurrentes dejan $275 de efectivo esperado. El reintento de alta recupera el folio, la salida repetida devuelve 409 y el corte anterior conserva $275. |

Para repetir, iniciar PostgreSQL 18 en localhost con una base exclusiva llamada `siga_cobranza_release_test`, suministrar la URL temporal mediante `SIGA_COBRANZA_POSTGRES_TEST_URL` y ejecutar `python -B -m pytest backend/tests/test_cobranza_postgresql.py`. Las pruebas rechazan destinos fuera de `127.0.0.1`, usan un esquema de prueba por caso y abren sesiones independientes. Dejar las credenciales fuera del historial de comandos y detener el proceso al terminar. [Pruebas PostgreSQL](../../backend/tests/test_cobranza_postgresql.py)

## Transición de cuentas institucionales

Solicitar a un administrador autorizado que confirme, con la matriz actual y el siguiente inventario de solo lectura, quién opera habitualmente, quién cubre suplencias y quién necesita cerrar un turno ya abierto. No ejecutar este procedimiento con la conexión de pruebas.

1. Identificar el departamento activo de Finanzas y su responsable. Revisar si la cuenta está activa, pertenece al departamento y tiene la función administrativa efectiva. Inventariar su permiso heredado y el permiso explícito. Revisar además las operadoras y suplentes que deben conservar acceso.
2. Revisar la titularidad de turnos abiertos. Contrastar cualquier cuenta fuera del departamento o sin operación explícita. Con aprobación específica, conceder previamente por el mecanismo departamental existente el permiso explícito que haga falta para mantener el acceso. Auditar las concesiones y evitar retirar permisos con el turno abierto. La matriz objetivo queda para una autorización posterior.
3. Después de publicar, comprobar nuevo inicio de sesión de los perfiles objetivo, acceso a cobro y cierre de titular, supervisión, historial y tabulador. Registrar el resultado usando identificadores internos protegidos y una lista de accesos aprobada.

Para un administrador con acceso SQL autorizado, usar un parámetro íntegro verificado para el ID de Finanzas desde `psql`. La consulta muestra identificadores y funciones, y omite credenciales y nombres. Resguardar los resultados como información institucional.

```sql
BEGIN READ ONLY;
WITH area AS (
  SELECT id, activo, responsable_id
  FROM departamentos
  WHERE id = :'finanzas_id'::integer
)
SELECT u.id AS cuenta_id, u.activo, u.rol, u.roles_adicionales,
       u.departamento_id = a.id AS pertenece_al_area,
       u.id = a.responsable_id AS responsable_departamental,
       EXISTS (
         SELECT 1
         FROM usuario_permisos p
         WHERE p.usuario_id = u.id AND p.departamento_id = a.id
           AND p.permiso = 'cobranza:operar' AND p.activo
       ) AS operar_explicito_activo,
       t.id AS turno_abierto_id
FROM area a
JOIN usuarios u ON u.departamento_id = a.id OR u.id = a.responsable_id
  OR EXISTS (
    SELECT 1 FROM cobranza_turnos ca
    WHERE ca.departamento_id = a.id AND ca.cajero_id = u.id AND ca.cerrado_en IS NULL
  )
LEFT JOIN cobranza_turnos t
  ON t.departamento_id = a.id AND t.cajero_id = u.id AND t.cerrado_en IS NULL
WHERE a.activo
ORDER BY u.id;

SELECT id AS turno_abierto_id, cajero_id, abierto_en
FROM cobranza_turnos
WHERE departamento_id = :'finanzas_id'::integer AND cerrado_en IS NULL
ORDER BY id;
ROLLBACK;
```

El resultado distingue asignación explícita de responsable departamental. Para determinar la operación heredada hay que combinar responsable y función administrativa activa, incluyendo funciones adicionales y verificando el perfil de sesión. Super Admin conserva su excepción. Es necesaria la segunda consulta para detectar un turno sin titular asociado. La revisión anterior de Railway fue limitada a configuración y despliegue. No se consultaron cuentas reales ni se aplicó una matriz de permisos.

## Respaldo institucional · procedimiento para autorización separada

1. **Preparar ventana y destino.** Acordar un periodo sin escrituras que puedan desalinear los archivos y la base. Usar acceso de lectura autorizado mediante red privada o la ruta SSH aprobada. Preparar almacenamiento externo al repositorio, cifrado y controlado. El host de restauración será aislado y sin acceso a producción.
2. **Capturar el estado.** Registrar fecha y hora con zona, SHA y despliegues activos, versión de PostgreSQL y revisión de Alembic en lectura. Generar un respaldo lógico completo con `pg_dump --format=custom` usando un cliente compatible con el servidor. Exportar el volumen `/siga-persistent` mediante la ruta privada autorizada, con inventario de ruta, tamaño y permisos. Capturar las dos copias en la misma ventana. Conservar fuera del repositorio los datos de configuración necesarios para reponer permisos de base y archivos.
3. **Proteger y verificar.** Cifrar ambos artefactos con claves institucionales separadas, calcular SHA-256 de los archivos cifrados y registrarlo junto a tamaño y fecha. Verificar capacidad de lectura y `pg_restore --list`. Restringir acceso y comprobar que se cuenta con la clave para recuperar.
4. **Ensayar en aislamiento.** Restaurar en un PostgreSQL 18 independiente con el volumen de archivos recuperado en una ruta de ensayo. Verificar revisión, tablas, restricciones, conteos y relaciones de conceptos, tarifas, vigencias, becas, usuarios, estudiantes, departamentos, periodos, pagos, folios, eventos, turnos, cortes y módulos ajenos. Verificar muestra de archivos y huellas. Medir por separado descarga, descifrado, restauración SQL, restauración de archivos y comprobación. El tiempo estimado de recuperación se fija a partir de ese ensayo; aún no existe una cifra medida.
5. **Evaluar programaciones.** Railway reportó cero respaldos y cero programaciones para PostgreSQL y el volumen de archivos. La plataforma ofrece programaciones diarias, semanales y mensuales, sujetas a disponibilidad y límites del servicio. Cobra por almacenamiento incremental único al mismo precio que volúmenes. El costo real requiere medir el volumen incremental de ambos servicios y confirmar el plan. Los snapshots de Railway complementan el respaldo lógico externo y se restauran dentro de su proyecto y ambiente. [Respaldos y costos de Railway](https://docs.railway.com/volumes/backups)

La ejecución del respaldo institucional y su restauración aislada requieren autorización específica. En esta preparación solo se respaldó el trabajo local del repositorio.

## Publicación y reversión

1. Confirmar de nuevo el SHA activo, los automatismos de la rama y la reversibilidad del par de despliegues. Revisar el diff del SHA autorizado. Registrar la revisión efectiva de Alembic antes de promover, pues el arranque del backend ejecuta una actualización a la cabeza del grafo. La candidata no agrega migraciones.
2. Completar y comprobar transición de permisos y respaldo restaurable. La consulta de Railway confirmó que `COBRANZA_REQUIERE_TURNO` sigue ausente. Mantenerla así durante el primer incremento y conservar las demás variables, servicios, dominios, volúmenes, red y PostgreSQL. Abrir una ventana de promoción coordinada con el SHA aprobado, validar que API y frontend ejecuten la misma candidata y comprobar salud, recibos, consulta y perfiles antes de reabrir operación. Un push a la rama GitHub de producción puede desplegar ambos servicios.
3. Detener ante un resultado nuevo sin explicar, un respaldo sin verificación, un turno cuyo titular pierda acceso, una revisión no prevista, discrepancias monetarias o servicios en versiones mixtas. Considerar también insuficiente cualquier configuración de despliegue cuya activación no pueda verificarse.
4. Si se requiere revertir, suspender captura, registrar los SHA e identificar operaciones registradas en la ventana. Restaurar ambos despliegues anteriores autorizados. El código anterior reintroduce la operación automática de la responsable. Revisar cualquier concesión explícita de transición sin retirar la capacidad de cierre de un turno. Conservar pagos y folios generados. Una reversión de código no vuelve atrás datos. Cualquier restauración institucional posterior requiere autorización, protección de escrituras recientes y procedimiento propio.

**Recomendación.** conservar la candidata local y detener su promoción hasta contar con transición de cuentas comprobada, respaldo institucional restaurable y autorización del SHA. Las condiciones aprobadas no incluyen despliegue, ajustes de producción ni la Etapa 3.
