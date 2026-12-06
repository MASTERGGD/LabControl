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

## Publicación y reversión

1. Recibir autorización independiente. Confirmar que ambos servicios, la rama remota y Alembic siguen en la base registrada. Coordinar una ventana sin pagos ni cambios de compatibilidad para evitar que un frontend antiguo coincida con la API nueva.
2. Generar respaldo institucional actualizado de PostgreSQL y del volumen persistente conforme al procedimiento de SIGA. Cifrar, verificar SHA-256 y restaurar ambos en aislamiento. Ensayar allí la migración, cotejar los pares contra los vínculos originales y comparar tablas operativas. Conservar el listado de vínculo anterior y las verificaciones en almacenamiento autorizado.
3. Promover la candidata exacta. Aplicar Alembic una sola vez por el mecanismo de arranque del backend establecido, confirmar la revisión y el mismo SHA en ambos servicios y comprobar salud. Pedir a ambos perfiles recargar y verificar consultas con registros existentes, sin crear movimientos ficticios. Finanzas decide después las modalidades a vincular.
4. Si falla antes de cualquier cambio de compatibilidad, mantener la pausa, comprobar que cada beneficio conserva exclusivamente su vínculo original, revertir la revisión y después volver a `0f444c3`. El downgrade comprueba esta condición.
5. Si ya hay compatibilidades nuevas, retiradas o beneficios creados, mantener la tabla y pausar los cobros con beneficios afectados. Contener con una corrección hacia adelante compatible con la tabla nueva. Volver a servir el backend anterior en ese estado podría reactivar vínculos retirados. No restaurar datos ni ejecutar el downgrade sobre una configuración que el esquema anterior no puede representar.
