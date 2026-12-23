// Catálogo de edificios disponibles. El costo y tiempo de construcción son los
// valores de Nivel 1; para niveles superiores se recalculan con las funciones
// costoSiguienteNivel / tiempoSiguienteNivel de más abajo (mejora procedural).
const { efectosActivos, RELIQUIAS } = require('./investigacion');
const { crearEstadisticasIniciales } = require('./estadisticas');
const { CICLO_VIDA, asegurarAldeaVida } = require('./cicloVida');
const { capacidadDeNivel } = require('./buildingEffects');

const TIPOS_EDIFICIO = {
  aserradero: {
    nombre: 'Aserradero',
    costoBase: { madera: 20 },
    tiempoConstruccion: 3,
    efectoTasa: { recurso: 'madera', base: 0.4 },
  },
  granja: {
    nombre: 'Granja',
    costoBase: { madera: 15, comida: 5 },
    tiempoConstruccion: 3,
    efectoTasa: { recurso: 'comida', base: 0.4 },
    efectoTasaSecundario: { recurso: 'trigo', base: 0.2 },
  },
  casa: {
    nombre: 'Casa',
    costoBase: { madera: 25, comida: 10 },
    tiempoConstruccion: 4,
    efectoPoblacion: 1,
  },
  centroInvestigacion: {
    nombre: 'Centro de Investigación',
    costoBase: { madera: 30, comida: 20 },
    tiempoConstruccion: 5,
    // Desde aquí mejorar no aporta nada (el nivel 2 abre la Biblioteca). No es `maxNivel`: el esquema
    // rechazaría las partidas que ya lo pasaron.
    nivelUtil: 2,
  },
  granero: {
    nombre: 'Granero',
    costoBase: { madera: 40, comida: 25 },
    tiempoConstruccion: 4,
    efectoCapacidad: { comida: 500, trigo: 500, harina: 500, pan: 500 },
    factorCapacidad: 1.08,
  },
  almacen: {
    nombre: 'Almacén',
    costoBase: { madera: 50, comida: 30 },
    tiempoConstruccion: 4,
    efectoCapacidad: { madera: 500, oro: 500, hierro: 500 },
    factorCapacidad: 1.08,
  },
  molino: {
    nombre: 'Molino',
    costoBase: { madera: 70, comida: 40 },
    tiempoConstruccion: 6,
    receta: { entrada: 'trigo', salida: 'harina', tasa: 0.2 },
  },
  horno: {
    nombre: 'Horno',
    costoBase: { madera: 90, comida: 60 },
    tiempoConstruccion: 7,
    receta: { entrada: 'harina', salida: 'pan', tasa: 0.15 },
  },
  mina: {
    nombre: 'Mina de hierro',
    costoBase: { madera: 120, comida: 80 },
    tiempoConstruccion: 8,
    produccionPorMinero: { entrada: 'pan', salida: 'hierro', consumo: 0.05, produccion: 0.1 },
  },
  observatorio: {
    nombre: 'Observatorio antiguo',
    costoBase: { madera: 250, hierro: 30, pan: 20 },
    tiempoConstruccion: 12,
    efectoTasa: { recurso: 'oro', base: 0.2 },
    requiereTecnologia: 'planosAntiguos',
  },
  taberna: {
    nombre: 'Taberna',
    descripcion: 'Mejora el ánimo y la producción general de la aldea.',
    costoBase: { madera: 110, comida: 80 },
    tiempoConstruccion: 8,
    maxNivel: 5,
    efectoProduccionGeneral: 0.02,
  },
  biblioteca: {
    nombre: 'Biblioteca',
    descripcion: 'Acelera las investigaciones en curso.',
    costoBase: { madera: 160, hierro: 20, pan: 40 },
    tiempoConstruccion: 10,
    maxNivel: 5,
    requiereEdificio: [{ tipoId: 'centroInvestigacion', nivel: 2 }],
    efectoVelocidadInvestigacion: 0.05,
  },
  torreVigilancia: {
    nombre: 'Torre de Vigilancia',
    descripcion: 'Anticipa eventos y mejora la eficacia de los guardias.',
    costoBase: { madera: 130, hierro: 25 },
    tiempoConstruccion: 9,
    maxNivel: 5,
    avisoEventoSegundos: 10,
    multiplicadorGuardia: 0.1,
  },
};

const CAPACIDADES_BASE = {
  madera: 250,
  comida: 250,
  oro: 100,
  trigo: 100,
  harina: 100,
  pan: 100,
  hierro: 100,
};
const OBJETIVOS_IA = { madera: 0.42, comida: 0.40, hierro: 0.15 };
const TOPE_OBJETIVO = null;

const UMBRAL_POBLACION_BASE = 30;
const FACTOR_CRECIMIENTO_UMBRAL = 1.6; // cada nuevo aldeano exige más comida acumulada que el anterior
const MADERA_INICIAL = 20;
const PRODUCCION_TRABAJADOR = 0.2;
const SEGUNDOS_DIA = 120;
const SEGUNDOS_NOCHE = 60;
const DURACION_INVESTIGACION_SEGUNDOS = 60;
const ESTACIONES = {
  primavera: { nombre: 'Primavera', inicio: 0, duracion: 40, generacion: 1.00, recursos: { comida: 1.10 }, icono: 'flower' },
  verano: { nombre: 'Verano', inicio: 40, duracion: 40, generacion: 1.05, recursos: { madera: 1.10 }, icono: 'white-balance-sunny' },
  otono: { nombre: 'Otoño', inicio: 80, duracion: 40, generacion: 1.00, recursos: { comida: 1.15, trigo: 1.15 }, pesosIA: { agricultor: 0.12 }, icono: 'leaf' },
  invierno: { nombre: 'Invierno', inicio: 120, duracion: 60, generacion: 0.80, recursos: { comida: 0.90 }, pesosIA: { guardia: 0.15, mineroSinPan: -0.15 }, icono: 'snowflake' },
};
const EDADES = {
  calma: { nombre: 'Edad de la Calma', duracionAnios: [8, 14], pesoSeleccion: 2, generacion: 1, recursos: {}, danoEventos: 1, guardiaEficacia: 1, pesosEventos: { bestias: 1, helada: 1, recaudador: 1, incendio: 1 }, pesosIA: {}, icono: 'weather-partly-cloudy', descripcion: 'Tiempos tranquilos. Nada cambia.' },
  abundancia: { nombre: 'Edad de la Abundancia', duracionAnios: [6, 10], pesoSeleccion: 1, generacion: 1, recursos: { comida: 1.2, trigo: 1.2 }, danoEventos: 0.8, guardiaEficacia: 1, pesosEventos: { bestias: 0.5, helada: 0.5, recaudador: 2, incendio: 1 }, pesosIA: { agricultor: 0.15 }, icono: 'basket', descripcion: 'Las cosechas rinden más, pero atraes a los recaudadores.' },
  hielo: { nombre: 'Edad del Hielo', duracionAnios: [6, 10], pesoSeleccion: 1, generacion: 1, recursos: { comida: 0.85, madera: 0.9 }, danoEventos: 1, guardiaEficacia: 1, pesosEventos: { bestias: 0.5, helada: 3, recaudador: 0.5, incendio: 0.3 }, pesosIA: { agricultor: 0.15 }, icono: 'snowflake-variant', descripcion: 'Heladas frecuentes y cosechas escasas.' },
  ceniza: { nombre: 'Edad de la Ceniza', duracionAnios: [6, 10], pesoSeleccion: 1, generacion: 1, recursos: { madera: 0.8, hierro: 1.25 }, danoEventos: 1.3, guardiaEficacia: 1, pesosEventos: { bestias: 1, helada: 0.5, recaudador: 1.5, incendio: 3 }, pesosIA: { lenador: 0.10, minero: 0.15 }, icono: 'volcano', descripcion: 'La tierra arde: menos madera, más hierro y más daño.' },
  sombras: { nombre: 'Edad de las Sombras', duracionAnios: [6, 10], pesoSeleccion: 1, generacion: 0.95, recursos: {}, danoEventos: 1, guardiaEficacia: 2, pesosEventos: { bestias: 3, helada: 0.5, recaudador: 1, incendio: 1 }, pesosIA: { guardia: 0.15 }, icono: 'weather-night', descripcion: 'Más bestias, pero los guardias valen el doble.' },
  descubrimientos: { nombre: 'Edad de los Descubrimientos', duracionAnios: [6, 10], pesoSeleccion: 1, generacion: 1, recursos: { hierro: 1.2, oro: 1.3, comida: 0.95 }, danoEventos: 1, guardiaEficacia: 1, pesosEventos: { bestias: 1, helada: 1, recaudador: 1, incendio: 1 }, pesosIA: {}, icono: 'telescope', descripcion: 'Más hierro y oro, a costa de algo de comida.' },
};
const RASGOS_ALDEANO = {
  polivalente: { nombre: 'Polivalente', trabajo: null, bono: 0.1 },
  maderero: { nombre: 'Maderero', trabajo: 'lenador', bono: 0.25 },
  hortelano: { nombre: 'Hortelano', trabajo: 'agricultor', bono: 0.25 },
  minero: { nombre: 'Minero nato', trabajo: 'minero', bono: 0.25 },
  guardian: { nombre: 'Guardián', trabajo: 'guardia', bono: 0.25 },
};
const TECNOLOGIAS = {
  herramientas: { nombre: 'Herramientas calibradas', costoBase: { madera: 40, comida: 25 }, factorCosto: 1.6 },
  logistica: { nombre: 'Rutas de abastecimiento', costoBase: { madera: 80, comida: 40 }, factorCosto: 1.7 },
  defensa: { nombre: 'Guardia comunal', costoBase: { madera: 70, hierro: 15, pan: 10 }, factorCosto: 1.8, requiereMetalurgia: true },
};
const ARBOL_INVESTIGACION = [
  {
    id: 'herramientas', rama: 'economia', nombre: 'Herramientas calibradas',
    descripcion: 'Aumenta la producción general de la aldea.', icono: 'hammer', maxNivel: 10,
    costoBase: { madera: 40, comida: 25 }, factorCosto: 1.6, costoReliquias: 0,
    requiere: [], requiereEdificio: [], permanente: false, posicion: { fila: 0, columna: 0 },
    efectos: [{ tipo: 'produccionGeneral', valor: 0.1 }],
  },
  {
    id: 'logistica', rama: 'economia', nombre: 'Rutas de abastecimiento',
    descripcion: 'Amplía la capacidad de todos los almacenes.', icono: 'warehouse', maxNivel: null,
    costoBase: { madera: 80, comida: 40 }, factorCosto: 1.7, costoReliquias: 0,
    requiere: [], requiereEdificio: [], permanente: false, posicion: { fila: 1, columna: 0 },
    efectos: [{ tipo: 'capacidadPlana', valor: 100 }],
  },
  {
    id: 'defensa', rama: 'defensa', nombre: 'Guardia comunal',
    descripcion: 'Reduce el daño de los eventos del invierno.', icono: 'shield', maxNivel: 8,
    costoBase: { madera: 70, hierro: 15, pan: 10 }, factorCosto: 1.8, costoReliquias: 0,
    requiere: [{ id: 'metalurgia', nivel: 1 }], requiereEdificio: [], permanente: false, posicion: { fila: 1, columna: 2 },
    efectos: [{ tipo: 'reduccionDanoEventos', valor: 0.1 }],
  },
  {
    id: 'metalurgia', rama: 'industria', nombre: 'Metalurgia',
    descripcion: 'Los mineros extraen un 50 % más de hierro.', icono: 'anvil', maxNivel: 1,
    costoBase: { madera: 60, hierro: 30, pan: 10 }, factorCosto: 1, costoReliquias: 0,
    requiere: [], requiereEdificio: [
      { tipoId: 'centroInvestigacion', nivel: 1 },
      { tipoId: 'mina', nivel: 1 },
    ], permanente: true, posicion: { fila: 0, columna: 2 },
    efectos: [{ tipo: 'multiplicadorRecurso', recurso: 'hierro', valor: 1.5 }],
  },
  {
    id: 'planosAntiguos', rama: 'saber', nombre: 'Planos antiguos',
    descripcion: 'Desbloquea la construcción del observatorio.', icono: 'telescope', maxNivel: 1,
    costoBase: {}, factorCosto: 1, costoReliquias: 2,
    requiere: [], requiereEdificio: [], permanente: true, posicion: { fila: 0, columna: 4 },
    efectos: [{ tipo: 'desbloquea', valor: 'observatorio' }],
  },
];
// Reparar cuesta 8 de madera por cada 20 puntos de daño: sin guardias, defender sale más barato; con mucha defensa, aceptar.
const EVENTOS_NOCTURNOS = {
  bestias: { nombre: 'Bestias en el lindero', descripcion: 'Una manada ronda la aldea. Si nadie la detiene, dañará el aserradero o la mina.', costoDefensa: { madera: 8, comida: 4 }, dano: 24 },
  helada: { nombre: 'Helada invernal', descripcion: 'El hielo avanza sobre la granja y el horno. Hace falta leña para mantenerlos tibios.', costoDefensa: { madera: 12 }, dano: 24 },
  recaudador: { nombre: 'Recaudador del camino', costoDefensa: { comida: 10, madera: 5 }, dano: 0, perdidaMadera: 20 },
  incendio: { nombre: 'Incendio', descripcion: 'Las llamas amenazan el aserradero y el granero.', costoDefensa: { madera: 28 }, dano: 28, edificiosObjetivo: ['aserradero', 'granero'] },
};
const LOGROS = [
  { id: 'primerAldeano', nombre: 'Primer hogar', descripcion: 'Da la bienvenida a tu primer aldeano.', icono: 'trophy', meta: { tipo: 'aldeanos', valor: 1 }, premioReliquias: 0 },
  { id: 'aldeaDeDiez', nombre: 'Pequeña comunidad', descripcion: 'Reúne a diez aldeanos en tu aldea.', icono: 'village', meta: { tipo: 'aldeanos', valor: 10 }, premioReliquias: 0 },
  { id: 'primeraEdad', nombre: 'El tiempo pasa', descripcion: 'Sobrevive a tu primera edad.', icono: 'crown', meta: { tipo: 'edades', valor: 1 }, premioReliquias: 0 },
  { id: 'tresEdades', nombre: 'Eras de la aldea', descripcion: 'Sobrevive a tres edades.', icono: 'ages', meta: { tipo: 'edades', valor: 3 }, premioReliquias: 0 },
  { id: 'defensor', nombre: 'Defensor del hogar', descripcion: 'Defiende cinco eventos del invierno.', icono: 'shield', meta: { tipo: 'eventosDefendidos', valor: 5 }, premioReliquias: 1 },
  { id: 'metalurgico', nombre: 'Forjador', descripcion: 'Investiga Metalurgia.', icono: 'anvil', meta: { tipo: 'tecnologia', id: 'metalurgia', valor: 1 }, premioReliquias: 0 },
  { id: 'sabio', nombre: 'Sabiduría compartida', descripcion: 'Investiga tres nodos del árbol.', icono: 'bookCover', meta: { tipo: 'nodosInvestigados', valor: 3 }, premioReliquias: 1 },
  { id: 'constructor', nombre: 'Manos constructoras', descripcion: 'Construye los trece edificios.', icono: 'hammer', meta: { tipo: 'edificiosConstruidos', valor: 13 }, premioReliquias: 0 },
  { id: 'hogar', nombre: 'Hogar duradero', descripcion: 'Mejora una casa hasta el nivel 5.', icono: 'warehouse', meta: { tipo: 'nivelEdificio', id: 'casa', valor: 5 }, premioReliquias: 0 },
  { id: 'invernada', nombre: 'Cinco inviernos', descripcion: 'Sobrevive a cinco inviernos.', icono: 'winterGloves', meta: { tipo: 'inviernos', valor: 5 }, premioReliquias: 0 },
  { id: 'coleccionista', nombre: 'Coleccionista de reliquias', descripcion: 'Reúne tres reliquias.', icono: 'emerald', meta: { tipo: 'reliquias', valor: 3 }, premioReliquias: 1 },
  { id: 'cronista', nombre: 'Cronista', descripcion: 'Escribe treinta entradas en la crónica.', icono: 'scrollUnfurled', meta: { tipo: 'cronica', valor: 30 }, premioReliquias: 0 },
];

// Libro de la aldea: 22 páginas que se descubren jugando. Aquí solo están los textos; cuándo se anota
// cada una lo decide la app (src/game/libro.js). Los ids se guardan en aldea.libro: no se renombran.
const LIBRO = [
  { id: 'edad-calma', capitulo: 'Edades', titulo: 'Edad de la Calma', icono: 'weather-partly-cloudy', texto: 'Nadie escribió grandes hazañas. Fue un buen tiempo.', pista: 'Llega al empezar otra edad' },
  { id: 'edad-abundancia', capitulo: 'Edades', titulo: 'Edad de la Abundancia', icono: 'basket', texto: 'Hubo que inventar cestos más grandes.', pista: 'Llega al empezar otra edad' },
  { id: 'edad-hielo', capitulo: 'Edades', titulo: 'Edad del Hielo', icono: 'snowflake-variant', texto: 'Aprendimos a contar el tiempo en leños.', pista: 'Llega al empezar otra edad' },
  { id: 'edad-ceniza', capitulo: 'Edades', titulo: 'Edad de la Ceniza', icono: 'volcano', texto: 'El cielo era gris, pero la mina nunca dio tanto.', pista: 'Llega al empezar otra edad' },
  { id: 'edad-sombras', capitulo: 'Edades', titulo: 'Edad de las Sombras', icono: 'weather-night', texto: 'Dormíamos por turnos y con una vela encendida.', pista: 'Llega al empezar otra edad' },
  { id: 'edad-descubrimientos', capitulo: 'Edades', titulo: 'Edad de los Descubrimientos', icono: 'telescope', texto: 'Cada piedra levantada escondía una pregunta.', pista: 'Llega al empezar otra edad' },
  { id: 'invierno-bestias', capitulo: 'Inviernos', titulo: 'Ojos en el lindero', icono: 'paw', texto: 'Las antorchas ardieron hasta el alba y no pasó ninguna.', pista: 'Defiende la aldea de las bestias' },
  { id: 'invierno-helada', capitulo: 'Inviernos', titulo: 'La noche blanca', icono: 'snowflake', texto: 'Cubrimos los surcos con mantas. La cosecha despertó viva.', pista: 'Defiende la aldea de una helada' },
  { id: 'invierno-recaudador', capitulo: 'Inviernos', titulo: 'El hombre del cofre', icono: 'treasure-chest', texto: 'Se fue con lo justo y sin mirar el granero.', pista: 'Defiende la aldea del recaudador' },
  { id: 'invierno-incendio', capitulo: 'Inviernos', titulo: 'Cadena de cubos', icono: 'fire', texto: 'De mano en mano, el agua llegó antes que el fuego.', pista: 'Defiende la aldea de un incendio' },
  { id: 'oficio-lenador', capitulo: 'Oficios', titulo: 'Maestro leñador', icono: 'tree', texto: 'Sabe la edad de un árbol con solo tocarlo.', pista: 'Un aldeano con 18 años de leñador' },
  { id: 'oficio-agricultor', capitulo: 'Oficios', titulo: 'Maestro agricultor', icono: 'barley', texto: 'Los surcos le salen derechos hasta de noche.', pista: '18 años de agricultor' },
  { id: 'oficio-minero', capitulo: 'Oficios', titulo: 'Maestro minero', icono: 'pickaxe', texto: 'Escucha la roca antes de golpearla.', pista: '18 años de minero' },
  { id: 'oficio-guardia', capitulo: 'Oficios', titulo: 'Maestro guardia', icono: 'shield', texto: 'Conoce cada crujido del camino.', pista: '18 años de guardia. Puedes asignarle el oficio' },
  { id: 'gente-nacimiento', capitulo: 'Gente', titulo: 'Primer llanto', icono: 'baby-carriage', texto: 'Esa noche nadie se quejó del ruido.', pista: 'Un nacimiento en la aldea' },
  { id: 'gente-nietos', capitulo: 'Gente', titulo: 'Tres generaciones', icono: 'human-male-female-child', texto: 'Abuelos, hijos y nietos en la misma mesa.', pista: 'Nace el nieto de un aldeano' },
  { id: 'gente-anciana', capitulo: 'Gente', titulo: 'Memoria viva', icono: 'human-cane', texto: 'Recuerda la aldea cuando era solo un camino.', pista: 'Un aldeano cumple 75 años' },
  { id: 'gente-despedida', capitulo: 'Gente', titulo: 'La primera despedida', icono: 'tree-outline', texto: 'Plantamos un árbol con su nombre.', pista: 'El tiempo la escribirá' },
  { id: 'obra-pan', capitulo: 'Obras', titulo: 'Del surco al horno', icono: 'bread-slice', texto: 'El primer pan salió torcido. No quedó ni una miga.', pista: 'Construye Granja, Molino y Horno' },
  { id: 'obra-saber', capitulo: 'Obras', titulo: 'Estantes llenos', icono: 'bookshelf', texto: 'Ya nadie discute sin ir a buscar un libro.', pista: 'Lleva la Biblioteca al nivel 5' },
  { id: 'obra-estrellas', capitulo: 'Obras', titulo: 'Mirar más lejos', icono: 'telescope', texto: 'El primer mapa del cielo tenía manchas de sopa.', pista: 'Construye el Observatorio antiguo' },
  { id: 'obra-completa', capitulo: 'Obras', titulo: 'No falta nada', icono: 'home-group', texto: 'Trece tejados contra el mismo cielo.', pista: 'Construye los 13 edificios' },
];
// Encargos del año: trueques que piden los vecinos. Las cantidades se multiplican por el nivel del
// Aserradero (src/game/encargos.js), para que sigan importando cuando la aldea crece.
const ENCARGOS = [
  { id: 'caravana', quien: 'La caravana del este', texto: 'Venimos de lejos y se acabaron las provisiones.', pide: { comida: 12 }, da: { madera: 6 }, requiere: 'granja' },
  { id: 'molinera', quien: 'La molinera del valle', texto: 'Mi molino gira en vacío. ¿Te sobra trigo?', pide: { trigo: 10 }, da: { madera: 6 }, requiere: 'granja' },
  { id: 'panadero', quien: 'El panadero de la feria', texto: 'Mañana hay feria y no tengo con qué amasar.', pide: { harina: 3 }, da: { madera: 6 }, requiere: 'molino' },
  { id: 'peregrinos', quien: 'Los peregrinos', texto: 'Un pan por cada paso que nos queda.', pide: { pan: 1 }, da: { madera: 6 }, requiere: 'horno' },
  { id: 'herrero', quien: 'El herrero errante', texto: 'Sin leña no hay fragua. Te pago en metal.', pide: { madera: 6 }, da: { hierro: 1 }, requiere: 'mina' },
  { id: 'armera', quien: 'La armera del paso', texto: 'Buen hierro, el tuyo. Traigo troncos.', pide: { hierro: 1 }, da: { madera: 6 }, requiere: 'mina' },
  { id: 'escriba', quien: 'El escriba viajero', texto: 'Dame de cenar y te enseño lo que copié.', pide: { comida: 10 }, da: { puntosInvestigacion: 2 }, requiere: 'centroInvestigacion' },
  { id: 'orfebre', quien: 'La orfebre', texto: 'Tallo marcos finos. Pago con lo que brilla.', pide: { madera: 3 }, da: { oro: 1 }, requiere: 'aserradero' },
];
const MAX_ENCARGOS_ANIO = 2;

// Une las páginas guardadas con las que manda la app: nunca se pierde una, y manda el año ya guardado.
// Lo desconocido o repetido se descarta en vez de rechazarse: un 400 haría perder todo el avance
// a quien juega con una versión más nueva de la app.
function unirLibro(guardado, recibido) {
  const conocidas = new Set(LIBRO.map((pagina) => pagina.id));
  const unidas = new Map();
  for (const lista of [guardado, recibido]) {
    for (const pagina of Array.isArray(lista) ? lista : []) {
      if (!conocidas.has(pagina?.id) || unidas.has(pagina.id)) continue;
      const anio = Number(pagina.anio);
      unidas.set(pagina.id, { id: pagina.id, anio: Number.isInteger(anio) && anio >= 1 ? anio : 1 });
    }
  }
  return [...unidas.values()];
}

// Los encargos no se unen con lo guardado: viajan junto a los recursos que cambiaron, y mezclar la marca
// de un guardado con los recursos de otro dejaría un pago sin premio.
function limpiarEncargos(recibido) {
  const conocidos = new Set(ENCARGOS.map((encargo) => encargo.id));
  const hechos = Array.isArray(recibido?.hechos) ? recibido.hechos : [];
  const anio = Number(recibido?.anio);
  return {
    anio: Number.isInteger(anio) && anio >= 0 ? anio : 0,
    hechos: [...new Set(hechos)].filter((id) => conocidos.has(id)).slice(0, MAX_ENCARGOS_ANIO),
  };
}

// Oficios que puede pedir el pregón. Sin guardia: solo se ofrece con Guardia comunal y en invierno.
const OFICIOS_PREGON = ['lenador', 'agricultor', 'minero'];
const MAX_METAS_RECLAMADAS = 50;
const MAX_FAVORITO = 80;

// Campos que manda la app y se limpian en vez de rechazar el guardado. Un campo ausente sigue ausente, para
// que una app antigua no borre lo guardado. Las metas no se unen con las guardadas: viajan con su premio.
function limpiarCamposJugador(datos) {
  if (datos.pregon !== undefined && !OFICIOS_PREGON.includes(datos.pregon)) datos.pregon = null;
  if (datos.favorito !== undefined) {
    const valido = typeof datos.favorito === 'string' && datos.favorito && datos.favorito.length <= MAX_FAVORITO;
    if (!valido) datos.favorito = null;
  }
  if (Array.isArray(datos.metasReclamadas)) {
    const ids = datos.metasReclamadas.filter((id) => typeof id === 'string' && id && id.length <= 60);
    datos.metasReclamadas = [...new Set(ids)].slice(0, MAX_METAS_RECLAMADAS);
  } else {
    delete datos.metasReclamadas;
  }
}

function redondearADecima(valor) {
  return Math.round((valor + Number.EPSILON * Math.abs(valor)) * 10) / 10;
}

// --- Mejora procedural ---
// El costo y el tiempo de cada mejora se calculan a partir del nivel actual,
// no están escritos a mano nivel por nivel. Esto es lo que hace que el
// sistema sea "procedural": agregar más niveles no requiere tocar datos,
// solo ajustar estas dos fórmulas.
// Cada nivel cuesta un 15 % más. El catálogo lo publica para que la app calcule los precios sin pedirlos.
const FACTOR_COSTO_MEJORA = 1.15;

function costoSiguienteNivel(tipoId, nivelActual) {
  const info = TIPOS_EDIFICIO[tipoId];
  if (!info) throw new Error(`Tipo de edificio desconocido: ${tipoId}`);
  if (info.maxNivel != null && nivelActual >= info.maxNivel) {
    throw new Error(`${info.nombre} ya alcanzó el nivel máximo (${info.maxNivel}).`);
  }
  const factor = Math.pow(FACTOR_COSTO_MEJORA, nivelActual);
  const costo = {};
  for (const [recurso, valor] of Object.entries(info.costoBase)) {
    // Hacia arriba y a enteros: en pantalla se veían costos como "Madera 66.1".
    costo[recurso] = Math.ceil(valor * factor - 1e-9);
  }
  return costo;
}

function tiempoSiguienteNivel(tipoId, nivelActual) {
  const info = TIPOS_EDIFICIO[tipoId];
  if (!info) throw new Error(`Tipo de edificio desconocido: ${tipoId}`);
  return redondearADecima(info.tiempoConstruccion * Math.pow(1.25, nivelActual));
}

function calcularCapacidades(aldea) {
  const capacidades = { ...CAPACIDADES_BASE };
  const efectos = efectosActivos(aldea, ARBOL_INVESTIGACION);
  for (const recurso of Object.keys(capacidades)) {
    const plana = (efectos.capacidadPlana['*'] || 0) + (efectos.capacidadPlana[recurso] || 0);
    const porcentaje = (efectos.capacidadPct['*'] || 0) + (efectos.capacidadPct[recurso] || 0);
    capacidades[recurso] = (capacidades[recurso] + plana) * (1 + porcentaje);
  }
  for (const edificio of aldea.edificios || []) {
    const info = TIPOS_EDIFICIO[edificio.tipoId] || {};
    const eficiencia = Math.max(0, Math.min(1, (edificio.integridad ?? 100) / 100));
    for (const [recurso, capacidadPorNivel] of Object.entries(info.efectoCapacidad || {})) {
      capacidades[recurso] = (capacidades[recurso] || 0) + capacidadDeNivel(info, capacidadPorNivel, edificio.nivel || 1) * eficiencia;
    }
  }
  return capacidades;
}

function crearAldeaPorDefecto(usuarioId) {
  const aldea = {
    usuario: usuarioId,
    recursos: { madera: MADERA_INICIAL, comida: 0, oro: 0, trigo: 0, harina: 0, pan: 0, hierro: 0 },
    tasasGeneracion: { madera: 0, comida: 0.5, oro: 0, trigo: 0, harina: 0, pan: 0, hierro: 0 },
    multiplicadores: { generacion: 1, velocidad: 1, costoConstruccion: 1 },
    poblacionMaxima: 1,
    poblacionRanking: 1,
    anclaAntiTrampas: { cicloDia: 1, inicio: new Date() },
    umbralPoblacion: UMBRAL_POBLACION_BASE,
    aldeanos: [
      {
        nombre: 'Francisco',
        x: 400,
        y: 300,
        trabajo: 'libre',
        modoTrabajo: 'automatico',
        rasgo: 'maderero',
        estado: 'buscando_arbol',
        pensamientoActual: 'Explorando el nuevo mundo.',
        objetivoEdificioId: null,
      },
    ],
    edificios: [],
    investigaciones: { herramientas: false, rutas: false, planificacion: false, metalurgia: false },
    arbolInvestigacionDesbloqueado: false,
    tecnologias: { herramientas: 0, logistica: 0, defensa: 0, metalurgia: 0, planosAntiguos: 0 },
    legado: { coloniasFundadas: 0, reliquias: 0, reliquiasGastadas: 0, generaciones: 0 },
    ciclo: { segundos: 0, dia: 1 },
    eventoNocturno: { tipo: null, dia: 0 },
    eventoPrevisto: { tipo: null, dia: 0, segundosRestantes: 0 },
    investigacionEnCurso: { id: null, nivelObjetivo: null, progresoSegundos: 0 },
    edad: { id: 'calma', numero: 1, inicioAnio: 1, duracionAnios: 10 },
    cronica: [],
    estadisticas: crearEstadisticasIniciales(),
    logros: [],
    libro: [],
    encargos: { anio: 0, hechos: [] },
    pregon: null,
    favorito: null,
    metasReclamadas: [],
    ultimoGuardado: new Date(),
  };
  return asegurarAldeaVida(aldea);
}

module.exports = {
  FACTOR_COSTO_MEJORA,
  TIPOS_EDIFICIO,
  TECNOLOGIAS,
  ARBOL_INVESTIGACION,
  RELIQUIAS,
  CICLO_VIDA,
  EVENTOS_NOCTURNOS,
  LOGROS,
  LIBRO,
  ENCARGOS,
  MAX_ENCARGOS_ANIO,
  unirLibro,
  limpiarEncargos,
  OFICIOS_PREGON,
  MAX_METAS_RECLAMADAS,
  MAX_FAVORITO,
  limpiarCamposJugador,
  SEGUNDOS_DIA,
  SEGUNDOS_NOCHE,
  DURACION_INVESTIGACION_SEGUNDOS,
  ESTACIONES,
  EDADES,
  UMBRAL_POBLACION_BASE,
  FACTOR_CRECIMIENTO_UMBRAL,
  MADERA_INICIAL,
  PRODUCCION_TRABAJADOR,
  RASGOS_ALDEANO,
  CAPACIDADES_BASE,
  OBJETIVOS_IA,
  TOPE_OBJETIVO,
  calcularCapacidades,
  costoSiguienteNivel,
  tiempoSiguienteNivel,
  crearAldeaPorDefecto,
};
