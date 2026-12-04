import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ResumenExpedienteTutor from './ResumenExpedienteTutor';

const materia = {
  clave: 'regular', materia: 'Materia ficticia regular', docente: 'Docente de prueba',
  clases_registradas: 5, asistencias_registradas: 5, porcentaje_asistencia: 100,
  falta: 0, retardo: 0, faltas_consecutivas: 0, estado: 'REGULAR',
};
const datos = {
  vigencia: { inscrito: true },
  materias: [
    materia,
    { ...materia, clave: 'sin', materia: 'Materia sin captura', clases_registradas: 1, asistencias_registradas: 0, sin_registro: 1, porcentaje_asistencia: null, estado: 'SIN_DATOS' },
    { ...materia, clave: 'alta', materia: 'Materia crítica', estado: 'RIESGO_ALTO', porcentaje_asistencia: 20, falta: 4, faltas_consecutivas: 2 },
    { ...materia, clave: 'media', materia: 'Materia preventiva', estado: 'RIESGO_MEDIO', porcentaje_asistencia: 80, falta: 1 },
  ],
  resumen: {
    semaforo: 'ROJO', asistencia_global: 66.7, materias_inscritas: 4, materias_riesgo: 2,
    acuerdos_pendientes: 1, reportes_abiertos: 1, canalizaciones_activas: 1,
    minimo_clases_semaforo: 3,
    alerta_inmediata: { nivel: 'AMARILLO', razones: ['2 faltas consecutivas en Materia crítica'] },
    razones_semaforo: ['1 materia(s) en riesgo alto', '1 materia(s) en riesgo medio'],
    tendencias_asistencia: { calculable: true, ultimos_7_dias: { porcentaje: 50, registros: 4, falta: 2, retardo: 0 }, variacion_7_dias_vs_global: -16.7 },
  },
  tutoria: { sesiones: [], reportes: [], canalizaciones: [{ fecha_solicitud: '2026-11-10', estado: 'EN_SEGUIMIENTO', motivo: 'Detalle reservado de prueba' }] },
  acuerdos: [],
};

let host, root;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement('div');
  root = createRoot(host);
});
afterEach(() => act(() => root.unmount()));

const click = (texto) => act(() => [...host.querySelectorAll('button')].find(b => b.textContent === texto).click());
const render = (data, ir = jest.fn()) => act(() => root.render(
  <ResumenExpedienteTutor data={data} claro ir={ir} FaltasDetalle={({ materia: fila }) => <span>{fila.falta}</span>} />
));

test('conserva los indicadores, ordena el panorama y diferencia el cero de la falta de datos', () => {
  render(datos);
  expect([...host.querySelectorAll('dl[aria-label] dd')].map(dd => dd.textContent)).toEqual(['66.7%', '2 de 4', '50%', '1', '1', '1']);
  expect([...host.querySelectorAll('tbody th')].map(th => th.textContent)).toEqual([
    'Materia crítica', 'Materia preventiva', 'Materia ficticia regular', 'Materia sin captura',
  ]);
  const filas = host.querySelectorAll('tbody tr');
  expect([...filas[3].cells].slice(3, 6).map(td => td.textContent)).toEqual(['—', '—', '—']);
  expect([...filas[2].cells].slice(4, 6).map(td => td.textContent)).toEqual(['0', '0']);
  click('En riesgo');
  expect(host.querySelectorAll('tbody tr')).toHaveLength(2);
  click('Sin datos');
  expect(host.querySelectorAll('tbody tr')).toHaveLength(1);
  expect(host.textContent).toContain('1 de 4 materias');
});

test('muestra asuntos verificables y enlaza a la canalización sin repetir el motivo reservado', () => {
  const ir = jest.fn();
  render(datos, ir);
  expect(host.textContent).toContain('16.7 puntos porcentuales por debajo');
  expect(host.textContent).toContain('2 faltas consecutivas');
  expect(host.textContent).not.toContain('Detalle reservado de prueba');
  click('Consultar canalizaciones');
  expect(ir).toHaveBeenCalledWith('tutoria', 'canalizaciones');
});

test('distingue una base insuficiente de una evaluación regular', () => {
  render({ ...datos, materias: [], acuerdos: [], tutoria: {}, resumen: {
    materias_inscritas: 0, semaforo: 'GRIS', minimo_clases_semaforo: 3, tendencias_asistencia: { calculable: false },
  } });
  expect(host.textContent).toContain('Información insuficiente para determinar');
  expect(host.textContent).not.toMatch(/\b0%/);
  render({ ...datos, materias: [materia], tutoria: {}, resumen: {
    ...datos.resumen, semaforo: 'VERDE', acuerdos_pendientes: 0, reportes_abiertos: 0, canalizaciones_activas: 0,
    alerta_inmediata: { nivel: 'VERDE' }, tendencias_asistencia: { calculable: false },
  } });
  expect(host.textContent).toContain('Sin situaciones prioritarias');
});

test('distingue el riesgo global de la variación reciente y conserva los datos de origen', () => {
  render({ ...datos, resumen: { ...datos.resumen, razones_semaforo: ['Asistencia global crítica de 66.7%', ...datos.resumen.razones_semaforo] } });
  expect(host.querySelector('[style="width: 66.7%;"]').classList.contains('bg-red-600')).toBe(true);
  expect(host.querySelector('[style="width: 50%;"]').classList.contains('bg-slate-500')).toBe(true);
  expect(host.textContent).toContain('16.7 puntos porcentuales por debajo de la global');
  expect([...host.querySelectorAll('h3')].slice(0, 3).map(h => h.textContent))
    .toEqual(['Asistencia académica', 'Materias en riesgo', 'Seguimiento institucional']);
});

test('ordena los últimos movimientos por fecha y enlaza a la sección correspondiente', () => {
  const ir = jest.fn();
  render({ ...datos, tutoria: {
    ...datos.tutoria,
    sesiones: [{ fecha: '2026-11-05', asistio: true }],
    reportes: [{ creado_en: '2026-11-07T13:00:00', estado: 'ENVIADO' },
      { creado_en: '2026-11-12T08:00:00', estado: 'CANALIZADO', resultado: 'Resultado reservado de prueba' }],
  } }, ir);
  expect([...host.querySelectorAll('ol h3')].map(h => h.textContent)).toEqual([
    'Reporte docente', 'Canalización institucional', 'Sesión de tutoría',
  ]);
  expect(host.querySelector('ol').textContent).toContain('Canalizado a Tutoría');
  expect(host.textContent).not.toContain('Resultado reservado de prueba');
  click('Consultar sesiones');
  expect(ir).toHaveBeenCalledWith('tutoria', 'sesiones');
});
