import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import HistorialClasesDocente from './HistorialClasesDocente';
import api from '../../hooks/useApi';

jest.mock('react-router-dom', () => ({
  useNavigate: () => jest.fn(),
  useSearchParams: () => [new URLSearchParams()],
}));
jest.mock('../../components/AdminLayout', () => ({ children }) => <div>{children}</div>);
jest.mock('../../context/PeriodoContext', () => ({ usePeriodo: () => ({ periodo: { clave: 'SEP-DIC 2026' } }) }));
jest.mock('../../hooks/useApi', () => ({ get: jest.fn() }));

const motivo = 'Desfile del 20 de noviembre';
const base = {
  id: 1, estado: 'NO_IMPARTIDA', fecha: '2026-11-20', motivo_no_impartida: motivo,
  estado_reposicion: 'NO_REQUERIDA', resumen: { total: 0 },
  carga: { actividad_nombre: 'Minería de Texto', grupo: '7° A', periodo: 'SEP-DIC 2026', hora_inicio: '10:15', hora_fin: '12:00' },
};

let host, root;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  jest.resetAllMocks();
});

async function abrirHistorial(clases) {
  api.get.mockResolvedValue({ data: clases });
  await act(async () => root.render(<HistorialClasesDocente />));
  return host.querySelector('button[aria-label^="Expandir sesión"]');
}

const filaDe = boton => boton.closest('tr');
const detalleDe = boton => host.querySelector('#' + boton.getAttribute('aria-controls'));

test('prioriza motivo y reposición y omite la nota automática repetida', async () => {
  const fila = await abrirHistorial([{
    ...base, observacion_general: `Clase no impartida\nReposicion no requerida: ${motivo}`,
  }]);
  expect(filaDe(fila).textContent).toContain(motivo);
  expect(filaDe(fila).textContent).toContain('Sin reposición');
  expect(filaDe(fila).textContent).toContain('No aplica');
  expect(filaDe(fila).textContent).not.toMatch(/Sin tema registrado|0 alumnos|Nota/);
  await act(async () => fila.click());
  const detalle = detalleDe(fila).querySelector('dl');
  expect(detalle.textContent).toContain('SEP-DIC 2026');
  expect(detalle.textContent).not.toMatch(/Cumplimiento|Observación adicional/);
  expect(detalle.textContent.split(motivo)).toHaveLength(2);
});

test('conserva una observación distinta y reconoce la reposición vinculada', async () => {
  const reposicion = {
    ...base, id: 2, fecha: '2026-11-27', estado: 'PROGRAMADA',
    es_reposicion: true, clase_origen_id: 1, estado_reposicion: 'PROGRAMADA',
  };
  const fila = await abrirHistorial([{
    ...base, estado_reposicion: 'PENDIENTE',
    observacion_general: `Clase no impartida: ${motivo}\nSe avisó al grupo por el canal institucional.`,
  }, reposicion]);
  expect(filaDe(fila).textContent).toContain('Reposición programada');
  await act(async () => fila.click());
  expect(detalleDe(fila).querySelector('dl').textContent).toContain('Se avisó al grupo por el canal institucional.');
});

test('conserva tema, asistencia y avance de una clase impartida', async () => {
  const fila = await abrirHistorial([{
    ...base, estado: 'CERRADA', motivo_no_impartida: null,
    resumen: { total: 10, presente: 10 }, bitacora: { tema_impartido: 'Evaluación', avance_planeacion: 80 },
  }]);
  expect(filaDe(fila).textContent).toContain('Evaluación');
  expect(filaDe(fila).textContent).toContain('100%');
  await act(async () => fila.click());
  expect(detalleDe(fila).textContent).toContain('80%');
});

test('busca antes de paginar y distingue resultados filtrados del historial disponible', async () => {
  await abrirHistorial(Array.from({ length: 25 }, (_, i) => ({
    ...base, id: i + 1, estado: 'CERRADA', motivo_no_impartida: null,
    bitacora: { tema_impartido: i === 24 ? 'Tema fuera de primera página' : 'Tema general' },
  })));
  expect(host.querySelectorAll('button[aria-label^="Expandir sesión"]')).toHaveLength(20);
  const buscar = host.querySelector('input[type="search"]');
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(buscar, 'fuera de primera');
    buscar.dispatchEvent(new Event('input', { bubbles: true }));
  });
  expect(host.querySelectorAll('button[aria-label^="Expandir sesión"]')).toHaveLength(1);
  expect(host.textContent).toContain('1 de 25 sesiones en el historial disponible');
});

test('un error ofrece reintentar sin mostrar un historial vacío', async () => {
  api.get.mockRejectedValueOnce(new Error('Sin conexión')).mockResolvedValueOnce({ data: [] });
  await act(async () => root.render(<HistorialClasesDocente />));
  expect(host.querySelector('[role="alert"]').textContent).toContain('No se pudo cargar');
  expect(host.textContent).not.toContain('Aún no tienes sesiones registradas');
  await act(async () => [...host.querySelectorAll('button')].find(el => el.textContent === 'Reintentar').click());
  expect(host.querySelector('[role="alert"]')).toBeNull();
  expect(host.textContent).toContain('Aún no tienes sesiones registradas');
});

test('compara grupos y conserva el acceso a una agrupación sin grupo asignado', async () => {
  const clases = [
    { ...base, estado: 'CERRADA', motivo_no_impartida: null, resumen: { total: 4, presente: 3 } },
    { ...base, id: 2, carga: { ...base.carga, grupo: null } },
  ];
  await abrirHistorial(clases);
  await act(async () => [...host.querySelectorAll('button')].find(el => el.textContent === 'Por materia y grupo').click());
  let grupos = [...host.querySelectorAll('button[aria-controls][aria-expanded="false"]')].filter(el => el.textContent.includes('Ver sesiones'));
  expect(grupos).toHaveLength(2);
  expect(grupos.every(el => !el.textContent.includes('SEP-DIC 2026'))).toBe(true);
  expect(grupos.find(el => el.textContent.includes('7° A')).textContent).toContain('75%');
  expect(host.textContent.match(/La asistencia usa solo listas cerradas\./g)).toHaveLength(1);
  const sinGrupo = grupos.find(el => el.textContent.includes('Sin grupo asignado'));
  await act(async () => sinGrupo.click());
  expect(sinGrupo.getAttribute('aria-expanded')).toBe('true');
  expect(document.getElementById(sinGrupo.getAttribute('aria-controls')).textContent).toContain(motivo);

  api.get.mockResolvedValue({ data: [...clases, { ...base, id: 3, carga: { ...base.carga, periodo: 'MAY-AGO 2026' } }] });
  await act(async () => root.render(<HistorialClasesDocente key="otros-periodos" />));
  await act(async () => [...host.querySelectorAll('button')].find(el => el.textContent === 'Por materia y grupo').click());
  grupos = [...host.querySelectorAll('button')].filter(el => el.textContent.includes('Ver sesiones'));
  expect(grupos.some(el => el.textContent.includes('SEP-DIC 2026'))).toBe(true);
  expect(grupos.some(el => el.textContent.includes('MAY-AGO 2026'))).toBe(true);
});

test('presenta los datos y acciones de la sesión agrupada sin repetir el tema visible', async () => {
  await abrirHistorial([
    { ...base, id: 4, estado: 'CERRADA', motivo_no_impartida: null, es_extemporanea: true,
      motivo_extemporaneo: 'Captura registrada después del horario',
      resumen: { total: 10, presente: 7, falta: 1, retardo: 1, justificada: 1 },
      bitacora: { tema_impartido: 'Tema breve', avance_planeacion: 75, actividades_realizadas: 'Ejercicio grupal' },
      correcciones_asistencia: [{ id: 1, motivo: 'Ajuste validado' }] },
    { ...base, id: 5, observacion_general: 'Observación adicional de prueba' },
  ]);
  const boton = texto => [...host.querySelectorAll('button')].find(el => el.textContent.trim() === texto);
  await act(async () => boton('Por materia y grupo').click());
  await act(async () => [...host.querySelectorAll('button')].find(el => el.textContent.includes('Ver sesiones')).click());
  expect([...host.querySelectorAll('th')].map(el => el.textContent)).toEqual([
    'Fecha y horario', 'Espacio', 'Tema o motivo', 'Asistencia', 'Estado', 'Detalle',
  ]);
  const filas = host.querySelectorAll('button[aria-label^="Expandir sesión"]');
  expect(filaDe(filas[0]).textContent).toContain('90%');
  expect(filaDe(filas[0]).textContent).toContain('Sin espacio');
  await act(async () => filas[0].click());
  const detalle = detalleDe(filas[0]);
  expect(detalle.textContent).not.toContain('Tema breve');
  for (const texto of ['Detalle de la sesión', '75%', 'Ejercicio grupal', 'Captura extemporánea',
    'Captura registrada después del horario', 'Ajuste validado', 'Descargar asistencia PDF', 'Ver registro completo']) {
    expect(detalle.textContent).toContain(texto);
  }
  expect([...detalle.querySelectorAll('[aria-label="Resumen de asistencia"] dd')].map(el => el.textContent)).toEqual(['7', '1', '1', '1']);
  await act(async () => filas[1].click());
  const noImpartida = detalleDe(filas[1]);
  expect(noImpartida.textContent).toContain(motivo);
  expect(noImpartida.textContent).toContain('Sin reposición');
  expect(noImpartida.textContent).toContain('Observación adicional de prueba');
  expect(noImpartida.querySelector('button')).toBeNull();
});
