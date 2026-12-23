const mongoose = require('mongoose');
const { ARBOL_INVESTIGACION, LOGROS, LIBRO, ENCARGOS, MAX_ENCARGOS_ANIO, OFICIOS_PREGON, MAX_METAS_RECLAMADAS, MAX_FAVORITO } = require('../utils/villageDefaults');

const idsTecnologia = new Set(ARBOL_INVESTIGACION.map((nodo) => nodo.id));

function validarTecnologias(valor) {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return false;
  return Object.entries(valor).every(([id, nivel]) => (
    idsTecnologia.has(id) && typeof nivel === 'number' && Number.isFinite(nivel) && nivel >= 0
  ));
}

const factoresDecisionSchema = new mongoose.Schema({
  necesidad: { type: Number, required: true },
  saturacion: { type: Number, required: true },
  rasgo: { type: Number, required: true },
  contexto: { type: Number, required: true },
  inercia: { type: Number, required: true },
  variedad: { type: Number, required: true },
  // Fase A1: aporte del carácter. Con default para las decisiones guardadas antes.
  caracter: { type: Number, default: 0 },
  // Aporte de la experiencia en el oficio (cicloVida.js). Con default para las decisiones guardadas antes.
  experiencia: { type: Number, default: 0 },
  // Lección aprendida en ese oficio (memoriaTrasAnio en utils/cicloVida.js). Con default para las decisiones guardadas antes.
  memoria: { type: Number, default: 0 },
  // Lo que la aldea recuerda de un desastre (recuerdoEn en utils/cicloVida.js). Con default para las decisiones guardadas antes.
  recuerdo: { type: Number, default: 0 },
  // Aporte del pregón (aldea.pregon). Con default para las decisiones guardadas antes.
  pregon: { type: Number, default: 0 },
}, { _id: false });

// Topes holgados para una partida real: solo frenan un guardado inflado a mano.
const MAX_NOMBRE = 60;
const MAX_PERSONAS = 300;
const listaAcotada = (esquema) => ({
  type: [esquema],
  default: [],
  validate: { validator: (lista) => lista.length <= MAX_PERSONAS, message: `La lista no puede superar ${MAX_PERSONAS} personas.` },
});

// Años trabajados en cada oficio (ver nivelOficio en utils/cicloVida.js).
const aniosOficio = { type: Number, default: 0, min: 0, validate: Number.isInteger };
const experienciaSchema = new mongoose.Schema({
  lenador: aniosOficio,
  agricultor: aniosOficio,
  minero: aniosOficio,
  guardia: aniosOficio,
}, { _id: false });

// Lección por oficio entre −0,12 y +0,12 (MEMORIA_OFICIO en utils/cicloVida.js). El tope acota cualquier trampa.
const leccionOficio = { type: Number, default: 0, min: -0.12, max: 0.12 };
const memoriaSchema = new mongoose.Schema({
  lenador: leccionOficio,
  agricultor: leccionOficio,
  minero: leccionOficio,
  guardia: leccionOficio,
}, { _id: false });

// Memoria compartida: un recuerdo por recurso que faltó para defender un evento (RECUERDOS_ALDEA en utils/cicloVida.js).
const recuerdoSchema = new mongoose.Schema({
  evento: { type: String, enum: ['bestias', 'helada', 'recaudador', 'incendio'], required: true },
  anio: { type: Number, required: true, min: 1, validate: Number.isInteger },
  oficio: { type: String, enum: ['lenador', 'agricultor', 'minero', 'guardia'], required: true },
  valor: { type: Number, required: true, min: 0, max: 0.08 },
}, { _id: false });

const opcionDecisionSchema = new mongoose.Schema({
  trabajo: { type: String, enum: ['lenador', 'agricultor', 'minero', 'guardia'], required: true },
  puntaje: { type: Number, required: true },
  factores: { type: factoresDecisionSchema, required: true },
}, { _id: false });

const decisionSchema = new mongoose.Schema({
  anio: { type: Number, required: true },
  segundos: { type: Number, required: true },
  elegida: { type: String, enum: ['libre', 'lenador', 'agricultor', 'minero', 'guardia'], required: true },
  libre: { type: Boolean, required: true },
  opciones: { type: [opcionDecisionSchema], default: [] },
}, { _id: false });

const estadisticaPuntoSchema = new mongoose.Schema({
  a: { type: Number, required: true, min: 1, validate: Number.isInteger },
  r: {
    madera: { type: Number, required: true, min: 0, validate: Number.isInteger },
    comida: { type: Number, required: true, min: 0, validate: Number.isInteger },
    hierro: { type: Number, required: true, min: 0, validate: Number.isInteger },
    oro: { type: Number, required: true, min: 0, validate: Number.isInteger },
  },
  p: { type: Number, required: true, min: 0, validate: Number.isInteger },
  e: { type: String, enum: ['calma', 'abundancia', 'hielo', 'ceniza', 'sombras', 'descubrimientos'], required: true },
}, { _id: false });

const estadisticasSchema = new mongoose.Schema({
  serie: {
    type: [estadisticaPuntoSchema],
    default: [],
    validate: { validator: (serie) => serie.length <= 120, message: 'La serie de estadísticas no puede superar 120 puntos.' },
  },
  contadores: {
    eventosDefendidos: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    eventosAceptados: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    edificiosConstruidos: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    aldeanosLlegados: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    investigacionesCompletas: { type: Number, default: 0, min: 0, validate: Number.isInteger },
  },
}, { _id: false });

const logroSchema = new mongoose.Schema({
  id: { type: String, enum: LOGROS.map((logro) => logro.id), required: true },
  anio: { type: Number, required: true, min: 1, validate: Number.isInteger },
}, { _id: false });

// Página descubierta del Libro de la aldea. Los ids desconocidos se quitan antes con unirLibro.
const paginaLibroSchema = new mongoose.Schema({
  id: { type: String, enum: LIBRO.map((pagina) => pagina.id), required: true },
  anio: { type: Number, required: true, min: 1, validate: Number.isInteger },
}, { _id: false });

// Un aldeano puede estar "yendo_a_construir" o "construyendo" hacia un
// edificio; guardamos el _id de Mongo de ese subdocumento como referencia,
// igual que hicimos con el id numérico en el prototipo de Python.
// Aldeano que ya murió: se guarda aparte porque la crónica se recorta a 50 entradas.
const difuntoSchema = new mongoose.Schema({
  linajeId: { type: String, required: true },
  nombre: { type: String, required: true, maxlength: MAX_NOMBRE },
  rasgo: { type: String },
  // Carácter al morir (ver caracter.js); vacío en los difuntos anteriores a la fase A1.
  rasgos: { type: [String], default: [] },
  padres: { type: [String], default: [] },
  familiaId: { type: String },
  edadAnios: { type: Number, min: 0 },
  fallecioAnio: { type: Number, min: 1 },
}, { _id: false });

// Dónde se fundó la aldea (GPS del teléfono, expo-location). Embebida: se lee siempre junto con la aldea.
// Coordenadas redondeadas a 2 decimales (~1 km) por privacidad; nunca salen en el ranking ni en el chat.
const ubicacionSchema = new mongoose.Schema({
  latitud: { type: Number, required: true, min: -90, max: 90 },
  longitud: { type: Number, required: true, min: -180, max: 180 },
  lugar: { type: String, trim: true, maxlength: 80, default: '' },
  fijadaEn: { type: Date, required: true },
}, { _id: false });

const aldeanoSchema = new mongoose.Schema({
  nombre: { type: String, required: true, maxlength: MAX_NOMBRE },
  x: { type: Number, required: true },
  y: { type: Number, required: true },
  edad: { type: Number, min: 0 },
  edadAnios: { type: Number, min: 0, validate: Number.isInteger },
  esperanza: { type: Number, min: 62, max: 82, validate: Number.isInteger },
  familiaId: { type: String },
  linajeId: { type: String },
  padres: { type: [String], default: [], validate: { validator: (padres) => padres.length <= 2, message: 'Un aldeano tiene como máximo 2 padres.' } },
  dueloAniosRestantes: { type: Number, default: 0, min: 0, max: 1, validate: Number.isInteger },
  experiencia: { type: experienciaSchema, default: () => ({}) },
  memoria: { type: memoriaSchema, default: () => ({}) },
  // Último oficio que tuvo en el año (lo anota la IA); la memoria aprende de él si al cierre está libre.
  ultimoOficio: { type: String, enum: ['lenador', 'agricultor', 'minero', 'guardia', null], default: null },
  profesion: {
    type: String,
    enum: ['lenador', 'granjero', 'minero', 'sin_oficio'],
  },
  // Carácter (fase A1): 2 ids de utils/caracter.js (trabajador, valiente…). No es la especialidad (`rasgo`, abajo).
  // Sin validador: prepararAldeanoParaGuardar (front) filtra ids inválidos y la migración completa los viejos.
  rasgos: { type: [String], default: undefined },
  necesidades: {
    hambre: { type: Number, min: 0, max: 100 },
    energia: { type: Number, min: 0, max: 100 },
    animo: { type: Number, min: 0, max: 100 },
  },
  trabajo: { type: String, enum: ['libre', 'lenador', 'agricultor', 'minero', 'guardia'], default: 'libre' },
  modoTrabajo: { type: String, enum: ['automatico', 'manual'], default: 'manual' },
  rasgo: { type: String, enum: ['polivalente', 'maderero', 'hortelano', 'minero', 'guardian'], default: 'polivalente' },
  estado: {
    type: String,
    enum: [
      'buscando_arbol',
      'talando',
      'cultivando',
      'minando',
      'vigilando',
      'descansando',
      'yendo_a_construir',
      'construyendo',
    ],
    default: 'buscando_arbol',
  },
  pensamientoActual: { type: String, default: '', maxlength: 300 },
  decision: { type: decisionSchema, default: undefined },
  objetivoEdificioId: { type: mongoose.Schema.Types.ObjectId, default: null },
});

const edificioSchema = new mongoose.Schema({
  tipoId: {
    type: String,
    required: true,
    enum: ['aserradero', 'granja', 'casa', 'centroInvestigacion', 'granero', 'almacen', 'molino', 'horno', 'mina', 'observatorio', 'taberna', 'biblioteca', 'torreVigilancia'],
  },
  x: { type: Number, required: true },
  y: { type: Number, required: true },
  progreso: { type: Number, default: 0 },
  completo: { type: Boolean, default: false },
  nivel: {
    type: Number,
    default: 1,
    validate: {
      validator(nivel) {
        const { TIPOS_EDIFICIO } = require('../utils/villageDefaults');
        const maxNivel = TIPOS_EDIFICIO[this.tipoId]?.maxNivel;
        return maxNivel == null || nivel <= maxNivel;
      },
      message: 'El edificio superó su nivel máximo.',
    },
  },
  mejorando: { type: Boolean, default: false },
  progresoMejora: { type: Number, default: 0 },
  tiempoMejora: { type: Number, default: 0 },
  integridad: { type: Number, default: 100, min: 0, max: 100 },
  // Cuánto le está aportando este edificio a las tasas globales o a la
  // población máxima ahora mismo, para poder recalcular limpio al subir de
  // nivel sin duplicar el efecto (igual que en el prototipo de Python).
  contribucionTasa: { type: Number, default: 0 },
  contribucionTasaSecundaria: { type: Number, default: 0 },
  contribucionPoblacion: { type: Number, default: 0 },
});

const aldeaSchema = new mongoose.Schema(
  {
    usuario: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', required: true, unique: true },
    recursos: {
      madera: { type: Number, default: 0 },
      comida: { type: Number, default: 0 },
      oro: { type: Number, default: 0 },
      trigo: { type: Number, default: 0 },
      harina: { type: Number, default: 0 },
      pan: { type: Number, default: 0 },
      hierro: { type: Number, default: 0 },
    },
    tasasGeneracion: {
      madera: { type: Number, default: 0 },
      comida: { type: Number, default: 0.5 },
      oro: { type: Number, default: 0 },
      trigo: { type: Number, default: 0 },
      harina: { type: Number, default: 0 },
      pan: { type: Number, default: 0 },
      hierro: { type: Number, default: 0 },
    },
    multiplicadores: {
      generacion: { type: Number, default: 1 },
      velocidad: { type: Number, default: 1 },
      costoConstruccion: { type: Number, default: 1 },
    },
    poblacionMaxima: { type: Number, default: 1 },
    umbralPoblacion: { type: Number, default: 30 },
    aldeanos: listaAcotada(aldeanoSchema),
    difuntos: listaAcotada(difuntoSchema),
    edificios: [edificioSchema],
    investigaciones: {
      herramientas: { type: Boolean, default: false },
      rutas: { type: Boolean, default: false },
      planificacion: { type: Boolean, default: false },
      metalurgia: { type: Boolean, default: false },
    },
    arbolInvestigacionDesbloqueado: { type: Boolean, default: false },
    puntosInvestigacion: { type: Number, default: 0, min: 0 },
    desbloqueos: { type: [String], default: [] },
    tecnologias: {
      type: mongoose.Schema.Types.Mixed,
      default: () => Object.fromEntries(ARBOL_INVESTIGACION.map((nodo) => [nodo.id, 0])),
      validate: { validator: validarTecnologias, message: 'Tecnologias contiene ids o niveles inválidos.' },
    },
    legado: {
      coloniasFundadas: { type: Number, default: 0, min: 0 },
      reliquias: { type: Number, default: 0, min: 0 },
      reliquiasGastadas: { type: Number, default: 0, min: 0 },
      generaciones: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    },
    ciclo: {
      segundos: { type: Number, default: 0, min: 0 },
      dia: { type: Number, default: 1, min: 1 },
    },
    eventoNocturno: {
      tipo: { type: String, enum: ['bestias', 'helada', 'recaudador', 'incendio', null], default: null },
      dia: { type: Number, default: 0, min: 0 },
    },
    eventoPrevisto: {
      tipo: { type: String, enum: ['bestias', 'helada', 'recaudador', 'incendio', null], default: null },
      dia: { type: Number, default: 0, min: 0 },
      segundosRestantes: { type: Number, default: 0, min: 0 },
    },
    investigacionEnCurso: {
      id: { type: String, enum: [...idsTecnologia, null], default: null },
      nivelObjetivo: { type: Number, min: 1, default: null },
      progresoSegundos: { type: Number, min: 0, default: 0 },
    },
    edad: {
      id: { type: String, enum: ['calma', 'abundancia', 'hielo', 'ceniza', 'sombras', 'descubrimientos'], default: 'calma' },
      numero: { type: Number, default: 1 },
      inicioAnio: { type: Number, default: 1 },
      duracionAnios: { type: Number, default: 10 },
    },
    cronica: [{ anio: { type: Number }, tipo: { type: String }, texto: { type: String } }],
    recuerdos: {
      type: [recuerdoSchema],
      default: [],
      validate: { validator: (lista) => lista.length <= 5, message: 'La aldea guarda como máximo 5 recuerdos.' },
    },
    estadisticas: { type: estadisticasSchema, default: () => ({}) },
    logros: {
      type: [logroSchema],
      default: [],
      validate: { validator: (logros) => new Set(logros.map((logro) => logro.id)).size === logros.length, message: 'No se puede repetir un logro.' },
    },
    libro: {
      type: [paginaLibroSchema],
      default: [],
      validate: { validator: (libro) => new Set(libro.map((pagina) => pagina.id)).size === libro.length, message: 'No se puede repetir una página del libro.' },
    },
    // Encargos entregados en `anio`. En otro año la lista cuenta como vacía: no hay que reiniciarla.
    encargos: {
      anio: { type: Number, default: 0, min: 0, validate: Number.isInteger },
      hechos: {
        type: [{ type: String, enum: ENCARGOS.map((encargo) => encargo.id) }],
        default: [],
        validate: { validator: (hechos) => hechos.length <= MAX_ENCARGOS_ANIO && new Set(hechos).size === hechos.length, message: 'Hay encargos repetidos o de más.' },
      },
    },
    // Oficio que el jugador pide a la aldea; rige hasta que lo cambie, también con la app cerrada.
    pregon: { type: String, enum: [...OFICIOS_PREGON, null], default: null },
    // linajeId de la persona cuya familia sigue el jugador (puede haber muerto: la app calcula su relevo).
    favorito: { type: String, default: null, maxlength: MAX_FAVORITO },
    // Ids de las metas ya cobradas. Sin default a propósito: ausente significa «partida anterior a este campo»
    // (la app lo llena una vez con lo que recuerda el teléfono) y [] significa «ninguna cobrada».
    metasReclamadas: {
      type: [String],
      default: undefined,
      validate: { validator: (ids) => ids.length <= MAX_METAS_RECLAMADAS, message: 'Hay demasiadas metas reclamadas.' },
    },
    marcaDemo: { type: Boolean, default: false },
    // Id de la ventana (o teléfono) que tiene el mando: solo ella puede guardar. null: ninguna lo pidió todavía.
    ventanaActiva: { type: String, default: null, maxlength: 64, select: false },
    ubicacion: { type: ubicacionSchema, default: undefined },
    sospechosa: { type: Boolean, default: false, select: false },
    poblacionRanking: { type: Number, default: 0, min: 0, select: false },
    anclaAntiTrampas: {
      cicloDia: { type: Number, min: 1, select: false },
      inicio: { type: Date, select: false },
    },
    ultimoGuardado: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

aldeaSchema.path('edificios').validate((edificios) => {
  const biblioteca = edificios.find((edificio) => edificio.tipoId === 'biblioteca');
  if (!biblioteca) return true;
  const centro = edificios.find((edificio) => edificio.tipoId === 'centroInvestigacion');
  return Boolean(centro && Number(centro.nivel || 1) >= 2);
}, 'La Biblioteca requiere un Centro de Investigación de nivel 2.');

aldeaSchema.index({ marcaDemo: 1, sospechosa: 1, 'ciclo.dia': -1 });
aldeaSchema.index({ marcaDemo: 1, sospechosa: 1, 'legado.reliquias': -1 });
aldeaSchema.index({ marcaDemo: 1, sospechosa: 1, poblacionRanking: -1 });

module.exports = mongoose.model('Aldea', aldeaSchema);
