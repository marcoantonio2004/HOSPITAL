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

export function formatDomicilioPaciente(paciente: any, fallback = '--'): string {
  if (!paciente) return fallback;
  const cleanPart = (v: any) => {
    const s = String(v ?? '').trim();
    if (!s || s === ',' || s.toUpperCase() === 'S/C' || s.toUpperCase() === 'S/N' || s === '--') return '';
    return s;
  };

  const directo = cleanPart(paciente.domicilio);
  const vialidad = cleanPart(paciente.domicilio_nombre_vialidad)
    ? `${cleanPart(paciente.domicilio_tipo_vialidad)} ${cleanPart(paciente.domicilio_nombre_vialidad)} ${cleanPart(paciente.domicilio_num_exterior)}`.replace(/\s+/g, ' ').trim()
    : '';
  const partes = [
    directo,
    vialidad,
    cleanPart(paciente.domicilio_nombre_asentamiento),
    cleanPart(paciente.domicilio_localidad),
    cleanPart(paciente.domicilio_municipio),
    cleanPart(paciente.domicilio_entidad),
  ].filter(Boolean);

  const unique: string[] = [];
  for (const part of partes) {
    if (!unique.some((u) => u.toLowerCase().includes(part.toLowerCase()))) {
      unique.push(part);
    }
  }

  const base = unique.join(', ').replace(/^[,\s]+|[,\s]+$/g, '');
  const cp = cleanPart(paciente.domicilio_cp);
  if (!base && !cp) return fallback;
  if (!base && cp) return `C.P. ${cp}`;
  if (cp && !base.includes(cp)) {
    return `${base}, C.P. ${cp}`;
  }
  return base || fallback;
}

export function formatAreaNombre(areaRaw?: string | null): string {
  if (!areaRaw) return 'Sin área asignada';
  const raw = String(areaRaw).trim();
  const key = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s-]+/g, '_');

  const MAP: Record<string, string> = {
    todas: 'Todas las Áreas',
    todas_las_areas: 'Todas las Áreas',
    censo: 'Todas las Áreas',
    admision: 'Admisión',
    admision_continua: 'Admisión',
    urgencias: 'Urgencias',
    urgencias_medicas: 'Urgencias',
    hospitalizacion: 'Hospitalización',
    hospitalizacion_general: 'Hospitalización General',
    piso: 'Hospitalización',
    tococirugia: 'Tococirugía',
    toco: 'Tococirugía',
    obstetricia: 'Tococirugía',
    tococirugia_y_obstetricia: 'Tococirugía y Obstetricia',
    pediatria: 'Pediatría',
    pediatria_medica: 'Pediatría',
    consulta_externa: 'Consulta Externa',
    consulta: 'Consulta Externa',
    laboratorio: 'Laboratorio Clínico',
    gabinete: 'Gabinete e Imagenología',
    cirugia: 'Cirugía General',
    cirugia_general: 'Cirugía General',
    medicina_interna: 'Medicina Interna',
    enfermeria: 'Enfermería',
    direccion: 'Dirección Médica',
    administracion: 'Administración',
  };

  if (MAP[key]) return MAP[key];
  // Si ya viene con mayúsculas/acentos legibles, conservarlo limpio
  if (/[A-ZÁÉÍÓÚÑ]/.test(raw)) return raw;
  return raw
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatFechaHoraEs(
  fecha?: string | Date | null,
  hora?: string | null,
  fallbackTimestamp?: string | Date | null
): string {
  const rawFecha = fecha ? String(fecha).trim() : '';
  const rawHora = hora ? String(hora).trim() : '';

  // Extraer YYYY-MM-DD sin desplazar día por zona horaria
  const isoDateMatch = rawFecha.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const timeMatch = rawHora.match(/^(\d{1,2}):(\d{2})/);

  let dateObj: Date | null = null;
  let hasTime = false;

  if (isoDateMatch) {
    const year = Number(isoDateMatch[1]);
    const month = Number(isoDateMatch[2]) - 1;
    const day = Number(isoDateMatch[3]);
    if (timeMatch) {
      dateObj = new Date(year, month, day, Number(timeMatch[1]), Number(timeMatch[2]));
      hasTime = true;
    } else if (fallbackTimestamp) {
      const fb = new Date(fallbackTimestamp);
      if (!Number.isNaN(fb.getTime())) {
        dateObj = new Date(year, month, day, fb.getHours(), fb.getMinutes());
        hasTime = true;
      } else {
        dateObj = new Date(year, month, day, 12, 0);
      }
    } else {
      dateObj = new Date(year, month, day, 12, 0);
    }
  } else if (fecha) {
    const parsed = new Date(fecha);
    if (!Number.isNaN(parsed.getTime())) {
      dateObj = parsed;
      hasTime = !rawFecha.endsWith('T00:00:00.000Z');
    }
  } else if (fallbackTimestamp) {
    const parsed = new Date(fallbackTimestamp);
    if (!Number.isNaN(parsed.getTime())) {
      dateObj = parsed;
      hasTime = true;
    }
  }

  if (!dateObj || Number.isNaN(dateObj.getTime())) return '--';

  const fechaFmt = dateObj.toLocaleDateString('es-MX', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).replace(/\.$/, '');

  if (!hasTime) return fechaFmt;

  const horaFmt = dateObj.toLocaleTimeString('es-MX', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  return `${fechaFmt}, ${horaFmt}`;
}

export function formatNombrePaciente(paciente: any): string {
  if (!paciente) return '--';
  return `${paciente.nombre || ''} ${paciente.apellido_paterno || ''} ${paciente.apellido_materno || ''}`
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase() || '--';
}
