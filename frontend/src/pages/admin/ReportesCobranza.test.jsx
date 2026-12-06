import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ReportesCobranza from './ReportesCobranza';
import AnalisisReporte from './ReportesCobranzaAnalisis';
import api from '../../hooks/useApi';

jest.mock('../../hooks/useApi', () => ({ __esModule: true, default: { get: jest.fn() } }));

test('dibuja barras firmadas, deja libres los días sin movimientos y oculta gráficas vacías', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement('div');
  const root = createRoot(host);
  const reporte = { indicadores: [], filas: [{}], filtros: { Fechas: '2026-12-01 a 2026-12-05' },
    serie: [
      { fecha: '2026-12-02', bruto_centavos: 100000, devuelto_centavos: 0, neto_centavos: 100000 },
      { fecha: '2026-12-04', bruto_centavos: 0, devuelto_centavos: 40000, neto_centavos: -40000 },
    ] };
  try {
    await act(async () => root.render(<AnalisisReporte reporte={reporte} vista="resumen" />));
    const cero = Number(host.querySelector('svg line').getAttribute('y1'));
    const neto = host.querySelector('[data-fecha="2026-12-04"] [data-serie="neto_centavos"]');
    expect(Number(neto.getAttribute('y'))).toBe(cero);
    expect(Number(neto.getAttribute('height'))).toBeGreaterThan(0);
    expect(host.querySelector('[data-fecha="2026-12-03"]')).toBeNull();
    expect(host.textContent).toContain('01/12/2026');
    expect(host.textContent).toContain('05/12/2026');
    await act(async () => root.render(<AnalisisReporte reporte={{ ...reporte, filas: [] }} vista="resumen" />));
    expect(host.querySelector('svg')).toBeNull();
  } finally {
    await act(async () => root.unmount());
    delete global.IS_REACT_ACT_ENVIRONMENT;
  }
});

test('usa cero a la izquierda con positivos y un eje divergente con pérdidas', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement('div');
  const root = createRoot(host);
  const reporte = { indicadores: [], filas: [{ area: 'A', neto_centavos: 90000 }, { area: 'B', neto_centavos: 30000 }] };
  try {
    await act(async () => root.render(<AnalisisReporte reporte={reporte} vista="areas" />));
    expect(host.querySelector('[data-origen]').style.left).toBe('0%');
    expect(host.querySelector('[data-origen]').nextSibling.style.width).toBe('100%');
    const divergente = { ...reporte, filas: [reporte.filas[0], { area: 'B', neto_centavos: -30000 }] };
    await act(async () => root.render(<AnalisisReporte reporte={divergente} vista="areas" />));
    expect(host.querySelector('[data-origen]').style.left).toBe('25%');
  } finally {
    await act(async () => root.unmount());
    delete global.IS_REACT_ACT_ENVIRONMENT;
  }
});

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
