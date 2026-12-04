import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import api from '../../hooks/useApi';
import CalendarioConsulta, { contextoActividad, fechaActividad, semanasDelMes } from './CalendarioConsulta';

jest.mock('../../hooks/useApi', () => ({ get: jest.fn() }));
const periodo = { id: 12, clave: 'SEP-DIC 2026' };
const evento = (id, inicio, fin, tipo = 'EVALUACION') => ({
  id, titulo: 'Examen de prueba', fecha_inicio: inicio, fecha_fin: fin, tipo,
  requiere_asistencia: true, permite_iniciar_clase: true, genera_alertas: true,
});

test('recorta intervalos por semana y mes, y mantiene separados los registros homónimos', () => {
  const semanas = semanasDelMes('2026-11', [
    evento(1, '2026-10-29', '2026-11-10'),
    evento(2, '2026-11-04', '2026-11-04'),
    evento(3, '2026-11-04', '2026-11-04'),
    evento(4, '2026-11-29', '2026-12-02'),
  ]);
  expect(semanas[0].segmentos).toMatchObject([{ comienzo: 6, final: 6, anterior: true, siguiente: true }]);
  expect(semanas[1].segmentos.map(s => [s.evento.id, s.fila])).toEqual([[1, 0], [2, 1], [3, 2]]);
  expect(semanas.at(-1).segmentos).toMatchObject([{ evento: { id: 4 }, anterior: true, siguiente: true }]);
});

test('expresa fechas compactas y calcula el contexto desde el día institucional', () => {
  const intervalo = evento(1, '2026-12-01', '2026-12-05');
  expect(fechaActividad(intervalo, '2026-12-04')).toBe('1–5 de diciembre');
  expect(contextoActividad(intervalo, '2026-12-04')).toBe('Finaliza mañana');
  expect(contextoActividad(intervalo, '2026-12-05')).toBe('Finaliza hoy');
  expect(contextoActividad(evento(2, '2027-01-01', '2027-01-02'), '2026-12-31')).toBe('Inicia mañana');
  expect(contextoActividad(evento(3, '2027-01-03', '2027-01-03'), '2026-12-31')).toBe('Inicia en 3 días');
  expect(fechaActividad(evento(4, '2026-12-31', '2027-01-01'), '2026-12-31')).toContain('2027');
});

test('muestra cada intervalo una vez en Agenda y consulta la regla efectiva con sus campos independientes', async () => {
  api.get.mockImplementation(url => Promise.resolve({ data: url.includes('/fecha/')
    ? { calendario_publicado: true, evento_id: 99, motivo: 'Suspensión de prueba', permite_iniciar_clase: false, requiere_asistencia: true, genera_alertas: false }
    : { estado: 'PUBLICADO', version: 2, eventos: [evento(1, '2026-11-02', '2026-11-10'), evento(2, '2026-11-04', '2026-11-04', 'OTRO')] } }));
  const host = document.createElement('div');
  const root = createRoot(host);
  const boton = label => [...host.querySelectorAll('button')].find(b => b.textContent.trim() === label);
  global.IS_REACT_ACT_ENVIRONMENT = true;
  try {
    await act(async () => root.render(<CalendarioConsulta periodo={periodo} />));
    await act(async () => boton('Agenda').click());
    const agenda = host.querySelector('[aria-label="Agenda del mes"]');
    expect(agenda.querySelectorAll('li')).toHaveLength(2);
    await act(async () => agenda.querySelector('button').click());
    expect(api.get).toHaveBeenCalledWith(expect.stringContaining('/calendario-academico/fecha/'), expect.objectContaining({ params: { periodo_id: 12 } }));
    const detalle = host.querySelector('dialog');
    expect(detalle.textContent).toContain('9 días');
    expect(detalle.textContent).toContain('Regla determinada por: Suspensión de prueba');
    expect(detalle.textContent).toContain('Reglas registradas para la actividad');
    expect(detalle.textContent).toContain('Regla oficial efectiva por fecha');
    expect(detalle.textContent).toContain('Restringido');
    expect(detalle.textContent).toContain('Requerido');
    expect(detalle.textContent).toContain('Desactivadas');
    await act(async () => detalle.querySelector('button').click());
    await act(async () => [...host.querySelectorAll('button')].find(b => b.textContent.startsWith('Filtros')).click());
    await act(async () => [...host.querySelectorAll('[aria-label="Categorías del calendario"] button')].find(b => b.textContent.includes('Evaluaciones')).click());
    expect(agenda.querySelectorAll('li')).toHaveLength(1);
    await act(async () => boton('Mes').click());
    expect(host.querySelector('[aria-label="Cuadrícula mensual del calendario"]').querySelectorAll('button')).toHaveLength(1);
    expect(host.querySelector('[aria-label="Leyenda de categorías del mes"]').textContent).toBe('Otra actividad');
    await act(async () => boton('Deseleccionar todas').click());
    expect(host.textContent).toContain('Los filtros ocultan las actividades');
    await act(async () => boton('Mostrar todas').click());
    expect(host.querySelector('[aria-label="Leyenda de categorías del mes"]').textContent).toContain('Evaluaciones');
    const selector = host.querySelector('summary[aria-label^="Seleccionar mes y año"]');
    await act(async () => selector.click());
    const form = selector.parentElement.querySelector('form');
    form.elements.mes.value = '01';
    form.elements.anio.value = '2027';
    await act(async () => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(selector.textContent).toContain('enero de 2027');
    expect(host.textContent).toContain('Este mes no tiene actividades registradas');
  } finally { await act(async () => root.unmount()); }
});

test('distingue un fallo de consulta de un calendario todavía no publicado', async () => {
  api.get.mockRejectedValueOnce(new Error('falla de prueba')).mockResolvedValueOnce({ data: { estado: 'BORRADOR', eventos: [evento(1, '2026-11-02', '2026-11-04')] } });
  const host = document.createElement('div');
  const root = createRoot(host);
  global.IS_REACT_ACT_ENVIRONMENT = true;
  try {
    await act(async () => root.render(<CalendarioConsulta periodo={periodo} />));
    expect(host.querySelector('[role="alert"]').textContent).toContain('No se pudo consultar');
    await act(async () => host.querySelector('button').click());
    expect(host.textContent).toContain('Calendario publicado no disponible');
    expect(host.textContent).not.toContain('Examen de prueba');
  } finally { await act(async () => root.unmount()); }
});
