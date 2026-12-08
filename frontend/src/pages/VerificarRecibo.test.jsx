import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import VerificarRecibo from './VerificarRecibo';
import { getPublicJson } from '../utils/publicApiBase';

jest.mock('../utils/publicApiBase', () => ({ getPublicJson: jest.fn() }));

test.each([
  ['pago registrado', {
    folio: 'CJ-00000001', fecha: '2026-11-27T19:11:00Z', concepto: 'Reposición de credencial',
    importe_centavos: 15000, importe_con_letra: 'CIENTO CINCUENTA PESOS 00/100 M.N.',
    medio: 'Efectivo', estado: 'Pago registrado',
  }, ['Recibo verificado', '13:11 h', '$150.00 MXN', 'Efectivo']],
  ['pago cancelado', {
    folio: 'CJ-00000002', fecha: '2026-11-27T19:11:00Z', concepto: 'Reposición de credencial',
    importe_centavos: 15000, medio: 'Efectivo', estado: 'Pago cancelado',
  }, ['Recibo verificado', 'Pago cancelado']],
  ['código desconocido', { response: { status: 404 } }, ['No se encontró un recibo']],
  ['falla temporal', new Error('sin conexión'), ['No se pudo consultar SIGA']],
])('muestra el estado de verificación para %s', async (_, resultado, esperados) => {
  const codigo = 'Z'.repeat(32);
  if (resultado.folio) getPublicJson.mockResolvedValueOnce(resultado);
  else getPublicJson.mockRejectedValueOnce(resultado);
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement('div');
  const root = createRoot(host);
  try {
    await act(async () => root.render(<MemoryRouter initialEntries={['/verificar-recibo/' + codigo]}>
      <Routes><Route path="/verificar-recibo/:codigo" element={<VerificarRecibo />} /></Routes>
    </MemoryRouter>));
    expect(getPublicJson).toHaveBeenLastCalledWith('/cobranza/verificar/' + codigo);
    esperados.forEach(texto => expect(host.textContent).toContain(texto));
    expect(host.textContent).not.toContain('Matrícula');
    if (resultado.folio) {
      const indicador = [...host.querySelectorAll('[role="status"] p')].find(p => p.textContent === resultado.estado);
      const fondo = resultado.estado === 'Pago cancelado' ? 'bg-[#f8e8e8]' : 'bg-[#edf6f1]';
      expect(indicador.classList.contains(fondo)).toBe(true);
    }
  } finally {
    act(() => root.unmount());
  }
});
