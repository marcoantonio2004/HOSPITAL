import React, { useState, useEffect, FormEvent } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { anticoncepcionQuirurgica, encuentro as encuentroApi, openOfficialPdf } from '../../services/api';
import AutoField from '../../components/AutoField';
import VolverExpedienteButton from '../../components/VolverExpedienteButton';
import SectionQuickNav from '../../components/SectionQuickNav';
import { formatEdadPaciente, formatNombrePaciente, formatDomicilioPaciente } from '../../utils/pacienteDisplay';
import { FileCheck2, Save, Printer, CheckCircle2, AlertCircle, Trash2 } from 'lucide-react';
import { useToast } from '../../components/Toast';
import { useConfirm } from '../../components/ConfirmModal';

const SECCIONES_AQF = [
  { id: 'aqf-identificacion', num: '1', label: 'Identificación y unidad' },
  { id: 'aqf-autorizacion', num: '2', label: 'Declaración OTB' },
  { id: 'aqf-firmas', num: '3', label: 'Firmas y testigos' },
];

const ESTADOS_CIVILES = [
  'Soltera',
  'Casada',
  'Unión libre',
  'Divorciada',
  'Separada',
  'Viuda',
];

function nowTimeHHmm(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export default function AnticoncepcionQuirurgica() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { confirm } = useConfirm();

  const [pacienteData, setPacienteData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [registrado, setRegistrado] = useState(false);

  const [form, setForm] = useState({
    unidad_medica: 'Hospital General San Felipe del Progreso',
    fecha: new Date().toISOString().substring(0, 10),
    hora: nowTimeHHmm(),
    direccion_unidad: '',
    telefono_unidad: '',
    ocupacion: '',
    estado_civil: '',
    domicilio_paciente: '',
    telefono_paciente: '',
    nombre_quien_autoriza: '',
    testigo1_nombre: '',
    testigo2_nombre: '',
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
        anticoncepcionQuirurgica.get(encId),
      ]);

      const pac = eRes.success ? eRes.data : null;
      if (pac) setPacienteData(pac);

      const nombreDefault = pac && formatNombrePaciente(pac) !== '--' ? formatNombrePaciente(pac) : '';
      const domDefault = pac && formatDomicilioPaciente(pac) !== '--' ? formatDomicilioPaciente(pac) : '';

      if (docRes.success && docRes.data) {
        const d = docRes.data;
        setRegistrado(true);
        setForm({
          unidad_medica: d.unidad_medica || 'Hospital General San Felipe del Progreso',
          fecha: d.fecha ? String(d.fecha).substring(0, 10) : new Date().toISOString().substring(0, 10),
          hora: d.hora ? String(d.hora).substring(0, 5) : nowTimeHHmm(),
          direccion_unidad: d.direccion_unidad || '',
          telefono_unidad: d.telefono_unidad || '',
          ocupacion: d.ocupacion ?? pac?.ocupacion ?? '',
          estado_civil: d.estado_civil ?? pac?.estado_civil ?? '',
          domicilio_paciente: d.domicilio_paciente ?? domDefault,
          telefono_paciente: d.telefono_paciente ?? pac?.telefono ?? '',
          nombre_quien_autoriza: d.nombre_quien_autoriza || nombreDefault,
          testigo1_nombre: d.testigo1_nombre || '',
          testigo2_nombre: d.testigo2_nombre || '',
          firmado: Boolean(d.firmado),
        });
      } else {
        setRegistrado(false);
        setForm(prev => ({
          ...prev,
          ocupacion: pac?.ocupacion || '',
          estado_civil: pac?.estado_civil || '',
          domicilio_paciente: domDefault,
          telefono_paciente: pac?.telefono || '',
          nombre_quien_autoriza: nombreDefault,
        }));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form.nombre_quien_autoriza.trim()) {
      showToast('Ingrese el nombre de quien autoriza el procedimiento.', 'warning');
      return;
    }
    setSaving(true);
    try {
      await anticoncepcionQuirurgica.create(parseInt(id!, 10), {
        ...form,
        firmado: true,
      });
      showToast('Autorización de anticoncepción quirúrgica guardada correctamente.', 'success');
      await load();
    } catch (err: any) {
      showToast(err.message || 'Error al guardar la autorización.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    const ok = await confirm({
      title: '¿Eliminar autorización de anticoncepción quirúrgica?',
      message: 'Esta acción eliminará el registro capturado y devolverá el formato a estado Pendiente.',
      confirmText: 'Eliminar registro',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await anticoncepcionQuirurgica.remove(parseInt(id!, 10));
      showToast('Autorización eliminada correctamente.', 'success');
      navigate(-1);
    } catch (err: any) {
      showToast(err.message || 'Error al eliminar la autorización.', 'error');
    }
  }

  if (loading) {
    return (
      <div className="loading">
        <div className="spinner" />
        <p>Cargando Autorización Voluntaria OTB...</p>
      </div>
    );
  }

  return (
    <div>
      <div className="modulo-header-sticky">
        <div>
          <VolverExpedienteButton pacienteId={pacienteData?.id_paciente} encuentroId={id} />
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0, fontSize: 20 }}>
            <FileCheck2 size={24} style={{ color: '#0f3f2f' }} />
            Autorización Voluntaria de Anticoncepción Quirúrgica Femenina (OTB)
          </h1>
          <p style={{ color: 'var(--text-light)', fontSize: 12, margin: '2px 0 0 0' }}>
            Formato oficial ISEM 208C0101100000L-087-19 · Oclusión Tubaria Bilateral
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => openOfficialPdf(parseInt(id!, 10), 'anticoncepcion-quirurgica')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <Printer size={14} /> Imprimir / PDF Oficial
          </button>
          <button
            type="submit"
            form="form-anticoncepcion-quirurgica"
            className="btn btn-success"
            disabled={saving}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700 }}
          >
            <Save size={14} /> {saving ? 'Guardando...' : (registrado ? 'Actualizar' : 'Guardar y Autorizar')}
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
        sections={SECCIONES_AQF}
        ariaLabel="Apartados de autorización de anticoncepción quirúrgica"
        watchKey={loading}
      />

      <form id="form-anticoncepcion-quirurgica" className="hc-unified-form" onSubmit={handleSubmit}>
        {/* 1. Identificación y unidad médica */}
        <section id="aqf-identificacion" tabIndex={-1} className="card hc-section-card">
          <div className="card-header hc-section-header">
            <span className="hc-card-step" aria-hidden="true">1</span>
            <h3 style={{ margin: 0 }}>Identificación y unidad médica</h3>
          </div>
          <div className="card-body">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, marginBottom: 16 }}>
              <AutoField label="Nombre de la paciente" value={formatNombrePaciente(pacienteData)} />
              <AutoField label="No. de Expediente" value={pacienteData?.expediente_clinico || '--'} />
              <AutoField label="Edad" value={formatEdadPaciente(pacienteData)} />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14 }}>
              <div className="form-group">
                <label htmlFor="aqf-unidad">Unidad médica</label>
                <input
                  id="aqf-unidad"
                  name="unidad_medica"
                  type="text"
                  className="form-control"
                  value={form.unidad_medica}
                  onChange={e => setForm(p => ({ ...p, unidad_medica: e.target.value }))}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="aqf-fecha">Fecha</label>
                <input
                  id="aqf-fecha"
                  name="fecha"
                  type="date"
                  className="form-control"
                  value={form.fecha}
                  onChange={e => setForm(p => ({ ...p, fecha: e.target.value }))}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="aqf-hora">Hora</label>
                <input
                  id="aqf-hora"
                  name="hora"
                  type="time"
                  className="form-control"
                  value={form.hora}
                  onChange={e => setForm(p => ({ ...p, hora: e.target.value }))}
                />
              </div>

              <div className="form-group" style={{ gridColumn: 'span 2' }}>
                <label htmlFor="aqf-dir-unidad">Dirección de la unidad médica</label>
                <input
                  id="aqf-dir-unidad"
                  name="direccion_unidad"
                  type="text"
                  className="form-control"
                  placeholder="Domicilio de la unidad médica"
                  value={form.direccion_unidad}
                  onChange={e => setForm(p => ({ ...p, direccion_unidad: e.target.value }))}
                />
              </div>

              <div className="form-group">
                <label htmlFor="aqf-tel-unidad">Teléfono de la unidad médica</label>
                <input
                  id="aqf-tel-unidad"
                  name="telefono_unidad"
                  type="tel"
                  inputMode="tel"
                  className="form-control"
                  placeholder="Teléfono institucional"
                  value={form.telefono_unidad}
                  onChange={e => setForm(p => ({ ...p, telefono_unidad: e.target.value }))}
                />
              </div>

              <div className="form-group">
                <label htmlFor="aqf-ocupacion">Ocupación</label>
                <input
                  id="aqf-ocupacion"
                  name="ocupacion"
                  type="text"
                  className="form-control"
                  placeholder="Ocupación de la paciente"
                  value={form.ocupacion}
                  onChange={e => setForm(p => ({ ...p, ocupacion: e.target.value }))}
                />
              </div>

              <div className="form-group">
                <label htmlFor="aqf-estado-civil">Estado civil</label>
                <select
                  id="aqf-estado-civil"
                  name="estado_civil"
                  className="form-control"
                  value={form.estado_civil}
                  onChange={e => setForm(p => ({ ...p, estado_civil: e.target.value }))}
                >
                  <option value="">— Seleccionar —</option>
                  {ESTADOS_CIVILES.map(ec => (
                    <option key={ec} value={ec}>{ec}</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="aqf-tel-paciente">Teléfono de la paciente</label>
                <input
                  id="aqf-tel-paciente"
                  name="telefono_paciente"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  className="form-control"
                  placeholder="Teléfono de contacto"
                  value={form.telefono_paciente}
                  onChange={e => setForm(p => ({ ...p, telefono_paciente: e.target.value }))}
                />
              </div>

              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label htmlFor="aqf-domicilio">Domicilio de la paciente</label>
                <input
                  id="aqf-domicilio"
                  name="domicilio_paciente"
                  type="text"
                  autoComplete="street-address"
                  className="form-control"
                  placeholder="Calle, número, colonia, localidad, municipio, estado"
                  value={form.domicilio_paciente}
                  onChange={e => setForm(p => ({ ...p, domicilio_paciente: e.target.value }))}
                />
              </div>
            </div>
          </div>
        </section>

        {/* 2. Declaración de autorización OTB */}
        <section id="aqf-autorizacion" tabIndex={-1} className="card hc-section-card">
          <div className="card-header hc-section-header">
            <span className="hc-card-step" aria-hidden="true">2</span>
            <h3 style={{ margin: 0 }}>Declaración de autorización (OCLUSIÓN TUBARIA BILATERAL)</h3>
          </div>
          <div className="card-body">
            <div className="form-group" style={{ marginBottom: 16 }}>
              <label htmlFor="aqf-autoriza">
                La que suscribe (nombre de quien autoriza) <span aria-hidden="true" style={{ color: '#dc2626' }}>*</span>
              </label>
              <input
                id="aqf-autoriza"
                name="nombre_quien_autoriza"
                type="text"
                autoComplete="name"
                className="form-control"
                value={form.nombre_quien_autoriza}
                onChange={e => setForm(p => ({ ...p, nombre_quien_autoriza: e.target.value }))}
                required
              />
            </div>

            <div
              style={{
                padding: '14px 16px',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 8,
                fontSize: 13,
                lineHeight: 1.65,
                color: '#1e293b',
              }}
            >
              <p style={{ marginTop: 0, marginBottom: 10 }}>
                Solicita y autoriza al personal del Instituto de Salud del Estado de México, para que se realice el
                procedimiento quirúrgico de <strong>OCLUSIÓN TUBARIA BILATERAL</strong>. Estoy enterada que:
              </p>
              <ol style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <li>Existen métodos anticonceptivos temporales que puedo utilizar para planificar mi familia.</li>
                <li>La <strong>OCLUSIÓN TUBARIA BILATERAL</strong> es una operación quirúrgica y sus detalles, ventajas y riesgos me han sido explicados ampliamente.</li>
                <li>La <strong>OCLUSIÓN TUBARIA BILATERAL</strong> es un método anticonceptivo permanente y ya no podré tener más hijos. También se me ha explicado que el procedimiento puede fallar en algunas ocasiones, por causas no atribuibles al personal médico.</li>
                <li>Puedo desistir del procedimiento en cualquier momento, antes de que se me realice la operación y como resultado de ello, no se me negarán los servicios médicos de salud ni los demás beneficios que la institución otorgue.</li>
              </ol>
            </div>
          </div>
        </section>

        {/* 3. Firmas y testigos */}
        <section id="aqf-firmas" tabIndex={-1} className="card hc-section-card">
          <div className="card-header hc-section-header">
            <span className="hc-card-step" aria-hidden="true">3</span>
            <h3 style={{ margin: 0 }}>Firmas y testigos</h3>
          </div>
          <div className="card-body">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
              <div className="form-group">
                <label htmlFor="aqf-testigo1">Testigo 1 (nombre completo)</label>
                <input
                  id="aqf-testigo1"
                  name="testigo1_nombre"
                  type="text"
                  className="form-control"
                  placeholder="Nombre del primer testigo"
                  value={form.testigo1_nombre}
                  onChange={e => setForm(p => ({ ...p, testigo1_nombre: e.target.value }))}
                />
              </div>

              <div className="form-group">
                <label htmlFor="aqf-testigo2">Testigo 2 (nombre completo)</label>
                <input
                  id="aqf-testigo2"
                  name="testigo2_nombre"
                  type="text"
                  className="form-control"
                  placeholder="Nombre del segundo testigo"
                  value={form.testigo2_nombre}
                  onChange={e => setForm(p => ({ ...p, testigo2_nombre: e.target.value }))}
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
