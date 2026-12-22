// Qué sprite de src/data/escena.js representa a cada aldeano. Lógica pura y determinista: sale del
// linajeId (nunca Math.random), así una persona se ve igual en cada visita y toda su vida adulta.
import { etapaVida } from './cicloVida.js';
import { aleatorio, semillaDe } from './tiempo.js';

const ADULTOS = 10;
const ANCIANOS = 2;
const NINOS = 3;
// La persona 08 lleva sombrero de campo: es ropa de trabajo. Sin ese oficio usa la 05, del mismo tono de piel.
const CON_SOMBRERO = 8;
const SIN_SOMBRERO = 5;

export function spritePersona(aldeano) {
  const azar = aleatorio(semillaDe(String(aldeano.linajeId || aldeano.id || aldeano.nombre)), 'sprite');
  const elegir = (cantidad) => 1 + Math.floor(azar * cantidad);
  const etapa = etapaVida(aldeano);
  if (etapa === 'nino') return `nino_0${elegir(NINOS)}`;
  if (etapa === 'anciano') return `anciano_0${elegir(ANCIANOS)}`;
  const numero = elegir(ADULTOS);
  const visible = numero === CON_SOMBRERO && aldeano.trabajo !== 'agricultor' ? SIN_SOMBRERO : numero;
  return `persona_${String(visible).padStart(2, '0')}`;
}

const OFICIOS_CON_HERRAMIENTA = ['lenador', 'agricultor', 'minero', 'guardia'];
export function spriteHerramienta(aldeano) {
  if (etapaVida(aldeano) === 'nino') return null;
  if (aldeano.estado === 'construyendo' || aldeano.estado === 'yendo_a_construir') return 'herramienta_construccion';
  return OFICIOS_CON_HERRAMIENTA.includes(aldeano.trabajo) ? `herramienta_${aldeano.trabajo}` : null;
}
