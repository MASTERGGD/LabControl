import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import api from '../../hooks/useApi';
import CalendarioConsulta, { semanasDelMes } from './CalendarioConsulta';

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
    expect(detalle.textContent).toContain('Restringido');
    expect(detalle.textContent).toContain('Requerido');
    expect(detalle.textContent).toContain('Desactivadas');
    await act(async () => detalle.querySelector('button').click());
    await act(async () => [...host.querySelectorAll('button')].find(b => b.textContent.startsWith('Filtros')).click());
    await act(async () => [...host.querySelectorAll('[aria-label="Categorías del calendario"] button')].find(b => b.textContent.includes('Evaluaciones')).click());
    expect(agenda.querySelectorAll('li')).toHaveLength(1);
    await act(async () => boton('Mes').click());
    expect(host.querySelector('[aria-label="Cuadrícula mensual del calendario"]').querySelectorAll('button')).toHaveLength(1);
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
