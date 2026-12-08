import {
  OutboxItem,
  describirOperacionClinica,
  emitOfflineEvent,
  enqueueOutbox,
  getPersistedGet,
  isEffectiveOffline,
  markOfflineCaptureTimestamp,
  setNetworkReachable,
  setPersistedGet,
} from '../utils/offlineStore';

const API_BASE = import.meta.env.VITE_API_URL
  ? `${(import.meta.env.VITE_API_URL as string).replace(/\/+$/, '')}/api`
  : '/api';

const GET_CACHE_TTL_MS = 15_000;
const getCache = new Map<string, { data: any; expiresAt: number }>();
const inflightGets = new Map<string, Promise<any>>();
let apiCacheVersion = 0;

export function getApiCacheVersion(): number {
  return apiCacheVersion;
}

function isCacheableGet(path: string): boolean {
  if (path.startsWith('/auth/')) return false;
  if (path.startsWith('/notificaciones')) return false;
  if (path.startsWith('/auditoria')) return false;
  return true;
}

function isQueueableMutation(method: string, path: string): boolean {
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return false;
  if (path.startsWith('/auth/')) return false;
  if (path.startsWith('/notificaciones')) return false;
  if (path.startsWith('/configuracion')) return false;
  if (path.includes('/catalogo/personal-medico')) return false;
  // El alta de un paciente nuevo requiere secuencia oficial única de expediente en el servidor
  if (path === '/pacientes' && method === 'POST') return false;
  if (/^\/pacientes\/\d+\/encuentros$/.test(path) && method === 'POST') return false;
  return true;
}

function isNetworkFailure(err: any): boolean {
  if (!err) return false;
  if (err.name === 'AbortError') return true;
  if (err instanceof TypeError) return true;
  const msg = String(err.message || '').toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('load failed') ||
    msg.includes('network request failed')
  );
}

export function invalidateApiCache(prefix?: string): void {
  apiCacheVersion++;
  if (!prefix) {
    getCache.clear();
    return;
  }
  for (const key of getCache.keys()) {
    if (key.startsWith(prefix)) getCache.delete(key);
  }
}

export function peekApiCache<T = any>(path: string): T | null {
  const entry = getCache.get(path);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    getCache.delete(path);
    return null;
  }
  return entry.data as T;
}

async function queueOfflineMutation<T>(
  method: string,
  path: string,
  bodyStr?: string
): Promise<T> {
  const label = describirOperacionClinica(method, path);
  const item = await enqueueOutbox({
    method,
    path,
    body: bodyStr,
    label,
  });

  let parsedBody: any = {};
  if (bodyStr) {
    try {
      parsedBody = JSON.parse(bodyStr);
    } catch {
      parsedBody = {};
    }
  }

  const tempId = -Date.now();

  // Si es guardado de formulario único o lista, actualizar el respaldo GET local para verlo al reabrir offline
  if (method === 'POST' || method === 'PUT') {
    const existingGet = await getPersistedGet<any>(path);
    if (existingGet && existingGet.success) {
      if (Array.isArray(existingGet.data)) {
        const mergedItem = {
          id_nota_evolucion: tempId,
          id_nota: tempId,
          id_estudio: tempId,
          id_interconsulta: tempId,
          id_consentimiento: tempId,
          ...parsedBody,
          _offlineId: item.id,
          _pendingSync: true,
          created_at: new Date().toISOString(),
        };
        const updatedList = [mergedItem, ...existingGet.data];
        await setPersistedGet(path, { ...existingGet, data: updatedList });
        getCache.set(path, {
          data: { ...existingGet, data: updatedList },
          expiresAt: Date.now() + GET_CACHE_TTL_MS,
        });
      } else {
        const mergedObj = { ...(existingGet.data || {}), ...parsedBody, _pendingSync: true };
        await setPersistedGet(path, { ...existingGet, data: mergedObj });
        getCache.set(path, {
          data: { ...existingGet, data: mergedObj },
          expiresAt: Date.now() + GET_CACHE_TTL_MS,
        });
      }
    }
  }

  markOfflineCaptureTimestamp();
  emitOfflineEvent('offline:queued', { item });

  return {
    success: true,
    offlineQueued: true,
    message: `Guardado en modo offline (${label}). Se subirá automáticamente al restablecerse el internet.`,
    data: {
      id_nota_evolucion: tempId,
      id_nota: tempId,
      id_estudio: tempId,
      id_interconsulta: tempId,
      id_consentimiento: tempId,
      ...parsedBody,
      _offlineId: item.id,
      _pendingSync: true,
      created_at: new Date().toISOString(),
    },
  } as T;
}

export async function replayOutboxRequest(item: OutboxItem): Promise<{ ok: boolean; status: number; error?: string }> {
  const res = await fetch(`${API_BASE}${item.path}`, {
    method: item.method,
    headers: {
      'Content-Type': 'application/json',
      'X-Client-Request-Id': item.id,
    },
    credentials: 'include',
    body: item.body,
  });

  if (res.ok) {
    invalidateApiCache();
    return { ok: true, status: res.status };
  }

  let message = `Error ${res.status}`;
  try {
    const errData = await res.json();
    message = errData.error || errData.message || message;
  } catch {
    // non-json
  }
  return { ok: false, status: res.status, error: message };
}

export async function pingServerHealth(timeoutMs = 3500): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}/health?t=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
      signal: ctrl.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function request<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const canCache = method === 'GET' && isCacheableGet(path);
  const bodyStr = typeof options.body === 'string' ? options.body : undefined;

  // 1. Manejo inmediato cuando estamos en modo offline (automático o manual)
  if (isEffectiveOffline()) {
    if (canCache) {
      const mem = peekApiCache<T>(path);
      if (mem !== null) return mem;
      const persisted = await getPersistedGet<T>(path);
      if (persisted !== null) return persisted;
      throw new Error('Sin conexión a internet: esta vista aún no está almacenada localmente.');
    }

    if (isQueueableMutation(method, path)) {
      invalidateApiCache();
      return queueOfflineMutation<T>(method, path, bodyStr);
    }

    if (path === '/pacientes' && method === 'POST') {
      throw new Error(
        'El registro de un paciente nuevo requiere conexión para asignar número de expediente oficial. Los pacientes ya registrados sí pueden capturarse en modo offline.'
      );
    }

    throw new Error('Esta acción requiere conexión activa a internet.');
  }

  if (canCache) {
    const cached = peekApiCache<T>(path);
    if (cached !== null) {
      return cached;
    }
    const inflight = inflightGets.get(path);
    if (inflight) {
      return inflight as Promise<T>;
    }
  } else if (method !== 'GET') {
    // Toda escritura invalida el caché de lectura para evitar contadores o vistas desactualizadas
    invalidateApiCache();
  }

  const exec = (async () => {
    try {
      const res = await fetch(`${API_BASE}${path}`, {
        headers: {
          'Content-Type': 'application/json',
          ...options.headers,
        },
        credentials: 'include',
        ...options,
      });

      setNetworkReachable(true);

      if (res.status === 401 && path !== '/auth/login') {
        invalidateApiCache();
        let message = 'Sesión expirada o no autenticado';
        try {
          const errorData = await res.json();
          message = errorData.error || errorData.message || message;
        } catch {
          // non-json
        }
        const err: any = new Error(message);
        err.status = 401;
        if (window.location.pathname !== '/login') {
          window.location.href = '/login';
        }
        throw err;
      }

      if (!res.ok) {
        let message = `Error ${res.status}`;
        try {
          const errorData = await res.json();
          message = errorData.error || errorData.message || message;
        } catch {
          // Response was not JSON
        }
        const err: any = new Error(message);
        err.status = res.status;
        throw err;
      }

      if (res.status === 204) return {} as T;

      const data = await res.json();
      if (canCache) {
        getCache.set(path, { data, expiresAt: Date.now() + GET_CACHE_TTL_MS });
        setPersistedGet(path, data);
      }
      return data as T;
    } catch (err: any) {
      if (isNetworkFailure(err)) {
        err.isNetworkError = true;
        setNetworkReachable(false);
        emitOfflineEvent('offline:network-lost');

        if (canCache) {
          const persisted = await getPersistedGet<T>(path);
          if (persisted !== null) return persisted;
        }

        if (isQueueableMutation(method, path)) {
          return queueOfflineMutation<T>(method, path, bodyStr);
        }
      }
      throw err;
    }
  })();

  if (canCache) {
    inflightGets.set(path, exec);
    try {
      return await exec;
    } finally {
      inflightGets.delete(path);
    }
  }

  return exec;
}

// ============================================================
// Auth
// ============================================================
export const auth = {
  login: (username: string, password: string) =>
    request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  logout: () => request('/auth/logout', { method: 'POST' }),

  me: () => request('/auth/me'),

  actualizarCredenciales: (data: {
    username?: string;
    password_actual: string;
    nueva_password?: string;
  }) =>
    request('/auth/mis-credenciales', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  cambiarPasswordObligatorio: (data: {
    nueva_password: string;
    confirmar_password?: string;
  }) =>
    request('/auth/cambiar-password-obligatorio', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
};

// ============================================================
// Pacientes
// ============================================================
export const pacientes = {
  list: (params?: { buscar?: string; expediente?: string; curp?: string }) => {
    const query = new URLSearchParams();
    if (params?.buscar) query.set('buscar', params.buscar);
    if (params?.expediente) query.set('expediente', params.expediente);
    if (params?.curp) query.set('curp', params.curp);
    return request(`/pacientes?${query.toString()}`);
  },

  get: (id: number) => request(`/pacientes/${id}`),

  create: (data: any) =>
    request('/pacientes', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: number, data: any) =>
    request(`/pacientes/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  remove: (id: number) =>
    request(`/pacientes/${id}`, { method: 'DELETE' }),

  // Encuentros
  getEncuentros: (pacienteId: number) =>
    request(`/pacientes/${pacienteId}/encuentros`),

  crearEncuentro: (pacienteId: number, data: any) =>
    request(`/pacientes/${pacienteId}/encuentros`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // Catálogo Personal Médico
  getPersonalMedico: (area?: string) =>
    request(area ? `/pacientes/catalogo/personal-medico?area=${encodeURIComponent(area)}` : '/pacientes/catalogo/personal-medico'),
  getCamas: (params?: { area?: string; tipo?: string; estado?: string }) => {
    const q = new URLSearchParams();
    if (params?.area) q.set('area', params.area);
    if (params?.tipo) q.set('tipo', params.tipo);
    if (params?.estado) q.set('estado', params.estado);
    const qs = q.toString();
    return request(`/pacientes/camas${qs ? `?${qs}` : ''}`);
  },
  asignarCama: (idCama: number, idEncuentro: number, options?: { actualizar_area?: boolean }) =>
    request<{ success: boolean; message?: string; data?: any; error?: string }>(`/pacientes/camas/${idCama}/asignar`, {
      method: 'POST',
      body: JSON.stringify({ id_encuentro: idEncuentro, ...(options || {}) }),
    }),
  liberarCama: (idCama: number) =>
    request<{ success: boolean; message?: string; error?: string }>(`/pacientes/camas/${idCama}/liberar`, {
      method: 'POST',
    }),
  crearPersonalMedico: (data: any) =>
    request('/pacientes/catalogo/personal-medico', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  actualizarPersonalMedico: (id: number, data: any) =>
    request(`/pacientes/catalogo/personal-medico/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  desactivarPersonalMedico: (id: number) =>
    request(`/pacientes/catalogo/personal-medico/${id}`, {
      method: 'DELETE',
    }),
  eliminarPersonalMedico: (id: number) =>
    request(`/pacientes/catalogo/personal-medico/${id}`, {
      method: 'DELETE',
    }),
  restablecerPasswordPersonal: (id: number, payload?: { nueva_password?: string }) =>
    request<{
      success: boolean;
      message?: string;
      username?: string;
      nombreCompleto?: string;
      password_temporal?: string;
      debe_cambiar_password?: boolean;
      error?: string;
    }>(`/pacientes/catalogo/personal-medico/${id}/restablecer-password`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),

  // Estadísticas y recientes para el Dashboard
  getEstadisticasDashboard: () => request<{
    success: boolean;
    data: {
      metricas: {
        total_pacientes: number;
        total_activos: number;
        urgencias_activas: number;
        hosp_activas: number;
        toco_activas: number;
        admision_activas?: number;
      };
      pacientes_activos: any[];
      recientes: any[];
    };
  }>('/pacientes/dashboard/estadisticas'),

  // Pacientes catalogados por área clínica específica o censo total
  getPorArea: (areaId: string, buscar?: string) => {
    const query = new URLSearchParams();
    if (buscar) query.set('buscar', buscar);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<{
      success: boolean;
      data: {
        area_consultada: string;
        conteos: {
          todas: number;
          urgencias: number;
          hospitalizacion: number;
          tococirugia: number;
          admision: number;
          consulta_externa: number;
          pediatria: number;
        };
        total: number;
        pacientes: any[];
      };
    }>(`/pacientes/area/${areaId}${qs}`);
  },
};

// ============================================================
// Encuentro
// ============================================================
export const encuentro = {
  get: (id: number) => request(`/pacientes/encuentros/${id}`),
  getResumenDocumentos: (id: number) => request(`/pacientes/encuentros/${id}/resumen-documentos`),
  update: (id: number, data: any) =>
    request(`/pacientes/encuentros/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  getAreasHospitalarias: () => request('/pacientes/catalogo/areas-hospitalarias'),
  trasladar: (id: number, data: any) =>
    request(`/pacientes/encuentros/${id}/traslado`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  getTraslados: (id: number) => request(`/pacientes/encuentros/${id}/traslados`),
};

// ============================================================
// Historia Clínica
// ============================================================
export const historiaClinica = {
  get: (encuentroId: number) =>
    request(`/pacientes/encuentros/${encuentroId}/historia-clinica`),

  create: (encuentroId: number, data: any) =>
    request(`/pacientes/encuentros/${encuentroId}/historia-clinica`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (encuentroId: number, data: any) =>
    request(`/pacientes/encuentros/${encuentroId}/historia-clinica`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  remove: (encuentroId: number) =>
    request(`/pacientes/encuentros/${encuentroId}/historia-clinica`, {
      method: 'DELETE',
    }),
};

// ============================================================
// Notas de Urgencias
// ============================================================
export const notasUrgencias = {
  list: (encuentroId: number) =>
    request(`/pacientes/encuentros/${encuentroId}/notas-urgencias`),

  create: (encuentroId: number, data: any) =>
    request(`/pacientes/encuentros/${encuentroId}/notas-urgencias`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (notaId: number, data: any) =>
    request(`/pacientes/notas-urgencias/${notaId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  remove: (notaId: number) =>
    request(`/pacientes/notas-urgencias/${notaId}`, {
      method: 'DELETE',
    }),
};

// ============================================================
// Nota de Ingreso
// ============================================================
export const notaIngreso = {
  get: (encuentroId: number) =>
    request(`/pacientes/encuentros/${encuentroId}/nota-ingreso`),

  create: (encuentroId: number, data: any) =>
    request(`/pacientes/encuentros/${encuentroId}/nota-ingreso`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  remove: (encuentroId: number) =>
    request(`/pacientes/encuentros/${encuentroId}/nota-ingreso`, {
      method: 'DELETE',
    }),
};

// ============================================================
// Estudios
// ============================================================
export const estudios = {
  list: (encuentroId: number) =>
    request(`/pacientes/encuentros/${encuentroId}/estudios`),

  create: (encuentroId: number, data: any) =>
    request(`/pacientes/encuentros/${encuentroId}/estudios`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateResultado: (estudioId: number, resultados: string) =>
    request(`/pacientes/estudios/${estudioId}`, {
      method: 'PUT',
      body: JSON.stringify({ resultados }),
    }),
};

// ============================================================
// Internamiento
// ============================================================
export const internamiento = {
  get: (encuentroId: number) =>
    request(`/pacientes/encuentros/${encuentroId}/internamiento`),
  create: (encuentroId: number, data: any) =>
    request(`/pacientes/encuentros/${encuentroId}/internamiento`, {
      method: 'POST', body: JSON.stringify(data),
    }),
  update: (encuentroId: number, data: any) =>
    request(`/pacientes/encuentros/${encuentroId}/internamiento`, {
      method: 'PUT', body: JSON.stringify(data),
    }),
  remove: (encuentroId: number) =>
    request(`/pacientes/encuentros/${encuentroId}/internamiento`, {
      method: 'DELETE',
    }),
};

// ============================================================
// Indicaciones Médicas
// ============================================================
export const indicaciones = {
  list: (encuentroId: number) =>
    request(`/pacientes/encuentros/${encuentroId}/indicaciones`),
  create: (encuentroId: number, data: any) =>
    request(`/pacientes/encuentros/${encuentroId}/indicaciones`, {
      method: 'POST', body: JSON.stringify(data),
    }),
  update: (id: number, data: any) =>
    request(`/pacientes/indicaciones/${id}`, {
      method: 'PUT', body: JSON.stringify(data),
    }),
  remove: (id: number) =>
    request(`/pacientes/indicaciones/${id}`, { method: 'DELETE' }),
};

// ============================================================
// Partograma
// ============================================================
export const partograma = {
  list: (encuentroId: number) =>
    request(`/pacientes/encuentros/${encuentroId}/partograma`),
  create: (encuentroId: number, data: any) =>
    request(`/pacientes/encuentros/${encuentroId}/partograma`, {
      method: 'POST', body: JSON.stringify(data),
    }),
  update: (id: number, data: any) =>
    request(`/pacientes/partograma/${id}`, {
      method: 'PUT', body: JSON.stringify(data),
    }),
  remove: (id: number) =>
    request(`/pacientes/partograma/${id}`, { method: 'DELETE' }),
  getIngreso: (encuentroId: number) =>
    request(`/pacientes/encuentros/${encuentroId}/partograma/ingreso`),
  saveIngreso: (encuentroId: number, data: any) =>
    request(`/pacientes/encuentros/${encuentroId}/partograma/ingreso`, {
      method: 'POST', body: JSON.stringify(data),
    }),
};

// ============================================================
// Consentimiento Informado (Formato Oficial 208C0101100000L-393-25)
// ============================================================
export const consentimientos = {
  list: (encuentroId: number) =>
    request(`/pacientes/encuentros/${encuentroId}/consentimientos-oficiales`),
  create: (encuentroId: number, data: any) =>
    request(`/pacientes/encuentros/${encuentroId}/consentimientos-oficiales`, {
      method: 'POST', body: JSON.stringify(data),
    }),
  update: (encuentroId: number, id: number, data: any) =>
    request(`/pacientes/encuentros/${encuentroId}/consentimientos-oficiales/${id}`, {
      method: 'PUT', body: JSON.stringify(data),
    }),
  remove: (encuentroId: number, id: number) =>
    request(`/pacientes/encuentros/${encuentroId}/consentimientos-oficiales/${id}`, { method: 'DELETE' }),
};

// ============================================================
// Evolución Diaria
// ============================================================
export const evolucion = {
  list: (encuentroId: number) =>
    request(`/pacientes/encuentros/${encuentroId}/evolucion`),
  create: (encuentroId: number, data: any) =>
    request(`/pacientes/encuentros/${encuentroId}/evolucion`, {
      method: 'POST', body: JSON.stringify(data),
    }),
  update: (id: number, data: any) =>
    request(`/pacientes/evolucion/${id}`, {
      method: 'PUT', body: JSON.stringify(data),
    }),
  remove: (id: number) =>
    request(`/pacientes/evolucion/${id}`, { method: 'DELETE' }),
};

// ============================================================
// Interconsultas
// ============================================================
export const interconsultas = {
  list: (encuentroId: number) =>
    request(`/pacientes/encuentros/${encuentroId}/interconsultas`),
  create: (encuentroId: number, data: any) =>
    request(`/pacientes/encuentros/${encuentroId}/interconsultas`, {
      method: 'POST', body: JSON.stringify(data),
    }),
  update: (id: number, data: any) =>
    request(`/pacientes/interconsultas/${id}`, {
      method: 'PUT', body: JSON.stringify(data),
    }),
  remove: (id: number) =>
    request(`/pacientes/interconsultas/${id}`, { method: 'DELETE' }),
};

// ============================================================
// Referencia
// ============================================================
export const referencia = {
  get: (encuentroId: number) =>
    request(`/pacientes/encuentros/${encuentroId}/referencia`),
  create: (encuentroId: number, data: any) =>
    request(`/pacientes/encuentros/${encuentroId}/referencia`, {
      method: 'POST', body: JSON.stringify(data),
    }),
  update: (encuentroId: number, data: any) =>
    request(`/pacientes/encuentros/${encuentroId}/referencia`, {
      method: 'PUT', body: JSON.stringify(data),
    }),
  remove: (encuentroId: number) =>
    request(`/pacientes/encuentros/${encuentroId}/referencia`, {
      method: 'DELETE',
    }),
};

// ============================================================
// Atención de Parto
// ============================================================
export const atencionParto = {
  get: (encuentroId: number) =>
    request(`/pacientes/encuentros/${encuentroId}/atencion-parto`),
  create: (encuentroId: number, data: any) =>
    request(`/pacientes/encuentros/${encuentroId}/atencion-parto`, {
      method: 'POST', body: JSON.stringify(data),
    }),
  update: (encuentroId: number, data: any) =>
    request(`/pacientes/encuentros/${encuentroId}/atencion-parto`, {
      method: 'PUT', body: JSON.stringify(data),
    }),
  remove: (encuentroId: number) =>
    request(`/pacientes/encuentros/${encuentroId}/atencion-parto`, {
      method: 'DELETE',
    }),
};

// ============================================================
// HC Pediátrica
// ============================================================
export const hcPediatrica = {
  get: (encuentroId: number) =>
    request(`/pacientes/encuentros/${encuentroId}/hc-pediatrica`),
};

// ============================================================
// Catálogos
// ============================================================
export const catalogos = {
  cie10: (query: string) => request(`/catalogos/cie10?q=${encodeURIComponent(query)}`),
  camas: (params?: { area?: string; tipo?: string; estado?: string }) => pacientes.getCamas(params),
  salas: () => request('/catalogos/salas'),
};

// ============================================================
// Nota de Egreso
// ============================================================
export const notaEgreso = {
  get: (encuentroId: number) => request(`/pacientes/encuentros/${encuentroId}/nota-egreso`),
  create: (encuentroId: number, data: any) => request(`/pacientes/encuentros/${encuentroId}/nota-egreso`, { method: 'POST', body: JSON.stringify(data) }),
  update: (encuentroId: number, data: any) => request(`/pacientes/encuentros/${encuentroId}/nota-egreso`, { method: 'PUT', body: JSON.stringify(data) }),
  remove: (encuentroId: number) => request(`/pacientes/encuentros/${encuentroId}/nota-egreso`, { method: 'DELETE' }),
};

// ============================================================
// Alergias
// ============================================================
export const alergias = {
  list: (pacienteId: number) => request(`/pacientes/${pacienteId}/alergias`),
  create: (pacienteId: number, data: any) => request(`/pacientes/${pacienteId}/alergias`, { method: 'POST', body: JSON.stringify(data) }),
  delete: (alergiaId: number) => request(`/pacientes/alergias/${alergiaId}`, { method: 'DELETE' }),
};

// ============================================================
// Documentos Oficiales (NOM-004-SSA3 / SINBA)
// ============================================================
export const avisoPrivacidad = {
  get: (encuentroId: number) => request(`/pacientes/encuentros/${encuentroId}/aviso-privacidad`),
  create: (encuentroId: number, data: any) => request(`/pacientes/encuentros/${encuentroId}/aviso-privacidad`, { method: 'POST', body: JSON.stringify(data) }),
  remove: (encuentroId: number) => request(`/pacientes/encuentros/${encuentroId}/aviso-privacidad`, { method: 'DELETE' }),
};

export const anticoncepcionQuirurgica = {
  get: (encuentroId: number) => request(`/pacientes/encuentros/${encuentroId}/anticoncepcion-quirurgica`),
  create: (encuentroId: number, data: any) => request(`/pacientes/encuentros/${encuentroId}/anticoncepcion-quirurgica`, { method: 'POST', body: JSON.stringify(data) }),
  remove: (encuentroId: number) => request(`/pacientes/encuentros/${encuentroId}/anticoncepcion-quirurgica`, { method: 'DELETE' }),
};

export const consentimientoAnticonceptivo = {
  get: (encuentroId: number) => request(`/pacientes/encuentros/${encuentroId}/consentimiento-anticonceptivo`),
  create: (encuentroId: number, data: any) => request(`/pacientes/encuentros/${encuentroId}/consentimiento-anticonceptivo`, { method: 'POST', body: JSON.stringify(data) }),
  remove: (encuentroId: number) => request(`/pacientes/encuentros/${encuentroId}/consentimiento-anticonceptivo`, { method: 'DELETE' }),
};

export const hojaFrontal = {
  get: (encuentroId: number) => request(`/pacientes/encuentros/${encuentroId}/hoja-frontal`),
  create: (encuentroId: number, data: any) => request(`/pacientes/encuentros/${encuentroId}/hoja-frontal`, { method: 'POST', body: JSON.stringify(data) }),
  remove: (encuentroId: number) => request(`/pacientes/encuentros/${encuentroId}/hoja-frontal`, { method: 'DELETE' }),
};

export const hcPediatricaOficial = {
  get: (encuentroId: number) => request(`/pacientes/encuentros/${encuentroId}/hc-pediatrica-oficial`),
  create: (encuentroId: number, data: any) => request(`/pacientes/encuentros/${encuentroId}/hc-pediatrica-oficial`, { method: 'POST', body: JSON.stringify(data) }),
  remove: (encuentroId: number) => request(`/pacientes/encuentros/${encuentroId}/hc-pediatrica-oficial`, { method: 'DELETE' }),
};

export const gabineteOficial = {
  list: (encuentroId: number) => request(`/pacientes/encuentros/${encuentroId}/gabinete-oficial`),
  create: (encuentroId: number, data: any) => request(`/pacientes/encuentros/${encuentroId}/gabinete-oficial`, { method: 'POST', body: JSON.stringify(data) }),
  remove: (encuentroId: number) => request(`/pacientes/encuentros/${encuentroId}/gabinete-oficial`, { method: 'DELETE' }),
};

export const laboratorioOficial = {
  list: (encuentroId: number) => request(`/pacientes/encuentros/${encuentroId}/laboratorio-oficial`),
  create: (encuentroId: number, data: any) => request(`/pacientes/encuentros/${encuentroId}/laboratorio-oficial`, { method: 'POST', body: JSON.stringify(data) }),
  remove: (encuentroId: number) => request(`/pacientes/encuentros/${encuentroId}/laboratorio-oficial`, { method: 'DELETE' }),
};

export const sinba14 = {
  get: (encuentroId: number) => request(`/pacientes/encuentros/${encuentroId}/sinba-14`),
  create: (encuentroId: number, data: any) => request(`/pacientes/encuentros/${encuentroId}/sinba-14`, { method: 'POST', body: JSON.stringify(data) }),
  remove: (encuentroId: number) => request(`/pacientes/encuentros/${encuentroId}/sinba-14`, { method: 'DELETE' }),
};

export const sinba16 = {
  get: (encuentroId: number) => request(`/pacientes/encuentros/${encuentroId}/sinba-16`),
  create: (encuentroId: number, data: any) => request(`/pacientes/encuentros/${encuentroId}/sinba-16`, { method: 'POST', body: JSON.stringify(data) }),
  remove: (encuentroId: number) => request(`/pacientes/encuentros/${encuentroId}/sinba-16`, { method: 'DELETE' }),
};

export const hojaIndicaciones = {
  get: (encuentroId: number) => request(`/pacientes/encuentros/${encuentroId}/hoja-indicaciones`),
  save: (encuentroId: number, data: any) => request(`/pacientes/encuentros/${encuentroId}/hoja-indicaciones`, { method: 'POST', body: JSON.stringify(data) }),
  createOrden: (encuentroId: number, data: any) => request(`/pacientes/encuentros/${encuentroId}/indicaciones-orden`, { method: 'POST', body: JSON.stringify(data) }),
  updateOrden: (encuentroId: number, idOrden: number, data: any) => request(`/pacientes/encuentros/${encuentroId}/indicaciones-orden/${idOrden}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteOrden: (encuentroId: number, idOrden: number) => request(`/pacientes/encuentros/${encuentroId}/indicaciones-orden/${idOrden}`, { method: 'DELETE' }),
};

export const indicacionesOrden = {
  create: (encuentroId: number, data: any) => request(`/pacientes/encuentros/${encuentroId}/indicaciones-orden`, { method: 'POST', body: JSON.stringify(data) }),
};


export function getPdfUrl(encuentroId: number, tipo: string): string {
  return `/api/pacientes/encuentros/${encuentroId}/pdf/${tipo}`;
}

export function openOfficialPdf(encuentroId: number, tipo: string): void {
  if (isEffectiveOffline()) {
    emitOfflineEvent('offline:pdf-blocked', { tipo });
    return;
  }
  window.open(getPdfUrl(encuentroId, tipo), '_blank');
}

export interface LogoConfigPayload {
  tipo_encabezado?: 'banner' | 'logos_individuales';
  usar_predeterminado?: boolean;
  banner_base64?: string;
  logo_izquierdo_base64?: string;
  logo_derecho_base64?: string;
  logo_central_base64?: string;
  logo_central2_base64?: string;
  eliminar_logo_izquierdo?: boolean;
  eliminar_logo_derecho?: boolean;
  eliminar_logo_central?: boolean;
  eliminar_logo_central2?: boolean;
  distribucion_logos?: 'auto' | 'esquinas_y_centro' | 'todos_al_centro';
  texto_linea1?: string;
  texto_linea2?: string;
  texto_linea3?: string;
  banner_altura?: number;
  banner_modo_ajuste?: 'fit' | 'stretch';
}

export const configuracionApi = {
  getLogoConfig: () => request<{ success: boolean; data: any }>('/configuracion/logo'),
  updateLogoConfig: (data: LogoConfigPayload) =>
    request<{ success: boolean; message: string; data: any }>('/configuracion/logo', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  resetLogoConfig: () =>
    request<{ success: boolean; message: string; data: any }>('/configuracion/logo/reset', {
      method: 'POST',
    }),
  getPreviewPdfUrl: () => `/api/configuracion/logo/preview-pdf?t=${Date.now()}`,
};

export const notificacionesApi = {
  getNotificaciones: () =>
    request<{
      success: boolean;
      data: any[];
      no_leidas: number;
      no_leidas_generales?: number;
      pendientes_solicitudes?: number;
      badge_count?: number;
    }>('/notificaciones'),
  marcarLeida: (id: number) =>
    request(`/notificaciones/${id}/leer`, { method: 'PUT' }),
  marcarTodasLeidas: () =>
    request('/notificaciones/marcar-todas-leidas', { method: 'PUT' }),
  getSolicitudesPendientes: () =>
    request<{ success: boolean; data: any[] }>('/notificaciones/solicitudes-pendientes'),
  atenderSolicitud: (id: number, payload?: { nueva_password?: string }) =>
    request<{
      success: boolean;
      message: string;
      username: string;
      password_temporal?: string;
      debe_cambiar_password?: boolean;
      error?: string;
    }>(`/notificaciones/solicitudes/${id}/atender`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),
  rechazarSolicitud: (id: number, motivo_rechazo?: string) =>
    request<{ success: boolean; message: string }>(`/notificaciones/solicitudes/${id}/rechazar`, {
      method: 'POST',
      body: JSON.stringify({ motivo_rechazo }),
    }),
  solicitarRestablecimiento: (username: string, motivo?: string) =>
    request<{ success: boolean; message: string; data?: any }>('/auth/solicitar-restablecimiento', {
      method: 'POST',
      body: JSON.stringify({ username, motivo }),
    }),
};

export interface AuditLogEntry {
  id_log: number;
  id_usuario: number | null;
  username: string | null;
  nombre_completo: string;
  rol: string | null;
  accion: string;
  tabla: string;
  id_registro: number | null;
  datos_anteriores: Record<string, any> | null;
  datos_nuevos: Record<string, any> | null;
  ip_address: string | null;
  user_agent: string | null;
  fecha_hora: string;
}

export interface AuditLogResponse {
  success: boolean;
  data: AuditLogEntry[];
  total: number;
  limit: number;
  offset: number;
  resumen: {
    total: number;
    updates: number;
    inserts: number;
    deletes: number;
    sesiones: number;
  };
  tablas: string[];
  acciones: string[];
}

export const auditoriaApi = {
  list: (params?: {
    accion?: string;
    tabla?: string;
    id_usuario?: string;
    desde?: string;
    hasta?: string;
    q?: string;
    limit?: number;
    offset?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.accion) qs.set('accion', params.accion);
    if (params?.tabla) qs.set('tabla', params.tabla);
    if (params?.id_usuario) qs.set('id_usuario', params.id_usuario);
    if (params?.desde) qs.set('desde', params.desde);
    if (params?.hasta) qs.set('hasta', params.hasta);
    if (params?.q) qs.set('q', params.q);
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.offset) qs.set('offset', String(params.offset));
    const query = qs.toString();
    return request<AuditLogResponse>(query ? `/auditoria?${query}` : '/auditoria');
  },
};
