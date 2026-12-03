import { consultarTutorados } from './MiGrupoTutorados';

const alumnos = [
  { id: 1, nombre: 'García Núñez Ana', matricula: 'UTC01', requiere_atencion: true, materias_riesgo: 0, asistencia_global: 90, reportes_abiertos: 1, ultima_sesion: '2026-11-22' },
  { id: 2, nombre: 'Aguilar Ruiz Elena', matricula: 'UTC02', requiere_atencion: false, materias_riesgo: 3, asistencia_global: 61, ultima_sesion: '2026-10-15' },
  { id: 3, nombre: 'Núñez Álvarez Julia', matricula: 'UTC03', requiere_atencion: true, materias_riesgo: 2, asistencia_global: null, canalizaciones_abiertas: 2 },
];
const ids = resultado => resultado.map(a => a.id);

test('conserva la prioridad original y separa las tres señales', () => {
  expect(ids(consultarTutorados(alumnos))).toEqual([3, 1, 2]);
  expect(ids(consultarTutorados(alumnos, '', 'ATENCION'))).toEqual([3, 1]);
  expect(ids(consultarTutorados(alumnos, '', 'RIESGO'))).toEqual([3, 2]);
  expect(ids(consultarTutorados(alumnos, '', 'ALERTAS'))).toEqual([3, 1]);
  expect(ids(consultarTutorados(alumnos, '', 'SIN_SESION'))).toEqual([3]);
  expect(ids(consultarTutorados(alumnos, '', 'CANALIZADOS'))).toEqual([3]);
});

test('combina búsqueda y filtro sobre la lista completa y respeta ausencias de datos', () => {
  expect(ids(consultarTutorados(alumnos, 'nunez utc03', 'ALERTAS'))).toEqual([3]);
  expect(ids(consultarTutorados(alumnos, 'elena aguilar', 'RIESGO'))).toEqual([2]);
  expect(consultarTutorados(alumnos, 'elena', 'ALERTAS')).toEqual([]);
  expect(ids(consultarTutorados(alumnos, '', 'TODOS', 'asistencia'))).toEqual([2, 1, 3]);
  expect(ids(consultarTutorados(alumnos, '', 'TODOS', 'tutoria'))).toEqual([2, 1, 3]);
  expect(ids(consultarTutorados(alumnos, '', 'TODOS', 'alertas'))).toEqual([3, 1, 2]);
  expect(ids(consultarTutorados(alumnos, '', 'TODOS', 'riesgo'))).toEqual([2, 3, 1]);
  expect(ids(consultarTutorados(alumnos, '', 'TODOS', 'nombre'))).toEqual([2, 1, 3]);
  expect(ids(alumnos)).toEqual([1, 2, 3]);
});
