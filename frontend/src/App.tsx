import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';

// Auth (carga inmediata para LCP óptimo en pantalla de acceso)
import Login from './pages/auth/Login';
import Layout from './components/Layout';
import RequireRole from './components/RequireRole';
import PageLoader from './components/PageLoader';

// Core (code-splitting por ruta para reducir bundle inicial)
const Dashboard = lazy(() => import('./pages/dashboard/Dashboard'));
const Pacientes = lazy(() => import('./pages/pacientes/Pacientes'));
const NuevoPaciente = lazy(() => import('./pages/pacientes/NuevoPaciente'));
const EditarPaciente = lazy(() => import('./pages/pacientes/EditarPaciente'));
const DetallePaciente = lazy(() => import('./pages/pacientes/DetallePaciente'));

// Clinica (se acceden desde DetallePaciente)
const HistoriaClinica = lazy(() => import('./pages/clinica/HistoriaClinica'));
const ConsultaUrgencias = lazy(() => import('./pages/clinica/ConsultaUrgencias'));

// Formatos Oficiales (NOM-004-SSA3 / SINBA / Planificación Familiar)
const AvisoPrivacidad = lazy(() => import('./pages/modulos/AvisoPrivacidad'));
const Consentimiento = lazy(() => import('./pages/modulos/Consentimiento'));
const AnticoncepcionQuirurgica = lazy(() => import('./pages/modulos/AnticoncepcionQuirurgica'));
const ConsentimientoAnticonceptivo = lazy(() => import('./pages/modulos/ConsentimientoAnticonceptivo'));
const HojaFrontal = lazy(() => import('./pages/modulos/HojaFrontal'));
const HCPediatrica = lazy(() => import('./pages/modulos/HCPediatrica'));
const EvolucionDiaria = lazy(() => import('./pages/modulos/EvolucionDiaria'));
const NotaEgreso = lazy(() => import('./pages/modulos/NotaEgreso'));
const IndicacionesMedicas = lazy(() => import('./pages/modulos/IndicacionesMedicas'));
const HojaHospitalizacionSINBA14 = lazy(() => import('./pages/modulos/HojaHospitalizacionSINBA14'));
const HojaDiariaUrgenciasSINBA16 = lazy(() => import('./pages/modulos/HojaDiariaUrgenciasSINBA16'));
const Partograma = lazy(() => import('./pages/modulos/Partograma'));
const SolicitudLaboratorio = lazy(() => import('./pages/modulos/SolicitudLaboratorio'));
const SolicitudGabinete = lazy(() => import('./pages/modulos/SolicitudGabinete'));
const Interconsultas = lazy(() => import('./pages/modulos/Interconsultas'));
const AtencionParto = lazy(() => import('./pages/modulos/AtencionParto'));
const NotaIngreso = lazy(() => import('./pages/modulos/NotaIngreso'));
const Internamiento = lazy(() => import('./pages/modulos/Internamiento'));
const Referencia = lazy(() => import('./pages/modulos/Referencia'));
const ConfiguracionLogos = lazy(() => import('./pages/configuracion/ConfiguracionLogos'));
const AreaClinica = lazy(() => import('./pages/areas/AreaClinica'));
const GestionCamas = lazy(() => import('./pages/camas/GestionCamas'));
const PersonalMedico = lazy(() => import('./pages/personal/PersonalMedico'));
const BitacoraAuditoria = lazy(() => import('./pages/auditoria/BitacoraAuditoria'));
const NotFound = lazy(() => import('./pages/NotFound'));

function ProtectedRoute() {
  const { user, loading } = useAuth();
  if (loading) return <PageLoader fullScreen label="Verificando sesión institucional..." />;
  if (!user) return <Navigate to="/login" replace />;
  return <Layout />;
}

export default function App() {
  const { user } = useAuth();

  return (
    <Suspense fallback={<PageLoader label="Cargando módulo clínico..." />}>
      <Routes>
        <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />

      <Route element={<ProtectedRoute />}>
        {/* Dashboard (Acceso a todos los roles, se adapta dinámicamente) */}
        <Route path="/" element={<Dashboard />} />

        {/* CRUD Pacientes */}
        <Route path="/pacientes" element={<Pacientes />} />
        <Route
          path="/pacientes/nuevo"
          element={
            <RequireRole roles={['admision', 'medico']} moduloNombre="el Registro y Alta de Nuevos Pacientes">
              <NuevoPaciente />
            </RequireRole>
          }
        />
        <Route path="/pacientes/:id" element={<DetallePaciente />} />
        <Route
          path="/pacientes/:id/editar"
          element={
            <RequireRole roles={['admision', 'medico']} moduloNombre="la Edición de Datos Demográficos">
              <EditarPaciente />
            </RequireRole>
          }
        />

        {/* BLOQUE 0: INGRESO (Admisión y Personal Médico) */}
        <Route
          path="/encuentros/:id/aviso-privacidad"
          element={
            <RequireRole roles={['admision', 'medico']} moduloNombre="el Aviso de Privacidad y Consentimiento de Datos">
              <AvisoPrivacidad />
            </RequireRole>
          }
        />
        <Route
          path="/encuentros/:id/consentimiento"
          element={
            <RequireRole roles={['admision', 'medico']} moduloNombre="la Carta de Consentimiento Informado">
              <Consentimiento />
            </RequireRole>
          }
        />
        <Route
          path="/encuentros/:id/consentimiento-anticonceptivo"
          element={
            <RequireRole roles={['admision', 'medico', 'enfermeria', 'obstetricia']} moduloNombre="el Consentimiento para Método Anticonceptivo">
              <ConsentimientoAnticonceptivo />
            </RequireRole>
          }
        />
        <Route
          path="/encuentros/:id/anticoncepcion-quirurgica"
          element={
            <RequireRole roles={['admision', 'medico', 'obstetricia']} moduloNombre="la Autorización Voluntaria de Anticoncepción Quirúrgica Femenina (OTB)">
              <AnticoncepcionQuirurgica />
            </RequireRole>
          }
        />

        {/* BLOQUE 1: NÚCLEO DEL EXPEDIENTE (NOM-004-SSA3-2012) */}
        <Route
          path="/encuentros/:id/hoja-frontal"
          element={
            <RequireRole roles={['admision', 'medico']} moduloNombre="la Hoja Frontal del Expediente">
              <HojaFrontal />
            </RequireRole>
          }
        />
        <Route
          path="/encuentros/:id/historia-clinica"
          element={
            <RequireRole roles={['medico']} moduloNombre="la Historia Clínica General de Adultos">
              <HistoriaClinica />
            </RequireRole>
          }
        />
        <Route
          path="/encuentros/:id/hc-pediatrica"
          element={
            <RequireRole roles={['medico', 'pediatria']} moduloNombre="la Historia Clínica Pediátrica">
              <HCPediatrica />
            </RequireRole>
          }
        />
        <Route
          path="/encuentros/:id/evolucion"
          element={
            <RequireRole roles={['medico', 'enfermeria']} moduloNombre="las Notas de Evolución y Signos Vitales">
              <EvolucionDiaria />
            </RequireRole>
          }
        />
        <Route
          path="/encuentros/:id/nota-egreso"
          element={
            <RequireRole roles={['medico']} moduloNombre="la Nota de Egreso y Contrarreferencia">
              <NotaEgreso />
            </RequireRole>
          }
        />

        {/* BLOQUE 2: ÁREAS Y SERVICIOS */}
        <Route
          path="/encuentros/:id/urgencias"
          element={
            <RequireRole roles={['medico']} moduloNombre="la Hoja de Consulta de Urgencias y Triage">
              <ConsultaUrgencias />
            </RequireRole>
          }
        />
        <Route
          path="/encuentros/:id/sinba-16"
          element={
            <RequireRole roles={['medico']} moduloNombre="la Hoja Diaria de Urgencias (SINBA-16)">
              <HojaDiariaUrgenciasSINBA16 />
            </RequireRole>
          }
        />
        <Route
          path="/encuentros/:id/indicaciones"
          element={
            <RequireRole roles={['medico', 'enfermeria']} moduloNombre="la Hoja de Indicaciones Médicas y Fármacos">
              <IndicacionesMedicas />
            </RequireRole>
          }
        />
        <Route
          path="/encuentros/:id/sinba-14"
          element={
            <RequireRole roles={['medico']} moduloNombre="la Hoja de Hospitalización (SINBA-14)">
              <HojaHospitalizacionSINBA14 />
            </RequireRole>
          }
        />
        <Route
          path="/encuentros/:id/partograma"
          element={
            <RequireRole roles={['medico', 'enfermeria', 'obstetricia']} moduloNombre="el Partograma y Curvas de Vigilancia">
              <Partograma />
            </RequireRole>
          }
        />
        <Route
          path="/encuentros/:id/atencion-parto"
          element={
            <RequireRole roles={['medico', 'obstetricia']} moduloNombre="la Nota de Atención de Parto y Nacimiento">
              <AtencionParto />
            </RequireRole>
          }
        />
        <Route
          path="/encuentros/:id/nota-ingreso"
          element={
            <RequireRole roles={['medico']} moduloNombre="la Nota Médica de Ingreso Hospitalario">
              <NotaIngreso />
            </RequireRole>
          }
        />
        <Route
          path="/encuentros/:id/internamiento"
          element={
            <RequireRole roles={['medico', 'enfermeria']} moduloNombre="la Orden de Internamiento Hospitalario">
              <Internamiento />
            </RequireRole>
          }
        />
        <Route
          path="/encuentros/:id/referencia"
          element={
            <RequireRole roles={['medico']} moduloNombre="la Hoja de Referencia y Traslado Interhospitalario">
              <Referencia />
            </RequireRole>
          }
        />

        {/* BLOQUE 3: ESTUDIOS Y SOLICITUDES */}
        <Route
          path="/encuentros/:id/laboratorio"
          element={
            <RequireRole roles={['medico', 'laboratorio']} moduloNombre="la Solicitud de Laboratorio Clínico">
              <SolicitudLaboratorio />
            </RequireRole>
          }
        />
        <Route
          path="/encuentros/:id/gabinete"
          element={
            <RequireRole roles={['medico', 'laboratorio']} moduloNombre="la Solicitud y Reporte de Gabinete / Rayos X">
              <SolicitudGabinete />
            </RequireRole>
          }
        />
        <Route
          path="/encuentros/:id/interconsultas"
          element={
            <RequireRole roles={['medico']} moduloNombre="la Solicitud de Interconsulta Médica Especializada">
              <Interconsultas />
            </RequireRole>
          }
        />

        {/* CONFIGURACIÓN Y PERSONAL (Exclusivo Administración) */}
        <Route
          path="/configuracion"
          element={
            <RequireRole roles={['admin']} moduloNombre="la Configuración General del Sistema">
              <ConfiguracionLogos />
            </RequireRole>
          }
        />
        <Route
          path="/configuracion/logos"
          element={
            <RequireRole roles={['admin']} moduloNombre="la Configuración de Logotipos y Membretes">
              <ConfiguracionLogos />
            </RequireRole>
          }
        />
        <Route
          path="/personal-medico"
          element={
            <RequireRole roles={['admin']} moduloNombre="el Directorio y Gestión de Personal Médico">
              <PersonalMedico />
            </RequireRole>
          }
        />
        <Route
          path="/auditoria"
          element={
            <RequireRole roles={['admin']} moduloNombre="la Bitácora de Auditoría (audit_log)">
              <BitacoraAuditoria />
            </RequireRole>
          }
        />

        {/* GESTIÓN Y ASIGNACIÓN DE CAMAS */}
        <Route path="/camas" element={<GestionCamas />} />

        {/* ÁREAS MÉDICAS Y CENSO HOSPITALARIO */}
        <Route path="/areas" element={<Navigate to="/areas/todas" replace />} />
        <Route path="/areas/:areaId" element={<AreaClinica />} />

        {/* Redirects y rutas directas de áreas médicas */}
        <Route path="/buscar" element={<Navigate to="/pacientes" replace />} />
        <Route path="/admision" element={<Navigate to="/areas/admision" replace />} />
        <Route path="/admision/nuevo" element={<Navigate to="/pacientes/nuevo" replace />} />
        <Route path="/urgencias" element={<Navigate to="/areas/urgencias" replace />} />
        <Route path="/hospitalizacion" element={<Navigate to="/areas/hospitalizacion" replace />} />
        <Route path="/tococirugia" element={<Navigate to="/areas/tococirugia" replace />} />
        <Route path="/pediatria" element={<Navigate to="/areas/pediatria" replace />} />
        <Route path="/consulta-externa" element={<Navigate to="/areas/consulta_externa" replace />} />
        <Route path="/consulta_externa" element={<Navigate to="/areas/consulta_externa" replace />} />

        <Route path="*" element={<NotFound />} />
      </Route>
      <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
