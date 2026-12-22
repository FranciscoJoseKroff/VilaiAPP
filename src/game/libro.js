// Libro de la aldea: páginas permanentes que se descubren jugando. Los textos vienen del catálogo del
// servidor; aquí vive cuándo se anota cada una. No da recursos, así que el servidor no lo calcula.
import { NIVELES_OFICIO, NOMBRES_OFICIO } from './cicloVida.js';
import { semillaAldea } from './relatos.js';
import { elegirSiguienteEdad } from './tiempo.js';

const ANIOS_MAESTRO = NIVELES_OFICIO.at(-1).anios;

const enCronica = (aldea, expresion) => (aldea.cronica || []).some((entrada) => expresion.test(String(entrada.texto || '')));
const personas = (aldea) => [...(aldea.aldeanos || []), ...(aldea.difuntos || [])];
const edificio = (aldea, tipoId) => (aldea.edificios || []).find((item) => item.tipoId === tipoId);
const tienePadres = (persona) => (persona.padres || []).length > 0;

// Las edades salen de la semilla, así que se vuelven a calcular en vez de guardar un historial:
// una partida antigua recupera exactamente las que vivió.
export function edadesVividas(aldea, edades) {
  const semilla = semillaAldea(aldea);
  const vividas = new Set(['calma', aldea.edad?.id]);
  let anterior = 'calma';
  for (let numero = 2; numero <= Number(aldea.edad?.numero || 1); numero += 1) {
    anterior = elegirSiguienteEdad(semilla, numero, anterior, edades);
    vividas.add(anterior);
  }
  // Una partida importada o un escenario viene de otra semilla: si no llega a la edad actual, no se inventan edades.
  return anterior === aldea.edad?.id ? vividas : new Set(['calma', aldea.edad?.id]);
}

const edad = (id) => (aldea, catalogo) => edadesVividas(aldea, catalogo.edades || {}).has(id);
const cronica = (expresion) => (aldea) => enCronica(aldea, expresion);
// La crónica cubre al maestro que murió antes de que la app lo viera vivo (por ejemplo, durante una ausencia).
const maestro = (oficio) => (aldea) => (
  (aldea.aldeanos || []).some((aldeano) => Number(aldeano.experiencia?.[oficio] || 0) >= ANIOS_MAESTRO)
  || enCronica(aldea, new RegExp(`llegó a maestro como ${NOMBRES_OFICIO[oficio]}`))
);

// Los textos de la crónica los escriben GameContext.js y cicloVida.js; libro.test.js falla si cambian.
const CONDICIONES = {
  'edad-calma': edad('calma'),
  'edad-abundancia': edad('abundancia'),
  'edad-hielo': edad('hielo'),
  'edad-ceniza': edad('ceniza'),
  'edad-sombras': edad('sombras'),
  'edad-descubrimientos': edad('descubrimientos'),
  'invierno-bestias': cronica(/^Bestias en el lindero: .*defendi/),
  'invierno-helada': cronica(/^Helada invernal: .*defendi/),
  'invierno-recaudador': cronica(/^Recaudador del camino: .*defendi/),
  'invierno-incendio': cronica(/^Incendio: .*defendi/),
  'oficio-lenador': maestro('lenador'),
  'oficio-agricultor': maestro('agricultor'),
  'oficio-minero': maestro('minero'),
  'oficio-guardia': maestro('guardia'),
  'gente-nacimiento': (aldea) => personas(aldea).some(tienePadres),
  'gente-nietos': (aldea) => {
    const nacidos = personas(aldea).filter(tienePadres);
    const ids = new Set(nacidos.map((persona) => persona.linajeId));
    return nacidos.some((persona) => persona.padres.some((id) => ids.has(id)));
  },
  'gente-anciana': (aldea) => personas(aldea).some((persona) => Number(persona.edadAnios) >= 75),
  'gente-despedida': (aldea) => Number(aldea.legado?.generaciones || 0) >= 1,
  'obra-pan': (aldea) => ['granja', 'molino', 'horno'].every((tipoId) => edificio(aldea, tipoId)),
  'obra-saber': (aldea) => Number(edificio(aldea, 'biblioteca')?.nivel || 0) >= 5,
  'obra-estrellas': (aldea) => Boolean(edificio(aldea, 'observatorio')),
  'obra-completa': (aldea, catalogo) => {
    const tipos = Object.keys(catalogo.tiposEdificio || {});
    return tipos.length > 0 && tipos.every((tipoId) => edificio(aldea, tipoId));
  },
};

// Anota las páginas recién descubiertas. Sin novedades devuelve la misma aldea, para no redibujar de más.
export function anotarLibro(aldea, catalogo) {
  if (!aldea || !catalogo?.libro?.length) return aldea;
  const libro = aldea.libro || [];
  const anotadas = new Set(libro.map((pagina) => pagina.id));
  const anio = Number(aldea.ciclo?.dia || 1);
  const nuevas = catalogo.libro
    .filter(({ id }) => !anotadas.has(id) && CONDICIONES[id]?.(aldea, catalogo))
    .map(({ id }) => ({ id, anio }));
  return nuevas.length ? { ...aldea, libro: [...libro, ...nuevas] } : aldea;
}

const TITULOS = [
  { desde: 0, nombre: 'Caserío' },
  { desde: 4, nombre: 'Aldea joven' },
  { desde: 9, nombre: 'Aldea con historia' },
  { desde: 14, nombre: 'Aldea de renombre' },
  { desde: 18, nombre: 'Aldea memorable' },
  { desde: 22, nombre: 'Aldea de leyenda' },
];

// Título según las páginas. Se calcula al mostrarlo; `siguiente` es null en el último.
export function tituloAldea(paginas) {
  const indice = TITULOS.filter((titulo) => paginas >= titulo.desde).length - 1;
  return { nombre: TITULOS[indice].nombre, siguiente: TITULOS[indice + 1] || null };
}

// `vistas`: undefined = aún no se sabe (no se avisa nada); null = nunca abrió el libro.
export function resumenLibro(aldea, catalogo, vistas) {
  const ids = new Set((aldea?.libro || []).map((pagina) => pagina.id));
  const paginas = catalogo?.libro || [];
  const anotadas = paginas.filter((pagina) => ids.has(pagina.id)).map((pagina) => pagina.id);
  return {
    total: paginas.length,
    anotadas,
    nuevas: vistas === undefined ? 0 : anotadas.filter((id) => !vistas?.includes(id)).length,
  };
}

// Páginas que ya se vieron en este dispositivo, por aldea. El almacén (AsyncStorage) llega por parámetro
// para poder probarlo en Node. Si la lectura falla no se escribe: se perdería lo que había guardado.
export function crearLibroVisto(almacen) {
  const vistas = new Map();
  const cargas = new Map();
  const oyentes = new Set();
  const clave = (aldeaId) => `vilai_libro_visto:${aldeaId}`;
  const fijar = (aldeaId, valor) => {
    vistas.set(aldeaId, valor);
    oyentes.forEach((oyente) => oyente());
  };

  function cargar(aldeaId) {
    if (!aldeaId) return Promise.resolve(undefined);
    if (vistas.has(aldeaId)) return Promise.resolve(vistas.get(aldeaId));
    if (!cargas.has(aldeaId)) {
      cargas.set(aldeaId, almacen.getItem(clave(aldeaId)).then((texto) => {
        let guardadas = null;
        try {
          const leido = JSON.parse(texto);
          if (Array.isArray(leido)) guardadas = leido;
        } catch {
          // Contenido dañado: cuenta como libro sin abrir.
        }
        fijar(aldeaId, guardadas);
        return guardadas;
      }).catch(() => undefined).finally(() => cargas.delete(aldeaId)));
    }
    return cargas.get(aldeaId);
  }

  async function marcar(aldeaId, ids) {
    if (await cargar(aldeaId) === undefined) return;
    const previas = vistas.get(aldeaId);
    const unidas = [...new Set([...(previas || []), ...ids])];
    if (previas && unidas.length === previas.length) return;
    fijar(aldeaId, unidas);
    await almacen.setItem(clave(aldeaId), JSON.stringify(unidas)).catch(() => {});
  }

  return {
    cargar,
    marcar,
    leer: (aldeaId) => vistas.get(aldeaId),
    suscribir: (oyente) => {
      oyentes.add(oyente);
      return () => oyentes.delete(oyente);
    },
  };
}
