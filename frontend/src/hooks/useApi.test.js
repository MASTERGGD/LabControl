import axios from 'axios';
import { notificarCierreSesion } from './useApi';

jest.mock('axios', () => {
  let manejarError;
  return {
    create: () => ({
      interceptors: { request: { use: () => {} }, response: { use: (_ok, error) => { manejarError = error; } } },
    }),
    obtenerManejador: () => manejarError,
  };
});

afterEach(() => {
  sessionStorage.clear();
  jest.restoreAllMocks();
});

test('el cierre conserva el token original aunque se limpie el almacenamiento', async () => {
  const anterior = global.fetch;
  global.fetch = jest.fn().mockResolvedValue({ ok: true });
  try {
    sessionStorage.setItem('token', 'acceso-anterior');
    const cierre = notificarCierreSesion(sessionStorage.getItem('token'), 'navegador');
    sessionStorage.clear();
    await cierre;
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/auth\/sessions\/logout$/), {
      method: 'POST',
      headers: { Authorization: 'Bearer acceso-anterior', 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: 'navegador' }),
      keepalive: true,
    });
  } finally {
    global.fetch = anterior;
  }
});

test('un 401 atrasado conserva el acceso nuevo', async () => {
  const manejarError = axios.obtenerManejador();
  sessionStorage.setItem('token', 'acceso-nuevo');
  const error = { response: { status: 401 }, config: { headers: { Authorization: 'Bearer acceso-anterior' } } };
  await expect(manejarError(error)).rejects.toBe(error);
  expect(sessionStorage.getItem('token')).toBe('acceso-nuevo');
});
