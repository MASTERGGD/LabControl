# Compatibilidad múltiple de beneficios institucionales

Incremento preparado sobre la versión estable `0f444c3`, verificada en la rama remota de producción y en LabControl y dazzling-trust. Incorpora el registro documental `eeacd42` de la publicación anterior.

## Datos y permisos

La revisión `9ef1bfa65210` añade el departamento propietario a cada beneficio y crea `cobranza_beneficio_conceptos` con clave primaria compuesta. Copia exactamente el vínculo que tenga cada beneficio al momento de migrar. El concepto anterior queda como referencia de transición. El código nuevo consulta exclusivamente la tabla de compatibilidades y permite conservar un beneficio sin vínculos.

Beneficios institucionales y Tabulador usan esa misma tabla. Ambas operaciones requieren el acceso de gestión de Cobranza, validan el departamento, preservan la unicidad de clave dentro de cada concepto y registran la edición. El candado departamental existente serializa cambios y cobros. Se compara una versión de los datos consultados para impedir que un formulario anterior sobrescriba cambios recientes.

Registrar pago ofrece las compatibilidades vigentes y permitidas por los permisos existentes de beca o autorización especial. Al cambiar el concepto, estudiante o periodo, se limpia la selección. La confirmación comprueba compatibilidad, vigencia y permiso otra vez dentro de la transacción, y el backend aplica el porcentaje correspondiente sobre la tarifa actual. La interfaz envía la versión del beneficio. Si el catálogo cambió, un conflicto conserva al estudiante, obliga a seleccionar y volver a revisar el servicio y mantiene la confirmación explícita.

Historial, recibos, cortes y Reportes conservan los datos registrados en la operación. Se mantiene el índice que evita otro beneficio para la misma matrícula y periodo, incluso entre modalidades. La repetición con UUID devuelve la operación registrada antes de volver a evaluar el catálogo. Los PDF y Excel de beneficios vigentes muestran los conceptos vinculados, mientras los exportadores históricos siguen leyendo el comprobante original.

## Validaciones

- PostgreSQL 18.7 con las revisiones reales de Alembic. Se generó un respaldo sintético de `41c4a5e8d912`, se restauró en otra base aislada y se aplicó `9ef1bfa65210`. Se cotejaron dos pares exactos y el contenido de pagos, eventos, turnos, conceptos y tarifas. Se comprobó que revertir funciona con los pares originales y se rechaza con un vínculo múltiple.
- Pruebas del backend y PostgreSQL para edición desde ambos sentidos, permisos, retiros con captura previa, versión desactualizada, dos editores concurrentes, segunda modalidad en el mismo periodo, reintento y consistencia histórica. La regresión existente cubre la exención y las exportaciones.
- Jest, compilación Vite y seis capturas en Chrome con perfiles sintéticos equivalentes a gestora y operadora. Se revisaron selector, tarifa vigente, cambio desde Tabulador, exención explícita, concepto sin beneficios, escritorio y móvil en modo oscuro.

El ensayo de restauración utilizó información sintética. La restauración y migración de un respaldo institucional actualizado quedan como requisito previo a una futura publicación. La matriz general se mantiene fuera del incremento.

## Refinamiento de interfaz

- El catálogo presenta tabla en escritorio y tarjetas en móvil. El contador despliega los nombres completos y el catálogo identifica beneficios sin vínculos. Las exportaciones conservan su consulta original completa.
- Crear y editar abre un panel lateral con información general, descuento, conceptos y vigencia. El panel de Tabulador presenta nombre, clave, tarifa, conteo y cambios pendientes. Cerrar o pulsar Escape solicita confirmar el descarte cuando hay cambios. La versión de concurrencia que acompaña al guardado es la misma.
- Registrar pago distingue los requisitos y las observaciones del beneficio de las notas de transferencia y del recibo. Se conserva la confirmación explícita. El control de efectivo y los importes siguen usando la lógica existente.
- Chrome con perfiles sintéticos a 360, 390, 768, 1024 y 1440 px en ambos temas. Se verificaron nombres completos, acciones visibles, Escape, retorno del foco y ausencia de escrituras al continuar a la revisión de exención. Pasaron 20 pruebas Jest y 5 de PostgreSQL 18.7 para permisos, confirmación, concurrencia, idempotencia, caja, historial y exportaciones. La compilación Vite completó con avisos de empaquetado.

## Cierre de validación visual

La evidencia anterior montaba Cobranza sin `AdminLayout` y aplicaba `theme-day` manualmente al `body`. Esa clase cambiaba la superficie a blanco, pero el arnés heredaba el fondo y texto nocturnos del `body`. La reproducción en el frontend completo montó `ThemeProvider`, `AdminLayout` y las rutas de sesión, con respuestas sintéticas de la API. Se verificó que la preferencia por navegador se mantiene al recargar y volver a iniciar sesión. El tema institucional produjo un contraste de 16.77:1 entre encabezado y fondo de aplicación, y de 17.85:1 entre el color de texto base y la superficie blanca. Los paneles se verificaron en ambos temas. El sistema compartido de temas se conserva.

Registro de pagos suprime el porcentaje repetido si el nombre del beneficio ya incluye el mismo valor. La caja cerrada informa que la transferencia o la exención seleccionada puede continuar sin apertura. Se conserva la acción Abrir caja cuando corresponde. El endpoint de consulta de referencias de transferencia sigue siendo una lectura, aunque use POST. La validación comprobó que revisar los pagos no llama al endpoint que los registra.

Chrome verificó ambos perfiles con el flujo de inicio y cierre de sesión a 360, 390, 768, 1024 y 1440 px en ambos temas. La evidencia cubre catálogo, creación, edición, compatibilidades, descuento parcial, exención, ausencia de beneficios, transferencia y caja abierta o cerrada. La compilación Vite concluyó con los avisos de empaquetado existentes.

## Respaldo y ensayo previo a publicar

Coordinar una pausa que cubra pagos, ediciones y escrituras al volumen del backend. Con Docker Desktop activo, ejecutar en PowerShell desde la raíz de la copia principal de labcontrol. La herramienta operativa local usa SSH autorizado y conserva los respaldos fuera de OneDrive. Introducir las frases únicamente en los indicadores de PowerShell.

```powershell
$py = (Resolve-Path -LiteralPath '.\backend\.codex_tmp\practicas-venv\Scripts\python.exe' -ErrorAction Stop).Path
$script = (Resolve-Path -LiteralPath '.\tools\cobranza\publicacion_01.py' -ErrorAction Stop).Path
$rail = (Resolve-Path -LiteralPath '.\tmp\security\railway\railway.exe' -ErrorAction Stop).Path
$key = (Resolve-Path -LiteralPath (Join-Path $env:USERPROFILE '.ssh\siga_railway_ed25519') -ErrorAction Stop).Path
$dest = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) ('SIGA\Respaldos\Beneficios-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
$candidata = (git -C '.\tmp\cobranza-etapa-3' rev-parse HEAD)
if ($LASTEXITCODE -ne 0) { throw 'No se encontró la candidata local.' }
git -C '.\tmp\cobranza-etapa-3' diff --quiet 055bf87 -- backend
if ($LASTEXITCODE -ne 0) { throw 'Cambió el backend respecto a la candidata aprobada.' }
Write-Host "Candidata del ensayo: $candidata"
if (Test-Path -LiteralPath $dest) { throw 'El destino ya existe.' }
& $py -B $script --railway $rail --identity $key backup $dest
if ($LASTEXITCODE -ne 0) { throw 'Falló el respaldo.' }
& $py -B $script verify $dest
if ($LASTEXITCODE -ne 0) { throw 'Falló la verificación.' }
& $py -B $script restore $dest --ensayar-beneficios
if ($LASTEXITCODE -ne 0) { throw 'Falló la restauración o el ensayo.' }
Write-Host "Respaldo y ensayo verificados: $dest"
```

El ensayo compara el TAR, la revisión de origen, los vínculos exactos con su departamento y el contenido de 16 tablas de control, mediante conteos y huellas. Aplica el SQL de la migración únicamente dentro del contenedor PostgreSQL 18.7 sin red. En la prueba sintética ambos artefactos pasaron SHA-256 y cifrado autenticado. Se preservaron dos vínculos y las 16 tablas tras avanzar de `41c4a5e8d912` a `9ef1bfa65210`. Registrar el resultado institucional aparte cuando se complete.

## Publicación y reversión

1. Recibir autorización independiente. Confirmar que ambos servicios, la rama remota y Alembic siguen en la base registrada. Coordinar una ventana sin pagos ni cambios de compatibilidad para evitar que un frontend antiguo coincida con la API nueva.
2. Generar respaldo institucional actualizado de PostgreSQL y del volumen persistente conforme al procedimiento de SIGA. Cifrar, verificar SHA-256 y restaurar ambos en aislamiento. Ensayar allí la migración, cotejar los pares contra los vínculos originales y comparar tablas operativas. Conservar el listado de vínculo anterior y las verificaciones en almacenamiento autorizado.
3. Promover la candidata exacta. Aplicar Alembic una sola vez por el mecanismo de arranque del backend establecido, confirmar la revisión y el mismo SHA en ambos servicios y comprobar salud. Pedir a ambos perfiles recargar y verificar consultas con registros existentes, sin crear movimientos ficticios. Finanzas decide después las modalidades a vincular.
4. Si falla antes de cualquier cambio de compatibilidad, mantener la pausa, comprobar que cada beneficio conserva exclusivamente su vínculo original, revertir la revisión y después volver a `0f444c3`. El downgrade comprueba esta condición.
5. Si ya hay compatibilidades nuevas, retiradas o beneficios creados, mantener la tabla y pausar los cobros con beneficios afectados. Contener con una corrección hacia adelante compatible con la tabla nueva. Volver a servir el backend anterior en ese estado podría reactivar vínculos retirados. No restaurar datos ni ejecutar el downgrade sobre una configuración que el esquema anterior no puede representar.
