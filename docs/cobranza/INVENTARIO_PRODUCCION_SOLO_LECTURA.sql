-- Inventario agregado de Cobranza. Ejecutar solo con una conexión autorizada.
-- No devuelve nombres, matrículas, correos, referencias bancarias ni códigos.
BEGIN;
SET TRANSACTION READ ONLY, ISOLATION LEVEL REPEATABLE READ;

SELECT 'pagos_total' AS indicador, count(*)::bigint AS cantidad FROM cobranza_pagos
UNION ALL SELECT 'turnos_total', count(*) FROM cobranza_turnos
UNION ALL SELECT 'eventos_total', count(*) FROM cobranza_eventos
UNION ALL SELECT 'conceptos_total', count(*) FROM cobranza_conceptos
UNION ALL SELECT 'tarifas_total', count(*) FROM cobranza_tarifas
UNION ALL SELECT 'beneficios_total', count(*) FROM cobranza_beneficios;

SELECT estado, medio, count(*)::bigint AS cantidad
FROM cobranza_pagos GROUP BY estado, medio ORDER BY estado, medio;

SELECT (cerrado_en IS NULL) AS abierto, count(*)::bigint AS cantidad
FROM cobranza_turnos GROUP BY (cerrado_en IS NULL) ORDER BY abierto DESC;

SELECT tipo, count(*)::bigint AS cantidad
FROM cobranza_eventos GROUP BY tipo ORDER BY tipo;

SELECT
  count(*) FILTER (WHERE reemplaza_id IS NOT NULL)::bigint AS correcciones,
  count(*) FILTER (WHERE estado = 'CANCELADO')::bigint AS pagos_cancelados,
  count(*) FILTER (WHERE medio = 'EXENTO')::bigint AS pagos_exentos,
  count(*) FILTER (WHERE estado IN ('PENDIENTE','CANCELACION_PENDIENTE'))::bigint AS operaciones_pendientes,
  count(*) FILTER (WHERE folio IS NOT NULL AND folio LIKE 'UTECAN-%')::bigint AS folios_nueva_serie
FROM cobranza_pagos;

SELECT
  count(*) FILTER (WHERE p.turno_id IS NULL)::bigint AS pagos_sin_turno,
  count(*) FILTER (WHERE p.reemplaza_id IS NOT NULL AND r.id IS NULL)::bigint AS referencias_huerfanas,
  count(*) FILTER (WHERE e.pago_id IS NULL)::bigint AS eventos_sin_pago
FROM cobranza_pagos p
LEFT JOIN cobranza_pagos r ON r.id = p.reemplaza_id
FULL JOIN cobranza_eventos e ON e.pago_id = p.id;

SELECT count(*)::bigint AS folios_conflictivos
FROM cobranza_pagos
WHERE folio LIKE 'UTECAN-%';

ROLLBACK;
