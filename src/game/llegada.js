// Quien llega a la aldea por la comida, con la app abierta (useAldea.js). Es lógica pura, sin interfaz.
import { nombreLibre, nombresOcupados } from './cicloVida.js';
import { aleatorio, semillaDe } from './tiempo.js';

export function crearLlegada(aldea, rasgos = ['polivalente']) {
  const semilla = semillaDe(String(aldea._id ?? aldea.id ?? 'aldea'));
  const anio = Number(aldea.ciclo?.dia || 1);
  const posicion = aldea.aldeanos.length;
  return {
    // Con el año, dos llegadas nunca comparten id: solo se muere al cambiar de año, así que dentro de un año la
    // posición no se repite. Antes era `nombre:posición` y alguien nuevo podía recibir el id de un difunto.
    linajeId: `llegada-${anio}-${posicion}`,
    // Sin repetir el nombre de alguien vivo ni de quien murió hace poco: parecerían la misma persona.
    nombre: nombreLibre(aleatorio(semilla, `nombre:${anio}:${posicion}`), nombresOcupados(aldea, anio)),
    x: 400,
    y: 300,
    trabajo: 'libre',
    modoTrabajo: 'automatico',
    rasgo: rasgos[Math.floor(aleatorio(semilla, `rasgo:${anio}:${posicion}`) * rasgos.length)],
    estado: 'buscando_arbol',
    pensamientoActual: '¡Recién llegado!',
    objetivoEdificioId: null,
  };
}
