import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ControlCaja from './ControlCaja';
import api from '../../hooks/useApi';

jest.mock('../../hooks/useApi', () => ({ __esModule: true, default: { post: jest.fn() } }));

test('calcula el faltante y pide observación antes de cerrar', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement('div');
  const root = createRoot(host);
  const turno = { id: 7, folio: 'TC-000007', cajero: 'Caja', abierto_en: '2026-11-30T14:00:00Z',
    fondo_centavos: 50000, cobros_centavos: 15000, esperado_centavos: 65000, recibos: 1 };
  const actualizar = jest.fn();
  api.post.mockResolvedValue({ data: turno });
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
    expect(host.textContent).toContain('Faltante $50.00');
    expect(boton('Guardar corte y cerrar turno').disabled).toBe(true);
    await act(async () => escribir(host.querySelector('textarea'), 'Diferencia durante el conteo'));
    await act(async () => host.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(api.post).toHaveBeenCalledWith('/cobranza/1/caja/7/cerrar', {
      esperado_centavos: 65000, contado_centavos: 60000, nota: 'Diferencia durante el conteo',
    });
    expect(actualizar).toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    delete global.IS_REACT_ACT_ENVIRONMENT;
  }
});
