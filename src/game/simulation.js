import { estacionEn, avanzarTiempo, multiplicadoresDeEstacion, avanzarEdad, semillaDe, elegirEventoInvierno } from './tiempo.js';
import { capacidadDeNivel, decidir } from './cerebro.js';
import { efectosActivos, RELIQUIAS } from './investigacion.js';
import { registrarAnio } from './estadisticas.js';
import { aplicarLogros } from './logros.js';
import { incrementarContador } from './estadisticas.js';
import { calcularEfectosEdificios } from './buildingEffects.js';
import {
  asegurarAldeaVida,
  avanzarAnioVida,
  multiplicadorProduccion,
  bonoExperiencia,
} from './cicloVida.js';

export function puedePagar(recursos, costo) {
  return Object.entries(costo).every(([recurso, cantidad]) => (recursos[recurso] || 0) >= cantidad);
}

export function redondearADecima(valor) {
  return Math.round((valor + Number.EPSILON * Math.abs(valor)) * 10) / 10;
}

// Milésimas y no décimas: por segundo se gana tan poco que redondear a 0,1 borraba las mejoras pequeñas.
function redondearRecurso(valor) {
  return Math.round((valor + Number.EPSILON * Math.abs(valor)) * 1000) / 1000;
}

export function calcularCapacidadesAldea(aldea, catalogo) {
  const capacidades = {
    madera: 250, comida: 250, oro: 100, trigo: 100, harina: 100, pan: 100, hierro: 100,
    ...(catalogo.capacidadesBase || {}),
  };
  const efectos = efectosActivos(aldea, catalogo.arbol || [], catalogo.reliquias || RELIQUIAS);
  for (const recurso of Object.keys(capacidades)) {
    const plana = (efectos.capacidadPlana['*'] || 0) + (efectos.capacidadPlana[recurso] || 0);
    const porcentaje = (efectos.capacidadPct['*'] || 0) + (efectos.capacidadPct[recurso] || 0);
    capacidades[recurso] = (capacidades[recurso] + plana) * (1 + porcentaje);
  }
  for (const edificio of aldea.edificios || []) {
    const info = catalogo.tiposEdificio[edificio.tipoId] || {};
    const eficiencia = Math.max(0, Math.min(1, (edificio.integridad ?? 100) / 100));
    for (const [recurso, capacidadPorNivel] of Object.entries(info.efectoCapacidad || {})) {
      capacidades[recurso] = (capacidades[recurso] || 0) + capacidadDeNivel(info, capacidadPorNivel, edificio.nivel) * eficiencia;
    }
  }
  return capacidades;
}

// Toda acción que baje la capacidad (hoy, el daño a un granero o almacén) pasa por aquí antes de guardar:
// el servidor rechaza una aldea con más recursos de los que le caben.
export function recortarACapacidad(aldea, catalogo) {
  const capacidades = calcularCapacidadesAldea(aldea, catalogo);
  const recursos = Object.fromEntries(Object.entries(aldea.recursos || {}).map(([recurso, cantidad]) => (
    [recurso, Math.min(cantidad, capacidades[recurso] ?? Infinity)]
  )));
  return { ...aldea, recursos };
}

export function simularProduccionActiva(aldea, catalogo) {
  const recursos = {
    madera: 0, comida: 0, oro: 0, trigo: 0, harina: 0, pan: 0, hierro: 0,
    ...aldea.recursos,
  };
  const capacidades = calcularCapacidadesAldea(aldea, catalogo);
  const efectos = efectosActivos(aldea, catalogo.arbol || [], catalogo.reliquias || RELIQUIAS);
  const efectosEdificios = calcularEfectosEdificios(aldea, catalogo.tiposEdificio);
  const tasas = { ...aldea.tasasGeneracion };
  for (const edificio of aldea.edificios || []) {
    const info = catalogo.tiposEdificio[edificio.tipoId];
    if (!info) continue;
    const eficiencia = Math.max(0, Math.min(1, (edificio.integridad ?? 100) / 100));
    if (info.efectoTasa) {
      const total = edificio.contribucionTasa ?? info.efectoTasa.base * edificio.nivel;
      tasas[info.efectoTasa.recurso] = Math.max(0, (tasas[info.efectoTasa.recurso] || 0) - total * (1 - eficiencia));
    }
    if (info.efectoTasaSecundario) {
      const total = edificio.contribucionTasaSecundaria ?? info.efectoTasaSecundario.base * edificio.nivel;
      tasas[info.efectoTasaSecundario.recurso] = Math.max(0, (tasas[info.efectoTasaSecundario.recurso] || 0) - total * (1 - eficiencia));
    }
  }
  const rasgos = catalogo.rasgosAldeano || {};
  const bonoDeOficio = (aldeano, trabajo) => {
    const rasgo = rasgos[aldeano.rasgo] || rasgos.polivalente;
    return rasgo && (!rasgo.trabajo || rasgo.trabajo === trabajo) ? rasgo.bono : 0;
  };
  // Especialidad (rasgo) y experiencia en el oficio se multiplican: un maderero maestro rinde 1,25 × 1,2.
  const factorOficio = (aldeano, trabajo) => (1 + bonoDeOficio(aldeano, trabajo)) * (1 + bonoExperiencia(aldeano, trabajo));

  for (const aldeano of aldea.aldeanos) {
    const factorEdad = multiplicadorProduccion(aldeano);
    if (factorEdad <= 0) continue;
    if (aldeano.trabajo === 'lenador') {
      tasas.madera = (tasas.madera || 0) + (catalogo.produccionTrabajador ?? 0.2) * factorEdad * factorOficio(aldeano, 'lenador');
    } else if (aldeano.trabajo === 'agricultor') {
      tasas.comida = (tasas.comida || 0) + (catalogo.produccionTrabajador ?? 0.2) * factorEdad * factorOficio(aldeano, 'agricultor');
    }
  }

  const estacionId = estacionEn(aldea.ciclo?.segundos || 0).id;
  const factoresEstacion = multiplicadoresDeEstacion(estacionId, catalogo.estaciones);
  const edad = catalogo.edades?.[aldea.edad?.id] || catalogo.edades?.calma || {};
  const multiplicadorGeneral = (aldea.multiplicadores?.generacion ?? 1)
    * (1 + efectos.produccionGeneral)
    * (1 + efectos.bonoReliquias)
    * (1 + efectosEdificios.produccionGeneral)
    * factoresEstacion.general
    * (edad.generacion ?? 1);
  for (const [recurso, tasa] of Object.entries(tasas)) {
    const factorRecurso = (factoresEstacion.recursos[recurso] ?? 1) * (edad.recursos?.[recurso] ?? 1);
    recursos[recurso] = Math.min(
      capacidades[recurso] ?? Infinity,
      redondearRecurso((recursos[recurso] || 0) + tasa * multiplicadorGeneral * factorRecurso)
    );
  }

  for (const [tipoId, info] of Object.entries(catalogo.tiposEdificio)) {
    if (!info.receta) continue;
    const edificio = aldea.edificios.find((actual) => actual.tipoId === tipoId);
    if (!edificio) continue;
    const receta = info.receta;
    const disponibleSalida = Math.max(0, (capacidades[receta.salida] ?? Infinity) - (recursos[receta.salida] || 0));
    const eficiencia = Math.max(0, Math.min(1, (edificio.integridad ?? 100) / 100));
    const producido = Math.min(receta.tasa * edificio.nivel * eficiencia * multiplicadorGeneral, recursos[receta.entrada] || 0, disponibleSalida);
    recursos[receta.entrada] = redondearRecurso(Math.max(0, (recursos[receta.entrada] || 0) - producido));
    recursos[receta.salida] = redondearRecurso((recursos[receta.salida] || 0) + producido);
  }

  const mina = aldea.edificios.find((edificio) => edificio.tipoId === 'mina');
  if (mina) {
    const mineros = aldea.aldeanos.filter((aldeano) => aldeano.trabajo === 'minero');
    const receta = catalogo.tiposEdificio.mina.produccionPorMinero;
    const capacidadMinera = mineros.reduce(
      (total, aldeano) => total + multiplicadorProduccion(aldeano) * factorOficio(aldeano, 'minero'),
      0
    );
    const hierroPosible = receta.produccion * capacidadMinera * mina.nivel * (efectos.multiplicadorRecurso.hierro || 1);
    const eficienciaMina = Math.max(0, Math.min(1, (mina.integridad ?? 100) / 100));
    const panSolicitado = receta.consumo * capacidadMinera * mina.nivel * eficienciaMina * multiplicadorGeneral;
    const hierroDisponible = Math.max(0, (capacidades.hierro || 0) - (recursos.hierro || 0));
    const factorHierro = (factoresEstacion.recursos.hierro ?? 1) * (edad.recursos?.hierro ?? 1);
    const hierroNeto = hierroPosible * eficienciaMina * multiplicadorGeneral * factorHierro;
    const factor = hierroNeto > 0
      ? Math.min(1, (recursos.pan || 0) / panSolicitado, hierroDisponible / hierroNeto)
      : 0;
    recursos.pan = redondearRecurso(Math.max(0, (recursos.pan || 0) - panSolicitado * factor));
    recursos.hierro = redondearRecurso((recursos.hierro || 0) + hierroNeto * factor);
  }

  for (const recurso of Object.keys(capacidades)) {
    recursos[recurso] = redondearRecurso(Math.min(capacidades[recurso], Math.max(0, recursos[recurso] || 0)));
  }
  return recursos;
}

export function avanzarCicloActivo(aldea, catalogo) {
  const ciclo = { segundos: 0, dia: 1, ...(aldea.ciclo || {}) };
  const duracionDia = catalogo.segundosDia ?? 120;
  const duracionNoche = catalogo.segundosNoche ?? 60;
  const duracionTotal = duracionDia + duracionNoche;
  const siguiente = avanzarTiempo(ciclo, 1);
  let eventoNocturno = { tipo: null, dia: 0, ...(aldea.eventoNocturno || {}) };
  let eventoPrevisto = { tipo: null, dia: 0, segundosRestantes: 0, ...(aldea.eventoPrevisto || {}) };
  const efectosEdificios = calcularEfectosEdificios(aldea, catalogo.tiposEdificio);

  // Sin edificios no hay eventos: la aldea nueva (20 de madera) quedaba sin recursos para su primer
  // aserradero si el primer invierno la atacaba. Igual en backend/src/utils/gameSimulation.js.
  const aldeaFundada = (aldea.edificios || []).length > 0;
  if (aldeaFundada && ciclo.segundos < duracionDia && siguiente.ciclo.segundos >= duracionDia && !eventoNocturno.tipo) {
    const edadActual = catalogo.edades?.[aldea.edad?.id] || catalogo.edades?.calma || {};
    const seed = semillaDe(String(aldea._id ?? aldea.id ?? 'aldea'));
    const tipo = elegirEventoInvierno(seed, ciclo.dia, edadActual.pesosEventos);
    eventoNocturno = { tipo, dia: ciclo.dia };
    eventoPrevisto = { tipo: null, dia: 0, segundosRestantes: 0 };
  } else if (eventoNocturno.tipo) {
    eventoPrevisto = { tipo: null, dia: 0, segundosRestantes: 0 };
  } else if (efectosEdificios.avisoEventoSegundos > 0) {
    const umbral = duracionDia - efectosEdificios.avisoEventoSegundos;
    if (ciclo.segundos < umbral && siguiente.ciclo.segundos >= umbral) {
      const edadActual = catalogo.edades?.[aldea.edad?.id] || catalogo.edades?.calma || {};
      const seed = semillaDe(String(aldea._id ?? aldea.id ?? 'aldea'));
      eventoPrevisto = {
        tipo: elegirEventoInvierno(seed, ciclo.dia, edadActual.pesosEventos),
        dia: ciclo.dia,
        segundosRestantes: duracionDia - siguiente.ciclo.segundos,
      };
    } else if (eventoPrevisto.tipo) {
      eventoPrevisto = { ...eventoPrevisto, segundosRestantes: Math.max(0, duracionDia - siguiente.ciclo.segundos) };
    }
  }
  const copiaEdad = {
    ...aldea,
    legado: { ...(aldea.legado || {}) },
    ciclo: siguiente.ciclo,
    edad: { id: 'calma', numero: 1, inicioAnio: siguiente.ciclo.dia, duracionAnios: 10, ...(aldea.edad || {}) },
    cronica: Array.isArray(aldea.cronica) ? [...aldea.cronica] : [],
  };
  if (!catalogo.edades?.[copiaEdad.edad.id]) copiaEdad.edad.id = 'calma';
  if (siguiente.eventos.cruzoAnio) avanzarEdad(copiaEdad, catalogo.edades || {});
  void duracionNoche;
  void duracionTotal;
  return {
    ciclo: siguiente.ciclo,
    cruzoAnio: siguiente.eventos.cruzoAnio,
    eventoNocturno,
    eventoPrevisto,
    edad: copiaEdad.edad,
    cronica: copiaEdad.cronica,
    legado: copiaEdad.legado,
  };
}

export function simularPasoActivo(aldea, catalogo) {
  const preparada = asegurarAldeaVida(aldea);
  const cambiosCiclo = avanzarCicloActivo(preparada, catalogo);
  const { cruzoAnio, ...cambiosAldea } = cambiosCiclo;
  let conCiclo = { ...preparada, ...cambiosAldea };
  if (cruzoAnio) {
    const capacidades = calcularCapacidadesAldea(conCiclo, catalogo);
    conCiclo = avanzarAnioVida(conCiclo, { capacidadComida: capacidades.comida, capacidades });
  }
  const aldeanos = actualizarAgentesAutonomos(conCiclo, catalogo);
  const conAgentes = { ...conCiclo, aldeanos };
  let actualizada = {
    ...conAgentes,
    recursos: simularProduccionActiva(conAgentes, catalogo),
  };
  const investigacion = actualizada.investigacionEnCurso;
  let investigacionCompletada = false;
  if (investigacion?.id) {
    const efectosEdificios = calcularEfectosEdificios(actualizada, catalogo.tiposEdificio);
    const avance = Number(actualizada.duracionInvestigacionSegundos || catalogo.duracionInvestigacionSegundos || 60)
      * Number(investigacion.nivelObjetivo || 1);
    const progreso = Number(investigacion.progresoSegundos || 0) + efectosEdificios.velocidadInvestigacion;
    if (progreso >= avance) {
      const nodo = (catalogo.arbol || []).find((item) => item.id === investigacion.id);
      actualizada = {
        ...actualizada,
        tecnologias: { ...(actualizada.tecnologias || {}), [investigacion.id]: investigacion.nivelObjetivo },
        investigaciones: investigacion.id === 'metalurgia'
          ? { ...(actualizada.investigaciones || {}), metalurgia: true }
          : actualizada.investigaciones,
        investigacionEnCurso: { id: null, nivelObjetivo: null, progresoSegundos: 0 },
        cronica: [...(actualizada.cronica || []), {
          anio: Number(actualizada.ciclo?.dia || 1),
          tipo: 'investigacion',
          texto: `Se completó ${nodo?.nombre || investigacion.id}`,
        }].slice(-50),
      };
      actualizada = incrementarContador(actualizada, 'investigacionesCompletas');
      investigacionCompletada = true;
    } else {
      actualizada = {
        ...actualizada,
        investigacionEnCurso: { ...investigacion, progresoSegundos: progreso },
      };
    }
  }
  if (cruzoAnio) actualizada = registrarAnio(actualizada);
  return cruzoAnio || investigacionCompletada
    ? aplicarLogros(actualizada, catalogo.logros)
    : actualizada;
}

export function forzarSiguienteEdad(aldea, catalogo) {
  const dia = Number(aldea.ciclo?.dia || 1);
  const preparada = {
    ...aldea,
    ciclo: { ...aldea.ciclo, dia: dia + 1 },
    edad: { ...aldea.edad, inicioAnio: dia, duracionAnios: 1 },
    legado: { ...(aldea.legado || {}) },
    cronica: Array.isArray(aldea.cronica) ? [...aldea.cronica] : [],
  };
  avanzarEdad(preparada, catalogo.edades || {});
  return aplicarLogros(registrarAnio(preparada), catalogo.logros);
}

export function dispararEventoDelAnio(aldea, catalogo) {
  const dia = Number(aldea.ciclo?.dia || 1);
  const edad = catalogo.edades?.[aldea.edad?.id] || catalogo.edades?.calma || {};
  const seed = semillaDe(String(aldea._id ?? aldea.id ?? 'aldea'));
  const tipo = elegirEventoInvierno(seed, dia, edad.pesosEventos);
  return {
    ...aldea,
    eventoNocturno: { tipo, dia },
  };
}

export function pasosPorTickDemo(modoDemo, velocidad) {
  if (!modoDemo) return 1;
  return [1, 5, 20].includes(Number(velocidad)) ? Number(velocidad) : 1;
}

export function actualizarAgentesAutonomos(aldea, catalogo) {
  const preparados = asegurarAldeaVida(aldea).aldeanos;
  // Math.floor: aldeas guardadas con segundos decimales (progreso offline antiguo) nunca caían en un
  // múltiplo exacto de 10 y la IA dejaba de decidir para siempre. Igual en backend/src/utils/agentBrain.js.
  if (Math.floor(Number(aldea.ciclo?.segundos) || 0) % 10 !== 0) return preparados;
  const aldeanos = preparados.map((aldeano) => ({ ...aldeano }));
  const aldeaActualizada = { ...aldea, aldeanos };
  const redondear = (valor) => Math.round((valor + Number.EPSILON * Math.abs(valor)) * 100) / 100;

  for (let index = 0; index < aldeanos.length; index += 1) {
    const aldeano = aldeanos[index];
    if (multiplicadorProduccion(aldeano) === 0) continue;
    if (aldeano.modoTrabajo !== 'automatico') continue;
    // Último oficio del año: cuenta aunque al cierre esté libre (granero lleno) o de guardia (invierno).
    if (aldeano.trabajo && !['libre', 'guardia'].includes(aldeano.trabajo)) aldeano.ultimoOficio = aldeano.trabajo;
    const resultado = decidir(aldeaActualizada, aldeano, index, catalogo);
    aldeano.trabajo = resultado.eleccion.trabajo;
    aldeano.estado = resultado.eleccion.estado;
    aldeano.pensamientoActual = resultado.eleccion.pensamiento;
    const opciones = resultado.opciones.map((opcion) => {
      const factores = Object.fromEntries(
        Object.entries(opcion.factores).map(([nombre, valor]) => [nombre, redondear(valor)])
      );
      return {
        trabajo: opcion.trabajo,
        puntaje: redondear(Object.values(factores).reduce((total, valor) => total + valor, 0)),
        factores,
      };
    });
    aldeano.decision = {
      anio: aldea.ciclo?.dia || 1,
      segundos: aldea.ciclo?.segundos || 0,
      elegida: resultado.eleccion.trabajo,
      libre: resultado.libre,
      opciones,
    };
  }
  return aldeanos;
}