import { useState, useEffect, useRef, FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { encuentro, notasUrgencias, estudios } from '../../services/api';
import SelectorPersonalMedico from '../../components/SelectorPersonalMedico';
import SelectorFirmanteFormato, {
  FirmanteModo,
  esPacienteMenor,
  getFamiliarResponsableDefault,
  getFirmanteInicial,
} from '../../components/SelectorFirmanteFormato';
import PageLoader from '../../components/PageLoader';
import VolverExpedienteButton from '../../components/VolverExpedienteButton';
import { formatAreaNombre, formatEdadPaciente, formatNombrePaciente } from '../../utils/pacienteDisplay';
import {
  AlertTriangle,
  Save,
  FileText,
  Edit3,
  CheckCircle2,
  Trash2,
  Printer,
  FlaskConical,
} from 'lucide-react';
import { useToast } from '../../components/Toast';
import { useConfirm } from '../../components/ConfirmModal';

type TriageColor = 'rojo' | 'amarillo' | 'verde';

const TRIAGE_OPTIONS: Array<{
  value: TriageColor;
  label: string;
  desc: string;
  dot: string;
  bg: string;
  border: string;
  text: string;
}> = [
  {
    value: 'rojo',
    label: 'Rojo',
    desc: 'Urgencia inmediata',
    dot: '#dc2626',
    bg: '#fef2f2',
    border: '#ef4444',
    text: '#991b1b',
  },
  {
    value: 'amarillo',
    label: 'Amarillo',
    desc: 'Urgencia calificada',
    dot: '#eab308',
    bg: '#fefce8',
    border: '#eab308',
    text: '#854d0e',
  },
  {
    value: 'verde',
    label: 'Verde',
    desc: 'No urgente',
    dot: '#16a34a',
    bg: '#f0fdf4',
    border: '#22c55e',
    text: '#166534',
  },
];

function normalizeTriageColor(raw?: string | null): TriageColor {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'rojo') return 'rojo';
  if (val === 'verde') return 'verde';
  return 'amarillo';
}

const SECCIONES_URGENCIAS = [
  { id: 'urg-registro', num: '1', shortLabel: 'Registro y triage' },
  { id: 'urg-signos', num: '2', shortLabel: 'Responsable y signos' },
  { id: 'urg-anverso', num: '3', shortLabel: 'Anverso clínico' },
  { id: 'urg-reverso', num: '4', shortLabel: 'Reverso clínico' },
  { id: 'urg-firmas', num: '5', shortLabel: 'Firmas y personal' },
  { id: 'urg-historial', num: '6', shortLabel: 'Historial de notas' },
  { id: 'urg-estudios', num: '7', shortLabel: 'Estudios' },
];

export default function ConsultaUrgencias() {
  const { id } = useParams();
  const { showToast } = useToast();
  const { confirm } = useConfirm();
  const [encData, setEncData] = useState<any>(null);
  const [notas, setNotas] = useState<any[]>([]);
  const [estudiosList, setEstudiosList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingEstudio, setSavingEstudio] = useState(false);
  const [editingNotaId, setEditingNotaId] = useState<number | null>(null);
  const [modoFirmante, setModoFirmante] = useState<FirmanteModo>('paciente');
  const [activeSection, setActiveSection] = useState<string>(SECCIONES_URGENCIAS[0].id);
  const navRef = useRef<HTMLElement>(null);

  const [form, setForm] = useState({
    folio: '',
    unidad_medica: 'Hospital General San Felipe del Progreso',
    fecha_registro: new Date().toISOString().substring(0, 10),
    hora_registro: new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false }),
    codigo_triage: 'Urgencia Calificada',
    triage_color: 'amarillo' as TriageColor,
    procedencia: '',
    urgencia_calificada_bool: true,
    responsable_nombre: '',
    responsable_parentesco: '',
    responsable_domicilio: '',
    responsable_telefono: '',
    fecha_hora_atencion: new Date().toISOString().substring(0, 16),
    ta: '',
    temp: '',
    fr: '',
    fc: '',
    peso: '',
    talla: '',
    motivo_consulta: '',
    antecedentes: '',
    padecimiento_actual: '',
    ef_urgencias: '',
    diagnosticos_presuncionales: '',
    analisis_pronosticos: '',
    tratamiento_plan: '',
    observaciones_estudios: '',
    destino_paciente: '',
    familiar_nombre: '',
    medico_nombre: '',
    medico_cedula: '',
  });

  const [estudioForm, setEstudioForm] = useState({
    tipo_estudio: 'laboratorio',
    nombre_estudio: '',
    indicacion: '',
  });

  useEffect(() => {
    loadData();
  }, [id]);

  // Seguimiento de sección visible (scrollspy nativo + respaldo IntersectionObserver y aria-current)
  useEffect(() => {
    if (loading || !encData) return;
    const scrollRoot = document.querySelector<HTMLElement>('.main-content');
    const sectionEls = SECCIONES_URGENCIAS.map((s) => document.getElementById(s.id)).filter(
      (el): el is HTMLElement => Boolean(el)
    );
    if (sectionEls.length === 0) return;

    const supportsNative =
      typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('scroll-target-group: auto');

    if (supportsNative && navRef.current) {
      const syncFromNative = () => {
        const current = navRef.current?.querySelector<HTMLAnchorElement>('a:target-current');
        const href = current?.getAttribute('href');
        if (href && href.startsWith('#')) {
          setActiveSection(href.slice(1));
        }
      };
      syncFromNative();
      const target = scrollRoot || document;
      target.addEventListener('scrollend', syncFromNative);
      return () => target.removeEventListener('scrollend', syncFromNative);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0 && visible[0].target.id) {
          setActiveSection(visible[0].target.id);
        }
      },
      {
        root: scrollRoot || null,
        rootMargin: '-20% 0px -65% 0px',
        threshold: 0,
      }
    );

    sectionEls.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [loading, encData]);

  async function loadData() {
    try {
      const [encRes, notasRes, estudiosRes] = await Promise.all([
        encuentro.get(parseInt(id!)),
        notasUrgencias.list(parseInt(id!)),
        estudios.list(parseInt(id!)),
      ]);

      if (encRes.success) {
        setEncData(encRes.data);
        const p = encRes.data;
        const famDef = getFamiliarResponsableDefault(p);
        const firmante = getFirmanteInicial(p, null, null, 'paciente');
        setModoFirmante(firmante.modo);
        setForm((prev) => ({
          ...prev,
          folio: prev.folio || p.expediente_clinico || '',
          procedencia: prev.procedencia || p.domicilio_municipio || 'San Felipe del Progreso',
          responsable_nombre: prev.responsable_nombre || famDef.nombre || '',
          responsable_parentesco: prev.responsable_parentesco || p.tutor_parentesco || p.contacto_emergencia_parentesco || '',
          responsable_domicilio: prev.responsable_domicilio || p.domicilio || '',
          responsable_telefono: prev.responsable_telefono || p.tutor_telefono || p.contacto_emergencia_telefono || p.telefono || '',
          familiar_nombre: prev.familiar_nombre || firmante.nombre || '',
          antecedentes: prev.antecedentes || p.antecedentes_patologicos || '',
          ta: prev.ta || p.presion_arterial || '',
          temp: prev.temp || (p.temperatura ? String(p.temperatura) : ''),
          fr: prev.fr || (p.frecuencia_respiratoria ? String(p.frecuencia_respiratoria) : ''),
          fc: prev.fc || (p.frecuencia_cardiaca ? String(p.frecuencia_cardiaca) : ''),
          peso: prev.peso || (p.peso ? String(p.peso) : ''),
          talla: prev.talla || (p.talla ? String(p.talla) : ''),
        }));
      }
      if (notasRes.success) setNotas(notasRes.data);
      if (estudiosRes.success) setEstudiosList(estudiosRes.data);
    } catch {
      // Ignorar error de carga
    } finally {
      setLoading(false);
    }
  }

  function formatearFecha(fecha: string): string {
    if (!fecha) return '—';
    return new Date(fecha).toLocaleDateString('es-MX', {
      year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
    });
  }

  function scrollToSection(sectionId: string) {
    setActiveSection(sectionId);
    const el = document.getElementById(sectionId);
    if (!el) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    el.focus({ preventScroll: true });
  }

  function handleJumpToSection(e: React.MouseEvent<HTMLAnchorElement>, sectionId: string) {
    e.preventDefault();
    scrollToSection(sectionId);
  }

  function handleStartEditNota(nota: any) {
    setEditingNotaId(nota.id_nota_urgencias);
    const firmante = getFirmanteInicial(encData, nota.familiar_nombre, null, 'paciente');
    setModoFirmante(firmante.modo);
    setForm({
      folio: nota.folio || '',
      unidad_medica: nota.unidad_medica || 'Hospital General San Felipe del Progreso',
      fecha_registro: nota.fecha_registro ? String(nota.fecha_registro).substring(0, 10) : new Date().toISOString().substring(0, 10),
      hora_registro: nota.hora_registro || '12:00',
      codigo_triage: nota.codigo_triage || 'Urgencia Calificada',
      triage_color: normalizeTriageColor(nota.triage_color),
      procedencia: nota.procedencia || encData?.domicilio_municipio || '',
      urgencia_calificada_bool: nota.urgencia_calificada_bool !== false,
      responsable_nombre: nota.responsable_nombre || '',
      responsable_parentesco: nota.responsable_parentesco || '',
      responsable_domicilio: nota.responsable_domicilio || '',
      responsable_telefono: nota.responsable_telefono || '',
      fecha_hora_atencion: nota.fecha_hora_atencion ? String(nota.fecha_hora_atencion).substring(0, 16) : new Date().toISOString().substring(0, 16),
      ta: nota.ta || '',
      temp: nota.temp ? String(nota.temp) : '',
      fr: nota.fr ? String(nota.fr) : '',
      fc: nota.fc ? String(nota.fc) : '',
      peso: nota.peso ? String(nota.peso) : '',
      talla: nota.talla ? String(nota.talla) : '',
      motivo_consulta: nota.motivo_consulta || '',
      antecedentes: nota.antecedentes || '',
      padecimiento_actual: nota.padecimiento_actual || nota.evolucion || '',
      ef_urgencias: nota.ef_urgencias || nota.exploracion_fisica || '',
      diagnosticos_presuncionales: nota.diagnosticos_presuncionales || nota.diagnostico || '',
      analisis_pronosticos: nota.analisis_pronosticos || '',
      tratamiento_plan: nota.tratamiento_plan || nota.plan || '',
      observaciones_estudios: nota.observaciones_estudios || nota.resultados_estudios || '',
      destino_paciente: nota.destino_paciente || '',
      familiar_nombre: firmante.nombre,
      medico_nombre: nota.medico_nombre || '',
      medico_cedula: nota.medico_cedula || '',
    });
    scrollToSection('urg-registro');
  }

  function handleCancelEditNota() {
    setEditingNotaId(null);
    const famDef = getFamiliarResponsableDefault(encData);
    const firmante = getFirmanteInicial(encData, null, null, 'paciente');
    setModoFirmante(firmante.modo);
    setForm({
      folio: encData?.expediente_clinico || '',
      unidad_medica: 'Hospital General San Felipe del Progreso',
      fecha_registro: new Date().toISOString().substring(0, 10),
      hora_registro: new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false }),
      codigo_triage: 'Urgencia Calificada',
      triage_color: 'amarillo',
      procedencia: encData?.domicilio_municipio || 'San Felipe del Progreso',
      urgencia_calificada_bool: true,
      responsable_nombre: famDef.nombre || '',
      responsable_parentesco: encData?.tutor_parentesco || encData?.contacto_emergencia_parentesco || '',
      responsable_domicilio: encData?.domicilio || '',
      responsable_telefono: encData?.tutor_telefono || encData?.contacto_emergencia_telefono || encData?.telefono || '',
      fecha_hora_atencion: new Date().toISOString().substring(0, 16),
      ta: encData?.presion_arterial || '',
      temp: encData?.temperatura ? String(encData.temperatura) : '',
      fr: encData?.frecuencia_respiratoria ? String(encData.frecuencia_respiratoria) : '',
      fc: encData?.frecuencia_cardiaca ? String(encData.frecuencia_cardiaca) : '',
      peso: encData?.peso ? String(encData.peso) : '',
      talla: encData?.talla ? String(encData.talla) : '',
      motivo_consulta: '',
      antecedentes: encData?.antecedentes_patologicos || '',
      padecimiento_actual: '',
      ef_urgencias: '',
      diagnosticos_presuncionales: '',
      analisis_pronosticos: '',
      tratamiento_plan: '',
      observaciones_estudios: '',
      destino_paciente: '',
      familiar_nombre: firmante.nombre,
      medico_nombre: '',
      medico_cedula: '',
    });
  }

  async function handlePrintPDF() {
    const { isEffectiveOffline, emitOfflineEvent } = await import('../../utils/offlineStore');
    if (isEffectiveOffline()) {
      emitOfflineEvent('offline:pdf-blocked', { tipo: 'urgencias' });
      return;
    }
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`/api/pacientes/encuentros/${id}/pdf/urgencias`, {
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) throw new Error('Error al generar el documento PDF.');
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      window.open(url, '_blank');
    } catch (err: any) {
      showToast(err.message || 'Error al descargar PDF.', 'error');
    }
  }

  async function handleDeleteNota(notaId: number) {
    const ok = await confirm({
      title: '¿Eliminar nota de urgencias?',
      message: 'Esta acción eliminará de forma permanente esta nota de urgencias del expediente.',
      confirmText: 'Eliminar nota',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await notasUrgencias.remove(notaId);
      setNotas((prev) => prev.filter((n) => n.id_nota_urgencias !== notaId));
      showToast('Nota de urgencias eliminada correctamente.', 'success');
      if (editingNotaId === notaId) {
        handleCancelEditNota();
      }
      loadData();
    } catch (err: any) {
      showToast(err.message || 'Error al eliminar nota de urgencias.', 'error');
    }
  }

  async function handleSaveNota(e: FormEvent) {
    e.preventDefault();
    if (!form.motivo_consulta.trim() && !form.padecimiento_actual.trim()) {
      showToast('El motivo de la consulta o el padecimiento actual es requerido.', 'warning');
      scrollToSection('urg-anverso');
      return;
    }
    const nombreFirmaLimpio = form.familiar_nombre.trim().toUpperCase();
    const nombrePac = formatNombrePaciente(encData);
    if (esPacienteMenor(encData) && nombreFirmaLimpio && nombrePac !== '--' && nombreFirmaLimpio === nombrePac) {
      showToast('En pacientes menores de edad, debe firmar de enterado el padre, madre, tutor o familiar responsable.', 'warning');
      scrollToSection('urg-firmas');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        responsable_nombre: form.responsable_nombre.trim().toUpperCase(),
        familiar_nombre: nombreFirmaLimpio,
        triage_color: normalizeTriageColor(form.triage_color),
        evolucion: form.padecimiento_actual || form.motivo_consulta || 'Atención inicial de urgencias',
        diagnostico: form.diagnosticos_presuncionales,
        plan: form.tratamiento_plan,
        resultados_estudios: form.observaciones_estudios,
      };

      if (editingNotaId) {
        const res = await notasUrgencias.update(editingNotaId, payload);
        const updated = res?.data || { ...payload, id_nota_urgencias: editingNotaId };
        setNotas((prev) => prev.map((n) => (n.id_nota_urgencias === editingNotaId ? { ...n, ...updated } : n)));
        showToast('Nota de urgencias actualizada exitosamente.', 'success');
        setEditingNotaId(null);
      } else {
        const res = await notasUrgencias.create(parseInt(id!), payload);
        const created = res?.data || {
          ...payload,
          id_nota_urgencias: Date.now(),
          fecha_hora_registro: new Date().toISOString(),
        };
        setNotas((prev) => [...prev, created]);
        showToast('Nota de urgencias guardada exitosamente.', 'success');
      }
      handleCancelEditNota();
      loadData();
    } catch (err: any) {
      showToast(err.message || 'Error al guardar nota de urgencias.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveEstudio(e: FormEvent) {
    e.preventDefault();
    if (!estudioForm.nombre_estudio.trim()) {
      showToast('El nombre del estudio es requerido.', 'warning');
      return;
    }
    setSavingEstudio(true);
    try {
      const res = await estudios.create(parseInt(id!), estudioForm);
      const created = res?.data || {
        ...estudioForm,
        id_orden: Date.now(),
        fecha_solicitud: new Date().toISOString(),
      };
      setEstudiosList((prev) => [...prev, created]);
      showToast('Estudio registrado exitosamente.', 'success');
      setEstudioForm({ tipo_estudio: 'laboratorio', nombre_estudio: '', indicacion: '' });
      loadData();
    } catch (err: any) {
      showToast(err.message || 'Error al registrar estudio.', 'error');
    } finally {
      setSavingEstudio(false);
    }
  }

  if (loading) {
    return <PageLoader label="Cargando hoja de urgencias..." />;
  }

  if (!encData) {
    return <div className="empty-state"><p>Encuentro no encontrado</p></div>;
  }

  return (
    <div>
      <div className="modulo-header-sticky">
        <div>
          <VolverExpedienteButton pacienteId={encData.id_paciente} encuentroId={id} />
          <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8, fontSize: 20 }}>
            <AlertTriangle size={24} color="#0284c7" /> Hoja de Consulta de Urgencias (208C0101100000L-088-24)
          </h2>
          <div style={{ fontSize: 12, color: 'var(--text-light)', marginTop: 2 }}>
            <strong>Paciente:</strong> {encData.apellido_paterno} {encData.apellido_materno || ''} {encData.nombre} • <strong>Exp:</strong> {encData.expediente_clinico}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <button
            type="button"
            onClick={handlePrintPDF}
            className="btn btn-secondary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}
          >
            <Printer size={16} /> Imprimir Hoja Oficial (PDF)
          </button>
          <button
            type="submit"
            form="form-consulta-urgencias"
            className="btn btn-success"
            disabled={saving}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700 }}
          >
            <Save size={16} /> {saving ? 'Guardando...' : (editingNotaId ? 'Actualizar Nota' : 'Guardar y Certificar')}
          </button>
        </div>
      </div>

      <div className="patient-banner">
        <div className="banner-field">
          <span className="banner-label">Expediente</span>
          <span className="banner-value highlight">{encData.expediente_clinico}</span>
        </div>
        <div className="banner-separator" />
        <div className="banner-field">
          <span className="banner-label">CURP</span>
          <span className="banner-value" style={{ fontFamily: 'monospace', fontSize: 13 }}>{encData.curp || 'S/E'}</span>
        </div>
        <div className="banner-separator" />
        <div className="banner-field">
          <span className="banner-label">Nombre</span>
          <span className="banner-value" style={{ textTransform: 'uppercase' }}>{`${encData.nombre || ''} ${encData.apellido_paterno || ''} ${encData.apellido_materno || ''}`.trim().toUpperCase()}</span>
        </div>
        <div className="banner-separator" />
        <div className="banner-field">
          <span className="banner-label">Edad</span>
          <span className="banner-value">{formatEdadPaciente(encData)}</span>
        </div>
        <div className="banner-separator" />
        <div className="banner-field">
          <span className="banner-label">Encuentro</span>
          <span className="banner-value">#{encData.id_encuentro} — {formatAreaNombre(encData.servicio_actual || encData.area_ingreso)}</span>
        </div>
        <div className="banner-separator" />
        <div className="banner-field">
          <span className="banner-label">Cama</span>
          <span className="banner-value">{encData.cama_asignada ? `Ocupa: ${encData.cama_asignada}` : 'Sin cama'}</span>
        </div>
      </div>

      {editingNotaId && (
        <div
          style={{
            padding: '12px 16px',
            background: '#f0f9ff',
            border: '1px solid #7dd3fc',
            borderRadius: 10,
            marginBottom: 'var(--space-md)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#0369a1' }}>
            <CheckCircle2 size={18} color="#0284c7" />
            <span>
              <strong>Modo edición (Consulta #{editingNotaId}):</strong> Modificando los campos oficiales de la consulta seleccionada. Al guardar se sincronizará el PDF oficial.
            </span>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleCancelEditNota}
            style={{ background: '#ffffff', color: '#334155' }}
          >
            Cancelar edición
          </button>
        </div>
      )}

      {/* Índice rápido de salto en la misma ventana (todos los apartados visibles abajo) */}
      <nav
        ref={navRef}
        className="hc-section-nav"
        aria-label="Secciones de la hoja de consulta de urgencias"
      >
        {SECCIONES_URGENCIAS.map((sec) => {
          const isCurrent = activeSection === sec.id;
          const label =
            sec.id === 'urg-historial'
              ? `${sec.shortLabel} (${notas.length})`
              : sec.id === 'urg-estudios'
                ? `${sec.shortLabel} (${estudiosList.length})`
                : sec.shortLabel;
          return (
            <a
              key={sec.id}
              href={`#${sec.id}`}
              className={`hc-section-link ${isCurrent ? 'target-current' : ''}`}
              aria-current={isCurrent ? 'true' : undefined}
              onClick={(e) => handleJumpToSection(e, sec.id)}
            >
              <span className="hc-section-num" aria-hidden="true">{sec.num}</span>
              <span>{label}</span>
            </a>
          );
        })}
      </nav>

      <div className="hc-unified-form">
        <form id="form-consulta-urgencias" className="hc-unified-form" onSubmit={handleSaveNota}>
          {/* 1. REGISTRO Y TRIAGE */}
          <section
            id="urg-registro"
            tabIndex={-1}
            className="card hc-section-card"
            style={{ borderColor: editingNotaId ? '#0284c7' : undefined }}
          >
            <div className="card-header hc-section-header">
              <span className="hc-card-step" aria-hidden="true">1</span>
              <h3>{editingNotaId ? 'Registro y triage (Editando nota)' : 'Registro y clasificación de triage'}</h3>
            </div>
            <div className="card-body">
              <div className="form-grid">
                <div className="form-group">
                  <label htmlFor="urg-folio">Núm. folio (editable)</label>
                  <input
                    id="urg-folio"
                    name="folio"
                    type="text"
                    value={form.folio}
                    onChange={(e) => setForm((p) => ({ ...p, folio: e.target.value }))}
                    placeholder={encData?.expediente_clinico || 'Ej. URG-2026-001'}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    style={{ fontFamily: 'monospace' }}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="urg-fecha-registro">Fecha de registro</label>
                  <input
                    id="urg-fecha-registro"
                    name="fecha_registro"
                    type="date"
                    value={form.fecha_registro}
                    onChange={(e) => setForm((p) => ({ ...p, fecha_registro: e.target.value }))}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="urg-hora-registro">Hora de registro</label>
                  <input
                    id="urg-hora-registro"
                    name="hora_registro"
                    type="text"
                    value={form.hora_registro}
                    onChange={(e) => setForm((p) => ({ ...p, hora_registro: e.target.value }))}
                    placeholder="12:00"
                  />
                </div>
                <div className="form-group full-width">
                  <label htmlFor="urg-unidad-medica">Unidad médica</label>
                  <input
                    id="urg-unidad-medica"
                    name="unidad_medica"
                    type="text"
                    value={form.unidad_medica}
                    onChange={(e) => setForm((p) => ({ ...p, unidad_medica: e.target.value }))}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="urg-codigo-triage">Código de triage</label>
                  <select
                    id="urg-codigo-triage"
                    name="codigo_triage"
                    value={form.codigo_triage}
                    onChange={(e) => setForm((p) => ({ ...p, codigo_triage: e.target.value }))}
                  >
                    <option value="Urgencia Inmediata">Urgencia inmediata</option>
                    <option value="Urgencia Calificada">Urgencia calificada</option>
                    <option value="Urgencia Sentida">Urgencia sentida</option>
                  </select>
                </div>
                <div className="form-group">
                  <label htmlFor="urg-procedencia">Procedencia</label>
                  <input
                    id="urg-procedencia"
                    name="procedencia"
                    type="text"
                    value={form.procedencia}
                    onChange={(e) => setForm((p) => ({ ...p, procedencia: e.target.value }))}
                    placeholder="Municipio o población de residencia"
                  />
                </div>
                <div className="form-group">
                  <fieldset className="urg-inline-fieldset">
                    <legend className="urg-fieldset-legend">Urgencia calificada</legend>
                    <div style={{ display: 'flex', gap: 20, marginTop: 6 }}>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 500, cursor: 'pointer' }}>
                        <input
                          type="radio"
                          name="urgencia_calificada"
                          checked={form.urgencia_calificada_bool === true}
                          onChange={() => setForm((p) => ({ ...p, urgencia_calificada_bool: true }))}
                        /> Sí
                      </label>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 500, cursor: 'pointer' }}>
                        <input
                          type="radio"
                          name="urgencia_calificada"
                          checked={form.urgencia_calificada_bool === false}
                          onChange={() => setForm((p) => ({ ...p, urgencia_calificada_bool: false }))}
                        /> No
                      </label>
                    </div>
                  </fieldset>
                </div>

                {/* Color de triage: únicamente Rojo, Amarillo y Verde */}
                <div className="form-group full-width">
                  <fieldset className="urg-inline-fieldset">
                    <legend className="urg-fieldset-legend">Color de triage (Rojo / Amarillo / Verde)</legend>
                    <div className="triage-radio-grid">
                      {TRIAGE_OPTIONS.map((opt) => {
                        const selected = form.triage_color === opt.value;
                        return (
                          <label
                            key={opt.value}
                            htmlFor={`urg-triage-${opt.value}`}
                            className={`triage-radio-card ${selected ? 'is-selected' : ''}`}
                            style={{
                              background: selected ? opt.bg : '#ffffff',
                              borderColor: selected ? opt.border : '#cbd5e1',
                              color: selected ? opt.text : '#334155',
                            }}
                          >
                            <input
                              id={`urg-triage-${opt.value}`}
                              type="radio"
                              name="triage_color"
                              value={opt.value}
                              checked={selected}
                              onChange={() =>
                                setForm((p) => ({
                                  ...p,
                                  triage_color: opt.value,
                                  codigo_triage:
                                    opt.value === 'rojo'
                                      ? 'Urgencia Inmediata'
                                      : opt.value === 'amarillo'
                                        ? 'Urgencia Calificada'
                                        : 'Urgencia Sentida',
                                }))
                              }
                            />
                            <span
                              className="triage-color-dot"
                              style={{ background: opt.dot }}
                              aria-hidden="true"
                            />
                            <span className="triage-radio-copy">
                              <strong>{opt.label}</strong>
                              <small>{opt.desc}</small>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                </div>
              </div>
            </div>
          </section>

          {/* 2. RESPONSABLE Y SIGNOS VITALES */}
          <section id="urg-signos" tabIndex={-1} className="card hc-section-card">
            <div className="card-header hc-section-header">
              <span className="hc-card-step" aria-hidden="true">2</span>
              <h3>Responsable del paciente y signos vitales</h3>
            </div>
            <div className="card-body">
              <div className="form-grid">
                <div className="form-group full-width" style={{ borderBottom: '1px solid #e2e8f0', paddingBottom: 8, marginBottom: 4 }}>
                  <h4 style={{ margin: 0, color: '#334155', fontSize: 13.5 }}>Responsable de la o del paciente</h4>
                </div>
                <div className="form-group">
                  <label htmlFor="urg-resp-nombre">Nombre de la o del responsable</label>
                  <input
                    id="urg-resp-nombre"
                    name="responsable_nombre"
                    type="text"
                    value={form.responsable_nombre}
                    onChange={(e) => setForm((p) => ({ ...p, responsable_nombre: e.target.value.toUpperCase() }))}
                    placeholder="NOMBRE Y APELLIDOS DEL RESPONSABLE"
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="urg-resp-parentesco">Parentesco con la o el paciente</label>
                  <input
                    id="urg-resp-parentesco"
                    name="responsable_parentesco"
                    type="text"
                    value={form.responsable_parentesco}
                    onChange={(e) => setForm((p) => ({ ...p, responsable_parentesco: e.target.value }))}
                    placeholder="Ej. Padre, madre, tutor, hermano"
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="urg-resp-tel">Teléfono</label>
                  <input
                    id="urg-resp-tel"
                    name="responsable_telefono"
                    type="tel"
                    value={form.responsable_telefono}
                    onChange={(e) => setForm((p) => ({ ...p, responsable_telefono: e.target.value }))}
                    placeholder="10 dígitos"
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="urg-fecha-atencion">Fecha y hora de atención</label>
                  <input
                    id="urg-fecha-atencion"
                    name="fecha_hora_atencion"
                    type="datetime-local"
                    value={form.fecha_hora_atencion}
                    onChange={(e) => setForm((p) => ({ ...p, fecha_hora_atencion: e.target.value }))}
                  />
                </div>
                <div className="form-group full-width">
                  <label htmlFor="urg-resp-domicilio">Domicilio</label>
                  <input
                    id="urg-resp-domicilio"
                    name="responsable_domicilio"
                    type="text"
                    value={form.responsable_domicilio}
                    onChange={(e) => setForm((p) => ({ ...p, responsable_domicilio: e.target.value }))}
                    placeholder="Calle, número, localidad y municipio"
                  />
                </div>

                <div className="form-group full-width" style={{ borderBottom: '1px solid #e2e8f0', paddingBottom: 8, marginTop: 8, marginBottom: 4 }}>
                  <h4 style={{ margin: 0, color: '#334155', fontSize: 13.5 }}>Signos vitales</h4>
                </div>
                <div className="form-group">
                  <label htmlFor="urg-ta">Tensión arterial (T/A)</label>
                  <input
                    id="urg-ta"
                    name="ta"
                    type="text"
                    value={form.ta}
                    onChange={(e) => setForm((p) => ({ ...p, ta: e.target.value }))}
                    placeholder="120/80 mmHg"
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="urg-temp">Temperatura (°C)</label>
                  <input
                    id="urg-temp"
                    name="temp"
                    type="text"
                    value={form.temp}
                    onChange={(e) => setForm((p) => ({ ...p, temp: e.target.value }))}
                    placeholder="36.5"
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="urg-fr">Frecuencia respiratoria (rpm)</label>
                  <input
                    id="urg-fr"
                    name="fr"
                    type="text"
                    value={form.fr}
                    onChange={(e) => setForm((p) => ({ ...p, fr: e.target.value }))}
                    placeholder="18"
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="urg-fc">Frecuencia cardíaca (lpm)</label>
                  <input
                    id="urg-fc"
                    name="fc"
                    type="text"
                    value={form.fc}
                    onChange={(e) => setForm((p) => ({ ...p, fc: e.target.value }))}
                    placeholder="75"
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="urg-peso">Peso (kg)</label>
                  <input
                    id="urg-peso"
                    name="peso"
                    type="text"
                    value={form.peso}
                    onChange={(e) => setForm((p) => ({ ...p, peso: e.target.value }))}
                    placeholder="70.5"
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="urg-talla">Talla (cm)</label>
                  <input
                    id="urg-talla"
                    name="talla"
                    type="text"
                    value={form.talla}
                    onChange={(e) => setForm((p) => ({ ...p, talla: e.target.value }))}
                    placeholder="165"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* 3. ANVERSO CLÍNICO */}
          <section id="urg-anverso" tabIndex={-1} className="card hc-section-card">
            <div className="card-header hc-section-header">
              <span className="hc-card-step" aria-hidden="true">3</span>
              <h3>Anverso clínico (Motivo, antecedentes y padecimiento actual)</h3>
            </div>
            <div className="card-body">
              <div className="form-grid">
                <div className="form-group full-width">
                  <label htmlFor="urg-motivo">III. Motivo de la consulta <span aria-hidden="true">*</span></label>
                  <textarea
                    id="urg-motivo"
                    name="motivo_consulta"
                    value={form.motivo_consulta}
                    onChange={(e) => setForm((p) => ({ ...p, motivo_consulta: e.target.value }))}
                    placeholder="Estado traumático o motivo por el que acude a urgencias..."
                    rows={3}
                    required
                  />
                </div>
                <div className="form-group full-width">
                  <label htmlFor="urg-antecedentes">IV. Antecedentes</label>
                  <textarea
                    id="urg-antecedentes"
                    name="antecedentes"
                    value={form.antecedentes}
                    onChange={(e) => setForm((p) => ({ ...p, antecedentes: e.target.value }))}
                    placeholder="Padecimientos previos, crónicos, quirúrgicos o alergias..."
                    rows={3}
                  />
                </div>
                <div className="form-group full-width">
                  <label htmlFor="urg-padecimiento">V. Padecimiento actual</label>
                  <textarea
                    id="urg-padecimiento"
                    name="padecimiento_actual"
                    value={form.padecimiento_actual}
                    onChange={(e) => setForm((p) => ({ ...p, padecimiento_actual: e.target.value }))}
                    placeholder="Descripción cronológica detallada de los síntomas agudos..."
                    rows={4}
                  />
                </div>
              </div>
            </div>
          </section>

          {/* 4. REVERSO CLÍNICO */}
          <section id="urg-reverso" tabIndex={-1} className="card hc-section-card">
            <div className="card-header hc-section-header">
              <span className="hc-card-step" aria-hidden="true">4</span>
              <h3>Reverso clínico (Exploración, diagnóstico, pronóstico y tratamiento)</h3>
            </div>
            <div className="card-body">
              <div className="form-grid">
                <div className="form-group full-width">
                  <label htmlFor="urg-ef">VI. Exploración física</label>
                  <textarea
                    id="urg-ef"
                    name="ef_urgencias"
                    value={form.ef_urgencias}
                    onChange={(e) => setForm((p) => ({ ...p, ef_urgencias: e.target.value }))}
                    placeholder="Hallazgos físicos, exploración por sistemas, estado neurológico..."
                    rows={3}
                  />
                </div>
                <div className="form-group full-width">
                  <label htmlFor="urg-diagnosticos">VII. Diagnóstico(s) presuncional(es) (Principal y otros)</label>
                  <textarea
                    id="urg-diagnosticos"
                    name="diagnosticos_presuncionales"
                    value={form.diagnosticos_presuncionales}
                    onChange={(e) => setForm((p) => ({ ...p, diagnosticos_presuncionales: e.target.value }))}
                    placeholder="Diagnóstico principal y diagnósticos secundarios..."
                    rows={3}
                  />
                </div>
                <div className="form-group full-width">
                  <label htmlFor="urg-analisis">VIII. Análisis y pronósticos</label>
                  <textarea
                    id="urg-analisis"
                    name="analisis_pronosticos"
                    value={form.analisis_pronosticos}
                    onChange={(e) => setForm((p) => ({ ...p, analisis_pronosticos: e.target.value }))}
                    placeholder="Razonamiento clínico y pronóstico para la vida y función..."
                    rows={3}
                  />
                </div>
                <div className="form-group full-width">
                  <label htmlFor="urg-tratamiento">IX. Tratamiento y plan</label>
                  <textarea
                    id="urg-tratamiento"
                    name="tratamiento_plan"
                    value={form.tratamiento_plan}
                    onChange={(e) => setForm((p) => ({ ...p, tratamiento_plan: e.target.value }))}
                    placeholder="Tratamientos aplicados, medicamentos, dosis, plan terapéutico..."
                    rows={3}
                  />
                </div>
                <div className="form-group full-width">
                  <label htmlFor="urg-observaciones">X. Observaciones y estudios (Destino del paciente)</label>
                  <textarea
                    id="urg-observaciones"
                    name="observaciones_estudios"
                    value={form.observaciones_estudios}
                    onChange={(e) => setForm((p) => ({ ...p, observaciones_estudios: e.target.value }))}
                    placeholder="Resultados de estudios, conducta a seguir, alta, hospitalización o traslado..."
                    rows={3}
                  />
                </div>
              </div>
            </div>
          </section>

          {/* 5. FIRMAS Y PERSONAL MÉDICO */}
          <section id="urg-firmas" tabIndex={-1} className="card hc-section-card">
            <div className="card-header hc-section-header">
              <span className="hc-card-step" aria-hidden="true">5</span>
              <h3>Firmas oficiales y personal médico</h3>
            </div>
            <div className="card-body">
              <div className="form-grid">
                <div className="form-group full-width">
                  <SelectorFirmanteFormato
                    paciente={
                      encData
                        ? {
                            ...encData,
                            contacto_emergencia_nombre:
                              form.responsable_nombre.trim() || encData.contacto_emergencia_nombre,
                          }
                        : encData
                    }
                    modo={modoFirmante}
                    nombre={form.familiar_nombre}
                    showParentesco={false}
                    required={false}
                    nombreInputName="familiar_nombre"
                    legendText="¿Quién firmará de enterado en la nota de urgencias?"
                    onChange={({ modo, nombre }) => {
                      setModoFirmante(modo);
                      setForm((p) => ({ ...p, familiar_nombre: nombre }));
                    }}
                  />
                </div>
                <div className="form-group">
                  <SelectorPersonalMedico
                    label="Nombre del personal médico"
                    nombre={form.medico_nombre}
                    cedula={form.medico_cedula}
                    onChange={(nom, ced) => {
                      setForm((p) => ({
                        ...p,
                        medico_nombre: nom,
                        ...(ced !== undefined ? { medico_cedula: ced } : {}),
                      }));
                    }}
                    placeholder="-- Seleccione personal médico de urgencias --"
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="urg-medico-cedula">Cédula profesional</label>
                  <input
                    id="urg-medico-cedula"
                    name="medico_cedula"
                    type="text"
                    value={form.medico_cedula}
                    onChange={(e) => setForm((p) => ({ ...p, medico_cedula: e.target.value }))}
                    placeholder="Cédula profesional médica"
                  />
                </div>
                <div className="form-group full-width" style={{ marginTop: 6, padding: '10px 14px', background: '#f8fafc', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 12, color: '#334155', lineHeight: 1.4 }}>
                  <strong>Firma autógrafa obligatoria:</strong> Conforme a la NOM-004-SSA3-2012, las firmas físicas del personal médico tratante y familiar responsable deben plasmarse de puño y letra al imprimir el formato oficial. No está permitido firmar digitalmente.
                </div>
              </div>
            </div>
          </section>

          <div className="form-actions-bar" style={{ justifyContent: 'flex-end' }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {editingNotaId && (
                <button type="button" className="btn btn-secondary" onClick={handleCancelEditNota}>
                  Cancelar edición
                </button>
              )}
              <button type="submit" className="btn btn-success" disabled={saving}>
                {saving ? 'Guardando...' : (editingNotaId ? <><Save size={14} /> Actualizar nota</> : <><Save size={14} /> Guardar consulta</>)}
              </button>
            </div>
          </div>
        </form>

        {/* 6. HISTORIAL DE NOTAS DE URGENCIAS */}
        <section id="urg-historial" tabIndex={-1} className="card hc-section-card">
          <div className="card-header hc-section-header">
            <span className="hc-card-step" aria-hidden="true">6</span>
            <h3>Historial de notas de urgencias ({notas.length})</h3>
          </div>
          <div className="card-body">
            {notas.length === 0 ? (
              <div className="empty-state" style={{ padding: '20px 12px' }}>
                <p>No hay notas de urgencias registradas en este encuentro.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
                {notas.map((nota) => {
                  const colorNorm = normalizeTriageColor(nota.triage_color);
                  return (
                    <div
                      key={nota.id_nota_urgencias}
                      style={{
                        border: '1px solid var(--border)',
                        borderRadius: 'var(--radius-lg)',
                        overflow: 'hidden',
                        background: '#ffffff',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: 8,
                          padding: '10px 14px',
                          background: '#f8faf9',
                          borderBottom: '1px solid var(--border)',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                          <strong style={{ fontSize: 14 }}>
                            Consulta #{nota.id_nota_urgencias} {nota.folio ? `— Folio: ${nota.folio}` : ''}
                          </strong>
                          {nota.triage_color && (
                            <span className={`badge badge-triage-${colorNorm}`}>
                              Triage {colorNorm}
                            </span>
                          )}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontSize: 12, color: 'var(--text-light)' }}>
                            {formatearFecha(nota.fecha_hora_registro || nota.fecha_hora_atencion)}
                          </span>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleStartEditNota(nota)}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 8px', fontSize: 11, color: '#0284c7', fontWeight: 600 }}
                          >
                            <Edit3 size={12} /> Editar
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => handleDeleteNota(nota.id_nota_urgencias)}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 8px', fontSize: 11 }}
                          >
                            <Trash2 size={12} /> Eliminar
                          </button>
                        </div>
                      </div>
                      <div style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {nota.motivo_consulta && (
                          <div>
                            <strong style={{ fontSize: 11.5, color: 'var(--text-light)' }}>MOTIVO DE LA CONSULTA:</strong>
                            <p style={{ margin: '3px 0 0' }}>{nota.motivo_consulta}</p>
                          </div>
                        )}
                        {(nota.padecimiento_actual || nota.evolucion) && (
                          <div>
                            <strong style={{ fontSize: 11.5, color: 'var(--text-light)' }}>PADECIMIENTO ACTUAL / EVOLUCIÓN:</strong>
                            <p style={{ margin: '3px 0 0' }}>{nota.padecimiento_actual || nota.evolucion}</p>
                          </div>
                        )}
                        {(nota.exploracion_fisica || nota.ef_urgencias) && (
                          <div>
                            <strong style={{ fontSize: 11.5, color: 'var(--text-light)' }}>EXPLORACIÓN FÍSICA:</strong>
                            <p style={{ margin: '3px 0 0' }}>{nota.exploracion_fisica || nota.ef_urgencias}</p>
                          </div>
                        )}
                        {(nota.diagnosticos_presuncionales || nota.diagnostico) && (
                          <div>
                            <strong style={{ fontSize: 11.5, color: 'var(--text-light)' }}>DIAGNÓSTICO:</strong>
                            <p style={{ margin: '3px 0 0' }}>{nota.diagnosticos_presuncionales || nota.diagnostico}</p>
                          </div>
                        )}
                        {(nota.tratamiento_plan || nota.plan) && (
                          <div>
                            <strong style={{ fontSize: 11.5, color: 'var(--text-light)' }}>PLAN Y TRATAMIENTO:</strong>
                            <p style={{ margin: '3px 0 0' }}>{nota.tratamiento_plan || nota.plan}</p>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* 7. ESTUDIOS SOLICITADOS Y NUEVA SOLICITUD */}
        <section id="urg-estudios" tabIndex={-1} className="card hc-section-card">
          <div className="card-header hc-section-header">
            <span className="hc-card-step" aria-hidden="true">7</span>
            <h3>Estudios solicitados en urgencias ({estudiosList.length})</h3>
          </div>
          <div className="card-body">
            {estudiosList.length > 0 && (
              <div className="table-container" style={{ marginBottom: 'var(--space-lg)' }}>
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Tipo</th>
                      <th scope="col">Nombre</th>
                      <th scope="col">Indicación</th>
                      <th scope="col">Resultados</th>
                      <th scope="col">Fecha</th>
                    </tr>
                  </thead>
                  <tbody>
                    {estudiosList.map((est) => (
                      <tr key={est.id_orden}>
                        <td><span className="badge badge-info">{est.tipo_estudio}</span></td>
                        <td><strong>{est.nombre_estudio}</strong></td>
                        <td>{est.indicacion || '—'}</td>
                        <td>
                          {est.resultados ? (
                            <span>{est.resultados}</span>
                          ) : (
                            <span style={{ color: 'var(--text-light)', fontStyle: 'italic' }}>Pendiente</span>
                          )}
                        </td>
                        <td style={{ fontSize: 12 }}>{formatearFecha(est.fecha_solicitud)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <form
              onSubmit={handleSaveEstudio}
              style={{
                padding: '14px',
                background: '#f8faf9',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-lg)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, color: '#0f3f2f' }}>
                <FlaskConical size={16} aria-hidden="true" />
                <strong style={{ fontSize: 13.5 }}>Solicitar nuevo estudio</strong>
              </div>
              <div className="form-grid">
                <div className="form-group">
                  <label htmlFor="urg-estudio-tipo">Tipo de estudio <span aria-hidden="true">*</span></label>
                  <select
                    id="urg-estudio-tipo"
                    name="tipo_estudio"
                    value={estudioForm.tipo_estudio}
                    onChange={(e) => setEstudioForm((p) => ({ ...p, tipo_estudio: e.target.value }))}
                  >
                    <option value="laboratorio">Laboratorio</option>
                    <option value="gabinete">Gabinete</option>
                    <option value="imagenologia">Imagenología</option>
                  </select>
                </div>
                <div className="form-group">
                  <label htmlFor="urg-estudio-nombre">Nombre del estudio <span aria-hidden="true">*</span></label>
                  <input
                    id="urg-estudio-nombre"
                    name="nombre_estudio"
                    value={estudioForm.nombre_estudio}
                    onChange={(e) => setEstudioForm((p) => ({ ...p, nombre_estudio: e.target.value }))}
                    placeholder="Ej. Hemograma, USG obstétrico, Rx tórax..."
                    required
                  />
                </div>
                <div className="form-group full-width">
                  <label htmlFor="urg-estudio-indicacion">Indicación o justificación</label>
                  <textarea
                    id="urg-estudio-indicacion"
                    name="indicacion"
                    value={estudioForm.indicacion}
                    onChange={(e) => setEstudioForm((p) => ({ ...p, indicacion: e.target.value }))}
                    placeholder="Motivo por el cual se solicita el estudio..."
                    rows={2}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
                <button type="submit" className="btn btn-primary" disabled={savingEstudio}>
                  {savingEstudio ? 'Registrando...' : <><FileText size={14} /> Registrar estudio</>}
                </button>
              </div>
            </form>
          </div>
        </section>
      </div>
    </div>
  );
}
