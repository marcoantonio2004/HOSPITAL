import React, { useState, useEffect, FormEvent } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { consentimientoAnticonceptivo, encuentro as encuentroApi, openOfficialPdf } from '../../services/api';
import AutoField from '../../components/AutoField';
import VolverExpedienteButton from '../../components/VolverExpedienteButton';
import SectionQuickNav from '../../components/SectionQuickNav';
import SelectorPersonalMedico from '../../components/SelectorPersonalMedico';
import { formatEdadPaciente, formatSexoPaciente, formatNombrePaciente } from '../../utils/pacienteDisplay';
import { ClipboardCheck, Save, Printer, CheckCircle2, AlertCircle, Trash2 } from 'lucide-react';
import { useToast } from '../../components/Toast';
import { useConfirm } from '../../components/ConfirmModal';

const SECCIONES_CA = [
  { id: 'ca-identificacion', num: '1', label: 'Identificación y unidad' },
  { id: 'ca-metodo', num: '2', label: 'Método anticonceptivo' },
  { id: 'ca-firmas', num: '3', label: 'Firmas y personal' },
];

const METODOS_TEMPORALES = [
  'Pastillas (hormonas orales)',
  'Implante subdérmico (una varilla)',
  'Implante subdérmico (dos varillas)',
  'Inyectable mensual',
  'Inyectable bimensual',
  'Inyectable trimestral',
  'Parche dérmico',
  'DIU T de cobre',
  'DIU medicado',
];

const METODOS_BARRERA = [
  'Preservativo masculino',
  'Preservativo femenino',
];

const METODOS_DEFINITIVOS = [
  'Oclusión tubaria bilateral (OTB / Salpingoclasia)',
  'Vasectomía sin bisturí',
  'Vasectomía tradicional',
];

const TODOS_METODOS = [...METODOS_TEMPORALES, ...METODOS_BARRERA, ...METODOS_DEFINITIVOS];

export default function ConsentimientoAnticonceptivo() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { confirm } = useConfirm();

  const [pacienteData, setPacienteData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [registrado, setRegistrado] = useState(false);
  const [catalogoSelect, setCatalogoSelect] = useState('');

  const [form, setForm] = useState({
    unidad_medica: 'Hospital General San Felipe del Progreso',
    fecha: new Date().toISOString().substring(0, 10),
    nombre_aceptante: '',
    metodo_anticonceptivo: '',
    personal_salud_nombre: '',
    personal_salud_cedula: '',
    testigo_nombre: '',
    firmado: false,
  });

  useEffect(() => {
    load();
  }, [id]);

  async function load() {
    try {
      const encId = parseInt(id!, 10);
      const [eRes, docRes] = await Promise.all([
        encuentroApi.get(encId),
        consentimientoAnticonceptivo.get(encId),
      ]);

      const pac = eRes.success ? eRes.data : null;
      if (pac) setPacienteData(pac);
      const nombreDefault = pac && formatNombrePaciente(pac) !== '--' ? formatNombrePaciente(pac) : '';

      if (docRes.success && docRes.data) {
        const d = docRes.data;
        const metodoGuardado = d.metodo_anticonceptivo || '';
        setRegistrado(true);
        setCatalogoSelect(TODOS_METODOS.includes(metodoGuardado) ? metodoGuardado : (metodoGuardado ? '__otro__' : ''));
        setForm({
          unidad_medica: d.unidad_medica || 'Hospital General San Felipe del Progreso',
          fecha: d.fecha ? String(d.fecha).substring(0, 10) : new Date().toISOString().substring(0, 10),
          nombre_aceptante: d.nombre_aceptante || nombreDefault,
          metodo_anticonceptivo: metodoGuardado,
          personal_salud_nombre: d.personal_salud_nombre || '',
          personal_salud_cedula: d.personal_salud_cedula || '',
          testigo_nombre: d.testigo_nombre || '',
          firmado: Boolean(d.firmado),
        });
      } else {
        setRegistrado(false);
        setCatalogoSelect('');
        setForm(prev => ({
          ...prev,
          nombre_aceptante: nombreDefault,
        }));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  function handleSelectMetodo(val: string) {
    setCatalogoSelect(val);
    if (val === '__otro__') {
      setForm(p => ({ ...p, metodo_anticonceptivo: '' }));
    } else if (val) {
      setForm(p => ({ ...p, metodo_anticonceptivo: val }));
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form.metodo_anticonceptivo.trim()) {
      showToast('Seleccione o indique el método anticonceptivo aceptado.', 'warning');
      return;
    }
    setSaving(true);
    try {
      await consentimientoAnticonceptivo.create(parseInt(id!, 10), {
        ...form,
        firmado: true,
      });
      showToast('Consentimiento para método anticonceptivo guardado correctamente.', 'success');
      await load();
    } catch (err: any) {
      showToast(err.message || 'Error al guardar el consentimiento.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    const ok = await confirm({
      title: '¿Eliminar consentimiento de método anticonceptivo?',
      message: 'Esta acción eliminará el registro capturado y devolverá el formato a estado Pendiente.',
      confirmText: 'Eliminar registro',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await consentimientoAnticonceptivo.remove(parseInt(id!, 10));
      showToast('Consentimiento eliminado correctamente.', 'success');
      navigate(-1);
    } catch (err: any) {
      showToast(err.message || 'Error al eliminar el consentimiento.', 'error');
    }
  }

  if (loading) {
    return (
      <div className="loading">
        <div className="spinner" />
        <p>Cargando Consentimiento de Método Anticonceptivo...</p>
      </div>
    );
  }

  return (
    <div>
      <div className="modulo-header-sticky">
        <div>
          <VolverExpedienteButton pacienteId={pacienteData?.id_paciente} encuentroId={id} />
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0, fontSize: 20 }}>
            <ClipboardCheck size={24} style={{ color: '#0f3f2f' }} />
            Carta de Consentimiento Informado para Usar un Método Anticonceptivo
          </h1>
          <p style={{ color: 'var(--text-light)', fontSize: 12, margin: '2px 0 0 0' }}>
            Formato oficial ISEM 208C0101100000L-290-24 · Planificación Familiar
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => openOfficialPdf(parseInt(id!, 10), 'consentimiento-anticonceptivo')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <Printer size={14} /> Imprimir / PDF Oficial
          </button>
          <button
            type="submit"
            form="form-consentimiento-anticonceptivo"
            className="btn btn-success"
            disabled={saving}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700 }}
          >
            <Save size={14} /> {saving ? 'Guardando...' : (registrado ? 'Actualizar' : 'Guardar y Consentir')}
          </button>
        </div>
      </div>

      {registrado ? (
        <div
          role="status"
          style={{
            padding: '10px 16px',
            background: '#ecfdf5',
            border: '1px solid #a7f3d0',
            borderRadius: 8,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            marginBottom: 'var(--space-md)',
            color: '#065f46',
          }}
        >
          <CheckCircle2 size={18} />
          <strong>Documento registrado</strong>
        </div>
      ) : (
        <div
          role="status"
          style={{
            padding: '10px 16px',
            background: '#fef3c7',
            border: '1px solid #fde047',
            borderRadius: 8,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            marginBottom: 'var(--space-md)',
            color: '#854d0e',
          }}
        >
          <AlertCircle size={18} />
          <strong>Pendiente de registro</strong>
        </div>
      )}

      <SectionQuickNav
        sections={SECCIONES_CA}
        ariaLabel="Apartados de consentimiento para método anticonceptivo"
        watchKey={loading}
      />

      <form id="form-consentimiento-anticonceptivo" className="hc-unified-form" onSubmit={handleSubmit}>
        {/* 1. Identificación y unidad médica */}
        <section id="ca-identificacion" tabIndex={-1} className="card hc-section-card">
          <div className="card-header hc-section-header">
            <span className="hc-card-step" aria-hidden="true">1</span>
            <h3 style={{ margin: 0 }}>Identificación y unidad médica</h3>
          </div>
          <div className="card-body">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, marginBottom: 16 }}>
              <AutoField label="Nombre de la o el Paciente" value={formatNombrePaciente(pacienteData)} />
              <AutoField label="Núm. de Expediente" value={pacienteData?.expediente_clinico || '--'} />
              <AutoField label="Edad" value={formatEdadPaciente(pacienteData)} />
              <AutoField label="Sexo" value={formatSexoPaciente(pacienteData?.sexo)} />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
              <div className="form-group">
                <label htmlFor="ca-unidad">Unidad médica</label>
                <input
                  id="ca-unidad"
                  name="unidad_medica"
                  type="text"
                  className="form-control"
                  value={form.unidad_medica}
                  onChange={e => setForm(p => ({ ...p, unidad_medica: e.target.value }))}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="ca-fecha">Fecha</label>
                <input
                  id="ca-fecha"
                  name="fecha"
                  type="date"
                  className="form-control"
                  value={form.fecha}
                  onChange={e => setForm(p => ({ ...p, fecha: e.target.value }))}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="ca-aceptante">
                  Nombre de quien declara (Yo...) <span aria-hidden="true" style={{ color: '#dc2626' }}>*</span>
                </label>
                <input
                  id="ca-aceptante"
                  name="nombre_aceptante"
                  type="text"
                  autoComplete="name"
                  className="form-control"
                  value={form.nombre_aceptante}
                  onChange={e => setForm(p => ({ ...p, nombre_aceptante: e.target.value }))}
                  required
                />
              </div>
            </div>
          </div>
        </section>

        {/* 2. Selección del método anticonceptivo */}
        <section id="ca-metodo" tabIndex={-1} className="card hc-section-card">
          <div className="card-header hc-section-header">
            <span className="hc-card-step" aria-hidden="true">2</span>
            <h3 style={{ margin: 0 }}>Selección del método anticonceptivo</h3>
          </div>
          <div className="card-body">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14, marginBottom: 16 }}>
              <div className="form-group">
                <label htmlFor="ca-metodo-catalogo">Catálogo de métodos disponibles</label>
                <select
                  id="ca-metodo-catalogo"
                  name="metodo_catalogo"
                  className="form-control"
                  value={catalogoSelect}
                  onChange={e => handleSelectMetodo(e.target.value)}
                >
                  <option value="">— Seleccionar método —</option>
                  <optgroup label="Métodos temporales (ISEM)">
                    {METODOS_TEMPORALES.map(m => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </optgroup>
                  <optgroup label="Métodos de barrera">
                    {METODOS_BARRERA.map(m => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </optgroup>
                  <optgroup label="Métodos definitivos">
                    {METODOS_DEFINITIVOS.map(m => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </optgroup>
                  <option value="__otro__">Otro (especificar manualmente)</option>
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="ca-metodo-texto">
                  Método anticonceptivo aceptado <span aria-hidden="true" style={{ color: '#dc2626' }}>*</span>
                </label>
                <input
                  id="ca-metodo-texto"
                  name="metodo_anticonceptivo"
                  type="text"
                  className="form-control"
                  placeholder="Ej. Implante subdérmico (una varilla), DIU T de cobre..."
                  value={form.metodo_anticonceptivo}
                  onChange={e => {
                    const val = e.target.value;
                    setForm(p => ({ ...p, metodo_anticonceptivo: val }));
                    setCatalogoSelect(TODOS_METODOS.includes(val) ? val : (val ? '__otro__' : ''));
                  }}
                  required
                />
              </div>
            </div>

            <div
              style={{
                padding: '14px 16px',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 8,
                fontSize: 12.8,
                lineHeight: 1.6,
                color: '#1e293b',
              }}
            >
              <ol style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 5 }}>
                <li>Existen métodos anticonceptivos temporales y definitivos; únicamente los métodos de barrera protegen contra Infecciones de Transmisión Sexual.</li>
                <li>Métodos temporales disponibles en ISEM: pastillas, implante subdérmico (1 o 2 varillas), inyectables (mensual, bimensual o trimestral), parche dérmico y DIU (T de cobre o medicado).</li>
                <li>Métodos definitivos: oclusión tubaria bilateral (OTB / Salpingoclasia) en mujeres y vasectomía (sin bisturí o tradicional) en hombres.</li>
                <li>En caso de elegir un método definitivo, ya no se podrá tener más hijos.</li>
                <li>Tanto los métodos temporales como los definitivos pueden llegar a fallar.</li>
                <li>Se informó con amplitud y claridad sobre posibles molestias o efectos no deseados.</li>
                <li>Compromiso de acudir a revisión médica ante cualquier duda, molestia o cita indicada.</li>
              </ol>
            </div>
          </div>
        </section>

        {/* 3. Firmas y personal de salud */}
        <section id="ca-firmas" tabIndex={-1} className="card hc-section-card">
          <div className="card-header hc-section-header">
            <span className="hc-card-step" aria-hidden="true">3</span>
            <h3 style={{ margin: 0 }}>Firmas y personal de salud</h3>
          </div>
          <div className="card-body">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
              <div className="form-group">
                <SelectorPersonalMedico
                  id="ca-personal-salud"
                  label="Personal de salud que entrega o aplica el método"
                  nombre={form.personal_salud_nombre}
                  cedula={form.personal_salud_cedula}
                  onChange={(nombre, cedula) =>
                    setForm(p => ({
                      ...p,
                      personal_salud_nombre: nombre,
                      personal_salud_cedula: cedula !== undefined ? cedula : p.personal_salud_cedula,
                    }))
                  }
                />
              </div>

              <div className="form-group">
                <label htmlFor="ca-cedula">Cédula profesional</label>
                <input
                  id="ca-cedula"
                  name="personal_salud_cedula"
                  type="text"
                  inputMode="numeric"
                  className="form-control"
                  placeholder="Número de cédula profesional"
                  value={form.personal_salud_cedula}
                  onChange={e => setForm(p => ({ ...p, personal_salud_cedula: e.target.value }))}
                />
              </div>

              <div className="form-group">
                <label htmlFor="ca-testigo">Testigo (nombre completo)</label>
                <input
                  id="ca-testigo"
                  name="testigo_nombre"
                  type="text"
                  className="form-control"
                  placeholder="Nombre del testigo"
                  value={form.testigo_nombre}
                  onChange={e => setForm(p => ({ ...p, testigo_nombre: e.target.value }))}
                />
              </div>
            </div>

            {registrado && (
              <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-outline-danger"
                  onClick={handleDelete}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <Trash2 size={14} /> Eliminar registro
                </button>
              </div>
            )}
          </div>
        </section>
      </form>
    </div>
  );
}
