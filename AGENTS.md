# Continuidad de SIGA

Antes de modificar este repositorio, leer `docs/CONTINUIDAD_SIGA.md` y las entradas recientes de `CHANGELOG.md`.

Al terminar un cambio funcional, registrar en `CHANGELOG.md` su fecha, problema, comportamiento resultante, validación y pendientes. Distinguir cambios preparados de cambios publicados; no afirmar un despliegue sin verificarlo. El hash del commit se puede consultar con Git para evitar autorreferencias al escribir la entrada.

Conservar los cambios ajenos que ya existan en el árbol de trabajo. No incluir credenciales, información personal, respaldos ni archivos temporales en commits o documentación de continuidad.

## Desarrollo incremental

1. Verificar el SHA activo de cada servicio en Railway y sincronizar la rama de producción con GitHub antes de tomarla como base.
2. Crear una rama temporal `codex/` desde el SHA estable. Aislar el trabajo local previo y limitar cada incremento a una funcionalidad de un módulo.
3. Ejecutar pruebas proporcionales al riesgo. Reutilizar evidencias vigentes. Si cambian reglas monetarias, concurrencia o persistencia, validar los casos afectados en un entorno aislado representativo.
4. Usar Conventional Commits en español con `tipo(modulo): descripción clara del cambio`. En cambios importantes explicar en el cuerpo motivo, funcionalidades, correcciones, reglas de negocio, pruebas y resultados, impacto en base de datos y configuración. Conservar el historial existente.
5. Preparar una publicación por incremento y promover solo con autorización. Verificar en línea el SHA de cada servicio y los flujos afectados con comprobaciones no destructivas.
6. Actualizar los registros existentes. Cerrar la rama temporal cuando se confirme su integración y se hayan preservado los cambios locales. Continuar con la siguiente funcionalidad sin acumular etapas terminadas.

## Documentación y trabajos locales

- Registrar lo publicado en `CHANGELOG.md`. Mantener en `docs/CONTINUIDAD_SIGA.md` la versión estable, SHA exacto, rama, servicios, funcionalidades, validaciones, pendientes, siguiente actividad y consideraciones técnicas.
- Mantener en español los documentos técnicos directamente afectados. Enlazar la fuente de evidencia y ajustar el detalle al alcance del cambio. Usar etiquetas estables cuando corresponda conforme a la convención Git vigente.
- Clasificar brevemente el trabajo previo como integrado, pendiente necesario, duplicado, sustituido, experimental u obsoleto, según evidencia. Preservar lo que tenga valor y pedir autorización antes de eliminar cambios pendientes. Incorporar trabajo previo solo tras revisar su alcance y su base.
