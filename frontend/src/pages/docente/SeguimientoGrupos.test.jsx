import { consultarAlumnos } from './SeguimientoGrupos';

const grupo = [
  { alumno_id: 1, nombre: 'Zepeda Ana', matricula: 'UTC001', falta: 1, retardo: 0, justificada: 2, porcentaje_asistencia: 90 },
  { alumno_id: 2, nombre: 'Álvarez Luis', matricula: 'UTC002', falta: 4, retardo: 1, justificada: 0, porcentaje_asistencia: 70, alerta: true },
  { alumno_id: 3, nombre: 'Mora Sol', matricula: 'UTC003', falta: 0, retardo: 2, justificada: 0, porcentaje_asistencia: null, alerta: false },
];
const ids = filas => filas.map(item => item.alumno_id);

test('conserva el orden de origen y busca por nombre, apellidos o matrícula en todo el grupo', () => {
  expect(ids(consultarAlumnos(grupo, '', 'todos', 'original'))).toEqual([1, 2, 3]);
  expect(ids(consultarAlumnos(grupo, 'luis alvarez', 'todos', 'original'))).toEqual([2]);
  expect(ids(consultarAlumnos(grupo, 'utc003', 'todos', 'original'))).toEqual([3]);
  expect(ids(consultarAlumnos(grupo, 'sol', 'falta', 'original'))).toEqual([]);
});

test('filtra usando cifras y alertas del servidor, y ordena sin mutar el grupo', () => {
  expect(ids(consultarAlumnos(grupo, '', 'falta', 'falta'))).toEqual([2, 1]);
  expect(ids(consultarAlumnos(grupo, '', 'retardo', 'retardo'))).toEqual([3, 2]);
  expect(ids(consultarAlumnos(grupo, '', 'justificada', 'justificada'))).toEqual([1]);
  expect(ids(consultarAlumnos(grupo, '', 'alerta', 'nombre'))).toEqual([2]);
  expect(ids(consultarAlumnos(grupo, '', 'todos', 'porcentaje_asistencia'))).toEqual([2, 1, 3]);
  expect(ids(consultarAlumnos(grupo, '', 'todos', 'nombre'))).toEqual([2, 3, 1]);
  expect(ids(grupo)).toEqual([1, 2, 3]);
});
