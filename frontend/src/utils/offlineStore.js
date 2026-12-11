import { sealOfflineData, openOfflineData, offlineDataOwner } from './offlineCrypto';
import { getOfflineDeviceId } from './offlineDevice';

const DB_NAME = 'siga-docente-offline';
const DB_VERSION = 1;
const SNAPSHOTS = 'snapshots';
const QUEUE = 'queue';
export const OFFLINE_EVENT = 'siga:offline-change';

const openDb = () => new Promise((resolve, reject) => {
  const request = indexedDB.open(DB_NAME, DB_VERSION);
  request.onupgradeneeded = () => {
    const db = request.result;
    if (!db.objectStoreNames.contains(SNAPSHOTS)) db.createObjectStore(SNAPSHOTS, { keyPath: 'key' });
    if (!db.objectStoreNames.contains(QUEUE)) {
      const store = db.createObjectStore(QUEUE, { keyPath: 'id' });
      store.createIndex('createdAt', 'createdAt');
    }
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

const transact = async (storeName, mode, action, additionalStores = []) => {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([storeName, ...additionalStores], mode);
    const store = tx.objectStore(storeName);
    let result;
    try { result = action(store); } catch (error) { reject(error); return; }
    tx.oncomplete = () => resolve(result?.result);

    tx.onabort = () => reject(tx.error || new Error('No se completó la escritura local.'));
  }).finally(() => db.close());
};

const notify = () => {
  window.dispatchEvent(new CustomEvent(OFFLINE_EVENT));
  try {
    localStorage.setItem(OFFLINE_EVENT, uuid());
  } catch { /* Local notifications still work when storage is unavailable. */ }
};

export function subscribeOfflineChanges(refresh) {
  const onStorage = event => { if (event.key === OFFLINE_EVENT) refresh(); };
  window.addEventListener(OFFLINE_EVENT, refresh);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(OFFLINE_EVENT, refresh);
    window.removeEventListener('storage', onStorage);
  };
}
const uuid = () => crypto?.randomUUID?.() || `offline-${Date.now()}-${Math.random().toString(16).slice(2)}`;

export async function saveOfflineSnapshot(key, data) {
  const record = { key, data, savedAt: new Date().toISOString() };
  const encrypted = await sealOfflineData(record, `snapshot:${key}`);
  await transact(SNAPSHOTS, 'readwrite', store => store.put({ key, ...encrypted }));
  notify();
}

// Verify the encrypted records before replacing the last committed set.
export async function saveOfflinePackage(ownerId, paquete, canWrite) {
  const owner = String(ownerId);
  const key = 'paquete-docente:' + owner;
  const savedAt = new Date().toISOString();
  const records = [{ key, data: paquete, savedAt }, ...Object.entries(paquete.clases || {}).map(([id, clase]) => ({
    key: 'clase:' + owner + ':' + id,
    data: { clase, contextos: {} },
    savedAt,
  }))];
  const assertOwner = () => {
    if (!canWrite() || offlineDataOwner() !== owner) throw new Error('Vuelve a desbloquear la información de este dispositivo.');
  };
  assertOwner();
  const rows = await Promise.all(records.map(async record => {
    const context = 'snapshot:' + record.key;
    const envelope = await sealOfflineData(record, context);
    const decoded = await openOfflineData(envelope, context);
    if (envelope.ownerId !== owner || JSON.stringify(decoded) !== JSON.stringify(record)) {
      throw new Error('No se pudo verificar la copia local.');
    }
    return { key: record.key, ...envelope };
  }));
  await transact(SNAPSHOTS, 'readwrite', store => {
    assertOwner();
    const tx = store.transaction;
    const queued = tx.objectStore(QUEUE).getAll();
    queued.onsuccess = () => {
      const hasCaptures = queued.result.some(item => String(item.ownerId) === owner);
      rows.forEach(row => {
        const previous = store.get(row.key);
        previous.onsuccess = () => {
          if (!canWrite() || offlineDataOwner() !== owner) {
            tx.abort();
            return;
          }
          // A server refresh must not overwrite a local class with queued changes.
          if (row.key !== key && hasCaptures && previous.result) return;
          store.put(row);
          const check = store.get(row.key);
          check.onsuccess = () => {
            if (!canWrite() || offlineDataOwner() !== owner || check.result?.ciphertext !== row.ciphertext) tx.abort();
          };
        };
      });
    };
  }, [QUEUE]);
  return { savedAt, data: paquete };
}

// A locked or unreadable queue is distinct from a readable empty queue.
export async function readOfflineQueue(ownerId) {
  const owner = String(ownerId);
  if (offlineDataOwner() !== owner) return null;
  const operations = await listOfflineOperations(owner);
  return offlineDataOwner() === owner ? operations : null;
}

export async function getOfflineSnapshot(key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(SNAPSHOTS).objectStore(SNAPSHOTS).get(key);
    request.onsuccess = () => decodeRecord(request.result, SNAPSHOTS).then(resolve, reject);
    request.onerror = () => reject(request.error);
  }).finally(() => db.close());
}

export async function listOfflineSnapshots(prefix) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(SNAPSHOTS).objectStore(SNAPSHOTS).getAll();
    request.onsuccess = () => Promise.all((request.result || []).filter(item => item.key.startsWith(prefix)).map(item => decodeRecord(item, SNAPSHOTS))).then(items => resolve(items.filter(Boolean)), reject);
    request.onerror = () => reject(request.error);
  }).finally(() => db.close());
}

export async function enqueueOfflineOperation(operation) {
  const item = { id: uuid(), createdAt: new Date().toISOString(), order: performance.timeOrigin + performance.now(), status: 'PENDING', attempts: 0, deviceId: getOfflineDeviceId(), ...operation };
  await updateOperation(item);
  notify();
  return item;
}

export async function listOfflineOperations(ownerId = null) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(QUEUE).objectStore(QUEUE).getAll();
    request.onsuccess = () => Promise.all((request.result || []).map(item => decodeRecord(item, QUEUE))).then(items => resolve(items.filter(Boolean)
      .filter(item => ownerId == null || String(item.ownerId) === String(ownerId))
      .sort((a, b) => (a.order || 0) - (b.order || 0) || a.createdAt.localeCompare(b.createdAt))), reject);
    request.onerror = () => reject(request.error);
  }).finally(() => db.close());
}

export function countPendingOfflineClasses(operations = []) {
  const keys = new Set();
  for (const item of operations) {
    const context = item.context || {};
    const data = item.data || {};
    const claseId = item.url?.match(/\/docencia\/clases\/([^/]+)/)?.[1];
    const cargaId = context.carga_id || data.carga_id;
    const fecha = context.fecha || data.fecha;
    keys.add(cargaId && fecha ? `${cargaId}:${fecha}` : claseId ? `clase:${claseId}` : `operacion:${item.id}`);
  }
  return keys.size;
}

async function updateOperation(item) {
  if (String(item.ownerId) !== offlineDataOwner()) throw new Error('La captura pertenece a otra cuenta.');
  const encrypted = await sealOfflineData(item, `operation:${item.id}`);
  await transact(QUEUE, 'readwrite', store => store.put({ id: item.id, ...encrypted }));
}

async function removeOperation(id) {
  await transact(QUEUE, 'readwrite', store => store.delete(id));
}

export async function retryOfflineOperation(id) {
  const operations = await listOfflineOperations();
  const item = operations.find(operation => operation.id === id);
  if (!item) return;
  await updateOperation({ ...item, status: 'PENDING', error: null, attempts: 0 });
  notify();
}

export async function discardOfflineOperation(id) {
  await removeOperation(id);
  notify();
}

export async function flushOfflineQueue(api, ownerId) {
  const token = sessionStorage.getItem('token');
  const sync = async () => {
    if (token !== sessionStorage.getItem('token')) return { synced: 0, conflicts: 0, pending: (await listOfflineOperations(ownerId)).length };
    return sendOfflineOperations(api, ownerId);
  };
  if (!navigator.locks || !navigator.onLine || !token || ownerId == null) return sync();
  // IndexedDB is shared by all tabs in this origin. Read the queue after acquiring the lock.
  return navigator.locks.request('siga-offline-sync:' + ownerId, sync);
}

async function sendOfflineOperations(api, ownerId) {
  if (!navigator.onLine || !sessionStorage.getItem('token') || ownerId == null) return { synced: 0, conflicts: 0, pending: (await listOfflineOperations(ownerId)).length };
  const operations = await listOfflineOperations(ownerId);
  let synced = 0;
  let conflicts = 0;
  for (const item of operations) {
    if (item.status === 'CONFLICT') { conflicts += 1; continue; }
    const deviceId = item.deviceId || getOfflineDeviceId();
    const headers = { 'X-SIGA-Offline-Operation': item.id, 'X-SIGA-Offline-Device': deviceId };
    try {
      if (item.kind === 'OFFLINE_CLASS') {
        const { data: clase } = await api.post(`/docencia/horario/${item.data.carga_id}/iniciar-offline`, { fecha: item.data.fecha, capturada_en: item.data.capturada_en }, { headers });
        if (clase.estado === 'CERRADA') {
          const porAlumno = new Map((clase.alumnos || []).map(alumno => [String(alumno.alumno_id), alumno]));
          const capturaAlumnos = item.data.alumnos || [];
          const asistenciaCoincide = capturaAlumnos.length === porAlumno.size && capturaAlumnos.every(alumno => {
            const servidor = porAlumno.get(String(alumno.alumno_id));
            return servidor && servidor.estado === alumno.estado && (servidor.observacion || null) === (alumno.observacion || null);
          });
          const bitacora = item.data.bitacora || {};
          const bitacoraServidor = clase.bitacora || {};
          const camposBitacoraCoinciden = ['tema_impartido', 'avance_planeacion', 'actividades_realizadas', 'tarea_asignada', 'tema_pendiente']
            .every(campo => bitacora[campo] == null || String(bitacora[campo] ?? '') === String(bitacoraServidor[campo] ?? ''));
          const incidencia = item.data.incidencia;
          const incidenciaEnServidor = Boolean(bitacoraServidor.incidencia_tipo || bitacoraServidor.incidencias);
          const incidenciaCoincide = incidencia
            ? (incidencia.tipo || null) === (bitacoraServidor.incidencia_tipo || null) && (incidencia.descripcion || null) === (bitacoraServidor.incidencias || null)
            : !incidenciaEnServidor;
          if (asistenciaCoincide && camposBitacoraCoinciden && incidenciaCoincide) {
            await removeOperation(item.id);
            synced += 1;
          } else {
            await updateOperation({ ...item, status: 'CONFLICT', attempts: item.attempts + 1, error: 'Ya existe una captura cerrada para esta clase y fecha con datos distintos. La copia de este dispositivo se conservó; revisa ambas antes de resolver.' });
            conflicts += 1;
          }
          continue;
        }
        const asistenciaPorAlumno = new Map((clase.alumnos || []).map(alumno => [String(alumno.alumno_id), alumno]));
        const capturaAlumnos = item.data.alumnos || [];
        if (capturaAlumnos.length !== asistenciaPorAlumno.size || capturaAlumnos.some(alumno => !asistenciaPorAlumno.has(String(alumno.alumno_id)))) {
          await updateOperation({ ...item, status: 'CONFLICT', attempts: item.attempts + 1, error: 'La lista de alumnos cambió desde que se descargó esta clase. La captura local se conservó para revisión.' });
          conflicts += 1;
          continue;
        }
        for (const alumno of capturaAlumnos) {
          const servidor = asistenciaPorAlumno.get(String(alumno.alumno_id));
          if (servidor && (servidor.estado !== alumno.estado || (servidor.observacion || null) !== (alumno.observacion || null))) {
            await api.patch(`/docencia/clases/${clase.id}/asistencia/${servidor.asistencia_id}`, { estado: alumno.estado, observacion: alumno.observacion || null }, { headers });
          }
        }
        if (item.data.incidencia?.tipo && item.data.incidencia?.descripcion) {
          await api.patch(`/docencia/clases/${clase.id}/incidencia`, item.data.incidencia, { headers });
        }
        await api.post(`/docencia/clases/${clase.id}/cerrar`, item.data.bitacora, { headers });
      } else {
        await api.request({ method: item.method, url: item.url, data: item.data, headers });
      }
      await removeOperation(item.id);
      synced += 1;
    } catch (error) {
      if (!error.response) break;
      const detail = String(error.response?.data?.detail || 'El servidor rechazó el registro.');
      const cierreYaAplicado = item.kind === 'CLOSE_CLASS' && error.response.status === 409 && detail.toLowerCase().includes('cerrad');
      if (cierreYaAplicado) {
        await updateOperation({ ...item, status: 'CONFLICT', attempts: item.attempts + 1, error: 'La asistencia de esta clase ya está cerrada en SIGA. Verifica en Historial de clases si la bitácora y el cierre coinciden; la copia local se conservó.' });
        conflicts += 1;
      } else if (error.response.status >= 400 && error.response.status < 500 && error.response.status !== 408 && error.response.status !== 429) {
        await updateOperation({ ...item, status: 'CONFLICT', attempts: item.attempts + 1, error: detail });
        conflicts += 1;
      } else break;
    }
  }
  const remaining = await listOfflineOperations(ownerId);
  notify();
  if (synced) window.dispatchEvent(new CustomEvent('siga:offline-synced', { detail: { synced } }));
  return { synced, conflicts, pending: remaining.filter(item => item.status === 'PENDING').length };
}

async function decodeRecord(record, storeName) {
  if (!record || offlineDataOwner() == null) return null;
  const context = storeName === SNAPSHOTS ? `snapshot:${record.key}` : `operation:${record.id}`;
  if (record.version === 2) return openOfflineData(record, context);
  const ownerId = storeName === QUEUE ? String(record.ownerId) : String(record.key).split(':')[1];
  if (ownerId !== offlineDataOwner()) return null;
  const encrypted = await sealOfflineData(record, context);
  const locator = storeName === SNAPSHOTS ? { key: record.key } : { id: record.id };
  await transact(storeName, 'readwrite', store => store.put({ ...locator, ...encrypted }));
  return record;
}

export async function migrateOfflineStorage() {
  if (typeof indexedDB === 'undefined') return; // Node tests without IndexedDB.
  const db = await openDb();
  try {
    for (const name of [SNAPSHOTS, QUEUE]) {
      const rows = await new Promise((resolve, reject) => {
        const req = db.transaction(name).objectStore(name).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
      for (const record of rows) if (record.version !== 2) await decodeRecord(record, name);
    }
  } finally { db.close(); }
}
