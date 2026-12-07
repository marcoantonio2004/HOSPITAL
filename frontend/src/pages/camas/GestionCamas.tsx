import { useState, useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { pacientes, peekApiCache } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/Toast';
import { useConfirm } from '../../components/ConfirmModal';
import {
  formatAreaNombre,
  formatEdadPaciente,
  formatNombrePaciente,
  formatSexoPaciente,
} from '../../utils/pacienteDisplay';
import {
  Bed,
  BedDouble,
  Search,
  RefreshCw,
  UserPlus,
  Users,
  CheckCircle2,
  AlertCircle,
  LayoutGrid,
  List,
  X,
  ArrowRightLeft,
  LogOut,
  Eye,
  ShieldAlert,
  ArrowLeft,
  Sparkles,
} from 'lucide-react';

interface CamaItem {
  id_cama: number;
  numero: string;
  area: string;
  es_censable: boolean;
  estado: 'disponible' | 'ocupada' | string;
  tipo?: string;
  descripcion?: string;
  id_encuentro?: number | null;
  id_encuentro_actual?: number | null;
  area_ingreso?: string | null;
  servicio_actual?: string | null;
  fecha_hora_ingreso?: string | null;
  id_paciente?: number | null;
  nombre?: string | null;
  apellido_paterno?: string | null;
  apellido_materno?: string | null;
  expediente_clinico?: string | null;
  sexo?: string | null;
  fecha_nacimiento?: string | null;
}

interface PacienteActivo {
  id_encuentro: number;
  id_paciente: number;
  nombre: string;
  apellido_paterno: string;
  apellido_materno?: string;
  expediente_clinico: string;
  curp?: string;
  sexo?: string;
  fecha_nacimiento?: string;
  area_ingreso?: string;
  servicio_actual?: string;
  cama_asignada?: string | null;
  fecha_hora_ingreso?: string;
}

const AREA_TABS = [
  { id: 'todas', label: 'Todas las áreas', color: '#0f3f2f' },
  { id: 'hospitalizacion', label: 'Hospitalización', color: '#7c3aed' },
  { id: 'urgencias', label: 'Urgencias', color: '#dc2626' },
  { id: 'tococirugia', label: 'Tococirugía', color: '#db2777' },
  { id: 'pediatria', label: 'Pediatría', color: '#059669' },
];

const ROLES_GESTION_CAMAS = ['admin', 'medico', 'enfermeria', 'admision', 'obstetricia', 'pediatria'];

function calcularEdadAnios(fechaNac?: string | null): number | null {
  if (!fechaNac) return null;
  const nac = new Date(fechaNac);
  if (isNaN(nac.getTime())) return null;
  const hoy = new Date();
  let anios = hoy.getFullYear() - nac.getFullYear();
  const m = hoy.getMonth() - nac.getMonth();
  if (m < 0 || (m === 0 && hoy.getDate() < nac.getDate())) anios--;
  return anios >= 0 ? anios : 0;
}

function evaluarCompatibilidad(
  cama: Pick<CamaItem, 'area' | 'es_censable'>,
  paciente: Pick<PacienteActivo, 'sexo' | 'fecha_nacimiento'>
): { compatible: boolean; razon?: string } {
  const sexoLower = (paciente.sexo || '').toLowerCase().trim();
  const esMujer =
    sexoLower.startsWith('f') || sexoLower.includes('fem') || sexoLower.startsWith('muj');
  const edad = calcularEdadAnios(paciente.fecha_nacimiento);

  if (cama.area === 'tococirugia' && !esMujer) {
    return { compatible: false, razon: 'Exclusiva para pacientes femeninas' };
  }
  if (cama.area === 'pediatria' && edad !== null && edad >= 18) {
    return { compatible: false, razon: 'Exclusiva para pacientes pediátricos (<18 años)' };
  }
  if (cama.area === 'hospitalizacion' && cama.es_censable && edad !== null && edad < 18) {
    return { compatible: false, razon: 'Paciente pediátrico: asignar cama en Pediatría' };
  }
  return { compatible: true };
}

export default function GestionCamas() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { confirm } = useConfirm();
  const [searchParams, setSearchParams] = useSearchParams();

  const userRole = (user?.rol || '').toLowerCase();
  const puedeGestionar = ROLES_GESTION_CAMAS.includes(userRole);

  const initialArea = (() => {
    const a = (searchParams.get('area') || 'todas').toLowerCase();
    return AREA_TABS.some((t) => t.id === a) ? a : 'todas';
  })();

  const cachedCamas = peekApiCache<any>('/pacientes/camas?area=todas');
  const cachedActivos = peekApiCache<any>('/pacientes/area/todas');

  const [camas, setCamas] = useState<CamaItem[]>(cachedCamas?.data?.camas || []);
  const [pacientesActivos, setPacientesActivos] = useState<PacienteActivo[]>(
    cachedActivos?.data?.pacientes || []
  );
  const [loading, setLoading] = useState(!cachedCamas?.data);

  // Filtros y vista
  const [areaFiltro, setAreaFiltro] = useState<string>(initialArea);
  const [estadoFiltro, setEstadoFiltro] = useState<'todas' | 'disponible' | 'ocupada'>('todas');
  const [tipoFiltro, setTipoFiltro] = useState<'todas' | 'censable' | 'no_censable'>('todas');
  const [busqueda, setBusqueda] = useState('');
  const [vista, setVista] = useState<'tarjetas' | 'listado'>('tarjetas');
  const [mostrarSinCama, setMostrarSinCama] = useState(false);

  // Modo asignación rápida (cuando llega ?encuentro=ID o el usuario elige "Cambiar cama" / "Elegir cama")
  const [encuentroObjetivoId, setEncuentroObjetivoId] = useState<number | null>(() => {
    const raw = searchParams.get('encuentro');
    const parsed = raw ? parseInt(raw, 10) : NaN;
    return Number.isFinite(parsed) ? parsed : null;
  });

  // Modal de asignación sobre una cama específica
  const [camaModal, setCamaModal] = useState<CamaItem | null>(null);
  const [busquedaModal, setBusquedaModal] = useState('');
  const [soloSinCamaModal, setSoloSinCamaModal] = useState(true);
  const [actualizarAreaModal, setActualizarAreaModal] = useState(false);
  const [procesandoCamaId, setProcesandoCamaId] = useState<number | null>(null);

  useEffect(() => {
    cargarTodo();
  }, []);

  useEffect(() => {
    const rawEnc = searchParams.get('encuentro');
    const parsed = rawEnc ? parseInt(rawEnc, 10) : NaN;
    if (Number.isFinite(parsed)) {
      setEncuentroObjetivoId(parsed);
      setEstadoFiltro('disponible');
    }
    const rawArea = (searchParams.get('area') || '').toLowerCase();
    if (rawArea && AREA_TABS.some((t) => t.id === rawArea)) {
      setAreaFiltro(rawArea);
    }
  }, [searchParams]);

  async function cargarTodo(showSpinner = false) {
    if (showSpinner || camas.length === 0) {
      setLoading(true);
    }
    try {
      const [resCamas, resPac] = await Promise.all([
        pacientes.getCamas({ area: 'todas' }),
        pacientes.getPorArea('todas'),
      ]);
      if (resCamas?.success && resCamas.data) {
        setCamas(resCamas.data.camas || []);
      }
      if (resPac?.success && resPac.data) {
        setPacientesActivos(resPac.data.pacientes || []);
      }
    } catch (err: any) {
      showToast(err.message || 'No se pudo cargar el censo de camas.', 'error');
    } finally {
      setLoading(false);
    }
  }

  const pacienteObjetivo = useMemo(
    () => pacientesActivos.find((p) => p.id_encuentro === encuentroObjetivoId) || null,
    [pacientesActivos, encuentroObjetivoId]
  );

  const pacientesSinCama = useMemo(
    () => pacientesActivos.filter((p) => !p.cama_asignada || !String(p.cama_asignada).trim()),
    [pacientesActivos]
  );

  // Resumen global y por área
  const resumen = useMemo(() => {
    const base = areaFiltro === 'todas' ? camas : camas.filter((c) => c.area === areaFiltro);
    const total = base.length;
    const disponibles = base.filter((c) => c.estado === 'disponible').length;
    const ocupadas = total - disponibles;
    const censablesDisp = base.filter((c) => c.es_censable && c.estado === 'disponible').length;
    const censablesTotal = base.filter((c) => c.es_censable).length;
    const noCensablesDisp = base.filter((c) => !c.es_censable && c.estado === 'disponible').length;
    const noCensablesTotal = base.filter((c) => !c.es_censable).length;
    const pct = total > 0 ? Math.round((ocupadas / total) * 100) : 0;
    return {
      total,
      disponibles,
      ocupadas,
      censablesDisp,
      censablesTotal,
      noCensablesDisp,
      noCensablesTotal,
      pct,
    };
  }, [camas, areaFiltro]);

  const conteosPorArea = useMemo(() => {
    const map: Record<string, { total: number; disp: number }> = {
      todas: { total: camas.length, disp: camas.filter((c) => c.estado === 'disponible').length },
    };
    for (const t of AREA_TABS) {
      if (t.id === 'todas') continue;
      const arr = camas.filter((c) => c.area === t.id);
      map[t.id] = {
        total: arr.length,
        disp: arr.filter((c) => c.estado === 'disponible').length,
      };
    }
    return map;
  }, [camas]);

  const camasFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return camas.filter((c) => {
      if (areaFiltro !== 'todas' && c.area !== areaFiltro) return false;
      if (estadoFiltro === 'disponible' && c.estado !== 'disponible') return false;
      if (estadoFiltro === 'ocupada' && c.estado !== 'ocupada') return false;
      if (tipoFiltro === 'censable' && !c.es_censable) return false;
      if (tipoFiltro === 'no_censable' && c.es_censable) return false;
      if (!q) return true;
      const nomPac = `${c.nombre || ''} ${c.apellido_paterno || ''} ${c.apellido_materno || ''}`.toLowerCase();
      return (
        (c.numero || '').toLowerCase().includes(q) ||
        (c.tipo || '').toLowerCase().includes(q) ||
        (c.descripcion || '').toLowerCase().includes(q) ||
        formatAreaNombre(c.area).toLowerCase().includes(q) ||
        nomPac.includes(q) ||
        (c.expediente_clinico || '').toLowerCase().includes(q)
      );
    });
  }, [camas, areaFiltro, estadoFiltro, tipoFiltro, busqueda]);

  // Pacientes ordenados para el modal de asignación de una cama específica
  const pacientesParaModal = useMemo(() => {
    if (!camaModal) return [];
    const q = busquedaModal.trim().toLowerCase();
    return pacientesActivos
      .filter((p) => {
        if (soloSinCamaModal && p.cama_asignada) return false;
        if (!q) return true;
        const nom = formatNombrePaciente(p).toLowerCase();
        return (
          nom.includes(q) ||
          (p.expediente_clinico || '').toLowerCase().includes(q) ||
          (p.curp || '').toLowerCase().includes(q) ||
          formatAreaNombre(p.servicio_actual || p.area_ingreso).toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const compA = evaluarCompatibilidad(camaModal, a).compatible ? 0 : 1;
        const compB = evaluarCompatibilidad(camaModal, b).compatible ? 0 : 1;
        if (compA !== compB) return compA - compB;

        const sameAreaA = (a.area_ingreso || '').toLowerCase() === camaModal.area ? 0 : 1;
        const sameAreaB = (b.area_ingreso || '').toLowerCase() === camaModal.area ? 0 : 1;
        if (sameAreaA !== sameAreaB) return sameAreaA - sameAreaB;

        const sinCamaA = !a.cama_asignada ? 0 : 1;
        const sinCamaB = !b.cama_asignada ? 0 : 1;
        return sinCamaA - sinCamaB;
      });
  }, [camaModal, pacientesActivos, busquedaModal, soloSinCamaModal]);

  function limpiarPacienteObjetivo() {
    setEncuentroObjetivoId(null);
    if (searchParams.has('encuentro')) {
      const next = new URLSearchParams(searchParams);
      next.delete('encuentro');
      setSearchParams(next, { replace: true });
    }
  }

  function seleccionarPacienteParaAsignar(p: PacienteActivo) {
    setEncuentroObjetivoId(p.id_encuentro);
    setEstadoFiltro('disponible');
    setMostrarSinCama(false);
    const areaBase = (p.area_ingreso || '').toLowerCase();
    if (AREA_TABS.some((t) => t.id === areaBase)) {
      setAreaFiltro(areaBase);
    } else {
      setAreaFiltro('todas');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function abrirModalAsignar(cama: CamaItem) {
    setCamaModal(cama);
    setBusquedaModal('');
    setSoloSinCamaModal(pacientesSinCama.length > 0);
    setActualizarAreaModal(false);
  }

  async function ejecutarAsignacion(
    cama: CamaItem,
    paciente: PacienteActivo,
    actualizarArea = false
  ) {
    const check = evaluarCompatibilidad(cama, paciente);
    if (!check.compatible) {
      showToast(check.razon || 'El paciente no cumple el perfil clínico de esta cama.', 'warning');
      return;
    }

    if (paciente.cama_asignada && paciente.cama_asignada !== cama.numero) {
      const ok = await confirm({
        title: `¿Reasignar cama para ${formatNombrePaciente(paciente)}?`,
        message: `Actualmente ocupa "${paciente.cama_asignada}". Al asignar "${cama.numero}", la cama anterior se liberará automáticamente.`,
        confirmText: `Cambiar a ${cama.numero}`,
        variant: 'info',
      });
      if (!ok) return;
    }

    setProcesandoCamaId(cama.id_cama);
    try {
      const res = await pacientes.asignarCama(cama.id_cama, paciente.id_encuentro, {
        actualizar_area: actualizarArea,
      });
      if (!res.success) {
        showToast(res.error || 'No se pudo asignar la cama.', 'error');
        return;
      }

      // Actualización optimista inmediata en camas y pacientes activos
      setCamas((prev) =>
        prev.map((item) => {
          if (item.id_cama === cama.id_cama) {
            return {
              ...item,
              estado: 'ocupada',
              id_encuentro: paciente.id_encuentro,
              id_encuentro_actual: paciente.id_encuentro,
              id_paciente: paciente.id_paciente,
              nombre: paciente.nombre,
              apellido_paterno: paciente.apellido_paterno,
              apellido_materno: paciente.apellido_materno || null,
              expediente_clinico: paciente.expediente_clinico,
              sexo: paciente.sexo || null,
              fecha_nacimiento: paciente.fecha_nacimiento || null,
              area_ingreso: actualizarArea || paciente.area_ingreso === 'admision' ? cama.area : paciente.area_ingreso,
            };
          }
          if (item.id_encuentro === paciente.id_encuentro || item.id_encuentro_actual === paciente.id_encuentro) {
            return {
              ...item,
              estado: 'disponible',
              id_encuentro: null,
              id_encuentro_actual: null,
              id_paciente: null,
              nombre: null,
              apellido_paterno: null,
              apellido_materno: null,
              expediente_clinico: null,
              sexo: null,
              fecha_nacimiento: null,
            };
          }
          return item;
        })
      );

      setPacientesActivos((prev) =>
        prev.map((p) =>
          p.id_encuentro === paciente.id_encuentro
            ? {
                ...p,
                cama_asignada: cama.numero,
                area_ingreso:
                  actualizarArea || p.area_ingreso === 'admision' ? cama.area : p.area_ingreso,
              }
            : p
        )
      );

      showToast(
        res.message || `Cama ${cama.numero} asignada a ${formatNombrePaciente(paciente)}.`,
        'success'
      );
      setCamaModal(null);
      if (encuentroObjetivoId === paciente.id_encuentro) {
        setEstadoFiltro('todas');
      }
      cargarTodo(false);
    } catch (err: any) {
      showToast(err.message || 'Error al asignar la cama.', 'error');
    } finally {
      setProcesandoCamaId(null);
    }
  }

  async function handleLiberarCama(cama: CamaItem) {
    const nombrePac = cama.nombre
      ? `${cama.nombre} ${cama.apellido_paterno || ''} ${cama.apellido_materno || ''}`.trim()
      : 'el paciente asignado';

    const ok = await confirm({
      title: `¿Liberar ${cama.numero}?`,
      message: `${nombrePac} quedará registrado sin cama asignada y "${cama.numero}" pasará a estado Disponible de inmediato.`,
      confirmText: 'Liberar cama',
      variant: 'warning',
    });
    if (!ok) return;

    setProcesandoCamaId(cama.id_cama);
    try {
      const res = await pacientes.liberarCama(cama.id_cama);
      if (!res.success) {
        showToast(res.error || 'No se pudo liberar la cama.', 'error');
        return;
      }

      const encPrev = cama.id_encuentro || cama.id_encuentro_actual;
      setCamas((prev) =>
        prev.map((item) =>
          item.id_cama === cama.id_cama
            ? {
                ...item,
                estado: 'disponible',
                id_encuentro: null,
                id_encuentro_actual: null,
                id_paciente: null,
                nombre: null,
                apellido_paterno: null,
                apellido_materno: null,
                expediente_clinico: null,
                sexo: null,
                fecha_nacimiento: null,
              }
            : item
        )
      );
      if (encPrev) {
        setPacientesActivos((prev) =>
          prev.map((p) => (p.id_encuentro === encPrev ? { ...p, cama_asignada: null } : p))
        );
      }

      showToast(res.message || `Cama ${cama.numero} liberada exitosamente.`, 'success');
      cargarTodo(false);
    } catch (err: any) {
      showToast(err.message || 'Error al liberar la cama.', 'error');
    } finally {
      setProcesandoCamaId(null);
    }
  }

  return (
    <div style={{ maxWidth: 1400, margin: '0 auto', paddingBottom: 48 }}>
      {/* Encabezado principal */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
          marginBottom: 18,
        }}
      >
        <div>
          <h1
            style={{
              margin: 0,
              fontSize: 24,
              fontWeight: 800,
              color: '#0f3f2f',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <BedDouble size={26} color="#0f3f2f" />
            Gestión y asignación de camas
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-light)' }}>
            Censo en vivo de camas censables y no censables del Hospital General San Felipe del Progreso
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setMostrarSinCama((v) => !v)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 12.5,
              borderColor: mostrarSinCama ? '#0284c7' : undefined,
              background: mostrarSinCama ? '#e0f2fe' : undefined,
              color: mostrarSinCama ? '#0369a1' : undefined,
            }}
          >
            <Users size={14} />
            Sin cama ({pacientesSinCama.length})
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => cargarTodo(true)}
            disabled={loading}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
            Actualizar
          </button>
        </div>
      </div>

      {/* Banner de Modo Asignación Rápida (si hay un paciente objetivo seleccionado) */}
      {pacienteObjetivo && (
        <div
          style={{
            background: 'linear-gradient(135deg, #ecfdf5 0%, #f0f9ff 100%)',
            border: '1.5px solid #34d399',
            borderLeft: '5px solid #0f3f2f',
            borderRadius: 12,
            padding: '14px 18px',
            marginBottom: 18,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            boxShadow: '0 4px 12px rgba(15, 63, 47, 0.08)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: '#0f3f2f',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Sparkles size={20} />
            </div>
            <div>
              <div style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', color: '#047857', letterSpacing: 0.4 }}>
                Paciente seleccionado para asignar cama
              </div>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#0f172a', marginTop: 2 }}>
                {formatNombrePaciente(pacienteObjetivo)}{' '}
                <span style={{ fontSize: 12.5, fontFamily: 'monospace', color: '#0f3f2f', fontWeight: 700 }}>
                  ({pacienteObjetivo.expediente_clinico})
                </span>
              </div>
              <div style={{ fontSize: 12, color: '#475569', marginTop: 2, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <span>{formatEdadPaciente(pacienteObjetivo)}</span>
                <span>•</span>
                <span>{formatSexoPaciente(pacienteObjetivo.sexo)}</span>
                <span>•</span>
                <span>Área: <strong>{formatAreaNombre(pacienteObjetivo.servicio_actual || pacienteObjetivo.area_ingreso)}</strong></span>
                <span>•</span>
                <span>
                  Estado actual:{' '}
                  {pacienteObjetivo.cama_asignada ? (
                    <strong style={{ color: '#0369a1' }}>Ocupa {pacienteObjetivo.cama_asignada}</strong>
                  ) : (
                    <strong style={{ color: '#b45309' }}>Sin cama asignada</strong>
                  )}
                </span>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Link
              to={`/pacientes/${pacienteObjetivo.id_paciente}`}
              className="btn btn-secondary"
              style={{ fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none' }}
            >
              <ArrowLeft size={14} />
              Volver al expediente
            </Link>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={limpiarPacienteObjetivo}
              style={{ fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 5 }}
            >
              <X size={14} />
              Quitar selección
            </button>
          </div>
        </div>
      )}

      {/* 4 Tarjetas KPI */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))',
          gap: 14,
          marginBottom: 18,
        }}
      >
        <div
          className="card"
          onClick={() => setEstadoFiltro('todas')}
          style={{
            padding: '16px 18px',
            cursor: 'pointer',
            border: estadoFiltro === 'todas' ? '2px solid #0f3f2f' : '1px solid var(--border)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-light)' }}>Total de camas</span>
            <div style={{ width: 34, height: 34, borderRadius: 8, background: '#ecfdf5', color: '#0f3f2f', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <BedDouble size={18} />
            </div>
          </div>
          <div style={{ fontSize: 30, fontWeight: 800, color: '#0f3f2f', lineHeight: 1.1 }}>
            {loading ? <span className="skeleton-bar metric-skeleton" /> : resumen.total}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-light)', marginTop: 4 }}>
            {resumen.censablesTotal} censables · {resumen.noCensablesTotal} no censables
          </div>
        </div>

        <div
          className="card"
          onClick={() => setEstadoFiltro('disponible')}
          style={{
            padding: '16px 18px',
            cursor: 'pointer',
            border: estadoFiltro === 'disponible' ? '2px solid #16a34a' : '1px solid var(--border)',
            background: estadoFiltro === 'disponible' ? '#f0fdf4' : '#ffffff',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#15803d' }}>Disponibles ahora</span>
            <div style={{ width: 34, height: 34, borderRadius: 8, background: '#dcfce7', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <CheckCircle2 size={18} />
            </div>
          </div>
          <div style={{ fontSize: 30, fontWeight: 800, color: '#16a34a', lineHeight: 1.1 }}>
            {loading ? <span className="skeleton-bar metric-skeleton" /> : resumen.disponibles}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-light)', marginTop: 4 }}>
            {resumen.censablesDisp} censables · {resumen.noCensablesDisp} no censables
          </div>
        </div>

        <div
          className="card"
          onClick={() => setEstadoFiltro('ocupada')}
          style={{
            padding: '16px 18px',
            cursor: 'pointer',
            border: estadoFiltro === 'ocupada' ? '2px solid #d97706' : '1px solid var(--border)',
            background: estadoFiltro === 'ocupada' ? '#fffbeb' : '#ffffff',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#b45309' }}>Ocupadas</span>
            <div style={{ width: 34, height: 34, borderRadius: 8, background: '#fef3c7', color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Bed size={18} />
            </div>
          </div>
          <div style={{ fontSize: 30, fontWeight: 800, color: '#d97706', lineHeight: 1.1 }}>
            {loading ? <span className="skeleton-bar metric-skeleton" /> : resumen.ocupadas}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-light)', marginTop: 4 }}>
            {resumen.pct}% de ocupación en la vista actual
          </div>
        </div>

        <div
          className="card"
          onClick={() => setMostrarSinCama((v) => !v)}
          style={{
            padding: '16px 18px',
            cursor: 'pointer',
            border: mostrarSinCama ? '2px solid #0284c7' : '1px solid var(--border)',
            background: mostrarSinCama ? '#f0f9ff' : '#ffffff',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#0369a1' }}>Pacientes activos sin cama</span>
            <div style={{ width: 34, height: 34, borderRadius: 8, background: '#e0f2fe', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Users size={18} />
            </div>
          </div>
          <div style={{ fontSize: 30, fontWeight: 800, color: '#0369a1', lineHeight: 1.1 }}>
            {loading ? <span className="skeleton-bar metric-skeleton" /> : pacientesSinCama.length}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-light)', marginTop: 4 }}>
            Clic para seleccionar y asignar cama
          </div>
        </div>
      </div>

      {/* Panel desplegable de pacientes activos sin cama */}
      {mostrarSinCama && (
        <div
          className="card"
          style={{
            marginBottom: 18,
            padding: 16,
            border: '1px solid #bae6fd',
            background: '#f8fafc',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, gap: 8 }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 700, color: '#0c4a6e' }}>
                Pacientes activos sin cama asignada ({pacientesSinCama.length})
              </h3>
              <span style={{ fontSize: 12, color: '#64748b' }}>
                Seleccione un paciente para activar la asignación rápida en cualquier cama disponible.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMostrarSinCama(false)}
              style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', padding: 4 }}
              aria-label="Cerrar panel"
            >
              <X size={18} />
            </button>
          </div>

          {pacientesSinCama.length === 0 ? (
            <div style={{ fontSize: 13, color: '#047857', fontWeight: 600, padding: '8px 4px' }}>
              Todos los pacientes en atención activa cuentan actualmente con cama asignada.
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(min(270px, 100%), 1fr))',
                gap: 10,
              }}
            >
              {pacientesSinCama.map((p) => (
                <div
                  key={p.id_encuentro}
                  style={{
                    background: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: 9,
                    padding: '10px 12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontFamily: 'monospace', fontSize: 11.5, fontWeight: 700, color: '#0f3f2f' }}>
                      {p.expediente_clinico}
                    </span>
                    <span
                      style={{
                        fontSize: 10.5,
                        fontWeight: 700,
                        padding: '1px 7px',
                        borderRadius: 999,
                        background: '#f1f5f9',
                        color: '#334155',
                      }}
                    >
                      {formatAreaNombre(p.servicio_actual || p.area_ingreso)}
                    </span>
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                    {formatNombrePaciente(p)}
                  </div>
                  <div style={{ fontSize: 11.5, color: '#64748b' }}>
                    {formatEdadPaciente(p)} • {formatSexoPaciente(p.sexo)}
                  </div>
                  {puedeGestionar && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => seleccionarPacienteParaAsignar(p)}
                      style={{
                        marginTop: 4,
                        fontSize: 12,
                        padding: '6px 10px',
                        background: '#0f3f2f',
                        borderColor: '#0f3f2f',
                        justifyContent: 'center',
                      }}
                    >
                      <Bed size={13} /> Elegir cama disponible
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Pestañas de área con scroll horizontal visible */}
      <div className="chip-scroll-row" style={{ marginBottom: 14 }}>
        {AREA_TABS.map((tab) => {
          const active = areaFiltro === tab.id;
          const info = conteosPorArea[tab.id] || { total: 0, disp: 0 };
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setAreaFiltro(tab.id)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                padding: '8px 14px',
                borderRadius: 9,
                fontSize: 12.5,
                fontWeight: active ? 700 : 600,
                background: active ? tab.color : '#ffffff',
                color: active ? '#ffffff' : '#334155',
                border: active ? `1.5px solid ${tab.color}` : '1.5px solid #e2e8f0',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              <span>{tab.label}</span>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  padding: '1px 7px',
                  borderRadius: 999,
                  background: active ? 'rgba(255,255,255,0.22)' : '#f1f5f9',
                  color: active ? '#ffffff' : '#475569',
                }}
              >
                {info.disp}/{info.total} disp.
              </span>
            </button>
          );
        })}
      </div>

      {/* Barra de filtros, buscador y selector de vista */}
      <div className="card" style={{ padding: '14px 16px', marginBottom: 18 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div className="search-control-wrap" style={{ flex: '1 1 250px' }}>
            <Search
              size={15}
              style={{
                position: 'absolute',
                left: 11,
                top: '50%',
                transform: 'translateY(-50%)',
                color: '#64748b',
              }}
            />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar cama, paciente o expediente..."
              style={{
                width: '100%',
                padding: '8px 30px 8px 34px',
                fontSize: 13,
                borderRadius: 8,
                border: '1px solid #cbd5e1',
                background: '#f8fafc',
              }}
            />
            {busqueda && (
              <X
                size={14}
                onClick={() => setBusqueda('')}
                style={{
                  position: 'absolute',
                  right: 9,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  cursor: 'pointer',
                  color: '#94a3b8',
                }}
              />
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <select
              value={estadoFiltro}
              onChange={(e) => setEstadoFiltro(e.target.value as any)}
              aria-label="Filtrar por estado"
              style={{
                padding: '7px 10px',
                borderRadius: 7,
                border: '1px solid #cbd5e1',
                fontSize: 12.5,
                background: '#ffffff',
              }}
            >
              <option value="todas">Estado: Todas</option>
              <option value="disponible">Solo disponibles</option>
              <option value="ocupada">Solo ocupadas</option>
            </select>

            <select
              value={tipoFiltro}
              onChange={(e) => setTipoFiltro(e.target.value as any)}
              aria-label="Filtrar por tipo de cama"
              style={{
                padding: '7px 10px',
                borderRadius: 7,
                border: '1px solid #cbd5e1',
                fontSize: 12.5,
                background: '#ffffff',
              }}
            >
              <option value="todas">Tipo: Todas</option>
              <option value="censable">Censables</option>
              <option value="no_censable">No censables</option>
            </select>

            <div
              style={{
                display: 'inline-flex',
                border: '1px solid #cbd5e1',
                borderRadius: 8,
                overflow: 'hidden',
                background: '#f8fafc',
              }}
            >
              <button
                type="button"
                onClick={() => setVista('tarjetas')}
                title="Vista de tarjetas"
                style={{
                  padding: '7px 11px',
                  border: 'none',
                  background: vista === 'tarjetas' ? '#0f3f2f' : 'transparent',
                  color: vista === 'tarjetas' ? '#ffffff' : '#475569',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                <LayoutGrid size={14} /> Tarjetas
              </button>
              <button
                type="button"
                onClick={() => setVista('listado')}
                title="Vista de listado"
                style={{
                  padding: '7px 11px',
                  border: 'none',
                  background: vista === 'listado' ? '#0f3f2f' : 'transparent',
                  color: vista === 'listado' ? '#ffffff' : '#475569',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                <List size={14} /> Listado
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Contenido principal: Tarjetas o Listado */}
      {loading && camas.length === 0 ? (
        <div className="page-skeleton-grid">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="skeleton-card" style={{ height: 150 }} />
          ))}
        </div>
      ) : camasFiltradas.length === 0 ? (
        <div className="card" style={{ padding: '44px 20px', textAlign: 'center' }}>
          <Bed size={38} color="#94a3b8" style={{ margin: '0 auto 10px' }} />
          <div style={{ fontSize: 15, fontWeight: 700, color: '#334155' }}>
            No hay camas que coincidan con los filtros actuales
          </div>
          <p style={{ fontSize: 12.5, color: '#64748b', marginTop: 4 }}>
            Pruebe limpiando el buscador o seleccionando otra área clínica.
          </p>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ marginTop: 10 }}
            onClick={() => {
              setAreaFiltro('todas');
              setEstadoFiltro('todas');
              setTipoFiltro('todas');
              setBusqueda('');
            }}
          >
            Ver todas las camas
          </button>
        </div>
      ) : vista === 'tarjetas' ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(min(275px, 100%), 1fr))',
            gap: 14,
          }}
        >
          {camasFiltradas.map((c) => {
            const disponible = c.estado === 'disponible';
            const busy = procesandoCamaId === c.id_cama;
            const compatObjetivo = pacienteObjetivo
              ? evaluarCompatibilidad(c, pacienteObjetivo)
              : { compatible: true };
            const esCamaDelObjetivo =
              pacienteObjetivo &&
              (c.id_encuentro === pacienteObjetivo.id_encuentro ||
                c.id_encuentro_actual === pacienteObjetivo.id_encuentro);

            return (
              <div
                key={c.id_cama}
                className="card"
                style={{
                  padding: '14px 16px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 12,
                  background: esCamaDelObjetivo
                    ? '#f0f9ff'
                    : disponible
                    ? '#ffffff'
                    : '#fffbeb',
                  border: esCamaDelObjetivo
                    ? '1.5px solid #38bdf8'
                    : disponible
                    ? '1px solid #e2e8f0'
                    : '1px solid #fde68a',
                  borderLeft: `4px solid ${
                    esCamaDelObjetivo ? '#0284c7' : disponible ? '#16a34a' : '#d97706'
                  }`,
                }}
              >
                <div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      marginBottom: 6,
                    }}
                  >
                    <span style={{ fontSize: 15, fontWeight: 800, color: '#0f172a' }}>
                      {c.numero}
                    </span>
                    <span
                      style={{
                        fontSize: 10.5,
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: 999,
                        background: c.es_censable ? '#e6f4ea' : '#e0f2fe',
                        color: c.es_censable ? '#166534' : '#0369a1',
                      }}
                    >
                      {c.es_censable ? 'Censable' : 'No censable'}
                    </span>
                  </div>

                  <div style={{ fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 4 }}>
                    {formatAreaNombre(c.area)} · {c.tipo || 'Cama hospitalaria'}
                  </div>

                  {disponible ? (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        fontSize: 11.5,
                        fontWeight: 700,
                        color: '#15803d',
                        background: '#dcfce7',
                        padding: '3px 9px',
                        borderRadius: 6,
                      }}
                    >
                      ● Disponible
                    </span>
                  ) : (
                    <div
                      style={{
                        background: '#ffffff',
                        border: '1px solid #fde68a',
                        borderRadius: 8,
                        padding: '8px 10px',
                        marginTop: 6,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 6,
                          marginBottom: 4,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 10.5,
                            fontWeight: 700,
                            color: '#b45309',
                            background: '#fef3c7',
                            padding: '1px 7px',
                            borderRadius: 6,
                          }}
                        >
                          ● Ocupada
                        </span>
                        {c.expediente_clinico && (
                          <span style={{ fontSize: 11, fontFamily: 'monospace', color: '#0f3f2f', fontWeight: 700 }}>
                            {c.expediente_clinico}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                        {c.id_paciente ? (
                          <Link
                            to={`/pacientes/${c.id_paciente}`}
                            style={{ color: '#0f3f2f', textDecoration: 'none' }}
                          >
                            {`${c.nombre || ''} ${c.apellido_paterno || ''} ${c.apellido_materno || ''}`.trim().toUpperCase()}
                          </Link>
                        ) : (
                          'Paciente asignado'
                        )}
                      </div>
                      {(c.fecha_nacimiento || c.sexo) && (
                        <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                          {formatEdadPaciente(c)} • {formatSexoPaciente(c.sexo)}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Acciones de la tarjeta */}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', paddingTop: 4, borderTop: '1px solid rgba(15,23,42,0.06)' }}>
                  {disponible ? (
                    puedeGestionar ? (
                      pacienteObjetivo ? (
                        compatObjetivo.compatible ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => ejecutarAsignacion(c, pacienteObjetivo, false)}
                            className="btn btn-primary"
                            style={{
                              width: '100%',
                              justifyContent: 'center',
                              fontSize: 12,
                              padding: '7px 10px',
                              background: '#0f3f2f',
                              borderColor: '#0f3f2f',
                            }}
                          >
                            <UserPlus size={14} />
                            {busy ? 'Asignando...' : `Asignar a ${pacienteObjetivo.nombre}`}
                          </button>
                        ) : (
                          <div
                            style={{
                              width: '100%',
                              fontSize: 11.5,
                              color: '#991b1b',
                              background: '#fef2f2',
                              border: '1px solid #fecaca',
                              borderRadius: 6,
                              padding: '6px 8px',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 5,
                            }}
                          >
                            <ShieldAlert size={13} style={{ flexShrink: 0 }} />
                            <span>{compatObjetivo.razon}</span>
                          </div>
                        )
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => abrirModalAsignar(c)}
                          className="btn btn-primary"
                          style={{
                            width: '100%',
                            justifyContent: 'center',
                            fontSize: 12.5,
                            padding: '7px 12px',
                            background: '#0f3f2f',
                            borderColor: '#0f3f2f',
                          }}
                        >
                          <UserPlus size={14} /> Asignar paciente
                        </button>
                      )
                    ) : (
                      <span style={{ fontSize: 11.5, color: '#64748b' }}>Solo lectura</span>
                    )
                  ) : (
                    <>
                      {c.id_paciente && (
                        <Link
                          to={`/pacientes/${c.id_paciente}`}
                          className="btn btn-secondary"
                          style={{
                            flex: 1,
                            justifyContent: 'center',
                            fontSize: 11.5,
                            padding: '6px 8px',
                            textDecoration: 'none',
                          }}
                        >
                          <Eye size={13} /> Expediente
                        </Link>
                      )}
                      {puedeGestionar && (
                        <>
                          {c.id_encuentro && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                const found = pacientesActivos.find(
                                  (p) => p.id_encuentro === c.id_encuentro
                                );
                                if (found) seleccionarPacienteParaAsignar(found);
                              }}
                              className="btn btn-secondary"
                              title="Mover paciente a otra cama"
                              style={{ fontSize: 11.5, padding: '6px 8px' }}
                            >
                              <ArrowRightLeft size={13} /> Cambiar
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleLiberarCama(c)}
                            className="btn"
                            style={{
                              fontSize: 11.5,
                              padding: '6px 9px',
                              background: '#fef2f2',
                              color: '#b91c1c',
                              border: '1px solid #fecaca',
                            }}
                          >
                            <LogOut size={13} /> {busy ? '...' : 'Liberar'}
                          </button>
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Vista de Listado (Tabla responsive con scroll horizontal) */
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="table-container" tabIndex={0} role="region" aria-label="Listado de camas hospitalarias">
            <table style={{ minWidth: 960 }}>
              <thead>
                <tr>
                  <th style={{ minWidth: 140 }}>Cama</th>
                  <th style={{ minWidth: 140 }}>Área</th>
                  <th style={{ minWidth: 120 }}>Clasificación</th>
                  <th style={{ minWidth: 115 }}>Estado</th>
                  <th style={{ minWidth: 240 }}>Paciente asignado</th>
                  <th style={{ minWidth: 210, textAlign: 'center' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {camasFiltradas.map((c) => {
                  const disponible = c.estado === 'disponible';
                  const busy = procesandoCamaId === c.id_cama;
                  const compatObjetivo = pacienteObjetivo
                    ? evaluarCompatibilidad(c, pacienteObjetivo)
                    : { compatible: true };
                  return (
                    <tr key={c.id_cama}>
                      <td>
                        <div style={{ fontWeight: 700, color: '#0f172a' }}>{c.numero}</div>
                        <div style={{ fontSize: 11, color: '#64748b' }}>{c.tipo || 'Hospitalaria'}</div>
                      </td>
                      <td>{formatAreaNombre(c.area)}</td>
                      <td>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            padding: '2px 8px',
                            borderRadius: 999,
                            background: c.es_censable ? '#e6f4ea' : '#e0f2fe',
                            color: c.es_censable ? '#166534' : '#0369a1',
                          }}
                        >
                          {c.es_censable ? 'Censable' : 'No censable'}
                        </span>
                      </td>
                      <td>
                        <span
                          style={{
                            fontSize: 11.5,
                            fontWeight: 700,
                            padding: '2px 8px',
                            borderRadius: 6,
                            background: disponible ? '#dcfce7' : '#fef3c7',
                            color: disponible ? '#15803d' : '#b45309',
                          }}
                        >
                          {disponible ? 'Disponible' : 'Ocupada'}
                        </span>
                      </td>
                      <td>
                        {disponible ? (
                          <span style={{ fontSize: 12, color: '#94a3b8' }}>Sin paciente</span>
                        ) : (
                          <div>
                            {c.id_paciente ? (
                              <Link
                                to={`/pacientes/${c.id_paciente}`}
                                style={{ fontWeight: 600, color: '#0f3f2f', textDecoration: 'none' }}
                              >
                                {`${c.nombre || ''} ${c.apellido_paterno || ''} ${c.apellido_materno || ''}`.trim().toUpperCase()}
                              </Link>
                            ) : (
                              <span>Paciente asignado</span>
                            )}
                            {c.expediente_clinico && (
                              <div style={{ fontSize: 11, fontFamily: 'monospace', color: '#64748b' }}>
                                {c.expediente_clinico}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <div style={{ display: 'inline-flex', gap: 6, justifyContent: 'center' }}>
                          {disponible ? (
                            puedeGestionar &&
                            (pacienteObjetivo ? (
                              <button
                                type="button"
                                disabled={busy || !compatObjetivo.compatible}
                                onClick={() => ejecutarAsignacion(c, pacienteObjetivo, false)}
                                className="btn btn-primary"
                                title={compatObjetivo.razon || `Asignar a ${pacienteObjetivo.nombre}`}
                                style={{
                                  fontSize: 11.5,
                                  padding: '5px 10px',
                                  background: compatObjetivo.compatible ? '#0f3f2f' : '#94a3b8',
                                  borderColor: compatObjetivo.compatible ? '#0f3f2f' : '#94a3b8',
                                }}
                              >
                                <UserPlus size={13} />{' '}
                                {compatObjetivo.compatible ? 'Asignar seleccionado' : 'No compatible'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => abrirModalAsignar(c)}
                                className="btn btn-primary"
                                style={{
                                  fontSize: 11.5,
                                  padding: '5px 10px',
                                  background: '#0f3f2f',
                                  borderColor: '#0f3f2f',
                                }}
                              >
                                <UserPlus size={13} /> Asignar
                              </button>
                            ))
                          ) : (
                            <>
                              {c.id_paciente && (
                                <Link
                                  to={`/pacientes/${c.id_paciente}`}
                                  className="btn btn-secondary"
                                  style={{ fontSize: 11.5, padding: '5px 8px', textDecoration: 'none' }}
                                >
                                  <Eye size={13} /> Ver
                                </Link>
                              )}
                              {puedeGestionar && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleLiberarCama(c)}
                                  className="btn"
                                  style={{
                                    fontSize: 11.5,
                                    padding: '5px 9px',
                                    background: '#fef2f2',
                                    color: '#b91c1c',
                                    border: '1px solid #fecaca',
                                  }}
                                >
                                  <LogOut size={13} /> Liberar
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal para asignar paciente a una cama disponible */}
      {camaModal && (
        <div
          className="modal-backdrop"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.58)',
            backdropFilter: 'blur(3px)',
            zIndex: 1100,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
          onClick={() => !procesandoCamaId && setCamaModal(null)}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: 14,
              width: '100%',
              maxWidth: 580,
              maxHeight: '88vh',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.3)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                padding: '16px 20px',
                background: '#0f3f2f',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 9,
                    background: 'rgba(255,255,255,0.16)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Bed size={19} color="#6ee7b7" />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#ffffff' }}>
                    Asignar paciente a {camaModal.numero}
                  </h3>
                  <div style={{ fontSize: 11.5, color: '#d1fae5' }}>
                    {formatAreaNombre(camaModal.area)} ·{' '}
                    {camaModal.es_censable ? 'Cama censable' : 'Cama no censable'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCamaModal(null)}
                disabled={Boolean(procesandoCamaId)}
                aria-label="Cerrar"
                style={{ background: 'none', border: 'none', color: '#ffffff', cursor: 'pointer', padding: 4 }}
              >
                <X size={19} />
              </button>
            </div>

            <div style={{ padding: '14px 18px', borderBottom: '1px solid #e2e8f0', background: '#f8fafc' }}>
              <div style={{ position: 'relative', marginBottom: 10 }}>
                <Search
                  size={15}
                  style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: '#64748b' }}
                />
                <input
                  type="text"
                  value={busquedaModal}
                  onChange={(e) => setBusquedaModal(e.target.value)}
                  placeholder="Buscar paciente activo por nombre, expediente o CURP..."
                  autoFocus
                  style={{
                    width: '100%',
                    padding: '8px 12px 8px 34px',
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                    fontSize: 13,
                    background: '#ffffff',
                  }}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#334155', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={soloSinCamaModal}
                    onChange={(e) => setSoloSinCamaModal(e.target.checked)}
                  />
                  Mostrar solo pacientes sin cama asignada
                </label>

                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#0f3f2f', cursor: 'pointer', fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={actualizarAreaModal}
                    onChange={(e) => setActualizarAreaModal(e.target.checked)}
                  />
                  Mover también el episodio a {formatAreaNombre(camaModal.area)}
                </label>
              </div>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: '12px 18px', display: 'flex', flexDirection: 'column', gap: 8 }}>
              {pacientesParaModal.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '32px 16px', color: '#64748b', fontSize: 13 }}>
                  <AlertCircle size={28} color="#94a3b8" style={{ margin: '0 auto 8px' }} />
                  No se encontraron pacientes activos con este filtro.
                  {soloSinCamaModal && (
                    <div style={{ marginTop: 8 }}>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ fontSize: 12 }}
                        onClick={() => setSoloSinCamaModal(false)}
                      >
                        Incluir pacientes que ya tienen otra cama
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                pacientesParaModal.map((p) => {
                  const compat = evaluarCompatibilidad(camaModal, p);
                  const busy = procesandoCamaId === camaModal.id_cama;
                  return (
                    <div
                      key={p.id_encuentro}
                      style={{
                        border: compat.compatible ? '1px solid #e2e8f0' : '1px solid #fecaca',
                        background: compat.compatible ? '#ffffff' : '#fef2f2',
                        borderRadius: 10,
                        padding: '10px 12px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        flexWrap: 'wrap',
                        opacity: compat.compatible ? 1 : 0.72,
                      }}
                    >
                      <div style={{ minWidth: 0, flex: '1 1 220px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontFamily: 'monospace', fontSize: 11.5, fontWeight: 700, color: '#0f3f2f' }}>
                            {p.expediente_clinico}
                          </span>
                          <span style={{ fontSize: 11, padding: '1px 7px', borderRadius: 999, background: '#f1f5f9', color: '#334155', fontWeight: 600 }}>
                            {formatAreaNombre(p.servicio_actual || p.area_ingreso)}
                          </span>
                          {p.cama_asignada ? (
                            <span style={{ fontSize: 10.5, padding: '1px 7px', borderRadius: 999, background: '#fef3c7', color: '#b45309', fontWeight: 700 }}>
                              Ocupa: {p.cama_asignada}
                            </span>
                          ) : (
                            <span style={{ fontSize: 10.5, padding: '1px 7px', borderRadius: 999, background: '#e0f2fe', color: '#0369a1', fontWeight: 700 }}>
                              Sin cama
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a', marginTop: 3 }}>
                          {formatNombrePaciente(p)}
                        </div>
                        <div style={{ fontSize: 11.5, color: '#64748b' }}>
                          {formatEdadPaciente(p)} • {formatSexoPaciente(p.sexo)}
                        </div>
                        {!compat.compatible && (
                          <div style={{ fontSize: 11, color: '#b91c1c', fontWeight: 600, marginTop: 3 }}>
                            🚫 {compat.razon}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={!compat.compatible || busy}
                        onClick={() => ejecutarAsignacion(camaModal, p, actualizarAreaModal)}
                        className="btn btn-primary"
                        style={{
                          fontSize: 12,
                          padding: '7px 14px',
                          background: compat.compatible ? '#0f3f2f' : '#94a3b8',
                          borderColor: compat.compatible ? '#0f3f2f' : '#94a3b8',
                          flexShrink: 0,
                        }}
                      >
                        {busy ? 'Asignando...' : p.cama_asignada ? 'Reasignar aquí' : 'Asignar aquí'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <div
              style={{
                padding: '12px 18px',
                borderTop: '1px solid #e2e8f0',
                background: '#fafafa',
                display: 'flex',
                justifyContent: 'flex-end',
              }}
            >
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setCamaModal(null)}
                disabled={Boolean(procesandoCamaId)}
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
