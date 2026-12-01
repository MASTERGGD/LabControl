import { duracionReservaDesde, tarjetasDelDia, tramoParaDetalle } from './bloquesReservaDocente';

const turno = (id, inicio, fin, cambios = {}) => ({
  dia_semana: 5, hora_inicio: inicio, hora_fin: fin, estado_vista: 'MIO',
  reservacion: { id, bloque_reserva_id: 'bloque-1', laboratorio_id: 2,
    docente_id: 7, estado: 'PROGRAMADA', materia: 'Programación', grupo: 'A', ...cambios },
});
const primero = turno(1, '08:00', '09:00');
const segundo = turno(2, '09:00', '09:45');

test('une un bloque recurrente y sugiere solo la duración de sus turnos', () => {
  const tarjetas = tarjetasDelDia([primero, segundo]);
  expect(tarjetas).toHaveLength(1);
  expect(duracionReservaDesde(primero, [primero, segundo]).duracionMin).toBe(105);
  expect(tramoParaDetalle(tarjetas[0], new Date('2026-12-05T09:20:00-06:00'))).toBe(segundo);
  expect(duracionReservaDesde(segundo, [primero, segundo])).toBeNull();
});

test.each([
  turno(2, '09:00', '09:45', { bloque_reserva_id: null }),
  turno(2, '09:00', '09:45', { bloque_reserva_id: 'independiente' }),
  turno(2, '09:00', '09:45', { laboratorio_id: 3 }),
  turno(2, '09:00', '09:45', { docente_id: 8 }),
  turno(2, '09:00', '09:45', { fecha_actividad: '2026-12-05' }),
  turno(2, '10:15', '11:00'),
  { ...segundo, estado_vista: 'EN_DISPUTA', reservacion: { ...segundo.reservacion, estado: 'EN_DISPUTA' } },
  { ...segundo, dia_semana: 0 },
])('mantiene separado un turno sin continuidad o identidad compatible', siguiente => {
  expect(tarjetasDelDia([primero, siguiente])).toHaveLength(2);
  expect(duracionReservaDesde(primero, [primero, siguiente])).toBeNull();
});

test('respeta el receso sabatino y mantiene solicitudes pendientes independientes', () => {
  const sabado = [turno(3, '13:00', '13:45'), turno(4, '14:15', '15:00')];
  expect(tarjetasDelDia(sabado)).toHaveLength(2);
  const pendientes = [primero, segundo].map(slot => ({ ...slot, estado_vista: 'YO_SOLICITE' }));
  expect(tarjetasDelDia(pendientes)).toHaveLength(2);
});

test('agrupa apartados por fecha solo si todos los tramos conservan la misma ocurrencia', () => {
  const puntual = (slot, fecha) => ({ ...slot, estado_vista: 'LIBRE', reservacion: null,
    reservaciones_puntuales: [{ ...slot.reservacion, fecha_actividad: fecha }] });
  const a = puntual(primero, '2026-12-05');
  const b = puntual(segundo, '2026-12-05');
  expect(tarjetasDelDia([a, b])).toHaveLength(1);
  expect(tarjetasDelDia([a, puntual(segundo, '2026-12-12')])).toHaveLength(2);
  expect(tarjetasDelDia([a, { ...b, reservaciones_puntuales: [] }])).toHaveLength(2);
});
