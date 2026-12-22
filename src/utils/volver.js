import { router } from 'expo-router';

// Al recargar o entrar por un enlace directo no hay a dónde volver: se va a `destino`.
export function volver(destino = '/') {
  if (router.canGoBack()) router.back();
  else router.replace(destino);
}
