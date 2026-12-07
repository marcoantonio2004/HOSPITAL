import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { pacientes, encuentro as encuentroApi, getPdfUrl } from '../../services/api';
import PdfModal from '../../components/PdfModal';
import TrasladoModal from '../../components/TrasladoModal';
import PageLoader from '../../components/PageLoader';
import { formatAreaNombre, formatSexoPaciente, formatNombrePaciente } from '../../utils/pacienteDisplay';
import {
  ShieldCheck, FileText, FileCheck2, ClipboardCheck, BookOpen, AlertTriangle,
  Stethoscope, Syringe, Baby, FlaskConical, Scan,
  LogOut, Printer, Lock,
  FileSpreadsheet, Siren, Building2, Edit, Edit3,
  ArrowRightLeft, Bed, UserCheck, CheckCircle2, Clock, FilePlus
} from 'lucide-react';

export default function DetallePaciente() {
  const { id } = useParams();
  const { user } = useAuth();
  const userRole = (user?.rol || '').toLowerCase();
  const [patient, setPatient] = useState<any>(null);
  const [encuentros, setEncuentros] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [encuentroActivo, setEncuentroActivo] = useState<any>(null);
  const [modalTrasladoOpen, setModalTrasladoOpen] = useState(false);
  const [resumenDocs, setResumenDocs] = useState<any>(null);
  const [loadingDocs, setLoadingDocs] = useState(false);

  // Seccionador de bloques del expediente clínico
  const [filtroCategoria, setFiltroCategoria] = useState<string>('todos');

  // Visor de PDF interno
  const [pdfModal, setPdfModal] = useState<{
    isOpen: boolean;
    url: string;
    title: string;
  }>({
    isOpen: false,
    url: '',
    title: '',
  });

  useEffect(() => {
    loadData();
  }, [id]);

  async function loadData() {
    try {
      const [pRes, eRes] = await Promise.all([
        pacientes.get(parseInt(id!)),
        pacientes.getEncuentros(parseInt(id!)),
      ]);
      if (pRes.success) setPatient(pRes.data);
      if (eRes.success) {
        if (eRes.data.length === 0) {
          // Auto-crear encuentro inicial si por alguna razón no existía
          const nuevoEnc = await pacientes.crearEncuentro(parseInt(id!), { area_ingreso: 'admision' });
          if (nuevoEnc.success) {
            setEncuentros([nuevoEnc.data]);
            setEncuentroActivo(nuevoEnc.data);
          }
        } else {
          setEncuentros(eRes.data);
          const activo = eRes.data.find((e: any) => e.estatus === 'activo');
          if (activo) setEncuentroActivo(activo);
          else setEncuentroActivo(eRes.data[0]);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (encuentroActivo?.id_encuentro) {
      loadResumenDocs(encuentroActivo.id_encuentro);
    }
  }, [encuentroActivo?.id_encuentro]);

  // Refrescar silenciosamente sin recargar página cuando terminen de subir registros offline
  useEffect(() => {
    const handleSynced = () => {
      loadData();
      if (encuentroActivo?.id_encuentro) {
        loadResumenDocs(encuentroActivo.id_encuentro);
      }
    };
    window.addEventListener('offline:synced', handleSynced);
    return () => window.removeEventListener('offline:synced', handleSynced);
  }, [id, encuentroActivo?.id_encuentro]);

  async function loadResumenDocs(encId: number) {
    setLoadingDocs(true);
    try {
      const res = await encuentroApi.getResumenDocumentos(encId);
      if (res.success && res.data) {
        setResumenDocs(res.data);
      }
    } catch (err) {
      console.error('Error al cargar resumen de documentos:', err);
    } finally {
      setLoadingDocs(false);
    }
  }

  function renderDocActions(
    key: string,
    url: string,
    pdfTipo: string,
    pdfTitulo: string,
    options?: { isMulti?: boolean; isLocked?: boolean; lockedLabel?: string; allowedRoles?: string[] }
  ) {
    const docInfo = resumenDocs?.[key];
    const isReg = !!docInfo?.registrado;

    const hasWritePermission =
      !options?.allowedRoles ||
      userRole === 'admin' ||
      options.allowedRoles.includes(userRole);

    if (options?.isLocked) {
      return (
        <div className="doc-index-actions-inner">
          {hasWritePermission ? (
            <Link
              to={url}
              className="doc-action-primary"
              style={{
                fontSize: 12,
                padding: '6px 12px',
                borderRadius: 7,
                background: '#0f3f2f',
                color: '#ffffff',
                border: '1px solid #0f3f2f',
                boxShadow: '0 1px 2px rgba(15, 63, 47, 0.15)',
                fontWeight: 600,
                textDecoration: 'none',
                whiteSpace: 'nowrap',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                transition: 'all 0.15s ease',
              }}
              title="Registrar nota de egreso y contrarreferencia"
            >
              <LogOut size={13} style={{ flexShrink: 0 }} />
              <span>{options.lockedLabel || 'Registrar egreso'}</span>
            </Link>
          ) : (
            <span className="doc-action-readonly" style={{ fontSize: 11, color: '#94a3b8', fontStyle: 'italic', padding: '4px 8px', whiteSpace: 'nowrap' }}>
              Solo lectura
            </span>
          )}
          <button
            type="button"
            className="doc-action-pdf"
            onClick={() => openPdf(pdfTipo, pdfTitulo)}
            style={{
              fontSize: 11.5,
              padding: '6px 12px',
              borderRadius: 7,
              background: '#f8fafc',
              color: '#94a3b8',
              border: '1px solid #e2e8f0',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 5,
              fontWeight: 600,
              cursor: 'not-allowed',
            }}
            title="Vista previa PDF oficial (disponible al registrar el egreso)"
            disabled
          >
            <Printer size={13} color="#94a3b8" style={{ flexShrink: 0 }} /> PDF
          </button>
        </div>
      );
    }

    return (
      <div className="doc-index-actions-inner">
        {hasWritePermission ? (
          <Link
            to={url}
            className="doc-action-primary"
            style={{
              fontSize: 12,
              padding: '6px 12px',
              borderRadius: 7,
              background: '#0f3f2f',
              color: '#ffffff',
              border: '1px solid #0f3f2f',
              boxShadow: '0 1px 2px rgba(15, 63, 47, 0.15)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              fontWeight: 600,
              textDecoration: 'none',
              whiteSpace: 'nowrap',
              transition: 'all 0.15s ease',
            }}
            title="Capturar o consultar información de este formato"
          >
            {isReg ? <Edit3 size={13} style={{ flexShrink: 0 }} /> : <FilePlus size={13} style={{ flexShrink: 0 }} />}
            <span>Capturar / ver</span>
          </Link>
        ) : (
          <span className="doc-action-readonly" style={{ fontSize: 11, color: '#94a3b8', fontStyle: 'italic', padding: '4px 8px', whiteSpace: 'nowrap' }}>
            Solo lectura
          </span>
        )}
        <button
          type="button"
          className="doc-action-pdf"
          onClick={() => openPdf(pdfTipo, pdfTitulo)}
          style={{
            fontSize: 11.5,
            padding: '6px 12px',
            borderRadius: 7,
            background: '#ffffff',
            color: '#334155',
            border: '1px solid #cbd5e1',
            boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 5,
            fontWeight: 600,
            cursor: 'pointer',
            transition: 'all 0.15s ease',
          }}
          title="Vista previa PDF oficial"
        >
          <Printer size={13} color="#0f3f2f" style={{ flexShrink: 0 }} /> PDF
        </button>
      </div>
    );
  }

  function renderStatusBadge(
    key: string,
    options?: { isLocked?: boolean; lockedText?: string }
  ) {
    if (options?.isLocked) {
      return (
        <span
          style={{
            fontSize: 10.5,
            padding: '3px 10px',
            borderRadius: 999,
            background: '#fef2f2',
            color: '#b91c1c',
            border: '1px solid #fecaca',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            minWidth: 112,
            gap: 4,
            fontWeight: 700,
            whiteSpace: 'nowrap',
            flexShrink: 0,
          }}
        >
          <Lock size={11} /> {options.lockedText || 'Bloqueada'}
        </span>
      );
    }

    const docInfo = resumenDocs?.[key];
    const isReg = !!docInfo?.registrado;
    const count = docInfo?.count || 0;

    if (isReg) {
      return (
        <span
          style={{
            fontSize: 10.5,
            padding: '3px 10px',
            borderRadius: 999,
            background: '#ecfdf5',
            color: '#047857',
            border: '1px solid #a7f3d0',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            minWidth: 112,
            gap: 4,
            fontWeight: 700,
            whiteSpace: 'nowrap',
            flexShrink: 0,
          }}
        >
          <CheckCircle2 size={11} /> {count > 1 ? `${count} registrados` : 'Registrado'}
        </span>
      );
    }

    return (
      <span
        style={{
          fontSize: 10.5,
          padding: '3px 10px',
          borderRadius: 999,
          background: '#f8fafc',
          color: '#64748b',
          border: '1px solid #cbd5e1',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          minWidth: 112,
          gap: 4,
          fontWeight: 600,
          whiteSpace: 'nowrap',
          flexShrink: 0,
        }}
      >
        <Clock size={11} /> Pendiente
      </span>
    );
  }

  function openPdf(tipo: string, tituloDoc: string) {
    if (!encuentroActivo) return;
    setPdfModal({
      isOpen: true,
      url: getPdfUrl(encuentroActivo.id_encuentro, tipo),
      title: tituloDoc,
    });
  }

  function calcularEdad(fechaNacimiento: string): { anios: number; texto: string } {
    if (!fechaNacimiento) return { anios: 0, texto: '--' };
    const hoy = new Date();
    const nac = new Date(fechaNacimiento);
    let anios = hoy.getFullYear() - nac.getFullYear();
    const m = hoy.getMonth() - nac.getMonth();
    if (m < 0 || (m === 0 && hoy.getDate() < nac.getDate())) anios--;
    return { anios, texto: anios === 1 ? '1 año' : `${anios} años` };
  }

  function formatearFecha(fecha: string): string {
    return new Date(fecha).toLocaleDateString('es-MX', {
      year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
    });
  }

  if (loading) {
    return <PageLoader label="Cargando expediente clínico..." />;
  }

  if (!patient) {
    return <div className="empty-state"><p>Paciente no encontrado</p></div>;
  }

  const edadInfo = calcularEdad(patient.fecha_nacimiento);
  const esPediatrico = edadInfo.anios < 18;
  const sexoLower = (patient.sexo || '').toLowerCase().trim();
  const esMujer = sexoLower.startsWith('f') || sexoLower.includes('fem') || sexoLower.startsWith('muj');

  return (
    <div>
      {/* Banner Maestro Permanente de Paciente Único */}
      <div
        className="expediente-hero-banner"
        style={{
          background: '#0f3f2f',
          color: '#ffffff',
          borderRadius: 10,
          padding: '14px 20px',
          marginBottom: 'var(--space-md)',
          boxShadow: '0 2px 6px rgba(15, 63, 47, 0.16)',
        }}
      >
        {/* Fila 1: Identificación principal + Botón Editar datos */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px 20px',
            paddingBottom: 11,
            borderBottom: '1px solid rgba(255,255,255,0.14)',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px 24px', minWidth: 0 }}>
            <div>
              <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.5, opacity: 0.78, display: 'block', marginBottom: 1 }}>
                Expediente
              </span>
              <span style={{ fontSize: 16, fontWeight: 700, fontFamily: 'monospace' }}>{patient.expediente_clinico}</span>
            </div>

            <div style={{ minWidth: 0 }}>
              <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.5, opacity: 0.78, display: 'block', marginBottom: 1 }}>
                Paciente
              </span>
              <span style={{ fontSize: 16, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.2 }}>
                {formatNombrePaciente(patient)}
              </span>
            </div>

            <div>
              <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.5, opacity: 0.78, display: 'block', marginBottom: 1 }}>
                CURP
              </span>
              <span style={{ fontSize: 13.5, fontFamily: 'monospace', letterSpacing: 0.3 }}>
                {patient.curp ? String(patient.curp).toUpperCase() : 'NO ASIGNADA'}
              </span>
            </div>
          </div>

          <Link
            to={`/pacientes/${patient.id_paciente}/editar`}
            className="btn"
            style={{
              fontSize: 12.5,
              padding: '7px 14px',
              background: 'rgba(255,255,255,0.16)',
              color: '#ffffff',
              border: '1px solid rgba(255,255,255,0.32)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              borderRadius: 7,
              textDecoration: 'none',
              fontWeight: 600,
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            <Edit size={14} /> Editar datos
          </Link>
        </div>

        {/* Fila 2: Resumen clínico compacto */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '10px 28px',
            paddingTop: 10,
          }}
        >
          <div>
            <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.5, opacity: 0.78, display: 'block', marginBottom: 2 }}>
              Edad / clasificación
            </span>
            <span style={{ fontSize: 13.5, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              {edadInfo.texto}
              <span style={{
                fontSize: 10,
                padding: '1.5px 7px',
                borderRadius: 4,
                background: esPediatrico ? '#0284c7' : 'rgba(255,255,255,0.2)',
                color: '#ffffff',
                fontWeight: 700,
              }}>
                {esPediatrico ? 'PEDIÁTRICO' : 'ADULTO'}
              </span>
            </span>
          </div>

          <div>
            <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.5, opacity: 0.78, display: 'block', marginBottom: 2 }}>
              Sexo
            </span>
            <span style={{ fontSize: 13.5, fontWeight: 600 }}>{formatSexoPaciente(patient.sexo)}</span>
          </div>

          <div>
            <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.5, opacity: 0.78, display: 'block', marginBottom: 2 }}>
              Tipo sanguíneo
            </span>
            <span style={{ fontSize: 13.5, fontWeight: 700, color: '#fca5a5' }}>
              {patient.grupo_sanguineo ? `${patient.grupo_sanguineo}${patient.rh || ''}` : 'Desconocido'}
            </span>
          </div>

          <div>
            <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.5, opacity: 0.78, display: 'block', marginBottom: 2 }}>
              Alergias
            </span>
            <span style={{
              fontSize: 12,
              fontWeight: 700,
              padding: '2px 9px',
              borderRadius: 4,
              background: patient.alergias && !patient.alergias.toLowerCase().includes('negad') ? '#dc2626' : 'rgba(255,255,255,0.16)',
              color: '#ffffff',
              display: 'inline-block',
            }}>
              {patient.alergias || 'Negadas'}
            </span>
          </div>

          <div>
            <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.5, opacity: 0.78, display: 'block', marginBottom: 2 }}>
              Cama hospitalaria
            </span>
            {encuentroActivo?.cama_asignada ? (
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  padding: '2px 9px',
                  borderRadius: 4,
                  background: '#0284c7',
                  color: '#ffffff',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                <Bed size={12} /> Ocupa: {encuentroActivo.cama_asignada}
              </span>
            ) : (
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  padding: '2px 9px',
                  borderRadius: 4,
                  background: 'rgba(255,255,255,0.16)',
                  color: '#e2e8f0',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                <Bed size={12} /> Sin cama
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Barra de Control del Episodio de Atención (1 sola línea ejecutiva) */}
      {encuentroActivo ? (
        <div
          className="episode-control-bar"
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderLeft: '4px solid #0f3f2f',
            borderRadius: 10,
            padding: '10px 18px',
            marginBottom: 16,
            boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', minWidth: 0 }}>
            <span style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', color: '#0f3f2f', letterSpacing: 0.4 }}>
              Episodio:
            </span>
            <span style={{ fontSize: 12, fontWeight: 700, background: '#0f3f2f', color: '#fff', padding: '3px 10px', borderRadius: 6, letterSpacing: 0.2 }}>
              #{encuentroActivo.id_encuentro} — {formatAreaNombre(encuentroActivo.servicio_actual || encuentroActivo.area_ingreso)}
            </span>
            {encuentroActivo.cama_asignada ? (
              <span style={{ fontSize: 12, fontWeight: 700, background: '#e0f2fe', color: '#0369a1', border: '1px solid #bae6fd', padding: '3px 10px', borderRadius: 6, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Bed size={13} /> Ocupa cama: {encuentroActivo.cama_asignada}
              </span>
            ) : (
              <span style={{ fontSize: 12, fontWeight: 600, background: '#f8fafc', color: '#64748b', border: '1px solid #e2e8f0', padding: '3px 10px', borderRadius: 6, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Bed size={13} /> No ocupa cama
              </span>
            )}
            <div className="mobile-hide-divider" style={{ height: 16, width: 1, background: '#e2e8f0' }} />
            <span style={{ fontSize: 12, color: '#475569', fontWeight: 500 }}>
              Ingreso: <strong style={{ color: '#1e293b', fontWeight: 600 }}>{formatearFecha(encuentroActivo.fecha_hora_ingreso)}</strong>
            </span>
            <span className={`badge badge-${encuentroActivo.estatus}`}>
              {encuentroActivo.estatus}
            </span>
            <div className="mobile-hide-divider" style={{ height: 16, width: 1, background: '#e2e8f0' }} />
            {encuentroActivo.medico_responsable || encuentroActivo.medico_nombre ? (
              <span style={{ fontSize: 12, fontWeight: 600, background: '#ecfdf5', color: '#065f46', border: '1px solid #a7f3d0', padding: '3px 10px', borderRadius: 6, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <UserCheck size={13} /> Dr(a). {encuentroActivo.medico_responsable || encuentroActivo.medico_nombre}
              </span>
            ) : (
              <span style={{ fontSize: 12, fontWeight: 500, background: '#f8fafc', color: '#64748b', border: '1px solid #e2e8f0', padding: '3px 10px', borderRadius: 6, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <UserCheck size={13} /> Med. de Guardia
              </span>
            )}
          </div>

          <div className="episode-control-actions" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {encuentros.length > 1 && (
              <select
                value={encuentroActivo.id_encuentro}
                onChange={(e) => {
                  const found = encuentros.find((x: any) => x.id_encuentro === parseInt(e.target.value));
                  if (found) setEncuentroActivo(found);
                }}
                title="Cambiar de episodio clínico"
                style={{ fontSize: 12, padding: '5px 10px', borderRadius: 7, border: '1px solid #cbd5e1', background: '#f8fafc', color: '#334155', fontWeight: 600, cursor: 'pointer' }}
              >
                {encuentros.map((enc: any) => (
                  <option key={enc.id_encuentro} value={enc.id_encuentro}>
                    Historial: #{enc.id_encuentro} — {formatAreaNombre(enc.servicio_actual || enc.area_ingreso)} ({new Date(enc.fecha_hora_ingreso).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' })})
                  </option>
                ))}
              </select>
            )}

            {encuentroActivo.estatus === 'activo' && userRole !== 'laboratorio' && (
              <Link
                to={`/camas?encuentro=${encuentroActivo.id_encuentro}`}
                className="btn"
                style={{
                  fontSize: 12,
                  padding: '5px 12px',
                  background: encuentroActivo.cama_asignada ? '#f0f9ff' : '#ecfdf5',
                  color: encuentroActivo.cama_asignada ? '#0369a1' : '#0f3f2f',
                  border: `1px solid ${encuentroActivo.cama_asignada ? '#7dd3fc' : '#6ee7b7'}`,
                  borderRadius: 7,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontWeight: 600,
                  textDecoration: 'none',
                }}
                title={encuentroActivo.cama_asignada ? 'Cambiar o liberar cama asignada' : 'Asignar cama hospitalaria a este paciente'}
              >
                <Bed size={13} /> {encuentroActivo.cama_asignada ? 'Cambiar cama' : 'Asignar cama'}
              </Link>
            )}

            {encuentroActivo.estatus === 'activo' && (
              <button
                onClick={() => setModalTrasladoOpen(true)}
                className="btn"
                style={{
                  fontSize: 12,
                  padding: '5px 12px',
                  background: 'linear-gradient(135deg, #0f3f2f 0%, #047857 100%)',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 7,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontWeight: 600,
                  cursor: 'pointer',
                  boxShadow: '0 1px 3px rgba(4, 120, 87, 0.25)',
                }}
                title="Trasladar o cambiar de servicio/área médica"
              >
                <ArrowRightLeft size={13} /> Trasladar / cambiar de área
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="empty-state" style={{ marginBottom: 16 }}>
          <p>Cargando información del episodio de atención...</p>
        </div>
      )}

      {/* ÍNDICE DE FORMATOS OFICIALES CON SECCIONADOR SUPERIOR POR BLOQUE */}
      {encuentroActivo && (() => {
        const bloque0Count = esMujer ? 4 : 3;
        const bloque1Count = 4;
        const bloque2Count = esMujer ? 5 : 4;
        const bloque3Count = 3;
        const totalFormatos = bloque0Count + bloque1Count + bloque2Count + bloque3Count;

        const renderDocRow = (
          IconComponent: any,
          title: string,
          normTag: string,
          docKey: string,
          url: string,
          pdfTipo: string,
          pdfTitulo: string,
          accentColor: string,
          tintBg: string,
          isLast?: boolean,
          actionOptions?: { isMulti?: boolean; isLocked?: boolean; lockedLabel?: string; allowedRoles?: string[] },
          badgeOptions?: { isLocked?: boolean; lockedText?: string }
        ) => (
          <div
            className="doc-index-row"
            style={{
              borderBottom: isLast ? 'none' : '1px solid #e2e8f0',
            }}
          >
            <div className="doc-index-id">
              <div style={{
                width: 30,
                height: 30,
                borderRadius: 7,
                background: tintBg,
                border: `1px solid ${accentColor}22`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}>
                <IconComponent size={16} color={accentColor} />
              </div>
            </div>

            <div className="doc-index-title-group">
              <span className="doc-index-title">
                {title}
              </span>
              <span className="doc-index-norm">
                {normTag}
              </span>
            </div>

            <div className="doc-index-status">
              {renderStatusBadge(docKey, badgeOptions)}
            </div>

            <div className="doc-index-buttons">
              {renderDocActions(docKey, url, pdfTipo, pdfTitulo, actionOptions)}
            </div>
          </div>
        );

        return (
          <div>
            {/* Encabezado Principal del Índice */}
            <div style={{ marginBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#0f3f2f', letterSpacing: -0.2 }}>
                  Índice del expediente clínico
                </h2>
                <span
                  style={{
                    fontSize: 11.5,
                    fontWeight: 700,
                    padding: '3px 10px',
                    borderRadius: 999,
                    background: '#ecfdf5',
                    color: '#065f46',
                    border: '1px solid #a7f3d0',
                  }}
                >
                  {totalFormatos} de 17 formatos oficiales aplicables
                </span>
              </div>
              <span style={{ fontSize: 12, color: '#64748b', display: 'block', marginTop: 3 }}>
                Orden cronológico NOM-004-SSA3-2012 · Catálogo institucional de 17 formatos oficiales:{' '}
                {esPediatrico
                  ? 'se aplica Historia Clínica Pediátrica (<18 años) en lugar de Adultos'
                  : 'se aplica Historia Clínica General (Adultos) en lugar de Pediátrica'}
                {esMujer
                  ? ' y se habilitan Autorización OTB y Partograma.'
                  : '; no aplican formatos exclusivos femeninos (OTB y Partograma).'}
              </span>
            </div>

            {/* Apartado Superior para Seccionar cada Bloque */}
            <div
              className="doc-filter-tabs chip-scroll-row"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                marginBottom: 16,
                padding: '6px 8px 10px',
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: 10,
                boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
              }}
            >
              {[
                { id: 'todos', label: 'Todos los bloques', count: totalFormatos, icon: BookOpen },
                { id: 'admision', label: 'Bloque 0 · Ingreso y legal', count: bloque0Count, icon: ShieldCheck },
                { id: 'medico', label: 'Bloque 1 · Núcleo NOM-004', count: bloque1Count, icon: Stethoscope },
                { id: 'hospitalizacion', label: 'Bloque 2 · Urgencias y hosp.', count: bloque2Count, icon: Bed },
                { id: 'diagnostico', label: 'Bloque 3 · Laboratorio y gabinete', count: bloque3Count, icon: FlaskConical },
              ].map((tab) => {
                const isActive = filtroCategoria === tab.id;
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFiltroCategoria(tab.id)}
                    style={{
                      flex: '1 0 auto',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 7,
                      padding: '8px 14px',
                      borderRadius: 7,
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: 12.5,
                      fontWeight: isActive ? 700 : 600,
                      background: isActive ? '#0f3f2f' : 'transparent',
                      color: isActive ? '#ffffff' : '#475569',
                      boxShadow: isActive ? '0 2px 5px rgba(15, 63, 47, 0.2)' : 'none',
                      whiteSpace: 'nowrap',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <Icon size={14} style={{ flexShrink: 0 }} />
                    <span>{tab.label}</span>
                    <span style={{
                      fontSize: 10.5,
                      padding: '1px 7px',
                      borderRadius: 999,
                      fontWeight: 700,
                      background: isActive ? 'rgba(255,255,255,0.2)' : '#f1f5f9',
                      color: isActive ? '#ffffff' : '#475569',
                    }}>
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* BLOQUE 0: INGRESO */}
            {(filtroCategoria === 'todos' || filtroCategoria === 'admision') && (
              <div className="card doc-block-card" style={{ marginBottom: 14, borderRadius: 10, border: '1px solid #e2e8f0', borderLeft: '4px solid #334155', overflow: 'hidden', boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)' }}>
                <div className="card-header doc-block-header" style={{ background: '#f8fafc', padding: '10px 18px', borderBottom: '1px solid #e2e8f0' }}>
                  <span className="doc-block-badge" style={{ background: '#334155' }}>
                    BLOQUE 0
                  </span>
                  <h3 className="doc-block-title" style={{ color: '#1e293b' }}>
                    Ingreso y consentimientos legales
                  </h3>
                </div>
                <div className="card-body doc-block-body" style={{ padding: 0 }}>
                  {renderDocRow(ShieldCheck, 'Aviso de Privacidad y Consentimiento de Transferencia', 'LGPDPPSO', 'aviso_privacidad', `/encuentros/${encuentroActivo.id_encuentro}/aviso-privacidad`, 'aviso-privacidad', 'Aviso de Privacidad (LGPDPPSO)', '#334155', '#f1f5f9', false, { allowedRoles: ['admin', 'admision', 'medico'] })}
                  {renderDocRow(FileText, 'Carta de Consentimiento Informado', 'NOM-004', 'consentimiento', `/encuentros/${encuentroActivo.id_encuentro}/consentimiento`, 'consentimiento', 'Carta de Consentimiento Informado', '#334155', '#f1f5f9', false, { isMulti: true, allowedRoles: ['admin', 'admision', 'medico'] })}
                  {renderDocRow(ClipboardCheck, 'Consentimiento Informado para Método Anticonceptivo', 'PLANIFICACIÓN', 'consentimiento_anticonceptivo', `/encuentros/${encuentroActivo.id_encuentro}/consentimiento-anticonceptivo`, 'consentimiento-anticonceptivo', 'Consentimiento para Método Anticonceptivo', '#0f766e', '#f0fdfa', !esMujer, { allowedRoles: ['admin', 'admision', 'medico', 'enfermeria', 'obstetricia'] })}
                  {esMujer && renderDocRow(FileCheck2, 'Autorización Voluntaria de Anticoncepción Quirúrgica Femenina (OTB)', 'PLANIFICACIÓN / OTB', 'anticoncepcion_quirurgica', `/encuentros/${encuentroActivo.id_encuentro}/anticoncepcion-quirurgica`, 'anticoncepcion-quirurgica', 'Autorización Voluntaria OTB', '#be185d', '#fdf2f8', true, { allowedRoles: ['admin', 'admision', 'medico', 'obstetricia'] })}
                </div>
              </div>
            )}

            {/* BLOQUE 1: NÚCLEO DEL EXPEDIENTE */}
            {(filtroCategoria === 'todos' || filtroCategoria === 'medico') && (
              <div className="card doc-block-card" style={{ marginBottom: 14, borderRadius: 10, border: '1px solid #e2e8f0', borderLeft: '4px solid #0f3f2f', overflow: 'hidden', boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)' }}>
                <div className="card-header doc-block-header" style={{ background: '#f8fafc', padding: '10px 18px', borderBottom: '1px solid #e2e8f0' }}>
                  <span className="doc-block-badge" style={{ background: '#0f3f2f' }}>
                    BLOQUE 1
                  </span>
                  <h3 className="doc-block-title" style={{ color: '#0f3f2f' }}>
                    Núcleo del expediente clínico (NOM-004-SSA3-2012)
                  </h3>
                </div>
                <div className="card-body doc-block-body" style={{ padding: 0 }}>
                  {renderDocRow(BookOpen, 'Hoja Frontal (Portada de Resumen)', 'NOM-004', 'hoja_frontal', `/encuentros/${encuentroActivo.id_encuentro}/hoja-frontal`, 'hoja-frontal', 'Hoja Frontal del Expediente', '#0f3f2f', '#ecfdf5', false, { allowedRoles: ['admin', 'admision', 'medico'] })}
                  {!esPediatrico
                    ? renderDocRow(Stethoscope, 'Historia Clínica General (Adultos)', 'NOM-004', 'historia_clinica', `/encuentros/${encuentroActivo.id_encuentro}/historia-clinica`, 'historia-clinica', 'Historia Clínica General (Adultos)', '#0f3f2f', '#ecfdf5', false, { allowedRoles: ['admin', 'medico'] })
                    : renderDocRow(Baby, 'Historia Clínica Pediátrica', 'NOM-004', 'historia_clinica', `/encuentros/${encuentroActivo.id_encuentro}/hc-pediatrica`, 'hc-pediatrica', 'Historia Clínica Pediátrica', '#0284c7', '#e0f2fe', false, { allowedRoles: ['admin', 'medico', 'pediatria'] })
                  }
                  {renderDocRow(FileText, 'Notas de Evolución Médica (SOAP)', 'NOM-004', 'evolucion', `/encuentros/${encuentroActivo.id_encuentro}/evolucion`, 'evolucion', 'Notas de Evolución Médica (SOAP)', '#0f3f2f', '#ecfdf5', false, { isMulti: true, allowedRoles: ['admin', 'medico', 'enfermeria'] })}
                  {renderDocRow(
                    LogOut,
                    'Nota de Egreso / Contrarreferencia',
                    'NOM-004',
                    'nota_egreso',
                    `/encuentros/${encuentroActivo.id_encuentro}/nota-egreso`,
                    'nota-egreso',
                    'Nota de Egreso y Contrarreferencia',
                    '#0f3f2f',
                    '#ecfdf5',
                    true,
                    { isLocked: encuentroActivo.estatus === 'activo', lockedLabel: 'Registrar egreso', allowedRoles: ['admin', 'medico'] },
                    { isLocked: encuentroActivo.estatus === 'activo', lockedText: 'Bloqueada' }
                  )}
                </div>
              </div>
            )}

            {/* BLOQUE 2: MÓDULOS ESPECÍFICOS SEGÚN ÁREA */}
            {(filtroCategoria === 'todos' || filtroCategoria === 'hospitalizacion') && (
              <div className="card doc-block-card" style={{ marginBottom: 14, borderRadius: 10, border: '1px solid #e2e8f0', borderLeft: '4px solid #b45309', overflow: 'hidden', boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)' }}>
                <div className="card-header doc-block-header" style={{ background: '#f8fafc', padding: '10px 18px', borderBottom: '1px solid #e2e8f0' }}>
                  <span className="doc-block-badge" style={{ background: '#b45309' }}>
                    BLOQUE 2
                  </span>
                  <h3 className="doc-block-title" style={{ color: '#92400e' }}>
                    Módulos por área de atención (urgencias y hospitalización)
                  </h3>
                </div>
                <div className="card-body doc-block-body" style={{ padding: 0 }}>
                  {renderDocRow(AlertTriangle, 'Hoja de Consulta de Urgencias (Triage)', 'URGENCIAS', 'urgencias', `/encuentros/${encuentroActivo.id_encuentro}/urgencias`, 'urgencias', 'Consulta de Urgencias (Triage)', '#b45309', '#fef3c7', false, { allowedRoles: ['admin', 'medico'] })}
                  {renderDocRow(Siren, 'Hoja Diaria de Urgencias (SINBA-SEUL-16-P)', 'SINBA-DGIS', 'sinba16', `/encuentros/${encuentroActivo.id_encuentro}/sinba-16`, 'sinba-16', 'Hoja Diaria Urgencias SINBA-16', '#b45309', '#fef3c7', false, { allowedRoles: ['admin', 'medico'] })}
                  {renderDocRow(Syringe, 'Hoja de Indicaciones Médicas (Hospitalización)', 'HOSPITALIZACIÓN', 'indicaciones', `/encuentros/${encuentroActivo.id_encuentro}/indicaciones`, 'indicaciones', 'Hoja de Indicaciones Médicas', '#b45309', '#fef3c7', false, { isMulti: true, allowedRoles: ['admin', 'medico', 'enfermeria'] })}
                  {renderDocRow(Building2, 'Hoja de Hospitalización (SINBA-SEUL-14-P)', 'SINBA-DGIS', 'sinba14', `/encuentros/${encuentroActivo.id_encuentro}/sinba-14`, 'sinba-14', 'Hoja de Hospitalización SINBA-14', '#b45309', '#fef3c7', !esMujer, { allowedRoles: ['admin', 'medico'] })}
                  {esMujer && renderDocRow(Baby, 'Partograma y Vigilancia (Tococirugía)', 'OBSTETRICIA', 'partograma', `/encuentros/${encuentroActivo.id_encuentro}/partograma`, 'partograma', 'Partograma y Curvas de Vigilancia', '#db2777', '#fce7f3', true, { isMulti: true, allowedRoles: ['admin', 'medico', 'enfermeria', 'obstetricia'] })}
                </div>
              </div>
            )}

            {/* BLOQUE 3: ESTUDIOS Y SOLICITUDES */}
            {(filtroCategoria === 'todos' || filtroCategoria === 'diagnostico') && (
              <div className="card doc-block-card" style={{ marginBottom: 14, borderRadius: 10, border: '1px solid #e2e8f0', borderLeft: '4px solid #4f46e5', overflow: 'hidden', boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)' }}>
                <div className="card-header doc-block-header" style={{ background: '#f8fafc', padding: '10px 18px', borderBottom: '1px solid #e2e8f0' }}>
                  <span className="doc-block-badge" style={{ background: '#4f46e5' }}>
                    BLOQUE 3
                  </span>
                  <h3 className="doc-block-title" style={{ color: '#4338ca' }}>
                    Estudios auxiliares, laboratorios e interconsulta
                  </h3>
                </div>
                <div className="card-body doc-block-body" style={{ padding: 0 }}>
                  {renderDocRow(FlaskConical, 'Solicitud de Laboratorio Clínico', 'AUX. DIAGNÓSTICO', 'laboratorio', `/encuentros/${encuentroActivo.id_encuentro}/laboratorio`, 'laboratorio', 'Solicitud de Laboratorio Clínico', '#4f46e5', '#ede9fe', false, { isMulti: true, allowedRoles: ['admin', 'medico', 'laboratorio'] })}
                  {renderDocRow(Scan, 'Solicitud y Reporte de Gabinete (Imagenología)', 'IMAGENOLOGÍA', 'gabinete', `/encuentros/${encuentroActivo.id_encuentro}/gabinete`, 'gabinete', 'Solicitud y Reporte de Gabinete', '#4f46e5', '#ede9fe', false, { isMulti: true, allowedRoles: ['admin', 'medico', 'laboratorio'] })}
                  {renderDocRow(FileSpreadsheet, 'Solicitud - Recepción de Interconsulta Médica', 'INTERCONSULTA', 'interconsulta', `/encuentros/${encuentroActivo.id_encuentro}/interconsultas`, 'interconsulta', 'Interconsulta Médica', '#4f46e5', '#ede9fe', true, { isMulti: true, allowedRoles: ['admin', 'medico'] })}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Visor de PDF Integrado en Modal */}
      <PdfModal
        isOpen={pdfModal.isOpen}
        onClose={() => setPdfModal({ isOpen: false, url: '', title: '' })}
        pdfUrl={pdfModal.url}
        title={pdfModal.title}
        pacienteNombre={`${patient.nombre} ${patient.apellido_paterno} ${patient.apellido_materno || ''}`}
        expediente={patient.expediente_clinico}
      />

      {/* Modal de Traslado Intrahospitalario con Restricciones Clínicas */}
      {encuentroActivo && (
        <TrasladoModal
          isOpen={modalTrasladoOpen}
          onClose={() => setModalTrasladoOpen(false)}
          onSuccess={(updatedEnc) => {
            setEncuentroActivo(updatedEnc);
            setEncuentros(prev => prev.map(e => e.id_encuentro === updatedEnc.id_encuentro ? updatedEnc : e));
          }}
          idEncuentro={encuentroActivo.id_encuentro}
          areaActual={encuentroActivo.servicio_actual || encuentroActivo.area_ingreso}
          camaActual={encuentroActivo.cama_asignada}
          paciente={{
            nombre: patient.nombre,
            apellido_paterno: patient.apellido_paterno,
            apellido_materno: patient.apellido_materno,
            sexo: patient.sexo,
            edadAnios: edadInfo.anios,
            edadTexto: edadInfo.texto,
            expediente_clinico: patient.expediente_clinico,
          }}
        />
      )}
    </div>
  );
}
