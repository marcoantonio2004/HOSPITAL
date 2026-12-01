/**
 * Utilidades obstétricas clínicas (NOM-007-SSA2 / IMSS Bienestar).
 * Cálculos estrictos en UTC sobre fechas ISO YYYY-MM-DD para evitar desfases por zona horaria.
 */

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;
export const DIAS_GESTACION_FPP = 280; // 40 semanas exactas (Regla de Naegele estándar)

function parseIsoUtc(iso?: string | null): Date | null {
  if (!iso) return null;
  const clean = String(iso).trim().substring(0, 10);
  const match = ISO_DATE_RE.exec(clean);
  if (!match) return null;
  const y = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  const d = parseInt(match[3], 10);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return dt;
}

function formatUtcIso(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Calcula la Fecha Probable de Parto (F.P.P.) a partir de la F.U.M.
 * Estándar clínico: F.U.M. + 280 días exactos (40.0 semanas de gestación).
 */
export function calcularFppDesdeFum(fumIso?: string | null): string {
  const fum = parseIsoUtc(fumIso);
  if (!fum) return '';
  const fpp = new Date(fum.getTime() + DIAS_GESTACION_FPP * MS_PER_DAY);
  return formatUtcIso(fpp);
}

export interface ResultadoSdg {
  semanas: number;
  dias: number;
  totalDias: number;
  formato: string; // ej. "38.4"
  texto: string;   // ej. "38 sem 4 días"
}

/**
 * Calcula las Semanas de Gestación (SDG) transcurridas desde la F.U.M. hasta la fecha de referencia (por defecto hoy).
 * Retorna null si la F.U.M. es futura o supera 45 semanas (315 días).
 */
export function calcularSdgDesdeFum(
  fumIso?: string | null,
  fechaReferenciaIso?: string | null
): ResultadoSdg | null {
  const fum = parseIsoUtc(fumIso);
  if (!fum) return null;

  let ref: Date | null = parseIsoUtc(fechaReferenciaIso);
  if (!ref) {
    const now = new Date();
    ref = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  }

  const totalDias = Math.round((ref.getTime() - fum.getTime()) / MS_PER_DAY);
  if (totalDias < 0 || totalDias > 315) return null;

  const semanas = Math.floor(totalDias / 7);
  const dias = totalDias % 7;
  return {
    semanas,
    dias,
    totalDias,
    formato: `${semanas}.${dias}`,
    texto: `${semanas} sem ${dias} ${dias === 1 ? 'día' : 'días'}`,
  };
}

export function esFechaFutura(iso?: string | null): boolean {
  const dt = parseIsoUtc(iso);
  if (!dt) return false;
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return dt.getTime() > todayUtc;
}
