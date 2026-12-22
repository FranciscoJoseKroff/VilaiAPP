import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { apiFetch } from '../api/client';
import { conReintentos } from '../api/reintentos';
import {
  dispararEventoDelAnio,
  forzarSiguienteEdad,
  pasosPorTickDemo,
  simularPasoActivo,
} from '../game/simulation';
import { SIN_AUSENCIA, alVolver, debeAcreditar, segundosSinAcreditar } from '../game/ausencia';
import { migrarInvestigacion } from '../game/migracionInvestigacion';
import { anotarLibro } from '../game/libro';
import { incrementarContador } from '../game/estadisticas.js';
import { aplicarLogros } from '../game/logros.js';
import { estacionEn, semillaDe, aleatorio } from '../game/tiempo';
import { nombreLibre } from '../game/cicloVida';
import { crearAldeanoVida, profesionDeTrabajo, sincronizarAldeanoConVida } from '../simulacion/mundo';
import { aldeanosStore } from '../simulacion/villagerStore';
import { simularAldeanos } from '../simulacion/simularAldeanos';
import { mapaDe, nivelExpansion } from '../simulacion/trazado';
import { prepararAldeaParaGuardar } from '../simulacion/aldeanoEnums';
import { registrarGuardadoCorrecto } from '../diagnostico/registro';
import { debeReintentarGuardado, esErrorCliente } from '../game/politicaGuardado';

// Si acreditar una ausencia tarda o falla, se devuelve el juego al jugador y se reintenta más tarde.
const LIMITE_ACREDITAR_MS = 15000;
const ESPERA_REINTENTO_ACREDITAR_MS = 60000;
const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function useAldea(token, setVerificandoSesion, cerrarSesion, velocidadDemo = 1, modoDemo = false) {
  const [catalogo, setCatalogo] = useState(null);
  const [aldea, setAldea] = useState(null);
  const [costosMejora, setCostosMejora] = useState({});
  const [cargandoAldea, setCargandoAldea] = useState(true);
  // true mientras el servidor acredita una ausencia: la carga va encima, sin sacar al jugador de su pestaña.
  const [acreditando, setAcreditando] = useState(false);
  const [error, setError] = useState('');
  // Estado de conexión de las cargas iniciales (ver src/api/reintentos.js); la pantalla de carga lo muestra.
  const [conexionCatalogo, setConexionCatalogo] = useState(null);
  const [conexionAldea, setConexionAldea] = useState(null);
  const [mensaje, setMensaje] = useState('');
  const [progresoInactivo, setProgresoInactivo] = useState(null);
  const [resumenTiempo, setResumenTiempo] = useState(null);
  // true mientras la aldea actual es un escenario y el servidor guarda la aldea real para volver a ella.
  const [tieneRespaldo, setTieneRespaldo] = useState(false);
  const [resumenOffline, setResumenOffline] = useState(null);
  // Sube cada vez que se cambia una aldea por otra (escenario o vuelta a la real). Comparten _id, así que
  // las metas, el libro visto y los avisos la usan para no mezclarlas.
  const [cambiosDeAldea, setCambiosDeAldea] = useState(0);
  const aldeaRef = useRef(null);
  const catalogoRef = useRef(null);
  const hayGuardadoPendiente = useRef(false);
  const guardadosEnCursoRef = useRef(0);
  const guardadoRechazadoRef = useRef(false);
  const escenarioEnCursoRef = useRef(false);
  const aldeanosStoreRef = useRef(aldeanosStore);
  const ultimoTickAldeanosRef = useRef(0);
  const ausenciaRef = useRef(SIN_AUSENCIA);
  const tokenRef = useRef(token);

  // La ref se fija junto con el estado: si esperara al render, un tick en ese instante partiría de la
  // aldea anterior y desharía la acción del jugador. Recibe siempre la aldea, nunca una función.
  const fijarAldea = useCallback((aldeaNueva) => {
    aldeaRef.current = aldeaNueva;
    setAldea(aldeaNueva);
  }, []);

  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  useEffect(() => {
    catalogoRef.current = catalogo;
  }, [catalogo]);

  useEffect(() => {
    let activo = true;
    // Sin setError: ese mensaje aparecía en el login; el catálogo se reintenta solo.
    conReintentos(() => apiFetch('/catalogo'), { alEstado: (estado) => activo && setConexionCatalogo(estado), cancelado: () => !activo })
      .then((datos) => activo && setCatalogo(datos))
      .catch(() => activo && setConexionCatalogo({ tipo: 'error' }));
    return () => { activo = false; };
  }, []);

  // Reemplaza el estado local por la aldea que entregó el servidor (al iniciar y al resincronizar).
  const aplicarAldeaDelServidor = useCallback((aldeaCargada) => {
    const aldeaMigrada = migrarInvestigacion({
      ...aldeaCargada,
      aldeanos: (aldeaCargada.aldeanos || []).map((aldeano, indice) => crearAldeanoVida(aldeano, indice, aldeaCargada)),
    });
    if (aldeaMigrada.ultimoGuardado) registrarGuardadoCorrecto(aldeaMigrada.ultimoGuardado);
    aldeanosStoreRef.current.setState((aldeaMigrada.aldeanos || []).map((aldeano, indice) => crearAldeanoVida(aldeano, indice, aldeaMigrada)));
    fijarAldea(aldeaMigrada);
  }, [fijarAldea]);

  // Un escenario o la vuelta a la real: nada de lo anterior (informe, resumen, mensaje) debe seguir en pantalla.
  const cambiarDeAldea = useCallback((aldeaNueva, conRespaldo) => {
    aplicarAldeaDelServidor(aldeaNueva);
    setTieneRespaldo(conRespaldo);
    setCambiosDeAldea((cambios) => cambios + 1);
    setProgresoInactivo(null);
    setResumenTiempo(null);
    setResumenOffline(null);
    setMensaje('');
    setError('');
  }, [aplicarAldeaDelServidor]);

  // Vuelve a pedir la aldea; si había una ausencia pendiente, el servidor la acredita y el informe se actualiza.
  const recargarAldea = useCallback(async (tokenActual, limite = new Promise(() => {})) => {
    const pedidaEn = Date.now();
    const datos = await Promise.race([apiFetch('/aldea', { token: tokenActual }), limite]);
    if (tokenRef.current !== tokenActual) return; // Se cerró la sesión (o cambió) durante la espera.
    aplicarAldeaDelServidor(datos.aldea);
    // Otro teléfono pudo cargar un escenario o volver a la aldea real.
    setTieneRespaldo(Boolean(datos.tieneRespaldo));
    if (ausenciaRef.current.pendientes > 0) {
      setResumenTiempo(datos.resumenTiempo || null);
      setResumenOffline(datos.resumenOffline || null);
    }
    // Si la app se volvió a ocultar mientras esperaba, ese rato es posterior a lo que acreditó el servidor.
    ausenciaRef.current = {
      ...alVolver({ ...SIN_AUSENCIA, ocultoDesde: pedidaEn }, Date.now()),
      ocultoDesde: ausenciaRef.current.ocultoDesde,
    };
  }, [aplicarAldeaDelServidor]);

  useEffect(() => {
    if (!token) return;
    const iniciarCarga = () => setCargandoAldea(true);
    const temporizadorCarga = setTimeout(iniciarCarga, 0);
    let activo = true;
    conReintentos(() => apiFetch('/aldea', { token }), { alEstado: (estado) => activo && setConexionAldea(estado), cancelado: () => !activo })
      .then(({ aldea: aldeaCargada, progresoInactivo, resumenTiempo, resumenOffline, tieneRespaldo: respaldo }) => {
        if (!activo) return;
        aplicarAldeaDelServidor(aldeaCargada);
        setTieneRespaldo(Boolean(respaldo));
        setResumenTiempo(resumenTiempo || null);
        setResumenOffline(resumenOffline || null);
        const ganancias = Object.entries(progresoInactivo || {});
        if (ganancias.length) setProgresoInactivo(progresoInactivo);
        // progresoInactivo también trae objetos (p. ej. resumenOffline): el mensaje solo lista recursos numéricos.
        const recursosGanados = ganancias.filter(([, cantidad]) => typeof cantidad === 'number' && cantidad > 0);
        if (recursosGanados.length) setMensaje(`Mientras no jugabas generaste: ${recursosGanados.map(([recurso, cantidad]) => `+${Math.round(cantidad * 10) / 10} ${recurso}`).join(', ')}`);
      })
      .catch((e) => {
        // Sin red o servidor despertando ya se reintentaron; aquí solo llegan errores definitivos.
        if (!activo) return;
        const mensaje = String(e.message || '').toLowerCase();
        setError(mensaje.includes('401') || mensaje.includes('token') || mensaje.includes('autoriz') ? 'Tu sesión expiró. Inicia sesión de nuevo.' : e.message);
        if (mensaje.includes('401') || mensaje.includes('token') || mensaje.includes('autoriz')) cerrarSesion();
      })
      .finally(() => {
        if (!activo) return;
        setCargandoAldea(false);
        setVerificandoSesion(false);
      });
    return () => {
      activo = false;
      clearTimeout(temporizadorCarga);
      // Al salir de la sesión se suelta la aldea: si quedara en memoria, el autoguardado la escribiría
      // en la cuenta que entre después, mientras la suya todavía carga.
      hayGuardadoPendiente.current = false;
      fijarAldea(null);
    };
  }, [token, cerrarSesion, setVerificandoSesion, aplicarAldeaDelServidor, fijarAldea]);

  const guardar = useCallback(async (aldeaActualizada, tokenActual, { automatico = false } = {}) => {
    if (!automatico) guardadoRechazadoRef.current = false;
    if (automatico && guardadoRechazadoRef.current) return false;
    if (escenarioEnCursoRef.current) {
      hayGuardadoPendiente.current = true;
      return false;
    }
    if (guardadosEnCursoRef.current > 0) {
      hayGuardadoPendiente.current = true;
      return false;
    }
    guardadosEnCursoRef.current += 1;
    try {
      const aldeaNormalizada = prepararAldeaParaGuardar(aldeaActualizada);
      for (let intento = 1; intento <= 3; intento += 1) {
        try {
          await apiFetch('/aldea', { method: 'PUT', token: tokenActual, body: {
            ...aldeaNormalizada,
            segundosSinAcreditar: segundosSinAcreditar(ausenciaRef.current, Date.now()),
          } });
          setError('');
          hayGuardadoPendiente.current = false;
          guardadoRechazadoRef.current = false;
          return true;
        } catch (e) {
          if (esErrorCliente(e)) {
            guardadoRechazadoRef.current = true;
            hayGuardadoPendiente.current = false;
            const detalle = e.detalle ? `: ${e.detalle}` : '';
            if (__DEV__) console.error('Error al guardar la aldea', e.status, detalle);
            setError(__DEV__ ? `${e.message}${detalle}` : 'No se pudo guardar la aldea.');
            // Antes el autoguardado quedaba apagado para siempre mientras el juego seguía avanzando, y al
            // recargar se perdía todo ese tiempo. Ahora se vuelve al último estado válido del servidor
            // (se pierden como mucho los ~5 s de este guardado) y el autoguardado continúa.
            // 401 queda fuera: lo resuelve el flujo de sesión.
            if (e.status !== 401) {
              try {
                await recargarAldea(tokenActual);
                setMensaje('La aldea se resincronizó con el servidor.');
              } catch {
                // Sin conexión: el próximo autoguardado lo volverá a intentar.
              } finally {
                guardadoRechazadoRef.current = false;
              }
            }
            return false;
          }
          setError(`Sin conexión, reintentando...`);
          if (debeReintentarGuardado(e, intento)) await new Promise((resolve) => setTimeout(resolve, 1500));
        }
      }
      hayGuardadoPendiente.current = true;
      return false;
    } finally {
      guardadosEnCursoRef.current -= 1;
    }
  }, [recargarAldea]);

  // Hace `accion` sin guardados en curso ni autoguardado: uno a mitad de camino pisaría lo que ella cambia en
  // el servidor. Si ya hay otra acción así, espera su turno.
  const conGuardadoEnPausa = useCallback(async (accion) => {
    while (escenarioEnCursoRef.current) await esperar(25);
    escenarioEnCursoRef.current = true;
    try {
      while (guardadosEnCursoRef.current > 0) await esperar(25);
      return await accion();
    } finally {
      escenarioEnCursoRef.current = false;
    }
  }, []);

  const importarPartida = useCallback(async (partida) => {
    const { aldea: aldeaImportada } = await apiFetch('/aldea/importar', {
      method: 'POST',
      token,
      body: { aldea: partida },
    });
    const aldeaPreparada = migrarInvestigacion({
      ...aldeaImportada,
      aldeanos: (aldeaImportada.aldeanos || []).map((aldeano, indice) => (
        crearAldeanoVida(aldeano, indice, aldeaImportada)
      )),
    });
    aldeaRef.current = aldeaPreparada;
    aldeanosStoreRef.current.setState(aldeaPreparada.aldeanos || []);
    setAldea(aldeaPreparada);
    setError('');
    return aldeaPreparada;
  }, [token]);

  const simularPasos = useCallback((estadoInicial, cantidad) => {
    let estado = estadoInicial;
    for (let paso = 0; paso < cantidad; paso += 1) {
      const simulado = simularPasoActivo(estado, catalogoRef.current);
      const tecnologiaCompletada = Object.keys(simulado.tecnologias || {}).find((id) => (
        Number(simulado.tecnologias[id] || 0) > Number(estado.tecnologias?.[id] || 0)
      ));
      if (tecnologiaCompletada) {
        const nombre = catalogoRef.current?.arbol?.find((nodo) => nodo.id === tecnologiaCompletada)?.nombre || tecnologiaCompletada;
        setMensaje(`Investigación completada: ${nombre}.`);
      }
      // Las entregas de la escena ya no suman recursos (se contaban aparte de la producción por oficio
      // y sin tope de capacidad, lo que podía hacer que el servidor rechazara el guardado).
      const recursos = { ...simulado.recursos };

      let aldeanos = simulado.aldeanos.map((aldeano) => ({ ...aldeano }));
      let umbralPoblacion = estado.umbralPoblacion;
      const factorCrecimiento = catalogoRef.current?.factorCrecimientoUmbral ?? 1.6;
      if (aldeanos.length < estado.poblacionMaxima && recursos.comida >= umbralPoblacion) {
        recursos.comida = Math.round((recursos.comida - umbralPoblacion) * 10) / 10;
        umbralPoblacion = Math.round(umbralPoblacion * factorCrecimiento * 10) / 10;
        const semilla = semillaDe(String(estado._id ?? estado.id ?? 'aldea'));
        const numeroLlegada = aldeanos.length;
        // Sin repetir el nombre de alguien vivo (antes podían quedar dos «Lucas» iguales).
        const nombreNuevo = nombreLibre(aleatorio(semilla, `nombre:${numeroLlegada}`), aldeanos.map((aldeano) => aldeano.nombre));
        const rasgos = Object.keys(catalogoRef.current?.rasgosAldeano || { polivalente: {} });
        aldeanos = [...aldeanos, {
          nombre: nombreNuevo,
          x: 400,
          y: 300,
          trabajo: 'libre',
          modoTrabajo: 'automatico',
          rasgo: rasgos[Math.floor(aleatorio(semilla, `rasgo:${numeroLlegada}`) * rasgos.length)],
          estado: 'buscando_arbol',
          pensamientoActual: '¡Recién llegado!',
          objetivoEdificioId: null,
        }];
        const entradaLlegada = {
          anio: Number(simulado.ciclo?.dia || 1),
          tipo: 'aldeano',
          texto: `Llegó ${nombreNuevo}`,
        };
        simulado.cronica = [...(simulado.cronica || []), entradaLlegada].slice(-50);
        setMensaje(`¡${nombreNuevo} se unió a la aldea!`);
      }
      estado = { ...simulado, recursos, aldeanos, umbralPoblacion };
      if (aldeanos.length > simulado.aldeanos.length) {
        estado = incrementarContador(estado, 'aldeanosLlegados');
        estado = aplicarLogros(estado, catalogoRef.current?.logros);
      }
    }
    return estado;
  }, [setMensaje]);

  // Ubicación (GPS): se guarda por su propia ruta (servicios/ubicacion.js); aquí solo se refleja en el estado.
  const aplicarUbicacion = useCallback((ubicacion) => {
    const actual = aldeaRef.current;
    if (!actual) return;
    const actualizada = { ...actual, ubicacion: ubicacion || undefined };
    aldeaRef.current = actualizada;
    setAldea(actualizada);
  }, []);

  // true cuando el servidor ya sabe que la aldea es de demostración (rechaza guardados con otra marca).
  const marcarDemo = useCallback(async () => {
    if (!aldeaRef.current) return false;
    if (aldeaRef.current.marcaDemo) return true;
    try {
      return await conGuardadoEnPausa(async () => {
        await apiFetch('/aldea/marca-demo', { method: 'POST', token });
        if (tokenRef.current !== token || !aldeaRef.current) return false;
        fijarAldea({ ...aldeaRef.current, marcaDemo: true });
        return true;
      });
    } catch (e) {
      setError(`No se pudo activar el modo demo: ${e.message}`);
      return false;
    }
  }, [token, conGuardadoEnPausa, fijarAldea]);

  // `accion` recibe la aldea ya marcada y devuelve { aldea, texto }. Si no se pudo marcar, no se aplica nada.
  const guardarAccionDemo = useCallback(async (accion) => {
    if (!await marcarDemo() || !aldeaRef.current) return null;
    const { aldea: aldeaActualizada, texto } = accion(aldeaRef.current);
    const textoDemo = `${texto} (demo)`;
    const repeticiones = (aldeaActualizada.cronica || []).filter((entrada) => (
      entrada.tipo === 'demo'
      && (entrada.texto === textoDemo || entrada.texto.startsWith(`${textoDemo} #`))
    )).length;
    const aldeaDemo = {
      ...aldeaActualizada,
      cronica: [...(aldeaActualizada.cronica || []), {
        anio: Number(aldeaActualizada.ciclo?.dia || 1),
        tipo: 'demo',
        texto: `${textoDemo}${repeticiones ? ` #${repeticiones + 1}` : ''}`,
      }].slice(-50),
    };
    fijarAldea(aldeaDemo);
    const guardado = await guardar(aldeaDemo, token);
    if (!guardado) hayGuardadoPendiente.current = true;
    return aldeaDemo;
  }, [marcarDemo, fijarAldea, guardar, token]);

  const siguienteEstacion = useCallback(() => guardarAccionDemo((actual) => {
    const aldeaNueva = simularPasos(actual, estacionEn(actual.ciclo?.segundos || 0).restante);
    return { aldea: aldeaNueva, texto: `Comenzó ${estacionEn(aldeaNueva.ciclo.segundos).id}` };
  }), [guardarAccionDemo, simularPasos]);

  const forzarCambioEdad = useCallback(() => guardarAccionDemo((actual) => (
    { aldea: forzarSiguienteEdad(actual, catalogoRef.current || {}), texto: 'Se forzó el cambio de edad' }
  )), [guardarAccionDemo]);

  const dispararEventoAnual = useCallback(() => guardarAccionDemo((actual) => {
    const aldeaNueva = dispararEventoDelAnio(actual, catalogoRef.current || {});
    const nombresEvento = {
      bestias: 'Bestias en el lindero',
      helada: 'Helada invernal',
      recaudador: 'Recaudador del camino',
      incendio: 'Incendio',
    };
    return { aldea: aldeaNueva, texto: `Evento del año: ${nombresEvento[aldeaNueva.eventoNocturno.tipo]}` };
  }), [guardarAccionDemo]);

  const aldeaIniciada = Boolean(aldea);

  useEffect(() => {
    if (!aldeaIniciada) return undefined;
    const intervalo = setInterval(() => {
      const actual = aldeaRef.current;
      if (!actual) return;
      const ahora = Date.now();
      const anterior = ultimoTickAldeanosRef.current || ahora - 100;
      const delta = Math.min(0.2, Math.max(0.05, (ahora - anterior) / 1000));
      ultimoTickAldeanosRef.current = ahora;
      simularAldeanos(aldeanosStoreRef.current, {
        edificios: actual.edificios || [],
        semilla: semillaDe(String(actual._id ?? actual.id ?? 'aldea')),
        mapa: mapaDe(nivelExpansion(actual.aldeanos?.length || 0)),
        recursos: actual.recursos || {},
        hora: actual.ciclo?.segundos || 0,
        eventos: { bestias: actual.eventoNocturno?.tipo === 'bestias' ? 1 : 0 },
        random: (semilla) => aleatorio(semillaDe(String(semilla)), String(Date.now() % 1000)) * 10 - 5,
      }, delta);
    }, 100);
    return () => clearInterval(intervalo);
  }, [aldeaIniciada]);

  const aldeanosPersistidos = (aldea?.aldeanos || [])
    .map((aldeano) => `${aldeano.id || aldeano._id}:${aldeano.trabajo}`)
    .join('|');
  useEffect(() => {
    if (!aldea) return;
    const runtime = new Map(aldeanosStoreRef.current.getState().map((aldeano) => [String(aldeano.id), aldeano]));
    const sincronizados = (aldea.aldeanos || []).map((aldeano, indice) => {
      const actual = runtime.get(String(aldeano._id || aldeano.id || `aldeano-${indice}`));
      if (!actual) return crearAldeanoVida(aldeano, indice, aldea);
      return sincronizarAldeanoConVida(aldeano, actual, indice, aldea);
    });
    aldeanosStoreRef.current.setState(sincronizados.map((aldeano, indice) => crearAldeanoVida(aldeano, indice, aldea)));
  }, [aldeaIniciada, aldeanosPersistidos]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!aldeaIniciada || !catalogo) return undefined;
    const intervalo = setInterval(() => {
      const actual = aldeaRef.current;
      if (!actual) return;
      const pasos = pasosPorTickDemo(modoDemo, velocidadDemo);
      const actualizada = anotarLibro(simularPasos(actual, pasos), catalogoRef.current);
      aldeaRef.current = actualizada;
      hayGuardadoPendiente.current = true;
      setAldea(actualizada);
    }, 1000);
    return () => clearInterval(intervalo);
  }, [aldeaIniciada, catalogo, modoDemo, velocidadDemo, simularPasos]);

  const prepararGuardado = useCallback(() => {
    const runtime = new Map(aldeanosStoreRef.current.getState().map((aldeano) => [String(aldeano.id), aldeano]));
    return prepararAldeaParaGuardar({
      ...aldeaRef.current,
      aldeanos: (aldeaRef.current.aldeanos || []).map((aldeano, indice) => {
        const vivo = runtime.get(String(aldeano._id || aldeano.id || `aldeano-${indice}`));
        return vivo ? {
          ...aldeano,
          necesidades: vivo.necesidades,
          edad: vivo.edad,
          edadAnios: vivo.edadAnios ?? aldeano.edadAnios,
          esperanza: vivo.esperanza ?? aldeano.esperanza,
          rasgos: vivo.rasgos,
          profesion: profesionDeTrabajo(aldeano.trabajo),
        } : aldeano;
      }),
    });
  }, []);

  const aplicarEscenario = useCallback(async (escenario) => {
    // El respaldo sale de lo que hay en el servidor: antes se sube lo último de la aldea real. Si no se pudo,
    // no se reemplaza: se perdería lo que falta subir.
    // guardar() también da false si ya hay otro en curso: primero se espera a que termine.
    while (guardadosEnCursoRef.current > 0) await esperar(25);
    if (!tieneRespaldo && aldeaRef.current && !await guardar(prepararGuardado(), token)) {
      throw new Error('No se pudo guardar tu aldea. Inténtalo con conexión.');
    }
    return conGuardadoEnPausa(async () => {
      const { aldea: aldeaEscenario, tieneRespaldo: respaldo } = await apiFetch('/aldea/escenario', {
        method: 'POST',
        token,
        body: { escenario },
      });
      if (tokenRef.current !== token) return null; // Se cerró la sesión (o cambió) durante la espera.
      cambiarDeAldea(aldeaEscenario, Boolean(respaldo));
      hayGuardadoPendiente.current = false;
      return aldeaEscenario;
    });
  }, [token, tieneRespaldo, guardar, prepararGuardado, conGuardadoEnPausa, cambiarDeAldea]);

  // «Volver a mi aldea»: el servidor reemplaza el escenario por la aldea real guardada.
  const restaurarAldea = useCallback(() => conGuardadoEnPausa(async () => {
    const { aldea: aldeaReal } = await apiFetch('/aldea/restaurar', { method: 'POST', token, body: {} });
    if (tokenRef.current !== token) return null;
    cambiarDeAldea(aldeaReal, false);
    hayGuardadoPendiente.current = false;
    return aldeaReal;
  }), [token, conGuardadoEnPausa, cambiarDeAldea]);

  // Guarda lo último y pide la aldea con la ausencia acreditada. La pantalla de carga evita que el jugador
  // haga algo entre el guardado y la respuesta (se perdería) y, al cerrarse, muestra «Mientras no estabas».
  const acreditarAusencia = useCallback(async () => {
    if (escenarioEnCursoRef.current) return;
    let temporizador;
    let bloqueado = false;
    const limite = new Promise((_, rechazar) => {
      temporizador = setTimeout(() => rechazar(new Error('El servidor tardó demasiado.')), LIMITE_ACREDITAR_MS);
    });
    ausenciaRef.current = { ...ausenciaRef.current, reintentarDesde: Date.now() + ESPERA_REINTENTO_ACREDITAR_MS };
    setAcreditando(true);
    try {
      const guardado = await Promise.race([guardar(prepararGuardado(), token, { automatico: true }), limite]);
      if (!guardado || escenarioEnCursoRef.current) return;
      // Un autoguardado durante el GET pisaría la aldea ya acreditada (mismo bloqueo que los escenarios).
      escenarioEnCursoRef.current = true;
      bloqueado = true;
      await recargarAldea(token, limite);
    } catch {
      // La ausencia sigue pendiente: los guardados la declaran y se reintenta pasada la espera.
    } finally {
      clearTimeout(temporizador);
      if (bloqueado) escenarioEnCursoRef.current = false;
      setAcreditando(false);
    }
  }, [token, guardar, prepararGuardado, recargarAldea]);

  const autoguardar = useCallback(async () => {
    if (!hayGuardadoPendiente.current || !aldeaRef.current || guardadoRechazadoRef.current) return;
    hayGuardadoPendiente.current = false;
    const guardado = await guardar(prepararGuardado(), token, { automatico: true });
    // Solo tras un guardado correcto: así se sabe que hay red y que el servidor está despierto.
    if (guardado && debeAcreditar(ausenciaRef.current, Date.now())) await acreditarAusencia();
  }, [token, guardar, prepararGuardado, acreditarAusencia]);

  useEffect(() => {
    if (!token) return undefined;
    const intervalo = setInterval(autoguardar, 5000);
    return () => clearInterval(intervalo);
  }, [token, autoguardar]);

  // En la web, «segundo plano» es la pestaña oculta: el navegador frena los temporizadores (hasta un tick por
  // minuto) pero no los detiene. El servidor descuenta lo que la aldea avanzó, así que no se cobra dos veces.
  // Con el modo demostración abierto pero sin marcar, la aldea sigue siendo la real y su ausencia cuenta.
  const enDemostracion = tieneRespaldo || (modoDemo && Boolean(aldea?.marcaDemo));
  useEffect(() => {
    if (!token || enDemostracion) return undefined;
    const suscripcion = AppState.addEventListener('change', (estado) => {
      if (estado === 'background') {
        ausenciaRef.current = { ...ausenciaRef.current, ocultoDesde: Date.now() };
      } else if (estado === 'active') {
        ausenciaRef.current = alVolver(ausenciaRef.current, Date.now());
      } else return;
      hayGuardadoPendiente.current = true;
      autoguardar();
    });
    return () => {
      suscripcion.remove();
      ausenciaRef.current = SIN_AUSENCIA;
    };
  }, [token, enDemostracion, autoguardar]);

  return {
    aldea, setAldea: fijarAldea, aldeaRef, catalogo, setCatalogo, catalogoRef, costosMejora, setCostosMejora,
    cargandoAldea, acreditando, conexion: conexionAldea || conexionCatalogo, hayGuardadoPendiente, error, setError, mensaje, setMensaje, progresoInactivo,
    setProgresoInactivo, resumenTiempo, setResumenTiempo, resumenOffline, setResumenOffline, guardar,
    aplicarEscenario, restaurarAldea, tieneRespaldo,
    sesionAldea: `${cambiosDeAldea}:${tieneRespaldo ? 'demo' : 'real'}`,
    importarPartida, marcarDemo, aplicarUbicacion, siguienteEstacion, forzarCambioEdad, dispararEventoAnual,
  };
}
