import { filtrarTutorias, organizarTutorias } from './TutoriasSesiones';

const registradas = [
  { id: 2, fecha: '2026-11-20', tipo_sesion: 'GRUPAL', tema: 'Hábitos y organización', observaciones_generales: 'Texto reservado', asistentes: 0 },
  { id: 1, fecha: '2026-12-01', tipo_sesion: 'INDIVIDUAL', tema: 'Tema individual reservado', asistentes: 1 },
];
const programadas = [
  { id: 1, fecha_programada: '2026-11-19', tipo_sesion: 'GRUPAL', objetivo: 'Organización académica', estado: 'PROGRAMADA' },
  { id: 2, fecha_programada: '2026-12-03', tipo_sesion: 'GRUPAL', objetivo: 'Cierre', estado: 'PROGRAMADA' },
  { id: 3, fecha_programada: '2026-12-05', tipo_sesion: 'INDIVIDUAL', objetivo: 'Objetivo individual reservado', estado: 'PROGRAMADA' },
  { id: 4, fecha_programada: '2026-11-20', tipo_sesion: 'GRUPAL', objetivo: 'Programación vinculada', estado: 'REALIZADA' },
  { id: 5, fecha_programada: '2026-12-08', tipo_sesion: 'GRUPAL', estado: 'CANCELADA' },
];
const grupos = organizarTutorias(registradas, programadas, '2026-12-03');
const consultar = opciones => filtrarTutorias(grupos, { estado: 'todas', ...opciones }).map(f => f.clave);

test('respeta los estados, la fecha institucional de corte y el orden del historial', () => {
  expect(grupos.registrada.map(f => f.datos.id)).toEqual([1, 2]);
  expect(grupos.vencida.map(f => f.datos.id)).toEqual([1]);
  expect(grupos.proxima.map(f => f.datos.id)).toEqual([2, 3]);
  expect(consultar({ estado: 'proxima' })).toEqual(['programacion-2', 'programacion-3']);
  expect(registradas.map(s => s.id)).toEqual([2, 1]);
});

test('combina estado, búsqueda grupal, fechas inclusivas y tipo sobre la lista completa', () => {
  expect(consultar({ texto: 'organizacion', tipo: 'GRUPAL' })).toEqual(['programacion-1', 'sesion-2']);
  expect(consultar({ texto: 'habitos', desde: '2026-11-20', hasta: '2026-11-20' })).toEqual(['sesion-2']);
  expect(consultar({ estado: 'proxima', tipo: 'INDIVIDUAL', desde: '2026-12-05' })).toEqual(['programacion-3']);
  expect(consultar({ tipo: 'GRUPAL', desde: '2026-12-20' })).toEqual([]);
});

test('la búsqueda excluye observaciones generales, temas y objetivos individuales', () => {
  expect(consultar({ texto: 'reservado' })).toEqual([]);
  expect(consultar({ texto: 'Texto reservado', estado: 'registrada' })).toEqual([]);
});
