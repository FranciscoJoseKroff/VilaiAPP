// Pronóstico de la ausencia: cuándo se llena el primer recurso y cuándo llega el evento del año,
// para programar notificaciones locales al salir de la app. Lógica pura, probada con node --test.
import { avanzarCicloActivo, calcularCapacidadesAldea, simularProduccionActiva } from './simulation.js';

// El servidor calcula como máximo 8 h de progreso offline; después la aldea ya no cambia.
export const TOPE_AUSENCIA_SEGUNDOS = 8 * 3600;

// shortcut: supone que los aldeanos mantienen su oficio y no simula nacimientos ni muertes
// (el servidor sí), así que la hora del almacén lleno es aproximada; el evento sí es exacto.
export function pronosticarAusencia(aldea, catalogo, tope = TOPE_AUSENCIA_SEGUNDOS) {
  const capacidades = calcularCapacidadesAldea(aldea, catalogo);
  // Un recurso que ya está lleno al salir no genera aviso: no "se llenó" durante la ausencia.
  const pendientes = Object.keys(capacidades)
    .filter((recurso) => Number(aldea.recursos?.[recurso] || 0) < capacidades[recurso] - 0.5);
  // Mientras hay un evento sin resolver no se genera otro.
  const buscarEvento = !aldea.eventoNocturno?.tipo;
  let estado = aldea;
  let lleno = null;
  let evento = null;

  for (let segundo = 1; segundo <= tope; segundo += 1) {
    const { cruzoAnio, ...cambios } = avanzarCicloActivo(estado, catalogo);
    void cruzoAnio;
    estado = { ...estado, ...cambios };
    estado = { ...estado, recursos: simularProduccionActiva(estado, catalogo) };
    if (buscarEvento && !evento && estado.eventoNocturno?.tipo) {
      evento = { tipo: estado.eventoNocturno.tipo, anio: estado.eventoNocturno.dia, segundos: segundo };
    }
    if (!lleno) {
      const recurso = pendientes.find((id) => Number(estado.recursos?.[id] || 0) >= capacidades[id] - 0.5);
      if (recurso) lleno = { recurso, segundos: segundo };
    }
    if (lleno && (evento || !buscarEvento)) break;
  }
  return { lleno, evento, topeSegundos: tope };
}

const TITULOS_EVENTO = {
  helada: 'Llega una helada',
  bestias: 'Bestias en el lindero',
  recaudador: 'Llega el recaudador',
  incendio: '¡Incendio en la aldea!',
};

// Convierte el pronóstico en, como máximo, 3 avisos ordenados por hora.
export function avisosDeAusencia({ lleno, evento, topeSegundos }) {
  const avisos = [];
  if (lleno) {
    avisos.push({
      id: 'lleno',
      segundos: lleno.segundos,
      titulo: 'Tu almacén se llenó',
      cuerpo: `Ya no cabe más ${lleno.recurso}: la producción se detuvo.`,
    });
  }
  if (evento) {
    avisos.push({
      id: 'evento',
      segundos: evento.segundos,
      titulo: TITULOS_EVENTO[evento.tipo] || 'Un evento llega a la aldea',
      cuerpo: 'Vuelve a la aldea para decidir qué hacer.',
    });
  }
  avisos.push({
    id: 'tope',
    segundos: topeSegundos,
    titulo: 'Tu aldea dejó de avanzar',
    cuerpo: 'Pasaron 8 horas: vuelve para que siga creciendo.',
  });
  return avisos.sort((a, b) => a.segundos - b.segundos);
}
