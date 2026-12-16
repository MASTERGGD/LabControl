-- Inventario agregado de Cobranza. Ejecutar solo con una conexión autorizada.
-- psql: usar -v ON_ERROR_STOP=1. No devuelve datos personales.
\set ON_ERROR_STOP on
BEGIN;
SET TRANSACTION READ ONLY, ISOLATION LEVEL REPEATABLE READ;

SELECT table_name, column_name FROM information_schema.columns
WHERE table_schema = current_schema() AND table_name LIKE 'cobranza_%'
ORDER BY table_name, ordinal_position;
SELECT 'pagos_total' AS indicador, count(*)::bigint AS cantidad FROM cobranza_pagos;
SELECT 'turnos_total', count(*)::bigint FROM cobranza_turnos;
SELECT 'eventos_total', count(*)::bigint FROM cobranza_eventos;
SELECT 'conceptos_total', count(*)::bigint FROM cobranza_conceptos;
SELECT 'tarifas_total', count(*)::bigint FROM cobranza_tarifas;
SELECT 'beneficios_total', count(*)::bigint FROM cobranza_beneficios;
SELECT estado, medio, count(*)::bigint AS cantidad FROM cobranza_pagos GROUP BY estado, medio ORDER BY estado, medio;
SELECT CASE WHEN cerrado_en IS NULL THEN 'ABIERTO' ELSE 'CERRADO' END AS estado, count(*)::bigint AS cantidad
FROM cobranza_turnos GROUP BY 1 ORDER BY 1;
SELECT tipo, count(*)::bigint AS cantidad FROM cobranza_eventos GROUP BY tipo ORDER BY tipo;
SELECT count(*) FILTER (WHERE pago.reemplaza_id IS NOT NULL)::bigint AS correcciones,
       count(*) FILTER (WHERE pago.estado = 'CANCELADO')::bigint AS cancelados,
       count(*) FILTER (WHERE pago.medio = 'EXENTO')::bigint AS exentos,
       count(*) FILTER (WHERE pago.estado IN ('PENDIENTE','CANCELACION_PENDIENTE'))::bigint AS pendientes,
       count(*) FILTER (WHERE pago.reemplaza_id IS NOT NULL AND original.id IS NULL)::bigint AS referencias_huerfanas
FROM cobranza_pagos pago LEFT JOIN cobranza_pagos original ON original.id = pago.reemplaza_id;
SELECT count(*)::bigint AS eventos_sin_pago FROM cobranza_eventos evento
LEFT JOIN cobranza_pagos pago ON pago.id = evento.pago_id WHERE pago.id IS NULL;
SELECT count(*) FILTER (WHERE fin IS NULL)::bigint AS tarifas_abiertas,
       count(*) FILTER (WHERE fin IS NOT NULL)::bigint AS tarifas_cerradas,
       min(inicio) AS vigencia_minima, max(coalesce(fin, '9999-12-31'::date)) AS vigencia_maxima
FROM cobranza_tarifas;
SELECT md5(coalesce(string_agg(fila, '|' ORDER BY fila), '')) AS huella_tabulador_tarifas_beneficios
FROM (
  SELECT 'C:' || id || ':' || departamento_id || ':' || coalesce(clave,'') || ':' || nombre || ':' || activo AS fila FROM cobranza_conceptos
  UNION ALL SELECT 'T:' || id || ':' || concepto_id || ':' || importe_centavos || ':' || inicio || ':' || coalesce(fin::text,'') FROM cobranza_tarifas
  UNION ALL SELECT 'B:' || id || ':' || departamento_id || ':' || clave || ':' || nombre || ':' || inicio || ':' || coalesce(fin::text,'') || ':' || activo FROM cobranza_beneficios
) configuracion;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'cobranza_pagos' AND column_name = 'folio') THEN
    RAISE NOTICE 'folios_nueva_serie=%', (SELECT count(*) FROM cobranza_pagos WHERE folio LIKE 'UTECAN-%');
    RAISE NOTICE 'folios_conflictivos=%', (SELECT count(*) FROM cobranza_pagos WHERE folio LIKE 'UTECAN-12990%');
  ELSE RAISE NOTICE 'cobranza_pagos.folio no existe; no se consulta la serie candidata'; END IF;
END $$;
ROLLBACK;
