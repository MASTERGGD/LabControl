import { indexedDB } from 'fake-indexeddb';
import { configureOfflineAccess, unlockOfflineAccess } from './offlineAccess';
import { lockOfflineData } from './offlineCrypto';
import { saveOfflineSnapshot, getOfflineSnapshot, enqueueOfflineOperation, listOfflineOperations, flushOfflineQueue, readOfflineQueue, saveOfflinePackage } from './offlineStore';

const { webcrypto } = require('crypto');
const v8 = require('v8');
const user = { id: 42, nombre: 'Docente ficticio', rol: 'DOCENTE' };
const period = { id: 7, clave: 'PRUEBA' };
async function rawRows(name) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('siga-docente-offline', 1);
    req.onsuccess = () => {
      const db = req.result;
      const query = db.transaction(name).objectStore(name).getAll();
      query.onsuccess = () => { db.close(); resolve(query.result); };
      query.onerror = () => reject(query.error);
    };
  });
}
beforeAll(() => {
  Object.defineProperty(global, 'crypto', { configurable:true, value:webcrypto });
  Object.defineProperty(global, 'indexedDB', { configurable:true, value:indexedDB });
  global.structuredClone = value => v8.deserialize(v8.serialize(value));
});
beforeEach(async () => {
  localStorage.clear();
  lockOfflineData();
  await new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase('siga-docente-offline');
    req.onsuccess = resolve;
    req.onerror = () => reject(req.error);
  });
  await configureOfflineAccess('123456', user, period);
});
afterEach(() => lockOfflineData());

test('snapshots and pending operations are encrypted and lock on logout', async () => {
  await saveOfflineSnapshot('clase:42:1', { alumno:'Alumno ficticio', matricula:'FAKE-001' });
  await enqueueOfflineOperation({ ownerId:42, kind:'ATTENDANCE', data:{ observacion:'Nota privada' } });
  expect(JSON.stringify(await rawRows('snapshots'))).not.toContain('Alumno ficticio');
  expect(JSON.stringify(await rawRows('queue'))).not.toContain('Nota privada');
  expect((await getOfflineSnapshot('clase:42:1')).data.matricula).toBe('FAKE-001');
  lockOfflineData();
  expect(await getOfflineSnapshot('clase:42:1')).toBeNull();
  expect(await listOfflineOperations(42)).toEqual([]);
  await unlockOfflineAccess('123456');
  expect((await listOfflineOperations(42))[0].data.observacion).toBe('Nota privada');
});

test('renewing the PIN retains queued captures and rejects the old PIN', async () => {
  await enqueueOfflineOperation({ ownerId:42, data:{ observacion:'Conservar' } });
  lockOfflineData();
  await configureOfflineAccess('654321', user, period, '123456');
  expect((await listOfflineOperations(42))[0].data.observacion).toBe('Conservar');
  lockOfflineData();
  await expect(unlockOfflineAccess('123456')).rejects.toThrow();
  await unlockOfflineAccess('654321');
  expect((await listOfflineOperations(42))[0].data.observacion).toBe('Conservar');
});

test('another account cannot decrypt a saved academic record', async () => {
  await saveOfflineSnapshot('clase:42:1', { alumno:'Privado' });
  // A separate browser wrapper/key represents another teacher.
  localStorage.clear();
  lockOfflineData();
  await configureOfflineAccess('654321', {...user,id:99}, period);
  expect(await getOfflineSnapshot('clase:42:1')).toBeNull();
});

test('conserva la captura completa si el servidor rechaza una fecha fuera del tramo lectivo', async () => {
  const data = { carga_id: 7, fecha: '2026-12-19', capturada_en: '2026-12-19T08:00:00-06:00', bitacora: { tema_impartido: 'Tema ficticio' } };
  const detail = 'Las actividades lectivas ordinarias de este cuatrimestre han concluido';
  const api = { post: jest.fn().mockRejectedValue({ response: { status: 409, data: { detail } } }) };
  await enqueueOfflineOperation({ ownerId: 42, kind: 'OFFLINE_CLASS', data });
  sessionStorage.setItem('token', 'sesion-sintetica');
  try {
    expect(await flushOfflineQueue(api, 42)).toEqual({ synced: 0, conflicts: 1, pending: 0 });
    expect(await listOfflineOperations(42)).toEqual([expect.objectContaining({ status: 'CONFLICT', error: detail, data })]);
    await flushOfflineQueue(api, 42);
    expect(api.post).toHaveBeenCalledTimes(1);
  } finally {
    sessionStorage.removeItem('token');
  }
});

test('confirma una copia cifrada y conserva las clases con capturas pendientes', async () => {
  const paquete = { operacion: { periodo: { id: 7 } }, clases: { 91: { id: 91, tema: 'Servidor' } } };
  await saveOfflineSnapshot('clase:42:91', { clase: { id: 91, tema: 'Local' } });
  const captura = await enqueueOfflineOperation({ ownerId: 42, kind: 'ATTENDANCE', data: { estado: 'FALTA' } });
  const copia = await saveOfflinePackage(42, paquete, () => true);
  expect(await getOfflineSnapshot('paquete-docente:42')).toMatchObject(copia);
  expect((await getOfflineSnapshot('clase:42:91')).data.clase.tema).toBe('Local');
  expect(await rawRows('snapshots')).toEqual(expect.arrayContaining([expect.objectContaining({ key: 'paquete-docente:42', version: 2, ownerId: '42', ciphertext: expect.any(String) })]));
  lockOfflineData();
  expect(await readOfflineQueue(42)).toBeNull();
  await unlockOfflineAccess('123456');
  expect(await readOfflineQueue(42)).toEqual([captura]);
});

test('aborta toda la actualización si cambia el alcance durante la transacción', async () => {
  const paquete = { operacion: { periodo: { id: 7 } }, clases: { 91: { id: 91 } } };
  const copia = await saveOfflinePackage(42, paquete, () => true);
  let verificaciones = 0;
  const otro = { operacion: { periodo: { id: 8 } }, clases: { 92: { id: 92 } } };
  await expect(saveOfflinePackage(42, otro, () => ++verificaciones < 4)).rejects.toThrow();
  expect(await getOfflineSnapshot('paquete-docente:42')).toMatchObject(copia);
  expect(await getOfflineSnapshot('clase:42:92')).toBeNull();
});


test('two flushes share the origin lock and reread the queue before sending', async () => {
  const item = await enqueueOfflineOperation({ ownerId: 42, method: 'patch', url: '/docencia/clases/91/asistencia/131', data: { estado: 'FALTA' } });
  sessionStorage.setItem('token', 'sesion-sintetica');
  let tail = Promise.resolve();
  const request = jest.fn((name, callback) => {
    const turn = tail.then(callback);
    tail = turn.catch(() => {});
    return turn;
  });
  const saved = Object.getOwnPropertyDescriptor(navigator, 'locks');
  Object.defineProperty(navigator, 'locks', { configurable: true, value: { request } });
  let accept;
  let sent;
  const entered = new Promise(resolve => { sent = resolve; });
  const api = { request: jest.fn(() => { sent(); return new Promise(resolve => { accept = resolve; }); }) };
  try {
    const first = flushOfflineQueue(api, 42);
    const second = flushOfflineQueue(api, 42);
    await entered;
    expect((await listOfflineOperations(42))[0].id).toBe(item.id);
    accept();
    expect((await Promise.all([first, second])).map(result => result.synced)).toEqual([1, 0]);
    expect(request).toHaveBeenCalledTimes(2);
    expect(api.request).toHaveBeenCalledTimes(1);
    expect(await listOfflineOperations(42)).toEqual([]);
  } finally {
    sessionStorage.removeItem('token');
    if (saved) Object.defineProperty(navigator, 'locks', saved);
    else delete navigator.locks;
  }
});
