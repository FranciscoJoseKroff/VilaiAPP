import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '../api/client';
import { conReintentos } from '../api/reintentos';
import {
  dispararEventoDelAnio,
  forzarSiguienteEdad,
  pasosPorTickDemo,
  simularPasoActivo,
} from '../game/simulation';
import { migrarInvestigacion } from '../game/migracionInvestigacion';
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

export function useAldea(token, setVerificandoSesion, cerrarSesion, velocidadDemo = 1, modoDemo = false) {
  const [catalogo, setCatalogo] = useState(null);
  const [aldea, setAldea] = useState(null);
  const [costosMejora, setCostosMejora] = useState({});
  const [cargandoAldea, setCargandoAldea] = useState(true);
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
  const aldeaRef = useRef(null);
  const catalogoRef = useRef(null);
  const hayGuardadoPendiente = useRef(false);
  const guardadosEnCursoRef = useRef(0);
  const guardadoRechazadoRef = useRef(false);
  const escenarioEnCursoRef = useRef(false);
  const aldeanosStoreRef = useRef(aldeanosStore);
  const ultimoTickAldeanosRef = useRef(0);

  useEffect(() => {
    aldeaRef.current = aldea;
  }, [aldea]);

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
    aldeaRef.current = aldeaMigrada;
    setAldea(aldeaMigrada);
  }, []);

  useEffect(() => {
    if (!token) return;
    const iniciarCarga = () => setCargandoAldea(true);
    const temporizadorCarga = setTimeout(iniciarCarga, 0);
    let activo = true;
    conReintentos(() => apiFetch('/aldea', { token }), { alEstado: (estado) => activo && setConexionAldea(estado), cancelado: () => !activo })
      .then(({ aldea: aldeaCargada, progresoInactivo, resumenTiempo, resumenOffline, tieneRespaldo: respaldo }) => {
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
        setCargandoAldea(false);
        setVerificandoSesion(false);
      });
    return () => {
      activo = false;
      clearTimeout(temporizadorCarga);
    };
  }, [token, cerrarSesion, setVerificandoSesion, aplicarAldeaDelServidor]);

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
          await apiFetch('/aldea', { method: 'PUT', token: tokenActual, body: aldeaNormalizada });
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
                const { aldea: aldeaServidor } = await apiFetch('/aldea', { token: tokenActual });
                aplicarAldeaDelServidor(aldeaServidor);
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
  }, [aplicarAldeaDelServidor]);

  const aplicarEscenario = useCallback(async (escenario) => {
    escenarioEnCursoRef.current = true;
    try {
      while (guardadosEnCursoRef.current > 0) {
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      const { aldea: aldeaEscenario, tieneRespaldo: respaldo } = await apiFetch('/aldea/escenario', {
        method: 'POST',
        token,
        body: { escenario },
      });
      setTieneRespaldo(Boolean(respaldo));
      aldeaRef.current = aldeaEscenario;
      setAldea(aldeaEscenario);
      return aldeaEscenario;
    } finally {
      hayGuardadoPendiente.current = false;
      escenarioEnCursoRef.current = false;
    }
  }, [token]);

  // «Volver a mi aldea»: el servidor reemplaza el escenario por la aldea real guardada.
  const restaurarAldea = useCallback(async () => {
    escenarioEnCursoRef.current = true;
    try {
      while (guardadosEnCursoRef.current > 0) {
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      const { aldea: aldeaReal } = await apiFetch('/aldea/restaurar', { method: 'POST', token, body: {} });
      aplicarAldeaDelServidor(aldeaReal);
      setTieneRespaldo(false);
      setError('');
      return aldeaReal;
    } finally {
      hayGuardadoPendiente.current = false;
      escenarioEnCursoRef.current = false;
    }
  }, [token, aplicarAldeaDelServidor]);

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

  const marcarDemo = useCallback(async () => {
    const actual = aldeaRef.current;
    if (!actual) return false;
    if (actual.marcaDemo) return true;
    try {
      await apiFetch('/aldea/marca-demo', { method: 'POST', token });
      const actualizada = { ...(aldeaRef.current || actual), marcaDemo: true };
      aldeaRef.current = actualizada;
      setAldea(actualizada);
      return true;
    } catch (e) {
      setError(`No se pudo activar el modo demo: ${e.message}`);
      return false;
    }
  }, [token]);

  const guardarAccionDemo = useCallback(async (aldeaActualizada, texto) => {
    const textoDemo = `${texto} (demo)`;
    const repeticiones = (aldeaActualizada.cronica || []).filter((entrada) => (
      entrada.tipo === 'demo'
      && (entrada.texto === textoDemo || entrada.texto.startsWith(`${textoDemo} #`))
    )).length;
    const aldeaDemo = {
      ...aldeaActualizada,
      marcaDemo: true,
      cronica: [...(aldeaActualizada.cronica || []), {
        anio: Number(aldeaActualizada.ciclo?.dia || 1),
        tipo: 'demo',
        texto: `${textoDemo}${repeticiones ? ` #${repeticiones + 1}` : ''}`,
      }].slice(-50),
    };
    aldeaRef.current = aldeaDemo;
    setAldea(aldeaDemo);
    const guardado = await guardar(aldeaDemo, token);
    if (!guardado) hayGuardadoPendiente.current = true;
    return aldeaDemo;
  }, [guardar, token]);

  const siguienteEstacion = useCallback(async () => {
    const actual = aldeaRef.current;
    if (!actual) return null;
    const restante = estacionEn(actual.ciclo?.segundos || 0).restante;
    const actualizada = simularPasos(actual, restante);
    const nombreEstacion = estacionEn(actualizada.ciclo.segundos).id;
    return guardarAccionDemo(actualizada, `Comenzó ${nombreEstacion}`);
  }, [guardarAccionDemo, simularPasos]);

  const forzarCambioEdad = useCallback(async () => {
    const actual = aldeaRef.current;
    if (!actual) return null;
    const actualizada = forzarSiguienteEdad(actual, catalogoRef.current || {});
    return guardarAccionDemo(actualizada, 'Se forzó el cambio de edad');
  }, [guardarAccionDemo]);

  const dispararEventoAnual = useCallback(async () => {
    const actual = aldeaRef.current;
    if (!actual) return null;
    const actualizada = dispararEventoDelAnio(actual, catalogoRef.current || {});
    const nombresEvento = {
      bestias: 'Bestias en el lindero',
      helada: 'Helada invernal',
      recaudador: 'Recaudador del camino',
    };
    return guardarAccionDemo(actualizada, `Evento del año: ${nombresEvento[actualizada.eventoNocturno.tipo]}`);
  }, [guardarAccionDemo]);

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
      const actualizada = simularPasos(actual, pasos);
      aldeaRef.current = actualizada;
      hayGuardadoPendiente.current = true;
      setAldea(actualizada);
    }, 1000);
    return () => clearInterval(intervalo);
  }, [aldeaIniciada, catalogo, modoDemo, velocidadDemo, simularPasos]);

  useEffect(() => {
    if (!token) return undefined;
    const intervalo = setInterval(() => {
      if (hayGuardadoPendiente.current && aldeaRef.current && !guardadoRechazadoRef.current) {
        hayGuardadoPendiente.current = false;
        const runtime = new Map(aldeanosStoreRef.current.getState().map((aldeano) => [String(aldeano.id), aldeano]));
        const aldeaParaGuardar = {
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
        };
        guardar(prepararAldeaParaGuardar(aldeaParaGuardar), token, { automatico: true });
      }
    }, 5000);
    return () => clearInterval(intervalo);
  }, [token, guardar]);

  return {
    aldea, setAldea, aldeaRef, catalogo, setCatalogo, catalogoRef, costosMejora, setCostosMejora,
    cargandoAldea, conexion: conexionAldea || conexionCatalogo, hayGuardadoPendiente, error, setError, mensaje, setMensaje, progresoInactivo,
    setProgresoInactivo, resumenTiempo, setResumenTiempo, resumenOffline, setResumenOffline, guardar,
    aplicarEscenario, restaurarAldea, tieneRespaldo, importarPartida, marcarDemo, aplicarUbicacion, siguienteEstacion, forzarCambioEdad, dispararEventoAnual,
  };
}
