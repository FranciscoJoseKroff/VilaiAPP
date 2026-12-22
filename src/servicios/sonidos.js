import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { configureAudioMode, configureSfx, preloadSfx, playSfx, releaseSfx, unlockSfx } from '../audio/sfx';

const AJUSTES_AUDIO_KEY = 'vilai_ajustes_audio';
// Volumen de 0 a 100. Antes eran 3 niveles: quien guardó uno de ellos conserva su volumen.
const VOLUMENES_ANTIGUOS = { bajo: 35, medio: 65, alto: 100 };
// 60 con la curva cuadrática suena como el 35 lineal de antes (0,36 de amplitud).
const VOLUMEN_INICIAL = 60;
export function normalizarVolumen(valor) {
  const numero = VOLUMENES_ANTIGUOS[valor] ?? Number(valor);
  return Number.isFinite(numero) ? Math.round(Math.max(0, Math.min(100, numero))) : null;
}
const SonidoContext = createContext(null);

export function SonidoProvider({ children }) {
  const [habilitado, setHabilitado] = useState(true);
  const [volumen, setVolumen] = useState(VOLUMEN_INICIAL);

  useEffect(() => {
    AsyncStorage.getItem(AJUSTES_AUDIO_KEY)
      .then((guardado) => {
        if (!guardado) return;
        const ajustes = JSON.parse(guardado);
        if (typeof ajustes.habilitado === 'boolean') setHabilitado(ajustes.habilitado);
        const volumenGuardado = normalizarVolumen(ajustes.volumen);
        if (volumenGuardado != null) setVolumen(volumenGuardado);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    configureAudioMode().catch(() => {});
    preloadSfx();
    return releaseSfx;
  }, []);

  useEffect(() => {
    // El oído percibe el volumen en escala logarítmica: con la barra lineal casi todo el cambio
    // ocurría en el último quinto. Al cuadrado, el cambio se reparte por todo el recorrido.
    configureSfx({ enabled: habilitado, volume: (volumen / 100) ** 2 });
  }, [habilitado, volumen]);

  const guardarAjustes = useCallback(async (siguienteHabilitado, siguienteVolumen) => {
    try {
      await AsyncStorage.setItem(AJUSTES_AUDIO_KEY, JSON.stringify({
        habilitado: siguienteHabilitado,
        volumen: siguienteVolumen,
      }));
    } catch {}
  }, []);

  const setHabilitadoPersistido = useCallback((valor) => {
    const siguiente = Boolean(valor);
    setHabilitado(siguiente);
    guardarAjustes(siguiente, volumen);
  }, [guardarAjustes, volumen]);

  const setVolumenPersistido = useCallback((valor) => {
    const siguiente = normalizarVolumen(valor);
    if (siguiente == null) return;
    setVolumen(siguiente);
    guardarAjustes(habilitado, siguiente);
  }, [guardarAjustes, habilitado]);

  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    const desbloquear = () => unlockSfx();
    globalThis.addEventListener?.('pointerdown', desbloquear, { once: true });
    return () => globalThis.removeEventListener?.('pointerdown', desbloquear);
  }, []);

  const reproducir = useCallback((nombre) => {
    // Con la pestaña oculta el juego sigue avanzando, pero en silencio.
    if (Platform.OS === 'web' && document.hidden) return undefined;
    const alias = {
      reclamar: 'clic',
      'investigacion': 'investigacion completada',
      'edad': 'edad nueva',
      aldeano: 'aldeano llega',
    }[nombre] || nombre;
    return playSfx(alias);
  }, []);

  const valor = useMemo(() => ({
    habilitado,
    volumen,
    setHabilitado: setHabilitadoPersistido,
    setVolumen: setVolumenPersistido,
    reproducir,
  }), [habilitado, volumen, reproducir, setHabilitadoPersistido, setVolumenPersistido]);

  return <SonidoContext.Provider value={valor}>{children}</SonidoContext.Provider>;
}

export function useSonido() {
  const valor = useContext(SonidoContext);
  if (!valor) throw new Error('useSonido debe usarse dentro de SonidoProvider');
  return valor;
}
