/**
 * Almacén persistente offline en IndexedDB (sin dependencias externas).
 * Guarda:
 *  - api_cache: respuestas GET cacheadas para consultar expedientes/camas sin red
 *  - outbox: cola FIFO de capturas (POST/PUT/DELETE) pendientes por subir al reconectar
 *  - meta: metadatos de sesión cacheada para evitar expulsión al refrescar sin internet
 */

export interface OutboxItem {
  id: string;
  method: string;
  path: string;
  body?: string;
  label: string;
  createdAt: number;
  attempts: number;
  lastError?: string;
}

const DB_NAME = 'hospital_expediente_offline_v1';
const DB_VERSION = 1;
const STORE_CACHE = 'api_cache';
const STORE_OUTBOX = 'outbox';
const STORE_META = 'meta';

const MANUAL_OFFLINE_KEY = 'hospital_manual_offline_v1';

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_CACHE)) {
          db.createObjectStore(STORE_CACHE, { keyPath: 'path' });
        }
        if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
          db.createObjectStore(STORE_OUTBOX, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

function idbReq<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// ============================================================
// Estado de modo offline manual y eventos globales
// ============================================================
let networkReachable = typeof navigator !== 'undefined' ? navigator.onLine : true;
let lastOfflineCaptureAt = 0;

export function markOfflineCaptureTimestamp(): void {
  lastOfflineCaptureAt = Date.now();
}

export function getLastOfflineCaptureTimestamp(): number {
  return lastOfflineCaptureAt;
}

export function getManualOfflineFlag(): boolean {
  try {
    return localStorage.getItem(MANUAL_OFFLINE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setManualOfflineFlag(val: boolean): void {
  try {
    if (val) localStorage.setItem(MANUAL_OFFLINE_KEY, '1');
    else localStorage.removeItem(MANUAL_OFFLINE_KEY);
  } catch {
    // ignore storage quota errors
  }
}

export function getNetworkReachable(): boolean {
  return networkReachable;
}

export function setNetworkReachable(val: boolean): void {
  networkReachable = val;
}

export function isEffectiveOffline(): boolean {
  if (getManualOfflineFlag()) return true;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  return !networkReachable;
}

export function emitOfflineEvent(name: string, detail?: any): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(name, { detail }));
  }
}

// ============================================================
// Caché persistente de respuestas GET
// ============================================================
export async function getPersistedGet<T = any>(path: string): Promise<T | null> {
  const db = await openDb();
  if (!db) return null;
  try {
    const tx = db.transaction(STORE_CACHE, 'readonly');
    const rec = await idbReq<{ path: string; data: T; updatedAt: number } | undefined>(
      tx.objectStore(STORE_CACHE).get(path)
    );
    return rec ? rec.data : null;
  } catch {
    return null;
  }
}

export async function setPersistedGet(path: string, data: any): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_CACHE, 'readwrite');
    tx.objectStore(STORE_CACHE).put({ path, data, updatedAt: Date.now() });
  } catch {
    // ignore
  }
}

// ============================================================
// Cola FIFO de operaciones pendientes (Outbox)
// ============================================================
export async function enqueueOutbox(
  entry: Omit<OutboxItem, 'id' | 'createdAt' | 'attempts'>
): Promise<OutboxItem> {
  const item: OutboxItem = {
    ...entry,
    id: `off-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    createdAt: Date.now(),
    attempts: 0,
  };
  const db = await openDb();
  if (db) {
    try {
      const tx = db.transaction(STORE_OUTBOX, 'readwrite');
      await idbReq(tx.objectStore(STORE_OUTBOX).put(item));
    } catch {
      // ignore
    }
  }
  return item;
}

export async function listOutbox(): Promise<OutboxItem[]> {
  const db = await openDb();
  if (!db) return [];
  try {
    const tx = db.transaction(STORE_OUTBOX, 'readonly');
    const items = await idbReq<OutboxItem[]>(tx.objectStore(STORE_OUTBOX).getAll());
    return (items || []).sort((a, b) => a.createdAt - b.createdAt);
  } catch {
    return [];
  }
}

export async function removeOutbox(id: string): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_OUTBOX, 'readwrite');
    await idbReq(tx.objectStore(STORE_OUTBOX).delete(id));
  } catch {
    // ignore
  }
}

export async function updateOutboxItem(item: OutboxItem): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_OUTBOX, 'readwrite');
    await idbReq(tx.objectStore(STORE_OUTBOX).put(item));
  } catch {
    // ignore
  }
}

// ============================================================
// Sesión cacheada (para sobrevivir recargas sin red) + limpieza LGPDPPSO
// ============================================================
export async function saveCachedUser(user: any): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_META, 'readwrite');
    await idbReq(tx.objectStore(STORE_META).put({ key: 'auth_user', value: user, updatedAt: Date.now() }));
  } catch {
    // ignore
  }
}

export async function getCachedUser(): Promise<any | null> {
  const db = await openDb();
  if (!db) return null;
  try {
    const tx = db.transaction(STORE_META, 'readonly');
    const rec = await idbReq<{ key: string; value: any; updatedAt: number } | undefined>(
      tx.objectStore(STORE_META).get('auth_user')
    );
    if (!rec?.value) return null;
    // Caduca a las 12 horas por seguridad hospitalaria
    if (Date.now() - rec.updatedAt > 12 * 60 * 60 * 1000) return null;
    return rec.value;
  } catch {
    return null;
  }
}

export async function clearOfflineStorage(keepOutbox = false): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    const stores = keepOutbox ? [STORE_CACHE, STORE_META] : [STORE_CACHE, STORE_OUTBOX, STORE_META];
    const tx = db.transaction(stores, 'readwrite');
    for (const s of stores) {
      tx.objectStore(s).clear();
    }
  } catch {
    // ignore
  }
}

// ============================================================
// Etiquetas clínicas legibles para notificaciones de cola offline
// ============================================================
export function describirOperacionClinica(method: string, path: string): string {
  const p = path.toLowerCase();
  const m = method.toUpperCase();
  if (p.includes('/evolucion')) return m === 'DELETE' ? 'Eliminación de nota de evolución' : 'Nota de evolución';
  if (p.includes('/notas-urgencias')) return m === 'DELETE' ? 'Eliminación de nota de urgencias' : 'Nota de urgencias';
  if (p.includes('/estudios')) return 'Solicitud de estudio';
  if (p.includes('/aviso-privacidad')) return 'Aviso de privacidad';
  if (p.includes('/anticoncepcion-quirurgica')) return 'Autorización de anticoncepción quirúrgica (OTB)';
  if (p.includes('/consentimiento-anticonceptivo')) return 'Consentimiento para método anticonceptivo';
  if (p.includes('/consentimientos')) return 'Carta de consentimiento informado';
  if (p.includes('/hoja-frontal')) return 'Hoja frontal';
  if (p.includes('/historia-clinica')) return 'Historia clínica general';
  if (p.includes('/hc-pediatrica')) return 'Historia clínica pediátrica';
  if (p.includes('/nota-egreso')) return 'Nota de egreso';
  if (p.includes('/sinba-14')) return 'Hoja de hospitalización SINBA-14';
  if (p.includes('/sinba-16')) return 'Hoja diaria de urgencias SINBA-16';
  if (p.includes('/indicaciones')) return 'Indicaciones médicas';
  if (p.includes('/partograma')) return 'Registro de partograma';
  if (p.includes('/laboratorio-oficial')) return 'Solicitud de laboratorio';
  if (p.includes('/gabinete-oficial')) return 'Solicitud de gabinete';
  if (p.includes('/interconsultas')) return 'Interconsulta médica';
  if (p.includes('/traslado')) return 'Traslado de área';
  if (p.includes('/camas/') && p.includes('/asignar')) return 'Asignación de cama';
  if (p.includes('/camas/') && p.includes('/liberar')) return 'Liberación de cama';
  if (p.includes('/nota-ingreso')) return 'Nota de ingreso';
  if (p.includes('/internamiento')) return 'Orden de internamiento';
  if (p.includes('/atencion-parto')) return 'Atención de parto';
  if (p.includes('/referencia')) return 'Nota de referencia';
  if (p === '/pacientes' && m === 'POST') return 'Registro de nuevo paciente';
  if (/^\/pacientes\/\d+$/.test(p) && m === 'PUT') return 'Actualización de datos del paciente';
  return 'Registro clínico';
}
