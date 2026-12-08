import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ControlCaja from './ControlCaja';
import api from '../../hooks/useApi';

jest.mock('../../hooks/useApi', () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } }));

beforeEach(() => {
  HTMLDialogElement.prototype.showModal ??= function () { this.open = true; };
  HTMLDialogElement.prototype.close ??= function () { this.open = false; };
});

test('la operadora consulta una caja nueva y sus movimientos sin perder acceso al cierre', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement('div');
  const root = createRoot(host);
  const turno = { id: 8, folio: 'TC-000008', cajero: 'Operadora', abierto_en: new Date().toISOString(),
    fondo_centavos: 0, cobros_centavos: 0, esperado_centavos: 0, recibos: 0 };
  const abrirCaja = jest.fn();
  const boton = texto => [...host.querySelectorAll('button')].find(b => b.textContent === texto);
  const mostrar = turnoActual => act(async () => root.render(<ControlCaja base="/cobranza/1"
    area={{ nombre: 'Finanzas', puede_operar: true }} caja={{ nombre: 'Caja principal', turno: turnoActual }}
    abrirCaja={abrirCaja} />));
  api.get.mockResolvedValueOnce({ data: { recibos: [] } }).mockResolvedValueOnce({ data: {
    recibos: [{ id: 1, folio: 'CJ-SINTETICO', concepto: 'Servicio de prueba', importe_centavos: 8000, fecha: turno.abierto_en }],
  } }).mockResolvedValueOnce({ data: { ...turno, esperado_centavos: 8000, version_corte: 'a'.repeat(64),
    preparado_en: turno.abierto_en, rectificaciones_efectivo_centavos: 0, cantidad_movimientos: 1 } });
  try {
    await mostrar(null);
    expect(host.textContent).toContain('Caja disponible');
    await act(async () => boton('Abrir caja').click());
    expect(abrirCaja).toHaveBeenCalledTimes(1);
    await mostrar(turno);
    expect(host.textContent).toContain('Caja abierta · Mi turno');
    expect(boton('Abrir caja')).toBeUndefined();
    expect(boton('Registrar pago')).toBeDefined();
    await act(async () => boton('Ver movimientos').click());
    expect(host.textContent).toContain('Este turno aún no tiene cobros.');
    await mostrar({ ...turno, cobros_centavos: 8000, esperado_centavos: 8000, recibos: 1 });
    await act(async () => boton('Ver movimientos').click());
    expect(host.textContent).toContain('CJ-SINTETICO');
    await act(async () => boton('Realizar corte').click());
    expect(host.textContent).toContain('Arqueo y cierre de turno');
    expect(host.querySelector('dialog').textContent).toContain('Tiempo transcurrido · Menos de 1 min');
  } finally {
    await act(async () => root.unmount());
    delete global.IS_REACT_ACT_ENVIRONMENT;
  }
});

test('calcula el faltante y pide observación antes de cerrar', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement('div');
  const root = createRoot(host);
  const turno = { id: 7, folio: 'TC-000007', cajero: 'Caja', abierto_en: '2026-11-30T14:00:00Z',
    fondo_centavos: 50000, cobros_centavos: 15000, esperado_centavos: 65000, recibos: 1 };
  const actualizar = jest.fn();
  const version = 'b'.repeat(64);
  api.get.mockResolvedValueOnce({ data: { ...turno, version_corte: version, preparado_en: turno.abierto_en,
    rectificaciones_efectivo_centavos: 0, cantidad_movimientos: 1 } });
  let resolverCierre;
  api.post.mockRejectedValueOnce(new Error('sin conexión'))
    .mockImplementation(() => new Promise(resolve => { resolverCierre = resolve; }));
  const boton = texto => [...host.querySelectorAll('button')].find(b => b.textContent === texto);
  const escribir = (elemento, texto) => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(elemento), 'value').set.call(elemento, texto);
    elemento.dispatchEvent(new Event('input', { bubbles: true }));
  };
  try {
    await act(async () => root.render(<ControlCaja base="/cobranza/1" area={{ nombre: 'Finanzas' }}
      caja={{ nombre: 'Caja principal', turno, requiere_turno: false }} actualizar={actualizar} />));
    await act(async () => boton('Realizar corte').click());
    await act(async () => escribir(host.querySelector('input[type="number"]'), '600'));
    const dialogo = host.querySelector('dialog[open]');
    expect(dialogo.textContent).toContain('Faltante de efectivo');
    expect(dialogo.textContent).toContain('$50.00');
    expect(boton('Revisar corte').disabled).toBe(true);
    await act(async () => escribir(host.querySelector('textarea'), 'Diferencia durante el conteo'));
    expect(boton('Revisar corte').disabled).toBe(false);
    await act(async () => dialogo.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(api.post).not.toHaveBeenCalled();
    expect(dialogo.textContent).toContain('Confirmar cierre de caja');
    await act(async () => boton('Confirmar cierre con diferencia').click());
    expect(dialogo.textContent).toContain('No se pudo completar la operación');
    expect(host.textContent).not.toContain('Corte guardado correctamente');
    await act(async () => {
      const confirmar = boton('Confirmar cierre con diferencia');
      confirmar.click();
      confirmar.click();
    });
    expect(api.post).toHaveBeenCalledTimes(2);
    expect(api.post).toHaveBeenCalledWith('/cobranza/1/caja/7/cerrar', {
      esperado_centavos: 65000, version_corte: version, contado_centavos: 60000, nota: 'Diferencia durante el conteo',
    });
    await act(async () => resolverCierre({ data: { ...turno, cerrado_en: new Date(Date.parse(turno.abierto_en) + 2175 * 60000).toISOString(), contado_centavos: 60000,
      diferencia_centavos: -5000 } }));
    const tarjeta = host.querySelector('[aria-labelledby="titulo-corte-guardado"]');
    expect(tarjeta.textContent).toContain('Corte guardado correctamente');
    expect(tarjeta.textContent).toContain('Faltante de efectivo');
    expect(tarjeta.textContent).toContain('1 día, 12 h 15 min');
    expect(tarjeta.textContent).not.toContain('Caja cuadrada');
    expect(host.querySelector('table')).toBeNull();
    expect(host.textContent).not.toContain('Detalle de TC-000007');
    await act(async () => boton('Ver detalle completo').click());
    expect(host.textContent).toContain('Detalle de TC-000007');
    expect(host.textContent).toContain('Duración 1 día, 12 h 15 min');
    expect(actualizar).toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    delete global.IS_REACT_ACT_ENVIRONMENT;
  }
});

test('consulta el historial, filtra el resultado y abre los movimientos congelados', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement('div');
  const root = createRoot(host);
  const corte = { id: 7, folio: 'TC-000007', cajero: 'Titular', abierto_en: '2026-11-30T14:00:00Z',
    cerrado_en: '2026-12-02T16:00:00Z', fondo_centavos: 0, cobros_centavos: 15000,
    esperado_centavos: 15000, contado_centavos: 15000, diferencia_centavos: 0, recibos: 1 };
  api.get.mockResolvedValueOnce({ data: { cortes: [corte] } })
    .mockResolvedValueOnce({ data: { cortes: [corte] } })
    .mockResolvedValueOnce({ data: { recibos: [] } });
  api.post.mockClear();
  const boton = texto => [...host.querySelectorAll('button')].find(b => b.textContent === texto);
  try {
    await act(async () => root.render(<ControlCaja base="/cobranza/1"
      area={{ nombre: 'Finanzas', gestionar: true, puede_operar: false }} caja={{ nombre: 'Caja principal' }} />));
    expect(boton('Realizar corte')).toBeUndefined();
    await act(async () => boton('Consultar cortes').click());
    expect(host.querySelector('table tbody').textContent).toContain(corte.folio);
    expect(host.querySelector('table tbody').textContent).toContain('Caja cuadrada');
    expect(host.querySelector('[aria-label="Descargar PDF de TC-000007"]')).not.toBeNull();
    const resultado = host.querySelector('select');
    await act(async () => {
      resultado.value = 'cuadrada';
      resultado.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await act(async () => host.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(api.get).toHaveBeenLastCalledWith('/cobranza/1/caja/cortes', { params: { resultado: 'cuadrada', exportable: true } });
    await act(async () => boton('Detalle').click());
    expect(boton('Descargar PDF')).toBeDefined();
    expect(host.textContent).toContain('Efectivo contado');
    await act(async () => boton('Ver movimientos de TC-000007').click());
    expect(api.get).toHaveBeenLastCalledWith('/cobranza/1/caja/7/movimientos', { params: { al_cierre: true, exportable: true } });
    expect(api.post).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    delete global.IS_REACT_ACT_ENVIRONMENT;
  }
});

test('solo muestra caja cuadrada cuando se captura expresamente el conteo', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement('div');
  const root = createRoot(host);
  const turno = { id: 9, folio: 'TC-000009', cajero: 'Caja', fondo_centavos: 0,
    cobros_centavos: 0, devoluciones_centavos: 0, esperado_centavos: 0, sin_respaldo_efectivo: true, version_corte: 'b'.repeat(64) };
  api.get.mockResolvedValue({ data: turno });
  const boton = texto => [...host.querySelectorAll('button')].find(b => b.textContent === texto);
  const escribir = valor => {
    const input = host.querySelector('dialog input[type="number"]');
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value').set.call(input, valor);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  try {
    await act(async () => root.render(<ControlCaja base="/cobranza/1" area={{ nombre: 'Finanzas' }}
      caja={{ nombre: 'Caja principal', turno, denominaciones: [50000] }} />));
    await act(async () => boton('Realizar corte').click());
    const dialogo = host.querySelector('dialog');
    expect(dialogo.textContent).not.toContain('Caja cuadrada');
    await act(async () => dialogo.querySelector('input[type="checkbox"]').click());
    expect(dialogo.textContent).not.toContain('Caja cuadrada');
    expect(boton('Revisar corte').disabled).toBe(true);
    await act(async () => escribir('1'));
    expect(dialogo.textContent).toContain('Efectivo sin respaldo registrado');
    await act(async () => escribir('0'));
    expect(dialogo.textContent).not.toContain('Efectivo sin respaldo registrado');
    expect(dialogo.textContent).toContain('Caja cuadrada');
    expect(boton('Revisar corte').disabled).toBe(false);
    await act(async () => dialogo.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(boton('Confirmar y cerrar')).toBeDefined();
    expect(api.post).not.toHaveBeenCalled();
    await act(async () => boton('Volver al conteo').click());
    await act(async () => escribir(''));
    expect(dialogo.textContent).not.toContain('Caja cuadrada');
    expect(boton('Revisar corte').disabled).toBe(true);
  } finally {
    await act(async () => root.unmount());
    delete global.IS_REACT_ACT_ENVIRONMENT;
  }
});
