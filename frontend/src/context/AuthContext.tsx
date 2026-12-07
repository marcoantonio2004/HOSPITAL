import React, { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import { auth, invalidateApiCache } from '../services/api';
import {
  clearOfflineStorage,
  getCachedUser,
  listOutbox,
  saveCachedUser,
} from '../utils/offlineStore';

const AUTH_SYNC_CHANNEL = 'hospital_auth_sync';
const AUTH_SYNC_STORAGE_KEY = 'hospital_auth_sync_event';

interface User {
  id_usuario: number;
  username: string;
  nombre: string;
  rol: string;
  id_medico?: number | null;
  debe_cambiar_password?: boolean;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  loggingOut: boolean;
  login: (username: string, password: string, onValidCredentials?: () => Promise<void>) => Promise<any>;
  logout: (onBeforeLogout?: () => Promise<void>) => Promise<void>;
  effectiveRole: string;
  setEffectiveRole: (role: string) => void;
  updateCurrentUser: (updated: Partial<User>) => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

function broadcastAuthEvent(type: 'login' | 'logout', userId?: number) {
  const payload = { type, userId: userId ?? null, ts: Date.now() };
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(AUTH_SYNC_CHANNEL);
      ch.postMessage(payload);
      ch.close();
    }
  } catch {
    // ignore
  }
  try {
    localStorage.setItem(AUTH_SYNC_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const [roleOverride, setRoleOverride] = useState<string | null>(null);
  const currentUserIdRef = useRef<number | null>(null);

  useEffect(() => {
    currentUserIdRef.current = user?.id_usuario ?? null;
  }, [user]);

  useEffect(() => {
    checkAuth();
  }, []);

  // Sincronizar sesión entre pestañas del mismo navegador para evitar perfiles desfasados
  useEffect(() => {
    const handleSyncPayload = (payload: any) => {
      if (!payload || !payload.type) return;
      if (payload.type === 'logout') {
        invalidateApiCache();
        setUser(null);
        setRoleOverride(null);
        return;
      }
      if (payload.type === 'login' && payload.userId !== currentUserIdRef.current) {
        invalidateApiCache();
        checkAuth();
      }
    };

    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel(AUTH_SYNC_CHANNEL);
        channel.onmessage = (ev) => handleSyncPayload(ev.data);
      }
    } catch {
      channel = null;
    }

    const onStorage = (ev: StorageEvent) => {
      if (ev.key !== AUTH_SYNC_STORAGE_KEY || !ev.newValue) return;
      try {
        handleSyncPayload(JSON.parse(ev.newValue));
      } catch {
        // ignore
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && navigator.onLine && currentUserIdRef.current !== null) {
        checkAuth(true);
      }
    };

    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', onVisibility);
      if (channel) {
        try { channel.close(); } catch {}
      }
    };
  }, []);

  async function checkAuth(silent = false) {
    try {
      const res = await auth.me();
      if (res.success && res.data) {
        const nextUser: User = {
          id_usuario: res.data.id_usuario,
          username: res.data.username,
          nombre: res.data.medico_nombre || res.data.username,
          rol: res.data.rol_nombre,
          id_medico: res.data.id_medico,
          debe_cambiar_password: Boolean(res.data.debe_cambiar_password),
        };
        if (currentUserIdRef.current !== null && currentUserIdRef.current !== nextUser.id_usuario) {
          invalidateApiCache();
          setRoleOverride(null);
        }
        setUser(nextUser);
        saveCachedUser(nextUser);
      }
    } catch (err: any) {
      const status = err?.status;
      const msg = String(err?.message || '').toLowerCase();
      const isAuthRejected =
        status === 401 ||
        status === 403 ||
        msg.includes('401') ||
        msg.includes('expirada') ||
        msg.includes('no autenticado') ||
        msg.includes('autorizado') ||
        msg.includes('inválido');

      if (isAuthRejected) {
        invalidateApiCache();
        setUser(null);
        setRoleOverride(null);
        // Borrar usuario cacheado en IndexedDB si el servidor rechazó la sesión
        await saveCachedUser(null);
      } else if (!silent && (err?.isNetworkError || (typeof navigator !== 'undefined' && navigator.onLine === false))) {
        // Únicamente conservar sesión cacheada ante caída real de red (modo offline)
        const cached = await getCachedUser();
        if (cached) {
          setUser(cached);
        }
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }

  async function login(username: string, password: string, onValidCredentials?: () => Promise<void>) {
    const res = await auth.login(username, password);
    if (res.success) {
      invalidateApiCache();
      await saveCachedUser(res.data.user);
      broadcastAuthEvent('login', res.data.user.id_usuario);
      if (onValidCredentials) {
        await onValidCredentials();
      }
      if ('startViewTransition' in document) {
        (document as any).startViewTransition(() => {
          setUser(res.data.user);
          setRoleOverride(null);
        });
      } else {
        setUser(res.data.user);
        setRoleOverride(null);
      }
      return res.data.user;
    } else {
      throw new Error(res.error || 'Error al iniciar sesión');
    }
  }

  async function logout(onBeforeLogout?: () => Promise<void>) {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      if (onBeforeLogout) {
        await onBeforeLogout();
      }
      try {
        await auth.logout();
      } catch {
        // Permitir cerrar sesión local incluso sin internet
      }
      invalidateApiCache();
      const pending = await listOutbox();
      // Por privacidad LGPDPPSO, limpia caché de pacientes; conserva cola solo si hubiera cambios pendientes por subir
      await clearOfflineStorage(pending.length > 0);
      broadcastAuthEvent('logout');
      if ('startViewTransition' in document) {
        (document as any).startViewTransition(() => {
          setUser(null);
          setRoleOverride(null);
        });
      } else {
        setUser(null);
        setRoleOverride(null);
      }
    } finally {
      setLoggingOut(false);
    }
  }

  const rawRole = (user?.rol || 'admin').toLowerCase();
  const effectiveRole = (rawRole === 'admin' && roleOverride) ? roleOverride : rawRole;

  function setEffectiveRole(role: string) {
    if (rawRole === 'admin') {
      setRoleOverride(role.toLowerCase());
    }
  }

  function updateCurrentUser(updated: Partial<User>) {
    setUser((prev) => (prev ? { ...prev, ...updated } : null));
  }

  async function refreshUser() {
    await checkAuth();
  }

  return (
    <AuthContext.Provider value={{ user, loading, loggingOut, login, logout, effectiveRole, setEffectiveRole, updateCurrentUser, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
