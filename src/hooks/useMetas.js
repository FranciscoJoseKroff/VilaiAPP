import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { catalogoMetas } from '../metas/metas';
import { estadosDeMetas, idsReclamadas, leerEstadosGuardados, marcarCumplidas, progresoMeta, sugerenciasDinamicas } from '../game/metasLogica';

const SIN_CAPACIDADES = {};
const SIN_PRODUCCION = {};
const SIN_RECLAMADAS = [];
const REINTENTO_LECTURA_MS = 5000;

// Lo reclamado vive en la aldea (`metasReclamadas`), junto con el premio. En el teléfono queda qué metas se
// cumplieron alguna vez, para que una «lista» no vuelva atrás al gastar el recurso.
export function useMetas(juego) {
  const { aldea, aldeaRef, sesionAldea, reclamarRecompensa, sembrarMetas } = juego;
  const capacidades = juego.capacidades || SIN_CAPACIDADES;
  const produccion = juego.produccion || SIN_PRODUCCION;
  // Un escenario comparte _id con la aldea real: sus metas quedan en memoria y no tocan las del teléfono.
  const demo = Boolean(juego.tieneRespaldo);
  // Este hook se monta antes de que llegue la aldea: sin _id no hay clave, así que no se lee ni se guarda nada.
  const clave = aldea?._id ? `vilai_metas:${aldea._id}` : null;
  const partida = clave && `${clave}:${sesionAldea}`;
  // Los estados viajan junto a la partida de la que salieron: si se cambia de aldea, dejan de valer al instante.
  const [carga, setCarga] = useState({ partida: null, estados: null });
  const cargaRef = useRef(carga);
  const leidas = partida !== null && carga.partida === partida;
  // Sin el campo, es una partida anterior a él: no se muestra nada hasta sembrarlo (se cobrarían otra vez).
  const reclamadas = aldea?.metasReclamadas ?? (demo ? SIN_RECLAMADAS : null);
  const cargadas = leidas && reclamadas !== null;

  useEffect(() => {
    if (!partida) return undefined;
    let activo = true;
    let reintento;
    const leer = () => (demo ? Promise.resolve(null) : AsyncStorage.getItem(clave)).then((guardado) => {
      if (!activo) return;
      cargaRef.current = { partida, estados: leerEstadosGuardados(guardado) };
      setCarga(cargaRef.current);
    }).catch(() => {
      // Si la lectura falla no se sabe qué se reclamó: se reintenta y, mientras tanto, no se guarda encima.
      if (activo) reintento = setTimeout(leer, REINTENTO_LECTURA_MS);
    });
    leer();
    return () => { activo = false; clearTimeout(reintento); };
  }, [partida, clave, demo]);

  const actualizar = useCallback((estados) => {
    cargaRef.current = { partida, estados };
    setCarga(cargaRef.current);
    if (!demo) AsyncStorage.setItem(clave, JSON.stringify(estados)).catch(() => {});
  }, [partida, clave, demo]);

  const faltaSembrar = leidas && Boolean(aldea) && reclamadas === null;
  useEffect(() => {
    if (faltaSembrar) sembrarMetas(idsReclamadas(cargaRef.current.estados));
  }, [faltaSembrar, sembrarMetas]);

  useEffect(() => {
    if (!cargadas) return;
    const { estados } = cargaRef.current;
    const siguientes = marcarCumplidas(estados, aldea);
    if (siguientes !== estados) actualizar(siguientes);
  }, [aldea, cargadas, actualizar]);

  const reclamar = useCallback((id) => {
    const { partida: partidaCargada, estados } = cargaRef.current;
    const meta = catalogoMetas.find((item) => item.id === id);
    if (!meta || !partida || partidaCargada !== partida || estados[id] === 'activa') return false;
    // Se mira la ref y no el estado: un doble toque llega antes de que React vuelva a dibujar.
    const actuales = aldeaRef.current?.metasReclamadas ?? (demo ? SIN_RECLAMADAS : null);
    if (!actuales || actuales.includes(id)) return false;
    if (!reclamarRecompensa(meta, [...actuales, id])) return false;
    // También en el teléfono: es lo que se siembra si el servidor todavía no conoce el campo.
    actualizar({ ...estados, [id]: 'reclamada' });
    return true;
  }, [partida, demo, aldeaRef, reclamarRecompensa, actualizar]);

  const metas = useMemo(() => {
    if (!cargadas) return [];
    const estados = estadosDeMetas(carga.estados, reclamadas);
    return catalogoMetas
      .map((meta) => ({ ...meta, estado: estados[meta.id] }))
      .filter((meta) => meta.estado !== 'reclamada');
  }, [cargadas, carga, reclamadas]);

  const sugerencias = useMemo(() => sugerenciasDinamicas(aldea, capacidades, produccion), [aldea, capacidades, produccion]);
  const porReclamar = metas.filter((meta) => meta.estado === 'lista').length;

  return { metas, porReclamar, reclamar, progresoMeta: (meta) => progresoMeta(meta, aldea), sugerencias, cargadas };
}
