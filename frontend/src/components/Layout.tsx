import { useState, useEffect, useRef, Suspense } from 'react';
import { NavLink, useNavigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useOffline } from '../context/OfflineContext';
import { useConfirm } from './ConfirmModal';
import NotificationsModal from './NotificationsModal';
import CredencialesModal from './CredencialesModal';
import CambioPasswordObligatorioModal from './CambioPasswordObligatorioModal';
import NavigationAssistant from './NavigationAssistant';
import SmoothImage from './SmoothImage';
import PageLoader from './PageLoader';
import { notificacionesApi, pacientes as pacientesApi } from '../services/api';
import {
  LayoutDashboard,
  Users,
  UserPlus,
  LogOut,
  Menu,
  X,
  FileText,
  Activity,
  Baby,
  Bed,
  BedDouble,
  Stethoscope,
  Layers,
  Sliders,
  UserCheck,
  ShieldCheck,
  HeartPulse,
  Bell,
  KeyRound,
  Wifi,
  WifiOff,
  RefreshCw,
  CloudUpload,
} from 'lucide-react';

export default function Layout() {
  const { user, logout, loggingOut } = useAuth();
  const {
    isOffline,
    manualOffline,
    isNetworkOnline,
    syncing,
    pendingCount,
    lastQueuedLabel,
    toggleManualOffline,
    setManualOffline,
    syncNow,
    checkConnectionNow,
  } = useOffline();
  const { confirm } = useConfirm();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifCount, setNotifCount] = useState(0);
  const [credencialesOpen, setCredencialesOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);

  const userRole = (user?.rol || '').toLowerCase();
  const isAdmision = userRole === 'admision';
  const isAdmin = userRole === 'admin';

  useEffect(() => {
    if (isOffline) return;
    let isMounted = true;
    async function checkNotificaciones() {
      try {
        const res = await notificacionesApi.getNotificaciones();
        if (res.success && isMounted) {
          setNotifCount(res.badge_count ?? res.no_leidas ?? 0);
        }
      } catch {
      }
    }
    checkNotificaciones();
    // Precargar catálogo de personal médico en IndexedDB para que los selectores funcionen offline
    pacientesApi.getPersonalMedico().catch(() => {});
    const interval = setInterval(checkNotificaciones, 30000);
    const handleFocus = () => checkNotificaciones();
    window.addEventListener('focus', handleFocus);
    return () => {
      isMounted = false;
      clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
    };
  }, [isOffline]);

  // Cerrar menú y reiniciar scroll del panel derecho al cambiar de ruta
  useEffect(() => {
    setMobileMenuOpen(false);
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
    window.scrollTo(0, 0);
  }, [location.pathname]);

  // Manejar tecla Escape y bloqueo de scroll de fondo
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    }
    if (mobileMenuOpen) {
      document.body.style.overflow = 'hidden';
      document.addEventListener('keydown', handleKeyDown);
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  async function handleLogout() {
    if (loggingOut) return;
    if (pendingCount > 0) {
      const ok = await confirm({
        title: 'Tienes capturas pendientes por subir',
        message: `Hay ${pendingCount} ${pendingCount === 1 ? 'registro pendiente' : 'registros pendientes'} guardado(s) en modo offline. Se conservarán en este equipo para subirse al reconectar, pero recomendamos sincronizar antes de cerrar sesión. ¿Deseas salir de todos modos?`,
        confirmText: 'Salir de todos modos',
        variant: 'warning',
      });
      if (!ok) return;
    }
    try {
      await logout(async () => {
        // Pausa suave para permitir visualizar la transición de salida segura
        await new Promise((resolve) => setTimeout(resolve, 220));
      });
      navigate('/login', { replace: true });
    } catch (err) {
      console.error('Error al cerrar sesión:', err);
    }
  }

  async function handleOfflineButtonClick() {
    if (syncing) return;
    if (manualOffline) {
      await setManualOffline(false);
    } else if (!isNetworkOnline) {
      await checkConnectionNow();
    } else {
      await toggleManualOffline();
    }
  }

  function closeMenu() {
    setMobileMenuOpen(false);
  }

  function getRolLabel(rol?: string) {
    const r = (rol || '').toLowerCase();
    if (r === 'admin') return 'Administración';
    if (r === 'medico') return 'Médico Tratante';
    if (r === 'admision') return 'Admisión y Archivo';
    if (r === 'enfermeria') return 'Enfermería de Piso';
    if (r === 'laboratorio') return 'Laboratorio y Gabinete';
    if (r === 'obstetricia') return 'Obstetricia';
    if (r === 'pediatria') return 'Pediatría';
    return rol || 'Personal Hospitalario';
  }

  return (
    <div className={`app-layout ${mobileMenuOpen ? 'menu-open' : ''} ${loggingOut ? 'is-logging-out' : ''}`}>
      {/* Overlay de salida suave e institucional */}
      {loggingOut && (
        <div className="logout-transition-overlay" role="status" aria-live="polite">
          <div className="logout-transition-card">
            <div className="logout-transition-icon-wrap">
              <div className="logout-transition-spinner" />
            </div>
            <div style={{ fontWeight: 700, fontSize: 16, color: '#0f3f2f' }}>
              Cerrando sesión de forma segura...
            </div>
            <div style={{ fontSize: 12.5, color: '#64748b', marginTop: 4 }}>
              Hospital General San Felipe del Progreso • Finalizando acceso
            </div>
          </div>
        </div>
      )}
      {/* Mobile Top Header (visible solo en <= 900px) */}
      <header className="mobile-header">
        <button
          className="menu-toggle-btn"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Abrir menú de navegación"
          aria-expanded={mobileMenuOpen}
        >
          <Menu size={22} />
        </button>

        <div className="mobile-brand">
          <div className="mobile-brand-logo-pill">
            <SmoothImage
              src="/imss-bienestar-logo.png"
              webpSrc="/imss-bienestar-logo.webp"
              alt="IMSS Bienestar"
              width={88}
              height={22}
              className="mobile-brand-logo"
              style={{ height: 22, width: 'auto', objectFit: 'contain' }}
            />
          </div>
          <div className="mobile-brand-text">
            <h2>Expediente clínico</h2>
            <span>H.G. San Felipe del Progreso</span>
          </div>
        </div>

        <div className="mobile-header-actions">
          <button
            type="button"
            data-testid="mobile-offline-toggle-btn"
            onClick={handleOfflineButtonClick}
            aria-label={isOffline ? 'Desactivar modo offline / verificar conexión' : 'Activar modo offline'}
            title={
              syncing
                ? 'Sincronizando registros...'
                : manualOffline
                  ? 'Modo offline manual activo (toca para volver en línea)'
                  : !isNetworkOnline
                    ? 'Sin conexión a internet (toca para verificar red)'
                    : 'En línea (toca para activar modo offline)'
            }
            style={{
              position: 'relative',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 32,
              height: 32,
              borderRadius: 6,
              background: isOffline
                ? 'rgba(245, 158, 11, 0.28)'
                : syncing
                  ? 'rgba(16, 185, 129, 0.25)'
                  : 'rgba(255, 255, 255, 0.12)',
              color: isOffline ? '#fde68a' : '#6ee7b7',
              border: isOffline
                ? '1px solid rgba(251, 191, 36, 0.6)'
                : '1px solid rgba(255, 255, 255, 0.2)',
              cursor: 'pointer',
              padding: 0,
            }}
          >
            {syncing ? (
              <RefreshCw size={15} style={{ animation: 'spin 1s linear infinite' }} />
            ) : isOffline ? (
              <WifiOff size={15} />
            ) : (
              <Wifi size={15} />
            )}
            {pendingCount > 0 && (
              <span
                style={{
                  position: 'absolute',
                  top: -4,
                  right: -4,
                  background: '#d97706',
                  color: '#ffffff',
                  borderRadius: 10,
                  fontSize: 9,
                  fontWeight: 700,
                  padding: '1px 4px',
                  minWidth: 14,
                  textAlign: 'center',
                  lineHeight: '12px',
                }}
              >
                {pendingCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('assistant:toggle'))}
            aria-label="Asistente de navegación"
            title="Asistente de navegación"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 32,
              height: 32,
              borderRadius: 7,
              background: '#ffffff',
              border: '1px solid rgba(110, 231, 183, 0.65)',
              boxShadow: '0 1px 4px rgba(0, 0, 0, 0.18)',
              cursor: 'pointer',
              padding: 3,
            }}
          >
            <picture style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
              <source srcSet="/imss_eagle_emblem.webp" type="image/webp" />
              <img
                src="/imss_eagle_emblem.png"
                alt=""
                width={22}
                height={22}
                style={{ width: 22, height: 22, objectFit: 'contain', display: 'block' }}
              />
            </picture>
          </button>

          <button
            type="button"
            onClick={() => setNotifOpen(true)}
            aria-label="Notificaciones"
            title="Notificaciones"
            style={{
              position: 'relative',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 32,
              height: 32,
              borderRadius: 6,
              background: 'rgba(255, 255, 255, 0.12)',
              color: '#ffffff',
              border: '1px solid rgba(255, 255, 255, 0.2)',
              cursor: 'pointer',
              padding: 0,
            }}
          >
            <Bell size={16} />
            {notifCount > 0 && (
              <span
                style={{
                  position: 'absolute',
                  top: -4,
                  right: -4,
                  background: '#ef4444',
                  color: '#ffffff',
                  borderRadius: 10,
                  fontSize: 9,
                  fontWeight: 700,
                  padding: '1px 4px',
                  minWidth: 14,
                  textAlign: 'center',
                  lineHeight: '12px',
                }}
              >
                {notifCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setCredencialesOpen(true)}
            aria-label="Actualizar credenciales"
            title="Actualizar credenciales"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 32,
              height: 32,
              borderRadius: 6,
              background: 'rgba(255, 255, 255, 0.12)',
              color: '#ffffff',
              border: '1px solid rgba(255, 255, 255, 0.2)',
              cursor: 'pointer',
              padding: 0,
            }}
          >
            <KeyRound size={16} />
          </button>

          <div
            className="mobile-user-badge"
            title={user?.nombre || user?.username}
            onClick={() => setCredencialesOpen(true)}
            style={{ cursor: 'pointer' }}
          >
            {(user?.nombre || user?.username || 'U').charAt(0).toUpperCase()}
          </div>
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 32,
              height: 32,
              borderRadius: 6,
              background: 'rgba(255, 255, 255, 0.12)',
              color: '#fca5a5',
              border: '1px solid rgba(255, 255, 255, 0.2)',
              cursor: 'pointer',
              padding: 0,
            }}
          >
            <LogOut size={16} />
          </button>
        </div>
      </header>

      {/* Backdrop for mobile drawer */}
      {mobileMenuOpen && (
        <div
          className="sidebar-backdrop"
          onClick={closeMenu}
          aria-hidden="true"
        />
      )}

      <aside className={`sidebar ${mobileMenuOpen ? 'open' : ''}`} aria-label="Navegación principal">
        <div className="sidebar-header" style={{ position: 'relative', textAlign: 'center' }}>
          <button
            className="close-menu-btn"
            onClick={closeMenu}
            aria-label="Cerrar menú"
          >
            <X size={18} />
          </button>

          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}>
            <div
              style={{
                background: '#ffffff',
                padding: '5px 14px',
                borderRadius: 8,
                boxShadow: '0 2px 8px rgba(0, 0, 0, 0.18)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                maxWidth: '92%',
              }}
            >
              <SmoothImage
                src="/imss-bienestar-logo.png"
                webpSrc="/imss-bienestar-logo.webp"
                alt="Logo IMSS Bienestar"
                width={112}
                height={28}
                style={{
                  height: 28,
                  width: 'auto',
                  maxWidth: '100%',
                  display: 'block',
                  objectFit: 'contain',
                }}
              />
            </div>
          </div>
          <h2>Expediente clínico</h2>
          <p>H.G. San Felipe del Progreso</p>
        </div>

        <nav className="sidebar-nav" data-tour="sidebar-nav" aria-label="Menú hospitalario">
          {/* 1. SECCIÓN PRINCIPAL */}
          <div className="nav-section">Principal</div>
          <NavLink to="/" end onClick={closeMenu}>
            <LayoutDashboard size={17} style={{ flexShrink: 0 }} />
            <span>Panel principal</span>
          </NavLink>

          {/* 2. PACIENTES Y ARCHIVO */}
          <div className="nav-section">Pacientes y archivo</div>
          <NavLink
            to="/pacientes"
            end
            className={({ isActive }) =>
              isActive || (location.pathname.startsWith('/pacientes/') && !location.pathname.startsWith('/pacientes/nuevo'))
                ? 'active'
                : ''
            }
            onClick={closeMenu}
          >
            <Users size={17} style={{ flexShrink: 0 }} />
            <span>Padrón de pacientes</span>
          </NavLink>
          {(isAdmin || isAdmision) && (
            <NavLink to="/pacientes/nuevo" end onClick={closeMenu}>
              <UserPlus size={17} style={{ flexShrink: 0 }} />
              <span>Nuevo paciente</span>
            </NavLink>
          )}
          <NavLink to="/camas" end onClick={closeMenu}>
            <BedDouble size={17} style={{ flexShrink: 0 }} />
            <span>Gestión de camas</span>
          </NavLink>

          {/* 3. SERVICIOS MÉDICOS (Disponible para todos los roles del hospital) */}
          <div className="nav-section">Servicios médicos</div>
          <NavLink to="/areas/admision" end onClick={closeMenu}>
            <FileText size={17} style={{ flexShrink: 0 }} />
            <span>Admisión continua</span>
          </NavLink>
          <NavLink to="/areas/urgencias" end onClick={closeMenu}>
            <Activity size={17} style={{ flexShrink: 0 }} />
            <span>Urgencias y triage</span>
          </NavLink>
          <NavLink to="/areas/hospitalizacion" end onClick={closeMenu}>
            <Bed size={17} style={{ flexShrink: 0 }} />
            <span>Hospitalización</span>
          </NavLink>
          <NavLink to="/areas/consulta_externa" end onClick={closeMenu}>
            <Stethoscope size={17} style={{ flexShrink: 0 }} />
            <span>Consulta externa</span>
          </NavLink>
          <NavLink to="/areas/tococirugia" end onClick={closeMenu}>
            <Baby size={17} style={{ flexShrink: 0 }} />
            <span>Tococirugía</span>
          </NavLink>
          <NavLink to="/areas/pediatria" end onClick={closeMenu}>
            <HeartPulse size={17} style={{ flexShrink: 0 }} />
            <span>Pediatría</span>
          </NavLink>
          <NavLink to="/areas/todas" end onClick={closeMenu}>
            <Layers size={17} style={{ flexShrink: 0 }} />
            <span>Todas las áreas</span>
          </NavLink>

          {/* 4. GESTIÓN Y SISTEMA (Exclusivo Administración) */}
          {isAdmin && (
            <>
              <div className="nav-section">Gestión y sistema</div>
              <NavLink to="/personal-medico" end onClick={closeMenu}>
                <UserCheck size={17} style={{ flexShrink: 0 }} />
                <span>Plantilla médica</span>
              </NavLink>
              <NavLink to="/configuracion" end onClick={closeMenu}>
                <Sliders size={17} style={{ flexShrink: 0 }} />
                <span>Membrete y logos</span>
              </NavLink>
              <NavLink to="/auditoria" end onClick={closeMenu}>
                <ShieldCheck size={17} style={{ flexShrink: 0 }} />
                <span>Bitácora de auditoría</span>
              </NavLink>
            </>
          )}
        </nav>

        <div className="sidebar-footer">
          {/* Control operativo de Modo Offline / En línea */}
          <button
            type="button"
            data-testid="offline-toggle-btn"
            onClick={handleOfflineButtonClick}
            disabled={syncing}
            title={
              syncing
                ? 'Sincronizando registros pendientes...'
                : manualOffline
                  ? 'Clic para volver a modo en línea y subir tus cambios'
                  : !isNetworkOnline
                    ? 'Sin internet detectado. Clic para verificar conexión'
                    : 'Clic para activar el modo offline manualmente'
            }
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              width: '100%',
              padding: '7px 10px',
              marginBottom: 10,
              borderRadius: 8,
              background: isOffline
                ? 'rgba(245, 158, 11, 0.2)'
                : syncing
                  ? 'rgba(16, 185, 129, 0.22)'
                  : 'rgba(16, 185, 129, 0.12)',
              color: isOffline ? '#fef3c7' : '#d1fae5',
              border: isOffline
                ? '1px solid rgba(251, 191, 36, 0.55)'
                : '1px solid rgba(110, 231, 183, 0.28)',
              cursor: syncing ? 'wait' : 'pointer',
              fontSize: 11.5,
              fontWeight: 600,
              transition: 'all 0.18s ease',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
              {syncing ? (
                <RefreshCw size={13} color="#6ee7b7" style={{ flexShrink: 0, animation: 'spin 1s linear infinite' }} />
              ) : isOffline ? (
                <WifiOff size={13} color="#fbbf24" style={{ flexShrink: 0 }} />
              ) : (
                <Wifi size={13} color="#34d399" style={{ flexShrink: 0 }} />
              )}
              <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {syncing
                  ? 'Sincronizando...'
                  : manualOffline
                    ? 'Offline manual'
                    : !isNetworkOnline
                      ? 'Sin internet'
                      : 'En línea'}
              </span>
            </span>

            {pendingCount > 0 ? (
              <span
                data-testid="offline-pending-badge"
                style={{
                  background: '#d97706',
                  color: '#ffffff',
                  borderRadius: 999,
                  fontSize: 10,
                  fontWeight: 700,
                  padding: '1px 7px',
                  flexShrink: 0,
                }}
              >
                {pendingCount} pend.
              </span>
            ) : (
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  padding: '2px 7px',
                  borderRadius: 999,
                  background: isOffline ? 'rgba(251, 191, 36, 0.22)' : 'rgba(255, 255, 255, 0.1)',
                  color: isOffline ? '#fde68a' : '#a7f3d0',
                  flexShrink: 0,
                }}
              >
                {isOffline ? (manualOffline ? 'Reconectar' : 'Probar red') : 'Offline'}
              </span>
            )}
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
            <div
              onClick={() => setCredencialesOpen(true)}
              title="Clic para actualizar mis credenciales"
              style={{
                width: 32,
                height: 32,
                borderRadius: '50%',
                background: 'rgba(110, 231, 183, 0.16)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 700,
                fontSize: 12.5,
                color: '#6ee7b7',
                border: '1px solid rgba(110, 231, 183, 0.35)',
                flexShrink: 0,
                cursor: 'pointer',
              }}
            >
              {(user?.nombre || user?.username || 'U').charAt(0).toUpperCase()}
            </div>
            <div
              onClick={() => setCredencialesOpen(true)}
              title="Clic para actualizar mis credenciales"
              style={{ flex: 1, minWidth: 0, cursor: 'pointer' }}
            >
              <div
                style={{
                  fontSize: 12.5,
                  fontWeight: 600,
                  color: '#ffffff',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {user?.nombre || user?.username}
              </div>
              <div
                style={{
                  fontSize: 9.5,
                  color: '#6ee7b7',
                  textTransform: 'uppercase',
                  fontWeight: 600,
                  letterSpacing: 0.5,
                }}
              >
                {getRolLabel(user?.rol)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCredencialesOpen(true)}
              aria-label="Actualizar credenciales"
              title="Actualizar credenciales"
              style={{
                position: 'relative',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 30,
                height: 30,
                borderRadius: 7,
                background: 'rgba(255, 255, 255, 0.09)',
                color: '#ffffff',
                border: '1px solid rgba(255, 255, 255, 0.18)',
                cursor: 'pointer',
                padding: 0,
                flexShrink: 0,
                transition: 'all 0.15s ease',
              }}
              onMouseOver={(e) => {
                e.currentTarget.style.background = 'rgba(255, 255, 255, 0.18)';
                e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.32)';
              }}
              onMouseOut={(e) => {
                e.currentTarget.style.background = 'rgba(255, 255, 255, 0.09)';
                e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.18)';
              }}
            >
              <KeyRound size={14} />
            </button>
            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              aria-label="Notificaciones"
              title="Notificaciones"
              style={{
                position: 'relative',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 30,
                height: 30,
                borderRadius: 7,
                background: 'rgba(255, 255, 255, 0.09)',
                color: '#ffffff',
                border: '1px solid rgba(255, 255, 255, 0.18)',
                cursor: 'pointer',
                padding: 0,
                flexShrink: 0,
                transition: 'all 0.15s ease',
              }}
              onMouseOver={(e) => {
                e.currentTarget.style.background = 'rgba(255, 255, 255, 0.18)';
                e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.32)';
              }}
              onMouseOut={(e) => {
                e.currentTarget.style.background = 'rgba(255, 255, 255, 0.09)';
                e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.18)';
              }}
            >
              <Bell size={15} />
              {notifCount > 0 && (
                <span
                  style={{
                    position: 'absolute',
                    top: -4,
                    right: -4,
                    background: '#dc2626',
                    color: '#ffffff',
                    borderRadius: 10,
                    fontSize: 9,
                    fontWeight: 700,
                    padding: '1px 4px',
                    minWidth: 14,
                    textAlign: 'center',
                    lineHeight: '12px',
                    boxShadow: '0 2px 4px rgba(0,0,0,0.3)',
                  }}
                >
                  {notifCount}
                </span>
              )}
            </button>
          </div>
          <button
            onClick={handleLogout}
            disabled={loggingOut}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              width: '100%',
              padding: '8px 12px',
              borderRadius: 7,
              background: 'rgba(255, 255, 255, 0.08)',
              color: '#f8fafc',
              border: '1px solid rgba(255, 255, 255, 0.16)',
              cursor: 'pointer',
              fontSize: 12.5,
              fontWeight: 600,
              transition: 'all 0.18s ease',
            }}
            onMouseOver={(e) => {
              e.currentTarget.style.background = '#dc2626';
              e.currentTarget.style.borderColor = '#ef4444';
              e.currentTarget.style.color = '#ffffff';
            }}
            onMouseOut={(e) => {
              e.currentTarget.style.background = 'rgba(255, 255, 255, 0.08)';
              e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.16)';
              e.currentTarget.style.color = '#f8fafc';
            }}
          >
            <LogOut size={14} /> {loggingOut ? 'Cerrando sesión...' : 'Cerrar sesión'}
          </button>
        </div>
      </aside>

      <main ref={mainRef} className={`main-content ${(isOffline || syncing || pendingCount > 0) ? 'has-offline-banner' : ''}`}>
        {(isOffline || syncing || pendingCount > 0) && (
          <div
            data-testid="offline-status-banner"
            role="status"
            aria-live="polite"
            style={{
              position: 'relative',
              zIndex: 120,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              padding: '10px 14px',
              marginBottom: 14,
              borderRadius: 10,
              background: syncing ? '#ecfdf5' : '#fffbeb',
              border: syncing ? '1px solid #10b981' : '1px solid #f59e0b',
              borderLeft: syncing ? '4px solid #059669' : '4px solid #d97706',
              color: syncing ? '#065f46' : '#78350f',
              boxShadow: '0 2px 8px rgba(15, 23, 42, 0.06)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flex: '1 1 260px', minWidth: 0 }}>
              <div style={{ marginTop: 1, flexShrink: 0 }}>
                {syncing ? (
                  <CloudUpload size={18} color="#059669" />
                ) : (
                  <WifiOff size={18} color="#b45309" />
                )}
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.3 }}>
                  {syncing
                    ? `Conexión restablecida — Subiendo ${pendingCount} ${pendingCount === 1 ? 'registro' : 'registros'} en línea...`
                    : isOffline
                      ? pendingCount > 0
                        ? `Modo offline activo — ${pendingCount} ${pendingCount === 1 ? 'captura pendiente' : 'capturas pendientes'} por guardar en línea`
                        : `Modo offline activo ${manualOffline ? '(activado manualmente)' : '(sin conexión a internet)'}`
                      : `Tienes ${pendingCount} ${pendingCount === 1 ? 'registro pendiente' : 'registros pendientes'} por sincronizar`}
                </div>
                <div style={{ fontSize: 12, opacity: 0.92, marginTop: 2, lineHeight: 1.4 }}>
                  {syncing
                    ? 'Tus datos capturados sin conexión se están enviando al servidor en este momento.'
                    : pendingCount > 0
                      ? `Los datos capturados${lastQueuedLabel ? ` (último: ${lastQueuedLabel})` : ''} se guardarán en línea automáticamente al restablecerse el internet. Los PDFs oficiales reflejarán estos cambios hasta la reconexión.`
                      : 'Puedes seguir consultando y capturando sin perder tu trabajo. Los datos se subirán automáticamente al restablecerse el internet; los PDFs oficiales se actualizarán tras la reconexión.'}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
              {manualOffline && !syncing && (
                <button
                  type="button"
                  onClick={() => setManualOffline(false)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '6px 12px',
                    borderRadius: 7,
                    border: 'none',
                    background: '#0f3f2f',
                    color: '#ffffff',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <Wifi size={13} /> Volver a línea
                </button>
              )}
              {!manualOffline && !isNetworkOnline && !syncing && (
                <button
                  type="button"
                  onClick={() => checkConnectionNow()}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '6px 12px',
                    borderRadius: 7,
                    border: '1px solid #d97706',
                    background: '#ffffff',
                    color: '#92400e',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <RefreshCw size={13} /> Verificar red
                </button>
              )}
              {!isOffline && !syncing && pendingCount > 0 && (
                <button
                  type="button"
                  onClick={() => syncNow(false)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '6px 12px',
                    borderRadius: 7,
                    border: 'none',
                    background: '#059669',
                    color: '#ffffff',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <CloudUpload size={13} /> Subir ahora
                </button>
              )}
            </div>
          </div>
        )}
        <Suspense fallback={<PageLoader label="Cargando vista clínica..." />}>
          <Outlet />
        </Suspense>
      </main>

      <NotificationsModal
        isOpen={notifOpen}
        onClose={() => setNotifOpen(false)}
        onUpdateCount={setNotifCount}
      />

      <CredencialesModal
        isOpen={credencialesOpen}
        onClose={() => setCredencialesOpen(false)}
      />

      <CambioPasswordObligatorioModal />

      <NavigationAssistant />
    </div>
  );
}
