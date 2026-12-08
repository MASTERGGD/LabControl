import { duracionTurno } from './presentacionSiga';

test.each([
  [59, 'Menos de 1 min'], [900, '15 min'], [3600, '1 h'], [5580, '1 h 33 min'],
  [73080, '20 h 18 min'], [86400, '1 día'], [87300, '1 día, 15 min'],
  [130500, '1 día, 12 h 15 min'], [172800, '2 días'], [259200, '3 días'],
  [297300, '3 días, 10 h 35 min'],
])('formatea %s segundos transcurridos como %s', (segundos, esperado) => {
  const apertura = '2026-12-07T23:55:00-06:00';
  const cierre = Date.parse(apertura) + segundos * 1000;
  expect(duracionTurno(apertura, cierre)).toBe(esperado);
  expect(duracionTurno(apertura, new Date(cierre).toISOString())).toBe(esperado);
});

test('mide horas reales cuando los extremos tienen desfases distintos', () => {
  expect(duracionTurno('2022-04-02T12:00:00-06:00', '2022-04-03T12:00:00-05:00')).toBe('23 h');
  expect(duracionTurno('2022-04-03T12:00:00-05:00', '2022-04-02T12:00:00-06:00')).toBe('—');
  expect(duracionTurno(null, '2022-04-03T12:00:00-05:00')).toBe('—');
});
