import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import { estacionEn, avanzarTiempo, avanzarEdad, multiplicadoresDeEstacion, semillaDe, elegirSiguienteEdad, duracionDeEdad, elegirEventoInvierno } from '../src/game/tiempo.js';
import { decidir as decidirIA } from '../src/game/cerebro.js';
import { efectoDescripcion, textoRequisito } from '../src/game/format.js';

const require = createRequire(import.meta.url);
const {
  ARBOL_INVESTIGACION,
  EDADES: EDADES_CATALOGO,
  ESTACIONES: ESTACIONES_CATALOGO,
  CAPACIDADES_BASE,
  OBJETIVOS_IA,
  TOPE_OBJETIVO,
  TIPOS_EDIFICIO,
  RASGOS_ALDEANO,
} = require('../backend/src/utils/villageDefaults.js');
const { decidir: decidirIABack } = require('../backend/src/utils/cerebro.js');
const { avanzarTiempo: avanzarTiempoBack, avanzarEdad: avanzarEdadBack } = require('../backend/src/utils/tiempo.js');
const { efectosActivos: efectosActivosBack, RELIQUIAS: RELIQUIAS_BACK } = require('../backend/src/utils/investigacion.js');
const { efectosActivos: efectosActivosFront, RELIQUIAS: RELIQUIAS_FRONT } = await import('../src/game/investigacion.js');
const caracterFront = await import('../src/game/caracter.js');
const caracterBack = require('../backend/src/utils/caracter.js');
if (JSON.stringify(caracterFront.CARACTERES) !== JSON.stringify(caracterBack.CARACTERES)
  || JSON.stringify(caracterFront.INCOMPATIBLES) !== JSON.stringify(caracterBack.INCOMPATIBLES)) {
  throw new Error('El catálogo de carácter difiere entre front y back');
}
console.log(`OK: catálogo de carácter idéntico en front y back (${caracterFront.IDS_CARACTER.length} rasgos)`);

// Ciclo de vida y experiencia por oficio: 160 años de una aldea deben quedar idénticos en front y back
// (el servidor usa avanzarAnioVida para el progreso offline).
const vidaFront = await import('../src/game/cicloVida.js');
const vidaBack = require('../backend/src/utils/cicloVida.js');
const trabajosVida = ['lenador', 'agricultor', 'minero', 'guardia', 'libre'];
const aldeaVida = {
  _id: 'paridad-vida', ciclo: { dia: 1 }, poblacionMaxima: 8, recursos: { comida: 250 },
  aldeanos: trabajosVida.map((trabajo, indice) => ({ id: `a${indice}`, nombre: `Aldeano ${indice}`, trabajo, rasgo: 'polivalente' })),
};
let unaVidaFront = aldeaVida;
let unaVidaBack = aldeaVida;
for (let anio = 1; anio <= 160; anio += 1) {
  // Cada año cambian de oficio de forma fija, para que la experiencia se reparta entre varios.
  const rotar = (aldea) => ({ ...aldea, ciclo: { dia: anio }, aldeanos: aldea.aldeanos.map((aldeano, indice) => ({ ...aldeano, trabajo: trabajosVida[(indice + Math.floor(anio / 7)) % trabajosVida.length] })) });
  unaVidaFront = vidaFront.avanzarAnioVida(rotar(unaVidaFront));
  unaVidaBack = vidaBack.avanzarAnioVida(rotar(unaVidaBack));
  if (JSON.stringify(unaVidaFront) !== JSON.stringify(unaVidaBack)) throw new Error(`Paridad de ciclo de vida fallida en el año ${anio}`);
}
for (let anios = 0; anios <= 30; anios += 1) {
  if (vidaFront.nivelOficio(anios) !== vidaBack.nivelOficio(anios)) throw new Error(`Paridad de nivelOficio fallida con ${anios} años`);
}
const conExperiencia = unaVidaFront.aldeanos.filter((aldeano) => Object.values(aldeano.experiencia).some((anios) => anios > 0)).length;
console.log(`OK: 160 años de ciclo de vida idénticos en front y back (${conExperiencia} aldeanos con experiencia)`);

const estaciones = {
  primavera: { generacion: 1, recursos: { comida: 1.10 } },
  verano: { generacion: 1.05, recursos: { madera: 1.10 } },
  otono: { generacion: 1, recursos: { comida: 1.15, trigo: 1.15 } },
  invierno: { generacion: 0.80, recursos: { comida: 0.90 } },
};

const EDADES = {
  calma: { pesoSeleccion: 2, duracionAnios: [8, 14] }, abundancia: { pesoSeleccion: 1, duracionAnios: [6, 10] },
  hielo: { pesoSeleccion: 1, duracionAnios: [6, 10] }, ceniza: { pesoSeleccion: 1, duracionAnios: [6, 10] },
  sombras: { pesoSeleccion: 1, duracionAnios: [6, 10] }, descubrimientos: { pesoSeleccion: 1, duracionAnios: [6, 10] },
};
const casos = JSON.parse(await fs.readFile(new URL('../fixtures/tiempo-vectores.json', import.meta.url), 'utf8'));
for (const caso of casos) {
  if (caso.semilla && caso.numero) {
    const ids = ['calma', 'abundancia', 'hielo', 'ceniza', 'sombras', 'descubrimientos'];
    const actualId = ids[(caso.numero - 1) % ids.length];
    const seed = semillaDe(caso.semilla);
    const edad = elegirSiguienteEdad(seed, caso.numero, actualId, EDADES);
    const duracion = duracionDeEdad(seed, caso.numero, EDADES[edad]);
    if (edad !== caso.edad || duracion !== caso.duracion) throw new Error(`Paridad de edad fallida en ${caso.semilla}`);
    continue;
  }
  const actual = estacionEn(caso.segundos);
  for (const clave of ['id', 'indice', 'segundosEnEstacion', 'duracion', 'restante']) {
    if (actual[clave] !== caso[clave]) {
      throw new Error(`Paridad fallida en ${caso.segundos}: ${clave} era ${actual[clave]}, esperado ${caso[clave]}`);
    }
  }
  if (caso.recursosEsperados) {
    const factores = multiplicadoresDeEstacion(actual.id, estaciones);
    const actualizados = {};
    for (const recurso of Object.keys(caso.recursosEsperados)) {
      actualizados[recurso] = factores.general * (factores.recursos[recurso] ?? 1);
      if (Math.abs(actualizados[recurso] - caso.recursosEsperados[recurso]) > 0.0001) {
        throw new Error(`Paridad de recursos fallida en ${caso.segundos}: ${recurso} era ${actualizados[recurso]}, esperado ${caso.recursosEsperados[recurso]}`);
      }
    }
  }
}
for (let ano = 1; ano <= 10000; ano += 1) {
  const seed = semillaDe(`estadistica-calma-${ano}`);
  const tipo = elegirEventoInvierno(seed, ano, { bestias: 1, helada: 1, recaudador: 1 });
  if (!['bestias', 'helada', 'recaudador'].includes(tipo)) throw new Error(`Evento inválido en año ${ano}`);
}

const casosIA = JSON.parse(await fs.readFile(
  new URL('../backend/fixtures/ia-vectores.json', import.meta.url),
  'utf8'
));
// El mismo catálogo que usa el servidor (y backend/test-logic.js), no una copia escrita a mano.
const catalogoIA = {
  capacidadesBase: CAPACIDADES_BASE,
  objetivosIA: OBJETIVOS_IA,
  topeObjetivo: TOPE_OBJETIVO,
  arbol: ARBOL_INVESTIGACION,
  edades: EDADES_CATALOGO,
  estaciones: ESTACIONES_CATALOGO,
  tiposEdificio: TIPOS_EDIFICIO,
  rasgosAldeano: RASGOS_ALDEANO,
};
for (const [indiceCaso, caso] of casosIA.entries()) {
  const aldeanos = (caso.aldeanos || [{ trabajo: 'libre', rasgo: caso.rasgo || 'polivalente' }])
    .map((aldeano) => ({ modoTrabajo: 'automatico', ...aldeano }));
  const aldea = {
    recursos: { madera: 0, comida: 0, hierro: 0, pan: 0, ...(caso.recursos || {}) },
    edificios: caso.edificios || [],
    ciclo: { segundos: caso.segundos ?? 10, dia: caso.dia ?? 1 },
    edad: { id: caso.edad || 'calma' },
    eventoNocturno: { tipo: caso.evento || null },
    tecnologias: { defensa: caso.defensa || 0 },
    recuerdos: caso.recuerdos || [],
    pregon: caso.pregon,
    aldeanos,
  };
  const indice = caso.indice ?? 0;
  const resultado = decidirIA(aldea, aldeanos[indice], indice, catalogoIA);
  if (resultado.eleccion.trabajo !== caso.esperado.trabajo
    || resultado.eleccion.pensamiento !== caso.esperado.pensamiento) {
    throw new Error(`Paridad de IA fallida en vector ${indiceCaso + 1}: el front eligió ${resultado.eleccion.trabajo} («${resultado.eleccion.pensamiento}»)`);
  }
  // Además del vector, el front y el servidor deben dar exactamente lo mismo (puntajes y factores).
  if (JSON.stringify(resultado) !== JSON.stringify(decidirIABack(aldea, aldeanos[indice], indice, catalogoIA))) {
    throw new Error(`Paridad de IA fallida en vector ${indiceCaso + 1}: el front y el servidor deciden distinto`);
  }
  for (const opcion of resultado.opciones) {
    const suma = Object.values(opcion.factores).reduce((total, factor) => total + factor, 0);
    if (Math.abs(suma - opcion.puntaje) > 0.001) {
      throw new Error(`Suma de factores fallida en vector ${indiceCaso + 1}, oficio ${opcion.trabajo}`);
    }
  }
  if (caso.factorContextoEsperado) {
    const opcion = resultado.opciones.find((actual) => actual.trabajo === caso.factorContextoEsperado.trabajo);
    if (opcion.factores.contexto !== caso.factorContextoEsperado.valor) {
      throw new Error(`Factor contexto fallido en vector ${indiceCaso + 1}`);
    }
  }
}
console.log(`OK: paridad de tiempo, recursos y eventos para ${casos.length} vectores; IA para ${casosIA.length} vectores`);

const casosArbol = JSON.parse(await fs.readFile(
  new URL('../backend/fixtures/arbol-vectores.json', import.meta.url),
  'utf8'
));
for (const [indice, caso] of casosArbol.entries()) {
  const efectos = efectosActivosFront({ tecnologias: caso.tecnologias, investigaciones: caso.investigaciones }, ARBOL_INVESTIGACION);
  for (const [tipo, esperado] of Object.entries(caso.esperado)) {
    if (JSON.stringify(efectos[tipo]) !== JSON.stringify(esperado)) {
      throw new Error(`Efecto ${tipo} falló en vector de árbol ${indice + 1}`);
    }
  }
}
console.log(`OK: efectos del árbol para ${casosArbol.length} vectores`);

const nodoHerramientas = ARBOL_INVESTIGACION.find((nodo) => nodo.id === 'herramientas');
const nodoMetalurgia = ARBOL_INVESTIGACION.find((nodo) => nodo.id === 'metalurgia');
const nodoDefensa = ARBOL_INVESTIGACION.find((nodo) => nodo.id === 'defensa');
if (efectoDescripcion(nodoHerramientas, 2) !== '+20 % de producción'
  || efectoDescripcion(nodoMetalurgia, 1) !== 'Hierro ×1,5'
  || efectoDescripcion(nodoDefensa, 1) !== '−10 % de daño de eventos'
  || textoRequisito({ id: 'metalurgia', nivel: 1 }) !== 'Metalurgia nivel 1'
  || textoRequisito({ tipoId: 'centroInvestigacion', nivel: 2 }) !== 'Centro de Investigación nivel 2'
  || textoRequisito({ id: 'idInterno', nivel: 2 }).includes('idInterno')) {
  throw new Error('Las descripciones humanas de efectos o requisitos son incorrectas');
}
console.log('OK: efectos y requisitos se describen con texto humano, sin IDs');

for (const reliquias of [0, 1, 2, 10, 100]) {
  const estado = { legado: { reliquias } };
  const bonoBack = efectosActivosBack(estado, ARBOL_INVESTIGACION, RELIQUIAS_BACK).bonoReliquias;
  const bonoFront = efectosActivosFront(estado, ARBOL_INVESTIGACION, RELIQUIAS_FRONT).bonoReliquias;
  if (bonoBack !== bonoFront || bonoBack !== Math.min(0.30, reliquias * 0.03)) {
    throw new Error(`Bono de reliquias divergente con ${reliquias} reliquias`);
  }
}

const estadoReliquiasInicial = {
  _id: 'paridad-reliquias-160-anios',
  recursos: { madera: 0, comida: 0, oro: 0, trigo: 0, harina: 0, pan: 0, hierro: 0 },
  tasasGeneracion: { madera: 0, comida: 0, oro: 0, trigo: 0, harina: 0, pan: 0, hierro: 0 },
  multiplicadores: { generacion: 1 },
  tecnologias: {},
  investigaciones: {},
  legado: { reliquias: 0, reliquiasGastadas: 0 },
  ciclo: { segundos: 0, dia: 1 },
  eventoNocturno: { tipo: null, dia: 0 },
  edad: { id: 'calma', numero: 1, inicioAnio: 1, duracionAnios: 10 },
  cronica: [],
  aldeanos: [],
  edificios: [],
};
// Se compara solo la transición de edades: simularSegundo del servidor además aplica logros
// (uno regala una reliquia) y recorta la crónica a 50, así que no es comparable con esto.
const estadoReliquiasBack = structuredClone(estadoReliquiasInicial);
const estadoReliquiasFront = structuredClone(estadoReliquiasInicial);
for (let segundo = 0; segundo < 160 * 180; segundo += 1) {
  const siguienteBack = avanzarTiempoBack(estadoReliquiasBack.ciclo, 1);
  estadoReliquiasBack.ciclo = siguienteBack.ciclo;
  if (siguienteBack.eventos.cruzoAnio) avanzarEdadBack(estadoReliquiasBack, EDADES_CATALOGO);
  const siguiente = avanzarTiempo(estadoReliquiasFront.ciclo, 1);
  estadoReliquiasFront.ciclo = siguiente.ciclo;
  if (siguiente.eventos.cruzoAnio) avanzarEdad(estadoReliquiasFront, EDADES_CATALOGO);
}
const edadesFront = estadoReliquiasFront.cronica.filter((entrada) => entrada.tipo === 'edad').length;
const reliquiasFront = estadoReliquiasFront.cronica.filter((entrada) => entrada.tipo === 'reliquia').length;
if (JSON.stringify(estadoReliquiasBack) !== JSON.stringify(estadoReliquiasFront)
  || reliquiasFront !== edadesFront
  || estadoReliquiasFront.legado.reliquias !== reliquiasFront) {
  throw new Error('Las reliquias por transición de edad difieren entre front y back');
}
console.log(`OK: ${edadesFront} edades simuladas entregan ${reliquiasFront} reliquias en front y back; bono limitado a 30%`);

// Producción completa con edificios sanos y dañados: el servidor debe dar lo mismo que la app, segundo a segundo.
const { simularPasoActivo, recortarACapacidad } = await import('../src/game/simulation.js');
const { simularSegundo } = require('../backend/src/utils/gameSimulation.js');
const { ESCENARIOS } = require('../backend/src/utils/escenarios.js');
const { evaluarAldea } = require('../backend/src/utils/antiTrampas.js');
let catalogoServido;
require('../backend/src/controllers/catalogController.js').obtenerCatalogo({}, {
  json: (datos) => { catalogoServido = JSON.parse(JSON.stringify(datos)); },
});
const ANIOS_PRODUCCION = 10;
const INTEGRIDADES = [100, 85, 67, 33, 0];
for (const integridad of INTEGRIDADES) {
  let front = JSON.parse(JSON.stringify(ESCENARIOS['aldea-viva']('paridad')));
  front._id = `paridad-produccion-${integridad}`;
  front.edificios.forEach((edificio) => { edificio.integridad = integridad; });
  const back = structuredClone(front);
  for (let segundo = 1; segundo <= ANIOS_PRODUCCION * 180; segundo += 1) {
    front = simularPasoActivo(front, catalogoServido);
    simularSegundo(back);
    for (const campo of ['recursos', 'ciclo', 'edad', 'tecnologias']) {
      if (JSON.stringify(front[campo]) !== JSON.stringify(back[campo])) {
        throw new Error(`Paridad de ${campo} fallida en el segundo ${segundo} con integridad ${integridad} %: app ${JSON.stringify(front[campo])}, servidor ${JSON.stringify(back[campo])}`);
      }
    }
  }
}
console.log(`OK: ${ANIOS_PRODUCCION} años de producción idénticos en front y back con integridad ${INTEGRIDADES.join(', ')} %`);

// Con pregón también deben coincidir las decisiones, y una ausencia en el servidor con jugar ese mismo tiempo.
// Varias duraciones: tras 8 h los almacenes pueden estar llenos y dar lo mismo aunque la ausencia ignore el pregón.
const { aplicarProgresoInactivo } = require('../backend/src/utils/offlineProgress.js');
const decisiones = (aldea) => aldea.aldeanos.map(({ nombre, trabajo, pensamientoActual, decision }) => ({ nombre, trabajo, pensamientoActual, decision }));
const AUSENCIAS = [60, 600, 3600, 8 * 3600];
for (const pregon of ['lenador', 'agricultor', 'minero']) {
  const inicial = { ...JSON.parse(JSON.stringify(ESCENARIOS['aldea-viva']('paridad'))), _id: `paridad-pregon-${pregon}`, pregon };
  let front = inicial;
  for (let segundo = 1; segundo <= AUSENCIAS.at(-1); segundo += 1) {
    front = simularPasoActivo(front, catalogoServido);
    if (!AUSENCIAS.includes(segundo)) continue;
    const back = { ...structuredClone(inicial), ultimoGuardado: new Date(Date.now() - segundo * 1000) };
    aplicarProgresoInactivo(back);
    for (const [campo, app, servidor] of [
      ['recursos', front.recursos, back.recursos], ['ciclo', front.ciclo, back.ciclo], ['decisiones', decisiones(front), decisiones(back)],
    ]) {
      if (JSON.stringify(app) !== JSON.stringify(servidor)) throw new Error(`Paridad de ${campo} fallida tras ${segundo} s con pregón de ${pregon}: app ${JSON.stringify(app)}, servidor ${JSON.stringify(servidor)}`);
    }
  }
}
console.log('OK: ausencias de 1 min a 8 h con pregón (leña, cosecha y mina) idénticas en front y back');

// Un incendio daña el granero lleno: sin recortar los recursos, el servidor rechaza el guardado.
const conGraneroLleno = {
  recursos: { madera: 10, comida: 740 },
  edificios: [{ tipoId: 'granero', nivel: 1, integridad: 72 }],
  ciclo: { segundos: 130, dia: 2 },
};
const recortada = recortarACapacidad(conGraneroLleno, catalogoServido);
if (!evaluarAldea(conGraneroLleno, conGraneroLleno).rechazo
  || evaluarAldea(recortada, conGraneroLleno).rechazo
  || recortada.recursos.madera !== 10 || recortada.recursos.comida !== 610) {
  throw new Error(`El recorte a la capacidad de la aldea dañada falló: ${JSON.stringify(recortada.recursos)}`);
}
console.log('OK: tras dañar un granero lleno, la aldea recortada pasa la validación del servidor');
