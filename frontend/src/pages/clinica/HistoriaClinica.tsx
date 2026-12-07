import { useState, useEffect, useRef, FormEvent } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { encuentro, historiaClinica } from '../../services/api';
import SelectorPersonalMedico from '../../components/SelectorPersonalMedico';
import VolverExpedienteButton from '../../components/VolverExpedienteButton';
import { formatAreaNombre, formatEdadPaciente } from '../../utils/pacienteDisplay';
import { FileText, Save, CheckCircle2, Trash2, Printer } from 'lucide-react';
import { useToast } from '../../components/Toast';
import { useConfirm } from '../../components/ConfirmModal';

const APARATOS = [
  { prefix: 'int_aparato_cardiovascular', label: 'Cardiovascular' },
  { prefix: 'int_aparato_respiratorio', label: 'Respiratorio' },
  { prefix: 'int_aparato_digestivo', label: 'Gastrointestinal' },
  { prefix: 'int_aparato_genitourinario', label: 'Genitourinario' },
  { prefix: 'int_aparato_hematico', label: 'Hemático y linfático' },
  { prefix: 'int_aparato_endocrino', label: 'Endócrino' },
  { prefix: 'int_aparato_neurologico', label: 'Nervioso' },
  { prefix: 'int_aparato_musculoesqueletico', label: 'Musculoesquelético' },
  { prefix: 'int_aparato_piel_anexos', label: 'Piel, mucosas y anexos' },
];

const SECCIONES_HC = [
  { id: 'hc-identificacion', num: '1', shortLabel: 'Ficha e interrogatorio' },
  { id: 'hc-antecedentes', num: '2', shortLabel: 'Antecedentes' },
  { id: 'hc-padecimiento', num: '3', shortLabel: 'Padecimiento actual' },
  { id: 'hc-aparatos', num: '4', shortLabel: 'Aparatos y sistemas' },
  { id: 'hc-signos', num: '5', shortLabel: 'Signos vitales' },
  { id: 'hc-exploracion', num: '6', shortLabel: 'Exploración física' },
  { id: 'hc-diagnostico', num: '7', shortLabel: 'Diagnóstico y terapéutica' },
];

export default function HistoriaClinica() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { confirm } = useConfirm();
  const [encData, setEncData] = useState<any>(null);
  const [, setHcData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [activeSection, setActiveSection] = useState<string>(SECCIONES_HC[0].id);
  const navRef = useRef<HTMLElement>(null);

  const [form, setForm] = useState({
    tipo_interrogatorio: 'Directo',
    fecha: new Date().toISOString().substring(0, 10),
    hora: new Date().toTimeString().substring(0, 5),
    ocupacion: '',
    grupo_etnico: '',
    antecedentes_heredofamiliares: '',
    antecedentes_no_patologicos: '',
    antecedentes_patologicos: '',
    antecedentes_gineco_obstetricos: '',
    padecimiento_actual: '',
    int_aparato_cardiovascular_niega: true, int_aparato_cardiovascular_observaciones: '',
    int_aparato_respiratorio_niega: true, int_aparato_respiratorio_observaciones: '',
    int_aparato_digestivo_niega: true, int_aparato_digestivo_observaciones: '',
    int_aparato_genitourinario_niega: true, int_aparato_genitourinario_observaciones: '',
    int_aparato_hematico_niega: true, int_aparato_hematico_observaciones: '',
    int_aparato_endocrino_niega: true, int_aparato_endocrino_observaciones: '',
    int_aparato_neurologico_niega: true, int_aparato_neurologico_observaciones: '',
    int_aparato_musculoesqueletico_niega: true, int_aparato_musculoesqueletico_observaciones: '',
    int_aparato_piel_anexos_niega: true, int_aparato_piel_anexos_observaciones: '',
    habitus_exterior: '',
    ef_cabeza: '', ef_cuello: '', ef_torax: '', ef_abdomen: '',
    ef_genitales: '', extremidades: '', ef_piel: '', ef_pelvis: '', ef_columna: '', ef_neurologico: '',
    temperatura: '', presion_arterial_sistolica: '', presion_arterial_diastolica: '',
    frecuencia_cardiaca: '', frecuencia_respiratoria: '', peso: '', talla: '', saturacion_oxigeno: '',
    estudios_previos: '', diagnostico: '',
    tx_previo: '', tx_actual: '', plan_tratamiento: '', pronostico: '',
    medico_nombre: '', medico_cedula: '',
  });

  useEffect(() => {
    loadData();
  }, [id]);

  // Seguimiento de sección visible (scrollspy nativo + respaldo IntersectionObserver y aria-current)
  useEffect(() => {
    if (loading || !encData) return;
    const scrollRoot = document.querySelector<HTMLElement>('.main-content');
    const sectionEls = SECCIONES_HC.map((s) => document.getElementById(s.id)).filter(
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
      const [encRes, hcRes] = await Promise.all([
        encuentro.get(parseInt(id!)),
        historiaClinica.get(parseInt(id!)),
      ]);

      if (encRes.success) setEncData(encRes.data);
      if (hcRes.success && hcRes.data) {
        setHcData(hcRes.data);
        setIsEdit(true);
        const d = hcRes.data;
        setForm({
          tipo_interrogatorio: d.tipo_interrogatorio || 'Directo',
          fecha: d.fecha ? String(d.fecha).substring(0, 10) : (d.created_at ? String(d.created_at).substring(0, 10) : new Date().toISOString().substring(0, 10)),
          hora: d.hora || (d.created_at ? String(d.created_at).substring(11, 16) : new Date().toTimeString().substring(0, 5)),
          ocupacion: d.ocupacion || encRes.data?.ocupacion || '',
          grupo_etnico: d.grupo_etnico || (encRes.data?.es_indigena ? (encRes.data.lengua_indigena || 'Mazahua') : '') || '',
          antecedentes_heredofamiliares: d.antecedentes_heredofamiliares || encRes.data?.antecedentes_heredofamiliares || '',
          antecedentes_no_patologicos: d.antecedentes_no_patologicos || '',
          antecedentes_patologicos: d.antecedentes_patologicos || '',
          antecedentes_gineco_obstetricos: d.antecedentes_gineco_obstetricos || '',
          padecimiento_actual: d.padecimiento_actual || '',
          int_aparato_cardiovascular_niega: d.int_aparato_cardiovascular_niega ?? true,
          int_aparato_cardiovascular_observaciones: d.int_aparato_cardiovascular_observaciones || '',
          int_aparato_respiratorio_niega: d.int_aparato_respiratorio_niega ?? true,
          int_aparato_respiratorio_observaciones: d.int_aparato_respiratorio_observaciones || '',
          int_aparato_digestivo_niega: d.int_aparato_digestivo_niega ?? true,
          int_aparato_digestivo_observaciones: d.int_aparato_digestivo_observaciones || '',
          int_aparato_genitourinario_niega: d.int_aparato_genitourinario_niega ?? true,
          int_aparato_genitourinario_observaciones: d.int_aparato_genitourinario_observaciones || '',
          int_aparato_hematico_niega: d.int_aparato_hematico_niega ?? true,
          int_aparato_hematico_observaciones: d.int_aparato_hematico_observaciones || '',
          int_aparato_endocrino_niega: d.int_aparato_endocrino_niega ?? true,
          int_aparato_endocrino_observaciones: d.int_aparato_endocrino_observaciones || '',
          int_aparato_neurologico_niega: d.int_aparato_neurologico_niega ?? true,
          int_aparato_neurologico_observaciones: d.int_aparato_neurologico_observaciones || '',
          int_aparato_musculoesqueletico_niega: d.int_aparato_musculoesqueletico_niega ?? true,
          int_aparato_musculoesqueletico_observaciones: d.int_aparato_musculoesqueletico_observaciones || '',
          int_aparato_piel_anexos_niega: d.int_aparato_piel_anexos_niega ?? true,
          int_aparato_piel_anexos_observaciones: d.int_aparato_piel_anexos_observaciones || '',
          habitus_exterior: d.habitus_exterior || '',
          ef_cabeza: d.ef_cabeza || '',
          ef_cuello: d.ef_cuello || '',
          ef_torax: d.ef_torax || '',
          ef_abdomen: d.ef_abdomen || '',
          ef_genitales: d.ef_genitales || '',
          extremidades: d.extremidades || '',
          ef_piel: d.ef_piel || '',
          ef_pelvis: d.ef_pelvis || '',
          ef_columna: d.ef_columna || '',
          ef_neurologico: d.ef_neurologico || '',
          temperatura: d.temperatura || '',
          presion_arterial_sistolica: d.presion_arterial_sistolica || '',
          presion_arterial_diastolica: d.presion_arterial_diastolica || '',
          frecuencia_cardiaca: d.frecuencia_cardiaca || '',
          frecuencia_respiratoria: d.frecuencia_respiratoria || '',
          peso: d.peso || '',
          talla: d.talla || '',
          saturacion_oxigeno: d.saturacion_oxigeno || '',
          estudios_previos: d.estudios_previos || '',
          diagnostico: d.diagnostico || '',
          tx_previo: d.tx_previo || '',
          tx_actual: d.tx_actual || d.plan_tratamiento || '',
          plan_tratamiento: d.plan_tratamiento || '',
          pronostico: d.pronostico || '',
          medico_nombre: d.medico_nombre || '',
          medico_cedula: d.medico_cedula || '',
        });
      } else if (encRes.data) {
        setForm(prev => ({
          ...prev,
          ocupacion: encRes.data.ocupacion || '',
          grupo_etnico: encRes.data.es_indigena ? (encRes.data.lengua_indigena || 'Mazahua') : '',
          antecedentes_heredofamiliares: encRes.data.antecedentes_heredofamiliares || '',
        }));
      }
    } catch {
      // Error
    } finally {
      setLoading(false);
    }
  }

  function set(field: string, value: any) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function handleJumpToSection(e: React.MouseEvent<HTMLAnchorElement>, sectionId: string) {
    e.preventDefault();
    setActiveSection(sectionId);
    const el = document.getElementById(sectionId);
    if (!el) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    el.focus({ preventScroll: true });
  }

  async function handlePrintPDF() {
    const { isEffectiveOffline, emitOfflineEvent } = await import('../../utils/offlineStore');
    if (isEffectiveOffline()) {
      emitOfflineEvent('offline:pdf-blocked', { tipo: 'historia-clinica' });
      return;
    }
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`/api/pacientes/encuentros/${id}/pdf/historia-clinica`, {
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (!response.ok) throw new Error('Error al generar el documento PDF.');
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      window.open(url, '_blank');
    } catch (err: any) {
      showToast(err.message || 'Error al descargar PDF.', 'error');
    }
  }

  async function handleSaveHC(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { ...form };
      ['temperatura', 'presion_arterial_sistolica', 'presion_arterial_diastolica',
       'frecuencia_cardiaca', 'frecuencia_respiratoria', 'saturacion_oxigeno'].forEach((k) => {
        (payload as any)[k] = (payload as any)[k] ? Number((payload as any)[k]) : null;
      });
      ['peso', 'talla'].forEach((k) => {
        (payload as any)[k] = (payload as any)[k] ? parseFloat((payload as any)[k]) : null;
      });

      if (isEdit) {
        await historiaClinica.update(parseInt(id!), payload);
      } else {
        await historiaClinica.create(parseInt(id!), payload);
      }

      showToast('Historia clínica guardada correctamente.', 'success');
      await loadData();
    } catch (err: any) {
      showToast(err.message || 'Error al guardar historia clínica.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    const ok = await confirm({
      title: '¿Eliminar Historia Clínica?',
      message: 'Esta acción borrará permanentemente la historia clínica y volverá a estado Pendiente.',
      confirmText: 'Eliminar Registro',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await historiaClinica.remove(parseInt(id!));
      showToast('Historia clínica eliminada correctamente.', 'success');
      navigate(`/pacientes/${encData.id_paciente}`);
    } catch (err: any) {
      showToast(err.message || 'Error al eliminar historia clínica.', 'error');
    }
  }

  if (loading) {
    return <div className="loading"><div className="spinner" /><p>Cargando historia clínica...</p></div>;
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
            <FileText size={24} style={{ color: '#0f3f2f' }} /> Historia clínica general
          </h2>
          <div style={{ fontSize: 12, color: 'var(--text-light)', marginTop: 2 }}>
            <strong>Paciente:</strong> {encData.apellido_paterno} {encData.apellido_materno || ''} {encData.nombre} • <strong>Exp:</strong> {encData.expediente_clinico}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <button type="button" onClick={handlePrintPDF} className="btn btn-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Printer size={16} /> Imprimir PDF oficial
          </button>
          <button
            type="submit"
            form="form-historia-clinica"
            className="btn btn-success"
            disabled={saving}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700 }}
          >
            <Save size={14} /> {saving ? 'Guardando...' : (isEdit ? 'Actualizar Historia Clínica' : 'Guardar y Certificar')}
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
          <span className="banner-label">Área de ingreso</span>
          <span className="banner-value">{formatAreaNombre(encData.servicio_actual || encData.area_ingreso)}</span>
        </div>
        <div className="banner-separator" />
        <div className="banner-field">
          <span className="banner-label">Cama</span>
          <span className="banner-value">{encData.cama_asignada ? `Ocupa: ${encData.cama_asignada}` : 'Sin cama'}</span>
        </div>
      </div>

      {isEdit && (
        <div style={{ padding: '12px 16px', background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 8, display: 'flex', alignItems: 'center', gap: 10, marginBottom: 'var(--space-md)', color: '#065f46' }}>
          <CheckCircle2 size={20} />
          <div>
            <strong>Historia clínica registrada</strong>
            <div style={{ fontSize: 12 }}>El expediente cuenta con registro previo. Las modificaciones actualizarán directamente el documento oficial.</div>
          </div>
        </div>
      )}

      {/* Índice rápido de salto dentro de la misma ventana (todos los apartados son visibles abajo) */}
      <nav
        ref={navRef}
        className="hc-section-nav"
        aria-label="Secciones de la historia clínica general"
      >
        {SECCIONES_HC.map((sec) => {
          const isCurrent = activeSection === sec.id;
          return (
            <a
              key={sec.id}
              href={`#${sec.id}`}
              className={`hc-section-link ${isCurrent ? 'target-current' : ''}`}
              aria-current={isCurrent ? 'true' : undefined}
              onClick={(e) => handleJumpToSection(e, sec.id)}
            >
              <span className="hc-section-num" aria-hidden="true">{sec.num}</span>
              <span>{sec.shortLabel}</span>
            </a>
          );
        })}
      </nav>

      <form id="form-historia-clinica" className="hc-unified-form" onSubmit={handleSaveHC}>
        {/* 1. FICHA DE IDENTIFICACIÓN E INTERROGATORIO */}
        <section id="hc-identificacion" tabIndex={-1} className="card hc-section-card">
          <div className="card-header hc-section-header">
            <span className="hc-card-step" aria-hidden="true">1</span>
            <h3>Ficha de identificación e interrogatorio</h3>
          </div>
          <div className="card-body">
            <div className="form-grid">
              <div className="form-group">
                <label htmlFor="hc-tipo-interrogatorio">Tipo de interrogatorio</label>
                <select
                  id="hc-tipo-interrogatorio"
                  name="tipo_interrogatorio"
                  value={form.tipo_interrogatorio}
                  onChange={(e) => set('tipo_interrogatorio', e.target.value)}
                >
                  <option value="Directo">Directo</option>
                  <option value="Indirecto">Indirecto</option>
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="hc-fecha">Fecha de elaboración</label>
                <input
                  id="hc-fecha"
                  name="fecha"
                  type="date"
                  value={form.fecha}
                  onChange={(e) => set('fecha', e.target.value)}
                />
              </div>
              <div className="form-group">
                <label htmlFor="hc-hora">Hora de elaboración</label>
                <input
                  id="hc-hora"
                  name="hora"
                  type="text"
                  value={form.hora}
                  onChange={(e) => set('hora', e.target.value)}
                  placeholder="Ej. 10:30"
                />
              </div>
              <div className="form-group">
                <label htmlFor="hc-ocupacion">Ocupación del paciente</label>
                <input
                  id="hc-ocupacion"
                  name="ocupacion"
                  type="text"
                  value={form.ocupacion}
                  onChange={(e) => set('ocupacion', e.target.value)}
                  placeholder="Ej. Hogar, Empleado, Estudiante"
                />
              </div>
              <div className="form-group">
                <label htmlFor="hc-grupo-etnico">Grupo étnico</label>
                <input
                  id="hc-grupo-etnico"
                  name="grupo_etnico"
                  type="text"
                  value={form.grupo_etnico}
                  onChange={(e) => set('grupo_etnico', e.target.value)}
                  placeholder="Ej. Mazahua, Otomí, Ninguno"
                />
              </div>
              <div className="form-group">
                <SelectorPersonalMedico
                  label="Personal médico tratante (nombre)"
                  nombre={form.medico_nombre}
                  cedula={form.medico_cedula}
                  onChange={(nom, ced) => {
                    set('medico_nombre', nom);
                    if (ced !== undefined) set('medico_cedula', ced);
                  }}
                  placeholder="-- Seleccione personal médico tratante --"
                />
              </div>
              <div className="form-group">
                <label htmlFor="hc-medico-cedula">Cédula profesional del médico</label>
                <input
                  id="hc-medico-cedula"
                  name="medico_cedula"
                  type="text"
                  value={form.medico_cedula}
                  onChange={(e) => set('medico_cedula', e.target.value)}
                  placeholder="Cédula profesional"
                />
              </div>
            </div>
          </div>
        </section>

        {/* 2. ANTECEDENTES DEL PACIENTE */}
        <section id="hc-antecedentes" tabIndex={-1} className="card hc-section-card">
          <div className="card-header hc-section-header">
            <span className="hc-card-step" aria-hidden="true">2</span>
            <h3>Antecedentes del paciente</h3>
          </div>
          <div className="card-body">
            <div className="form-grid grid-cols-2">
              <div className="form-group">
                <label htmlFor="hc-ahf">Antecedentes heredo familiares</label>
                <textarea
                  id="hc-ahf"
                  name="antecedentes_heredofamiliares"
                  value={form.antecedentes_heredofamiliares}
                  onChange={(e) => set('antecedentes_heredofamiliares', e.target.value)}
                  placeholder="Diabetes, hipertensión, cardiopatías, neoplasias en familiares..."
                  style={{ minHeight: 90 }}
                />
              </div>
              <div className="form-group">
                <label htmlFor="hc-apnp">Antecedentes personales no patológicos</label>
                <textarea
                  id="hc-apnp"
                  name="antecedentes_no_patologicos"
                  value={form.antecedentes_no_patologicos}
                  onChange={(e) => set('antecedentes_no_patologicos', e.target.value)}
                  placeholder="Vivienda, servicios intradomiciliarios, zoonosis, hábitos higiénico-dietéticos, toxicomanías..."
                  style={{ minHeight: 90 }}
                />
              </div>
              <div className="form-group">
                <label htmlFor="hc-app">Antecedentes personales patológicos</label>
                <textarea
                  id="hc-app"
                  name="antecedentes_patologicos"
                  value={form.antecedentes_patologicos}
                  onChange={(e) => set('antecedentes_patologicos', e.target.value)}
                  placeholder="Enfermedades crónicas, quirúrgicos, transfusionales, alérgicos, traumatismos..."
                  style={{ minHeight: 90 }}
                />
              </div>
              <div className="form-group">
                <label htmlFor="hc-ago">Antecedentes gineco-obstétricos</label>
                <textarea
                  id="hc-ago"
                  name="antecedentes_gineco_obstetricos"
                  value={form.antecedentes_gineco_obstetricos}
                  onChange={(e) => set('antecedentes_gineco_obstetricos', e.target.value)}
                  placeholder="Menarca, ritmo menstrual, IVSA, FUM, gestas, partos, cesáreas, abortos, método de planificación..."
                  style={{ minHeight: 90 }}
                />
              </div>
            </div>
          </div>
        </section>

        {/* 3. PADECIMIENTO ACTUAL */}
        <section id="hc-padecimiento" tabIndex={-1} className="card hc-section-card">
          <div className="card-header hc-section-header">
            <span className="hc-card-step" aria-hidden="true">3</span>
            <h3>Padecimiento actual</h3>
          </div>
          <div className="card-body">
            <div className="form-group full-width">
              <label htmlFor="hc-padecimiento-actual">Descripción del padecimiento actual <span aria-hidden="true">*</span></label>
              <textarea
                id="hc-padecimiento-actual"
                name="padecimiento_actual"
                value={form.padecimiento_actual}
                onChange={(e) => set('padecimiento_actual', e.target.value)}
                placeholder="Describa el motivo de consulta, evolución temporal, síntomas principales, semiología del dolor..."
                style={{ minHeight: 130 }}
                required
              />
            </div>
          </div>
        </section>

        {/* 4. INTERROGATORIO POR APARATOS Y SISTEMAS */}
        <section id="hc-aparatos" tabIndex={-1} className="card hc-section-card">
          <div className="card-header hc-section-header">
            <span className="hc-card-step" aria-hidden="true">4</span>
            <h3>Interrogatorio por aparatos y sistemas</h3>
          </div>
          <div className="card-body">
            <p style={{ color: 'var(--text-light)', fontSize: 13, marginBottom: 'var(--space-md)' }}>
              Marque la casilla si el paciente no refiere sintomatología en el aparato. Desmarque y especifique las observaciones o hallazgos en caso positivo.
            </p>
            {APARATOS.map((a) => {
              const niegaKey = `${a.prefix}_niega` as string;
              const obsKey = `${a.prefix}_observaciones` as string;
              const niegaId = `hc-${niegaKey}`;
              const obsId = `hc-${obsKey}`;
              return (
                <div className="apparatus-row" key={a.prefix}>
                  <label className="niega-check" htmlFor={niegaId} style={{ cursor: 'pointer' }}>
                    <input
                      id={niegaId}
                      name={niegaKey}
                      type="checkbox"
                      checked={(form as any)[niegaKey]}
                      onChange={(e) => set(niegaKey, e.target.checked)}
                    />
                    <span>{(form as any)[niegaKey] ? 'Niega' : 'Refiere'}</span>
                  </label>
                  <div className="form-group">
                    <label htmlFor={obsId} style={{ color: 'var(--primary)', fontSize: 12 }}>{a.label}</label>
                    <input
                      id={obsId}
                      name={obsKey}
                      value={(form as any)[obsKey]}
                      onChange={(e) => set(obsKey, e.target.value)}
                      placeholder={(form as any)[niegaKey] ? 'Sin alteraciones referidas' : 'Describa los hallazgos...'}
                      readOnly={(form as any)[niegaKey]}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 5. SIGNOS VITALES Y ANTROPOMETRÍA */}
        <section id="hc-signos" tabIndex={-1} className="card hc-section-card">
          <div className="card-header hc-section-header">
            <span className="hc-card-step" aria-hidden="true">5</span>
            <h3>Signos vitales y antropometría</h3>
          </div>
          <div className="card-body">
            <div className="form-grid">
              <div className="form-group">
                <label htmlFor="hc-pa-sistolica">Presión arterial (mmHg)</label>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input
                    id="hc-pa-sistolica"
                    name="presion_arterial_sistolica"
                    type="number"
                    placeholder="Sistólica"
                    aria-label="Presión arterial sistólica"
                    value={form.presion_arterial_sistolica}
                    onChange={(e) => set('presion_arterial_sistolica', e.target.value)}
                    style={{ width: '50%' }}
                  />
                  <span aria-hidden="true">/</span>
                  <input
                    id="hc-pa-diastolica"
                    name="presion_arterial_diastolica"
                    type="number"
                    placeholder="Diastólica"
                    aria-label="Presión arterial diastólica"
                    value={form.presion_arterial_diastolica}
                    onChange={(e) => set('presion_arterial_diastolica', e.target.value)}
                    style={{ width: '50%' }}
                  />
                </div>
              </div>
              <div className="form-group">
                <label htmlFor="hc-temperatura">Temperatura (°C)</label>
                <input
                  id="hc-temperatura"
                  name="temperatura"
                  type="number"
                  step="0.1"
                  value={form.temperatura}
                  onChange={(e) => set('temperatura', e.target.value)}
                  placeholder="Ej. 36.5"
                />
              </div>
              <div className="form-group">
                <label htmlFor="hc-fc">Frecuencia cardíaca (lpm)</label>
                <input
                  id="hc-fc"
                  name="frecuencia_cardiaca"
                  type="number"
                  value={form.frecuencia_cardiaca}
                  onChange={(e) => set('frecuencia_cardiaca', e.target.value)}
                  placeholder="Ej. 72"
                />
              </div>
              <div className="form-group">
                <label htmlFor="hc-fr">Frecuencia respiratoria (rpm)</label>
                <input
                  id="hc-fr"
                  name="frecuencia_respiratoria"
                  type="number"
                  value={form.frecuencia_respiratoria}
                  onChange={(e) => set('frecuencia_respiratoria', e.target.value)}
                  placeholder="Ej. 18"
                />
              </div>
              <div className="form-group">
                <label htmlFor="hc-peso">Peso (kg)</label>
                <input
                  id="hc-peso"
                  name="peso"
                  type="number"
                  step="0.1"
                  value={form.peso}
                  onChange={(e) => set('peso', e.target.value)}
                  placeholder="Ej. 70"
                />
              </div>
              <div className="form-group">
                <label htmlFor="hc-talla">Talla (cm)</label>
                <input
                  id="hc-talla"
                  name="talla"
                  type="number"
                  step="0.1"
                  value={form.talla}
                  onChange={(e) => set('talla', e.target.value)}
                  placeholder="Ej. 165"
                />
              </div>
              <div className="form-group">
                <label htmlFor="hc-spo2">Saturación de oxígeno (%)</label>
                <input
                  id="hc-spo2"
                  name="saturacion_oxigeno"
                  type="number"
                  value={form.saturacion_oxigeno}
                  onChange={(e) => set('saturacion_oxigeno', e.target.value)}
                  placeholder="Ej. 98"
                />
              </div>
            </div>
          </div>
        </section>

        {/* 6. EXPLORACIÓN FÍSICA */}
        <section id="hc-exploracion" tabIndex={-1} className="card hc-section-card">
          <div className="card-header hc-section-header">
            <span className="hc-card-step" aria-hidden="true">6</span>
            <h3>Exploración física</h3>
          </div>
          <div className="card-body">
            <div className="form-grid">
              {[
                { key: 'habitus_exterior', label: 'Habitus exterior' },
                { key: 'ef_cabeza', label: 'Cabeza' },
                { key: 'ef_cuello', label: 'Cuello' },
                { key: 'ef_torax', label: 'Tórax' },
                { key: 'ef_abdomen', label: 'Abdomen' },
                { key: 'ef_genitales', label: 'Genitales' },
                { key: 'extremidades', label: 'Extremidades' },
                { key: 'ef_piel', label: 'Piel' },
              ].map((campo) => (
                <div className="form-group" key={campo.key}>
                  <label htmlFor={`hc-${campo.key}`}>{campo.label}</label>
                  <textarea
                    id={`hc-${campo.key}`}
                    name={campo.key}
                    value={(form as any)[campo.key]}
                    onChange={(e) => set(campo.key, e.target.value)}
                    placeholder={`Exploración de ${campo.label.toLowerCase()}...`}
                    style={{ minHeight: 70 }}
                  />
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 7. DIAGNÓSTICO, ESTUDIOS Y TERAPÉUTICA */}
        <section id="hc-diagnostico" tabIndex={-1} className="card hc-section-card">
          <div className="card-header hc-section-header">
            <span className="hc-card-step" aria-hidden="true">7</span>
            <h3>Diagnóstico, estudios y terapéutica</h3>
          </div>
          <div className="card-body">
            <div className="form-group full-width" style={{ marginBottom: 'var(--space-md)' }}>
              <label htmlFor="hc-estudios-previos">Resultados previos y actuales de laboratorio, gabinete y otros</label>
              <textarea
                id="hc-estudios-previos"
                name="estudios_previos"
                value={form.estudios_previos}
                onChange={(e) => set('estudios_previos', e.target.value)}
                placeholder="Biometría hemática, química sanguínea, ultrasonidos, radiografías..."
                style={{ minHeight: 80 }}
              />
            </div>
            <div className="form-group full-width" style={{ marginBottom: 'var(--space-md)' }}>
              <label htmlFor="hc-diagnostico-txt">Diagnósticos o problemas clínicos <span aria-hidden="true">*</span></label>
              <textarea
                id="hc-diagnostico-txt"
                name="diagnostico"
                value={form.diagnostico}
                onChange={(e) => set('diagnostico', e.target.value)}
                placeholder="Diagnósticos principales y secundarios..."
                style={{ minHeight: 80 }}
              />
            </div>
            <div className="form-grid grid-cols-2" style={{ marginBottom: 'var(--space-md)' }}>
              <div className="form-group">
                <label htmlFor="hc-tx-previo">Terapéutica empleada y resultados (previos)</label>
                <textarea
                  id="hc-tx-previo"
                  name="tx_previo"
                  value={form.tx_previo}
                  onChange={(e) => set('tx_previo', e.target.value)}
                  placeholder="Medicamentos o tratamientos administrados con anterioridad y respuesta..."
                  style={{ minHeight: 75 }}
                />
              </div>
              <div className="form-group">
                <label htmlFor="hc-tx-actual">Terapéutica actual</label>
                <textarea
                  id="hc-tx-actual"
                  name="tx_actual"
                  value={form.tx_actual}
                  onChange={(e) => {
                    set('tx_actual', e.target.value);
                    set('plan_tratamiento', e.target.value);
                  }}
                  placeholder="Indicaciones médicas, dosis, vía de administración y plan terapéutico en curso..."
                  style={{ minHeight: 75 }}
                />
              </div>
            </div>
            <div className="form-group full-width">
              <label htmlFor="hc-pronostico">Pronóstico</label>
              <textarea
                id="hc-pronostico"
                name="pronostico"
                value={form.pronostico}
                onChange={(e) => set('pronostico', e.target.value)}
                placeholder="Pronóstico para la vida y para la función..."
                style={{ minHeight: 65 }}
              />
            </div>
          </div>
        </section>

        <div className="form-actions-bar" style={{ marginTop: 'var(--space-lg)', justifyContent: 'flex-end' }}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {isEdit && (
              <button type="button" onClick={handleDelete} className="btn btn-danger" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Trash2 size={14} /> Eliminar registro
              </button>
            )}
            <button type="submit" className="btn btn-success" disabled={saving}>
              {saving ? 'Guardando...' : <><Save size={14}/> {isEdit ? 'Actualizar historia clínica' : 'Guardar historia clínica'}</>}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
