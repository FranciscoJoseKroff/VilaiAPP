import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { catalogoMetas } from '../metas/metas';
import { leerEstadosGuardados, marcarCumplidas, progresoMeta, sugerenciasDinamicas } from '../game/metasLogica';

const SIN_CAPACIDADES = {};
const SIN_PRODUCCION = {};
const REINTENTO_LECTURA_MS = 5000;

export function useMetas(estadoJuego, opciones = {}) {
  const aldea = estadoJuego?.aldea;
  const capacidades = opciones.capacidades || SIN_CAPACIDADES;
  const produccion = opciones.produccion || SIN_PRODUCCION;
  const onRecompensa = opciones.onRecompensa;
  // Este hook se monta antes de que llegue la aldea: sin _id no hay clave, así que no se lee ni se guarda nada.
  const clave = aldea?._id ? `vilai_metas:${aldea._id}` : null;
  // Los estados viajan junto a la clave de la que salieron: si se cambia de aldea, dejan de valer al instante.
  const [carga, setCarga] = useState({ clave: null, estados: null });
  const cargaRef = useRef(carga);
  const cargadas = clave !== null && carga.clave === clave;

  useEffect(() => {
    if (!clave) return undefined;
    let activo = true;
    let reintento;
    const leer = () => AsyncStorage.getItem(clave).then((guardado) => {
      if (!activo) return;
      cargaRef.current = { clave, estados: leerEstadosGuardados(guardado) };
      setCarga(cargaRef.current);
    }).catch(() => {
      // Si la lectura falla no se sabe qué se reclamó: se reintenta y, mientras tanto, no se guarda encima.
      if (activo) reintento = setTimeout(leer, REINTENTO_LECTURA_MS);
    });
    leer();
    return () => { activo = false; clearTimeout(reintento); };
  }, [clave]);

  const actualizar = useCallback((estados) => {
    cargaRef.current = { clave, estados };
    setCarga(cargaRef.current);
    AsyncStorage.setItem(clave, JSON.stringify(estados)).catch(() => {});
  }, [clave]);

  useEffect(() => {
    if (!cargadas) return;
    const { estados } = cargaRef.current;
    const siguientes = marcarCumplidas(estados, aldea);
    if (siguientes !== estados) actualizar(siguientes);
  }, [aldea, cargadas, actualizar]);

  const reclamar = useCallback((id) => {
    const { clave: claveCargada, estados } = cargaRef.current;
    const meta = catalogoMetas.find((item) => item.id === id);
    // Se mira la ref y no el estado: un doble toque llega antes de que React vuelva a dibujar.
    if (!meta || !clave || claveCargada !== clave || estados[id] !== 'lista') return false;
    actualizar({ ...estados, [id]: 'reclamada' });
    onRecompensa?.(meta);
    return true;
  }, [clave, actualizar, onRecompensa]);

  const metas = useMemo(() => (cargadas ? catalogoMetas : [])
    .map((meta) => ({ ...meta, estado: carga.estados[meta.id] }))
    .filter((meta) => meta.estado !== 'reclamada'), [cargadas, carga]);

  const sugerencias = useMemo(() => sugerenciasDinamicas(aldea, capacidades, produccion), [aldea, capacidades, produccion]);
  const porReclamar = metas.filter((meta) => meta.estado === 'lista').length;

  return { metas, porReclamar, reclamar, progresoMeta: (meta) => progresoMeta(meta, aldea), sugerencias, cargadas };
}
