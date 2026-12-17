# Procedimiento de publicación Nivel 3 — Evaluaciones y encuestas

Este procedimiento queda preparado para ejecución únicamente después de autorización expresa. No constituye una publicación ni una migración productiva.

## Ventana y respaldo

1. Coordinar una ventana sin escrituras de SIGA y confirmar por escrito el inicio y fin.
2. Detener temporalmente solo las operaciones que escriban en SIGA; preservar la continuidad de Cobranza y no ejecutar cambios sobre su esquema.
3. Dentro de la ventana, capturar un respaldo PostgreSQL actualizado y una copia del almacenamiento persistente de cada servicio. La antigüedad máxima de las copias al iniciar la publicación es de dos horas.
4. Generar un manifiesto SHA256 de cada archivo y conservarlo fuera del despliegue.
5. Restaurar las copias en un entorno aislado y comprobar que arrancan, que Alembic reconoce el esquema y que las tablas de evaluaciones están vacías o en el estado esperado. No restaurar sobre producción durante esta comprobación.

## Migración y despliegue

1. Confirmar el SHA candidato completo en ambos servicios y que coincide con el artefacto revisado.
2. Ejecutar `alembic upgrade head` sobre la base productiva autorizada, con registro de salida y sin ejecutar seeders destructivos.
3. Verificar que la encuesta institucional inicial permanece en `BORRADOR`, contiene 19 preguntas y no crea participaciones ni respuestas.
4. Desplegar el backend y frontend del candidato en la ventana aprobada.
5. Comprobar salud, login, acceso administrativo restringido, elegibilidad OR, una participación por usuario, exportación Excel y que Cobranza conserva sus operaciones y folios.

## Recuperación

Si falla la migración o la verificación posterior, detener la promoción del frontend, conservar logs y hashes, y restaurar la versión anterior del servicio. Restaurar la base solo con autorización y usando la copia verificada; no sobrescribir operaciones posteriores de Cobranza. Repetir las comprobaciones de salud, folios, recibos y persistencia antes de reabrir escrituras.

## Estado de esta candidata

- La validación limpia se ejecutó con `postgres:18.7` en un volumen QA independiente.
- La encuesta inicial quedó `BORRADOR`; las encuestas usadas para el recorrido sintético fueron separadas y no representan autorización productiva.
- La confirmación de SHA y salud productivos queda pendiente de acceso de solo lectura a Railway/GitHub.
