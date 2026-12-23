import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, usePathname } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { theme } from '../../theme';
import { useGame } from '../context/GameContext';
import { useToast } from '../context/ToastContext';
import { useHapticsFeedback } from '../context/HapticsContext';
import { AppIcon, RESOURCE_ICONS, ResourceIcon } from './icons';
import { estacionEn } from '../game/tiempo';
import { cantidad } from '../game/format';
import { useSonido } from '../servicios/sonidos';
import { EventoModal, ICONOS_EVENTO, TITULOS_EVENTO } from './EventoModal';
import { armarInformeAusencia, avisoBreve, informePendiente } from '../game/informeAusencia';
import { avisoRelevo, fraseConocidos, frasePersona } from '../game/herederos';
import { nombreDeAldea } from '../game/nombres';
import { semillaAldea } from '../game/relatos';
import { VueloRecurso } from './VueloRecurso';
import { ContadorAnimado } from './ContadorAnimado';
import { CelebracionParticulas } from './CelebracionParticulas';
import { CLAVE_ULTIMA_VISITA } from '../hooks/useAuth';
import { useEscapeWeb } from '../hooks/useEscapeWeb';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useAcostado } from '../hooks/useAcostado';
import { useEscritorio } from '../hooks/useEscritorio';
import { celebrarEnEscena, sacudirEscena, TRAUMA } from '../game/sensacion';
import { nivelExpansion } from '../simulacion/trazado';

// `enPausa`: mientras hay una hoja del recorrido abierta no se abre ningún otro modal.
// Orden: hoja del recorrido → informe «Mientras no estabas» → evento del año (nunca dos a la vez).
// `porReclamar`: metas por cobrar, para el título de la pestaña del navegador.
export function GameFeedback({ enPausa = false, porReclamar = 0 }) {
  const game = useGame();
  const toast = useToast();
  const haptics = useHapticsFeedback();
  const sonido = useSonido();
  // Un mismo segundo puede traer varios avisos (llegada, logro, mapa que crece): solo el primero vibra y suena.
  const ultimoAviso = useRef({ vibracion: 0, sonido: 0 });
  const unaVez = useCallback((canal, accion) => {
    const ahora = Date.now();
    if (ahora - ultimoAviso.current[canal] < 400) return;
    ultimoAviso.current[canal] = ahora;
    accion();
  }, []);
  const ultimoMensaje = useRef('');
  const [offlineVisible, setOfflineVisible] = useState(false);
  const [informe, setInforme] = useState(null);
  const informeVisible = offlineVisible && !enPausa;
  const { aldeaRef, resumenOffline, resumenTiempo } = game;
  const logrosAnteriores = useRef(null);
  const logrosNotificados = useRef(new Set());
  const reliquiasAnteriores = useRef(null);
  const ultimaEdad = useRef(game.aldea?.edad?.id);
  const ultimoEventoPrevisto = useRef('');
  const ultimaEstacion = useRef(estacionEn(game.aldea?.ciclo?.segundos || 0).id);
  const [celebracion, setCelebracion] = useState(false);
  const edadIdActual = game.aldea?.edad?.id;
  const segundosActuales = game.aldea?.ciclo?.segundos || 0;
  const reliquiasActuales = game.aldea?.legado?.reliquias;
  // Expansión del mapa (trazado.js): avisa solo cuando sube, no al abrir una aldea ya grande.
  const nivelMapa = game.aldea ? nivelExpansion(game.aldea.aldeanos?.length || 0) : null;
  const ultimoNivelMapa = useRef(null);

  useEffect(() => {
    const logros = game.aldea?.logros;
    if (!Array.isArray(logros)) return;
    const idsActuales = new Set(logros.map((logro) => logro.id));
    const idsNuevos = logrosAnteriores.current === null
      ? []
      : [...idsActuales].filter((id) => !logrosAnteriores.current.has(id));
    logrosAnteriores.current = idsActuales;
    const logrosOffline = new Set(game.resumenOffline?.logrosDesbloqueados || []);
    const nombres = new Map((game.catalogo?.logros || []).map((logro) => [logro.id, logro.nombre]));
    // Con el informe completo los cuenta el informe; con un aviso breve o sin aviso, se cuentan aquí.
    const conInforme = armarInformeAusencia({ resumenTiempo, resumenOffline }).completo;
    const logrosCortosOffline = conInforme ? [] : [...logrosOffline].filter((id) => idsActuales.has(id));
    const notificar = [...new Set([
      ...idsNuevos.filter((id) => !logrosOffline.has(id)),
      ...logrosCortosOffline,
    ])].filter((id) => !logrosNotificados.current.has(id));
    notificar.forEach((id) => {
      logrosNotificados.current.add(id);
      toast.showToast(`¡Logro desbloqueado: ${nombres.get(id) || id}!`, 'success');
      unaVez('vibracion', haptics.success);
      unaVez('sonido', () => sonido.reproducir('edad nueva'));
    });
    if (notificar.length) {
      celebrarEnEscena();
      setTimeout(() => setCelebracion(true), 0);
    }
  }, [game.aldea?.logros, game.catalogo?.logros, game.resumenOffline?.logrosDesbloqueados, resumenOffline, resumenTiempo, toast, haptics, sonido, unaVez]);

  useEffect(() => {
    if (!edadIdActual) return;
    const edadId = edadIdActual;
    if (edadId && ultimaEdad.current && ultimaEdad.current !== edadId) {
      const edad = game.catalogo?.edades?.[edadId];
      if (edad) {
        toast.showToast(`Comienza ${edad.nombre}: ${edad.descripcion}`, 'info');
        unaVez('sonido', () => sonido.reproducir('edad nueva'));
        sacudirEscena(TRAUMA.edad);
        unaVez('vibracion', haptics.medium);
        setTimeout(() => setCelebracion(true), 0);
      }
    }
    ultimaEdad.current = edadId;

    const estacionId = estacionEn(segundosActuales).id;
    if (ultimaEstacion.current && ultimaEstacion.current !== estacionId) {
      const nombres = { primavera: 'la primavera', verano: 'el verano', otoño: 'el otoño', invierno: 'el invierno' };
      const efectos = { primavera: 'la cosecha florece', verano: 'la madera rinde más', otoño: 'la cosecha rinde más', invierno: 'la producción disminuye' };
      toast.showToast(`Llega ${nombres[estacionId]}: ${efectos[estacionId]}.`, 'info');
      unaVez('sonido', () => sonido.reproducir('evento'));
    }
    ultimaEstacion.current = estacionId;
  }, [edadIdActual, segundosActuales, game.catalogo, toast, haptics, sonido, unaVez]);

  useEffect(() => {
    if (nivelMapa == null) return;
    if (ultimoNivelMapa.current != null && nivelMapa > ultimoNivelMapa.current) {
      toast.showToast('La aldea crece hacia el este: se talan árboles y se abren lotes nuevos.', 'info');
      unaVez('sonido', () => sonido.reproducir('evento'));
    }
    ultimoNivelMapa.current = nivelMapa;
  }, [nivelMapa, toast, sonido, unaVez]);

  useEffect(() => {
    const previsto = game.aldea?.eventoPrevisto;
    if (!previsto?.tipo) {
      ultimoEventoPrevisto.current = '';
      return;
    }
    const clave = `${previsto.tipo}:${previsto.dia}`;
    if (ultimoEventoPrevisto.current === clave) return;
    ultimoEventoPrevisto.current = clave;
    const nombre = game.catalogo?.eventosNocturnos?.[previsto.tipo]?.nombre || previsto.tipo;
    toast.showToast(`Aviso de la torre: ${nombre} en ${Math.max(0, Number(previsto.segundosRestantes) || 0)} s.`, 'warning');
    unaVez('vibracion', haptics.medium);
  }, [game.aldea?.eventoPrevisto, game.catalogo?.eventosNocturnos, toast, haptics, unaVez]);

  useEffect(() => {
    if (reliquiasActuales == null) return;
    const reliquias = Math.max(0, Number(reliquiasActuales) || 0);
    const anteriores = reliquiasAnteriores.current;
    if (anteriores !== null && reliquias > anteriores) {
      const nuevas = reliquias - anteriores;
      toast.showToast(
        nuevas === 1
          ? '¡Se halló una reliquia entre las ruinas!'
          : `¡Se hallaron ${nuevas} reliquias entre las ruinas!`,
        'success'
      );
      unaVez('vibracion', haptics.medium);
    }
    reliquiasAnteriores.current = reliquias;
  }, [reliquiasActuales, toast, haptics, unaVez]);

  useEffect(() => {
    if (!game.mensaje || game.mensaje === ultimoMensaje.current) return;
    ultimoMensaje.current = game.mensaje;
    const lower = String(game.mensaje).toLowerCase();
    // «Desbloquea Planos antiguos…» o «Metalurgia ya está desbloqueado» nombran un nodo, pero no son un éxito.
    const esInvestigacion = lower.startsWith('investigación') && (game.catalogo?.arbol || []).some((nodo) => lower.includes(nodo.nombre.toLowerCase()));
    const type = lower.includes('faltan') || lower.includes('suficient') || lower.includes('error') || lower.startsWith('sin conexión') ? 'warning' : esInvestigacion || lower.includes('construid') || lower.includes('mejorad') || lower.includes('reparad') || lower.includes('resistió') || lower.includes('unió') ? 'success' : 'info';
    const nombreLlegado = lower.includes('se unió') ? game.mensaje.match(/¡(.+?) se unió/i)?.[1] : null;
    const aldeanoLlegado = nombreLlegado ? (game.aldea?.aldeanos || []).find((aldeano) => aldeano.nombre === nombreLlegado) : null;
    toast.showToast(game.mensaje, type, aldeanoLlegado);
    if (esInvestigacion) unaVez('vibracion', haptics.medium);
    else if (lower.includes('unió')) {
      unaVez('vibracion', haptics.medium);
      unaVez('sonido', () => sonido.reproducir('aldeano'));
    }
    else if (type === 'success') unaVez('vibracion', haptics.success);
    if (type === 'warning') unaVez('vibracion', haptics.error);
  }, [game.mensaje, game.catalogo, game.aldea?.aldeanos, toast, haptics, sonido, unaVez]);

  useEffect(() => {
    if (game.mensaje && /investigaci/i.test(game.mensaje)) {
      const temporizador = setTimeout(() => setCelebracion(true), 0);
      return () => clearTimeout(temporizador);
    }
    return undefined;
  }, [game.mensaje]);

  // El informe se arma una sola vez, al llegar, aunque espere en pausa: la aldea sigue avanzando debajo y,
  // si se rearmara en cada tick, el año de salida se correría y los textos cambiarían mientras se leen.
  useEffect(() => {
    if (!resumenOffline) return undefined;
    const aldea = aldeaRef.current;
    const nuevo = armarInformeAusencia({ resumenTiempo, resumenOffline, aldea });
    if (!nuevo.mostrar) return undefined;
    const temporizador = setTimeout(() => {
      setInforme({ ...nuevo, resumen: resumenOffline, nombreAldea: nombreDeAldea(semillaAldea(aldea)) });
      setOfflineVisible(nuevo.completo);
    }, 0);
    return () => clearTimeout(temporizador);
  }, [aldeaRef, resumenOffline, resumenTiempo]);

  // Ausencia corta: un aviso en vez del informe. Al borrar el resumen, el relevo de la familia seguida (abajo)
  // deja de esperar al informe y se avisa aparte. Con un evento por decidir se espera: su ventana lo taparía.
  const { setResumenOffline } = game;
  const tipoEvento = game.aldea?.eventoNocturno?.tipo;
  useEffect(() => {
    // `resumen`: que no sea el informe de una ausencia anterior.
    if (!resumenOffline || informe?.resumen !== resumenOffline || informe.completo || tipoEvento) return;
    const texto = avisoBreve(informe);
    if (texto) toast.showToast(texto, 'success');
    setResumenOffline(null);
  }, [informe, resumenOffline, setResumenOffline, tipoEvento, toast]);

  // La persona que se sigue solo puede morir al cambiar de año. Con un informe pendiente lo cuenta el informe, y
  // ahí el relevo se guarda recién cuando se ve: si la app se cierra antes, no se pierde.
  const { relevarFavorito } = game;
  const favorito = game.aldea?.favorito;
  const anioActual = game.aldea?.ciclo?.dia;
  const esperaInforme = informePendiente({ resumenTiempo, resumenOffline });
  useEffect(() => {
    if (informeVisible) relevarFavorito();
  }, [informeVisible, relevarFavorito]);
  // Lo que pase con el informe abierto se avisa al cerrarlo.
  useEffect(() => {
    if (!favorito || esperaInforme) return;
    const relevo = relevarFavorito();
    if (relevo) toast.showToast(avisoRelevo(relevo), 'info');
  }, [favorito, anioActual, esperaInforme, relevarFavorito, toast]);

  const cerrarInforme = () => {
    setOfflineVisible(false);
    setVuelo({ ...resumenOffline?.recursosGenerados });
    // Ya se leyó: sin esto reaparecía al volver a montar este componente.
    game.setResumenOffline(null);
  };

  useEffect(() => {
    if (!informeVisible || !game.resumenOffline?.logrosDesbloqueados?.length) return;
    haptics.success();
    sonido.reproducir('edad nueva');
    const temporizador = setTimeout(() => setCelebracion(true), 0);
    return () => clearTimeout(temporizador);
  }, [informeVisible, game.resumenOffline?.logrosDesbloqueados, haptics, sonido]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') AsyncStorage.setItem(CLAVE_ULTIMA_VISITA, String(Date.now()));
    });
    AsyncStorage.setItem(CLAVE_ULTIMA_VISITA, String(Date.now()));
    return () => subscription.remove();
  }, []);

  const [colaEventos, setColaEventos] = useState([]);
  const [eventoActual, setEventoActual] = useState(null);
  const [vuelo, setVuelo] = useState(null);
  const acostado = useAcostado();
  const escritorio = useEscritorio();
  // Taparía lo que se está escribiendo: el evento espera a que se salga del chat.
  const enChat = usePathname() === '/chat';

  // Lo que espera al jugador, a la vista desde otra pestaña del navegador.
  let titulo = 'Vilai';
  if (tipoEvento) titulo = '(!) Evento · Vilai';
  else if (porReclamar > 0) titulo = `(${porReclamar}) Vilai`;
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    document.title = titulo;
    return () => { document.title = 'Vilai'; };
  }, [titulo]);

  useEffect(() => {
    if (!tipoEvento) return;
    const temporizador = setTimeout(() => {
      setColaEventos((actual) => {
        if (actual.some((item) => item.tipo === tipoEvento && item.ciclo === game.aldea.eventoNocturno.dia)) return actual;
        return [...actual, { tipo: tipoEvento, ciclo: game.aldea.eventoNocturno.dia }];
      });
    }, 0);
    return () => clearTimeout(temporizador);
  }, [tipoEvento, game.aldea?.eventoNocturno?.dia]);

  useEffect(() => {
    if (!eventoActual && colaEventos.length) {
      const temporizador = setTimeout(() => {
        setEventoActual(colaEventos[0]);
        setColaEventos((actual) => actual.slice(1));
      }, 0);
      return () => clearTimeout(temporizador);
    }
    return undefined;
  }, [colaEventos, eventoActual]);

  const resolverEvento = (defender) => {
    const anteriores = { ...(game.aldea?.recursos || {}) };
    const actualizada = game.resolverEventoNocturno(defender);
    const actuales = { ...(actualizada?.recursos || game.aldea?.recursos || {}) };
    const cambios = {};
    Object.keys({ ...anteriores, ...actuales }).forEach((recurso) => {
      const diferencia = Number(actuales[recurso] || 0) - Number(anteriores[recurso] || 0);
      if (diferencia) cambios[recurso] = diferencia;
    });
    if (Object.keys(cambios).length) setVuelo(cambios);
    // Nivel grande: si el evento hizo daño (aceptarlo con edificios o perder recursos), la escena se sacude.
    const edificiosAntes = game.aldea?.edificios || [];
    const huboDano = Object.values(cambios).some((diferencia) => diferencia < 0)
      || (actualizada?.edificios || []).some((edificio, i) => Number(edificio.integridad ?? 100) < Number(edificiosAntes[i]?.integridad ?? 100));
    if (!defender && huboDano) {
      sacudirEscena(TRAUMA.grande);
      haptics.medium();
    }
    setEventoActual(null);
  };


  const tipoModal = eventoActual?.tipo || tipoEvento;
  const eventoModal = game.catalogo?.eventosNocturnos?.[tipoModal];
  const costoModal = eventoModal?.costoDefensa || {};
  const puedeDefender = Object.entries(costoModal).every(([recurso, cantidad]) => (game.aldea.recursos?.[recurso] || 0) >= cantidad);

  return <>
    {game.error?.startsWith('Sin conexión') ? <View pointerEvents="none" style={[styles.network, acostado && styles.networkAcostado, escritorio && styles.networkEscritorio]}><AppIcon name="wifi-off" size={16} color={theme.colors.aviso} /><Text style={styles.networkText}>{game.error}</Text></View> : null}
    <EventoModal
      visible={Boolean(eventoActual && eventoModal && !offlineVisible && !enPausa && !enChat)}
      tipo={tipoModal}
      evento={eventoModal}
      recursos={game.aldea?.recursos || {}}
      puedeDefender={puedeDefender}
      onDefender={() => resolverEvento(true)}
      onAceptar={() => resolverEvento(false)}
    />
    {vuelo ? <VueloRecurso cambios={vuelo} onTerminar={() => setVuelo(null)} /> : null}
    <CelebracionParticulas activo={celebracion} onTerminar={() => setCelebracion(false)} />
    <OfflineModal
      visible={informeVisible}
      informe={informe}
      catalogo={game.catalogo}
      onCerrar={cerrarInforme}
    />
  </>;
}

const ICONO_POBLACION = { aldeano: 'account-plus', nacimiento: 'baby-carriage', fallecimiento: 'grave-stone' };

function SeccionInforme({ titulo, children }) {
  return (
    <View style={styles.informeSeccion}>
      <Text accessibilityRole="header" style={styles.informeSeccionTitulo}>{titulo}</Text>
      {children}
    </View>
  );
}

function EnlacePersona({ persona, texto, onAbrir }) {
  return (
    <Pressable accessibilityRole="button" accessibilityHint="Abre su ficha en la aldea" style={styles.informeEnlace} onPress={() => onAbrir(persona)}>
      <Text style={styles.informeEnlaceTexto}>{texto}</Text>
      <AppIcon name="chevron-right" size={22} color={theme.colors.acento} />
    </Pressable>
  );
}

function LineaInforme({ icono, color = theme.colors.acento, children }) {
  return (
    <View style={styles.informeLinea}>
      <AppIcon name={icono} size={18} color={color} />
      <Text style={styles.informeTexto}>{children}</Text>
    </View>
  );
}

const SIN_CUPO = 'No queda lugar en las casas. Con un cupo libre pueden nacer hijos.';

// Lo que se decide al volver: el evento va primero porque es lo siguiente que se abre.
function decisionAlVolver({ evento, aldeaLlena }) {
  if (evento) return { icono: ICONOS_EVENTO[evento.tipo] || 'weather-lightning', texto: `Te espera: ${TITULOS_EVENTO[evento.tipo] || evento.tipo}.` };
  return aldeaLlena ? { icono: 'home-plus', texto: SIN_CUPO } : null;
}

// Informe «Mientras no estabas»: quienes conocías, una decisión, los recursos y el resto plegado.
function OfflineModal({ visible, informe, catalogo, onCerrar }) {
  const insets = useSafeAreaInsets();
  const reducido = useReducedMotion();
  const [expandido, setExpandido] = useState(false);
  useEscapeWeb(visible, onCerrar);
  if (!informe) return null;
  const { conocidos, familia } = informe;
  const decision = decisionAlVolver(informe);
  const irA = (ruta) => { onCerrar(); router.navigate(ruta); };
  const verPersona = (persona) => irA({ pathname: '/', params: { villager: String(persona._id || persona.id) } });
  return (
    <Modal visible={visible} animationType={reducido ? 'none' : 'fade'} onRequestClose={onCerrar}>
      <View style={[styles.informe, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
        <ScrollView contentContainerStyle={styles.informeContenido}>
          <Text accessibilityRole="header" style={styles.offlineTitle}>Mientras no estabas</Text>
          <Text style={styles.offlineTime}>
            {informe.tiempo} fuera · {informe.anios ? `${cantidad(informe.anios, 'año', 'años')} en ${informe.nombreAldea}` : 'mismo año'}
          </Text>

          {familia ? (
            <SeccionInforme titulo={familia.titulo}>
              <Text style={styles.informeFrase}>{familia.texto}</Text>
              {familia.enlace ? <EnlacePersona {...familia.enlace} onAbrir={verPersona} /> : null}
            </SeccionInforme>
          ) : null}

          {conocidos.total ? (
            <SeccionInforme titulo="Quienes conocías">
              <Text style={styles.informeFrase}>{fraseConocidos(conocidos)}</Text>
              {/* Si no quedó familia de nadie, basta la frase: tres finales iguales no cuentan nada. */}
              {conocidos.nuevo ? (
                // La sección de la familia ya presenta a alguien: no se presenta a dos.
                familia?.enlace ? null : <EnlacePersona persona={conocidos.nuevo} texto={`Conoce a ${conocidos.nuevo.nombre}, ${cantidad(conocidos.nuevo.edadAnios, 'año', 'años')}.`} onAbrir={verPersona} />
              ) : conocidos.fallecidos.filter((persona) => persona.linajeId !== familia?.linajeId).slice(0, 3).map((persona) => (
                <LineaInforme key={persona.linajeId} icono={persona.herederos.length ? 'account-group' : 'family-tree'}>{frasePersona(persona)}</LineaInforme>
              ))}
              {informe.evento && informe.aldeaLlena ? <LineaInforme icono="home-plus">{SIN_CUPO}</LineaInforme> : null}
            </SeccionInforme>
          ) : null}

          {decision ? (
            <SeccionInforme titulo="Ahora decides">
              <LineaInforme icono={decision.icono} color={theme.colors.aviso}>{decision.texto}</LineaInforme>
            </SeccionInforme>
          ) : null}

          {informe.recursos.length ? (
            <SeccionInforme titulo="Llegó al almacén">
              <View style={styles.gains}>
                {informe.recursos.map(({ recurso, cantidad: ganado }) => (
                  <View key={recurso} style={styles.gain}>
                    <ResourceIcon resource={recurso} size={18} />
                    <ContadorAnimado value={ganado} style={styles.gainText} formato={(valor) => `+${Math.round(valor)} ${RESOURCE_ICONS[recurso]?.label?.toLowerCase() || recurso}`} />
                  </View>
                ))}
              </View>
            </SeccionInforme>
          ) : null}

          {informe.hechos ? (
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: expandido }} aria-expanded={expandido} style={styles.informeEnlace} onPress={() => setExpandido((valor) => !valor)}>
              <Text style={styles.informeEnlaceTexto}>Todo lo que pasó ({informe.hechos})</Text>
              <AppIcon name={expandido ? 'chevron-up' : 'chevron-down'} size={22} color={theme.colors.acento} />
            </Pressable>
          ) : null}
          {informe.hechos && expandido ? <DetalleInforme informe={informe} catalogo={catalogo} onLinaje={() => irA('/linaje')} /> : null}
        </ScrollView>
        <Pressable accessibilityRole="button" style={styles.offlineButton} onPress={onCerrar}>
          <Text style={styles.offlineButtonText}>Ver la aldea</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

// Lo que va plegado. Cada fila se cuenta en informe.hechos; los años y el evento ya se leen arriba.
function DetalleInforme({ informe, catalogo, onLinaje }) {
  const nombresLogros = new Map((catalogo?.logros || []).map((logro) => [logro.id, logro.nombre]));
  const { reliquias } = informe;
  return (
    <>
      {informe.cambioEdad || informe.edades.length || informe.alcanzoTope8h ? (
        <SeccionInforme titulo="El tiempo">
          {informe.cambioEdad ? <LineaInforme icono="weather-sunset">La aldea dejó atrás la {informe.cambioEdad.de} y entró en la {informe.cambioEdad.a}.</LineaInforme> : null}
          {informe.edades.map((c, i) => <LineaInforme key={`e${i}`} icono="weather-sunset-up">Año {c.anio}: {c.texto}.</LineaInforme>)}
          {informe.alcanzoTope8h ? <LineaInforme icono="timer-sand-complete" color={theme.colors.aviso}>Se alcanzó el límite de 8 horas de progreso.</LineaInforme> : null}
        </SeccionInforme>
      ) : null}

      {reliquias.length || informe.investigaciones.length || informe.logros.length ? (
        <SeccionInforme titulo="Lo que ocurrió">
          {reliquias.length ? (
            <LineaInforme icono="diamond-stone">
              {reliquias.length === 1 ? `Año ${reliquias[0].anio}: ${reliquias[0].texto}.` : `Se hallaron ${reliquias.length} reliquias entre las ruinas (años ${reliquias.map((c) => c.anio).join(', ')}).`}
            </LineaInforme>
          ) : null}
          {informe.investigaciones.map((c, i) => <LineaInforme key={`i${i}`} icono="flask">Año {c.anio}: {c.texto}.</LineaInforme>)}
          {informe.logros.map((id) => <LineaInforme key={id} icono="trophy">Logro desbloqueado: {nombresLogros.get(id) || id}.</LineaInforme>)}
        </SeccionInforme>
      ) : null}

      {informe.poblacion.length || informe.cambiosDeEtapa ? (
        <SeccionInforme titulo="Los aldeanos">
          {informe.poblacion.map((c, i) => (
            <LineaInforme key={`p${i}`} icono={ICONO_POBLACION[c.tipo]} color={c.tipo === 'fallecimiento' ? theme.colors.textoSecundario : theme.colors.exito}>
              Año {c.anio}: {c.texto}.
            </LineaInforme>
          ))}
          {informe.cambiosDeEtapa ? <LineaInforme icono="account-arrow-up">{cantidad(informe.cambiosDeEtapa, 'cambio', 'cambios')} de etapa de vida.</LineaInforme> : null}
        </SeccionInforme>
      ) : null}

      <Pressable accessibilityRole="button" style={styles.informeEnlace} onPress={onLinaje}>
        <Text style={styles.informeEnlaceTexto}>Ver el linaje</Text>
        <AppIcon name="chevron-right" size={22} color={theme.colors.acento} />
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  // Abajo a la derecha, sobre la cinta de metas: arriba tapaba el año y los botones del encabezado.
  networkAcostado: { bottom: 64 },
  networkEscritorio: { bottom: 12 },
  network: { position: 'absolute', bottom: 124, right: 12, paddingHorizontal: 12, zIndex: 25, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 32, borderRadius: theme.radius[10], borderWidth: 1, borderColor: theme.colors.aviso, backgroundColor: theme.colors.superficieAlta }, networkText: { color: theme.colors.aviso, fontSize: 14 },
  eventBanner: { backgroundColor: theme.colors.superficie, borderBottomWidth: 1, borderBottomColor: theme.colors.aviso, padding: 10 }, eventHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 }, eventCopy: { flex: 1 }, eventTitle: { color: theme.colors.textoPrimario, fontSize: theme.typography.sizes.normal, fontWeight: theme.typography.weights.bold }, eventDescription: { color: theme.colors.textoSecundario, fontSize: 14 }, eventActions: { flexDirection: 'row', gap: 8, marginTop: 8 }, defend: { flex: 1, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius[10], backgroundColor: theme.colors.acento }, disabled: { opacity: 0.45 }, defendText: { color: theme.colors.superficie, fontWeight: theme.typography.weights.bold }, accept: { flex: 1, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius[10], borderWidth: 1, borderColor: theme.colors.borde }, acceptText: { color: theme.colors.textoPrimario, fontWeight: theme.typography.weights.bold },
  informe: { flex: 1, backgroundColor: theme.colors.fondo, paddingHorizontal: theme.spacing[16] }, informeContenido: { width: '100%', maxWidth: 640, alignSelf: 'center', alignItems: 'center', paddingBottom: theme.spacing[16] }, informeFrase: { color: theme.colors.textoPrimario, fontSize: theme.typography.sizes.normal, lineHeight: 22 }, informeEnlace: { alignSelf: 'stretch', minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 8 }, informeEnlaceTexto: { flex: 1, color: theme.colors.acento, fontSize: theme.typography.sizes.normal, fontWeight: theme.typography.weights.bold }, informeSeccion: { alignSelf: 'stretch', marginTop: theme.spacing[12], padding: theme.spacing[12], gap: 8, backgroundColor: theme.colors.superficie, borderRadius: theme.radius[16], borderWidth: 1, borderColor: theme.colors.borde }, informeSeccionTitulo: { color: theme.colors.acento, fontSize: theme.typography.sizes.normal, fontWeight: theme.typography.weights.bold }, informeLinea: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 }, informeTexto: { flex: 1, color: theme.colors.textoPrimario, fontSize: theme.typography.sizes.normal, lineHeight: 22 }, offlineTitle: { color: theme.colors.textoPrimario, fontSize: theme.typography.sizes.large, fontWeight: theme.typography.weights.heavy, marginTop: 8 }, offlineTime: { color: theme.colors.textoSecundario, fontSize: theme.typography.sizes.normal, textAlign: 'center', marginTop: 6 }, gains: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }, gain: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderColor: theme.colors.borde, borderRadius: theme.radius[6], paddingHorizontal: 8, paddingVertical: 6 }, gainText: { color: theme.colors.textoPrimario, fontSize: theme.typography.sizes.normal, fontWeight: theme.typography.weights.bold }, offlineButton: { minHeight: 44, width: '100%', maxWidth: 640, alignSelf: 'center', marginTop: theme.spacing[16], alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius[10], backgroundColor: theme.colors.acento }, offlineButtonText: { color: theme.colors.superficie, fontSize: theme.typography.sizes.normal, fontWeight: theme.typography.weights.bold },
});