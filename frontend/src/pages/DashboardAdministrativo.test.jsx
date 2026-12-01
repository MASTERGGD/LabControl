import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import DashboardAdministrativo from './DashboardAdministrativo';
import api from '../hooks/useApi';

let mockUsuario;
let mockRutas;
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ usuario: mockUsuario }) }));
jest.mock('../context/PeriodoContext', () => ({ usePeriodo: () => ({ periodo: { clave: 'SEP-DIC 2026' } }) }));
jest.mock('../components/AdminLayout', () => ({ __esModule: true, default: ({ children }) =>
  children({ itemsVisibles: mockRutas.map(path => ({ path })), pendientesComunicados: 2 }) }));
jest.mock('./admin/Departamentos', () => ({ ModalPermisosComunicados: () => null }));
jest.mock('../hooks/useApi', () => ({ __esModule: true, default: { get: jest.fn() } }));

test.each([
  ['captura', ['inventario:write'], [], {}, ['Capturar activos'], ['Registrar pago', 'Validaciones pendientes']],
  ['inventario', ['inventario:validar'], [], { inventario_global: true }, ['Consultar inventario institucional'], ['Registrar pago', 'Capturar activos']],
  ['cobranza', ['cobranza:operar'], ['/admin/cobranza'], {}, ['Registrar pago', 'Mi actividad de cobranza', 'Ingresos vigentes de hoy'], ['Tabulador', 'Validaciones pendientes']],
  ['responsable', ['cobranza:operar', 'inventario:validar'], ['/admin/cobranza', '/admin/comunicados'], { responsable_departamento: true },
    ['Permisos del departamento', 'Tabulador', 'Validaciones pendientes', 'Cobranza del departamento', 'Emitir comunicado'], ['Mis cobros de hoy']],
])('presenta las herramientas del perfil de %s', async (_perfil, permisos, rutas, contexto, visibles, ocultos) => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  mockUsuario = { id: 7, departamento_id: 5, nombre: 'Lic. Ana Rivera', rol: 'ADMINISTRATIVO', permisos, ...contexto };
  mockRutas = ['/admin/inventario', '/comunicados', ...rutas];
  api.get.mockReset().mockImplementation(url => Promise.resolve(url === '/cobranza'
    ? { data: [{ id: 5, gestionar: Boolean(contexto.responsable_departamento) }] }
    : { data: { alcance_departamental: Boolean(contexto.responsable_departamento),
      resumen: { importe_centavos: 15000, cantidad: 30 },
      vigencia: { ingresos_centavos: 10000, efectivo_centavos: 4000, transferencias_centavos: 6000,
        operaciones_efectivo: 1, operaciones_transferencia: 2 },
      recibos: Array.from({ length: 5 }, (_, i) => ({ id: i, concepto: 'Servicio ' + i,
        folio: 'Folio-prueba-' + i, medio: 'EFECTIVO', importe_centavos: 4000 })),
    } }));
  const host = document.createElement('div');
  const root = createRoot(host);
  try {
    await act(async () => root.render(<MemoryRouter><DashboardAdministrativo /></MemoryRouter>));
    expect(host.textContent).toContain('Lic. Ana Rivera');
    expect(host.textContent).toContain('Comunicados recibidos');
    visibles.forEach(texto => expect(host.textContent).toContain(texto));
    ocultos.forEach(texto => expect(host.textContent).not.toContain(texto));
    if (rutas.includes('/admin/cobranza')) {
      expect(api.get).toHaveBeenCalledWith('/cobranza/5/pagos', { params: { rango: 'hoy' } });
      expect(host.textContent).toContain('Mostrando 3 de 30');
      expect(host.textContent).not.toContain('Folio-prueba-3');
      expect(host.textContent).toContain('$100.00');
      expect(host.textContent).toContain('2 operaciones');
      expect([...host.querySelectorAll('a')].find(a => a.textContent === 'Ver las 30 operaciones de hoy').getAttribute('href'))
        .toBe('/admin/cobranza?vista=historial&rango=hoy&departamento=5');
    }
    else expect(api.get).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    delete global.IS_REACT_ACT_ENVIRONMENT;
  }
});
