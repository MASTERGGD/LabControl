# Inicio formal de Cobranza y transición de folios

## Alcance de esta revisión

La revisión es documental y estática sobre el modelo y los routers de Cobranza. No consulta producción, no elimina registros, no reinicia secuencias y no activa una serie.

## Tablas operativas identificadas

| Tabla | Contenido | Dependencias relevantes | Tratamiento preliminar |
| --- | --- | --- | --- |
| `cobranza_turnos` | Aperturas, cierres, arqueos y cortes de caja | `departamentos`, `usuarios`; `cobranza_pagos.turno_id`; `cobranza_eventos.turno_id` | Proponer retiro solo después de confirmar que todos son de prueba y que no existe obligación de conservación |
| `cobranza_pagos` | Recibos, pagos, cancelaciones documentales, correcciones y reaplicaciones | `cobranza_turnos`, `cobranza_conceptos`, `cobranza_beneficios`, `catalogo_alumnos`, `usuarios`; autorrelación `reemplaza_id` | Proponer retiro solo con dictamen institucional. Es la tabla de mayor riesgo |
| `cobranza_eventos` | Solicitudes, autorizaciones, devoluciones, rectificaciones y anotaciones | `cobranza_pagos`, `cobranza_turnos`, `usuarios` | Retirar junto con sus pagos vinculados o conservar como expediente separado |
| `cobranza_conceptos` | Servicios y claves del tabulador | `departamentos` | Conservar |
| `cobranza_tarifas` | Tarifas autorizadas y sus vigencias | `cobranza_conceptos` | Conservar |
| `cobranza_beneficios` | Descuentos, exenciones y beneficios | `cobranza_conceptos` | Conservar |

Los folios actuales se derivan del identificador interno del pago como `CJ-########`. Las relaciones de `reemplaza_id`, `codigo_verificacion`, eventos y turnos hacen que borrar pagos aislados deje referencias huérfanas o pierda trazabilidad.

## Qué puede conservarse

Se deben conservar íntegramente conceptos, claves, descripciones, tarifas, vigencias, descuentos, beneficios, requisitos y relaciones de beneficios con conceptos. También deben conservarse las secuencias e identificadores técnicos salvo que exista un plan de migración aprobado.

## Qué se propone retirar

Solo después de verificar su naturaleza se podría retirar el conjunto cerrado formado por:

1. turnos de prueba;
2. pagos asociados a esos turnos o a operaciones de prueba sin turno;
3. eventos asociados a esos pagos;
4. referencias de verificación y archivos derivados de esos recibos.

No se deben retirar conceptos, tarifas ni beneficios. Tampoco se deben retirar pagos por fecha, nombre, importe, usuario de prueba o prefijo sin una clasificación institucional verificable.

## Verificaciones necesarias antes de cualquier limpieza

Una consulta de solo lectura debe producir un inventario por tabla y una lista de dependencias, sin exponer nombres ni matrículas en el informe:

- contar turnos abiertos y cerrados, agrupados por fecha y estado;
- contar pagos por turno y pagos sin turno;
- contar pagos por estado, medio, periodo y fecha;
- identificar pagos con `reemplaza_id` y sus descendientes;
- contar eventos por tipo y verificar que cada evento tenga pago;
- detectar pagos sin evento esperado y eventos sin pago;
- comprobar códigos de verificación y archivos asociados;
- confirmar que no exista actividad posterior a la fecha de cierre de pruebas;
- cotejar la clasificación con Finanzas y conservar la evidencia de su autorización.

La naturaleza de prueba no puede inferirse solo por el nombre del usuario, el correo, la fecha o el hecho de que un registro se haya creado durante una demostración.

## Procedimiento recomendado

1. Finanzas entrega el inventario de operaciones reales y confirma por escrito que el conjunto restante es de prueba.
2. Se congela la escritura de Cobranza y se genera un respaldo completo vigente.
3. Se ejecuta la auditoría de dependencias en una copia aislada.
4. Se exporta un expediente protegido de los registros que se retirarán y sus relaciones.
5. Se revisa el resultado en una copia restaurada y se valida que conceptos, tarifas y beneficios coincidan con la fuente.
6. La autorización institucional identifica tablas, filtros, responsable, fecha, hora y método de eliminación.
7. Solo entonces se aplica la limpieza en una ventana coordinada, con comprobación posterior de integridad y sin reiniciar secuencias técnicas.
8. Se configura la nueva serie con el prefijo, consecutivo inicial y fecha efectiva comunicados por Finanzas.
9. Se valida que no haya turnos abiertos, pagos en proceso ni operaciones pendientes antes de abrir la primera caja formal.

## Riesgos

- Una prueba puede haberse mezclado con una operación real.
- Una cancelación puede tener una devolución o rectificación vinculada.
- Una reaplicación puede depender del folio original.
- Eliminar pagos puede romper verificaciones públicas o expedientes de auditoría.
- Reiniciar una secuencia interna no asigna por sí mismo el folio autorizado y puede provocar colisiones.
- Un turno abierto puede emitir un folio de transición antes de la fecha efectiva.

Hasta recibir la clasificación de Finanzas y la autorización de limpieza, la recomendación es conservar los registros operativos, mantener la serie actual y no publicar cambios.
