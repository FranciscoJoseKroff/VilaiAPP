// Relatos con gramática (skill procedural-gen): plantillas que se combinan para que la crónica y la
// biografía no se lean siempre igual. Sin LLM y deterministas: la misma entrada se lee siempre igual.
//
// La crónica GUARDA el texto simple («Llegó Ana») y la gramática solo lo adorna al MOSTRARLO: la
// biografía busca esos textos exactos y el servidor los escribe igual, así que no se tocan.
import { aleatorio, semillaDe } from './tiempo.js';
import { lugaresDeAldea, nombreDeAldea } from './nombres.js';

// Expande «#regla#» eligiendo una opción de reglas[regla] con el azar determinista. Profundidad acotada.
export function expandir(plantilla, reglas, azar, profundidad = 0) {
  if (profundidad > 6) return plantilla;
  let paso = 0;
  return plantilla.replace(/#(\w+)#/g, (todo, regla) => {
    const opciones = reglas[regla];
    if (opciones == null) return todo;
    if (!Array.isArray(opciones)) return String(opciones);
    paso += 1;
    const elegida = opciones[Math.floor(azar(`${profundidad}:${regla}:${paso}`) * opciones.length)];
    return expandir(elegida, reglas, azar, profundidad + 1);
  });
}

// Contracciones del castellano: «de el bosque» → «del bosque», «a el» → «al».
const contraer = (texto) => texto.replace(/\bde el\b/g, 'del').replace(/\ba el\b/g, 'al');
const minuscula = (texto) => texto.charAt(0).toLowerCase() + texto.slice(1);
const sinPunto = (texto) => texto.replace(/\.$/, '');

export function semillaAldea(aldea) {
  return semillaDe(String(aldea?._id ?? aldea?.id ?? 'aldea'));
}

function reglasDeAldea(semilla) {
  const lugares = lugaresDeAldea(semilla);
  return { aldea: nombreDeAldea(semilla), laguna: lugares.estanque, bosque: lugares.bosque };
}

// Por tipo de entrada: plantillas de la frase completa y sus reglas. #hecho# es el texto guardado.
const CRONICA = {
  construccion: {
    plantillas: ['#apertura#, #hecho#.#remate#'],
    apertura: ['Entre martillazos', 'Con madera recién cortada', 'Tras días de trabajo', 'Ante la mirada de todo #aldea#'],
    remate: ['', '', ' Los vecinos lo celebraron junto a #laguna#.', ' Desde entonces, #aldea# se ve más grande.', ' Los niños jugaron toda la tarde entre los andamios.'],
  },
  aldeano: {
    // Solo las llegadas («Llegó Ana»); otras entradas de este tipo se muestran tal cual.
    aplica: (texto) => /^Llegó /.test(texto),
    plantillas: ['#apertura#, #hecho#.#remate#'],
    apertura: ['Desde #bosque#', 'Por el camino del sur', 'Una mañana de niebla', 'Con un saco al hombro'],
    remate: ['', ' Le ofrecieron pan y un techo.', ' Nadie sabía de dónde venía.', ' Pronto aprendió los nombres de todos.'],
  },
  nacimiento: {
    plantillas: ['#apertura#, #hecho#.#remate#'],
    apertura: ['Al amanecer', 'En una noche tranquila', 'Con la primera luz', 'Mientras #aldea# dormía'],
    remate: ['', ' Hubo pan dulce para todos.', ' Su llanto se oyó hasta #laguna#.'],
  },
  fallecimiento: {
    mayuscula: true,
    plantillas: ['#hecho#. #remate#'],
    remate: ['Su despedida fue junto a #laguna#.', '#aldea# guardó un día de luto.', 'Su nombre quedó en la memoria de #aldea#.', 'Esa noche la taberna quedó en silencio.'],
  },
  etapa_vida: {
    mayuscula: true,
    plantillas: ['#hecho#.#remate#'],
    remate: ['', '', ' El tiempo pasa rápido en #aldea#.', ' Lo celebraron con una cena sencilla.'],
  },
  oficio: {
    mayuscula: true,
    plantillas: ['#hecho#.#remate#'],
    remate: ['', ' Sus vecinos ya le piden consejo.', ' Lo aprendió a fuerza de años.', ' En #aldea# nadie lo hace mejor.'],
  },
  evento: {
    mayuscula: true,
    plantillas: ['#apertura#. #hecho#.'],
    apertura: ['Fue un invierno duro', 'El frío llegó temprano', 'Aquel invierno no se olvidó', 'La nieve cubrió #bosque#'],
  },
  edad: {
    plantillas: ['#apertura#, #hecho#.'],
    apertura: ['Según los ancianos', 'Como anunciaban las estrellas', 'Sin que nadie lo esperara', 'Al despertar #aldea#'],
  },
  reliquia: {
    plantillas: ['#apertura#, #hecho#.#remate#'],
    apertura: ['Cavando cerca de #laguna#', 'Más allá de #bosque#', 'Un día de lluvia'],
    remate: ['', ' Brillaba como si la esperara.', ' Los sabios aún discuten de dónde vino.'],
  },
  investigacion: {
    plantillas: ['#apertura#, #hecho#.'],
    apertura: ['Tras largas noches de estudio', 'Con paciencia y tinta', 'Gracias a los sabios de #aldea#'],
  },
};

// Texto adornado de una entrada de la crónica. Los tipos sin gramática (logros, demostración) quedan igual.
export function relatoDeEntrada(entrada, semilla) {
  const texto = String(entrada?.texto ?? '');
  const regla = CRONICA[entrada?.tipo];
  if (!texto || !regla || (regla.aplica && !regla.aplica(texto))) return texto;
  const hecho = regla.mayuscula ? sinPunto(texto) : minuscula(sinPunto(texto));
  // La clave es el contenido, no la posición: la crónica se recorta a 50 entradas y los índices cambian.
  const clave = `cronica:${entrada.anio}:${entrada.tipo}:${texto}`;
  const reglas = { ...reglasDeAldea(semilla), ...regla, hecho };
  return contraer(expandir('#plantillas#', reglas, (sub) => aleatorio(semilla, `${clave}:${sub}`)));
}

const OFICIO = {
  lenador: ['corta leña cerca de #bosque#', 'sabe qué árbol caerá antes de tocarlo', 'huele siempre a resina'],
  agricultor: ['conoce cada surco de los campos de #aldea#', 'les habla a las semillas cuando nadie mira', 'predice la lluvia mirando las nubes'],
  minero: ['vuelve de la mina con las manos negras y una canción', 'guarda una piedra brillante en el bolsillo', 'no le teme a la oscuridad'],
  guardia: ['vigila el camino desde antes del alba', 'conoce cada sendero de #bosque#', 'duerme con una mano en la lanza'],
  libre: ['pasa las tardes junto a #laguna#', 'ayuda a quien se lo pida', 'todavía busca su lugar en #aldea#'],
  nino: ['corre detrás de las gallinas', 'colecciona piedras de #laguna#', 'quiere ser guardia cuando crezca'],
};
const CARACTER = {
  trabajador: [', y nunca se queja del cansancio'],
  perezoso: [', aunque a menudo duerme a la sombra'],
  valiente: [', y no le teme a las bestias del invierno'],
  sociable: [', y siempre tiene algo que contar'],
  gloton: [', y nunca dice que no a un pan'],
  inquieto: [', y no se queda quieto ni un momento'],
};

// Retrato breve de un aldeano para cerrar su biografía («Cuentan en Valdomar que…»).
export function retratoDe(aldea, aldeano, esNino = false) {
  if (!aldeano) return '';
  const semilla = semillaAldea(aldea);
  const oficio = esNino ? 'nino' : (OFICIO[aldeano.trabajo] ? aldeano.trabajo : 'libre');
  const rasgo = (aldeano.rasgos || []).find((id) => CARACTER[id]);
  const reglas = {
    ...reglasDeAldea(semilla),
    dicen: ['Dicen', 'Cuentan en #aldea#', 'En la taberna se comenta', 'Los vecinos aseguran'],
    oficio: OFICIO[oficio],
    caracter: rasgo ? CARACTER[rasgo] : [''],
  };
  const clave = `retrato:${aldeano.linajeId ?? aldeano._id ?? aldeano.id ?? aldeano.nombre}`;
  return contraer(expandir('#dicen# que #oficio##caracter#.', reglas, (sub) => aleatorio(semilla, `${clave}:${sub}`)));
}
