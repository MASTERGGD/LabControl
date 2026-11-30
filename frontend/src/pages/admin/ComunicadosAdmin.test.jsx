import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import ComunicadosAdmin from './ComunicadosAdmin';
import api from '../../hooks/useApi';

jest.mock('blendy', () => ({ createBlendy: () => ({}) }));
jest.mock('../../components/AdminLayout', () => ({ __esModule: true, default: ({ children }) => children }));
jest.mock('../../context/ThemeContext', () => ({ useTheme: () => ({ themeKey: 'day' }) }));
jest.mock('../../context/AuthContext', () => {
  const usuario = { id: 1, rol: 'TUTORIA_ADMIN' };
  return { useAuth: () => ({ usuario }) };
});
jest.mock('../../context/ToastContext', () => ({ useToast: () => ({ toast: jest.fn() }) }));
jest.mock('../../hooks/useApi', () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } }));

test('conserva la audiencia sin selección inicial y muestra la vista previa de Tutoría', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  api.get.mockImplementation(url => Promise.resolve({ data: url === '/comunicados/destinatarios'
    ? [{ id: 2, nombre: 'Docente de prueba', rol: 'DOCENTE', activo: true }]
    : url.includes('/comunicados?') ? { items: [], total: 0 } : [] }));
  const host = document.createElement('div');
  const root = createRoot(host);
  const boton = texto => [...host.querySelectorAll('button')].find(b => b.textContent.includes(texto));
  const escribir = (elemento, texto) => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(elemento), 'value').set.call(elemento, texto);
    elemento.dispatchEvent(new Event('input', { bubbles: true }));
  };
  try {
    await act(async () => root.render(<MemoryRouter><ComunicadosAdmin /></MemoryRouter>));
    await act(async () => boton('Expirados').click());
    expect(api.get.mock.calls.some(([url]) => url.includes('estado=EXPIRADO'))).toBe(true);
    await act(async () => boton('Nuevo comunicado').click());
    await act(async () => {
      escribir(host.querySelector('input[placeholder="Título del comunicado"]'), 'Aviso de prueba');
      escribir(host.querySelector('textarea'), 'Primer párrafo.\nSegundo párrafo.');
    });
    await act(async () => boton('Siguiente').click());
    const radios = [...host.querySelectorAll('input[name="audiencia-comunicado"]')];
    expect(radios).toHaveLength(3);
    expect(radios.every(radio => !radio.checked)).toBe(true);
    expect(boton('Siguiente').disabled).toBe(true);
    await act(async () => radios.find(radio => radio.value === 'ROL').click());
    expect(boton('Siguiente').disabled).toBe(false);
    await act(async () => boton('Siguiente').click());
    await act(async () => boton('Siguiente').click());
    const vista = host.querySelector('[aria-labelledby="vista-previa-comunicado"]');
    expect(vista.textContent).toContain('Tutoría');
    expect(vista.textContent).toContain('Aviso de prueba');
    expect(vista.textContent).toContain('Segundo párrafo.');
    expect(api.post).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    delete global.IS_REACT_ACT_ENVIRONMENT;
  }
});
