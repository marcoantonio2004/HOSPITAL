import React from 'react';
import { Pencil } from 'lucide-react';

export interface DatosDgisPaciente {
  afiliacion: string;
  num_afiliacion: string;
  gratuidad: '' | 'true' | 'false';
  entidad_nacimiento: string;
  es_indigena: boolean;
  habla_lengua_indigena: boolean;
  lengua_indigena: string;
  es_afromexicano: boolean;
  es_migrante_retornado: boolean;
  comunidad_lgbt_estado: 'no' | 'si' | 'prefiere';
  identidad_lgbt: string;
  domicilio_entidad: string;
  domicilio_municipio: string;
  domicilio_localidad: string;
  domicilio_cp: string;
  domicilio_tipo_vialidad: string;
  domicilio_nombre_vialidad: string;
  domicilio_num_exterior: string;
  domicilio_num_interior: string;
  domicilio_tipo_asentamiento: string;
  domicilio_nombre_asentamiento: string;
}

export const EMPTY_DATOS_DGIS: DatosDgisPaciente = {
  afiliacion: 'No especificado',
  num_afiliacion: '',
  gratuidad: '',
  entidad_nacimiento: '',
  es_indigena: false,
  habla_lengua_indigena: false,
  lengua_indigena: '',
  es_afromexicano: false,
  es_migrante_retornado: false,
  comunidad_lgbt_estado: 'no',
  identidad_lgbt: '',
  domicilio_entidad: '',
  domicilio_municipio: '',
  domicilio_localidad: '',
  domicilio_cp: '',
  domicilio_tipo_vialidad: '',
  domicilio_nombre_vialidad: '',
  domicilio_num_exterior: '',
  domicilio_num_interior: '',
  domicilio_tipo_asentamiento: '',
  domicilio_nombre_asentamiento: '',
};

export function extractDatosDgisFromApi(pacienteData: any, docData: any): DatosDgisPaciente {
  const p = pacienteData || {};
  const d = docData || {};
  const idLgbtRaw = String(p.identidad_lgbt || '');
  const lgbtPref = idLgbtRaw.toLowerCase().includes('pref');
  const lgbtEstado: 'no' | 'si' | 'prefiere' = p.comunidad_lgbt === true
    ? 'si'
    : (lgbtPref ? 'prefiere' : 'no');

  let grat: '' | 'true' | 'false' = '';
  if (d.gratuidad === true) grat = 'true';
  else if (d.gratuidad === false) grat = 'false';

  return {
    afiliacion: p.afiliacion || 'No especificado',
    num_afiliacion: p.num_afiliacion || '',
    gratuidad: grat,
    entidad_nacimiento: p.entidad_nacimiento || p.lugar_nacimiento || '',
    es_indigena: Boolean(p.es_indigena),
    habla_lengua_indigena: Boolean(p.habla_lengua_indigena),
    lengua_indigena: p.lengua_indigena || '',
    es_afromexicano: Boolean(p.es_afromexicano),
    es_migrante_retornado: Boolean(p.es_migrante_retornado),
    comunidad_lgbt_estado: lgbtEstado,
    identidad_lgbt: lgbtPref ? '' : idLgbtRaw,
    domicilio_entidad: p.domicilio_entidad || '',
    domicilio_municipio: p.domicilio_municipio || '',
    domicilio_localidad: p.domicilio_localidad || '',
    domicilio_cp: p.domicilio_cp || '',
    domicilio_tipo_vialidad: p.domicilio_tipo_vialidad || '',
    domicilio_nombre_vialidad: p.domicilio_nombre_vialidad || '',
    domicilio_num_exterior: p.domicilio_num_exterior || '',
    domicilio_num_interior: p.domicilio_num_interior || '',
    domicilio_tipo_asentamiento: p.domicilio_tipo_asentamiento || '',
    domicilio_nombre_asentamiento: p.domicilio_nombre_asentamiento || '',
  };
}

export function buildDgisPayload(dgis: DatosDgisPaciente) {
  return {
    afiliacion: dgis.afiliacion || 'No especificado',
    num_afiliacion: dgis.num_afiliacion.trim() || null,
    gratuidad: dgis.gratuidad === 'true' ? true : (dgis.gratuidad === 'false' ? false : null),
    entidad_nacimiento: dgis.entidad_nacimiento.trim() || null,
    es_indigena: dgis.es_indigena,
    habla_lengua_indigena: dgis.habla_lengua_indigena,
    lengua_indigena: dgis.habla_lengua_indigena ? (dgis.lengua_indigena.trim() || null) : null,
    es_afromexicano: dgis.es_afromexicano,
    es_migrante_retornado: dgis.es_migrante_retornado,
    comunidad_lgbt_estado: dgis.comunidad_lgbt_estado,
    comunidad_lgbt: dgis.comunidad_lgbt_estado === 'si',
    identidad_lgbt: dgis.comunidad_lgbt_estado === 'si' ? (dgis.identidad_lgbt || null) : null,
    domicilio_entidad: dgis.domicilio_entidad.trim() || null,
    domicilio_municipio: dgis.domicilio_municipio.trim() || null,
    domicilio_localidad: dgis.domicilio_localidad.trim() || null,
    domicilio_cp: dgis.domicilio_cp.trim() || null,
    domicilio_tipo_vialidad: dgis.domicilio_tipo_vialidad.trim() || null,
    domicilio_nombre_vialidad: dgis.domicilio_nombre_vialidad.trim() || null,
    domicilio_num_exterior: dgis.domicilio_num_exterior.trim() || null,
    domicilio_num_interior: dgis.domicilio_num_interior.trim() || null,
    domicilio_tipo_asentamiento: dgis.domicilio_tipo_asentamiento.trim() || null,
    domicilio_nombre_asentamiento: dgis.domicilio_nombre_asentamiento.trim() || null,
  };
}

const AFILIACION_OPCIONES = [
  'No especificado',
  'OPD IMSS Bienestar',
  'IMSS',
  'ISSSTE',
  'PEMEX',
  'SEDENA',
  'SEMAR',
  'ISSFAM',
  'Otra',
  'Ninguna',
  'Se ignora',
];

const IDENTIDAD_LGBT_OPCIONES = [
  'Mujer trans',
  'Hombre trans',
  'Persona no binaria',
  'Lesbiana',
  'Gay',
  'Bisexual',
];

interface Props {
  idPrefix: string;
  value: DatosDgisPaciente;
  onChange: (updater: (prev: DatosDgisPaciente) => DatosDgisPaciente) => void;
  showLenguaIndigena?: boolean;
  showIdentidadLgbt?: boolean;
}

export default function DatosComplementariosDgis({
  idPrefix,
  value,
  onChange,
  showLenguaIndigena = false,
  showIdentidadLgbt = true,
}: Props) {
  const setField = <K extends keyof DatosDgisPaciente>(field: K, val: DatosDgisPaciente[K]) => {
    onChange((prev) => ({ ...prev, [field]: val }));
  };

  const hasDomicilioDesglosado = Boolean(
    value.domicilio_entidad ||
    value.domicilio_municipio ||
    value.domicilio_localidad ||
    value.domicilio_cp ||
    value.domicilio_tipo_vialidad ||
    value.domicilio_nombre_vialidad ||
    value.domicilio_num_exterior ||
    value.domicilio_num_interior ||
    value.domicilio_tipo_asentamiento ||
    value.domicilio_nombre_asentamiento
  );

  return (
    <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid #e2e8f0' }}>
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
        <span style={{ fontSize: 12.5, fontWeight: 700, color: '#0f3f2f' }}>
          Datos complementarios DGIS (afiliación, gratuidad y grupos prioritarios)
        </span>
        <span
          style={{
            fontSize: 10,
            padding: '2px 7px',
            borderRadius: 4,
            background: '#dcfce7',
            color: '#166534',
            fontFamily: 'monospace',
            fontWeight: 700,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 3,
          }}
        >
          <Pencil size={9} aria-hidden="true" /> EDITABLE
        </span>
        <span style={{ fontSize: 11.5, color: '#64748b' }}>
          — No vienen de Nuevo Paciente; se capturan aquí y se imprimen en el PDF oficial.
        </span>
      </div>

      <div className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
        <div className="form-group">
          <label htmlFor={`${idPrefix}-afiliacion`}>Afiliación a servicios de salud</label>
          <select
            id={`${idPrefix}-afiliacion`}
            name="afiliacion"
            value={value.afiliacion}
            onChange={(e) => setField('afiliacion', e.target.value)}
          >
            {AFILIACION_OPCIONES.map((op) => (
              <option key={op} value={op}>{op}</option>
            ))}
          </select>
        </div>

        <div className="form-group">
          <label htmlFor={`${idPrefix}-num-afiliacion`}>Núm. de afiliación (opcional)</label>
          <input
            id={`${idPrefix}-num-afiliacion`}
            name="num_afiliacion"
            type="text"
            value={value.num_afiliacion}
            onChange={(e) => setField('num_afiliacion', e.target.value.toUpperCase())}
            maxLength={18}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="Hasta 18 caracteres"
            style={{ fontFamily: 'monospace' }}
          />
        </div>

        <div className="form-group">
          <label htmlFor={`${idPrefix}-gratuidad`}>Gratuidad</label>
          <select
            id={`${idPrefix}-gratuidad`}
            name="gratuidad"
            value={value.gratuidad}
            onChange={(e) => setField('gratuidad', e.target.value as '' | 'true' | 'false')}
          >
            <option value="">— Seleccionar —</option>
            <option value="true">Sí (Gratuito)</option>
            <option value="false">No</option>
          </select>
        </div>

        <div className="form-group">
          <label htmlFor={`${idPrefix}-entidad-nac`}>Entidad o país de nacimiento</label>
          <input
            id={`${idPrefix}-entidad-nac`}
            name="entidad_nacimiento"
            type="text"
            value={value.entidad_nacimiento}
            onChange={(e) => setField('entidad_nacimiento', e.target.value)}
            maxLength={100}
            placeholder="Ej. Estado de México"
          />
        </div>

        <div className="form-group">
          <label htmlFor={`${idPrefix}-indigena`}>¿Se considera indígena?</label>
          <select
            id={`${idPrefix}-indigena`}
            name="es_indigena"
            value={value.es_indigena ? 'true' : 'false'}
            onChange={(e) => setField('es_indigena', e.target.value === 'true')}
          >
            <option value="false">No</option>
            <option value="true">Sí</option>
          </select>
        </div>

        {showLenguaIndigena && (
          <>
            <div className="form-group">
              <label htmlFor={`${idPrefix}-habla-lengua`}>¿Habla lengua indígena?</label>
              <select
                id={`${idPrefix}-habla-lengua`}
                name="habla_lengua_indigena"
                value={value.habla_lengua_indigena ? 'true' : 'false'}
                onChange={(e) => setField('habla_lengua_indigena', e.target.value === 'true')}
              >
                <option value="false">No</option>
                <option value="true">Sí</option>
              </select>
            </div>
            {value.habla_lengua_indigena && (
              <div className="form-group">
                <label htmlFor={`${idPrefix}-lengua`}>¿Qué lengua indígena?</label>
                <input
                  id={`${idPrefix}-lengua`}
                  name="lengua_indigena"
                  type="text"
                  value={value.lengua_indigena}
                  onChange={(e) => setField('lengua_indigena', e.target.value)}
                  maxLength={100}
                  placeholder="Ej. Mazahua, Otomí, Náhuatl"
                />
              </div>
            )}
          </>
        )}

        <div className="form-group">
          <label htmlFor={`${idPrefix}-afro`}>¿Se considera afromexicano?</label>
          <select
            id={`${idPrefix}-afro`}
            name="es_afromexicano"
            value={value.es_afromexicano ? 'true' : 'false'}
            onChange={(e) => setField('es_afromexicano', e.target.value === 'true')}
          >
            <option value="false">No</option>
            <option value="true">Sí</option>
          </select>
        </div>

        <div className="form-group">
          <label htmlFor={`${idPrefix}-migrante`}>¿Es migrante retornado?</label>
          <select
            id={`${idPrefix}-migrante`}
            name="es_migrante_retornado"
            value={value.es_migrante_retornado ? 'true' : 'false'}
            onChange={(e) => setField('es_migrante_retornado', e.target.value === 'true')}
          >
            <option value="false">No</option>
            <option value="true">Sí</option>
          </select>
        </div>

        <div className="form-group">
          <label htmlFor={`${idPrefix}-lgbt`}>¿Comunidad LGBT+? (mayores de 10 años)</label>
          <select
            id={`${idPrefix}-lgbt`}
            name="comunidad_lgbt_estado"
            value={value.comunidad_lgbt_estado}
            onChange={(e) => setField('comunidad_lgbt_estado', e.target.value as 'no' | 'si' | 'prefiere')}
          >
            <option value="no">No</option>
            <option value="si">Sí</option>
            <option value="prefiere">Prefiere no responder</option>
          </select>
        </div>

        {showIdentidadLgbt && value.comunidad_lgbt_estado === 'si' && (
          <div className="form-group">
            <label htmlFor={`${idPrefix}-lgbt-id`}>¿Cómo se identifica?</label>
            <select
              id={`${idPrefix}-lgbt-id`}
              name="identidad_lgbt"
              value={value.identidad_lgbt}
              onChange={(e) => setField('identidad_lgbt', e.target.value)}
            >
              <option value="">— Seleccionar —</option>
              {IDENTIDAD_LGBT_OPCIONES.map((op) => (
                <option key={op} value={op}>{op}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Domicilio desglosado DGIS (opcional / desplegable) */}
      <details
        open={hasDomicilioDesglosado}
        style={{
          marginTop: 14,
          padding: '10px 14px',
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: 8,
        }}
      >
        <summary style={{ cursor: 'pointer', fontSize: 12.5, fontWeight: 700, color: '#334155' }}>
          Domicilio desglosado para formato DGIS (editable — Entidad, Municipio, Localidad, C.P., Vialidad)
        </summary>
        <div
          className="form-grid"
          style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12, marginTop: 12 }}
        >
          <div className="form-group">
            <label htmlFor={`${idPrefix}-dom-ent`}>Entidad federativa / país</label>
            <input
              id={`${idPrefix}-dom-ent`}
              name="domicilio_entidad"
              type="text"
              value={value.domicilio_entidad}
              onChange={(e) => setField('domicilio_entidad', e.target.value)}
              maxLength={100}
              placeholder="Ej. Estado de México"
            />
          </div>
          <div className="form-group">
            <label htmlFor={`${idPrefix}-dom-mun`}>Municipio o alcaldía</label>
            <input
              id={`${idPrefix}-dom-mun`}
              name="domicilio_municipio"
              type="text"
              value={value.domicilio_municipio}
              onChange={(e) => setField('domicilio_municipio', e.target.value)}
              maxLength={100}
              placeholder="Ej. San Felipe del Progreso"
            />
          </div>
          <div className="form-group">
            <label htmlFor={`${idPrefix}-dom-loc`}>Localidad</label>
            <input
              id={`${idPrefix}-dom-loc`}
              name="domicilio_localidad"
              type="text"
              value={value.domicilio_localidad}
              onChange={(e) => setField('domicilio_localidad', e.target.value)}
              maxLength={150}
              placeholder="Localidad o comunidad"
            />
          </div>
          <div className="form-group">
            <label htmlFor={`${idPrefix}-dom-cp`}>Código postal</label>
            <input
              id={`${idPrefix}-dom-cp`}
              name="domicilio_cp"
              type="text"
              inputMode="numeric"
              value={value.domicilio_cp}
              onChange={(e) => setField('domicilio_cp', e.target.value.replace(/\D/g, '').slice(0, 5))}
              maxLength={5}
              autoComplete="postal-code"
              placeholder="5 dígitos"
              style={{ fontFamily: 'monospace' }}
            />
          </div>
          <div className="form-group">
            <label htmlFor={`${idPrefix}-dom-tvial`}>Tipo de vialidad</label>
            <input
              id={`${idPrefix}-dom-tvial`}
              name="domicilio_tipo_vialidad"
              type="text"
              value={value.domicilio_tipo_vialidad}
              onChange={(e) => setField('domicilio_tipo_vialidad', e.target.value)}
              maxLength={50}
              placeholder="Ej. Calle, Avenida, Camino"
            />
          </div>
          <div className="form-group">
            <label htmlFor={`${idPrefix}-dom-nvial`}>Nombre de la vialidad</label>
            <input
              id={`${idPrefix}-dom-nvial`}
              name="domicilio_nombre_vialidad"
              type="text"
              value={value.domicilio_nombre_vialidad}
              onChange={(e) => setField('domicilio_nombre_vialidad', e.target.value)}
              maxLength={150}
              placeholder="Nombre de calle o avenida"
            />
          </div>
          <div className="form-group">
            <label htmlFor={`${idPrefix}-dom-ext`}>Núm. exterior</label>
            <input
              id={`${idPrefix}-dom-ext`}
              name="domicilio_num_exterior"
              type="text"
              value={value.domicilio_num_exterior}
              onChange={(e) => setField('domicilio_num_exterior', e.target.value)}
              maxLength={20}
              placeholder="Ej. 12 o S/N"
            />
          </div>
          <div className="form-group">
            <label htmlFor={`${idPrefix}-dom-int`}>Núm. interior</label>
            <input
              id={`${idPrefix}-dom-int`}
              name="domicilio_num_interior"
              type="text"
              value={value.domicilio_num_interior}
              onChange={(e) => setField('domicilio_num_interior', e.target.value)}
              maxLength={20}
              placeholder="Opcional"
            />
          </div>
          <div className="form-group">
            <label htmlFor={`${idPrefix}-dom-tasent`}>Tipo de asentamiento</label>
            <input
              id={`${idPrefix}-dom-tasent`}
              name="domicilio_tipo_asentamiento"
              type="text"
              value={value.domicilio_tipo_asentamiento}
              onChange={(e) => setField('domicilio_tipo_asentamiento', e.target.value)}
              maxLength={50}
              placeholder="Ej. Colonia, Barrio, Ejido"
            />
          </div>
          <div className="form-group">
            <label htmlFor={`${idPrefix}-dom-nasent`}>Nombre de asentamiento</label>
            <input
              id={`${idPrefix}-dom-nasent`}
              name="domicilio_nombre_asentamiento"
              type="text"
              value={value.domicilio_nombre_asentamiento}
              onChange={(e) => setField('domicilio_nombre_asentamiento', e.target.value)}
              maxLength={150}
              placeholder="Nombre de colonia o barrio"
            />
          </div>
        </div>
      </details>
    </div>
  );
}
