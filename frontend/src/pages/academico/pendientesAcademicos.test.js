import { resumenOperativoDocentes } from './pendientesAcademicos';

const carga = (docente_id, resumen = {}, estado = 'PENDIENTE_REVISION') => ({
  docente_id, estado,
  resumen: { clases_abiertas: 0, clases_esperadas: 8, fechas_sin_registro: [], ...resumen },
});

test('clasifica una vez por docente del padrón y suma únicamente operaciones históricas activas', () => {
  const { cantidades, docentes } = resumenOperativoDocentes({
    cargas: [
      carga(1, { fechas_sin_registro: ['2026-11-17'] }),
      carga(1, { clases_abiertas: 2 }),
      carga(2),
      carga(3, { fechas_sin_registro: ['2026-11-17'], clases_esperadas: null }),
      carga(4),
      carga(5, { clases_esperadas: null }),
    ],
    operaciones_historicas: [
      { docente_id: 2, sesiones: [{ estado: 'ABIERTA' }, { estado: 'CORRECCION' }, { estado: 'RESUELTA_ADMINISTRATIVA' }] },
      { docente_id: 1, sesiones: [{ estado: 'ABIERTA' }] },
      { docente_id: 9, sesiones: [{ estado: 'ABIERTA' }] },
    ],
  });
  expect(cantidades).toEqual({ todos: 5, activas: 2, faltantes: 1, sinSituaciones: 1, indeterminada: 1 });
  expect(docentes.get(1)).toMatchObject({ activas: 3, historicas: 1, sinRegistro: 1, categoria: 'activas' });
  expect(docentes.get(2)).toMatchObject({ activas: 2, historicas: 2, categoria: 'activas' });
  expect(docentes.has(9)).toBe(false);
});

test('usa el seguimiento actual en un periodo cerrado con reaperturas y conserva el reporte congelado', () => {
  const reporte = { cargas: [carga(1, {}, 'CONFIRMADA_DOCENTE')] };
  const cierre = {
    estado: 'CERRADO',
    reporte_final: reporte,
    cargas: [carga(1, { clases_abiertas: 1 }, 'REABIERTA'), carga(1, {}, 'CERRADA_ADMINISTRATIVA')],
  };
  expect(resumenOperativoDocentes(cierre).docentes.get(1)).toMatchObject({ pendientes: 1, activas: 1 });
  expect(reporte.cargas[0].estado).toBe('CONFIRMADA_DOCENTE');
});
