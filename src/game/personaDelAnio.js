// «Hoy en la aldea»: cada año presenta a una persona con algo que contar de ella. Es lógica pura: no guarda nada
// y no usa azar (la misma aldea en el mismo año da siempre la misma persona y el mismo texto).
import { CARACTERES } from './caracter.js';
import { NOMBRES_OFICIO, experienciaEn, nivelOficio } from './cicloVida.js';
import { familiaDe, personasDelLinaje } from './linaje.js';
import { semillaDe } from './tiempo.js';

export const MINIMO_PERSONAS = 3;
const OFICIAL = 1;
const EXPERTO = 3;
const OFICIOS = Object.keys(NOMBRES_OFICIO);
const SABE = { lenador: 'cortar leña', agricultor: 'trabajar el campo', minero: 'bajar a la mina', guardia: 'hacer guardia' };
const PRACTICA = { lenador: 'cortar leña', agricultor: 'el campo', minero: 'la mina', guardia: 'la guardia' };

const nombreCaracter = (id) => CARACTERES[id].nombre.toLowerCase();
const caracterDe = (persona) => (persona.rasgos || []).filter((id) => CARACTERES[id]);

// Cada motivo recibe a la persona y los datos de la aldea, y devuelve su texto (o nada si no corresponde).
// Novedades: ocurrieron este año. Si alguien tiene una, los estados no se miran.
const NOVEDADES = {
  maestro: ({ nombre }, { cronica }) => (
    // Depende del texto que escribe avanzarAnioVida (cicloVida.js); la prueba avisa si cambia.
    cronica.some((entrada) => entrada.tipo === 'oficio' && entrada.texto.startsWith(`${nombre} llegó a maestro`))
      && 'Este año alcanzó el grado de Maestro.'
  ),
  primerHijo: (_, { hijos, idNacimiento }) => (
    hijos.length === 1 && hijos[0].linajeId === idNacimiento && `Este año nació ${hijos[0].nombre}, su primer bebé.`
  ),
  luto: ({ dueloAniosRestantes, familiaId }, { fallecidos }) => {
    const familiar = dueloAniosRestantes > 0 && fallecidos.find((difunto) => difunto.familiaId === familiaId);
    return familiar && `De luto por ${familiar.nombre}, de su familia.`;
  },
  nacio: ({ linajeId }, { idNacimiento }) => linajeId === idNacimiento && 'Nació este año. La aldea le da la bienvenida.',
  primerOficio: ({ edadAnios }) => edadAnios === 6 && 'Cumplió 6 años. Ya puede elegir su primer oficio.',
};

// Estados: siguen siendo ciertos otros años.
const ESTADOS = {
  unico: (persona, { vivos }) => {
    const conPractica = (oficio) => vivos.filter((otro) => nivelOficio(experienciaEn(otro, oficio)) >= OFICIAL);
    const oficio = OFICIOS.find((id) => conPractica(id).length === 1 && conPractica(id)[0] === persona);
    return oficio && `Nadie más tiene práctica para ${SABE[oficio]}.`;
  },
  hijos: (_, { hijos }) => {
    const vivos = hijos.filter((hijo) => hijo.vivo).length;
    return vivos >= 2 && `Tiene ${vivos} hijos en la aldea.`;
  },
  herencia: (persona, { padres }) => {
    for (const padre of padres) {
      const heredado = caracterDe(padre).find((id) => caracterDe(persona).includes(id));
      if (heredado) return `Heredó de ${padre.nombre} su carácter: ${nombreCaracter(heredado)}.`;
    }
    return null;
  },
  veterano: (persona) => {
    const anios = Math.max(...OFICIOS.map((oficio) => experienciaEn(persona, oficio)));
    const mejor = OFICIOS.find((oficio) => experienciaEn(persona, oficio) === anios);
    return nivelOficio(anios) >= EXPERTO && `Suma ${anios} años de práctica en ${PRACTICA[mejor]}.`;
  },
  cumple: ({ edadAnios }) => edadAnios >= 20 && edadAnios % 10 === 0 && `Este año cumple ${edadAnios}.`,
  mayor: ({ edadAnios }, { vivos }) => (
    vivos.every((otro) => otro.edadAnios <= edadAnios) && `Tiene ${edadAnios} años. Nadie en la aldea tiene más.`
  ),
  caracter: (persona, { vivos }) => {
    const unico = caracterDe(persona).find((id) => vivos.filter((otro) => caracterDe(otro).includes(id)).length === 1);
    return unico && `Carácter único en la aldea: ${nombreCaracter(unico)}.`;
  },
};
// Casi todos los adultos los cumplen: solo se usan si la persona no tiene otro.
const COMUNES = ['veterano', 'caracter'];

// Devuelve { persona, motivo, texto }, o null si hay menos de 3 personas o nadie tiene un motivo.
export function personaDelAnio(aldea) {
  const personas = personasDelLinaje(aldea);
  const vivos = personas.filter((persona) => persona.vivo);
  if (vivos.length < MINIMO_PERSONAS) return null;
  const anio = Number(aldea.ciclo?.dia || 1);
  const datos = {
    vivos,
    fallecidos: personas.filter((persona) => !persona.vivo && persona.fallecioAnio === anio),
    cronica: (aldea.cronica || []).filter((entrada) => Number(entrada.anio) === anio),
    idNacimiento: `nacimiento-${anio}`,
  };
  const conMotivo = (motivos) => vivos.map((persona) => {
    const datosPersona = { ...datos, ...familiaDe(aldea, persona) };
    const suyos = Object.keys(motivos)
      .map((motivo) => ({ motivo, texto: motivos[motivo](persona, datosPersona) }))
      .filter(({ texto }) => texto);
    return { persona, suyos };
  }).filter(({ suyos }) => suyos.length);

  const conNovedad = conMotivo(NOVEDADES);
  const candidatas = conNovedad.length ? conNovedad : conMotivo(ESTADOS);
  if (!candidatas.length) return null;
  // Se turnan en un orden fijo (el de su semilla): así casi nunca sale la misma persona dos años seguidos.
  const orden = ({ persona }) => semillaDe(`hoy:${persona.linajeId}`);
  candidatas.sort((a, b) => orden(a) - orden(b));
  const { persona, suyos } = candidatas[anio % candidatas.length];
  const pocoComunes = suyos.filter(({ motivo }) => !COMUNES.includes(motivo));
  const opciones = pocoComunes.length ? pocoComunes : suyos;
  return { persona, ...opciones[semillaDe(`hoy:${anio}:${persona.linajeId}`) % opciones.length] };
}
