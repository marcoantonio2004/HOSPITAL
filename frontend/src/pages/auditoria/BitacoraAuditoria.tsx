import { useState, useEffect, useCallback, useRef, FormEvent } from 'react';
import { auditoriaApi, AuditLogEntry } from '../../services/api';
import {
  ShieldCheck,
  Lock,
  RefreshCw,
  Search,
  Eye,
  X,
  Edit3,
  PlusCircle,
  Trash2,
  LogIn,
  LogOut,
  Activity,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

const PAGE_SIZE = 30;

const ACCION_META: Record<string, { bg: string; border: string; text: string; label: string }> = {
  UPDATE: { bg: '#eff6ff', border: '#93c5fd', text: '#1d4ed8', label: 'UPDATE' },
  INSERT: { bg: '#ecfdf5', border: '#86efac', text: '#047857', label: 'INSERT' },
  UPSERT: { bg: '#f0fdf4', border: '#86efac', text: '#15803d', label: 'UPSERT' },
  DELETE: { bg: '#fef2f2', border: '#fca5a5', text: '#b91c1c', label: 'DELETE' },
  DEACTIVATE: { bg: '#fff7ed', border: '#fdba74', text: '#c2410c', label: 'DEACTIVATE' },
  LOGIN: { bg: '#f8fafc', border: '#cbd5e1', text: '#334155', label: 'LOGIN' },
  LOGOUT: { bg: '#f8fafc', border: '#cbd5e1', text: '#475569', label: 'LOGOUT' },
};

const CAMPOS_SENSIBLES = new Set(['password_hash', 'password', 'token']);

function formatTimestampEs(iso: string): { fecha: string; hora: string } {
  if (!iso) return { fecha: '--', hora: '' };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { fecha: iso, hora: '' };
  const fecha = d.toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const hora = d.toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  return { fecha, hora };
}

function formatValor(v: any): string {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'Sí' : 'No';
  if (typeof v === 'object') {
    try {
      return JSON.stringify(v);
    } catch {
      return String(v);
    }
  }
  return String(v);
}

function getAccionIcon(accion: string) {
  const a = (accion || '').toUpperCase();
  if (a === 'UPDATE') return <Edit3 size={12} aria-hidden="true" />;
  if (a === 'INSERT' || a === 'UPSERT') return <PlusCircle size={12} aria-hidden="true" />;
  if (a === 'DELETE' || a === 'DEACTIVATE') return <Trash2 size={12} aria-hidden="true" />;
  if (a === 'LOGIN') return <LogIn size={12} aria-hidden="true" />;
  if (a === 'LOGOUT') return <LogOut size={12} aria-hidden="true" />;
  return <Activity size={12} aria-hidden="true" />;
}

function getDiffRows(
  prev: Record<string, any> | null,
  next: Record<string, any> | null
): Array<{ campo: string; antes: string; despues: string; cambio: boolean }> {
  const keys = Array.from(
    new Set([...Object.keys(prev || {}), ...Object.keys(next || {})])
  ).filter((k) => !CAMPOS_SENSIBLES.has(k));

  const rows = keys.map((campo) => {
    const antes = formatValor(prev ? prev[campo] : null);
    const despues = formatValor(next ? next[campo] : null);
    return { campo, antes, despues, cambio: antes !== despues };
  });

  // Mostrar primero los campos modificados (y dejar timestamps técnicos al final)
  const techFields = new Set(['updated_at', 'created_at', 'fecha_hora']);
  rows.sort((a, b) => {
    if (a.cambio !== b.cambio) return a.cambio ? -1 : 1;
    const aTech = techFields.has(a.campo) ? 1 : 0;
    const bTech = techFields.has(b.campo) ? 1 : 0;
    if (aTech !== bTech) return aTech - bTech;
    return a.campo.localeCompare(b.campo);
  });

  return rows;
}

export default function BitacoraAuditoria() {
  const [registros, setRegistros] = useState<AuditLogEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [resumen, setResumen] = useState({ total: 0, updates: 0, inserts: 0, deletes: 0, sesiones: 0 });
  const [tablas, setTablas] = useState<string[]>([]);
  const [acciones, setAcciones] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filtros
  const [busqueda, setBusqueda] = useState('');
  const [qAplicada, setQAplicada] = useState('');
  const [filtroAccion, setFiltroAccion] = useState('');
  const [filtroTabla, setFiltroTabla] = useState('');
  const [offset, setOffset] = useState(0);

  // Modal nativo <dialog> de inspección (estrictamente solo lectura)
  const [detalle, setDetalle] = useState<AuditLogEntry | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const cargar = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await auditoriaApi.list({
        accion: filtroAccion || undefined,
        tabla: filtroTabla || undefined,
        q: qAplicada || undefined,
        limit: PAGE_SIZE,
        offset,
      });
      if (res.success) {
        setRegistros(res.data || []);
        setTotal(res.total || 0);
        if (res.resumen) setResumen(res.resumen);
        if (res.tablas) setTablas(res.tablas);
        if (res.acciones) setAcciones(res.acciones);
      }
    } catch (err: any) {
      setError(err?.message || 'No se pudo cargar la bitácora de auditoría.');
    } finally {
      setLoading(false);
    }
  }, [filtroAccion, filtroTabla, qAplicada, offset]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  // Abrir/cerrar el <dialog> nativo en top-layer y habilitar light-dismiss en navegadores sin closedby
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (detalle) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [detalle]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    setOffset(0);
    setQAplicada(busqueda.trim());
  }

  function handleClearFilters() {
    setBusqueda('');
    setQAplicada('');
    setFiltroAccion('');
    setFiltroTabla('');
    setOffset(0);
  }

  const hasFilters = Boolean(qAplicada || filtroAccion || filtroTabla);
  const desdeReg = total === 0 ? 0 : offset + 1;
  const hastaReg = Math.min(offset + registros.length, total);

  const diffRows = detalle ? getDiffRows(detalle.datos_anteriores, detalle.datos_nuevos) : [];
  const soloModificados = detalle?.accion === 'UPDATE' ? diffRows.filter((r) => r.cambio) : [];

  return (
    <div className="audit-page">
      {/* Encabezado */}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1 style={{ display: 'inline-flex', alignItems: 'center', gap: 8, margin: 0, fontSize: 22 }}>
              <ShieldCheck size={24} style={{ color: '#0f3f2f' }} aria-hidden="true" />
              Bitácora de Auditoría
            </h1>
            <span className="audit-immutable-badge" title="Los registros de auditoría no pueden modificarse ni eliminarse desde la interfaz">
              <Lock size={12} aria-hidden="true" /> Solo lectura · Registro inmutable (audit_log)
            </span>
          </div>
          <p style={{ margin: '4px 0 0 0', fontSize: 13, color: 'var(--text-light)' }}>
            Trazabilidad cronológica de altas, modificaciones, bajas y sesiones con usuario, fecha, hora y dirección IP (NOM-004-SSA3-2012).
          </p>
        </div>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => cargar()}
          disabled={loading}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
        >
          <RefreshCw size={15} className={loading ? 'spin-icon' : ''} aria-hidden="true" />
          Actualizar
        </button>
      </div>

      {/* Tarjetas de resumen */}
      <div className="audit-kpi-grid">
        <div className="audit-kpi-card">
          <span className="audit-kpi-label">Total registrados</span>
          <strong className="audit-kpi-value">{resumen.total}</strong>
        </div>
        <div className="audit-kpi-card is-update">
          <span className="audit-kpi-label">Modificaciones (UPDATE)</span>
          <strong className="audit-kpi-value">{resumen.updates}</strong>
        </div>
        <div className="audit-kpi-card is-insert">
          <span className="audit-kpi-label">Altas (INSERT / UPSERT)</span>
          <strong className="audit-kpi-value">{resumen.inserts}</strong>
        </div>
        <div className="audit-kpi-card is-delete">
          <span className="audit-kpi-label">Bajas (DELETE / DEACTIVATE)</span>
          <strong className="audit-kpi-value">{resumen.deletes}</strong>
        </div>
      </div>

      {/* Barra de filtros en <search> */}
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-body" style={{ padding: '14px 16px' }}>
          <search>
            <form onSubmit={handleSearchSubmit} className="audit-filter-bar" aria-label="Filtros de bitácora de auditoría">
              <div className="audit-filter-field audit-filter-search">
                <label htmlFor="audit-q" className="visually-hidden">Buscar en bitácora</label>
                <div style={{ position: 'relative' }}>
                  <Search size={15} aria-hidden="true" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} />
                  <input
                    id="audit-q"
                    name="q"
                    type="search"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    placeholder="Buscar por usuario, ID, tabla, acción o IP..."
                    style={{ paddingLeft: 32, width: '100%' }}
                  />
                </div>
              </div>

              <div className="audit-filter-field">
                <label htmlFor="audit-accion" className="visually-hidden">Filtrar por acción</label>
                <select
                  id="audit-accion"
                  name="accion"
                  value={filtroAccion}
                  onChange={(e) => {
                    setFiltroAccion(e.target.value);
                    setOffset(0);
                  }}
                >
                  <option value="">Todas las acciones</option>
                  {['UPDATE', 'INSERT', 'UPSERT', 'DELETE', 'DEACTIVATE', 'LOGIN', 'LOGOUT']
                    .concat(acciones.filter((a) => !['UPDATE', 'INSERT', 'UPSERT', 'DELETE', 'DEACTIVATE', 'LOGIN', 'LOGOUT'].includes(a)))
                    .map((a) => (
                      <option key={a} value={a}>{a}</option>
                    ))}
                </select>
              </div>

              <div className="audit-filter-field">
                <label htmlFor="audit-tabla" className="visually-hidden">Filtrar por tabla</label>
                <select
                  id="audit-tabla"
                  name="tabla"
                  value={filtroTabla}
                  onChange={(e) => {
                    setFiltroTabla(e.target.value);
                    setOffset(0);
                  }}
                >
                  <option value="">Todas las tablas</option>
                  {tablas.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                <button type="submit" className="btn btn-primary" style={{ whiteSpace: 'nowrap' }}>
                  Filtrar
                </button>
                {hasFilters && (
                  <button type="button" className="btn btn-secondary" onClick={handleClearFilters}>
                    Limpiar
                  </button>
                )}
              </div>
            </form>
          </search>
        </div>
      </div>

      {error && (
        <div role="alert" style={{ padding: '12px 16px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, color: '#991b1b', marginBottom: 16, fontSize: 13 }}>
          {error}
        </div>
      )}

      {/* Tabla cronológica de solo lectura */}
      <div className="card">
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="audit-table-caption"
          className="audit-table-wrapper"
        >
          <table className="audit-table">
            <caption id="audit-table-caption" className="visually-hidden">
              Registros cronológicos inmutables de la bitácora de auditoría del sistema
            </caption>
            <thead>
              <tr>
                <th scope="col">Fecha y hora</th>
                <th scope="col">Usuario (ID)</th>
                <th scope="col">Acción</th>
                <th scope="col">Tabla / Registro</th>
                <th scope="col">Dirección IP</th>
                <th scope="col">Detalle</th>
              </tr>
            </thead>
            <tbody>
              {loading && registros.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '32px 16px', color: '#64748b' }}>
                    Cargando registros de auditoría...
                  </td>
                </tr>
              ) : registros.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '32px 16px', color: '#64748b' }}>
                    No se encontraron registros con los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                registros.map((row) => {
                  const ts = formatTimestampEs(row.fecha_hora);
                  const meta = ACCION_META[(row.accion || '').toUpperCase()] || {
                    bg: '#f1f5f9',
                    border: '#cbd5e1',
                    text: '#334155',
                    label: row.accion,
                  };
                  const tienePayload = Boolean(row.datos_anteriores || row.datos_nuevos);

                  return (
                    <tr key={row.id_log}>
                      <th scope="row" className="audit-col-time">
                        <div className="audit-time-main">{ts.fecha}</div>
                        <div className="audit-time-sub">
                          <span>{ts.hora}</span>
                          <span className="audit-log-id">#{row.id_log}</span>
                        </div>
                      </th>
                      <td data-label="Usuario (ID)">
                        <div className="audit-user-cell">
                          <div className="audit-user-top">
                            <span className="audit-user-id">
                              {row.id_usuario !== null ? `ID #${row.id_usuario}` : 'Sistema'}
                            </span>
                            {row.username && <span className="audit-username">@{row.username}</span>}
                            {row.rol && <span className="audit-role-pill">{row.rol}</span>}
                          </div>
                          <div className="audit-user-name">{row.nombre_completo}</div>
                        </div>
                      </td>
                      <td data-label="Acción">
                        <span
                          className="audit-action-badge"
                          style={{ background: meta.bg, borderColor: meta.border, color: meta.text }}
                        >
                          {getAccionIcon(row.accion)}
                          {meta.label}
                        </span>
                      </td>
                      <td data-label="Tabla / Registro">
                        <div className="audit-table-cell">
                          <code className="audit-table-code">{row.tabla}</code>
                          {row.id_registro !== null && (
                            <span className="audit-record-id">Reg. #{row.id_registro}</span>
                          )}
                        </div>
                      </td>
                      <td data-label="Dirección IP">
                        <code className="audit-ip-code">{row.ip_address || '--'}</code>
                      </td>
                      <td data-label="Detalle">
                        {tienePayload ? (
                          <button
                            type="button"
                            className="btn btn-secondary audit-detail-btn"
                            onClick={() => setDetalle(row)}
                          >
                            <Eye size={13} aria-hidden="true" /> Ver cambios
                          </button>
                        ) : (
                          <span style={{ fontSize: 12, color: '#94a3b8' }}>Sin carga</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Paginación */}
        <div className="audit-pagination">
          <span style={{ fontSize: 12.5, color: '#475569' }}>
            Mostrando <strong>{desdeReg}–{hastaReg}</strong> de <strong>{total}</strong> registros
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={offset === 0 || loading}
              onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '6px 10px', fontSize: 12.5 }}
            >
              <ChevronLeft size={14} aria-hidden="true" /> Anterior
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={offset + PAGE_SIZE >= total || loading}
              onClick={() => setOffset(offset + PAGE_SIZE)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '6px 10px', fontSize: 12.5 }}
            >
              Siguiente <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Modal nativo <dialog> de detalle (estrictamente solo lectura, top-layer) */}
      <dialog
        ref={dialogRef}
        className="audit-dialog"
        aria-labelledby="audit-modal-title"
        {...({ closedby: 'any' } as any)}
        onClose={() => {
          if (dialogRef.current) dialogRef.current.returnValue = '';
          setDetalle(null);
        }}
      >
        {detalle && (
          <div className="audit-dialog-surface">
            <div className="audit-dialog-header">
              <div>
                <h1 id="audit-modal-title" style={{ margin: 0, fontSize: 17, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  Registro de auditoría #{detalle.id_log}
                  <span className="audit-immutable-badge" style={{ fontSize: 11 }}>
                    <Lock size={11} aria-hidden="true" /> Solo lectura
                  </span>
                </h1>
                <div style={{ fontSize: 12.5, color: '#64748b', marginTop: 4 }}>
                  Acción <strong>{detalle.accion}</strong> sobre tabla <code>{detalle.tabla}</code>
                  {detalle.id_registro !== null ? ` (Registro #${detalle.id_registro})` : ''}
                </div>
              </div>
              <form method="dialog">
                <button
                  type="submit"
                  className="btn btn-secondary"
                  aria-label="Cerrar detalle"
                  style={{ padding: 6 }}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </form>
            </div>

            <div className="audit-dialog-body">
              <div className="audit-meta-strip">
                <div>
                  <span className="audit-meta-label">Usuario</span>
                  <strong>
                    {detalle.id_usuario !== null ? `ID #${detalle.id_usuario} · ` : ''}
                    {detalle.nombre_completo}
                    {detalle.username ? ` (@${detalle.username})` : ''}
                  </strong>
                </div>
                <div>
                  <span className="audit-meta-label">Rol</span>
                  <strong>{detalle.rol || '—'}</strong>
                </div>
                <div>
                  <span className="audit-meta-label">Fecha y hora</span>
                  <strong>
                    {formatTimestampEs(detalle.fecha_hora).fecha} · {formatTimestampEs(detalle.fecha_hora).hora}
                  </strong>
                </div>
                <div>
                  <span className="audit-meta-label">Dirección IP</span>
                  <code>{detalle.ip_address || '--'}</code>
                </div>
              </div>

              {detalle.accion === 'UPDATE' && soloModificados.length > 0 && (
                <div style={{ marginBottom: 16 }}>
                  <h2 style={{ fontSize: 13.5, margin: '0 0 8px 0', color: '#0f3f2f' }}>
                    Campos modificados ({soloModificados.length})
                  </h2>
                  <div className="audit-diff-wrap">
                    <table className="audit-diff-table">
                      <thead>
                        <tr>
                          <th scope="col">Campo</th>
                          <th scope="col">Valor anterior</th>
                          <th scope="col">Valor nuevo</th>
                        </tr>
                      </thead>
                      <tbody>
                        {soloModificados.map((row) => (
                          <tr key={row.campo} className="is-changed">
                            <td><code>{row.campo}</code></td>
                            <td className="audit-diff-old">{row.antes}</td>
                            <td className="audit-diff-new">{row.despues}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div>
                <h2 style={{ fontSize: 13.5, margin: '0 0 8px 0', color: '#334155' }}>
                  {detalle.accion === 'UPDATE' ? 'Estado completo del registro' : 'Datos registrados'}
                </h2>
                <div className="audit-diff-wrap">
                  <table className="audit-diff-table">
                    <thead>
                      <tr>
                        <th scope="col">Campo</th>
                        {detalle.datos_anteriores && <th scope="col">Anterior</th>}
                        {detalle.datos_nuevos && <th scope="col">Nuevo</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {diffRows.map((row) => (
                        <tr key={row.campo} className={row.cambio && detalle.datos_anteriores && detalle.datos_nuevos ? 'is-changed' : ''}>
                          <td><code>{row.campo}</code></td>
                          {detalle.datos_anteriores && <td>{row.antes}</td>}
                          {detalle.datos_nuevos && <td>{row.despues}</td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="audit-dialog-footer">
              <form method="dialog">
                <button type="submit" className="btn btn-primary" autoFocus>
                  Cerrar
                </button>
              </form>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
