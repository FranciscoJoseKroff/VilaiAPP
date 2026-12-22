import React, { memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, useCompetingGestures, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import { Canvas, Circle, Group, Rect } from '@shopify/react-native-skia';
import { aldeanosStore } from '../simulacion/villagerStore';
import { medidasEdificio, posicionEdificio } from '../simulacion/mundo';
import { VIVIENDA, generarTrazado, mapaDe, nivelExpansion, viviendasDe } from '../simulacion/trazado';
import { theme } from '../../theme';
import { ParticulasAmbiente } from './scene/ParticulasAmbiente';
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
import { detallesFachada, rectangulosTejado, variacionEdificio } from '../game/variacionEdificio';
import Animated, { cancelAnimation, Easing, runOnJS, useAnimatedStyle, useDerivedValue, useSharedValue, withDecay, withRepeat, withSpring, withTiming } from 'react-native-reanimated';
import { desplazamientoSacudida, duracionSacudida, suscribirCelebracion, suscribirSacudida } from '../game/sensacion';
import {
  acotarCamara, acotarZoom, aPantalla as aPantallaCamara, camaraCentradaEn, DURACION_CAMARA_MS, DURACION_ZOOM_MS,
  focoDeEdificios, limitesCamara, zoomAnclado, ZOOM_MAXIMO, ZOOM_MINIMO,
} from '../game/camara';

// Escala fija: un aldeano (23 unidades) mide unos 26 pt; el paisaje rellena lo que el mapa no cubre.
const ESCALA_ESCENA = 1.15;
const noSuscribirse = () => () => {};
const COLORES_PROFESION = {
  lenador: '#6d4b2c',
  granjero: '#d7a23b',
  minero: '#737d8c',
  sin_oficio: '#6f9f5c',
};

function firmaEdificio(edificio, indice) {
  return String(edificio._id || `${edificio.tipoId || 'edificio'}-${edificio.x || 0}-${edificio.y || 0}-${indice}`);
}

// «Sensación de juego»: resortes con un poco de rebote (vuelven a 1 pasando un poco de largo).
const RESORTE_POP = { damping: 9, stiffness: 260 };

function SpriteAldeano({ aldeano, indice, ahora, seleccionado, animarEntrada, reducido, seguido }) {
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
  const posicion = aldeano.posicion || { x: 240, y: 300 };
  const x = Number(posicion.x || 0);
  const y = MAPA.alto - Number(posicion.y || 0);
  const destino = aldeano.destino;
  const direccion = destino ? Math.sign(Number(destino.x) - x) : ((indice % 2) * 2 - 1);
  const caminando = Boolean(destino) || aldeano.estadoVida === 'ir_al_trabajo';
  const durmiendo = aldeano.estadoVida === 'descansar' && Number(aldeano.necesidades?.energia || 100) < 35;
  const frame = caminando ? Math.floor(ahora / 180 + indice) % 2 : 0;
  const escala = direccion < 0 ? -1 : 1;
  const ropa = COLORES_PROFESION[aldeano.profesion || aldeano.trabajo] || COLORES_PROFESION.sin_oficio;
  const pieles = ['#dba77a', '#b9784f', '#7f4f32'];
  const pelos = ['#493225', '#7a4a2d', '#d8c48b'];
  const piel = pieles[indice % pieles.length];
  const pelo = pelos[(indice * 2) % pelos.length];
  const cargaVisible = Number(aldeano.carga || 0) > 0;

  return (
    // Espejo en el lugar: tras scaleX(-1) se corre -12 (el ancho del sprite) para que siga ocupando x..x+12.
    <Group transform={[{ translateX: x }, { translateY: y }, { scaleX: escala }, { translateX: direccion < 0 ? -12 : 0 }]}>
      {seleccionado ? (
        <Circle cx={4} cy={25} r={radioAnillo} color="#e7b85c" style="stroke" strokeWidth={2} />
      ) : null}
      <Group origin={{ x: 6, y: 23 }} transform={transformacionPop}>
      <Rect x={-2} y={18} width={10 + frame * 2} height={2} color="#5d3f2a" opacity={0.45} />
      {durmiendo ? (
        <>
          <Rect x={-4} y={8} width={17} height={7} color={ropa} />
          <Rect x={9} y={3} width={7} height={7} color={piel} />
        </>
      ) : (
        <>
          <Rect x={1} y={0} width={10} height={6} color={pelo} />
          <Rect x={2} y={4} width={8} height={7} color={piel} />
          <Rect x={0} y={10} width={12} height={8} color={ropa} />
          <Rect x={-1 + frame} y={18} width={5} height={5} color="#4b3526" />
          <Rect x={7 - frame} y={18} width={5} height={5} color="#4b3526" />
          {aldeano.estadoVida === 'trabajar' ? (
            <Rect x={12} y={7 + (frame ? 2 : -1)} width={2} height={11} color="#7b5133" />
          ) : null}
        </>
      )}
      {cargaVisible ? <Rect x={2} y={-8} width={8} height={5} color="#9b6738" /> : null}
      {aldeano.emote ? <Emote tipo={aldeano.emote} /> : null}
      {seguido ? <Estrella /> : null}
      </Group>
    </Group>
  );
}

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

// Tres franjas de niebla a distintas alturas (porcentajes del marco) y transparencias.
const NIEBLA = [
  { top: '12%', height: '18%', opacity: 0.22 },
  { top: '42%', height: '22%', opacity: 0.28 },
  { top: '72%', height: '16%', opacity: 0.2 },
];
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

function Edificio({ edificio, indice, semilla, animarEntrada, reducido, hojaPolvo }) {
  const posicion = posicionEdificio(edificio, indice, semilla);
  const x = posicion.x;
  const y = MAPA.alto - posicion.y;
  const tipoId = edificio.tipoId;
  const torre = tipoId === 'torreVigilancia';
  const { ancho, alto } = medidasEdificio(edificio);
  const completo = edificio.completo !== false;
  const colores = {
    aserradero: ['#8b5a3c', '#d39a62'],
    granja: ['#c9a24a', '#6f9c4c'],
    mina: ['#777d83', '#4b5056'],
    casa: ['#b96d45', '#deaa72'],
    taberna: [theme.colors.terracota, theme.colors.vino],
    biblioteca: [theme.colors.papelPergamino, theme.colors.azulBruma],
    torreVigilancia: [theme.colors.maderaEnvejecida, theme.colors.castañoOscuro],
  };
  // Los tipos sin color propio (casa, granero, almacén, molino…) toman el tejado de su variación,
  // así no se ven idénticos; la forma del tejado, la chimenea, las ventanas y la puerta varían en todos.
  const variacion = useMemo(() => variacionEdificio(semilla, tipoId), [semilla, tipoId]);
  const [pared, techoPropio] = colores[tipoId] || colores.casa;
  const techo = colores[tipoId] ? techoPropio : variacion.tejado;
  const fachada = detallesFachada(variacion, x, ancho);
  const conVentanas = !torre && tipoId !== 'taberna' && tipoId !== 'biblioteca';
  const nivel = Number(edificio.nivel || 1);
  const integridad = Number(edificio.integridad ?? 100);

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
  const baseX = x + ancho / 2;
  const baseY = y + 10 + alto;

  return (
    <Group>
      <Group origin={{ x: baseX, y: baseY }} transform={transformacionPop}>
      <Rect x={x - 4} y={y + 30} width={ancho + 8} height={5} color="#3f5a32" opacity={0.55} />
      <Rect x={x} y={y + 10} width={ancho} height={alto} color={completo ? pared : '#9a7654'} />
      {torre ? (
        <>
          <Rect x={x - 4} y={y + 2} width={ancho + 8} height={9} color={completo ? techo : '#aa8d63'} />
          <Rect x={x + 4} y={y - 7} width={5} height={9} color={completo ? techo : '#aa8d63'} />
          <Rect x={x + 19} y={y - 7} width={5} height={9} color={completo ? techo : '#aa8d63'} />
          <Rect x={x + 9} y={y + 23} width={10} height={8} color={theme.colors.luzVentana} />
          <Rect x={x + 9} y={y + 44} width={10} height={18} color="#4a3327" />
        </>
      ) : (
        <>
          {variacion.chimenea ? <Rect x={x + ancho - 16} y={y - 10} width={6} height={14} color={theme.colors.castañoOscuro} /> : null}
          {rectangulosTejado(variacion.forma, x, y, ancho).map(([rx, ry, rw, rh], i) => (
            <Rect key={`tejado-${i}`} x={rx} y={ry} width={rw} height={rh} color={completo ? techo : '#aa8d63'} />
          ))}
        </>
      )}
      {!completo ? (
        <>
          <Rect x={x + 5} y={y - 12} width={3} height={34} color="#6b4a32" />
          <Rect x={x + ancho - 8} y={y - 12} width={3} height={34} color="#6b4a32" />
        </>
      ) : null}
      {torre ? <Rect x={x + ancho / 2 - 4} y={y + alto - 18} width={8} height={18} color="#4a3327" /> : <Rect x={fachada.puerta} y={y + alto - 18} width={8} height={18} color="#4a3327" />}
      {conVentanas ? fachada.ventanas.map((vx) => <Rect key={`ventana-${vx}`} x={vx} y={y + 18} width={7} height={6} color={theme.colors.luzVentana} />) : null}
      {tipoId === 'taberna' ? (
        <>
          <Rect x={x + ancho - 8} y={y + 15} width={16} height={13} color={theme.colors.doradoMadera} />
          <Rect x={x + ancho - 5} y={y + 18} width={7} height={7} color={theme.colors.pergaminoClaro} />
          <Rect x={x + ancho + 2} y={y + 19} width={4} height={5} color={theme.colors.pergaminoClaro} />
        </>
      ) : null}
      {tipoId === 'biblioteca' ? (
        <>
          <Rect x={x + 7} y={y + 22} width={ancho - 14} height={3} color={theme.colors.castañoOscuro} />
          <Rect x={x + 9} y={y + 14} width={5} height={8} color={theme.colors.coral} />
          <Rect x={x + 15} y={y + 12} width={5} height={10} color={theme.colors.azulBruma} />
          <Rect x={x + 21} y={y + 15} width={5} height={7} color={theme.colors.acento} />
          <Rect x={x + 7} y={y + 35} width={ancho - 14} height={3} color={theme.colors.castañoOscuro} />
          <Rect x={x + 10} y={y + 27} width={5} height={8} color={theme.colors.azulBruma} />
          <Rect x={x + 17} y={y + 29} width={5} height={6} color={theme.colors.coral} />
        </>
      ) : null}
      <Rect x={x} y={y + 2} width={ancho} height={alto + 8} color={theme.colors.peligro} opacity={destello} />
      </Group>
      {/* Nube de polvo de pixelfx (spawn/poof) que se apoya en la base del edificio. */}
      <SpriteEfecto id="polvo" imagen={hojaPolvo} x={baseX} y={baseY} progreso={polvo} />
    </Group>
  );
}

// Vivienda decorativa de las zonas de expansión (trazado.js): no se guarda ni produce; muestra que la
// aldea crece con su población. Cada una varía según su lote.
const PAREDES_VIVIENDA = [theme.colors.maderaEnvejecida, theme.colors.doradoMadera];
const Vivienda = memo(function Vivienda({ vivienda, semilla }) {
  const { x, y } = vivienda;
  const variacion = variacionEdificio(semilla, `vivienda:${vivienda.id}`);
  const { ancho, alto } = VIVIENDA;
  const fachada = detallesFachada({ ...variacion, ventanas: Math.min(1, variacion.ventanas) }, x, ancho);
  const pared = PAREDES_VIVIENDA[variacion.ventanas % PAREDES_VIVIENDA.length];
  return (
    <Group>
      <Rect x={x - 3} y={y + 10 + alto - 2} width={ancho + 6} height={4} color="#3f5a32" opacity={0.5} />
      <Rect x={x} y={y + 10} width={ancho} height={alto} color={pared} />
      {variacion.chimenea ? <Rect x={x + ancho - 10} y={y - 10} width={5} height={14} color={theme.colors.castañoOscuro} /> : null}
      {rectangulosTejado(variacion.forma, x, y, ancho).map(([rx, ry, rw, rh], i) => <Rect key={i} x={rx} y={ry} width={rw} height={rh} color={variacion.tejado} />)}
      <Rect x={fachada.puerta} y={y + 10 + alto - 12} width={8} height={12} color="#4a3327" />
      {fachada.ventanas.map((vx) => <Rect key={`v-${vx}`} x={vx} y={y + 15} width={6} height={5} color={theme.colors.luzVentana} />)}
    </Group>
  );
});

function PixelVillageComponent({ aldea, estacion = 'primavera', ahorroBateria = false, particulas = true, aldeanoSeleccionadoId = null, onSeleccionarAldeano, style, children }) {
  const [ahora] = useState(0);
  const [marco, setMarco] = useState({ ancho: 0, alto: 0 });
  // Lo que ya estaba al abrir la escena no rebota; solo lo que aparece después (construir, llegar).
  const [escenaLista, setEscenaLista] = useState(false);
  useEffect(() => {
    const temporizador = setTimeout(() => setEscenaLista(true), 1500);
    return () => clearTimeout(temporizador);
  }, []);
  const seleccionId = String(aldeanoSeleccionadoId || '');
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
  const viviendas = useMemo(() => viviendasDe(semilla, poblacion), [semilla, poblacion]);
  // Efectos de pixelfx: las hojas se cargan una vez para toda la escena.
  const hojas = useHojasEfectos();

  // ── Cámara (ver src/game/camara.js) ──
  // Vive en SharedValues del hilo de UI: arrastrar y pellizcar no re-renderizan React (antes cada
  // movimiento del dedo volvía a dibujar toda la escena). `vista` es una copia para React, solo para
  // las áreas táctiles de los aldeanos y los botones de zoom; se actualiza al terminar cada movimiento.
  const camX = useSharedValue(0);
  const camY = useSharedValue(0);
  const zoom = useSharedValue(1);
  const marcoCompartido = useSharedValue({ ancho: 0, alto: 0 });
  // Tamaño del mapa (crece con la expansión) para los worklets de la cámara.
  const mapaCompartido = useSharedValue(mapa);
  useEffect(() => { mapaCompartido.set(mapa); }, [mapa, mapaCompartido]);
  const reducidoCompartido = useSharedValue(!animacionEscena);
  // true: la cámara sigue el centro de la aldea; al arrastrar o elegir un aldeano pasa a ser manual.
  const siguiendo = useSharedValue(true);
  const inicioArrastre = useSharedValue({ x: 0, y: 0 });
  const pellizcando = useSharedValue(false);
  const inicioPellizco = useSharedValue({ x: 0, y: 0, zoom: 1 });
  const finMovimiento = useSharedValue(0);
  const [vista, setVista] = useState({ x: 0, y: 0, zoom: 1 });
  // Destino de la animación en curso: dos toques rápidos en + suman dos pasos, no uno.
  const objetivo = useRef(null);
  useEffect(() => { reducidoCompartido.set(!animacionEscena); }, [animacionEscena, reducidoCompartido]);


  // Lo que se dibuja siempre pasa por acotarCamara: aunque una animación de zoom y otra de
  // desplazamiento vayan a destiempo, la vista nunca muestra lo que hay fuera del mapa.
  const camaraVisible = useDerivedValue(() => {
    const escala = ESCALA_ESCENA * zoom.value;
    return { ...acotarCamara({ x: camX.value, y: camY.value }, marcoCompartido.value, mapaCompartido.value, escala), escala };
  });
  const transformacionMapa = useDerivedValue(() => {
    const { ancho, alto } = marcoCompartido.value;
    const { x, y, escala } = camaraVisible.value;
    return [
      { translateX: ancho / 2 + x },
      { translateY: alto / 2 + y },
      { scale: escala },
      { translateX: -mapaCompartido.value.ancho / 2 },
      { translateY: -MAPA.alto / 2 },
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
    const p = posicionEdificio(edificio, indice, semilla);
    return { x: p.x, y: MAPA.alto - p.y };
  }), mapa), [edificios, semilla, mapa]);
  const yaCentrada = useRef(false);
  useEffect(() => {
    if (marco.ancho === 0 || !siguiendo.get()) return;
    const destino = camaraCentradaEn(foco, marco, mapa, ESCALA_ESCENA * zoom.get());
    // La primera vez se corta directo: al abrir la pestaña la cámara no debe «viajar».
    if (yaCentrada.current) moverCamara(destino, zoom.get());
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
    const punto = { x: Number(aldeano.posicion?.x || 240), y: MAPA.alto - Number(aldeano.posicion?.y || 300) };
    moverCamara(camaraCentradaEn(punto, marco, mapa, ESCALA_ESCENA * zoom.get()), zoom.get());
  }, [seleccionId, perfilGrafico.animacionEscena]); // eslint-disable-line react-hooks/exhaustive-deps

  // Doble toque: vuelve a la vista inicial (zoom 1, centrada en la aldea) y retoma el seguimiento.
  const volverAVistaInicial = useCallback(() => {
    if (marco.ancho === 0) return;
    siguiendo.set(true);
    moverCamara(camaraCentradaEn(foco, marco, mapa, ESCALA_ESCENA), 1);
  }, [foco, marco, moverCamara]); // eslint-disable-line react-hooks/exhaustive-deps

  // Zoom con los botones (+ y −, anclado al centro y animado).
  const cambiarZoom = useCallback((delta) => {
    if (marco.ancho === 0) return;
    const base = objetivo.current || { ...camaraVisible.get(), zoom: zoom.get() };
    const antes = base.zoom;
    const despues = acotarZoom(Math.round((antes + delta) * 4) / 4);
    const centro = { x: marco.ancho / 2, y: marco.alto / 2 };
    const destino = zoomAnclado(base, ESCALA_ESCENA * antes, ESCALA_ESCENA * despues, centro, marco, mapa);
    moverCamara(destino, despues, DURACION_ZOOM_MS);
  }, [marco, camaraVisible, moverCamara]); // eslint-disable-line react-hooks/exhaustive-deps

  // Web: la rueda del mouse (o el pellizco del touchpad) acerca y aleja anclado al puntero.
  // Es continuo, así que se aplica directo y la copia para React se actualiza cuando la rueda para.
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
      const despues = acotarZoom(antes * Math.exp(-pixeles * 0.002));
      const ancla = { x: evento.clientX - rect.left, y: evento.clientY - rect.top };
      const destino = zoomAnclado(camaraVisible.get(), ESCALA_ESCENA * antes, ESCALA_ESCENA * despues, ancla, marco, mapa);
      siguiendo.set(false);
      objetivo.current = null;
      zoom.set(despues);
      camX.set(destino.x);
      camY.set(destino.y);
      clearTimeout(espera);
      espera = setTimeout(sincronizarVista, 150);
    };
    nodo.addEventListener('wheel', alGirar, { passive: false });
    return () => {
      clearTimeout(espera);
      nodo.removeEventListener('wheel', alGirar);
    };
  }, [marco, camaraVisible, sincronizarVista]); // eslint-disable-line react-hooks/exhaustive-deps

  // Gestos (corren en el hilo de UI). Compiten entre sí: con dos dedos gana el pellizco, al mover
  // un dedo gana el arrastre y dos toques rápidos sin moverse son el doble toque.
  const arrastre = usePanGesture({
    minDistance: 4,
    onActivate: () => {
      'worklet';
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
      const escala = ESCALA_ESCENA * zoom.get();
      const c = acotarCamara({ x: inicioArrastre.get().x + evento.translationX, y: inicioArrastre.get().y + evento.translationY }, marcoCompartido.get(), mapaCompartido.get(), escala);
      camX.set(c.x);
      camY.set(c.y);
    },
    onDeactivate: (evento) => {
      'worklet';
      if (reducidoCompartido.get()) {
        runOnJS(sincronizarVista)();
        return;
      }
      // Inercia al soltar: la vista sigue un poco y frena sola, sin pasar del borde del mapa.
      const limite = limitesCamara(marcoCompartido.get(), mapaCompartido.get(), ESCALA_ESCENA * zoom.get());
      // Cada eje frena a su ritmo: los dos avisan al terminar y el último deja la copia al día.
      const alFrenar = () => {
        'worklet';
        runOnJS(sincronizarVista)();
      };
      camX.set(withDecay({ velocity: evento.velocityX, clamp: [-limite.x, limite.x] }, alFrenar));
      camY.set(withDecay({ velocity: evento.velocityY, clamp: [-limite.y, limite.y] }, alFrenar));
    },
  });
  const pellizco = usePinchGesture({
    onActivate: () => {
      'worklet';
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
      const nuevoZoom = acotarZoom(inicio.zoom * evento.scale);
      const c = zoomAnclado(inicio, ESCALA_ESCENA * inicio.zoom, ESCALA_ESCENA * nuevoZoom, { x: evento.focalX, y: evento.focalY }, marcoCompartido.get(), mapaCompartido.get());
      zoom.set(nuevoZoom);
      camX.set(c.x);
      camY.set(c.y);
    },
    onDeactivate: () => {
      'worklet';
      runOnJS(sincronizarVista)();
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
    return [{ x: cerca.x + 20, y: MAPA.alto - cerca.y - 20, desfase: 0 }, { x: estanque.x, y: estanque.y - 26, desfase: 0.5 }];
  }, [edificios, semilla, foco]);
  const vueloMariposas = useSharedValue(0);
  useEffect(() => {
    if (!conMariposas) return undefined;
    vueloMariposas.set(0);
    vueloMariposas.set(withRepeat(withTiming(1, { duration: DURACION_MARIPOSA, ...LINEAL }), -1));
    return () => cancelAnimation(vueloMariposas);
  }, [conMariposas, vueloMariposas]);
  // Mapa → pantalla con la copia de React. Es la misma fórmula que mueve el dibujo de Skia.
  const escalaVista = ESCALA_ESCENA * vista.zoom;
  const camaraVista = acotarCamara(vista, marco, mapa, escalaVista);

  return (
    <View
      ref={marcoRef}
      style={[styles.frame, style]}
      onLayout={(evento) => {
        const { width, height } = evento.nativeEvent.layout;
        marcoCompartido.set({ ancho: width, alto: height });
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
          <PaisajeAldea estacion={estacionPaisaje} semilla={semilla} nivel={nivel} />
          {edificios.map((edificio, indice) => <Edificio key={firmaEdificio(edificio, indice)} edificio={edificio} indice={indice} semilla={semilla} animarEntrada={escenaLista} reducido={!perfilGrafico.animacionEscena} hojaPolvo={hojas.polvo} />)}
          {viviendas.map((vivienda) => <Vivienda key={vivienda.id} vivienda={vivienda} semilla={semilla} />)}
          {aldeanosEscena.map((aldeano, indice) => <SpriteAldeano key={String(aldeano.id || indice)} aldeano={aldeano} indice={indice} ahora={ahora} seleccionado={String(aldeano.id) === seleccionId} animarEntrada={escenaLista} reducido={!perfilGrafico.animacionEscena} seguido={esSeguido(aldeano)} />)}
          {conMariposas ? mariposas.map((m, i) => <SpriteEfecto key={`mariposa-${i}`} id="mariposa" imagen={hojas.mariposa} x={m.x} y={m.y} progreso={vueloMariposas} desfase={m.desfase} />) : null}
          <SpriteEfecto id="destello" imagen={hojas.destello} x={destelloX} y={destelloY} progreso={destelloProgreso} />
          {particulas && !ahorroBateria && estacion === 'invierno' && perfilGrafico.coposNieve > 0
            ? Array.from({ length: perfilGrafico.coposNieve }, (_, indice) => {
              const size = indice % 2 === 0 ? 3 : 4;
              return <Rect key={`nieve-${indice}`} x={[90, 210, 470, 650][indice]} y={[50, 130, 80, 170][indice]} width={size} height={size} color="#ffffff" />;
            })
            : null}
        </Group>
        {noche ? <Rect x={0} y={0} width={marco.ancho} height={marco.alto} color="#182b4a" opacity={0.48} /> : null}
      </Canvas>
      </Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: 0.12 }, temaTiempo.cieloOverlayStyle]} />
      {/* Niebla: franjas translúcidas quietas (no se mueven, así respeta «reducir animaciones»). */}
      {clima === 'niebla' ? NIEBLA.map((franja, indice) => <View key={`niebla-${indice}`} pointerEvents="none" style={[styles.niebla, franja]} />) : null}
      {marco.ancho > 0 ? aldeanosEscena.map((aldeano, indice) => {
        const x = Number(aldeano.posicion?.x || 240 + indice * 18);
        const y = MAPA.alto - Number(aldeano.posicion?.y || 300);
        // Centro del sprite (12×23 en coordenadas del mapa); el área táctil mide 44×44 pt.
        // shortcut: mientras la cámara se mueve (≤0,35 s o la inercia) estas áreas siguen en la posición
        // anterior; se ponen al día al terminar. Si molesta, ocultarlas mientras la cámara se mueve.
        const punto = aPantallaCamara({ x: x + 6, y: y + 11 }, camaraVista, marco, mapa, escalaVista);
        if (punto.x < 0 || punto.y < 0 || punto.x > marco.ancho || punto.y > marco.alto) return null;
        return (
          <Pressable
            key={`tocar-${aldeano.id || indice}`}
            accessibilityRole="button"
            accessibilityLabel={`Seleccionar a ${aldeano.nombre || 'aldeano'}${esSeguido(aldeano) ? ', la persona que sigues' : ''}`}
            onPress={() => onSeleccionarAldeano?.(aldeano)}
            style={[styles.aldeanoTactil, { left: punto.x - 22, top: punto.y - 22 }]}
          />
        );
      }) : null}
      </View>
      </GestureDetector>
      {!ahorroBateria && particulas && perfilGrafico.particulas > 0 ? (
        <ParticulasAmbiente estacion={estacion} clima={clima} enabled={particulas} ahorroBateria={ahorroBateria} cantidad={perfilGrafico.particulas} />
      ) : null}
      {children}
      <View style={styles.controles} pointerEvents="box-none">
        <Pressable accessibilityRole="button" accessibilityLabel="Alejar la vista" accessibilityState={{ disabled: vista.zoom <= ZOOM_MINIMO }} disabled={vista.zoom <= ZOOM_MINIMO} style={[styles.zoom, vista.zoom <= ZOOM_MINIMO && styles.zoomInactivo]} onPress={() => cambiarZoom(-0.25)}>
          <Text style={styles.zoomTexto}>−</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Acercar la vista" accessibilityState={{ disabled: vista.zoom >= ZOOM_MAXIMO }} disabled={vista.zoom >= ZOOM_MAXIMO} style={[styles.zoom, vista.zoom >= ZOOM_MAXIMO && styles.zoomInactivo]} onPress={() => cambiarZoom(0.25)}>
          <Text style={styles.zoomTexto}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

export const PixelVillage = memo(PixelVillageComponent);

const styles = StyleSheet.create({
  frame: { width: '100%', height: 360, overflow: 'hidden', borderRadius: 12, backgroundColor: '#82b861' },
  canvas: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 },
  aldeanoTactil: { position: 'absolute', width: 44, height: 44, borderRadius: 22 },
  niebla: { position: 'absolute', left: 0, right: 0, backgroundColor: theme.colors.pergaminoClaro },
  controles: { position: 'absolute', right: 8, top: 8, flexDirection: 'row', gap: 8 },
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
