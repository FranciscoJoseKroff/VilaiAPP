import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { apiFetch } from '../api/client';
import { conReintentos } from '../api/reintentos';
import {
  dispararEventoDelAnio,
  forzarSiguienteEdad,
  pasosPorTickDemo,
  simularPasoActivo,
} from '../game/simulation';
import { SIN_AUSENCIA, alOcultar, alVolver, debeAcreditar, latir, segundosSinAcreditar } from '../game/ausencia';
import { migrarInvestigacion } from '../game/migracionInvestigacion';
import { anotarLibro } from '../game/libro';
import { incrementarContador } from '../game/estadisticas.js';
import { aplicarLogros } from '../game/logros.js';
import { estacionEn, semillaDe, aleatorio } from '../game/tiempo';
import { asegurarAldeaVida } from '../game/cicloVida';
import { crearLlegada } from '../game/llegada';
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
// Una carga más corta que esto no se muestra: la capa solo parpadeaba.
const ESPERA_CARGA_VISIBLE_MS = 400;
// Identifica esta ventana ante el servidor. Nace al cargar la página: duplicar una pestaña o recargarla da otro.
// No usa crypto.randomUUID porque no existe en http por IP local ni en Android; no es parte de la simulación.
const ID_VENTANA = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
// Con ?ventana el servidor le da el mando a esta ventana. Pedir '/aldea' a secas no lo cambia.
const RUTA_TOMAR_MANDO = `/aldea?ventana=${ID_VENTANA}`;
const SESION_EXPIRADA = 'Tu sesión expiró. Inicia sesión de nuevo.';
const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function useAldea(token, setVerificandoSesion, cerrarSesion, velocidadDemo = 1, modoDemo = false) {
  const [catalogo, setCatalogo] = useState(null);
  const [aldea, setAldea] = useState(null);
  const [costosMejora, setCostosMejora] = useState({});
  const [cargandoAldea, setCargandoAldea] = useState(true);
  // true mientras el servidor acredita una ausencia: la carga va encima, sin sacar al jugador de su pestaña.
  const [acreditando, setAcreditando] = useState(false);
  const [cargaVisible, setCargaVisible] = useState(false);
  // true cuando otra ventana tiene el mando: esta no simula ni guarda hasta que el jugador elija «Jugar aquí».
  const [otraVentana, setOtraVentana] = useState(false);
  const otraVentanaRef = useRef(false);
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

  const fijarOtraVentana = useCallback((valor) => {
    otraVentanaRef.current = valor;
    setOtraVentana(valor);
    hayGuardadoPendiente.current = false;
    setError('');
  }, []);

  // Todo lo que cambia la aldea en el servidor dice de qué ventana viene. Si otra tiene el mando, esta se pausa;
  // si la sesión venció, se vuelve al ingreso: seguir jugando sin guardar perdería todo lo hecho desde aquí.
  const enviarCambio = useCallback(async (ruta, { method = 'POST', token: tokenActual, body }) => {
    try {
      return await apiFetch(ruta, { method, token: tokenActual, body: { ...body, ventana: ID_VENTANA } });
    } catch (e) {
      // Una respuesta atrasada de la cuenta anterior no debe tocar a la actual.
      if (tokenRef.current === tokenActual) {
        if (e.codigo === 'otra-ventana') fijarOtraVentana(true);
        else if (e.status === 401) cerrarSesion(SESION_EXPIRADA);
      }
      throw e;
    }
  }, [fijarOtraVentana, cerrarSesion]);

  // Vuelve a pedir la aldea; si había una ausencia pendiente, el servidor la acredita y el informe se actualiza.
  const recargarAldea = useCallback(async (tokenActual, limite = new Promise(() => {}), tomarMando = false) => {
    const pedidaEn = Date.now();
    const datos = await Promise.race([apiFetch(tomarMando ? RUTA_TOMAR_MANDO : '/aldea', { token: tokenActual }), limite]);
    if (tokenRef.current !== tokenActual) return; // Se cerró la sesión (o cambió) durante la espera.
    if (tomarMando) {
      // Lo que hizo la otra ventana no se avisa uno por uno: se empieza como al abrir la app.
      cambiarDeAldea(datos.aldea, Boolean(datos.tieneRespaldo));
    } else {
      aplicarAldeaDelServidor(datos.aldea);
      // Otro teléfono pudo cargar un escenario o volver a la aldea real.
      setTieneRespaldo(Boolean(datos.tieneRespaldo));
    }
    if (tomarMando || ausenciaRef.current.pendientes > 0) {
      setResumenTiempo(datos.resumenTiempo || null);
      setResumenOffline(datos.resumenOffline || null);
    }
    // Si la app se volvió a ocultar mientras esperaba, ese rato es posterior a lo que acreditó el servidor.
    ausenciaRef.current = {
      ...alVolver({ ...SIN_AUSENCIA, ocultoDesde: pedidaEn }, Date.now()),
      ocultoDesde: ausenciaRef.current.ocultoDesde,
    };
  }, [aplicarAldeaDelServidor, cambiarDeAldea]);

  useEffect(() => {
    if (!token) return;
    const iniciarCarga = () => setCargandoAldea(true);
    const temporizadorCarga = setTimeout(iniciarCarga, 0);
    let activo = true;
    conReintentos(() => apiFetch(RUTA_TOMAR_MANDO, { token }), { alEstado: (estado) => activo && setConexionAldea(estado), cancelado: () => !activo })
      .then(({ aldea: aldeaCargada, progresoInactivo, resumenTiempo, resumenOffline, tieneRespaldo: respaldo }) => {
        if (!activo) return;
        aplicarAldeaDelServidor(aldeaCargada);
        setTieneRespaldo(Boolean(respaldo));
        setResumenTiempo(resumenTiempo || null);
        setResumenOffline(resumenOffline || null);
        // Lo ganado lo cuenta GameFeedback (informe o aviso breve).
        if (Object.keys(progresoInactivo || {}).length) setProgresoInactivo(progresoInactivo);
      })
      .catch((e) => {
        // Sin red o servidor despertando ya se reintentaron; aquí solo llegan errores definitivos.
        if (!activo) return;
        if (e.status === 401) cerrarSesion(SESION_EXPIRADA);
        else setError(e.message);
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
      fijarOtraVentana(false);
      fijarAldea(null);
    };
  }, [token, cerrarSesion, setVerificandoSesion, aplicarAldeaDelServidor, fijarAldea, fijarOtraVentana]);

  const guardar = useCallback(async (aldeaActualizada, tokenActual, { automatico = false } = {}) => {
    if (otraVentanaRef.current) return false;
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
          await enviarCambio('/aldea', { method: 'PUT', token: tokenActual, body: {
            ...aldeaNormalizada,
            breve: true, // La respuesta no se usa: que no traiga la aldea de vuelta.
            segundosSinAcreditar: segundosSinAcreditar(ausenciaRef.current, Date.now()),
          } });
          setError('');
          hayGuardadoPendiente.current = false;
          guardadoRechazadoRef.current = false;
          return true;
        } catch (e) {
          // Ya está en pausa. No se vuelve a pedir la aldea: las dos ventanas se quitarían el mando sin parar.
          // Con 401 tampoco, ni se apaga el autoguardado: quedaría apagado para quien entre después.
          if (e.codigo === 'otra-ventana' || e.status === 401) return false;
          if (esErrorCliente(e)) {
            guardadoRechazadoRef.current = true;
            hayGuardadoPendiente.current = false;
            const detalle = e.detalle ? `: ${e.detalle}` : '';
            if (__DEV__) console.error('Error al guardar la aldea', e.status, detalle);
            setError(__DEV__ ? `${e.message}${detalle}` : 'No se pudo guardar la aldea.');
            // Antes el autoguardado quedaba apagado para siempre mientras el juego seguía avanzando, y al
            // recargar se perdía todo ese tiempo. Ahora se vuelve al último estado válido del servidor
            // (se pierden como mucho los ~5 s de este guardado) y el autoguardado continúa.
            try {
              await recargarAldea(tokenActual);
              setMensaje('La aldea se resincronizó con el servidor.');
            } catch {
              // Sin conexión: el próximo autoguardado lo volverá a intentar.
            } finally {
              guardadoRechazadoRef.current = false;
            }
            return false;
          }
          setError('Sin conexión: no cierres esta pestaña');
          if (debeReintentarGuardado(e, intento)) await new Promise((resolve) => setTimeout(resolve, 1500));
        }
      }
      hayGuardadoPendiente.current = true;
      return false;
    } finally {
      guardadosEnCursoRef.current -= 1;
    }
  }, [recargarAldea, enviarCambio]);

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

  // «Jugar aquí»: toma el mando y sigue con lo último que guardó la otra ventana. Si falla, sigue en pausa.
  const retomarMando = useCallback(() => conGuardadoEnPausa(async () => {
    let temporizador;
    const limite = new Promise((_, rechazar) => {
      temporizador = setTimeout(() => rechazar(new Error('El servidor tardó demasiado.')), LIMITE_ACREDITAR_MS);
    });
    try {
      await recargarAldea(token, limite, true);
      if (tokenRef.current === token) fijarOtraVentana(false);
    } catch (e) {
      if (e.status !== 401) throw e;
      if (tokenRef.current === token) cerrarSesion(SESION_EXPIRADA); // Venció en pausa: reintentar no serviría.
    } finally {
      clearTimeout(temporizador);
    }
  }), [token, conGuardadoEnPausa, recargarAldea, fijarOtraVentana, cerrarSesion]);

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
        const llegada = crearLlegada({ ...simulado, aldeanos }, Object.keys(catalogoRef.current?.rasgosAldeano || { polivalente: {} }));
        const nombreNuevo = llegada.nombre;
        // Completa sus datos (edad, padres, carácter) ya: la pantalla se dibuja antes del próximo tick.
        aldeanos = asegurarAldeaVida({ ...simulado, aldeanos: [...aldeanos, llegada] }).aldeanos;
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
        await enviarCambio('/aldea/marca-demo', { token });
        if (tokenRef.current !== token || !aldeaRef.current) return false;
        fijarAldea({ ...aldeaRef.current, marcaDemo: true });
        return true;
      });
    } catch (e) {
      setError(`No se pudo activar el modo demo: ${e.message}`);
      return false;
    }
  }, [token, conGuardadoEnPausa, fijarAldea, enviarCambio]);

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

  // Lo jugado sin red solo está en esta pestaña: el navegador pregunta antes de cerrarla o recargarla.
  const sinGuardar = error.startsWith('Sin conexión');
  useEffect(() => {
    if (Platform.OS !== 'web' || !sinGuardar) return undefined;
    const preguntar = (evento) => { evento.preventDefault(); evento.returnValue = true; };
    window.addEventListener('beforeunload', preguntar);
    return () => window.removeEventListener('beforeunload', preguntar);
  }, [sinGuardar]);

  // Con el modo demostración abierto pero sin marcar, la aldea sigue siendo la real y su ausencia cuenta.
  const enDemostracion = tieneRespaldo || (modoDemo && Boolean(aldea?.marcaDemo));
  const aldeaIniciada = Boolean(aldea);
  const enMarcha = aldeaIniciada && !otraVentana;

  useEffect(() => {
    if (!enMarcha) return undefined;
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
  }, [enMarcha]);

  const aldeanosPersistidos = (aldea?.aldeanos || [])
    .map((aldeano) => `${aldeano.id || aldeano._id}:${aldeano.trabajo}:${aldeano.edadAnios}`)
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
    if (!enMarcha || !catalogo) return undefined;
    const intervalo = setInterval(() => {
      const actual = aldeaRef.current;
      if (!actual) return;
      if (!enDemostracion) ausenciaRef.current = latir(ausenciaRef.current, Date.now());
      const pasos = pasosPorTickDemo(modoDemo, velocidadDemo);
      const actualizada = anotarLibro(simularPasos(actual, pasos), catalogoRef.current);
      aldeaRef.current = actualizada;
      hayGuardadoPendiente.current = true;
      setAldea(actualizada);
    }, 1000);
    return () => {
      clearInterval(intervalo);
      // En pausa no hay ticks: ese rato no es una ausencia.
      ausenciaRef.current = { ...ausenciaRef.current, latido: null };
    };
  }, [enMarcha, catalogo, modoDemo, velocidadDemo, enDemostracion, simularPasos]);

  const prepararGuardado = useCallback(() => {
    const runtime = new Map(aldeanosStoreRef.current.getState().map((aldeano) => [String(aldeano.id), aldeano]));
    return prepararAldeaParaGuardar({
      ...aldeaRef.current,
      aldeanos: (aldeaRef.current.aldeanos || []).map((aldeano, indice) => {
        const vivo = runtime.get(String(aldeano._id || aldeano.id || `aldeano-${indice}`));
        return vivo ? {
          ...aldeano,
          necesidades: vivo.necesidades,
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
      const { aldea: aldeaEscenario, tieneRespaldo: respaldo } = await enviarCambio('/aldea/escenario', {
        token,
        body: { escenario },
      });
      if (tokenRef.current !== token) return null; // Se cerró la sesión (o cambió) durante la espera.
      cambiarDeAldea(aldeaEscenario, Boolean(respaldo));
      hayGuardadoPendiente.current = false;
      return aldeaEscenario;
    });
  }, [token, tieneRespaldo, guardar, prepararGuardado, conGuardadoEnPausa, cambiarDeAldea, enviarCambio]);

  // «Volver a mi aldea»: el servidor reemplaza el escenario por la aldea real guardada.
  const restaurarAldea = useCallback(() => conGuardadoEnPausa(async () => {
    const { aldea: aldeaReal } = await enviarCambio('/aldea/restaurar', { token });
    if (tokenRef.current !== token) return null;
    cambiarDeAldea(aldeaReal, false);
    hayGuardadoPendiente.current = false;
    return aldeaReal;
  }), [token, conGuardadoEnPausa, cambiarDeAldea, enviarCambio]);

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
    const temporizadorCarga = setTimeout(() => setCargaVisible(true), ESPERA_CARGA_VISIBLE_MS);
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
      clearTimeout(temporizadorCarga);
      setCargaVisible(false);
      if (bloqueado) escenarioEnCursoRef.current = false;
      setAcreditando(false);
    }
  }, [token, guardar, prepararGuardado, recargarAldea]);

  const autoguardar = useCallback(async () => {
    if (otraVentanaRef.current || !hayGuardadoPendiente.current || !aldeaRef.current || guardadoRechazadoRef.current) return;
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
  useEffect(() => {
    if (!token || enDemostracion) return undefined;
    const suscripcion = AppState.addEventListener('change', (estado) => {
      if (estado === 'background') {
        ausenciaRef.current = alOcultar(ausenciaRef.current, Date.now());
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
    cargandoAldea, acreditando, cargaVisible, otraVentana, retomarMando, conexion: conexionAldea || conexionCatalogo, hayGuardadoPendiente, error, setError, mensaje, setMensaje, progresoInactivo,
    setProgresoInactivo, resumenTiempo, setResumenTiempo, resumenOffline, setResumenOffline, guardar,
    aplicarEscenario, restaurarAldea, tieneRespaldo,
    sesionAldea: `${cambiosDeAldea}:${tieneRespaldo ? 'demo' : 'real'}`,
    marcarDemo, aplicarUbicacion, siguienteEstacion, forzarCambioEdad, dispararEventoAnual,
  };
}
