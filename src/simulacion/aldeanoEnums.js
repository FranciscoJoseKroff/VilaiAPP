export const ESTADOS_ALDEANO = [
  'buscando_arbol',
  'talando',
  'cultivando',
  'minando',
  'vigilando',
  'descansando',
  'yendo_a_construir',
  'construyendo',
];

export const TRABAJOS_ALDEANO = [
  'libre',
  'lenador',
  'agricultor',
  'minero',
  'guardia',
];

export const RASGOS_ALDEANO = [
  'polivalente',
  'maderero',
  'hortelano',
  'minero',
  'guardian',
];

// Carácter (`aldeano.rasgos`): ids del catálogo de src/game/caracter.js.
import { IDS_CARACTER } from '../game/caracter.js';

export const CARACTERES_ALDEANO = IDS_CARACTER;

export const TIPOS_EDIFICIO = [
  'aserradero',
  'granja',
  'casa',
  'centroInvestigacion',
  'granero',
  'almacen',
  'molino',
  'horno',
  'mina',
  'observatorio',
  'taberna',
  'biblioteca',
  'torreVigilancia',
];

export const TIPOS_EVENTO = ['bestias', 'helada', 'recaudador', 'incendio'];

export function prepararAldeanoParaGuardar(aldeano) {
  const trabajoVisualProfesiones = {
    lenador: 'lenador',
    granjero: 'agricultor',
    agricultor: 'agricultor',
    minero: 'minero',
    guardia: 'guardia',
    sin_oficio: 'libre',
    libre: 'libre',
  };
  const trabajo = trabajoVisualProfesiones[aldeano.trabajo]
    || trabajoVisualProfesiones[aldeano.profesion]
    || 'libre';

  return {
    ...aldeano,
    estado: ESTADOS_ALDEANO.includes(aldeano.estado) ? aldeano.estado : 'buscando_arbol',
    trabajo: TRABAJOS_ALDEANO.includes(trabajo) ? trabajo : 'libre',
    rasgo: RASGOS_ALDEANO.includes(aldeano.rasgo) ? aldeano.rasgo : 'polivalente',
    // Red de seguridad: solo ids de carácter válidos (el servidor completa lo que falte).
    rasgos: Array.isArray(aldeano.rasgos) ? aldeano.rasgos.filter((id) => CARACTERES_ALDEANO.includes(id)).slice(0, 2) : [],
  };
}

export function prepararAldeaParaGuardar(aldea) {
  return {
    ...aldea,
    aldeanos: (aldea.aldeanos || []).map(prepararAldeanoParaGuardar),
  };
}
