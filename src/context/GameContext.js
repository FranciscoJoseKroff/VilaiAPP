import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useIsFocused } from 'expo-router';
import { apiFetch } from '../api/client';
import { useAuth } from '../hooks/useAuth';
import { useAldea } from '../hooks/useAldea';
import { puedePagar, redondearADecima, calcularCapacidadesAldea, recortarACapacidad, simularProduccionActiva } from '../game/simulation';
import { costoMejora } from '../game/construccion';
import { costoDe, efectosActivos, nivelDe, puedeInvestigar } from '../game/investigacion';
import { segundosAdelantados } from '../game/puntosInvestigacion';
import { entregarEncargo } from '../game/encargos';
import { aplicarDecisionesAutomaticas, aplicarPregon } from '../game/pregon';
import { relevoDe } from '../game/herederos';
import { aplicarPremioMeta } from '../game/premioMeta';
import { incrementarContador } from '../game/estadisticas.js';
import { aplicarLogros } from '../game/logros.js';
import { calcularEfectosEdificios } from '../game/buildingEffects.js';
import { recuerdoDeEvento, seleccionarEdificiosAfectados } from '../game/eventEffects.js';
import { RECUERDOS_ALDEA, bonoExperiencia, etapaVida } from '../game/cicloVida.js';
import { useProgramarAvisosAusencia } from '../servicios/notificaciones';

// Para la crónica: "Se construyó la primera taberna" / "el primer molino".
const EDIFICIOS_FEMENINOS = new Set(['granja', 'casa', 'mina', 'taberna', 'biblioteca', 'torreVigilancia']);
const ESPERA_ENTRE_COMPRAS_MS = 600;
const FORMATO_ENTERO = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 1 });
// "¡Casa construida!" / "¡Molino construido!": el participio concuerda con el género del edificio.
const participio = (tipoId, raiz) => `${raiz}${EDIFICIOS_FEMENINOS.has(tipoId) ? 'a' : 'o'}`;

const GameContext = createContext(null);

export function GameProvider({ children }) {
  const auth = useAuth();
  const [modoDemo, setModoDemo] = useState(false);
  const [velocidadDemo, setVelocidadDemo] = useState(1);
  const game = useAldea(auth.token, auth.setVerificandoSesion, auth.cerrarSesion, velocidadDemo, modoDemo);
  const { aldea: aldeaEstado, aldeaRef, catalogoRef, setAldea, guardar } = game;
  const { marcarDemo } = game;
  // La partida de demostración no se guarda, así que no tiene sentido avisar de ella.
  useProgramarAvisosAusencia(aldeaRef, catalogoRef, Boolean(auth.token) && !modoDemo && !game.tieneRespaldo && !game.otraVentana);
  const [preciosPedidos, setPreciosPedidos] = useState({});

  // Solo muestra el panel: la aldea se marca al usar algo que altera el tiempo.
  const activarModoDemo = useCallback(() => setModoDemo(true), []);

  // Primero se marca la aldea y después se acelera: si el servidor no la marca, la velocidad no cambia.
  const velocidadPedida = useRef(1);
  const cambiarVelocidadDemo = useCallback(async (velocidad) => {
    if (![1, 5, 20].includes(velocidad)) return;
    velocidadPedida.current = velocidad;
    if (velocidad !== 1 && !(await marcarDemo())) return;
    // Mientras se marcaba pudo tocar otra velocidad: manda la última.
    if (velocidadPedida.current === velocidad) setVelocidadDemo(velocidad);
  }, [marcarDemo]);

  // Al cambiar de aldea (escenario o vuelta a la real) no debe seguir acelerada.
  const [sesionConVelocidad, setSesionConVelocidad] = useState(game.sesionAldea);
  if (sesionConVelocidad !== game.sesionAldea) {
    setSesionConVelocidad(game.sesionAldea);
    setVelocidadDemo(1);
  }

  const claveNiveles = useMemo(() => (game.aldea?.edificios || [])
    .map((e) => `${e.tipoId}:${e.nivel}`).sort().join('|'), [game.aldea]);

  useEffect(() => {
    if (!auth.token || !game.catalogo || !game.aldea) return undefined;
    let activo = true;
    // Un edificio al máximo no tiene próximo precio: pedirlo respondía 400.
    if (game.catalogo.factorCostoMejora) return undefined; // Se calculan abajo, sin red.
    const mejorables = (game.aldea.edificios || []).filter(({ tipoId, nivel }) => nivel < (game.catalogo?.tiposEdificio?.[tipoId]?.maxNivel ?? Infinity));
    Promise.all(mejorables.map(async (edificio) => {
      try {
        const { costo } = await apiFetch(`/catalogo/${edificio.tipoId}/mejora/${edificio.nivel}`);
        return [edificio.tipoId, { nivel: edificio.nivel, costo }];
      } catch {
        return [edificio.tipoId, { nivel: edificio.nivel, error: true }];
      }
    })).then((precios) => activo && setPreciosPedidos(Object.fromEntries(precios)));
    return () => { activo = false; };
  }, [auth.token, game.catalogo, claveNiveles]);

  // Con el factor del catálogo, los precios salen al instante y también sin conexión.
  const costosMejora = useMemo(() => {
    const factor = game.catalogo?.factorCostoMejora;
    if (!factor) return preciosPedidos;
    return Object.fromEntries((game.aldea?.edificios || [])
      .filter(({ tipoId }) => game.catalogo.tiposEdificio[tipoId])
      .map(({ tipoId, nivel }) => [tipoId, { nivel, costo: costoMejora(game.catalogo.tiposEdificio[tipoId], nivel, factor) }]));
  }, [game.catalogo, claveNiveles, preciosPedidos]); // eslint-disable-line react-hooks/exhaustive-deps

  const setMensajeSeguro = game.setMensaje;

  const asignarTrabajo = useCallback((indice, trabajo) => {
    const aldeaActual = aldeaRef.current || aldeaEstado;
    if (!aldeaActual) return;
    if (etapaVida(aldeaActual.aldeanos[indice]) === 'nino') {
      setMensajeSeguro('Los niños todavía no pueden trabajar.');
      return;
    }
    const actualizada = { ...aldeaActual, aldeanos: aldeaActual.aldeanos.map((aldeano, posicion) => posicion === indice ? {
      ...aldeano,
      trabajo: trabajo === 'automatico' ? 'libre' : trabajo,
      modoTrabajo: trabajo === 'automatico' ? 'automatico' : 'manual',
      pensamientoActual: trabajo === 'automatico' ? 'Estoy decidiendo dónde puedo ayudar más.' : 'He elegido este oficio por ahora.',
    } : aldeano) };
    const conDecision = trabajo === 'automatico'
      ? aplicarDecisionesAutomaticas(actualizada, catalogoRef.current)
      : actualizada;
    setAldea(conDecision);
    guardar(conDecision, auth.token);
  }, [aldeaEstado, aldeaRef, catalogoRef, setAldea, guardar, auth.token, setMensajeSeguro]);

  const ponerTodosAuto = useCallback(() => {
    const aldeaActual = aldeaRef.current || aldeaEstado;
    if (!aldeaActual?.aldeanos?.length) return;
    const actualizada = {
      ...aldeaActual,
      aldeanos: aldeaActual.aldeanos.map((aldeano) => ({
        ...aldeano,
        trabajo: 'libre',
        modoTrabajo: 'automatico',
        pensamientoActual: etapaVida(aldeano) === 'nino'
          ? 'Aún es niño y no tiene oficio.'
          : 'Estoy decidiendo dónde puedo ayudar más.',
      })),
    };
    const conDecisiones = aplicarDecisionesAutomaticas(actualizada, catalogoRef.current);
    setAldea(conDecisiones);
    guardar(conDecisiones, auth.token);
  }, [aldeaEstado, aldeaRef, catalogoRef, setAldea, guardar, auth.token]);

  // Al comprar, las tarjetas se reordenan bajo el dedo: sin esta espera, un toque repetido pagaba otro edificio.
  const compraEnEspera = useRef(false);
  const esperarTrasCompra = () => {
    compraEnEspera.current = true;
    setTimeout(() => { compraEnEspera.current = false; }, ESPERA_ENTRE_COMPRAS_MS);
  };
  function tocarEdificio(tipoId) {
    if (compraEnEspera.current) return;
    const aldea = game.aldeaRef.current;
    const catalogo = game.catalogoRef.current;
    if (!aldea || !catalogo) return;
    const info = catalogo.tiposEdificio[tipoId];
    if (!info) return;
    if (info.requiereTecnologia && !(aldea.tecnologias?.[info.requiereTecnologia] || 0)) {
      const tecnologiaBonita = ({ planosAntiguos: 'Planos antiguos', metalurgia: 'Metalurgia' })[info.requiereTecnologia] || info.requiereTecnologia;
      game.setMensaje(`Desbloquea ${tecnologiaBonita} en el árbol de habilidades.`);
      return;
    }
    const existente = aldea.edificios.find((e) => e.tipoId === tipoId);
    if ((info.requiereEdificio || []).some((requisito) => {
      const requerido = aldea.edificios.find((edificio) => edificio.tipoId === requisito.tipoId);
      return !requerido || Number(requerido.nivel || 1) < requisito.nivel;
    })) {
      const requisito = info.requiereEdificio.find((item) => {
        const requerido = aldea.edificios.find((edificio) => edificio.tipoId === item.tipoId);
        return !requerido || Number(requerido.nivel || 1) < item.nivel;
      });
      const nombre = requisito.tipoId === 'centroInvestigacion' ? 'Centro de Investigación' : requisito.tipoId;
      game.setMensaje(`Construye ${nombre} nivel ${requisito.nivel} para desbloquear ${info.nombre}.`);
      return;
    }
    if (existente && info.maxNivel != null && existente.nivel >= info.maxNivel) {
      game.setMensaje(`${info.nombre} ya alcanzó su nivel máximo (${info.maxNivel}).`);
      return;
    }
    if (!existente) construir(tipoId, info, aldea);
    else mejorar(tipoId, info, existente);
  }

  function construir(tipoId, info, aldea) {
    if (!puedePagar(aldea.recursos, info.costoBase)) {
      setMensajeSeguro(`Te faltan recursos para construir ${info.nombre}`);
      return;
    }
    const recursos = { ...aldea.recursos };
    Object.entries(info.costoBase).forEach(([recurso, cantidad]) => {
      recursos[recurso] = redondearADecima(recursos[recurso] - cantidad);
    });
    const nuevo = { tipoId, x: aldea.edificios.length * 120, y: 0, progreso: info.tiempoConstruccion, completo: true, nivel: 1, mejorando: false, progresoMejora: 0, tiempoMejora: 0, contribucionTasa: 0, contribucionTasaSecundaria: 0, contribucionPoblacion: 0 };
    const tasasGeneracion = { ...aldea.tasasGeneracion };
    let poblacionMaxima = aldea.poblacionMaxima;
    if (info.efectoTasa) { nuevo.contribucionTasa = info.efectoTasa.base; const r = info.efectoTasa.recurso; tasasGeneracion[r] = redondearADecima((tasasGeneracion[r] || 0) + info.efectoTasa.base); }
    if (info.efectoTasaSecundario) { nuevo.contribucionTasaSecundaria = info.efectoTasaSecundario.base; const r = info.efectoTasaSecundario.recurso; tasasGeneracion[r] = redondearADecima((tasasGeneracion[r] || 0) + info.efectoTasaSecundario.base); }
    if (info.efectoPoblacion) { nuevo.contribucionPoblacion = info.efectoPoblacion; poblacionMaxima += info.efectoPoblacion; }
    const eraPrimeraVez = !aldea.edificios.some((edificio) => edificio.tipoId === tipoId);
    const cronicaConstruccion = eraPrimeraVez
      ? [...(Array.isArray(aldea.cronica) ? aldea.cronica : []), { anio: Number(aldea.ciclo?.dia || 1), tipo: 'construccion', texto: `Se construyó ${EDIFICIOS_FEMENINOS.has(tipoId) ? 'la primera' : 'el primer'} ${info.nombre.toLowerCase()}` }].slice(-50)
      : (aldea.cronica || []);
    const actualizada = aplicarLogros(incrementarContador({
      ...aldea,
      recursos,
      tasasGeneracion,
      poblacionMaxima,
      cronica: cronicaConstruccion,
      arbolInvestigacionDesbloqueado: aldea.arbolInvestigacionDesbloqueado || tipoId === 'centroInvestigacion',
      edificios: [...aldea.edificios, nuevo],
    }, 'edificiosConstruidos'), game.catalogo?.logros);
    esperarTrasCompra();
    game.setAldea(actualizada);
    setMensajeSeguro(`¡${info.nombre} ${participio(tipoId, 'construid')}!`);
    game.guardar(actualizada, auth.token);
  }

  async function mejorar(tipoId, info, existente) {
    try {
      const nivelSolicitado = existente.nivel;
      // El precio que ya muestra la tarjeta; por red solo si falta (y sin aceptar otro toque mientras llega).
      const conocido = costosMejora[tipoId];
      let costo = conocido?.nivel === nivelSolicitado ? conocido.costo : null;
      if (!costo) {
        compraEnEspera.current = true;
        try {
          ({ costo } = await apiFetch(`/catalogo/${tipoId}/mejora/${nivelSolicitado}`));
        } finally {
          compraEnEspera.current = false;
        }
      }
      const actual = game.aldeaRef.current;
      const edificioActual = actual?.edificios.find((e) => e.tipoId === tipoId);
      if (!actual || edificioActual?.nivel !== nivelSolicitado) { setMensajeSeguro('El nivel del edificio cambió. Actualicé su precio; inténtalo de nuevo.'); return; }
      if (!puedePagar(actual.recursos, costo)) { setMensajeSeguro(`Te faltan recursos para mejorar ${info.nombre}`); return; }
      const recursos = { ...actual.recursos }; Object.entries(costo).forEach(([r, c]) => { recursos[r] = redondearADecima(recursos[r] - c); });
      const nuevoNivel = existente.nivel + 1;
      const tasas = { ...actual.tasasGeneracion }; let poblacionMaxima = actual.poblacionMaxima;
      const edificio = { ...edificioActual, nivel: nuevoNivel };
      if (info.efectoTasa) { const r = info.efectoTasa.recurso; const nueva = info.efectoTasa.base * nuevoNivel; tasas[r] = redondearADecima((tasas[r] || 0) - edificioActual.contribucionTasa + nueva); edificio.contribucionTasa = nueva; }
      if (info.efectoTasaSecundario) { const r = info.efectoTasaSecundario.recurso; const nueva = info.efectoTasaSecundario.base * nuevoNivel; tasas[r] = redondearADecima((tasas[r] || 0) - edificioActual.contribucionTasaSecundaria + nueva); edificio.contribucionTasaSecundaria = nueva; }
      if (info.efectoPoblacion) { const nueva = info.efectoPoblacion * nuevoNivel; poblacionMaxima += nueva - edificioActual.contribucionPoblacion; edificio.contribucionPoblacion = nueva; }
      const actualizada = aplicarLogros({ ...actual, recursos, tasasGeneracion: tasas, poblacionMaxima, edificios: actual.edificios.map((e) => e.tipoId === tipoId ? edificio : e) }, game.catalogo?.logros);
      esperarTrasCompra();
      game.setAldea(actualizada); setMensajeSeguro(`¡${info.nombre} ${participio(tipoId, 'mejorad')} a nivel ${nuevoNivel}!`); game.guardar(actualizada, auth.token);
    } catch (e) { setMensajeSeguro(e.status ? e.message : 'Sin conexión: no se pudo mejorar. Inténtalo de nuevo.'); }
  }

  const investigar = useCallback((id) => {
    const actual = aldeaRef.current;
    const catalogo = catalogoRef.current;
    const nodo = catalogo?.arbol?.find((item) => item.id === id);
    if (!actual || !nodo) {
      setMensajeSeguro('Esta investigación no está disponible.');
      return;
    }
    const disponibilidad = puedeInvestigar(actual, nodo);
    if (!disponibilidad.ok) {
      setMensajeSeguro(disponibilidad.motivo);
      return;
    }

    const nivel = nivelDe(actual, id);
    const costo = costoDe(nodo, nivel);
    const recursos = { ...actual.recursos };
    Object.entries(costo.recursos).forEach(([recurso, cantidad]) => {
      recursos[recurso] = redondearADecima((recursos[recurso] || 0) - cantidad);
    });
    const legado = costo.reliquias > 0
      ? { ...actual.legado, reliquiasGastadas: (actual.legado?.reliquiasGastadas || 0) + costo.reliquias }
      : actual.legado;
    const adelanto = segundosAdelantados(actual, nivel + 1, catalogo.duracionInvestigacionSegundos);
    const actualizada = {
      ...actual,
      recursos,
      legado,
      puntosInvestigacion: Number(actual.puntosInvestigacion || 0) - adelanto,
      investigacionEnCurso: {
        id,
        nivelObjetivo: nivel + 1,
        progresoSegundos: adelanto,
      },
    };
    setAldea(actualizada);
    setMensajeSeguro(`Investigación iniciada: ${nodo.nombre}, nivel ${nivel + 1}. ${adelanto ? `Tus puntos la adelantaron ${adelanto} s.` : 'Se completará con el paso del tiempo.'}`);
    guardar(actualizada, auth.token);
  }, [aldeaRef, catalogoRef, setAldea, guardar, auth.token, setMensajeSeguro]);

  const entregar = useCallback((id) => {
    const actual = aldeaRef.current;
    const entregada = actual && entregarEncargo(actual, id, catalogoRef.current);
    if (!entregada) return false; // El botón ya explica por qué; aquí solo llega un doble toque.
    setAldea(entregada);
    guardar(entregada, auth.token);
    return true;
  }, [aldeaRef, catalogoRef, setAldea, guardar, auth.token]);

  // null si no cambió nada (ya sonaba ese pregón). La IA decide en el acto.
  const anunciarPregon = useCallback((oficio) => {
    const resultado = aplicarPregon(aldeaRef.current, oficio, catalogoRef.current);
    if (!resultado) return null;
    setAldea(resultado.aldea);
    guardar(resultado.aldea, auth.token);
    return { cambiaron: resultado.cambiaron, adultos: resultado.adultos };
  }, [aldeaRef, catalogoRef, setAldea, guardar, auth.token]);

  // Sigue a la familia de esa persona (su linajeId); null deja de seguir.
  const seguirFamilia = useCallback((linajeId) => {
    if (!aldeaRef.current) return;
    const actualizada = { ...aldeaRef.current, favorito: linajeId };
    setAldea(actualizada);
    guardar(actualizada, auth.token);
  }, [aldeaRef, setAldea, guardar, auth.token]);

  // Si quien se seguía murió, pasa a su relevo. Devuelve la noticia una sola vez; null si no hay nada que contar.
  const seguidaVista = useRef('');
  const finalContado = useRef('');
  const relevarFavorito = useCallback(() => {
    const actual = aldeaRef.current;
    const relevo = relevoDe(actual, actual?.favorito);
    if (!relevo) return null;
    const clave = `${actual._id}:${actual.favorito}`;
    if (relevo.actual === relevo.seguida) {
      seguidaVista.current = clave;
      return null;
    }
    if (relevo.actual) seguirFamilia(relevo.actual.linajeId);
    // Se anota lo ya contado: sin familia el campo no cambia (el panel lo cuenta hasta «Entendido»), y si el
    // servidor rechaza el guardado del relevo, vuelve el favorito anterior.
    if (finalContado.current === clave) return null;
    // El final de una familia se avisa solo si se vio a esa persona con vida: así no se repite al recargar.
    if (!relevo.actual && seguidaVista.current !== clave) return null;
    finalContado.current = clave;
    return relevo;
  }, [aldeaRef, seguirFamilia]);

  // `metasReclamadas` es la lista completa nueva; se guarda junto con el premio.
  const reclamarRecompensa = useCallback((meta, metasReclamadas) => {
    const premio = aplicarPremioMeta(aldeaRef.current, meta, catalogoRef.current, metasReclamadas);
    if (!premio) return false;
    setAldea(premio.aldea);
    guardar(premio.aldea, auth.token);
    setMensajeSeguro(premio.mensaje);
    return true;
  }, [aldeaRef, catalogoRef, setAldea, guardar, auth.token, setMensajeSeguro]);

  // Partidas anteriores al campo: lo reclamado vivía solo en el teléfono y se sube una única vez.
  const sembrarMetas = useCallback((ids) => {
    const actual = aldeaRef.current;
    if (!actual || actual.metasReclamadas !== undefined) return;
    const sembrada = { ...actual, metasReclamadas: ids };
    setAldea(sembrada);
    guardar(sembrada, auth.token);
  }, [aldeaRef, setAldea, guardar, auth.token]);

  const repararEdificio = useCallback((tipoId) => {
    const actual = game.aldeaRef.current; const edificio = actual?.edificios.find((e) => e.tipoId === tipoId); if (!actual || !edificio) return; const integridad = edificio.integridad ?? 100; if (integridad >= 100) return; const costo = { madera: Math.ceil((100 - integridad) / 20) * 8 }; if (!puedePagar(actual.recursos, costo)) { game.setMensaje('No hay madera suficiente para reparar el edificio.'); return; }
    const recursos = { ...actual.recursos, madera: actual.recursos.madera - costo.madera }; const edificios = actual.edificios.map((e) => e.tipoId === tipoId ? { ...e, integridad: 100 } : e); const actualizada = { ...actual, recursos, edificios }; game.setAldea(actualizada); game.setMensaje(`${game.catalogo?.tiposEdificio?.[tipoId]?.nombre || tipoId} ${participio(tipoId, 'reparad')}.`); game.guardar(actualizada, auth.token);
  }, [auth.token, game]);

  const resolverEventoNocturno = useCallback((defender) => {
    const actual = game.aldeaRef.current;
    const tipoEvento = actual?.eventoNocturno?.tipo;
    const evento = game.catalogoRef.current?.eventosNocturnos?.[tipoEvento];
    if (!actual || !evento) return;
    const costo = evento.costoDefensa || {};
    if (defender && !puedePagar(actual.recursos, costo)) {
      game.setMensaje('No tienes recursos suficientes para defender el poblado.');
      return;
    }
    const recursos = { ...actual.recursos };
    const edificios = actual.edificios.map((edificio) => ({ ...edificio }));
    let resultado = 'La aldea resistió el invierno.';
    if (defender) {
      Object.entries(costo).forEach(([recurso, cantidad]) => {
        recursos[recurso] = redondearADecima(Math.max(0, (recursos[recurso] || 0) - cantidad));
      });
    } else if (evento.dano > 0 && edificios.length > 0) {
      const afectados = seleccionarEdificiosAfectados(edificios, tipoEvento, evento);
      const eficaciaRasgos = actual.aldeanos
        .filter((aldeano) => aldeano.trabajo === 'guardia' && etapaVida(aldeano) !== 'nino')
        .reduce((total, aldeano) => {
          const rasgo = game.catalogoRef.current?.rasgosAldeano?.[aldeano.rasgo];
          return total + 0.1 * (1 + (rasgo?.trabajo === 'guardia' ? Number(rasgo.bono || 0) : 0))
            * (1 + bonoExperiencia(aldeano, 'guardia'));
        }, 0);
      const edadId = actual.edad?.id;
      const edad = game.catalogoRef.current?.edades?.[edadId] || game.catalogoRef.current?.edades?.calma;
      const efectosEdificios = calcularEfectosEdificios(actual, game.catalogoRef.current?.tiposEdificio);
      const eficaciaGuardia = Number(edad?.guardiaEficacia ?? 1) * efectosEdificios.multiplicadorGuardia;
      const efectos = efectosActivos(actual, game.catalogoRef.current?.arbol || []);
      const reduccion = Math.min(0.8, efectos.reduccionDanoEventos + eficaciaRasgos * eficaciaGuardia);
      const danoEdad = Number(edad?.danoEventos ?? 1);
      const dano = Math.max(5, Math.round(evento.dano * danoEdad * (1 - reduccion)));
      if (afectados.length) {
        afectados.forEach((objetivo) => {
          objetivo.integridad = Math.max(0, (objetivo.integridad ?? 100) - dano);
        });
        // Nombre del catálogo y no el id interno («casa»); «repararla(s)/repararlo(s)» según cuántos y su género.
        const nombres = afectados.map((objetivo) => `${game.catalogo?.tiposEdificio?.[objetivo.tipoId]?.nombre || objetivo.tipoId} al ${objetivo.integridad} %`);
        const pronombre = `${afectados.every((objetivo) => EDIFICIOS_FEMENINOS.has(objetivo.tipoId)) ? 'la' : 'lo'}${afectados.length > 1 ? 's' : ''}`;
        resultado = `Daños: ${nombres.join(', ')} de integridad. Puedes reparar${pronombre} en Construir.`;
      } else {
        resultado = 'No había edificios que el evento pudiera dañar.';
      }
    } else {
      // Se informa lo que de verdad se perdió: antes decía "Perdiste 15 madera" aunque hubiera 0.
      const perdida = Math.min(evento.perdidaMadera || 15, Math.max(0, recursos.madera || 0));
      recursos.madera = redondearADecima(Math.max(0, (recursos.madera || 0) - perdida));
      resultado = perdida > 0
        ? `Perdiste ${FORMATO_ENTERO.format(perdida)} de madera durante el invierno.`
        : 'No había madera que perder: el invierno pasó sin más daños.';
    }
    const nombreEvento = evento.nombre || tipoEvento;
    const anioEvento = Number(actual.ciclo?.dia || 1);
    // Con los recursos de antes del daño: lo que faltó para pagar la defensa.
    const aprendizaje = defender ? { recuerdos: [], texto: null } : recuerdoDeEvento(actual.recursos, tipoEvento, evento, anioEvento);
    const entradaEvento = { anio: anioEvento, tipo: 'evento', texto: defender ? `${nombreEvento}: el poblado defendió el invierno, sin daños` : `${nombreEvento}: ${resultado}` };
    const entradaRecuerdo = aprendizaje.texto ? [{ anio: anioEvento, tipo: 'evento', texto: `${nombreEvento}: ${aprendizaje.texto}.` }] : [];
    const cronica = [...(Array.isArray(actual.cronica) ? actual.cronica : []), entradaEvento, ...entradaRecuerdo]
      .filter((entrada, indice, lista) => lista.findIndex((otra) => otra.anio === entrada.anio && otra.tipo === entrada.tipo && otra.texto === entrada.texto) === indice)
      .slice(-50);
    const actualizada = aplicarLogros(incrementarContador({
      ...recortarACapacidad({ ...actual, recursos, edificios }, game.catalogoRef.current),
      cronica,
      recuerdos: [...(Array.isArray(actual.recuerdos) ? actual.recuerdos : []), ...aprendizaje.recuerdos].slice(-RECUERDOS_ALDEA.maximo),
      eventoNocturno: { tipo: null, dia: 0 },
      eventoPrevisto: { tipo: null, dia: 0, segundosRestantes: 0 },
    }, defender ? 'eventosDefendidos' : 'eventosAceptados'), game.catalogoRef.current?.logros);
    game.setAldea(actualizada);
    game.setMensaje(resultado);
    game.guardar(actualizada, auth.token);
    return actualizada;
  }, [auth.token, game]);

  const capacidades = game.aldea && game.catalogo ? calcularCapacidadesAldea(game.aldea, game.catalogo) : {};
  const produccion = game.aldea && game.catalogo ? simularProduccionActiva(game.aldea, game.catalogo) : {};
  const arbolDesbloqueado = Boolean(game.aldea?.arbolInvestigacionDesbloqueado || game.aldea?.edificios?.some((e) => e.tipoId === 'centroInvestigacion'));
  const valorContexto = useMemo(() => ({
    ...auth, ...game, auth,
    // Los dos hooks tienen `error`: sin sesión manda el del ingreso (antes lo tapaba el de la aldea y nunca se veía).
    error: auth.token ? game.error : auth.error || game.error,
    setError: (texto) => { auth.setError(texto); game.setError(texto); },
    costosMejora, capacidades, produccion, arbolDesbloqueado,
    asignarTrabajo, ponerTodosAuto, tocarEdificio,
    modoDemo, velocidadDemo, activarModoDemo, cambiarVelocidadDemo,
    siguienteEstacion: game.siguienteEstacion,
    forzarCambioEdad: game.forzarCambioEdad,
    dispararEventoAnual: game.dispararEventoAnual,
    investigar, entregar, anunciarPregon, seguirFamilia, relevarFavorito, reclamarRecompensa, sembrarMetas, repararEdificio,
    resolverEventoNocturno,
  }), [auth, game, costosMejora, capacidades, produccion, arbolDesbloqueado,
    asignarTrabajo, ponerTodosAuto, tocarEdificio, investigar, entregar,
    anunciarPregon, seguirFamilia, relevarFavorito, reclamarRecompensa, sembrarMetas, repararEdificio, resolverEventoNocturno, modoDemo, velocidadDemo, activarModoDemo, cambiarVelocidadDemo]);

  return <GameContext.Provider value={valorContexto}>{children}</GameContext.Provider>;
}

// Una pestaña visitada sigue montada al ocultarse: sin foco se queda con el último valor y no se redibuja en cada tick.
export function PausaSinFoco({ children }) {
  const valor = useGame();
  const actual = useIsFocused() ? valor : null;
  const visto = useMemo(() => actual || valor, [actual]); // eslint-disable-line react-hooks/exhaustive-deps
  return <GameContext.Provider value={visto}>{children}</GameContext.Provider>;
}

export function useGame() {
  const value = useContext(GameContext);
  if (!value) throw new Error('useGame debe usarse dentro de GameProvider');
  return value;
}
