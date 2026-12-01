/**
 * Utilidades de formato para campos autocompletados del Maestro de Pacientes.
 * Calcula edad como respaldo desde fecha_nacimiento si no viene precalculada del API,
 * maneja correctamente recién nacidos (0 años) y formatea sexo y domicilio.
 */

export function calcularPartesEdad(paciente: any): { anios: number; meses: number; dias: number } | null {
  if (!paciente) return null;
  if (typeof paciente.edad === 'number' && !Number.isNaN(paciente.edad)) {
    return {
      anios: paciente.edad,
      meses: typeof paciente.edad_meses === 'number' ? paciente.edad_meses : 0,
      dias: typeof paciente.edad_dias === 'number' ? paciente.edad_dias : 0,
    };
  }
  const rawDob = paciente.fecha_nacimiento;
  if (!rawDob) return null;

  const isoMatch = typeof rawDob === 'string' && rawDob.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const nac = isoMatch
    ? new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]))
    : new Date(rawDob);
  if (Number.isNaN(nac.getTime())) return null;

  const hoy = new Date();
  let anios = hoy.getFullYear() - nac.getFullYear();
  let meses = hoy.getMonth() - nac.getMonth();
  let dias = hoy.getDate() - nac.getDate();

  if (dias < 0) {
    meses -= 1;
    const prevMonthLastDay = new Date(hoy.getFullYear(), hoy.getMonth(), 0).getDate();
    dias += prevMonthLastDay;
  }
  if (meses < 0) {
    anios -= 1;
    meses += 12;
  }

  return {
    anios: Math.max(0, anios),
    meses: Math.max(0, meses),
    dias: Math.max(0, dias),
  };
}

export function formatEdadPaciente(paciente: any, incluirMeses = false): string {
  const partes = calcularPartesEdad(paciente);
  if (!partes) return '--';

  if (incluirMeses) {
    const labelAnios = partes.anios === 1 ? '1 año' : `${partes.anios} años`;
    const labelMeses = partes.meses === 1 ? '1 mes' : `${partes.meses} meses`;
    if (partes.anios === 0 && partes.meses === 0) {
      return partes.dias === 1 ? '1 día' : `${partes.dias} días`;
    }
    return `${labelAnios} (${labelMeses})`;
  }

  if (partes.anios === 0) {
    if (partes.meses > 0) {
      return partes.meses === 1 ? '1 mes' : `${partes.meses} meses`;
    }
    return partes.dias === 1 ? '1 día' : `${partes.dias} días`;
  }

  return partes.anios === 1 ? '1 año' : `${partes.anios} años`;
}

export function formatSexoPaciente(sexo?: string | null): string {
  if (!sexo) return '--';
  const s = String(sexo).trim().toUpperCase();
  if (s === 'M' || s === 'MASCULINO' || s === 'HOMBRE' || s === 'H') return 'Masculino';
  if (s === 'F' || s === 'FEMENINO' || s === 'MUJER') return 'Femenino';
  if (s.includes('INTER')) return 'Intersexual';
  return String(sexo);
}

export function formatDomicilioPaciente(paciente: any, fallback = 'San Felipe del Progreso'): string {
  if (!paciente) return fallback;
  const directo = (paciente.domicilio || '').trim();
  const partes = [
    directo && directo !== 'S/C' ? directo : '',
    paciente.domicilio_nombre_vialidad
      ? `${paciente.domicilio_tipo_vialidad || ''} ${paciente.domicilio_nombre_vialidad} ${paciente.domicilio_num_exterior || ''}`.trim()
      : '',
    paciente.domicilio_nombre_asentamiento || '',
    paciente.domicilio_localidad || '',
    paciente.domicilio_municipio || '',
    paciente.domicilio_entidad || '',
  ].filter(Boolean);

  const unique: string[] = [];
  for (const part of partes) {
    if (!unique.some((u) => u.toLowerCase().includes(part.toLowerCase()))) {
      unique.push(part);
    }
  }

  const base = unique.length > 0 ? unique.join(', ') : (directo || fallback);
  const cp = (paciente.domicilio_cp || '').trim();
  if (cp && !base.includes(cp)) {
    return `${base}, C.P. ${cp}`;
  }
  return base;
}

export function formatNombrePaciente(paciente: any): string {
  if (!paciente) return '--';
  return `${paciente.nombre || ''} ${paciente.apellido_paterno || ''} ${paciente.apellido_materno || ''}`
    .replace(/\s+/g, ' ')
    .trim() || '--';
}
