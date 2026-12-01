import React, { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from 'react';
import { useToast } from '../components/Toast';
import { pingServerHealth, replayOutboxRequest, invalidateApiCache } from '../services/api';
import {
  OutboxItem,
  emitOfflineEvent,
  getManualOfflineFlag,
  listOutbox,
  removeOutbox,
  setManualOfflineFlag,
  setNetworkReachable,
  updateOutboxItem,
} from '../utils/offlineStore';

interface OfflineContextType {
  isNetworkOnline: boolean;
  manualOffline: boolean;
  isOffline: boolean;
  syncing: boolean;
  pendingItems: OutboxItem[];
  pendingCount: number;
  lastSyncAt: number | null;
  lastQueuedLabel: string | null;
  lastQueuedAt: number | null;
  toggleManualOffline: () => Promise<void>;
  setManualOffline: (enabled: boolean) => Promise<void>;
  syncNow: (silentIfEmpty?: boolean) => Promise<{ synced: number; failed: number }>;
  checkConnectionNow: () => Promise<boolean>;
}

const OfflineContext = createContext<OfflineContextType | null>(null);

export function OfflineProvider({ children }: { children: ReactNode }) {
  const { showToast } = useToast();

  const [isNetworkOnline, setIsNetworkOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [manualOffline, setManualOfflineState] = useState<boolean>(() => getManualOfflineFlag());
  const [syncing, setSyncing] = useState(false);
  const [pendingItems, setPendingItems] = useState<OutboxItem[]>([]);
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(null);
  const [lastQueuedLabel, setLastQueuedLabel] = useState<string | null>(null);
  const [lastQueuedAt, setLastQueuedAt] = useState<number | null>(null);

  const syncingRef = useRef(false);
  const isNetworkOnlineRef = useRef<boolean>(isNetworkOnline);

  useEffect(() => {
    isNetworkOnlineRef.current = isNetworkOnline;
  }, [isNetworkOnline]);

  const isOffline = !isNetworkOnline || manualOffline;

  const refreshPending = useCallback(async () => {
    const items = await listOutbox();
    setPendingItems(items);
    return items;
  }, []);

  const syncNow = useCallback(
    async (silentIfEmpty = true): Promise<{ synced: number; failed: number }> => {
      if (syncingRef.current) return { synced: 0, failed: 0 };
      if (getManualOfflineFlag()) return { synced: 0, failed: 0 };

      const items = await listOutbox();
      setPendingItems(items);
      if (items.length === 0) {
        if (!silentIfEmpty) {
          showToast('Todos los registros están sincronizados en línea.', 'success', 3500);
        }
        return { synced: 0, failed: 0 };
      }

      const reachable = await pingServerHealth(4000);
      if (!reachable) {
        setNetworkReachable(false);
        setIsNetworkOnline(false);
        return { synced: 0, failed: items.length };
      }

      syncingRef.current = true;
      setSyncing(true);
      let synced = 0;
      let failed = 0;

      try {
        for (const item of items) {
          try {
            const res = await replayOutboxRequest(item);
            if (res.ok) {
              await removeOutbox(item.id);
              synced++;
            } else if (res.status === 401) {
              // Sesión expirada: conservar en cola para reintentar tras volver a autenticarse
              failed++;
              showToast(
                'Tu sesión expiró antes de sincronizar. Inicia sesión de nuevo para subir tus capturas pendientes.',
                'warning',
                7000
              );
              break;
            } else if (res.status >= 400 && res.status < 500) {
              // Conflicto clínico o validación definitiva (ej. 409 cama ocupada por otro turno)
              await removeOutbox(item.id);
              failed++;
              showToast(
                `No se pudo sincronizar "${item.label}": ${res.error || 'conflicto con el servidor'}.`,
                'error',
                7500
              );
            } else {
              // Error temporal 5xx: mantener en cola para reintentar
              await updateOutboxItem({ ...item, attempts: item.attempts + 1, lastError: res.error });
              failed++;
            }
          } catch {
            // Se volvió a caer la red durante la subida
            setNetworkReachable(false);
            setIsNetworkOnline(false);
            failed++;
            break;
          }
        }

        const remaining = await refreshPending();
        if (synced > 0) {
          invalidateApiCache();
          setLastSyncAt(Date.now());
          emitOfflineEvent('offline:synced', { synced, remaining: remaining.length });
          showToast(
            `Conexión restablecida — Se subieron ${synced} ${synced === 1 ? 'registro' : 'registros'} en línea correctamente. Los PDFs oficiales ya incluyen estos cambios.`,
            'success',
            6800
          );
        }
      } finally {
        syncingRef.current = false;
        setSyncing(false);
      }

      return { synced, failed };
    },
    [refreshPending, showToast]
  );

  const checkConnectionNow = useCallback(async (): Promise<boolean> => {
    const ok = await pingServerHealth(3500);
    setNetworkReachable(ok);
    setIsNetworkOnline(ok);
    if (ok && !getManualOfflineFlag()) {
      const items = await listOutbox();
      if (items.length > 0) {
        await syncNow(true);
      }
    }
    return ok;
  }, [syncNow]);

  const setManualOffline = useCallback(
    async (enabled: boolean) => {
      setManualOfflineFlag(enabled);
      setManualOfflineState(enabled);

      if (enabled) {
        showToast(
          'Modo offline activado manualmente. Puedes seguir capturando; tus datos se subirán en línea al desactivarlo y los PDFs se actualizarán tras reconectar.',
          'warning',
          6800
        );
      } else {
        const ok = await pingServerHealth(3500);
        setNetworkReachable(ok);
        setIsNetworkOnline(ok);
        if (!ok) {
          showToast(
            'Aún no se detecta conexión a internet. El sistema sincronizará tus capturas automáticamente en cuanto regrese la red.',
            'warning',
            6000
          );
          return;
        }
        const items = await listOutbox();
        if (items.length > 0) {
          await syncNow(true);
        } else {
          showToast('Modo en línea reactivado — Conexión verificada correctamente.', 'success', 4500);
        }
      }
    },
    [showToast, syncNow]
  );

  const toggleManualOffline = useCallback(async () => {
    await setManualOffline(!manualOffline);
  }, [manualOffline, setManualOffline]);

  // Cargar cola pendiente al iniciar la app y sincronizar si ya hay red
  useEffect(() => {
    refreshPending().then((items) => {
      if (items.length > 0 && navigator.onLine && !getManualOfflineFlag()) {
        syncNow(true);
      }
    });
  }, [refreshPending, syncNow]);

  // Escuchar eventos nativos del navegador y eventos emitidos por api.ts
  useEffect(() => {
    function handleBrowserOffline() {
      setNetworkReachable(false);
      setIsNetworkOnline(false);
      showToast(
        'Sin conexión a internet — Modo offline activado. Puedes seguir capturando sin perder datos; se subirán automáticamente al reconectar.',
        'warning',
        7000
      );
    }

    async function handleBrowserOnline() {
      const ok = await pingServerHealth(3500);
      setNetworkReachable(ok);
      setIsNetworkOnline(ok);
      if (!ok) return;

      if (getManualOfflineFlag()) {
        showToast(
          'Internet disponible nuevamente. Desactiva el modo offline manual para subir tus cambios.',
          'info',
          6000
        );
        return;
      }

      const items = await listOutbox();
      if (items.length > 0) {
        await syncNow(true);
      } else {
        showToast('Conexión a internet restablecida — Sistema trabajando nuevamente en línea.', 'success', 5500);
      }
    }

    function handleNetworkLost() {
      if (isNetworkOnlineRef.current) {
        isNetworkOnlineRef.current = false;
        setIsNetworkOnline(false);
        showToast(
          'Se perdió la conexión con el servidor — Modo offline activado. Tus capturas se guardarán localmente y se subirán al reconectar.',
          'warning',
          7000
        );
      }
    }

    function handleQueued(ev: Event) {
      const detail = (ev as CustomEvent)?.detail;
      const item: OutboxItem | undefined = detail?.item;
      const label = item?.label || 'Captura clínica';
      setLastQueuedLabel(label);
      setLastQueuedAt(Date.now());
      refreshPending();
      showToast(
        `Modo offline (${label}): tus datos se guardarán en línea automáticamente al restablecerse el internet. Los PDFs oficiales mostrarán estos cambios hasta la reconexión.`,
        'warning',
        8500
      );
    }

    function handlePdfBlocked() {
      showToast(
        'PDF oficial no disponible en modo offline — Los cambios capturados se guardarán en línea al restablecerse el internet y entonces el PDF reflejará todos tus datos.',
        'warning',
        7500
      );
    }

    window.addEventListener('offline', handleBrowserOffline);
    window.addEventListener('online', handleBrowserOnline);
    window.addEventListener('offline:network-lost', handleNetworkLost);
    window.addEventListener('offline:queued', handleQueued);
    window.addEventListener('offline:pdf-blocked', handlePdfBlocked);

    return () => {
      window.removeEventListener('offline', handleBrowserOffline);
      window.removeEventListener('online', handleBrowserOnline);
      window.removeEventListener('offline:network-lost', handleNetworkLost);
      window.removeEventListener('offline:queued', handleQueued);
      window.removeEventListener('offline:pdf-blocked', handlePdfBlocked);
    };
  }, [refreshPending, showToast, syncNow]);

  // Sondeo ligero cada 5 segundos SOLO mientras no hay conexión real (detecta reconexión silenciosa de módem/Wi-Fi)
  useEffect(() => {
    if (isNetworkOnline) return;
    let alive = true;
    const interval = setInterval(async () => {
      if (!alive) return;
      const ok = await pingServerHealth(3000);
      if (!alive || !ok) return;

      setNetworkReachable(true);
      isNetworkOnlineRef.current = true;
      setIsNetworkOnline(true);

      if (!getManualOfflineFlag()) {
        const items = await listOutbox();
        if (items.length > 0) {
          await syncNow(true);
        } else {
          showToast('Conexión a internet restablecida — Sistema trabajando nuevamente en línea.', 'success', 5500);
        }
      }
    }, 5000);

    return () => {
      alive = false;
      clearInterval(interval);
    };
  }, [isNetworkOnline, showToast, syncNow]);

  return (
    <OfflineContext.Provider
      value={{
        isNetworkOnline,
        manualOffline,
        isOffline,
        syncing,
        pendingItems,
        pendingCount: pendingItems.length,
        lastSyncAt,
        lastQueuedLabel,
        lastQueuedAt,
        toggleManualOffline,
        setManualOffline,
        syncNow,
        checkConnectionNow,
      }}
    >
      {children}
    </OfflineContext.Provider>
  );
}

export function useOffline() {
  const ctx = useContext(OfflineContext);
  if (!ctx) {
    throw new Error('useOffline debe usarse dentro de OfflineProvider');
  }
  return ctx;
}
