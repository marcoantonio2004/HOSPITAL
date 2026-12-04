export interface TourStep {
  id: string;
  selector: string;
  title: string;
  description: string;
  placement?: 'top' | 'bottom' | 'left' | 'right';
}

export interface AssistantFaq {
  id: string;
  question: string;
  answer: string;
  steps?: string[];
  keywords: string[];
  actionLabel?: string;
  actionRoute?: string;
  actionType?: 'navigate' | 'start-tour';
  roles?: string[];
}

export interface ScreenGuide {
  id: string;
  title: string;
  subtitle: string;
  summary: string;
  badge: string;
  steps: string[];
  tips: string[];
  tourSteps: TourStep[];
  quickFaqIds: string[];
}

export interface QuickNavItem {
  label: string;
  route: string;
  description: string;
  category: 'Principal' | 'Pacientes' | 'Servicios' | 'Administración';
  roles?: string[];
}

const AREA_LABELS: Record<string, { nombre: string; resumen: string }> = {
  admision: {
    nombre: 'Admisión continua',
    resumen: 'Pacientes en proceso de registro, apertura de expediente y valoración inicial de ingreso.',
  },
  urgencias: {
    nombre: 'Urgencias y triage',
    resumen: 'Pacientes en atención de urgencia clasificados por prioridad clínica (Triage) y observación.',
  },
  hospitalizacion: {
    nombre: 'Hospitalización',
    resumen: 'Censo de pacientes internados en piso con cama asignada y seguimiento diario.',
  },
  consulta_externa: {
    nombre: 'Consulta externa',
    resumen: 'Pacientes atendidos de forma ambulatoria o en seguimiento programado.',
  },
  tococirugia: {
    nombre: 'Tococirugía y obstetricia',
    resumen: 'Pacientes en vigilancia obstétrica, labor de parto, partograma y puerperio.',
  },
  pediatria: {
    nombre: 'Pediatría',
    resumen: 'Pacientes pediátricos en valoración, internamiento o seguimiento clínico.',
  },
  todas: {
    nombre: 'Todas las áreas del hospital',
    resumen: 'Vista consolidada del censo hospitalario completo y disponibilidad de camas.',
  },
};

const MODULO_GUIDES: Record<
  string,
  {
    title: string;
    badge: string;
    summary: string;
    steps: string[];
    tips: string[];
    quickFaqIds?: string[];
  }
> = {
  'aviso-privacidad': {
    title: 'Aviso de Privacidad',
    badge: 'Ingreso • Legal',
    summary: 'Registra la aceptación del paciente o familiar respecto al manejo confidencial de sus datos personales y expediente clínico.',
    steps: [
      'Verifica que el nombre del paciente y la fecha aparezcan correctamente en el encabezado.',
      'Captura el nombre de quien otorga la firma o consentimiento y el parentesco si aplica.',
      'Haz clic en «Guardar» en la barra superior para registrar el documento y habilitar su PDF.',
    ],
    tips: [
      'El botón «Volver al expediente» regresa al índice del paciente sin perder el contexto del episodio.',
      'Si trabajas sin internet, el guardado queda en cola y el PDF se actualizará al reconectarte.',
    ],
  },
  consentimiento: {
    title: 'Carta de Consentimiento Informado',
    badge: 'Ingreso • NOM-004',
    summary: 'Documenta la autorización informada del paciente o representante legal para procedimientos, hospitalización o intervención.',
    steps: [
      'Completa el diagnóstico, procedimiento autorizado, riesgos y beneficios explicados.',
      'Registra el nombre del paciente/responsable, testigos y médico tratante.',
      'Pulsa «Guardar» en la barra superior y luego genera el PDF oficial para firma autógrafa.',
    ],
    tips: [
      'Puedes editar y volver a guardar cuantas veces necesites antes de imprimir la versión final.',
    ],
  },
  'consentimiento-anticonceptivo': {
    title: 'Consentimiento para Método Anticonceptivo',
    badge: 'Planificación familiar • Legal',
    summary: 'Registra la aceptación libre e informada de un método anticonceptivo temporal, de barrera o definitivo (formato ISEM 208C0101100000L-290-24).',
    steps: [
      'Verifica la identificación del paciente y ajusta la unidad médica o fecha si es necesario.',
      'Selecciona el método anticonceptivo del catálogo o especifícalo manualmente.',
      'Captura al personal de salud que entrega/aplica el método y al testigo, luego guarda e imprime el PDF oficial.',
    ],
    tips: [
      'Aplica para pacientes de ambos sexos y genera el formato oficial de una sola hoja listo para firma autógrafa.',
    ],
  },
  'anticoncepcion-quirurgica': {
    title: 'Autorización Voluntaria de Anticoncepción Quirúrgica Femenina (OTB)',
    badge: 'Planificación familiar • OTB',
    summary: 'Documenta la autorización voluntaria de la paciente para realizar el procedimiento quirúrgico de Oclusión Tubaria Bilateral (formato ISEM 208C0101100000L-087-19).',
    steps: [
      'Revisa los datos precargados de la paciente y completa ocupación, estado civil, domicilio y datos de la unidad médica.',
      'Confirma el nombre de quien autoriza el procedimiento de Oclusión Tubaria Bilateral.',
      'Registra los nombres de ambos testigos, guarda y genera el PDF oficial para recabar las firmas autógrafas.',
    ],
    tips: [
      'Este formato se habilita automáticamente en el índice del expediente para pacientes de sexo femenino.',
    ],
  },
  'hoja-frontal': {
    title: 'Hoja Frontal del Expediente',
    badge: 'Núcleo NOM-004',
    summary: 'Portada oficial del expediente clínico con identificación del paciente, diagnósticos de ingreso/egreso y seguimiento administrativo.',
    steps: [
      'Revisa los datos precargados automáticamente desde la ficha del paciente.',
      'Llena los diagnósticos CIE-10, médico tratante, servicio y fechas clave del internamiento.',
      'Haz clic en «Guardar» en la barra superior para almacenar los cambios y habilitar el PDF.',
    ],
    tips: [
      'La Hoja Frontal resume el episodio activo; actualiza el diagnóstico final antes del alta.',
    ],
  },
  'historia-clinica': {
    title: 'Historia Clínica General',
    badge: 'Núcleo NOM-004',
    summary: 'Captura integral de antecedentes heredofamiliares, personales, gineco-obstétricos, padecimiento actual y exploración física.',
    steps: [
      'Recorre las secciones por tarjeta: antecedentes, interrogatorio por aparatos y exploración física.',
      'En pacientes femeninas, al ingresar la F.U.M. se calculan automáticamente la F.P.P. (Regla de Naegele) y las SDG.',
      'Registra el diagnóstico presuntivo y plan terapéutico, luego presiona «Guardar».',
    ],
    tips: [
      'Puedes ajustar manualmente la F.P.P. si cuentas con un ultrasonido que corrija la fecha estimada.',
      'Si pierdes conexión durante la captura, tus datos no se borran y se guardan en cola offline al presionar Guardar.',
    ],
    quickFaqIds: ['fpp-naegele', 'descargar-pdf', 'modo-offline'],
  },
  'hc-pediatrica': {
    title: 'Historia Clínica Pediátrica',
    badge: 'Pediatría • NOM-004',
    summary: 'Evaluación integral para pacientes pediátricos: antecedentes perinatales, esquema de vacunación, somatometría y desarrollo.',
    steps: [
      'Captura los antecedentes perinatales, alimentación y desarrollo psicomotor.',
      'Registra peso, talla, perímetros y hallazgos de la exploración física pediátrica.',
      'Presiona «Guardar» en la barra superior para almacenar y generar el PDF oficial.',
    ],
    tips: [
      'Este formato es accesible para personal de Medicina y Pediatría.',
    ],
  },
  evolucion: {
    title: 'Notas de Evolución y Signos Vitales',
    badge: 'Seguimiento diario',
    summary: 'Permite agregar múltiples notas clínicas diarias con signos vitales, estado actual, análisis y plan de manejo.',
    steps: [
      'Captura los signos vitales actuales (TA, FC, FR, Temp, SpO2) y la evolución clínica del turno.',
      'Selecciona el profesional responsable y presiona «Guardar» para añadir la nota al historial.',
      'Consulta las notas anteriores debajo del formulario o imprime el PDF acumulado.',
    ],
    tips: [
      'A diferencia de otros formatos, aquí puedes registrar múltiples notas por episodio sin sobrescribir las anteriores.',
    ],
  },
  'nota-egreso': {
    title: 'Nota de Egreso y Contrarreferencia',
    badge: 'Alta hospitalaria',
    summary: 'Documenta el resumen clínico de salida, diagnósticos finales, tratamiento domiciliario y plan de seguimiento.',
    steps: [
      'Verifica las fechas de ingreso/egreso, motivo de alta y resumen de evolución hospitalaria.',
      'Especifica los medicamentos de alta, signos de alarma y cita de control.',
      'Guarda el documento y descarga el PDF para entregar copia al paciente y archivar en expediente.',
    ],
    tips: [
      'Completa esta nota antes de liberar la cama en Gestión de Camas.',
    ],
  },
  urgencias: {
    title: 'Hoja de Consulta de Urgencias y Triage',
    badge: 'Urgencias • Triage',
    summary: 'Registra la valoración inicial de urgencias, nivel de Triage, signos vitales, padecimiento actual y resolución.',
    steps: [
      'Asigna el nivel de Triage (Rojo, Amarillo o Verde) y los signos vitales de ingreso.',
      'Captura el motivo de consulta, exploración física y conducta terapéutica.',
      'Si la paciente está embarazada, captura la F.U.M. para obtener F.P.P. (Regla de Naegele) y SDG al instante.',
      'Haz clic en «Guardar» y genera el PDF oficial.',
    ],
    tips: [
      'Si el paciente requiere internamiento, regresa al expediente y utiliza el botón «Trasladar» para cambiarlo de área y asignarle cama.',
    ],
    quickFaqIds: ['fpp-naegele', 'trasladar-paciente', 'descargar-pdf'],
  },
  'sinba-16': {
    title: 'Hoja Diaria de Urgencias (SINBA-16)',
    badge: 'DGIS • SINBA-16',
    summary: 'Formato oficial DGIS/SINBA-SEUL-16-P para el registro estadístico de atenciones en el servicio de urgencias.',
    steps: [
      'Revisa los datos demográficos precargados del paciente (CURP, fecha de nacimiento, domicilio).',
      'Completa los campos de atención de urgencias, motivo, afección principal (CIE-10), procedimientos y destino.',
      'Guarda los datos y verifica el PDF oficial con las casillas llenadas automáticamente.',
    ],
    tips: [
      'Solo captura los campos que aplican al paciente; las casillas obstétricas solo se llenan en pacientes femeninas.',
    ],
  },
  indicaciones: {
    title: 'Hoja de Indicaciones Médicas',
    badge: 'Órdenes y fármacos',
    summary: 'Registra dieta, soluciones parenterales, medicamentos (dosis, vía, frecuencia) y cuidados generales de enfermería.',
    steps: [
      'Define la dieta, medidas generales y soluciones indicadas para el paciente.',
      'Agrega cada medicamento con dosis, vía de administración y horario.',
      'Guarda las indicaciones para que Enfermería las consulte o imprima en PDF.',
    ],
    tips: [
      'Cada vez que cambie el manejo clínico puedes guardar una nueva orden de indicaciones.',
    ],
  },
  'sinba-14': {
    title: 'Hoja de Hospitalización (SINBA-14)',
    badge: 'DGIS • SINBA-14',
    summary: 'Formato oficial DGIS/SINBA-SEUL-14-P para egresos hospitalarios, procedimientos quirúrgicos, afecciones y atención obstétrica.',
    steps: [
      'Comprueba los datos de ingreso/egreso, servicio y estancia hospitalaria.',
      'Registra la afección principal (CIE-10), comorbilidades, procedimientos (CIE-9 MC) y si ocurrieron en quirófano.',
      'Guarda el formato y abre el PDF oficial para revisar el llenado automático de todas las casillas.',
    ],
    tips: [
      'Los campos de atención obstétrica y planificación familiar se aplican exclusivamente a pacientes femeninas.',
    ],
  },
  partograma: {
    title: 'Partograma y Curvas de Vigilancia',
    badge: 'Tococirugía • Obstetricia',
    summary: 'Seguimiento gráfico y cronológico del trabajo de parto: dilatación cervical, frecuencia cardiaca fetal, contracciones y medicamentos.',
    steps: [
      'Registra la F.U.M. (calcula F.P.P. con Regla de Naegele), gestas y condiciones iniciales de labor.',
      'Agrega las mediciones horarias de dilatación, descenso, FCF y actividad uterina.',
      'Guarda y genera el PDF oficial con la gráfica de vigilancia obstétrica.',
    ],
    tips: [
      'Puedes ir añadiendo registros conforme avanza el trabajo de parto; todo se conserva en el mismo episodio.',
    ],
    quickFaqIds: ['fpp-naegele', 'descargar-pdf', 'modo-offline'],
  },
  'atencion-parto': {
    title: 'Nota de Atención de Parto y Nacimiento',
    badge: 'Tococirugía • Obstetricia',
    summary: 'Registra los datos del nacimiento, tipo de parto o cesárea, valoración del recién nacido (Apgar, Silverman, peso, talla) y alumbramiento.',
    steps: [
      'Captura fecha/hora del nacimiento, tipo de resolución obstétrica y datos del producto.',
      'Registra las calificaciones de Apgar, somatometría del recién nacido y evolución del puerperio inmediato.',
      'Presiona «Guardar» y descarga el PDF oficial.',
    ],
    tips: [
      'Al capturar la F.U.M. en los antecedentes obstétricos, la F.P.P. se calcula automáticamente con la Regla de Naegele.',
    ],
  },
  'nota-ingreso': {
    title: 'Nota Médica de Ingreso Hospitalario',
    badge: 'Hospitalización',
    summary: 'Documenta el motivo de hospitalización, resumen del interrogatorio, exploración física, diagnóstico de ingreso y pronóstico.',
    steps: [
      'Completa el resumen clínico y signos vitales al momento de recibir al paciente en piso.',
      'Define diagnósticos de ingreso, plan de estudios y pronóstico.',
      'Haz clic en «Guardar» en la barra superior para habilitar la vista PDF.',
    ],
    tips: [
      'Es el documento base que abre la atención médica en Hospitalización.',
    ],
  },
  internamiento: {
    title: 'Orden de Internamiento',
    badge: 'Hospitalización',
    summary: 'Autorización médica formal para ingresar al paciente a un área de hospitalización o cama censable.',
    steps: [
      'Selecciona el servicio de destino, diagnóstico que justifica el internamiento y condiciones del paciente.',
      'Asigna al médico que ordena el ingreso y guarda el documento.',
      'Imprime el PDF o regresa al expediente para asignar cama desde el botón Trasladar.',
    ],
    tips: [
      'Combínalo con «Gestión de camas» para asignar una cama disponible en tiempo real.',
    ],
  },
  referencia: {
    title: 'Hoja de Referencia y Traslado',
    badge: 'Interhospitalario',
    summary: 'Formato oficial para referir a un paciente a otra unidad médica de mayor complejidad o especialidad.',
    steps: [
      'Indica la unidad médica receptora, motivo de envío y resumen clínico con estudios realizados.',
      'Especifica condiciones de traslado y profesional responsable.',
      'Guarda y descarga el PDF para enviarlo junto con el paciente.',
    ],
    tips: [
      'Incluye signos vitales recientes y diagnósticos CIE-10 claros para agilizar la recepción.',
    ],
  },
  laboratorio: {
    title: 'Solicitud de Laboratorio Clínico',
    badge: 'Estudios auxiliares',
    summary: 'Genera órdenes de análisis de laboratorio (biometría, química sanguínea, EGO, pruebas especiales) asociadas al expediente.',
    steps: [
      'Marca los estudios solicitados y agrega la impresión diagnóstica o indicaciones para toma de muestra.',
      'Selecciona el médico solicitante y haz clic en «Guardar».',
      'Descarga el PDF oficial o agrega nuevas solicitudes conforme evolucione el paciente.',
    ],
    tips: [
      'El personal de Laboratorio puede consultar directamente las solicitudes desde el expediente.',
    ],
  },
  gabinete: {
    title: 'Solicitud de Gabinete / Imagenología',
    badge: 'Rayos X y estudios',
    summary: 'Solicita radiografías, ultrasonidos, tomografías o electrocardiogramas y registra sus hallazgos.',
    steps: [
      'Selecciona el tipo de estudio de imagen o gabinete y la región anatómica a evaluar.',
      'Describe los datos clínicos relevantes para orientar al servicio de imagenología.',
      'Guarda la solicitud y genera el PDF oficial.',
    ],
    tips: [
      'Puedes registrar múltiples solicitudes de gabinete dentro del mismo episodio.',
    ],
  },
  interconsultas: {
    title: 'Solicitud de Interconsulta Especializada',
    badge: 'Especialidades',
    summary: 'Solicita valoración por otra especialidad médica y registra el motivo clínico y la respuesta del especialista.',
    steps: [
      'Indica el servicio o especialidad requerida y el motivo concreto de la interconsulta.',
      'Resume el estado clínico actual y los estudios de apoyo relevantes.',
      'Guarda para registrar la solicitud y habilitar su impresión en PDF.',
    ],
    tips: [
      'Queda un historial ordenado de todas las interconsultas solicitadas durante la estancia.',
    ],
  },
};

export const ASSISTANT_FAQS: AssistantFaq[] = [
  {
    id: 'registrar-paciente',
    question: '¿Cómo registro un paciente nuevo?',
    answer: 'El registro de pacientes crea su número de expediente clínico y su primer episodio de atención en el hospital.',
    steps: [
      'Abre «Nuevo paciente» en el menú izquierdo (disponible para Admisión y Administración).',
      'Captura nombre completo, sexo, fecha de nacimiento, CURP y domicilio.',
      'Selecciona el área inicial de ingreso (Admisión, Urgencias, Hospitalización, etc.) y haz clic en «Registrar paciente».',
    ],
    keywords: ['nuevo', 'paciente', 'registrar', 'alta', 'admision', 'crear', 'expediente', 'curp'],
    actionLabel: 'Ir a Nuevo paciente',
    actionRoute: '/pacientes/nuevo',
    actionType: 'navigate',
    roles: ['admin', 'admision', 'medico'],
  },
  {
    id: 'abrir-expediente',
    question: '¿Cómo busco y abro el expediente de un paciente?',
    answer: 'Puedes encontrar cualquier paciente desde el Panel Principal o desde el Padrón de Pacientes usando su nombre, CURP o número de expediente.',
    steps: [
      'Entra a «Padrón de pacientes» en el menú lateral.',
      'Escribe el nombre, apellidos, CURP o número de expediente en el buscador superior.',
      'Haz clic en el nombre del paciente o en «Ver expediente» para abrir sus 18 formatos clínicos.',
    ],
    keywords: ['buscar', 'encontrar', 'expediente', 'abrir', 'padron', 'paciente', 'curp', 'folio'],
    actionLabel: 'Ir al Padrón de pacientes',
    actionRoute: '/pacientes',
    actionType: 'navigate',
  },
  {
    id: 'descargar-pdf',
    question: '¿Dónde veo o descargo el PDF oficial de un formato?',
    answer: 'Cada formato clínico genera un PDF oficial listo para imprimir o descargar con los logotipos institucionales.',
    steps: [
      'Primero captura y guarda los datos del formato (aparecerá marcado en verde como «Registrado»).',
      'Desde el Índice del Expediente haz clic en el botón «PDF» junto al formato, o usa el botón de impresión dentro del módulo.',
      'En el visor interno puedes revisar el documento, imprimirlo o descargarlo en tu equipo.',
    ],
    keywords: ['pdf', 'imprimir', 'descargar', 'formato', 'hoja', 'sinba', 'documento', 'oficial'],
  },
  {
    id: 'trasladar-paciente',
    question: '¿Cómo traslado a un paciente de área o le asigno cama?',
    answer: 'Los traslados entre áreas (por ejemplo de Urgencias a Hospitalización) y la asignación de cama se hacen sin perder el historial del episodio.',
    steps: [
      'Abre el expediente del paciente desde el Padrón o desde su Área Clínica.',
      'En la parte superior del expediente haz clic en el botón «Trasladar área / cama».',
      'Elige el servicio de destino y la cama disponible, luego confirma el traslado.',
    ],
    keywords: ['trasladar', 'traslado', 'cama', 'area', 'cambiar', 'urgencias', 'hospitalizacion', 'piso', 'mover'],
    actionLabel: 'Ir a Gestión de camas',
    actionRoute: '/camas',
    actionType: 'navigate',
  },
  {
    id: 'modo-offline',
    question: '¿Cómo funciona el modo sin internet (offline)?',
    answer: 'El sistema permite seguir trabajando aunque falle el internet o actives el modo offline manualmente desde el botón inferior del menú.',
    steps: [
      'Cuando se pierde el internet (o activas «Offline» manualmente), aparece un aviso amarillo arriba y una notificación.',
      'Todo lo que captures y guardes se almacena de forma segura en este equipo sin recargar ni perder tu pantalla.',
      'Al restablecerse el internet, tus datos se suben automáticamente y los PDFs oficiales se actualizan con esos cambios.',
    ],
    keywords: ['offline', 'internet', 'sin conexion', 'desconectado', 'red', 'wifi', 'sincronizar', 'pendiente', 'subir'],
  },
  {
    id: 'fpp-naegele',
    question: '¿Cómo se calcula la Fecha Probable de Parto (F.P.P.)?',
    answer: 'El sistema calcula automáticamente la F.P.P. usando la Regla de Naegele (F.U.M. + 7 días − 3 meses + 1 año) y las Semanas de Gestación (SDG).',
    steps: [
      'Ingresa a Consulta de Urgencias, Historia Clínica, Partograma o Atención de Parto.',
      'Escribe o selecciona la F.U.M. (Fecha de Última Menstruación).',
      'Verás llenarse al instante la F.P.P. y las SDG; si deseas ajustarla por ultrasonido, puedes editar el campo F.P.P. libremente.',
    ],
    keywords: ['fpp', 'fum', 'parto', 'naegele', 'embarazo', 'semanas', 'sdg', 'obstetricia', 'menstruacion'],
  },
  {
    id: 'permisos-rol',
    question: '¿Por qué un formato aparece solo de lectura o bloqueado?',
    answer: 'Para cumplir con la norma NOM-004-SSA3, cada perfil del hospital (Admisión, Medicina, Enfermería, Obstetricia, Pediatría, Laboratorio y Administración) tiene permisos específicos de edición.',
    steps: [
      'Revisa tu rol asignado en la parte inferior izquierda del menú lateral.',
      'Si un documento corresponde a otra área podrás consultar o imprimir su PDF si ya fue registrado, pero solo el rol autorizado puede editarlo.',
      'Si necesitas cambiar tu perfil o permisos, solicítalo al área de Administración en «Plantilla médica».',
    ],
    keywords: ['permiso', 'rol', 'bloqueado', 'solo lectura', 'no puedo editar', 'acceso', 'denegado', 'candado'],
  },
  {
    id: 'cambiar-password',
    question: '¿Cómo cambio mi contraseña o veo mis notificaciones?',
    answer: 'En la parte inferior izquierda del menú lateral (o barra superior en móvil) encontrarás los accesos rápidos a tu cuenta.',
    steps: [
      'Haz clic en el ícono de llave junto a tu nombre para actualizar tu contraseña de forma segura.',
      'Haz clic en el ícono de campana para ver tus notificaciones clínicas y avisos pendientes.',
    ],
    keywords: ['contraseña', 'password', 'clave', 'notificaciones', 'campana', 'cuenta', 'usuario', 'credenciales'],
  },
];

export const QUICK_NAV_ITEMS: QuickNavItem[] = [
  {
    label: 'Panel principal',
    route: '/',
    description: 'Resumen del hospital, turno actual y pacientes activos por servicio.',
    category: 'Principal',
  },
  {
    label: 'Padrón de pacientes',
    route: '/pacientes',
    description: 'Busca cualquier paciente por nombre, CURP o expediente y abre su historial.',
    category: 'Pacientes',
  },
  {
    label: 'Nuevo paciente',
    route: '/pacientes/nuevo',
    description: 'Registra un ingreso nuevo y genera automáticamente su expediente.',
    category: 'Pacientes',
    roles: ['admin', 'admision'],
  },
  {
    label: 'Gestión de camas',
    route: '/camas',
    description: 'Consulta camas libres u ocupadas por área y administra asignaciones.',
    category: 'Pacientes',
  },
  {
    label: 'Urgencias y triage',
    route: '/areas/urgencias',
    description: 'Pacientes actualmente en atención de urgencias y clasificación Triage.',
    category: 'Servicios',
  },
  {
    label: 'Hospitalización',
    route: '/areas/hospitalizacion',
    description: 'Censo de pacientes hospitalizados con cama asignada.',
    category: 'Servicios',
  },
  {
    label: 'Tococirugía',
    route: '/areas/tococirugia',
    description: 'Pacientes en seguimiento obstétrico, partograma y parto.',
    category: 'Servicios',
  },
  {
    label: 'Pediatría',
    route: '/areas/pediatria',
    description: 'Censo y expedientes del servicio de Pediatría.',
    category: 'Servicios',
  },
  {
    label: 'Consulta externa',
    route: '/areas/consulta_externa',
    description: 'Pacientes en valoración ambulatoria y seguimiento.',
    category: 'Servicios',
  },
  {
    label: 'Plantilla médica',
    route: '/personal-medico',
    description: 'Alta de usuarios, roles, cédulas profesionales y control de accesos.',
    category: 'Administración',
    roles: ['admin'],
  },
  {
    label: 'Membrete y logos',
    route: '/configuracion',
    description: 'Configura logotipos institucionales y datos CLUES para los PDFs.',
    category: 'Administración',
    roles: ['admin'],
  },
];

function getRoleSummaryHint(role: string): string {
  switch (role) {
    case 'admision':
      return 'Tu perfil de Admisión permite registrar pacientes, actualizar datos demográficos y llenar formatos de ingreso (Aviso de Privacidad, Consentimiento y Hoja Frontal).';
    case 'enfermeria':
      return 'Tu perfil de Enfermería te permite consultar expedientes, capturar Notas de Evolución, Indicaciones, Partograma e Internamiento, además de monitorear camas.';
    case 'medico':
      return 'Tu perfil de Médico Tratante te da acceso a los expedientes y captura de formatos clínicos, notas médicas, SINBA-14, SINBA-16, solicitudes y egresos.';
    case 'obstetricia':
      return 'Tu perfil de Obstetricia está enfocado en Tococirugía, Partograma y Atención de Parto con cálculo automático de F.P.P.';
    case 'pediatria':
      return 'Tu perfil de Pediatría te permite trabajar en el servicio de Pediatría y capturar Historias Clínicas Pediátricas.';
    case 'laboratorio':
      return 'Tu perfil de Laboratorio y Gabinete permite consultar y gestionar las solicitudes de estudios clínicos e imagenología.';
    case 'admin':
      return 'Tu perfil de Administración tiene acceso completo a expedientes, gestión hospitalaria, plantilla médica y configuración de membretes.';
    default:
      return 'Usa el menú lateral izquierdo para moverte entre pacientes, áreas médicas y camas.';
  }
}

export function getScreenGuide(pathname: string, userRole: string): ScreenGuide {
  const role = (userRole || '').toLowerCase();

  // 1. Dashboard (/)
  if (pathname === '/' || pathname === '') {
    return {
      id: 'dashboard',
      title: 'Panel principal',
      subtitle: 'Vista general del hospital en tiempo real',
      badge: 'Inicio',
      summary: `Desde aquí supervisas el estado actual del hospital por turno y accedes en un clic a cualquier paciente activo. ${getRoleSummaryHint(role)}`,
      steps: [
        'Consulta en los recuadros superiores cuántos pacientes activos hay en cada servicio (Urgencias, Hospitalización, Tococirugía, Admisión).',
        'Usa los filtros de área o el buscador rápido para encontrar a un paciente activo sin cambiar de pantalla.',
        'Haz clic sobre un paciente en la tabla para abrir directamente su Expediente Clínico completo.',
        'Utiliza el menú izquierdo para navegar al Padrón completo, Gestión de camas o cualquier servicio clínico.',
      ],
      tips: [
        'En la esquina inferior izquierda puedes activar/desactivar el modo Offline y revisar si tienes capturas pendientes por sincronizar.',
      ],
      tourSteps: [
        {
          id: 'dash-nav',
          selector: '[data-tour="sidebar-nav"]',
          title: 'Menú de navegación principal',
          description: 'Desde aquí te mueves por todo el sistema: Panel principal, Padrón de pacientes, Camas y cada Área Médica del hospital.',
        },
        {
          id: 'dash-search',
          selector: '.main-content .search-control-wrap, .main-content input[type="search"], .main-content input[type="text"]',
          title: 'Buscador rápido de pacientes',
          description: 'Escribe un nombre, apellido, CURP o expediente para filtrar al instante a los pacientes activos.',
        },
        {
          id: 'dash-table',
          selector: '.main-content .table-container',
          title: 'Listado de pacientes activos',
          description: 'Haz clic en «Ver expediente» en cualquier fila para entrar al índice completo de formatos NOM-004 y PDFs.',
        },
        {
          id: 'dash-offline',
          selector: '[data-testid="offline-toggle-btn"]',
          title: 'Control de conexión y modo Offline',
          description: 'Muestra si estás En línea o Sin internet. Puedes activarlo manualmente para capturar sin red y subir cambios al reconectar.',
        },
      ],
      quickFaqIds: ['registrar-paciente', 'abrir-expediente', 'modo-offline', 'cambiar-password'],
    };
  }

  // 2. Nuevo paciente
  if (pathname === '/pacientes/nuevo') {
    return {
      id: 'nuevo-paciente',
      title: 'Registro de nuevo paciente',
      subtitle: 'Ficha de admisión y apertura de expediente',
      badge: 'Admisión',
      summary: 'Aquí das de alta a un paciente nuevo en el hospital. Al guardar, el sistema genera automáticamente su número de expediente y episodio activo.',
      steps: [
        'Llena los datos obligatorios de identificación: nombre(s), apellidos, fecha de nacimiento y sexo.',
        'Captura la CURP, teléfono, domicilio y afiliación de salud (si se conocen al ingreso).',
        'Elige el área clínica inicial de ingreso (por ejemplo Admisión, Urgencias o Consulta Externa).',
        'Presiona el botón verde «Registrar paciente» al final del formulario para abrir su expediente.',
      ],
      tips: [
        'Si se corta el internet durante el alta, al guardar quedará en cola offline y se sincronizará automáticamente al volver la red.',
      ],
      tourSteps: [
        {
          id: 'new-card',
          selector: '.main-content .card',
          title: 'Formulario de datos demográficos',
          description: 'Completa los campos marcados como obligatorios. Estos datos se precargarán automáticamente en todos los formatos PDF del expediente.',
        },
        {
          id: 'new-actions',
          selector: '.main-content .form-actions-bar, .main-content .btn-success',
          title: 'Guardar y crear expediente',
          description: 'Cuando termines, haz clic en el botón verde para guardar el registro y pasar directamente al expediente clínico.',
        },
      ],
      quickFaqIds: ['registrar-paciente', 'modo-offline', 'abrir-expediente'],
    };
  }

  // 3. Editar paciente
  if (/^\/pacientes\/\d+\/editar$/.test(pathname)) {
    return {
      id: 'editar-paciente',
      title: 'Edición de datos del paciente',
      subtitle: 'Actualización demográfica y de contacto',
      badge: 'Admisión',
      summary: 'Permite corregir o completar datos personales del paciente (CURP, domicilio, teléfono, afiliación) que se reflejan en todos sus formatos oficiales.',
      steps: [
        'Actualiza únicamente los campos que necesites corregir o completar.',
        'Haz clic en «Guardar cambios» para aplicar la actualización de inmediato.',
        'Regresa al expediente para generar los PDFs con los datos ya actualizados.',
      ],
      tips: [
        'Actualizar la CURP, domicilio o edad aquí evita tener que reescribirlos manualmente en cada formato.',
      ],
      tourSteps: [
        {
          id: 'edit-card',
          selector: '.main-content .card',
          title: 'Datos editables del paciente',
          description: 'Cualquier ajuste que guardes aquí se reflejará automáticamente en las carátulas y hojas SINBA.',
        },
        {
          id: 'edit-save',
          selector: '.main-content .btn-success, .main-content .btn-primary',
          title: 'Guardar cambios',
          description: 'Presiona este botón para confirmar los cambios y regresar al expediente.',
        },
      ],
      quickFaqIds: ['abrir-expediente', 'descargar-pdf', 'modo-offline'],
    };
  }

  // 4. Detalle / Índice del expediente (/pacientes/:id)
  if (/^\/pacientes\/\d+$/.test(pathname)) {
    return {
      id: 'detalle-paciente',
      title: 'Índice del expediente clínico',
      subtitle: 'Centro de control de todos los formatos NOM-004 y SINBA',
      badge: 'Expediente',
      summary: 'Esta es la pantalla principal del paciente: aquí ves sus datos generales, cambias su área o cama, filtras por bloque y abres o imprimes cualquiera de sus 18 formatos.',
      steps: [
        'En la tarjeta superior revisa el expediente, edad, área actual y cama asignada; usa «Trasladar» si cambia de servicio.',
        'Si el paciente tiene varios ingresos, elige el episodio en el selector superior antes de capturar.',
        'Usa las pestañas de filtro (Todos, Ingreso, Núcleo, Áreas, Estudios) para localizar más rápido un formato.',
        'Haz clic en «Capturar / Editar» para llenar un documento, o en «PDF» para abrir/imprimir el formato oficial.',
      ],
      tips: [
        'Las etiquetas verdes indican formatos ya capturados; las grises están pendientes de llenado.',
        'Los formatos sin permiso de edición para tu rol aparecen con candado o en modo consulta para proteger la integridad clínica.',
      ],
      tourSteps: [
        {
          id: 'det-episode',
          selector: '.main-content .episode-control-actions, .main-content .card',
          title: 'Encabezado y acciones del episodio',
          description: 'Consulta la ficha rápida del paciente, edita sus datos o trasládalo a otra área o cama con un clic.',
        },
        {
          id: 'det-tabs',
          selector: '.main-content .doc-filter-tabs',
          title: 'Filtros por bloque normativo',
          description: 'Filtra rápidamente los 18 formatos entre Ingreso, Núcleo NOM-004, Áreas/Servicios y Estudios auxiliares.',
        },
        {
          id: 'det-block',
          selector: '.main-content .doc-block-card',
          title: 'Listado de formatos clínicos',
          description: 'Cada fila muestra si el documento está capturado o pendiente, con botón directo para capturar y botón «PDF» para imprimir.',
        },
        {
          id: 'det-pdf',
          selector: '.main-content .doc-action-pdf',
          title: 'Visor e impresión de PDF oficial',
          description: 'Haz clic en «PDF» junto a cualquier formato para generar y visualizar el documento oficial IMSS Bienestar.',
        },
      ],
      quickFaqIds: ['descargar-pdf', 'trasladar-paciente', 'permisos-rol', 'fpp-naegele'],
    };
  }

  // 5. Padrón de pacientes (/pacientes)
  if (pathname === '/pacientes') {
    return {
      id: 'pacientes',
      title: 'Padrón de pacientes',
      subtitle: 'Búsqueda global y administración de expedientes',
      badge: 'Archivo clínico',
      summary: 'Contiene el listado completo de todos los pacientes registrados en el hospital para consultar, editar o abrir su expediente.',
      steps: [
        'Escribe en la barra de búsqueda cualquier fragmento del nombre, apellidos, CURP o número de expediente.',
        'Usa los filtros disponibles para acotar la lista por área o estatus.',
        'Haz clic en «Ver expediente» para abrir los formatos clínicos del paciente.',
        'Si el paciente no existe en el hospital, usa «Nuevo paciente» para registrarlo.',
      ],
      tips: [
        'El padrón también se guarda en caché local para que puedas consultar pacientes ya visitados aun si falla el internet.',
      ],
      tourSteps: [
        {
          id: 'pac-search',
          selector: '.main-content .search-control-wrap',
          title: 'Buscador inteligente del padrón',
          description: 'Busca en tiempo real por nombre completo, CURP o número de expediente sin necesidad de recargar la página.',
        },
        {
          id: 'pac-new',
          selector: '.main-content a[href="/pacientes/nuevo"], .main-content .btn-primary',
          title: 'Dar de alta un paciente nuevo',
          description: 'Si el paciente aún no está registrado, inicia aquí su ficha de admisión.',
        },
        {
          id: 'pac-table',
          selector: '.main-content .table-container',
          title: 'Resultados del padrón',
          description: 'Cada fila te permite abrir el expediente clínico completo o editar los datos del paciente.',
        },
      ],
      quickFaqIds: ['abrir-expediente', 'registrar-paciente', 'modo-offline'],
    };
  }

  // 6. Gestión de camas (/camas)
  if (pathname === '/camas') {
    return {
      id: 'camas',
      title: 'Gestión y asignación de camas',
      subtitle: 'Mapa de ocupación hospitalaria en vivo',
      badge: 'Infraestructura',
      summary: 'Permite visualizar todas las camas del hospital por servicio, identificar cuáles están disponibles u ocupadas y asignarlas o liberarlas.',
      steps: [
        'Filtra por área clínica o busca por número de cama o nombre del paciente.',
        'Las camas en verde están disponibles para asignar; las ocupadas muestran al paciente actual y enlace a su expediente.',
        'Utiliza los botones de acción para asignar una cama libre o liberar una cama tras el alta del paciente.',
      ],
      tips: [
        'Antes de liberar una cama, asegúrate de haber capturado la Nota de Egreso en el expediente del paciente.',
      ],
      tourSteps: [
        {
          id: 'camas-search',
          selector: '.main-content .search-control-wrap',
          title: 'Filtro de camas y pacientes',
          description: 'Encuentra rápidamente una cama específica o filtra por servicio para ver disponibilidad.',
        },
        {
          id: 'camas-list',
          selector: '.main-content .table-container, .main-content .card',
          title: 'Estado de camas por servicio',
          description: 'Revisa ocupación en tiempo real y abre el expediente del paciente asignado directamente desde aquí.',
        },
      ],
      quickFaqIds: ['trasladar-paciente', 'abrir-expediente', 'modo-offline'],
    };
  }

  // 7. Áreas clínicas (/areas/:areaId)
  const areaMatch = pathname.match(/^\/areas\/([^/]+)$/);
  if (areaMatch) {
    const areaKey = areaMatch[1];
    const info = AREA_LABELS[areaKey] || {
      nombre: 'Área clínica',
      resumen: 'Censo de pacientes activos asignados a este servicio hospitalario.',
    };
    return {
      id: `area-${areaKey}`,
      title: info.nombre,
      subtitle: 'Censo de servicio y seguimiento operativo',
      badge: 'Servicio médico',
      summary: info.resumen,
      steps: [
        'Revisa en la parte superior el resumen de pacientes activos y camas disponibles del servicio.',
        'Localiza al paciente en la tabla del censo de área.',
        'Haz clic en «Ver expediente» para capturar notas, evoluciones o formatos oficiales de su atención.',
      ],
      tips: [
        'Puedes cambiar rápidamente entre servicios (Urgencias, Hospitalización, Tococirugía, Pediatría) desde la sección «Servicios médicos» del menú izquierdo.',
      ],
      tourSteps: [
        {
          id: 'area-nav',
          selector: '[data-tour="sidebar-nav"]',
          title: 'Cambio rápido entre servicios',
          description: 'Salta entre Admisión, Urgencias, Hospitalización, Consulta Externa, Tococirugía y Pediatría en un clic.',
        },
        {
          id: 'area-table',
          selector: '.main-content .table-container, .main-content .card',
          title: 'Pacientes actualmente en el área',
          description: 'Desde aquí entras directo al expediente del paciente para capturar notas o trasladarlo a otro servicio.',
        },
      ],
      quickFaqIds: ['abrir-expediente', 'trasladar-paciente', 'descargar-pdf'],
    };
  }

  // 8. Plantilla médica (/personal-medico)
  if (pathname === '/personal-medico') {
    return {
      id: 'personal-medico',
      title: 'Plantilla médica y control de usuarios',
      subtitle: 'Administración de personal, roles y accesos',
      badge: 'Administración',
      summary: 'Gestiona los médicos, enfermeras y personal administrativo que utilizan el sistema, así como sus cédulas profesionales y contraseñas.',
      steps: [
        'Usa «Registrar personal» para dar de alta un nuevo profesional con su especialidad, cédula y rol.',
        'Utiliza el buscador para encontrar rápidamente a un integrante del equipo.',
        'Edita datos profesionales o restablece accesos desde los botones de acción de cada fila.',
      ],
      tips: [
        'La cédula profesional registrada aquí se autocompleta en los selectores de médico tratante y en los formatos oficiales PDF.',
      ],
      tourSteps: [
        {
          id: 'pers-search',
          selector: '.main-content .search-control-wrap',
          title: 'Buscador de personal',
          description: 'Filtra por nombre, usuario, rol o cédula profesional.',
        },
        {
          id: 'pers-add',
          selector: '.main-content .btn-primary',
          title: 'Alta de nuevo personal',
          description: 'Crea cuentas con rol asignado (Médico, Enfermería, Admisión, Obstetricia, Pediatría, Laboratorio o Admin).',
        },
        {
          id: 'pers-table',
          selector: '.main-content .table-container',
          title: 'Directorio activo',
          description: 'Administra permisos, estatus activo y credenciales desde esta tabla.',
        },
      ],
      quickFaqIds: ['permisos-rol', 'cambiar-password'],
    };
  }

  // 9. Configuración de logos (/configuracion*)
  if (pathname.startsWith('/configuracion')) {
    return {
      id: 'configuracion',
      title: 'Membrete y logotipos institucionales',
      subtitle: 'Personalización de encabezados para documentos PDF',
      badge: 'Administración',
      summary: 'Configura la modalidad de encabezado (logos separados o banner completo), las imágenes institucionales y los datos oficiales CLUES del hospital.',
      steps: [
        'Elige la modalidad de membrete que aparecerá en los formatos PDF generados.',
        'Carga o actualiza los logotipos oficiales si hubo cambio de imagen institucional.',
        'Verifica el nombre de la unidad médica y CLUES, luego guarda los cambios.',
      ],
      tips: [
        'Los cambios en logotipos se aplican automáticamente a los nuevos PDFs generados en todo el hospital.',
      ],
      tourSteps: [
        {
          id: 'cfg-card',
          selector: '.main-content .card',
          title: 'Configuración de identidad gráfica',
          description: 'Define qué encabezado institucional usarán las hojas y notas clínicas al imprimirse.',
        },
      ],
      quickFaqIds: ['descargar-pdf', 'permisos-rol'],
    };
  }

  // 10. Formatos clínicos (/encuentros/:id/:modulo)
  const modMatch = pathname.match(/^\/encuentros\/\d+\/([^/]+)$/);
  if (modMatch) {
    const modKey = modMatch[1];
    const info = MODULO_GUIDES[modKey] || {
      title: 'Formato clínico del expediente',
      badge: 'Formato NOM-004',
      summary: 'Captura los datos clínicos correspondientes a este formato oficial del expediente del paciente.',
      steps: [
        'Revisa el encabezado del paciente para confirmar que estás en el expediente correcto.',
        'Completa las secciones del formulario en orden de arriba hacia abajo.',
        'Presiona el botón verde «Guardar» en la barra superior fija para almacenar y habilitar el PDF.',
      ],
      tips: [
        'Si necesitas regresar al índice del paciente, usa el botón «Volver al expediente» en la parte superior.',
      ],
    };

    return {
      id: `modulo-${modKey}`,
      title: info.title,
      subtitle: 'Guía rápida de captura y generación de PDF',
      badge: info.badge,
      summary: info.summary,
      steps: info.steps,
      tips: info.tips,
      tourSteps: [
        {
          id: 'mod-sticky',
          selector: '.main-content .modulo-header-sticky',
          title: 'Barra superior fija del formato',
          description: 'Siempre permanece visible al bajar por el formulario: desde aquí guardas, generas el PDF o vuelves al expediente.',
        },
        {
          id: 'mod-save',
          selector: '.main-content .modulo-header-sticky .btn-success, .main-content button[type="submit"]',
          title: 'Guardar formato',
          description: 'Presiona aquí al terminar tu captura. Si estás sin internet, tus datos se guardarán en cola y se subirán al reconectar.',
        },
        {
          id: 'mod-card',
          selector: '.main-content .card',
          title: 'Secciones de captura clínica',
          description: 'Llena los campos requeridos por tarjeta. Los datos demográficos del paciente ya vienen precargados automáticamente.',
        },
      ],
      quickFaqIds: info.quickFaqIds || ['descargar-pdf', 'modo-offline', 'permisos-rol'],
    };
  }

  // Fallback genérico
  return {
    id: 'general',
    title: 'Guía de navegación del sistema',
    subtitle: 'Hospital General San Felipe del Progreso',
    badge: 'Ayuda general',
    summary: `Explora cualquier módulo usando el menú lateral izquierdo. ${getRoleSummaryHint(role)}`,
    steps: [
      'Usa «Panel principal» para ver el panorama del hospital y acceder a pacientes activos.',
      'Abre «Padrón de pacientes» para buscar expedientes o dar de alta un nuevo ingreso.',
      'Dentro de cada expediente encontrarás los 18 formatos oficiales organizados por bloques y listos para imprimir en PDF.',
    ],
    tips: [
      'Este asistente se actualiza automáticamente según la pantalla en la que te encuentres.',
    ],
    tourSteps: [
      {
        id: 'gen-nav',
        selector: '[data-tour="sidebar-nav"]',
        title: 'Menú lateral del sistema',
        description: 'Desde aquí accedes a todos los módulos permitidos para tu perfil.',
      },
      {
        id: 'gen-offline',
        selector: '[data-testid="offline-toggle-btn"]',
        title: 'Indicador En línea / Offline',
        description: 'Te avisa si hay conexión y permite trabajar sin internet sin perder tus capturas.',
      },
    ],
    quickFaqIds: ['registrar-paciente', 'abrir-expediente', 'descargar-pdf', 'modo-offline'],
  };
}

export function searchAssistantFaqs(query: string, userRole: string): AssistantFaq[] {
  const role = (userRole || '').toLowerCase();
  const allowed = ASSISTANT_FAQS.filter(
    (faq) => !faq.roles || role === 'admin' || faq.roles.includes(role)
  );
  const q = query
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (!q) return allowed;

  const terms = q.split(/\s+/).filter(Boolean);
  return allowed.filter((faq) => {
    const haystack = `${faq.question} ${faq.answer} ${(faq.steps || []).join(' ')} ${faq.keywords.join(' ')}`
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    return terms.every((t) => haystack.includes(t));
  });
}

export function getAllowedQuickNav(userRole: string): QuickNavItem[] {
  const role = (userRole || '').toLowerCase();
  return QUICK_NAV_ITEMS.filter(
    (item) => !item.roles || role === 'admin' || item.roles.includes(role)
  );
}
