import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import DashboardDocente from './DashboardDocente';
import api from '../hooks/useApi';
import { readOfflineQueue, listOfflineSnapshots, countPendingOfflineClasses, getOfflineSnapshot, saveOfflinePackage } from '../utils/offlineStore';
import { configureOfflineAccess, getOfflineAccessInfo, unlockOfflineAccess } from '../utils/offlineAccess';
import { offlineDataOwner } from '../utils/offlineCrypto';
import { abrirClaseDocente } from '../utils/abrirClaseDocente';

const mockNavigate = jest.fn();
jest.mock('react-router-dom', () => ({ useNavigate: () => mockNavigate }));
jest.mock('../components/AdminLayout', () => ({ children }) => <div>{children}</div>);
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ usuario: { id: 42, nombre: 'Docente', rol: 'DOCENTE' }, offlineAccess: false }) }));
jest.mock('../context/PeriodoContext', () => ({ usePeriodo: () => ({ periodo: { id: 7, clave: 'SEP-DIC 2026' } }) }));
jest.mock('../context/ThemeContext', () => ({ useTheme: () => ({ themeKey: 'night' }) }));
jest.mock('../hooks/useApi', () => ({ get: jest.fn(), post: jest.fn() }));
jest.mock('../utils/abrirClaseDocente', () => ({ abrirClaseDocente: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../utils/offlineAccess', () => ({ configureOfflineAccess: jest.fn(), getOfflineAccessInfo: jest.fn(), unlockOfflineAccess: jest.fn() }));
jest.mock('../utils/offlineCrypto', () => ({ offlineDataOwner: jest.fn() }));
jest.mock('../utils/offlineStore', () => ({ getOfflineSnapshot: jest.fn().mockResolvedValue(null), saveOfflineSnapshot: jest.fn(), saveOfflinePackage: jest.fn(), readOfflineQueue: jest.fn().mockResolvedValue([]), listOfflineSnapshots: jest.fn().mockResolvedValue([]), countPendingOfflineClasses: jest.fn().mockReturnValue(0), subscribeOfflineChanges: () => () => {}, OFFLINE_EVENT: 'siga:offline-change' }));

let host, root;
const bloque = { id: 12, hora_inicio: '10:15', hora_fin: '12:00', calendario: { requiere_asistencia: true, permite_iniciar_clase: true } };
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-09-03T09:59:59-06:00'));
  jest.clearAllMocks();
  readOfflineQueue.mockResolvedValue(null);
  getOfflineAccessInfo.mockReturnValue(null);
  offlineDataOwner.mockReturnValue(null);
  listOfflineSnapshots.mockResolvedValue([]);
  countPendingOfflineClasses.mockReturnValue(0);
  getOfflineSnapshot.mockResolvedValue(null);
  saveOfflinePackage.mockImplementation(async (owner, data) => ({ savedAt: '2026-09-03T15:59:00Z', data }));
  sessionStorage.setItem('token', 'sesion-qa');
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  api.get.mockImplementation(url => Promise.resolve({ data: url === '/docencia/offline/paquete' ? { operacion: {
    fecha: '2026-09-03', resumen: { grupos_activos: 1 }, grupos: [], alumnos_prioritarios: [],
    jornada: [{ carga_id: 12, materia: 'Inteligencia artificial', grupo: '7 A', espacio: 'Salón 14', hora_inicio: '10:15', hora_fin: '12:00', estado: 'PROGRAMADA' }],
    proxima_clase: null,
  }, clases: {} } : url === '/docencia/hoy' ? [bloque] : [] }));
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  jest.useRealTimers();
});
test('el reloj habilita ambos accesos sin recargar y abre el bloque directamente', async () => {
  await act(async () => root.render(<DashboardDocente />));
  expect(host.textContent).not.toContain('Iniciar clase');
  await act(async () => jest.advanceTimersByTime(1000));
  const botones = [...host.querySelectorAll('button')].filter(b => b.textContent.trim() === 'Iniciar clase');
  expect(botones).toHaveLength(2);
  await act(async () => {
    botones[0].click();
    botones[0].click();
  });
  expect(abrirClaseDocente).toHaveBeenCalledTimes(1);
  expect(abrirClaseDocente).toHaveBeenCalledWith(api, mockNavigate, bloque);
  expect(mockNavigate).not.toHaveBeenCalledWith('/docente/horario');
});
test('al entrar durante la clase aparece el acceso aunque no haya próxima clase futura', async () => {
  jest.setSystemTime(new Date('2026-09-03T10:30:00-06:00'));
  await act(async () => root.render(<DashboardDocente />));
  expect(host.textContent).toContain('Tu clase actual');
  const botones = [...host.querySelectorAll('button')].filter(b => b.textContent.trim() === 'Iniciar clase');
  await act(async () => botones[1].click());
  expect(abrirClaseDocente).toHaveBeenCalledWith(api, mockNavigate, bloque);
});

test('el indicador de asistencia abre directamente la clase pendiente', async () => {
  api.get.mockImplementation(url => Promise.resolve({ data: url === '/docencia/offline/paquete' ? { operacion: {
    fecha: '2026-09-03',
    resumen: { grupos_activos: 1, asistencias_pendientes: 1, acuerdos_pendientes: 0 },
    asistencias_pendientes: [{ clase_id: 91, carga_id: 12, fecha: '2026-09-02', materia: 'Inteligencia artificial', accion: 'Continuar asistencia' }],
    jornada: [], grupos: [], alumnos_prioritarios: [], proxima_clase: null,
  }, clases: {} } : [] }));
  await act(async () => root.render(<DashboardDocente />));
  const boton = [...host.querySelectorAll('button')].find(item => item.textContent.includes('Asistencias'));
  await act(async () => boton.click());
  expect(mockNavigate).toHaveBeenCalledWith('/docente/clase/91');
});

test('la configuración del PIN permanece compacta hasta que el docente la abre', async () => {
  await act(async () => root.render(<DashboardDocente />));
  expect(host.textContent).toContain('Acceso offline sin configurar');
  expect(host.querySelector('[role="dialog"]')).toBeNull();
  const configurar = [...host.querySelectorAll('button')].find(button => button.textContent === 'Configurar PIN');
  await act(async () => configurar.click());
  expect(host.querySelector('[role="dialog"]')).not.toBeNull();
  expect(host.querySelectorAll('[role="dialog"] input[type="password"]')).toHaveLength(2);
});

test('reemplaza la proyección descargada y conserva la actividad extraordinaria', async () => {
  const operacion = {
    fecha: '2026-09-03',
    resumen: { grupos_activos: 1 },
    jornada: [], grupos: [], alumnos_prioritarios: [],
    calendario_hoy: { motivo: 'Exámenes extraordinarios' },
    estado_proxima_clase: 'SIN_CLASES_RESTANTES',
    proxima_clase: null,
  };
  getOfflineSnapshot.mockResolvedValue({ data: {
    operacion: {
      ...operacion, estado_proxima_clase: undefined,
      proxima_clase: { fecha: '2026-09-07', inicio: '2026-09-07T08:00:00-06:00', materia: 'Proyección anterior' },
    },
  } });
  const paquete = { operacion, clases: {} };
  api.get.mockImplementation(url => Promise.resolve({ data: url === '/docencia/offline/paquete' ? paquete : [] }));
  await act(async () => root.render(<DashboardDocente />));
  expect(host.textContent).toContain('Exámenes extraordinarios');
  expect(host.textContent).toContain('No tienes más clases lectivas programadas en este cuatrimestre.');
  expect(host.textContent).not.toContain('Proyección anterior');
  expect(saveOfflinePackage).not.toHaveBeenCalled();
});

test('un fallo de consulta se distingue de la ausencia de clases', async () => {
  api.get.mockImplementation(url => url === '/docencia/offline/paquete'
    ? Promise.reject(new Error('Servicio no disponible'))
    : Promise.resolve({ data: [] }));
  await act(async () => root.render(<DashboardDocente />));
  expect(host.textContent).toContain('No se pudo consultar la próxima clase lectiva.');
  expect(host.textContent).not.toContain('No tienes más clases lectivas');
  expect(host.textContent).not.toContain('Todavía no has registrado tus materias');
});

test('muestra el fin lectivo y deja el bloque de hoy como referencia', async () => {
  const motivo = 'Las actividades lectivas ordinarias de este cuatrimestre han concluido';
  api.get.mockImplementation(url => Promise.resolve({ data: url === '/docencia/offline/paquete' ? {
    operacion: {
      fecha: '2026-09-03', resumen: { grupos_activos: 1 },
      grupos: [], alumnos_prioritarios: [],
      jornada: [{ carga_id: 12, materia: 'Inteligencia artificial', tipo_actividad: 'CLASE', estado: 'NO_LECTIVA',
        hora_inicio: '10:15', hora_fin: '12:00', motivo_fin_lectivo: motivo }],
      estado_proxima_clase: 'SIN_CLASES_RESTANTES', motivo_fin_lectivo: motivo,
    }, clases: {},
  } : [] }));
  await act(async () => root.render(<DashboardDocente />));
  await act(async () => jest.advanceTimersByTime(1000));
  expect(host.textContent).toContain(motivo);
  expect(host.textContent).toContain('Inteligencia artificial');
  expect(host.textContent).toContain('Horario de referencia');
  expect(host.textContent).not.toContain('Iniciar clase');
});

async function abrirPreparacion(texto) {
  await act(async () => Array.from(host.querySelectorAll('button')).find(button => button.textContent === texto).click());
}
async function enviarPin(...valores) {
  await act(async () => {
    const dialogo = host.querySelector('[role="dialog"]');
    dialogo.querySelectorAll('input').forEach((input, index) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, valores[index]);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  });
  await act(async () => host.querySelector('[role="dialog"] form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
}
const paqueteQA = { generado_en: '2026-09-03T15:00:00Z', operacion: { periodo: { id: 7 }, fecha: '2026-09-03', jornada: [] }, clases: {} };
function apiDePreparacion() {
  api.get.mockImplementation(async url => ({ data: url.endsWith('/paquete') ? paqueteQA : url.endsWith('/dispositivo') ? null : [] }));
  api.post.mockResolvedValue({ data: {} });
}
test('inicializa el primer PIN pese a que no hay copia, verifica la jornada vacía y luego autoriza', async () => {
  apiDePreparacion();
  configureOfflineAccess.mockImplementation(async () => {
    getOfflineAccessInfo.mockReturnValue({ expiresAt: Date.now() + 10000 });
    offlineDataOwner.mockReturnValue('42');
  });
  await act(async () => root.render(<DashboardDocente />));
  expect(host.textContent).toContain('Acceso offline sin configurar');
  expect(host.textContent).not.toContain('Última copia verificada');
  await abrirPreparacion('Configurar PIN');
  await enviarPin('593817', '593817');
  expect(configureOfflineAccess).toHaveBeenCalledTimes(1);
  expect(saveOfflinePackage).toHaveBeenCalledWith(42, paqueteQA, expect.any(Function));
  expect(api.post).toHaveBeenCalledWith('/docencia/offline/dispositivo/activar', expect.objectContaining({ confirmar_transferencia: false }));
  expect(configureOfflineAccess.mock.invocationCallOrder[0]).toBeLessThan(saveOfflinePackage.mock.invocationCallOrder[0]);
  expect(saveOfflinePackage.mock.invocationCallOrder[0]).toBeLessThan(api.post.mock.invocationCallOrder[0]);
  expect(host.textContent).toContain('Acceso offline listo');
});

test('después de una escritura fallida reanuda con el mismo PIN y sin activar antes de verificar', async () => {
  apiDePreparacion();
  configureOfflineAccess.mockImplementation(async () => {
    getOfflineAccessInfo.mockReturnValue({ expiresAt: Date.now() + 10000 });
    offlineDataOwner.mockReturnValue('42');
  });
  unlockOfflineAccess.mockResolvedValue({ periodo: { id: 7 } });
  saveOfflinePackage.mockRejectedValueOnce(new Error('Escritura interrumpida'));
  await act(async () => root.render(<DashboardDocente />));
  await abrirPreparacion('Configurar PIN');
  await enviarPin('593817', '593817');
  expect(api.post).not.toHaveBeenCalled();
  expect(host.textContent).toContain('Preparación incompleta');
  expect(host.textContent).not.toContain('Última copia verificada');
  await enviarPin('593817');
  expect(configureOfflineAccess).toHaveBeenCalledTimes(1);
  expect(unlockOfflineAccess).toHaveBeenCalledWith('593817', false, expect.any(Function));
  expect(host.textContent).toContain('Acceso offline listo');
});

test('si la transferencia fue aplicada y se perdió la respuesta, confirma mediante lectura', async () => {
  apiDePreparacion();
  getOfflineAccessInfo.mockReturnValue({ expiresAt: Date.now() + 10000 });
  unlockOfflineAccess.mockResolvedValue({ periodo: { id: 7 } });
  await act(async () => root.render(<DashboardDocente />));
  expect(host.textContent).toContain('Capturas pendientes de verificar');
  offlineDataOwner.mockReturnValue('42');
  api.post.mockImplementationOnce(async (url, dispositivo) => {
    api.get.mockImplementation(async () => ({ data: dispositivo }));
    throw new Error('Respuesta perdida');
  });
  await abrirPreparacion('Desbloquear y preparar');
  await enviarPin('593817');
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(host.textContent).toContain('Acceso offline listo');
});


test('conserva la copia verificada si el docente cancela la transferencia', async () => {
  apiDePreparacion();
  configureOfflineAccess.mockImplementation(async () => {
    getOfflineAccessInfo.mockReturnValue({ expiresAt: Date.now() + 10000 });
    offlineDataOwner.mockReturnValue('42');
  });
  api.post.mockRejectedValue({ response: { status: 409, data: { detail: { codigo: 'CONFIRMAR_TRANSFERENCIA_OFFLINE' } } } });
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
  try {
    await act(async () => root.render(<DashboardDocente />));
    await abrirPreparacion('Configurar PIN');
    await enviarPin('593817', '593817');
    expect(saveOfflinePackage).toHaveBeenCalledTimes(1);
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(host.textContent).toContain('Última copia verificada');
    expect(host.textContent).toContain('Dispositivo pendiente de autorización');
    expect(host.textContent).not.toContain('Acceso offline listo');
  } finally {
    confirm.mockRestore();
  }
});

test('una respuesta de otro periodo no reemplaza la copia ni genera un PIN', async () => {
  apiDePreparacion();
  api.get.mockImplementation(async url => ({ data: url.endsWith('/paquete') ? { operacion: { periodo: { id: 8 }, jornada: [] } } : [] }));
  await act(async () => root.render(<DashboardDocente />));
  await abrirPreparacion('Configurar PIN');
  await enviarPin('593817', '593817');
  expect(configureOfflineAccess).not.toHaveBeenCalled();
  expect(saveOfflinePackage).not.toHaveBeenCalled();
  expect(api.post).not.toHaveBeenCalled();
  expect(host.textContent).toContain('No se pudo verificar la información del periodo seleccionado');
});
