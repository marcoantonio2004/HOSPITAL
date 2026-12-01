/**
 * Utilidades obstétricas clínicas (NOM-007-SSA2 / IMSS Bienestar).
 * Cálculos estrictos en UTC sobre fechas ISO YYYY-MM-DD para evitar desfases por zona horaria.
 */

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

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

function diasEnMesUtc(year: number, monthZeroBased: number): number {
  return new Date(Date.UTC(year, monthZeroBased + 1, 0)).getUTCDate();
}

/**
 * Calcula la Fecha Probable de Parto (F.P.P.) a partir de la F.U.M. usando la Regla de Naegele:
 *   1. Sumar 7 días a la F.U.M.
 *   2. Restar 3 meses y sumar 1 año (equivalente calendario exacto: +9 meses)
 * Ajusta el día al último día válido del mes destino (ej. 28/29 feb) si la suma cae en 29-31.
 */
export function calcularFppDesdeFum(fumIso?: string | null): string {
  const fum = parseIsoUtc(fumIso);
  if (!fum) return '';

  // Paso 1: F.U.M. + 7 días
  const plus7 = new Date(fum.getTime() + 7 * MS_PER_DAY);
  const y = plus7.getUTCFullYear();
  const m = plus7.getUTCMonth(); // 0..11
  const d = plus7.getUTCDate();

  // Paso 2: - 3 meses + 1 año (equivalente exacto a +9 meses en los 12 meses del año)
  const totalMeses = y * 12 + m + 9;
  const targetY = Math.floor(totalMeses / 12);
  const targetM = totalMeses % 12;
  const targetD = Math.min(d, diasEnMesUtc(targetY, targetM));

  return formatUtcIso(new Date(Date.UTC(targetY, targetM, targetD)));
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
