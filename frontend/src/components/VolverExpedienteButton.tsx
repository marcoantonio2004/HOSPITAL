import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { encuentro, peekApiCache } from '../services/api';

interface VolverExpedienteButtonProps {
  pacienteId?: number | string | null;
  encuentroId?: number | string | null;
  to?: string;
  label?: string;
}

/**
 * Botón estandarizado "Volver al expediente".
 * Se coloca siempre en la esquina superior izquierda de `.modulo-header-sticky`
 * para mantener ubicación, estilo y navegación consistentes en todos los módulos clínicos.
 */
export default function VolverExpedienteButton({
  pacienteId,
  encuentroId,
  to,
  label = 'Volver al expediente',
}: VolverExpedienteButtonProps) {
  const navigate = useNavigate();

  const resolvedTo =
    to || (pacienteId !== undefined && pacienteId !== null && String(pacienteId).trim() !== '' && String(pacienteId) !== 'undefined'
      ? `/pacientes/${pacienteId}`
      : null);

  if (resolvedTo) {
    return (
      <Link to={resolvedTo} className="btn-volver-expediente">
        <ArrowLeft size={14} aria-hidden="true" />
        <span>{label}</span>
      </Link>
    );
  }

  async function handleFallbackClick() {
    if (encuentroId) {
      const encNum = Number(encuentroId);
      if (Number.isFinite(encNum)) {
        const cached = peekApiCache<any>(`/pacientes/encuentros/${encNum}`);
        if (cached?.data?.id_paciente) {
          navigate(`/pacientes/${cached.data.id_paciente}`);
          return;
        }
        try {
          const res = await encuentro.get(encNum);
          if (res?.success && res.data?.id_paciente) {
            navigate(`/pacientes/${res.data.id_paciente}`);
            return;
          }
        } catch {
          // fallback below
        }
      }
    }
    navigate(-1);
  }

  return (
    <button type="button" onClick={handleFallbackClick} className="btn-volver-expediente">
      <ArrowLeft size={14} aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}
