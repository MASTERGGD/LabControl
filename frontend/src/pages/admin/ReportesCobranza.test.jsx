import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ReportesCobranza from './ReportesCobranza';
import api from '../../hooks/useApi';

jest.mock('../../hooks/useApi', () => ({ __esModule: true, default: { get: jest.fn() } }));

test('reintenta una consulta fallida y distingue ausencia de filas de un error', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement('div');
  const root = createRoot(host);
  const boton = texto => [...host.querySelectorAll('button')].find(b => b.textContent === texto);
  const vacio = { titulo: 'Resumen de ingresos', departamento: 'Finanzas', alcance: 'Individual',
    filtros: {}, notas: [], indicadores: [], columnas: {}, filas: [], opciones: {}, version: 'a'.repeat(64) };
  api.get.mockRejectedValueOnce(new Error('Red')).mockResolvedValue({ data: vacio });
  try {
    await act(async () => root.render(<ReportesCobranza base="/cobranza/1"
      periodos={[{ clave: 'SEP-DIC 2026' }]} periodoSeleccionado="SEP-DIC 2026" />));
    expect(host.querySelector('[role="alert"]').textContent).toContain('No se pudo cargar');
    expect(host.textContent).not.toContain('Sin operaciones');
    expect(boton('Exportar Excel')).toBeUndefined();
    await act(async () => boton('Volver a consultar').click());
    expect(host.textContent).toContain('Sin operaciones para los filtros aplicados');
    expect(boton('Exportar Excel')).toBeDefined();
    const rango = host.querySelector('[name="rangoReporte"]');
    await act(async () => {
      rango.value = 'cuatrimestre';
      rango.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await act(async () => host.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(api.get).toHaveBeenLastCalledWith('/cobranza/1/reportes', {
      params: { vista: 'resumen', rango: 'cuatrimestre', periodo: 'SEP-DIC 2026', sin_contexto_periodo: true },
    });
    await act(async () => boton('Cortes de caja').click());
    expect(host.querySelector('[name="periodoReporte"]')).toBeNull();
    expect(api.get).toHaveBeenLastCalledWith('/cobranza/1/reportes', { params: { vista: 'cortes', rango: 'mes', sin_contexto_periodo: true } });
  } finally {
    await act(async () => root.unmount());
    api.get.mockReset();
    delete global.IS_REACT_ACT_ENVIRONMENT;
  }
});

test('separa borrador de consulta, conserva filtros compatibles y exporta el resultado aplicado', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement('div');
  const root = createRoot(host);
  const boton = texto => [...host.querySelectorAll('button')].find(b => b.textContent === texto);
  const version = 'b'.repeat(64);
  const vacio = { titulo: 'Resumen de ingresos', alcance: 'Departamental',
    filtros: { Fechas: '2026-12-01 a 2026-12-06' }, notas: [], indicadores: [], columnas: {}, filas: [], opciones: {}, version };
  api.get.mockImplementation((url, { params }) => params.formato
    ? Promise.reject({ response: { status: 409 } })
    : Promise.resolve({ data: { ...vacio, filtros: { ...vacio.filtros, 'Periodo escolar del recibo': params.periodo } } }));
  const cambiar = async (nombre, valor) => act(async () => {
    const select = host.querySelector(`[name="${nombre}"]`);
    select.value = valor;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  const enviar = () => act(async () => host.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  try {
    await act(async () => root.render(<ReportesCobranza base="/cobranza/1"
      periodos={[{ clave: 'SEP-DIC 2026' }]} periodoSeleccionado="SEP-DIC 2026" />));
    expect(host.querySelector('[name="periodoReporte"]').value).toBe('SEP-DIC 2026');
    await act(async () => boton('Filtros avanzados').click());
    await cambiar('medio', 'TRANSFERENCIA');
    await cambiar('periodoReporte', '');
    expect(host.textContent).toContain('Cambios pendientes');
    await act(async () => boton('Exportar PDF').click());
    expect(api.get).toHaveBeenLastCalledWith('/cobranza/1/reportes', { responseType: 'blob',
      params: { vista: 'resumen', rango: 'mes', periodo: 'SEP-DIC 2026', sin_contexto_periodo: true, version, formato: 'pdf' } });
    expect(host.textContent).toContain('Los resultados cambiaron');
    await enviar();
    expect(host.textContent).toContain('1 aplicado');
    await act(async () => boton('Conceptos').click());
    expect(api.get).toHaveBeenLastCalledWith('/cobranza/1/reportes',
      { params: { vista: 'conceptos', rango: 'mes', medio: 'TRANSFERENCIA', sin_contexto_periodo: true } });
    await act(async () => boton('Limpiar filtros').click());
    expect(api.get).toHaveBeenLastCalledWith('/cobranza/1/reportes',
      { params: { vista: 'conceptos', rango: 'mes', periodo: 'SEP-DIC 2026', sin_contexto_periodo: true } });
  } finally {
    await act(async () => root.unmount());
    api.get.mockReset();
    delete global.IS_REACT_ACT_ENVIRONMENT;
  }
});
