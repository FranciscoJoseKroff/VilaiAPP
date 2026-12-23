import React, { memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { GestureDetector, useCompetingGestures, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import { Canvas, Circle, Group, Rect } from '@shopify/react-native-skia';
import { aldeanosStore } from '../simulacion/villagerStore';
import { useEscritorio } from '../hooks/useEscritorio';
import { globo } from '../utils/globo';
import { ANCHO_PANEL_LATERAL } from './PanelLateral';
import { EdificioBottomSheet } from './scene/EdificioBottomSheet';
import { posicionEdificio } from '../simulacion/mundo';
import { cajaEdificio, generarTrazado, mapaDe, nivelExpansion, nombreEdificio, viviendasDe } from '../simulacion/trazado';
import { ESCENA } from '../data/escena';
import { spriteHerramienta, spritePersona } from '../game/spritePersona';
import { theme } from '../../theme';
import { ParticulasAmbiente } from './scene/ParticulasAmbiente';
import { atlasDeEscena, Sprite } from './scene/Sprite';
import { SpriteEfecto, useHojasEfectos } from './scene/SpriteEfecto';
import { EFECTOS } from '../data/efectos';
import { duracionEfectoMs } from '../game/efectosSprite';
import { MAPA, PaisajeAldea } from './scene/PaisajeAldea';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useCalidadGrafica } from '../context/CalidadGraficaContext';
import { perfilCalidadGrafica } from '../game/calidadGrafica';
import { useTemaTiempo } from '../hooks/useTemaTiempo';
import { semillaDe } from '../game/tiempo';
import { climaDe } from '../game/clima';
import Animated, { cancelAnimation, Easing, runOnJS, useAnimatedStyle, useDerivedValue, useSharedValue, withDecay, withRepeat, withSpring, withTiming } from 'react-native-reanimated';
import { desplazamientoSacudida, duracionSacudida, suscribirCelebracion, suscribirSacudida } from '../game/sensacion';
import {
  acotarCamara, acotarZoom, aPantalla as aPantallaCamara, camaraCentradaEn, DURACION_CAMARA_MS, DURACION_ZOOM_MS, escalaBase,
  focoDeEdificios, limitesCamara, zoomAnclado, zoomAsentado, zoomMinimo, ZOOM_MAXIMO,
} from '../game/camara';
export { cargarAtlasEscena } from './scene/Sprite';

const noSuscribirse = () => () => {};
function firmaEdificio(edificio, indice) {
  return String(edificio._id || `${edificio.tipoId || 'edificio'}-${edificio.x || 0}-${edificio.y || 0}-${indice}`);
}

// «Sensación de juego»: resortes con un poco de rebote (vuelven a 1 pasando un poco de largo).
const RESORTE_POP = { damping: 9, stiffness: 260 };

// Un aldeano con los pies en (x, y). Recibe valores sueltos y no el objeto: la simulación lo modifica en
// el lugar, y así solo se redibuja quien cambió.
const SpriteAldeano = memo(function SpriteAldeano({ atlas, sprite, herramienta, x, y, espejo, paso, golpe, durmiendo, carga, emote, seleccionado, animarEntrada, reducido, seguido }) {
  // Pop al llegar (solo si aparece con la escena ya abierta) y anillo de selección que «salta».
  const pop = useSharedValue(animarEntrada && !reducido ? 0 : 1);
  const radioAnillo = useSharedValue(12);
  useEffect(() => {
    if (pop.get() < 1) pop.set(withSpring(1, RESORTE_POP));
  }, [pop]);
  useEffect(() => {
    if (!seleccionado || reducido) return;
    radioAnillo.set(5);
    radioAnillo.set(withSpring(12, RESORTE_POP));
  }, [seleccionado, reducido, radioAnillo]);
  const transformacionPop = useDerivedValue(() => [{ scale: pop.value }]);

  return (
    <Group transform={[{ translateX: x }, { translateY: y }]}>
      {seleccionado ? (
        <Circle cx={0} cy={-6} r={radioAnillo} color="#e7b85c" style="stroke" strokeWidth={2} />
      ) : null}
      <Group transform={transformacionPop}>
        {/* Dormido se ve acostado; caminando sube 1 px en pasos alternos. */}
        <Group transform={durmiendo ? [{ translateX: 8 }, { rotate: -Math.PI / 2 }] : [{ translateY: -paso }, { scaleX: espejo ? -1 : 1 }]}>
          <Sprite atlas={atlas} nombre={sprite} />
          {herramienta && !durmiendo ? <Sprite atlas={atlas} nombre={herramienta} x={herramienta === 'herramienta_lenador' ? 8 : 10} y={-5 - golpe} /> : null}
        </Group>
        {carga ? <Sprite atlas={atlas} nombre={carga} y={-12} /> : null}
        {/* Estos dibujos se miden desde la coronilla. */}
        <Group transform={SOBRE_LA_CABEZA}>
          {emote ? <Emote tipo={emote} /> : null}
          {seguido ? <Group transform={ESTRELLA_BAJA}><Estrella /></Group> : null}
        </Group>
      </Group>
    </Group>
  );
});
const SOBRE_LA_CABEZA = [{ translateX: -6 }, { translateY: -17 }];
// Casi pegada a la cabeza: en un grupo se ve de quién es.
const ESTRELLA_BAJA = [{ translateY: 7 }];

// Marca de la persona que se sigue, entre la cabeza y el globo de emoción. El borde oscuro es lo que se
// distingue sobre el pasto: el oro solo no contrasta.
function Estrella() {
  return (
    <Group>
      <Rect x={4} y={-17} width={4} height={3} color={theme.colors.troncoOscuro} />
      <Rect x={2} y={-15} width={8} height={4} color={theme.colors.troncoOscuro} />
      <Rect x={3} y={-12} width={6} height={3} color={theme.colors.troncoOscuro} />
      <Rect x={5} y={-16} width={2} height={5} color={theme.colors.oro} />
      <Rect x={3} y={-14} width={6} height={2} color={theme.colors.oro} />
      <Rect x={4} y={-12} width={1} height={2} color={theme.colors.oro} />
      <Rect x={7} y={-12} width={1} height={2} color={theme.colors.oro} />
    </Group>
  );
}

// Duraciones de los efectos de pixelfx (src/data/efectos.js, generado por scripts/generar-efectos.mjs).
const DURACION_POLVO = duracionEfectoMs(EFECTOS.polvo);
const DURACION_DESTELLO = duracionEfectoMs(EFECTOS.destello);
const DURACION_MARIPOSA = duracionEfectoMs(EFECTOS.mariposa);
const LINEAL = { easing: Easing.linear };

function Emote({ tipo }) {
  let color = '#f2ca52';
  let forma = 'peligro';
  if (tipo.includes('💬')) forma = 'dialogo';
  if (tipo.includes('🍎')) forma = 'hambre';
  if (tipo.includes('💤')) forma = 'sueño';
  if (tipo.includes('❤️')) { forma = 'corazon'; color = '#e26666'; }
  return (
    <Group>
      <Rect x={-1} y={-31} width={14} height={13} color="#fff8df" />
      <Rect x={0} y={-30} width={12} height={11} color="#342923" />
      {forma === 'corazon' ? (
        <>
          <Rect x={3} y={-27} width={3} height={3} color={color} />
          <Rect x={7} y={-27} width={3} height={3} color={color} />
          <Rect x={5} y={-24} width={3} height={3} color={color} />
        </>
      ) : forma === 'dialogo' ? (
        <>
          <Rect x={2} y={-27} width={2} height={2} color="#fff8df" />
          <Rect x={5} y={-27} width={2} height={2} color="#fff8df" />
          <Rect x={8} y={-27} width={2} height={2} color="#fff8df" />
        </>
      ) : (
        <Rect x={5} y={-28} width={2} height={7} color={color} />
      )}
    </Group>
  );
}

// Recuadro que ocupa un edificio dibujado, en coordenadas de pantalla del mapa (y hacia abajo).
function cajaEnPantalla(edificio, indice, semilla) {
  const { x, y } = posicionEdificio(edificio, indice, semilla);
  return cajaEdificio(edificio.tipoId, x, MAPA.alto - y, edificio.nivel);
}

// Un edificio con el centro de su base en (x, y), dibujado según su nivel, la obra y el daño.
const Edificio = memo(function Edificio({ atlas, tipoId, nivel, integridad, completo, x, y, nevado, animarEntrada, reducido, hojaPolvo }) {
  const nombre = nombreEdificio(tipoId, nivel);
  const sano = nevado ? `${nombre}_nieve` : nombre;
  const obra = ESCENA[nombre].ancho > 60 ? 'obra_4' : 'obra_3';

  // Squash & stretch al construir o subir de nivel: se aplasta, se estira y se asienta en su base.
  // `pop` va de 0,6 a 1 con rebote; el ancho hace lo contrario para conservar el "volumen".
  const pop = useSharedValue(animarEntrada && !reducido ? 0.6 : 1);
  const polvo = useSharedValue(animarEntrada && !reducido ? 0 : 1);
  const destello = useSharedValue(0);
  const anterior = useRef({ nivel, integridad });
  useEffect(() => {
    if (pop.get() < 1) {
      pop.set(withSpring(1, RESORTE_POP));
      polvo.set(withTiming(1, { duration: DURACION_POLVO, ...LINEAL }));
    }
  }, [pop, polvo]);
  useEffect(() => {
    const previo = anterior.current;
    anterior.current = { nivel, integridad };
    if (reducido) return;
    if (nivel > previo.nivel) {
      pop.set(0.6);
      pop.set(withSpring(1, RESORTE_POP));
      polvo.set(0);
      polvo.set(withTiming(1, { duration: DURACION_POLVO, ...LINEAL }));
    }
    // Daño: un solo destello rojo tenue (muy por debajo del límite de 3 destellos por segundo).
    if (integridad < previo.integridad) {
      destello.set(0.45);
      destello.set(withTiming(0, { duration: 380 }));
    }
  }, [nivel, integridad, reducido, pop, polvo, destello]);
  const transformacionPop = useDerivedValue(() => [{ scaleY: pop.value }, { scaleX: 2 - pop.value }]);
  const origen = useMemo(() => ({ x, y }), [x, y]);

  return (
    <Group>
      <Group origin={origen} transform={transformacionPop}>
        <Sprite atlas={atlas} nombre={completo ? sano : obra} x={x} y={y} />
        {completo && integridad < 100 ? <Sprite atlas={atlas} nombre={`${nombre.slice(0, -2)}_dano`} x={x} y={y} /> : null}
        <Group opacity={destello}>
          <Sprite atlas={atlas} nombre={completo ? sano : obra} x={x} y={y} tinte={theme.colors.peligro} />
        </Group>
      </Group>
      {/* Nube de polvo de pixelfx (spawn/poof) que se apoya en la base del edificio. */}
      <SpriteEfecto id="polvo" imagen={hojaPolvo} x={x} y={y} progreso={polvo} />
    </Group>
  );
});

function PixelVillageComponent({ aldea, catalogo, estacion = 'primavera', ahorroBateria = false, particulas = true, aldeanoSeleccionadoId = null, onSeleccionarAldeano, style, children }) {
  const [marcoTotal, setMarco] = useState({ ancho: 0, alto: 0 });
  const [edificioId, setEdificioId] = useState(null);
  const cerrarEdificio = useCallback(() => setEdificioId(null), []);
  // Lo que ya estaba al abrir la escena no rebota; solo lo que aparece después (construir, llegar).
  const [escenaLista, setEscenaLista] = useState(false);
  useEffect(() => {
    const temporizador = setTimeout(() => setEscenaLista(true), 1500);
    return () => clearTimeout(temporizador);
  }, []);
  const seleccionId = String(aldeanoSeleccionadoId || '');
  // En computador la ficha abierta tapa la derecha de la escena: la cámara trabaja con lo que queda libre
  // (mismo origen, menos ancho), así lo elegido se ve al lado. La escala sale del marco completo, para
  // que abrir una ficha no cambie el tamaño de la aldea.
  const escritorio = useEscritorio();
  const conPanel = escritorio && Boolean(seleccionId || edificioId);
  const marco = useMemo(() => ({
    ancho: Math.max(0, marcoTotal.ancho - (conPanel ? ANCHO_PANEL_LATERAL : 0)), alto: marcoTotal.alto,
  }), [marcoTotal, conPanel]);
  const movimientoReducido = useReducedMotion();
  const { calidad } = useCalidadGrafica();
  const perfilGrafico = perfilCalidadGrafica(calidad, movimientoReducido);
  // Sacudida (solo visual): mueve el contenedor del dibujo, no a los aldeanos ni la simulación.
  // El trauma baja a 0 y un reloj avanza en el mismo tiempo; sin bucle por cuadro cuando está quieta.
  const trauma = useSharedValue(0);
  const reloj = useSharedValue(0);
  const animacionEscena = perfilGrafico.animacionEscena;
  useEffect(() => suscribirSacudida((cantidad) => {
    if (!animacionEscena) return;
    const nuevo = Math.min(1, trauma.get() + cantidad);
    const duracion = duracionSacudida(nuevo);
    trauma.set(nuevo);
    trauma.set(withTiming(0, { duration: duracion, easing: Easing.linear }));
    reloj.set(0);
    reloj.set(withTiming(duracion / 1000, { duration: duracion, easing: Easing.linear }));
  }), [animacionEscena, trauma, reloj]);
  const estiloSacudida = useAnimatedStyle(() => {
    const { x, y } = desplazamientoSacudida(trauma.value, reloj.value);
    return { transform: [{ translateX: x }, { translateY: y }] };
  });
  const temaTiempo = useTemaTiempo();
  const aldeanos = useSyncExternalStore(
    perfilGrafico.animacionEscena ? aldeanosStore.subscribe : noSuscribirse,
    aldeanosStore.getState,
    aldeanosStore.getState,
  );
  const aldeanosEscena = aldeanos.slice(0, 30);
  const favorito = aldea?.favorito;
  const esSeguido = (aldeano) => Boolean(favorito) && aldeano.linajeId === favorito;
  const edificios = useMemo(() => (aldea?.edificios || []).filter((edificio) => edificio?.tipoId), [aldea?.edificios]);
  // Semilla del trazado y del paisaje: cada aldea tiene su propio pueblo (src/simulacion/trazado.js).
  const semilla = useMemo(() => semillaDe(String(aldea?._id ?? aldea?.id ?? 'aldea')), [aldea?._id, aldea?.id]);
  // Expansión: con más aldeanos el mapa crece hacia el este y aparecen viviendas (trazado.js).
  const poblacion = aldea?.aldeanos?.length || 0;
  const nivel = nivelExpansion(poblacion);
  const mapa = useMemo(() => mapaDe(nivel), [nivel]);
  // Píxeles reales por unidad: con el zoom del navegador cambia y la escala se vuelve a calcular.
  const densidad = useWindowDimensions().scale || 1;
  const base = escalaBase(marcoTotal, mapa, densidad, escritorio);
  const zoomLejano = zoomMinimo(marcoTotal, mapa, base, densidad, escritorio);
  const zoomMaximo = zoomAsentado(ZOOM_MAXIMO, base, densidad);
  const viviendas = useMemo(() => viviendasDe(semilla, poblacion), [semilla, poblacion]);
  // Efectos de pixelfx: las hojas se cargan una vez para toda la escena.
  const hojas = useHojasEfectos();
  const atlas = atlasDeEscena();

  // ── Cámara (ver src/game/camara.js) ──
  // Vive en SharedValues del hilo de UI: arrastrar y pellizcar no re-renderizan React (antes cada
  // movimiento del dedo volvía a dibujar toda la escena). `vista` es una copia para React, solo para
  // las áreas táctiles de los aldeanos y los botones de zoom; se actualiza al terminar cada movimiento.
  const camX = useSharedValue(0);
  const camY = useSharedValue(0);
  const zoom = useSharedValue(1);
  const altoCompartido = useSharedValue(0);
  // Ancho libre: se anima al abrir o cerrar una ficha, junto con la cámara, para que la vista no salte.
  const anchoCompartido = useSharedValue(0);
  const marcoCompartido = useDerivedValue(() => ({ ancho: anchoCompartido.value, alto: altoCompartido.value }));
  // Tamaño del mapa (crece con la expansión) para los worklets de la cámara.
  const mapaCompartido = useSharedValue(mapa);
  useEffect(() => { mapaCompartido.set(mapa); }, [mapa, mapaCompartido]);
  const baseCompartida = useSharedValue(base);
  const maximoCompartido = useSharedValue(zoomMaximo);
  const minimoCompartido = useSharedValue(zoomLejano);
  const reducidoCompartido = useSharedValue(!animacionEscena);
  // true: la cámara sigue el centro de la aldea; al arrastrar o elegir un aldeano pasa a ser manual.
  const siguiendo = useSharedValue(true);
  const inicioArrastre = useSharedValue({ x: 0, y: 0 });
  const pellizcando = useSharedValue(false);
  // Soltar el dedo o el ratón tras mover el mapa no cuenta como tocar lo que quedó debajo.
  const huboArrastre = useSharedValue(false);
  const inicioPellizco = useSharedValue({ x: 0, y: 0, zoom: 1 });
  const finMovimiento = useSharedValue(0);
  const panelPrevio = useRef(conPanel);
  useEffect(() => {
    altoCompartido.set(marco.alto);
    const cambioPanel = panelPrevio.current !== conPanel;
    panelPrevio.current = conPanel;
    anchoCompartido.set(cambioPanel && animacionEscena
      ? withTiming(marco.ancho, { duration: DURACION_CAMARA_MS, easing: Easing.out(Easing.cubic) })
      : marco.ancho);
  }, [marco]); // eslint-disable-line react-hooks/exhaustive-deps
  const [vista, setVista] = useState({ x: 0, y: 0, zoom: 1 });
  // Destino de la animación en curso: dos toques rápidos en + suman dos pasos, no uno.
  const objetivo = useRef(null);
  // Zoom en el que descansa la cámara o al que va (siempre un paso entero); con él se sabe si un gesto acerca o aleja.
  const zoomFirme = useRef(1);
  useEffect(() => { reducidoCompartido.set(!animacionEscena); }, [animacionEscena, reducidoCompartido]);


  // Lo que se dibuja siempre pasa por acotarCamara: aunque una animación de zoom y otra de
  // desplazamiento vayan a destiempo, la vista nunca muestra lo que hay fuera del mapa.
  const camaraVisible = useDerivedValue(() => {
    const escala = baseCompartida.value * zoom.value;
    return { ...acotarCamara({ x: camX.value, y: camY.value }, marcoCompartido.value, mapaCompartido.value, escala), escala };
  });
  const transformacionMapa = useDerivedValue(() => {
    const { ancho, alto } = marcoCompartido.value;
    const { x, y, escala } = camaraVisible.value;
    // El origen del mapa cae justo en un píxel de la pantalla: así los sprites no quedan corridos medio píxel.
    const alPixel = (valor) => Math.round(valor * densidad) / densidad;
    return [
      { translateX: alPixel(ancho / 2 + x - (mapaCompartido.value.ancho / 2) * escala) },
      { translateY: alPixel(alto / 2 + y - (MAPA.alto / 2) * escala) },
      { scale: escala },
    ];
  });

  const sincronizarVista = useCallback(() => {
    const { x, y } = camaraVisible.get();
    objetivo.current = null;
    setVista({ x, y, zoom: zoom.get() });
  }, [camaraVisible, zoom]);

  // Lleva la cámara a un destino: con una curva suave de duración fija (no depende de los FPS,
  // a diferencia del antiguo setInterval de 16 ms) o con un corte directo si se reducen las animaciones.
  const moverCamara = useCallback((destino, zoomDestino, duracion = DURACION_CAMARA_MS) => {
    zoomFirme.current = zoomDestino;
    if (!animacionEscena) {
      camX.set(destino.x);
      camY.set(destino.y);
      zoom.set(zoomDestino);
      // En el cuadro siguiente: moverCamara se llama desde efectos y no debe encadenar renders.
      requestAnimationFrame(() => setVista({ x: destino.x, y: destino.y, zoom: zoomDestino }));
      return;
    }
    objetivo.current = { x: destino.x, y: destino.y, zoom: zoomDestino };
    const curva = { duration: duracion, easing: Easing.out(Easing.cubic) };
    zoom.set(withTiming(zoomDestino, curva));
    camX.set(withTiming(destino.x, curva));
    camY.set(withTiming(destino.y, curva));
    // Aviso de fin aparte: si un eje no cambia, su animación termina al instante y avisaría antes de tiempo.
    finMovimiento.set(0);
    finMovimiento.set(withTiming(1, { duration: duracion }, (terminado) => {
      if (terminado) runOnJS(sincronizarVista)();
    }));
  }, [animacionEscena, sincronizarVista]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fin de cualquier gesto: si el zoom quedó entre dos pasos, sigue hasta el próximo (escala entera).
  // `ancla` es el punto de la pantalla que no se mueve; sin ella, el centro.
  const terminarGesto = useCallback((ancla) => {
    const actual = zoom.get();
    const firme = zoomAsentado(actual, base, densidad, Math.sign(actual - zoomFirme.current), zoomLejano);
    if (Math.abs(firme - actual) < 1e-6) { sincronizarVista(); return; }
    const punto = ancla || { x: marco.ancho / 2, y: marco.alto / 2 };
    moverCamara(zoomAnclado(camaraVisible.get(), base * actual, base * firme, punto, marco, mapa), firme, DURACION_ZOOM_MS);
  }, [base, densidad, zoomLejano, marco, mapa, camaraVisible, moverCamara, sincronizarVista]); // eslint-disable-line react-hooks/exhaustive-deps

  // Otra escala base (marco, mapa o densidad distintos): los pasos de zoom también cambian.
  useEffect(() => {
    baseCompartida.set(base);
    maximoCompartido.set(zoomMaximo);
    minimoCompartido.set(zoomLejano);
    const firme = zoomAsentado(zoom.get(), base, densidad, 0, zoomLejano);
    zoomFirme.current = firme;
    if (firme === zoom.get()) return;
    cancelAnimation(zoom);
    zoom.set(firme);
    requestAnimationFrame(sincronizarVista);
  }, [base, densidad, zoomLejano]); // eslint-disable-line react-hooks/exhaustive-deps

  // Destello dorado al reclamar una meta o desbloquear un logro: aparece en el centro de lo que se ve.
  // Centro de la pantalla en el mapa: la inversa de transformacionMapa con el punto (ancho/2, alto/2).
  const destelloProgreso = useSharedValue(1);
  const destelloX = useSharedValue(0);
  const destelloY = useSharedValue(0);
  useEffect(() => suscribirCelebracion(() => {
    if (!animacionEscena) return;
    const { x, y, escala } = camaraVisible.get();
    destelloX.set(mapaCompartido.get().ancho / 2 - x / escala);
    // El pivote del destello está en su base: se baja un poco para que el anillo quede centrado.
    destelloY.set(MAPA.alto / 2 - y / escala + 40);
    destelloProgreso.set(0);
    destelloProgreso.set(withTiming(1, { duration: DURACION_DESTELLO, ...LINEAL }));
  }), [animacionEscena]); // eslint-disable-line react-hooks/exhaustive-deps

  // Foco de la aldea: el centro de los edificios (no se mueven solos, a diferencia de los aldeanos).
  const foco = useMemo(() => focoDeEdificios(edificios.map((edificio, indice) => {
    const { x, y, ancho, alto } = cajaEnPantalla(edificio, indice, semilla);
    return { x: x + ancho / 2, y: y + alto / 2 };
  }), mapa), [edificios, semilla, mapa]);
  const yaCentrada = useRef(false);
  useEffect(() => {
    // Con la ficha de un edificio al lado, la cámara se queda en él; al cerrarla vuelve a la aldea.
    if (marco.ancho === 0 || (conPanel && edificioId) || !siguiendo.get()) return;
    const destino = camaraCentradaEn(foco, marco, mapa, base * zoomFirme.current);
    // La primera vez se corta directo: al abrir la pestaña la cámara no debe «viajar».
    if (yaCentrada.current) moverCamara(destino, zoomFirme.current);
    else {
      camX.set(destino.x);
      camY.set(destino.y);
      // La copia para React se alinea con la cámara recién medida (una sola vez, al abrir).
      setVista({ x: destino.x, y: destino.y, zoom: zoom.get() });
    }
    yaCentrada.current = true;
    // Solo cuando cambia el foco o el tamaño: moverCamara no debe reiniciar la animación en cada render.
  }, [foco, marco]); // eslint-disable-line react-hooks/exhaustive-deps

  // Al elegir un aldeano, la cámara va hacia él y deja de seguir a la aldea.
  useEffect(() => {
    if (!seleccionId || marco.ancho === 0) return;
    const aldeano = aldeanos.find((item) => String(item.id) === seleccionId);
    if (!aldeano) return;
    siguiendo.set(false);
    const punto = { x: Number(aldeano.posicion?.x || 240), y: MAPA.alto - Number(aldeano.posicion?.y || 300) - 8 };
    moverCamara(camaraCentradaEn(punto, marco, mapa, base * zoomFirme.current), zoomFirme.current);
  }, [seleccionId, perfilGrafico.animacionEscena]); // eslint-disable-line react-hooks/exhaustive-deps

  // Edificio con la ficha al lado (computador): se centra en lo que queda libre. En celular la hoja tapa la escena.
  useEffect(() => {
    const indice = edificios.findIndex((edificio) => edificio.tipoId === edificioId);
    if (!conPanel || indice < 0 || marco.ancho === 0) return;
    const { x, y, ancho, alto } = cajaEnPantalla(edificios[indice], indice, semilla);
    moverCamara(camaraCentradaEn({ x: x + ancho / 2, y: y + alto / 2 }, marco, mapa, base * zoomFirme.current), zoomFirme.current);
  }, [edificioId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Doble toque: vuelve a la vista inicial (zoom 1, centrada en la aldea) y retoma el seguimiento.
  const volverAVistaInicial = useCallback(() => {
    if (marco.ancho === 0) return;
    siguiendo.set(true);
    moverCamara(camaraCentradaEn(foco, marco, mapa, base), 1);
  }, [foco, marco, base, moverCamara]); // eslint-disable-line react-hooks/exhaustive-deps

  // Zoom con los botones (+ y −, anclado al centro y animado): un paso entero por toque.
  const cambiarZoom = useCallback((sentido) => {
    if (marco.ancho === 0) return;
    const desde = objetivo.current || { ...camaraVisible.get(), zoom: zoom.get() };
    const antes = desde.zoom;
    const despues = zoomAsentado(antes + sentido / (base * densidad), base, densidad, 0, zoomLejano);
    const centro = { x: marco.ancho / 2, y: marco.alto / 2 };
    const destino = zoomAnclado(desde, base * antes, base * despues, centro, marco, mapa);
    moverCamara(destino, despues, DURACION_ZOOM_MS);
  }, [marco, base, densidad, zoomLejano, camaraVisible, moverCamara]); // eslint-disable-line react-hooks/exhaustive-deps

  // El botón − no se dibuja con el zoom al mínimo: si tenía el foco del teclado, pasa al + antes de irse.
  const botonAlejar = useRef(null);
  const botonAcercar = useRef(null);
  const refAcercar = useCallback((nodo) => { botonAcercar.current = nodo; globo('Acercar')(nodo); }, []);
  const refAlejar = useCallback((nodo) => {
    if (!nodo && Platform.OS === 'web' && document.activeElement === botonAlejar.current) botonAcercar.current?.focus();
    botonAlejar.current = nodo;
    globo('Alejar')(nodo);
  }, []);

  // Web: la rueda del mouse (o el pellizco del touchpad) acerca y aleja anclado al puntero.
  // Es continuo, así que se aplica directo; cuando la rueda para, el zoom se asienta en un paso entero.
  const marcoRef = useRef(null);
  useEffect(() => {
    const nodo = marcoRef.current;
    if (Platform.OS !== 'web' || !nodo?.addEventListener || marco.ancho === 0) return undefined;
    let espera = null;
    const alGirar = (evento) => {
      evento.preventDefault();
      const rect = nodo.getBoundingClientRect();
      const antes = zoom.get();
      // Firefox mide la rueda en líneas (deltaMode 1) o páginas (2), no en píxeles.
      const pixeles = evento.deltaY * (evento.deltaMode === 1 ? 16 : evento.deltaMode === 2 ? rect.height : 1);
      const despues = acotarZoom(antes * Math.exp(-pixeles * 0.002), zoomMaximo, zoomLejano);
      const ancla = { x: evento.clientX - rect.left, y: evento.clientY - rect.top };
      const destino = zoomAnclado(camaraVisible.get(), base * antes, base * despues, ancla, marco, mapa);
      siguiendo.set(false);
      objetivo.current = null;
      zoom.set(despues);
      camX.set(destino.x);
      camY.set(destino.y);
      clearTimeout(espera);
      espera = setTimeout(() => terminarGesto(ancla), 150);
    };
    nodo.addEventListener('wheel', alGirar, { passive: false });
    return () => {
      clearTimeout(espera);
      nodo.removeEventListener('wheel', alGirar);
    };
  }, [marco, base, zoomMaximo, zoomLejano, camaraVisible, terminarGesto]); // eslint-disable-line react-hooks/exhaustive-deps

  // Gestos (corren en el hilo de UI). Compiten entre sí: con dos dedos gana el pellizco, al mover
  // un dedo gana el arrastre y dos toques rápidos sin moverse son el doble toque.
  const arrastre = usePanGesture({
    minDistance: 4,
    onBegin: () => {
      'worklet';
      huboArrastre.set(false);
    },
    onActivate: () => {
      'worklet';
      huboArrastre.set(true);
      const { x, y } = camaraVisible.get();
      cancelAnimation(camX);
      cancelAnimation(camY);
      cancelAnimation(finMovimiento);
      cancelAnimation(zoom);
      camX.set(x);
      camY.set(y);
      inicioArrastre.set({ x, y });
      siguiendo.set(false);
    },
    onUpdate: (evento) => {
      'worklet';
      // Con dos dedos manda el pellizco. Al volver a uno, el arrastre sigue desde donde quedó la vista.
      if (evento.numberOfPointers > 1) {
        pellizcando.set(true);
        return;
      }
      if (pellizcando.get()) {
        const { x, y } = camaraVisible.get();
        inicioArrastre.set({ x: x - evento.translationX, y: y - evento.translationY });
        pellizcando.set(false);
      }
      const escala = baseCompartida.get() * zoom.get();
      const c = acotarCamara({ x: inicioArrastre.get().x + evento.translationX, y: inicioArrastre.get().y + evento.translationY }, marcoCompartido.get(), mapaCompartido.get(), escala);
      camX.set(c.x);
      camY.set(c.y);
    },
    onDeactivate: (evento) => {
      'worklet';
      if (reducidoCompartido.get()) {
        runOnJS(terminarGesto)();
        return;
      }
      // Inercia al soltar: la vista sigue un poco y frena sola, sin pasar del borde del mapa.
      const limite = limitesCamara(marcoCompartido.get(), mapaCompartido.get(), baseCompartida.get() * zoom.get());
      // Cada eje frena a su ritmo: los dos avisan al terminar y el último deja la copia al día.
      const alFrenar = () => {
        'worklet';
        runOnJS(terminarGesto)();
      };
      camX.set(withDecay({ velocity: evento.velocityX, clamp: [-limite.x, limite.x] }, alFrenar));
      camY.set(withDecay({ velocity: evento.velocityY, clamp: [-limite.y, limite.y] }, alFrenar));
    },
  });
  const pellizco = usePinchGesture({
    onActivate: () => {
      'worklet';
      huboArrastre.set(true);
      const { x, y } = camaraVisible.get();
      cancelAnimation(camX);
      cancelAnimation(camY);
      cancelAnimation(finMovimiento);
      cancelAnimation(zoom);
      camX.set(x);
      camY.set(y);
      inicioPellizco.set({ x, y, zoom: zoom.get() });
      siguiendo.set(false);
    },
    onUpdate: (evento) => {
      'worklet';
      const inicio = inicioPellizco.get();
      const nuevoZoom = acotarZoom(inicio.zoom * evento.scale, maximoCompartido.get(), minimoCompartido.get());
      const c = zoomAnclado(inicio, baseCompartida.get() * inicio.zoom, baseCompartida.get() * nuevoZoom, { x: evento.focalX, y: evento.focalY }, marcoCompartido.get(), mapaCompartido.get());
      zoom.set(nuevoZoom);
      camX.set(c.x);
      camY.set(c.y);
    },
    onDeactivate: () => {
      'worklet';
      runOnJS(terminarGesto)();
    },
  });
  const dobleToque = useTapGesture({
    numberOfTaps: 2,
    onActivate: () => {
      'worklet';
      runOnJS(volverAVistaInicial)();
    },
  });
  // Arrastre y pellizco a la vez: se puede poner el segundo dedo sin levantar el primero.
  const gestos = useCompetingGestures(useSimultaneousGestures(pellizco, arrastre), dobleToque);

  const noche = Number(aldea?.ciclo?.segundos || 0) >= 120;
  // Clima visual de esta estación de este año (src/game/clima.js). No afecta la producción.
  const clima = climaDe(semilla, Number(aldea?.ciclo?.dia || 1), estacion, aldea?.ubicacion?.latitud).id;
  const estacionPaisaje = estacion === 'otoño' ? 'otono' : estacion;
  // Mariposas de pixelfx en primavera y verano: una junto a la granja (o al centro de la aldea) y otra
  // junto al estanque. Solo visual; no aparecen con «Reducir animaciones» ni en ahorro de batería.
  const conMariposas = (estacion === 'primavera' || estacion === 'verano') && animacionEscena && !ahorroBateria && particulas;
  const mariposas = useMemo(() => {
    const granja = edificios.findIndex((edificio) => edificio.tipoId === 'granja');
    const cerca = granja >= 0 ? posicionEdificio(edificios[granja], granja, semilla) : { x: foco.x, y: MAPA.alto - foco.y };
    const { estanque } = generarTrazado(semilla);
    return [{ x: cerca.x + 45, y: MAPA.alto - cerca.y - 45, desfase: 0 }, { x: estanque.x, y: estanque.y - 26, desfase: 0.5 }];
  }, [edificios, semilla, foco]);
  const vueloMariposas = useSharedValue(0);
  useEffect(() => {
    if (!conMariposas) return undefined;
    vueloMariposas.set(0);
    vueloMariposas.set(withRepeat(withTiming(1, { duration: DURACION_MARIPOSA, ...LINEAL }), -1));
    return () => cancelAnimation(vueloMariposas);
  }, [conMariposas, vueloMariposas]);
  // Mapa → pantalla con la copia de React. Es la misma fórmula que mueve el dibujo de Skia.
  const escalaVista = base * vista.zoom;
  const camaraVista = acotarCamara(vista, marco, mapa, escalaVista);
  const anchoAldeano = Math.max(44, 16 * escalaVista);
  const altoAldeano = Math.max(44, 17 * escalaVista);

  // Edificios, viviendas y personas en una sola lista, de atrás hacia delante según dónde se apoyan:
  // quien pasa por detrás de una casa queda tapado y quien está delante la tapa.
  const conPie = [
    ...edificios.map((edificio, indice) => {
      const p = posicionEdificio(edificio, indice, semilla);
      const y = MAPA.alto - p.y;
      return { y, nodo: (
        <Edificio
          key={firmaEdificio(edificio, indice)} atlas={atlas} tipoId={edificio.tipoId} nivel={Number(edificio.nivel || 1)}
          integridad={Number(edificio.integridad ?? 100)} completo={edificio.completo !== false} x={p.x} y={y} nevado={estacion === 'invierno'}
          animarEntrada={escenaLista} reducido={!animacionEscena} hojaPolvo={hojas.polvo}
        />
      ) };
    }),
    ...viviendas.map(({ id, modelo, x, y }) => ({ y, nodo: <Sprite key={id} atlas={atlas} nombre={`vivienda_${modelo}${estacion === 'invierno' ? '_nieve' : ''}`} x={x} y={y} /> })),
    ...aldeanosEscena.map((aldeano, indice) => {
      const x = Math.round(Number(aldeano.posicion?.x || 240 + indice * 18));
      const y = Math.round(MAPA.alto - Number(aldeano.posicion?.y || 300));
      const caminando = Boolean(aldeano.destino);
      const trabajando = aldeano.estadoVida === 'trabajar';
      return { y, nodo: (
        <SpriteAldeano
          key={String(aldeano.id || indice)} atlas={atlas} sprite={spritePersona(aldeano)} herramienta={spriteHerramienta(aldeano)} x={x} y={y}
          espejo={caminando ? Number(aldeano.destino.x) < x : indice % 2 === 0}
          paso={caminando ? Math.floor((x + y) / 12) % 2 : 0} golpe={trabajando ? (Math.floor(aldeano.progresoTrabajo || 0) % 2) * 3 : 0}
          durmiendo={aldeano.estadoVida === 'descansar' && Number(aldeano.necesidades?.energia || 100) < 35}
          carga={Number(aldeano.carga || 0) > 0 ? (aldeano.trabajo === 'lenador' ? 'tronco' : 'saco') : null} emote={aldeano.emote}
          seleccionado={String(aldeano.id) === seleccionId} animarEntrada={escenaLista} reducido={!animacionEscena} seguido={esSeguido(aldeano)}
        />
      ) };
    }),
  ].sort((a, b) => a.y - b.y);

  return (
    <View
      ref={marcoRef}
      style={[styles.frame, style]}
      onLayout={(evento) => {
        const { width, height } = evento.nativeEvent.layout;
        setMarco((actual) => (actual.ancho === width && actual.alto === height ? actual : { ancho: width, alto: height }));
      }}
    >
      {/* Los gestos de cámara solo toman la escena: los botones de zoom y la cinta de metas quedan
          fuera, así dos toques rápidos en «+» no cuentan como el doble toque que reinicia la vista. */}
      <GestureDetector gesture={gestos}>
      <View style={StyleSheet.absoluteFill}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, estiloSacudida]}>
      <Canvas style={StyleSheet.flatten(styles.canvas)}>
        <Group transform={transformacionMapa}>
          <PaisajeAldea atlas={atlas} estacion={estacionPaisaje} semilla={semilla} nivel={nivel} />
          {conPie.map(({ nodo }) => nodo)}
          {conMariposas ? mariposas.map((m, i) => <Group key={`mariposa-${i}`} transform={[{ scale: 0.5 }]} origin={{ x: m.x, y: m.y }}><SpriteEfecto id="mariposa" imagen={hojas.mariposa} x={m.x} y={m.y} progreso={vueloMariposas} desfase={m.desfase} /></Group>) : null}
          <SpriteEfecto id="destello" imagen={hojas.destello} x={destelloX} y={destelloY} progreso={destelloProgreso} />
          {particulas && !ahorroBateria && estacion === 'invierno' && perfilGrafico.coposNieve > 0
            ? Array.from({ length: perfilGrafico.coposNieve }, (_, indice) => {
              const size = indice % 2 === 0 ? 3 : 4;
              return <Rect key={`nieve-${indice}`} x={[90, 210, 470, 650][indice]} y={[50, 130, 80, 170][indice]} width={size} height={size} color="#ffffff" />;
            })
            : null}
        </Group>
        {/* Velo frío leve: la nieve ya marca el invierno; solo hace falta para que se distingan los copos. */}
        {noche ? <Rect x={0} y={0} width={marcoTotal.ancho} height={marcoTotal.alto} color="#182b4a" opacity={0.16} /> : null}
      </Canvas>
      </Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: 0.12 }, temaTiempo.cieloOverlayStyle]} />
      {/* Niebla: un velo parejo y quieto (respeta «reducir animaciones»). */}
      {clima === 'niebla' ? <View pointerEvents="none" style={styles.niebla} /> : null}
      {/* Van antes que los aldeanos: si alguien está delante de una casa, gana la persona. */}
      {marco.ancho > 0 ? edificios.map((edificio, indice) => {
        const { x, y, ancho, alto } = cajaEnPantalla(edificio, indice, semilla);
        const centro = aPantallaCamara({ x: x + ancho / 2, y: y + alto / 2 }, camaraVista, marco, mapa, escalaVista);
        const w = Math.max(44, ancho * escalaVista);
        const h = Math.max(44, alto * escalaVista);
        if (centro.x + w / 2 < 0 || centro.y + h / 2 < 0 || centro.x - w / 2 > marco.ancho || centro.y - h / 2 > marco.alto) return null;
        const nombre = catalogo?.tiposEdificio?.[edificio.tipoId]?.nombre || edificio.tipoId;
        return (
          <Pressable
            key={`tocar-${firmaEdificio(edificio, indice)}`}
            accessibilityRole="button"
            accessibilityLabel={`${nombre}, nivel ${Number(edificio.nivel || 1)}. Ver y mejorar`}
            onPress={() => { if (!huboArrastre.get()) setEdificioId(edificio.tipoId); }}
            style={[styles.tactil, { left: centro.x - w / 2, top: centro.y - h / 2, width: w, height: h }]}
          />
        );
      }) : null}
      {marco.ancho > 0 ? aldeanosEscena.map((aldeano, indice) => {
        const x = Number(aldeano.posicion?.x || 240 + indice * 18);
        const y = MAPA.alto - Number(aldeano.posicion?.y || 300);
        // Centro del sprite (16×17, apoyado en los pies); el área táctil mide 44×44 pt o lo que mida el sprite.
        // shortcut: mientras la cámara se mueve (≤0,35 s o la inercia) estas áreas siguen en la posición
        // anterior; se ponen al día al terminar. Si molesta, ocultarlas mientras la cámara se mueve.
        // zIndex = altura en el mapa, como el orden del dibujo (conPie): en un grupo se elige a quien se ve delante.
        const punto = aPantallaCamara({ x, y: y - 8 }, camaraVista, marco, mapa, escalaVista);
        if (punto.x < 0 || punto.y < 0 || punto.x > marco.ancho || punto.y > marco.alto) return null;
        return (
          <Pressable
            key={`tocar-${aldeano.id || indice}`}
            accessibilityRole="button"
            accessibilityLabel={`Seleccionar a ${aldeano.nombre || 'aldeano'}${esSeguido(aldeano) ? ', la persona que sigues' : ''}`}
            onPress={() => { if (!huboArrastre.get()) onSeleccionarAldeano?.(aldeano); }}
            style={[styles.tactil, { left: punto.x - anchoAldeano / 2, top: punto.y - altoAldeano / 2, width: anchoAldeano, height: altoAldeano, zIndex: Math.round(y) }]}
          />
        );
      }) : null}
      </View>
      </GestureDetector>
      {!ahorroBateria && particulas && perfilGrafico.particulas > 0 ? (
        <ParticulasAmbiente estacion={estacion} clima={clima} enabled={particulas} ahorroBateria={ahorroBateria} cantidad={perfilGrafico.particulas} />
      ) : null}
      {children}
      <View style={[styles.controles, conPanel && styles.controlesConPanel]} pointerEvents="box-none" dataSet={{ conservaFicha: '' }}>
        {vista.zoom > zoomLejano ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Alejar la vista" ref={refAlejar} style={styles.zoom} onPress={() => cambiarZoom(-1)}>
            <Text style={styles.zoomTexto}>−</Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Acercar la vista" ref={refAcercar} accessibilityState={{ disabled: vista.zoom >= zoomMaximo }} disabled={vista.zoom >= zoomMaximo} style={[styles.zoom, vista.zoom >= zoomMaximo && styles.zoomInactivo]} onPress={() => cambiarZoom(1)}>
          <Text style={styles.zoomTexto}>+</Text>
        </Pressable>
      </View>
      {edificioId ? <EdificioBottomSheet key={edificioId} tipoId={edificioId} onClose={cerrarEdificio} /> : null}
    </View>
  );
}

export const PixelVillage = memo(PixelVillageComponent);

const styles = StyleSheet.create({
  frame: { width: '100%', height: 360, overflow: 'hidden', borderRadius: 12, backgroundColor: '#84c669' },
  canvas: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 },
  tactil: { position: 'absolute', borderRadius: 4 },
  niebla: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, opacity: 0.25, backgroundColor: theme.colors.pergaminoClaro },
  controles: { position: 'absolute', right: 8, top: 8, flexDirection: 'row', gap: 8 },
  controlesConPanel: { right: ANCHO_PANEL_LATERAL + 8 },
  zoom: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 4,
    borderWidth: 2,
    borderTopColor: '#fff8df',
    borderLeftColor: '#fff8df',
    borderBottomColor: theme.colors.maderaTenue,
    borderRightColor: theme.colors.maderaTenue,
    backgroundColor: theme.colors.pergamino,
  },
  zoomInactivo: { opacity: 0.5 },
  zoomTexto: { color: theme.colors.troncoOscuro, fontSize: 24, lineHeight: 28, fontWeight: theme.typography.weights.bold },
});
