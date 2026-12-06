# Etapa 6.2 · Evaluación de Registro de pagos

Diagnóstico para revisión. GitHub y los servicios LabControl y dazzling-trust coinciden en `97e3c9b`. La referencia local `19a97f9` registra el despliegue de Reportes. La Etapa 6.1.1 quedó aceptada, con una comprobación visual autenticada pendiente.

## Flujo actual

1. SIGA habilita Registrar pago para quien puede operar Cobranza. Sin caja propia disponible, la pantalla ofrece abrir caja cuando procede o registrar una transferencia o un servicio cubierto. Un fallo al consultar la caja se muestra por separado.
2. La operadora busca al estudiante por matrícula o nombre, confirma su identidad y selecciona un concepto con tarifa vigente.
3. Para Reinscripción y los conceptos que muestran beneficios, revisa la aplicación autorizada y continúa. Si aplica un descuento especial, captura la autoridad y el porcentaje. Una exención total lleva a emitir un comprobante por $0.00.
4. En efectivo, captura lo recibido y revisa el cambio. En transferencia, captura referencia, importe y confirmación de verificación bancaria. El resumen muestra el total y explica qué dato falta antes de habilitar la emisión.
5. La confirmación final registra la operación y presenta el recibo. Si la respuesta se interrumpe, SIGA conserva el identificador de la operación para recuperarla o reintentar la misma. La exención presentó la excepción descrita abajo en Chrome local.

## Componentes, dependencias y controles

| Área | Implementación reutilizable |
| --- | --- |
| Identificación y distribución | `Cobranza.jsx` conserva el flujo en `Caja`. `AutocompleteSiga` y `Coincidencia` permiten buscar y revisar al estudiante. `EstadoSiga`, `IconoSiga`, las tarjetas existentes y los formateadores de MXN y fecha mantienen el lenguaje visual. |
| Caja y métodos | `AperturaCaja` de `ControlCaja.jsx`, consulta GET de caja y selector de medio. El efectivo requiere turno propio cuando el control está activo. La transferencia y la exención pueden registrarse sin efectivo físico. |
| Servicio y autorización | GET de conceptos y beneficios. El rol administrativo necesita el permiso explícito de operación en Finanzas. Super Admin dispone de acceso por rol en un departamento habilitado. La supervisión departamental por sí sola no concede operación. Los permisos de beca y descuento especial se comprueban por separado. |
| Prevención de errores | Importe exacto de transferencia, referencia duplicada, confirmación bancaria, efectivo suficiente, aviso de importe atípico, vigencia y compatibilidad del beneficio, y límite de observación del recibo. El backend vuelve a validar los datos al registrar el pago. |
| Confirmación | POST de pagos, UUID de operación, recuperación GET por UUID y componente `Recibo`. Las acciones de impresión y descarga usan el PDF vigente. La reaplicación vinculada a un folio exige el mismo estudiante y respeta el saldo autorizado. |

## Puntos a revisar con Finanzas

| Punto | Evaluación |
| --- | --- |
| Dos acciones sin caja | La separación actual explica bien qué requiere efectivo. Revisar si «Registrar operación» comunica por sí sola que abre el flujo de transferencia o exención. |
| Paso adicional de servicio | Revisar cuántas operaciones comunes requieren «Continuar con el pago» y si esa confirmación ayuda a evitar omisiones de beneficios. Conservar el control de revisión mientras se mide. |
| Transferencia y total | El formulario y el resumen quedan en columnas distintas en escritorio y se apilan en móvil. Evaluar si conviene mostrar el total esperado junto al importe transferido y mantener visible el dato pendiente sin repetir avisos. |
| Cobro y cambio | El resumen enfatiza el cambio. Probar el uso de «Importe exacto» y los botones rápidos con tarifas representativas antes de decidir si hacen falta ajustes. |
| Recuperación y campos opcionales | Revisar con la operadora si las observaciones de transferencia y de recibo se distinguen con claridad y si las instrucciones ante duplicados o respuesta interrumpida permiten continuar sin repetir un cobro. |

### Hallazgo prioritario de confirmación

En dos recorridos de Chrome local, con una exención del 100 % y un importe de $0.00, un clic en «Continuar con el pago» intentó el POST de pago antes de pulsar «Emitir comprobante de exención». La simulación bloqueó la escritura y mostró «Cobro por recuperar». Una hipótesis es que el mismo botón se vuelve de envío al actualizar la revisión dentro del clic. Las capturas 06 y 07 muestran la transición. Falta comprobar el alcance en otros navegadores y en una sesión autenticada autorizada. No se envió ninguna operación a Railway.

## Evidencia y alcance

Capturas de la interfaz de `97e3c9b` en Chrome local. Se montó el componente publicado con una cuenta y respuestas sintéticas, sin el marco global de administración y con las escrituras bloqueadas. Incluyen caja cerrada, revisión del servicio, transferencia antes y después de confirmar su verificación, efectivo con cambio y exención en móvil oscuro. La sesión real de Finanzas queda fuera de esta evidencia.

La selección y priorización de cambios quedan para la revisión de estas capturas. Esta preparación es documental.

## Etapa 6.2.0 · Confirmación explícita de pagos

Chrome reprodujo el problema con el componente de `97e3c9b` y las peticiones HTTP interceptadas. Al pulsar «Continuar con el pago», `setServicioRevisado(true)` actualizaba el mismo botón de React. El DOM lo convertía de `type="button"` al tipo implícito `submit` antes de que Chrome completara la acción predeterminada del clic. Se observó un evento nativo `submit` cuyo botón ya mostraba el texto de emisión o confirmación. El `onSubmit` llamaba a `registrar`, que guardaba un UUID y hacía POST a `/cobranza/{departamento}/pagos`. Ocurrió con la exención con y sin turno y con efectivo completo, efectivo con descuento parcial y transferencia verificada al volver a revisión. El primer paso de revisión de un pago con campos pendientes no envió un POST en los casos probados.

En `Cobranza.jsx` el formulario cancela el envío implícito. La acción final es un botón común con llamada explícita a `registrar`. El reintento sigue usando el UUID original. Se conservan la protección de ejecución en curso, los mensajes de recuperación y las validaciones del servidor. `Cobranza.test.jsx` cubre revisión, envío sintético y doble clic. `test_cobranza_postgresql.py` comprueba que la exención con turno devuelve el mismo folio al repetir el UUID, deja el efectivo esperado en cero y aparece una sola vez en Historial y Reportes.

Pasaron 20 pruebas Jest, 3 pruebas dirigidas en PostgreSQL 18.7 y la compilación Vite. En 10 escenarios con Chrome y HTTP interceptado hubo cero registros al revisar o abandonar. Las confirmaciones con doble clic y demora produjeron una sola solicitud. La desconexión conservó el estado de recuperación. La reproducción de navegador se limitó a Chrome. Las escrituras se realizaron exclusivamente en la base sintética de Docker.

Preparado para una promoción independiente, con `97e3c9b` como base estable y `0d20d4e` como antecedente documental. Sin cambios en reglas financieras, API, permisos o persistencia. Para revertir un despliegue futuro, revertir el commit funcional y volver a verificar ambos servicios. La publicación y el refinamiento visual quedan sujetos a autorización.

### Publicación de la Etapa 6.2.0

Publicada el 6 de diciembre de 2026 en 0f444c3. LabControl y dazzling-trust terminaron el despliegue y sirvieron la candidata. La portada, el paquete frontend y las rutas de salud respondieron HTTP 200. Los GET de Cobranza sin sesión respondieron HTTP 401.

Edge aislado confirmó la exención con y sin turno mediante una única acción explícita. Antes de publicar se cotejaron los hashes SHA-256 y los tamaños de los dos archivos cifrados del respaldo local de Etapa 4, previamente restaurado, y se confirmó la opción de reversión de ambos servicios a 97e3c9b. Railway no mostró respaldos nativos programados o almacenados. El incremento no requiere migraciones ni restauración. Si se detecta una regresión crítica, revertir solo la publicación de código.

En producción, la sesión operadora permitió abrir Registrar pago, Control de caja, Historial, Cancelaciones y Reportes. Tabulador no aparece para la operadora. Las otras sesiones abiertas habían expirado, por lo que queda pendiente comprobar Tabulador con el perfil supervisor. No se generaron operaciones.
