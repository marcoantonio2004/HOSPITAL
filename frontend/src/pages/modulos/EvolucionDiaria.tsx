import React, { useState, useEffect, FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { evolucion, encuentro as encuentroApi, openOfficialPdf } from '../../services/api';
import AutoField from '../../components/AutoField';
import SelectorPersonalMedico from '../../components/SelectorPersonalMedico';
import VolverExpedienteButton from '../../components/VolverExpedienteButton';
import SectionQuickNav from '../../components/SectionQuickNav';
import { formatEdadPaciente, formatSexoPaciente, formatNombrePaciente, formatFechaHoraEs } from '../../utils/pacienteDisplay';
import { FileText, Save, Plus, Printer, ShieldCheck, Edit3, CheckCircle2, Trash2, AlertCircle } from 'lucide-react';
import { useToast } from '../../components/Toast';
import { useConfirm } from '../../components/ConfirmModal';

type FieldErrors = Record<string, string>;

const FIELD_ORDER = [
  'fecha',
  'hora',
  'temperatura',
  'presion_arterial',
  'frecuencia_cardiaca',
  'frecuencia_respiratoria',
  'saturacion_oxigeno',
  'diagnostico_cie10',
  'subjetivo',
  'objetivo',
  'analisis',
  'plan',
  'medico_nombre',
  'medico_cedula',
] as const;

export default function EvolucionDiariaMod() {
  const { id } = useParams();
  const { showToast } = useToast();
  const { confirm } = useConfirm();
  const [encuentroData, setEncuentroData] = useState<any>(null);
  const [pacienteData, setPacienteData] = useState<any>(null);
  const [lista, setLista] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const today = new Date().toISOString().slice(0, 10);
  const nowTime = new Date().toTimeString().slice(0, 5);
  const initialForm = {
    fecha: today,
    hora: nowTime,
    turno: 'matutino',
    temperatura: '',
    presion_arterial: '',
    frecuencia_cardiaca: '',
    frecuencia_respiratoria: '',
    saturacion_oxigeno: '',
    diuresis: '',
    evacuaciones: '',
    peso: '',
    talla: '',
    diagnostico_cie10: '',
    subjetivo: '',
    objetivo: '',
    analisis: '',
    plan: '',
    nota_evolucion_texto: '',
    medico_nombre: '',
    medico_cedula: '',
  };

  const [form, setForm] = useState(initialForm);

  useEffect(() => {
    loadData();
    const handleSynced = () => loadData();
    window.addEventListener('offline:synced', handleSynced);
    return () => window.removeEventListener('offline:synced', handleSynced);
  }, [id]);

  async function loadData() {
    try {
      const encId = parseInt(id!, 10);
      const [eRes, res] = await Promise.all([
        encuentroApi.get(encId),
        evolucion.list(encId),
      ]);
      if (eRes.success && eRes.data) {
        setEncuentroData(eRes.data);
        setPacienteData(eRes.data);
      }

      if (res.success) setLista(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  function updateField<K extends keyof typeof initialForm>(key: K, value: (typeof initialForm)[K]) {
    setForm((p) => ({ ...p, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  }

  function validateForm(): FieldErrors {
    const errors: FieldErrors = {};

    if (!form.fecha) errors.fecha = 'Capture la fecha.';
    if (!form.hora) errors.hora = 'Capture la hora.';

    const temp = form.temperatura.trim() ? Number(form.temperatura) : NaN;
    if (isNaN(temp) || temp < 30 || temp > 45) {
      errors.temperatura = 'Obligatorio (30–45 °C).';
    }

    if (!form.presion_arterial.trim()) {
      errors.presion_arterial = 'Obligatorio (ej. 120/80).';
    }

    const fc = form.frecuencia_cardiaca.trim() ? Number(form.frecuencia_cardiaca) : NaN;
    if (isNaN(fc) || fc < 20 || fc > 250) {
      errors.frecuencia_cardiaca = 'Obligatorio (20–250 lpm).';
    }

    const fr = form.frecuencia_respiratoria.trim() ? Number(form.frecuencia_respiratoria) : NaN;
    if (isNaN(fr) || fr < 6 || fr > 80) {
      errors.frecuencia_respiratoria = 'Obligatorio (6–80 rpm).';
    }

    const sat = form.saturacion_oxigeno.trim() ? Number(form.saturacion_oxigeno) : NaN;
    if (isNaN(sat) || sat < 50 || sat > 100) {
      errors.saturacion_oxigeno = 'Obligatorio (50–100 %).';
    }

    if (!form.diagnostico_cie10.trim()) {
      errors.diagnostico_cie10 = 'Ingrese el código CIE-10 o diagnóstico clínico principal.';
    }

    if (!form.subjetivo.trim()) {
      errors.subjetivo = 'El apartado S (Subjetivo) es obligatorio.';
    }

    if (!form.objetivo.trim()) {
      errors.objetivo = 'El apartado O (Objetivo) es obligatorio.';
    }

    if (!form.analisis.trim()) {
      errors.analisis = 'El apartado A (Análisis) es obligatorio.';
    }

    if (!form.plan.trim()) {
      errors.plan = 'El apartado P (Plan) es obligatorio.';
    }

    if (!form.medico_nombre.trim()) {
      errors.medico_nombre = 'Seleccione al médico tratante.';
    }

    if (!form.medico_cedula.trim()) {
      errors.medico_cedula = 'Capture la cédula profesional.';
    }

    return errors;
  }

  function handleStartEdit(item: any) {
    setEditingId(item.id_nota_evolucion);
    setFieldErrors({});
    setForm({
      fecha: item.fecha ? String(item.fecha).substring(0, 10) : today,
      hora: item.hora ? String(item.hora).substring(0, 5) : nowTime,
      turno: item.turno || 'matutino',
      temperatura: item.temperatura !== null && item.temperatura !== undefined ? String(item.temperatura) : '',
      presion_arterial: item.presion_arterial || '',
      frecuencia_cardiaca: item.frecuencia_cardiaca !== null && item.frecuencia_cardiaca !== undefined ? String(item.frecuencia_cardiaca) : '',
      frecuencia_respiratoria: item.frecuencia_respiratoria !== null && item.frecuencia_respiratoria !== undefined ? String(item.frecuencia_respiratoria) : '',
      saturacion_oxigeno: item.saturacion_oxigeno !== null && item.saturacion_oxigeno !== undefined ? String(item.saturacion_oxigeno) : '',
      diuresis: item.diuresis || '',
      evacuaciones: item.evacuaciones || '',
      peso: item.peso !== null && item.peso !== undefined ? String(item.peso) : '',
      talla: item.talla !== null && item.talla !== undefined ? String(item.talla) : '',
      diagnostico_cie10: item.diagnostico_cie10 || '',
      subjetivo: item.subjetivo || '',
      objetivo: item.objetivo || '',
      analisis: item.analisis || '',
      plan: item.plan || '',
      nota_evolucion_texto: item.nota_evolucion_texto || '',
      medico_nombre: item.medico_nombre || '',
      medico_cedula: item.medico_cedula || '',
    });
    setShowForm(true);
  }

  function handleCancelForm() {
    setEditingId(null);
    setFieldErrors({});
    setForm(initialForm);
    setShowForm(false);
  }

  async function handleDeleteNota(notaId: number) {
    const ok = await confirm({
      title: '¿Eliminar Nota de Evolución?',
      message: 'Esta acción eliminará de forma permanente esta nota de evolución del expediente.',
      confirmText: 'Eliminar Nota',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await evolucion.remove(notaId);
      setLista((prev) => prev.filter((item) => item.id_nota_evolucion !== notaId));
      showToast('Nota de evolución eliminada correctamente.', 'success');
      if (editingId === notaId) {
        handleCancelForm();
      }
      loadData();
    } catch (err: any) {
      showToast(err.message || 'Error al eliminar nota de evolución.', 'error');
    }
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();

    const errors = validateForm();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      showToast(
        'Complete los signos vitales obligatorios, el diagnóstico CIE-10 y la estructura SOAP (NOM-004-SSA3-2012) antes de guardar.',
        'error'
      );
      const firstKey = FIELD_ORDER.find((k) => errors[k]);
      if (firstKey) {
        const el = document.getElementById(`evo-${firstKey}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          setTimeout(() => (el as HTMLElement).focus(), 180);
        }
      }
      return;
    }

    setSaving(true);
    try {
      const payload: any = { ...form };
      ['temperatura', 'frecuencia_cardiaca', 'frecuencia_respiratoria', 'saturacion_oxigeno', 'peso', 'talla'].forEach((k) => {
        payload[k] = payload[k] ? parseFloat(payload[k]) : null;
      });
      if (editingId) {
        const res = await evolucion.update(editingId, payload);
        const updated = res?.data || { ...payload, id_nota_evolucion: editingId };
        setLista((prev) => prev.map((it) => (it.id_nota_evolucion === editingId ? { ...it, ...updated } : it)));
        showToast('Nota de evolución actualizada exitosamente.', 'success');
      } else {
        const res = await evolucion.create(parseInt(id!, 10), payload);
        const created = res?.data || { ...payload, id_nota_evolucion: Date.now() };
        setLista((prev) => [created, ...prev]);
        showToast('Nota de evolución anexada exitosamente.', 'success');
      }
      setEditingId(null);
      setFieldErrors({});
      setShowForm(false);
      setForm(initialForm);
      loadData();
    } catch (err: any) {
      showToast(err.message || 'Error al guardar nota de evolución.', 'error');
    } finally {
      setSaving(false);
    }
  }

  const errStyle = (key: string): React.CSSProperties | undefined =>
    fieldErrors[key]
      ? { border: '2px solid #dc2626', backgroundColor: '#fef2f2', boxShadow: '0 0 0 2px rgba(220, 38, 38, 0.14)' }
      : undefined;

  const renderErr = (key: string) =>
    fieldErrors[key] ? (
      <span id={`evo-${key}-err`} role="alert" style={{ color: '#dc2626', fontSize: 11.5, fontWeight: 600, marginTop: 3, display: 'block' }}>
        {fieldErrors[key]}
      </span>
    ) : null;

  if (loading) return <div className="loading"><div className="spinner" /><p>Cargando notas de evolución...</p></div>;

  const errorCount = Object.keys(fieldErrors).length;

  return (
    <div>
      <div className="modulo-header-sticky">
        <div>
          <VolverExpedienteButton pacienteId={pacienteData?.id_paciente} encuentroId={id} />
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0, fontSize: 20 }}>
            <FileText size={24} style={{ color: '#0f3f2f' }} />
            Notas de Evolución Médica
          </h1>
          <p style={{ color: 'var(--text-light)', fontSize: 12, margin: '2px 0 0 0' }}>
            Formato Oficial 208C0101100000L-031-24 · Seguimiento Clínico SOAP y Signos Vitales (NOM-004-SSA3-2012)
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => openOfficialPdf(parseInt(id!, 10), 'evolucion')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <Printer size={14} /> Imprimir / PDF Oficial
          </button>
          <button
            type="button"
            className="btn btn-success"
            onClick={() => {
              setEditingId(null);
              setFieldErrors({});
              setForm(initialForm);
              setShowForm(true);
            }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <Plus size={14} /> Anexar Nota de Evolución
          </button>
        </div>
      </div>

      <SectionQuickNav
        sections={[
          { id: 'evo-paciente', num: '1', label: 'Datos del paciente' },
          ...(showForm ? [{ id: 'evo-captura', num: '2', label: editingId ? 'Editar nota' : 'Nueva nota' }] : []),
          { id: 'evo-historial', num: showForm ? '3' : '2', label: `Historial (${lista.length})` },
        ]}
        ariaLabel="Apartados de notas de evolución"
        watchKey={`${loading}-${showForm}-${lista.length}`}
      />

      <div className="hc-unified-form">
        <section id="evo-paciente" tabIndex={-1} className="card hc-section-card">
          <div className="card-header hc-section-header" style={{ background: '#f8fafc' }}>
            <span className="hc-card-step" aria-hidden="true">1</span>
            <h3 style={{ margin: 0, fontSize: 13.5, color: '#334155' }}>Identificación del paciente</h3>
          </div>
          <div className="card-body">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
              <AutoField label="Paciente" value={formatNombrePaciente(pacienteData)} />
              <AutoField label="Expediente" value={pacienteData?.expediente_clinico || '--'} />
              <AutoField label="CURP" value={pacienteData?.curp || '--'} />
              <AutoField label="Edad" value={formatEdadPaciente(pacienteData)} />
              <AutoField label="Sexo" value={formatSexoPaciente(pacienteData?.sexo)} />
            </div>
          </div>
        </section>

        {showForm && (
          <form onSubmit={handleCreate} noValidate>
            <section id="evo-captura" tabIndex={-1} className="card hc-section-card" style={{ border: editingId ? '2px solid #047857' : '2px solid #0f3f2f' }}>
              <div className="card-header hc-section-header" style={{ background: editingId ? '#047857' : '#0f3f2f', color: '#fff' }}>
                <span className="hc-card-step" style={{ background: 'rgba(255,255,255,0.22)' }} aria-hidden="true">2</span>
                <h3 style={{ margin: 0, color: '#fff', display: 'flex', alignItems: 'center', gap: 8 }}>
                  {editingId ? <><Edit3 size={18} /> Editando Nota de Evolución #{lista.findIndex((x) => x.id_nota_evolucion === editingId) + 1}</> : 'Nueva Nota de Evolución'}
                </h3>
              </div>
              <div className="card-body">
                {editingId && (
                  <div style={{ padding: '10px 14px', background: '#ecfdf5', border: '1px solid #6ee7b7', borderRadius: 6, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <CheckCircle2 size={16} color="#059669" />
                    <span style={{ fontSize: 13, color: '#065f46' }}>
                      <strong>Modo Edición:</strong> Modificando datos previamente guardados.
                    </span>
                  </div>
                )}

                {errorCount > 0 && (
                  <div
                    role="alert"
                    style={{
                      padding: '12px 14px',
                      background: '#fef2f2',
                      border: '1.5px solid #dc2626',
                      borderRadius: 8,
                      marginBottom: 16,
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 10,
                      color: '#991b1b',
                      fontSize: 13,
                    }}
                  >
                    <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
                    <div>
                      <strong>No se puede guardar una nota médica incompleta ({errorCount} {errorCount === 1 ? 'campo pendiente' : 'campos pendientes'}).</strong>
                      <div style={{ fontSize: 12, marginTop: 2 }}>
                        Verifique los signos vitales obligatorios, el diagnóstico CIE-10 y los apartados SOAP resaltados en rojo (NOM-004-SSA3-2012).
                      </div>
                    </div>
                  </div>
                )}

                <div className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10, marginBottom: 16 }}>
                  <div className="form-group">
                    <label htmlFor="evo-fecha">Fecha <span aria-hidden="true" style={{ color: '#dc2626' }}>*</span></label>
                    <input
                      id="evo-fecha"
                      name="fecha"
                      type="date"
                      value={form.fecha}
                      onChange={(e) => updateField('fecha', e.target.value)}
                      aria-invalid={Boolean(fieldErrors.fecha)}
                      aria-describedby={fieldErrors.fecha ? 'evo-fecha-err' : undefined}
                      style={errStyle('fecha')}
                      required
                    />
                    {renderErr('fecha')}
                  </div>
                  <div className="form-group">
                    <label htmlFor="evo-hora">Hora <span aria-hidden="true" style={{ color: '#dc2626' }}>*</span></label>
                    <input
                      id="evo-hora"
                      name="hora"
                      type="time"
                      value={form.hora}
                      onChange={(e) => updateField('hora', e.target.value)}
                      aria-invalid={Boolean(fieldErrors.hora)}
                      aria-describedby={fieldErrors.hora ? 'evo-hora-err' : undefined}
                      style={errStyle('hora')}
                      required
                    />
                    {renderErr('hora')}
                  </div>
                  <div className="form-group">
                    <label htmlFor="evo-turno">Turno <span aria-hidden="true" style={{ color: '#dc2626' }}>*</span></label>
                    <select id="evo-turno" name="turno" value={form.turno} onChange={(e) => updateField('turno', e.target.value)}>
                      <option value="matutino">Matutino</option>
                      <option value="vespertino">Vespertino</option>
                      <option value="nocturno">Nocturno</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label htmlFor="evo-temperatura">Temp. (°C) <span aria-hidden="true" style={{ color: '#dc2626' }}>*</span></label>
                    <input
                      id="evo-temperatura"
                      name="temperatura"
                      type="number"
                      step="0.1"
                      min="30"
                      max="45"
                      value={form.temperatura}
                      onChange={(e) => updateField('temperatura', e.target.value)}
                      placeholder="36.5"
                      aria-invalid={Boolean(fieldErrors.temperatura)}
                      aria-describedby={fieldErrors.temperatura ? 'evo-temperatura-err' : undefined}
                      style={errStyle('temperatura')}
                      required
                    />
                    {renderErr('temperatura')}
                  </div>
                  <div className="form-group">
                    <label htmlFor="evo-presion_arterial">TA (mmHg) <span aria-hidden="true" style={{ color: '#dc2626' }}>*</span></label>
                    <input
                      id="evo-presion_arterial"
                      name="presion_arterial"
                      value={form.presion_arterial}
                      onChange={(e) => updateField('presion_arterial', e.target.value)}
                      placeholder="120/80"
                      aria-invalid={Boolean(fieldErrors.presion_arterial)}
                      aria-describedby={fieldErrors.presion_arterial ? 'evo-presion_arterial-err' : undefined}
                      style={errStyle('presion_arterial')}
                      required
                    />
                    {renderErr('presion_arterial')}
                  </div>
                  <div className="form-group">
                    <label htmlFor="evo-frecuencia_cardiaca">FC (lpm) <span aria-hidden="true" style={{ color: '#dc2626' }}>*</span></label>
                    <input
                      id="evo-frecuencia_cardiaca"
                      name="frecuencia_cardiaca"
                      type="number"
                      min="20"
                      max="250"
                      value={form.frecuencia_cardiaca}
                      onChange={(e) => updateField('frecuencia_cardiaca', e.target.value)}
                      placeholder="75"
                      aria-invalid={Boolean(fieldErrors.frecuencia_cardiaca)}
                      aria-describedby={fieldErrors.frecuencia_cardiaca ? 'evo-frecuencia_cardiaca-err' : undefined}
                      style={errStyle('frecuencia_cardiaca')}
                      required
                    />
                    {renderErr('frecuencia_cardiaca')}
                  </div>
                  <div className="form-group">
                    <label htmlFor="evo-frecuencia_respiratoria">FR (rpm) <span aria-hidden="true" style={{ color: '#dc2626' }}>*</span></label>
                    <input
                      id="evo-frecuencia_respiratoria"
                      name="frecuencia_respiratoria"
                      type="number"
                      min="6"
                      max="80"
                      value={form.frecuencia_respiratoria}
                      onChange={(e) => updateField('frecuencia_respiratoria', e.target.value)}
                      placeholder="18"
                      aria-invalid={Boolean(fieldErrors.frecuencia_respiratoria)}
                      aria-describedby={fieldErrors.frecuencia_respiratoria ? 'evo-frecuencia_respiratoria-err' : undefined}
                      style={errStyle('frecuencia_respiratoria')}
                      required
                    />
                    {renderErr('frecuencia_respiratoria')}
                  </div>
                  <div className="form-group">
                    <label htmlFor="evo-saturacion_oxigeno">SatO2 (%) <span aria-hidden="true" style={{ color: '#dc2626' }}>*</span></label>
                    <input
                      id="evo-saturacion_oxigeno"
                      name="saturacion_oxigeno"
                      type="number"
                      min="50"
                      max="100"
                      value={form.saturacion_oxigeno}
                      onChange={(e) => updateField('saturacion_oxigeno', e.target.value)}
                      placeholder="98"
                      aria-invalid={Boolean(fieldErrors.saturacion_oxigeno)}
                      aria-describedby={fieldErrors.saturacion_oxigeno ? 'evo-saturacion_oxigeno-err' : undefined}
                      style={errStyle('saturacion_oxigeno')}
                      required
                    />
                    {renderErr('saturacion_oxigeno')}
                  </div>
                  <div className="form-group">
                    <label htmlFor="evo-peso">Peso (kg)</label>
                    <input id="evo-peso" name="peso" type="number" step="0.1" value={form.peso} onChange={(e) => updateField('peso', e.target.value)} placeholder="70" />
                  </div>
                  <div className="form-group">
                    <label htmlFor="evo-talla">Talla (cm)</label>
                    <input id="evo-talla" name="talla" type="number" step="0.5" value={form.talla} onChange={(e) => updateField('talla', e.target.value)} placeholder="165" />
                  </div>
                </div>

                <div className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
                  <div className="form-group full-width">
                    <label htmlFor="evo-diagnostico_cie10">
                      Diagnóstico / Código CIE-10 <span aria-hidden="true" style={{ color: '#dc2626' }}>*</span>
                    </label>
                    <input
                      id="evo-diagnostico_cie10"
                      name="diagnostico_cie10"
                      type="text"
                      value={form.diagnostico_cie10}
                      onChange={(e) => updateField('diagnostico_cie10', e.target.value)}
                      placeholder="Ej. J06.9 - Infección aguda de las vías respiratorias superiores"
                      aria-invalid={Boolean(fieldErrors.diagnostico_cie10)}
                      aria-describedby={fieldErrors.diagnostico_cie10 ? 'evo-diagnostico_cie10-err' : undefined}
                      style={errStyle('diagnostico_cie10')}
                      required
                    />
                    {renderErr('diagnostico_cie10')}
                  </div>

                  <div className="form-group full-width">
                    <label htmlFor="evo-subjetivo">
                      S - Subjetivo (Síntomas manifestados por el paciente) <span aria-hidden="true" style={{ color: '#dc2626' }}>*</span>
                    </label>
                    <textarea
                      id="evo-subjetivo"
                      name="subjetivo"
                      value={form.subjetivo}
                      onChange={(e) => updateField('subjetivo', e.target.value)}
                      placeholder="Refiere mejoría en dolor, tolerancia a vía oral..."
                      aria-invalid={Boolean(fieldErrors.subjetivo)}
                      aria-describedby={fieldErrors.subjetivo ? 'evo-subjetivo-err' : undefined}
                      style={{ minHeight: 60, ...errStyle('subjetivo') }}
                      required
                    />
                    {renderErr('subjetivo')}
                  </div>

                  <div className="form-group full-width">
                    <label htmlFor="evo-objetivo">
                      O - Objetivo (Exploración física y paraclínicos actuales) <span aria-hidden="true" style={{ color: '#dc2626' }}>*</span>
                    </label>
                    <textarea
                      id="evo-objetivo"
                      name="objetivo"
                      value={form.objetivo}
                      onChange={(e) => updateField('objetivo', e.target.value)}
                      placeholder="Abdomen blando, heridas quirúrgicas limpias, ruidos presentes..."
                      aria-invalid={Boolean(fieldErrors.objetivo)}
                      aria-describedby={fieldErrors.objetivo ? 'evo-objetivo-err' : undefined}
                      style={{ minHeight: 60, ...errStyle('objetivo') }}
                      required
                    />
                    {renderErr('objetivo')}
                  </div>

                  <div className="form-group full-width">
                    <label htmlFor="evo-analisis">
                      A - Análisis (Juicio clínico, diagnóstico de evolución y pronóstico) <span aria-hidden="true" style={{ color: '#dc2626' }}>*</span>
                    </label>
                    <textarea
                      id="evo-analisis"
                      name="analisis"
                      value={form.analisis}
                      onChange={(e) => updateField('analisis', e.target.value)}
                      placeholder="Evolución hacia la mejoría, sin datos de choque o infección..."
                      aria-invalid={Boolean(fieldErrors.analisis)}
                      aria-describedby={fieldErrors.analisis ? 'evo-analisis-err' : undefined}
                      style={{ minHeight: 60, ...errStyle('analisis') }}
                      required
                    />
                    {renderErr('analisis')}
                  </div>

                  <div className="form-group full-width">
                    <label htmlFor="evo-plan">
                      P - Plan (Ajustes terapéuticos, medicamentos y metas) <span aria-hidden="true" style={{ color: '#dc2626' }}>*</span>
                    </label>
                    <textarea
                      id="evo-plan"
                      name="plan"
                      value={form.plan}
                      onChange={(e) => updateField('plan', e.target.value)}
                      placeholder="Continuar esquema antibiótico, retiro de sonda, egreso programado..."
                      aria-invalid={Boolean(fieldErrors.plan)}
                      aria-describedby={fieldErrors.plan ? 'evo-plan-err' : undefined}
                      style={{ minHeight: 60, ...errStyle('plan') }}
                      required
                    />
                    {renderErr('plan')}
                  </div>

                  <div className="form-group full-width">
                    <label htmlFor="evo-nota_evolucion_texto">Observaciones clínicas adicionales (opcional)</label>
                    <textarea
                      id="evo-nota_evolucion_texto"
                      name="nota_evolucion_texto"
                      value={form.nota_evolucion_texto}
                      onChange={(e) => updateField('nota_evolucion_texto', e.target.value)}
                      placeholder="Resumen clínico complementario..."
                      style={{ minHeight: 54 }}
                    />
                  </div>

                  <div className="form-group">
                    <div style={fieldErrors.medico_nombre ? { border: '2px solid #dc2626', borderRadius: 8, padding: 6, background: '#fef2f2' } : undefined}>
                      <SelectorPersonalMedico
                        id="evo-medico_nombre"
                        label="Médico Tratante"
                        nombre={form.medico_nombre}
                        cedula={form.medico_cedula}
                        onChange={(nom, ced) => {
                          setForm((p) => ({
                            ...p,
                            medico_nombre: nom,
                            ...(ced !== undefined ? { medico_cedula: ced } : {}),
                          }));
                          setFieldErrors((prev) => {
                            const next = { ...prev };
                            delete next.medico_nombre;
                            if (ced) delete next.medico_cedula;
                            return next;
                          });
                        }}
                        placeholder="-- Seleccione médico tratante --"
                        required
                      />
                    </div>
                    {renderErr('medico_nombre')}
                  </div>

                  <div className="form-group">
                    <label htmlFor="evo-medico_cedula">Cédula Profesional <span aria-hidden="true" style={{ color: '#dc2626' }}>*</span></label>
                    <input
                      id="evo-medico_cedula"
                      name="medico_cedula"
                      type="text"
                      inputMode="numeric"
                      value={form.medico_cedula}
                      onChange={(e) => updateField('medico_cedula', e.target.value)}
                      placeholder="Cédula profesional"
                      aria-invalid={Boolean(fieldErrors.medico_cedula)}
                      aria-describedby={fieldErrors.medico_cedula ? 'evo-medico_cedula-err' : undefined}
                      style={errStyle('medico_cedula')}
                      required
                    />
                    {renderErr('medico_cedula')}
                  </div>
                </div>
                <div style={{ marginTop: 14, padding: '10px 14px', background: '#f8fafc', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 12, color: '#334155', lineHeight: 1.4 }}>
                  <strong>Firma autógrafa obligatoria:</strong> Conforme a la NOM-004-SSA3-2012, la firma física y sello del médico tratante son obligatorios al imprimir la nota de evolución. No se admiten firmas digitales.
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, padding: '12px 16px', background: '#f8fafc', borderTop: '1px solid #e2e8f0' }}>
                <button type="button" className="btn btn-secondary" onClick={handleCancelForm}>Cancelar</button>
                <button type="submit" className="btn btn-success" disabled={saving}>
                  {saving ? 'Guardando...' : (editingId ? <><Save size={14} /> Actualizar nota de evolución</> : <><Save size={14} /> Guardar y anexar nota</>)}
                </button>
              </div>
            </section>
          </form>
        )}

        {/* Historial de Notas de Evolución */}
        <section id="evo-historial" tabIndex={-1} className="card hc-section-card">
          <div className="card-header hc-section-header">
            <span className="hc-card-step" aria-hidden="true">{showForm ? 3 : 2}</span>
            <h3 style={{ margin: 0 }}>Historial Cronológico de Notas ({lista.length})</h3>
          </div>
          <div className="card-body">
            {lista.length === 0 ? (
              <div className="empty-state"><p>Sin notas de evolución registradas para este encuentro</p></div>
            ) : (
              lista.map((n: any, idx: number) => (
                <div key={n.id_nota_evolucion || idx} className="card" style={{ marginBottom: 'var(--space-md)', border: '1px solid #e2e8f0' }}>
                  <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f8fafc' }}>
                    <h3 style={{ margin: 0, fontSize: 13, color: '#0f3f2f' }}>
                      NOTA #{idx + 1} — {formatFechaHoraEs(n.fecha, n.hora, n.created_at)} ({n.turno ? n.turno.toUpperCase() : 'GENERAL'})
                    </h3>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="badge badge-success" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <ShieldCheck size={12} /> Registrada
                      </span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleStartEdit(n)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 10px', fontSize: 12, color: '#047857', fontWeight: 600 }}
                      >
                        <Edit3 size={13} /> Editar
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => handleDeleteNota(n.id_nota_evolucion)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 8px', fontSize: 12 }}
                        title="Eliminar esta nota de evolución"
                      >
                        <Trash2 size={13} /> Eliminar
                      </button>
                    </div>
                  </div>
                  <div className="card-body" style={{ fontSize: 13 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginBottom: 12, paddingBottom: 8, borderBottom: '1px solid #e2e8f0', color: '#475569', fontSize: 12 }}>
                      {n.temperatura && <span><strong>Temp:</strong> {n.temperatura} °C</span>}
                      {n.presion_arterial && <span><strong>TA:</strong> {n.presion_arterial} mmHg</span>}
                      {n.frecuencia_cardiaca && <span><strong>FC:</strong> {n.frecuencia_cardiaca} lpm</span>}
                      {n.frecuencia_respiratoria && <span><strong>FR:</strong> {n.frecuencia_respiratoria} rpm</span>}
                      {n.saturacion_oxigeno && <span><strong>SatO2:</strong> {n.saturacion_oxigeno} %</span>}
                      {n.peso && <span><strong>Peso:</strong> {n.peso} kg</span>}
                    </div>

                    {n.diagnostico_cie10 && <p style={{ margin: '4px 0' }}><strong>Diagnóstico (CIE-10):</strong> {n.diagnostico_cie10}</p>}
                    {n.subjetivo && <p style={{ margin: '4px 0' }}><strong>Subjetivo:</strong> {n.subjetivo}</p>}
                    {n.objetivo && <p style={{ margin: '4px 0' }}><strong>Objetivo:</strong> {n.objetivo}</p>}
                    {n.analisis && <p style={{ margin: '4px 0' }}><strong>Análisis:</strong> {n.analisis}</p>}
                    {n.plan && <p style={{ margin: '4px 0' }}><strong>Plan:</strong> {n.plan}</p>}
                    {n.nota_evolucion_texto && <p style={{ margin: '4px 0' }}><strong>Observaciones:</strong> {n.nota_evolucion_texto}</p>}

                    <div style={{ marginTop: 10, paddingTop: 6, borderTop: '1px dashed #e2e8f0', fontSize: 11, color: '#64748b' }}>
                      Registrado por: {n.medico_nombre || 'Médico tratante'}{n.medico_cedula ? ` · Céd. Prof.: ${n.medico_cedula}` : ''}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
