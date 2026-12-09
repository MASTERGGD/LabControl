# Validación preventiva de integridad lectiva

## Alcance y criterio

La consulta institucional del 9 de diciembre de 2026 identificó un solo periodo SEP–DIC 2026 y cero clases con fecha académica posterior al 18 de diciembre. No existía un evento de fin lectivo separado. La consulta antecedió al fin del cuatrimestre. La corrección es preventiva y su base es eddfad31fdef731dd163f5930178bd0d2c155775.

El servidor reutiliza los límites del calendario publicado de Inicio docente. El menor de los finales oficiales disponibles es inclusivo. La fecha académica se evalúa por separado del reloj de captura. Si no hay final disponible, siguen vigentes los controles del flujo y el panel advierte de la información insuficiente.

| Operación | Aplicación del límite |
|---|---|
| Iniciar clase ordinaria o sincronizar un alta nueva | Se rechazan altas posteriores al límite. El estado del periodo, la carga, el dispositivo, el horario y las restricciones diarias siguen aplicándose. |
| Captura extemporánea ordinaria | Se evalúa la fecha académica. Una fecha lectiva anterior puede capturarse dentro del plazo vigente. Una ampliación de plazo no convierte una fecha fuera del tramo en lectiva. |
| Declarar una clase ordinaria no impartida | La declaración de una nueva ocurrencia ordinaria comparte la validación extemporánea. La reclasificación de un registro anterior conserva su propio flujo. |
| Jornada, Mi horario y Mis pendientes | El horario semanal sigue disponible. La jornada y las opciones ordinarias se ajustan según el resultado del servidor. |
| Cierre, corrección, regularización y reposición | Las clases existentes y reposiciones vinculadas conservan sus flujos. Historial, permisos, laboratorio y reglas del cierre mantienen sus validaciones. |

El rechazo 409 durante la sincronización deja el registro y la bitácora local en el mecanismo de revisión existente. El reintento de un alta ya materializada devuelve el mismo registro. Se verificaron ambos comportamientos en pruebas sintéticas. Una captura descargada antes del despliegue todavía puede llegar al servidor, que aplicará el límite antes de insertar.

## Resultados

- Backend: 46 pruebas de regresión aprobadas y un caso adicional aprobado por separado sobre retiro y sucesión de cargas al cambiar de cuatrimestre. Las pruebas incluyen calendario restrictivo, límite inclusivo, periodo cerrado, ausencia de fin oficial, captura tardía, regularización, reposiciones y controles de cierre y laboratorio.
- Frontend: 23 pruebas dirigidas aprobadas y compilación Vite satisfactoria. Las pruebas cubren el aviso de fin lectivo, la supresión de acciones ordinarias y la conservación íntegra de una captura rechazada en modo sin conexión.
- Dos capturas sintéticas de Inicio docente en escritorio oscuro y móvil claro. La ventana institucional se conserva para validación de consulta posterior.

## Publicación y reversión

Nivel 3. La candidata queda local, pendiente de autorización explícita. Antes de publicar, confirmar base y alcance, ejecutar el control operativo de ventana y revalidación, y acreditar respaldo institucional actualizado con cifrado, SHA-256 y restauración aislada de PostgreSQL y del volumen. No se necesita una migración. Verificar con datos sintéticos en ambiente aislado y observar en producción únicamente consultas de salud, calendario, jornada y pendientes.

Ante una regresión confirmada, volver ambos servicios al código eddfad31fdef731dd163f5930178bd0d2c155775 y revisar salud y acceso. La reversión vuelve a permitir el flujo anterior y no exige restaurar datos. Una restauración institucional requiere autorización independiente y valorar los cambios posteriores al respaldo.
