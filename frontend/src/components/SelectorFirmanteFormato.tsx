import React, { useId, useRef } from 'react';
import { ShieldAlert, UserCheck, Users } from 'lucide-react';
import { calcularPartesEdad, formatNombrePaciente } from '../utils/pacienteDisplay';

export type FirmanteModo = 'paciente' | 'familiar';

const PARENTESCOS_MENOR = [
  { value: 'Padre/Madre', label: 'Padre / Madre' },
  { value: 'Tutor Legal', label: 'Tutor Legal' },
  { value: 'Familiar Responsable', label: 'Familiar Responsable' },
];

const PARENTESCOS_ADULTO_FAMILIAR = [
  { value: 'Padre/Madre', label: 'Padre / Madre' },
  { value: 'Cónyuge', label: 'Cónyuge / Pareja' },
  { value: 'Hijo(a)', label: 'Hijo(a)' },
  { value: 'Tutor Legal', label: 'Tutor / Representante Legal' },
  { value: 'Familiar Responsable', label: 'Familiar Responsable' },
];

export function esPacienteMenor(paciente: any): boolean {
  const partes = calcularPartesEdad(paciente);
  return partes !== null && partes.anios < 18;
}

export function normalizarParentescoFamiliar(raw?: string | null, esMenor = false): string {
  const clean = String(raw || '').trim();
  if (!clean) return esMenor ? 'Padre/Madre' : 'Familiar Responsable';

  const key = clean
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (key === 'TITULAR' || key === 'PACIENTE') {
    return esMenor ? 'Padre/Madre' : 'Familiar Responsable';
  }
  if (key.includes('MADRE') || key.includes('PADRE') || key.includes('MAMA') || key.includes('PAPA')) {
    return 'Padre/Madre';
  }
  if (key.includes('TUTOR') || key.includes('REPRESENTANTE')) {
    return 'Tutor Legal';
  }
  if (!esMenor && (key.includes('CONYUGE') || key.includes('ESPOS') || key.includes('PAREJA') || key.includes('CONCUBIN'))) {
    return 'Cónyuge';
  }
  if (!esMenor && (key === 'HIJO' || key === 'HIJA' || key.includes('HIJO('))) {
    return 'Hijo(a)';
  }
  if (key.includes('FAMILIAR')) {
    return 'Familiar Responsable';
  }
  return clean;
}

export function getFamiliarResponsableDefault(paciente: any): { nombre: string; parentesco: string } {
  const menor = esPacienteMenor(paciente);
  const nombrePac = formatNombrePaciente(paciente);
  const candidato = String(paciente?.tutor_nombre || paciente?.contacto_emergencia_nombre || '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
  const nombre = candidato && candidato !== nombrePac ? candidato : '';
  const parentesco = normalizarParentescoFamiliar(
    paciente?.tutor_parentesco || paciente?.contacto_emergencia_parentesco,
    menor
  );
  return { nombre, parentesco };
}

export function getFirmanteInicial(
  paciente: any,
  savedNombre?: string | null,
  savedParentesco?: string | null,
  defaultAdultoModo: FirmanteModo = 'paciente'
): { modo: FirmanteModo; nombre: string; parentesco: string } {
  const menor = esPacienteMenor(paciente);
  const nombrePacRaw = formatNombrePaciente(paciente);
  const nombrePac = nombrePacRaw === '--' ? '' : nombrePacRaw;
  const fam = getFamiliarResponsableDefault(paciente);

  const savedNom = String(savedNombre || '').replace(/\s+/g, ' ').trim().toUpperCase();
  const savedPar = String(savedParentesco || '').trim();

  if (menor) {
    // Nunca usar el nombre del menor de edad ni "Titular" como firmante
    if (savedNom && savedNom !== nombrePac) {
      return {
        modo: 'familiar',
        nombre: savedNom,
        parentesco: normalizarParentescoFamiliar(savedPar, true),
      };
    }
    return {
      modo: 'familiar',
      nombre: fam.nombre,
      parentesco: fam.parentesco,
    };
  }

  // Paciente adulto (>= 18)
  if (savedNom) {
    const parKey = savedPar.toLowerCase();
    let modoDetectado: FirmanteModo;
    if (parKey === 'titular') {
      modoDetectado = 'paciente';
    } else if (savedPar) {
      modoDetectado = 'familiar';
    } else {
      modoDetectado = nombrePac && savedNom === nombrePac ? 'paciente' : 'familiar';
    }
    return {
      modo: modoDetectado,
      nombre: savedNom,
      parentesco: modoDetectado === 'paciente' ? 'Titular' : normalizarParentescoFamiliar(savedPar, false),
    };
  }

  if (defaultAdultoModo === 'familiar') {
    return {
      modo: 'familiar',
      nombre: fam.nombre,
      parentesco: fam.parentesco,
    };
  }

  return {
    modo: 'paciente',
    nombre: nombrePac,
    parentesco: 'Titular',
  };
}

export interface SelectorFirmanteFormatoProps {
  paciente: any;
  modo: FirmanteModo;
  nombre: string;
  parentesco?: string;
  showParentesco?: boolean;
  required?: boolean;
  nombreInputName?: string;
  parentescoSelectName?: string;
  legendText?: string;
  onChange: (next: { modo: FirmanteModo; nombre: string; parentesco: string }) => void;
}

export default function SelectorFirmanteFormato({
  paciente,
  modo,
  nombre,
  parentesco = 'Titular',
  showParentesco = true,
  required = true,
  nombreInputName = 'firma_nombre',
  parentescoSelectName = 'firma_parentesco',
  legendText = '¿Quién firmará este formato?',
  onChange,
}: SelectorFirmanteFormatoProps) {
  const uid = useId();
  const esMenor = esPacienteMenor(paciente);
  const nombrePacRaw = formatNombrePaciente(paciente);
  const nombrePaciente = nombrePacRaw === '--' ? '' : nombrePacRaw;
  const famDefault = getFamiliarResponsableDefault(paciente);

  const lastFamiliarNombreRef = useRef<string>('');
  const lastFamiliarParentescoRef = useRef<string>('');

  const modoEfectivo: FirmanteModo = esMenor ? 'familiar' : modo;
  const parentescoEfectivo =
    modoEfectivo === 'paciente'
      ? 'Titular'
      : normalizarParentescoFamiliar(parentesco, esMenor);

  if (modoEfectivo === 'familiar' && nombre.trim() && nombre.trim().toUpperCase() !== nombrePaciente) {
    lastFamiliarNombreRef.current = nombre.trim().toUpperCase();
  }
  if (modoEfectivo === 'familiar' && parentescoEfectivo && parentescoEfectivo !== 'Titular') {
    lastFamiliarParentescoRef.current = parentescoEfectivo;
  }

  const opcionesBase = esMenor ? PARENTESCOS_MENOR : PARENTESCOS_ADULTO_FAMILIAR;
  const opcionesParentesco =
    parentescoEfectivo &&
    parentescoEfectivo !== 'Titular' &&
    !opcionesBase.some((o) => o.value === parentescoEfectivo)
      ? [...opcionesBase, { value: parentescoEfectivo, label: parentescoEfectivo }]
      : opcionesBase;

  function handleSelectModo(nuevoModo: FirmanteModo) {
    if (esMenor) return;
    if (nuevoModo === 'paciente') {
      if (modoEfectivo === 'familiar' && nombre.trim() && nombre.trim().toUpperCase() !== nombrePaciente) {
        lastFamiliarNombreRef.current = nombre.trim().toUpperCase();
      }
      onChange({
        modo: 'paciente',
        nombre: nombrePaciente,
        parentesco: 'Titular',
      });
    } else {
      const nextNombre = lastFamiliarNombreRef.current || famDefault.nombre || '';
      const nextPar = lastFamiliarParentescoRef.current || famDefault.parentesco;
      onChange({
        modo: 'familiar',
        nombre: nextNombre,
        parentesco: nextPar,
      });
    }
  }

  const radioName = `firmante-modo-${uid}`;
  const radioPacId = `firmante-pac-${uid}`;
  const radioFamId = `firmante-fam-${uid}`;
  const nombreId = `firmante-nombre-${uid}`;
  const parentescoId = `firmante-parentesco-${uid}`;
  const menorHintId = `firmante-menor-hint-${uid}`;

  return (
    <div className="firmante-selector">
      {esMenor ? (
        <div id={menorHintId} className="firmante-menor-alert" role="status">
          <ShieldAlert size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }} />
          <div>
            <strong>Paciente menor de edad:</strong> la firma corresponde al padre, madre, tutor legal o familiar responsable.
          </div>
        </div>
      ) : (
        <fieldset className="firmante-fieldset">
          <legend className="firmante-legend">{legendText}</legend>
          <div className="firmante-radio-grid">
            <label
              htmlFor={radioPacId}
              className={`firmante-radio-card ${modoEfectivo === 'paciente' ? 'is-selected' : ''}`}
            >
              <input
                id={radioPacId}
                type="radio"
                name={radioName}
                value="paciente"
                checked={modoEfectivo === 'paciente'}
                onChange={() => handleSelectModo('paciente')}
              />
              <span className="firmante-radio-indicator" aria-hidden="true" />
              <span className="firmante-radio-copy">
                <span className="firmante-radio-title">
                  <UserCheck size={14} aria-hidden="true" /> El paciente (Titular)
                </span>
                <small>{nombrePaciente || 'Paciente titular'}</small>
              </span>
            </label>

            <label
              htmlFor={radioFamId}
              className={`firmante-radio-card ${modoEfectivo === 'familiar' ? 'is-selected' : ''}`}
            >
              <input
                id={radioFamId}
                type="radio"
                name={radioName}
                value="familiar"
                checked={modoEfectivo === 'familiar'}
                onChange={() => handleSelectModo('familiar')}
              />
              <span className="firmante-radio-indicator" aria-hidden="true" />
              <span className="firmante-radio-copy">
                <span className="firmante-radio-title">
                  <Users size={14} aria-hidden="true" /> Familiar responsable
                </span>
                <small>{famDefault.nombre || 'Representante legal o acompañante'}</small>
              </span>
            </label>
          </div>
        </fieldset>
      )}

      <div
        className="form-grid"
        style={{
          gridTemplateColumns: showParentesco ? 'repeat(auto-fit, minmax(240px, 1fr))' : '1fr',
          gap: 12,
        }}
      >
        <div className="form-group">
          <label htmlFor={nombreId}>
            {modoEfectivo === 'familiar'
              ? 'Nombre completo del familiar responsable / tutor'
              : 'Nombre completo del paciente que firma'}
            {required && <span aria-hidden="true" style={{ color: '#dc2626', marginLeft: 3 }}>*</span>}
          </label>
          <input
            id={nombreId}
            name={nombreInputName}
            type="text"
            autoComplete="name"
            value={nombre}
            onChange={(e) => {
              const upper = e.target.value.toUpperCase();
              if (modoEfectivo === 'familiar') {
                lastFamiliarNombreRef.current = upper;
              }
              onChange({
                modo: modoEfectivo,
                nombre: upper,
                parentesco: parentescoEfectivo,
              });
            }}
            placeholder={
              modoEfectivo === 'familiar'
                ? 'NOMBRE COMPLETO DEL PADRE, MADRE, TUTOR O FAMILIAR RESPONSABLE'
                : 'NOMBRE COMPLETO DEL PACIENTE'
            }
            aria-describedby={esMenor ? menorHintId : undefined}
            required={required}
          />
        </div>

        {showParentesco && (
          <div className="form-group">
            <label htmlFor={parentescoId}>Parentesco o calidad jurídica</label>
            {modoEfectivo === 'paciente' ? (
              <input
                id={parentescoId}
                name={parentescoSelectName}
                type="text"
                value="Titular (Paciente)"
                readOnly
                className="firmante-readonly-input"
              />
            ) : (
              <select
                id={parentescoId}
                name={parentescoSelectName}
                value={parentescoEfectivo}
                onChange={(e) => {
                  lastFamiliarParentescoRef.current = e.target.value;
                  onChange({
                    modo: 'familiar',
                    nombre,
                    parentesco: e.target.value,
                  });
                }}
              >
                {opcionesParentesco.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
